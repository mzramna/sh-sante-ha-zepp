// Legacy phone side (legacy/app-side/index.js): light attributes, GET_ENERGY, LIGHT_SET.
// The real MessageBuilder is loaded; its request handler is captured instead of going over BLE.
import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { load, flush } from "./helpers/watch.js";
import { installSettings, installFetch } from "./helpers/phone.js";

const BASE = "https://ha.local";
let onRequest;
let sideStorage; // the settingsStorage object the side service registered its change listener on

before(async () => {
  // The legacy shared logger only takes Logger from DeviceRuntimeCore, a device global.
  const noop = () => {};
  globalThis.DeviceRuntimeCore = { HmLogger: { getLogger: () => ({ log: noop, debug: noop, info: noop, warn: noop, error: noop, connect: noop }) } };
  const { MessageBuilder } = await import("../legacy/shared/message.js");
  MessageBuilder.prototype.listen = noop;
  MessageBuilder.prototype.on = function (type, cb) {
    if (type === "request") onRequest = cb;
  };
  MessageBuilder.prototype.buf2Json = (payload) => payload;

  installSettings({ localHAIP: BASE, HAToken: "token" });
  sideStorage = globalThis.settings.settingsStorage;
  const def = await load("legacy/app-side/index.js", "side");
  def.onInit();
});

beforeEach(() => {
  installSettings({ localHAIP: BASE, HAToken: "token" });
});

// Sends one request payload to the side and returns the replies it got (one per ctx.response call).
async function call(payload, routes = []) {
  const calls = installFetch(routes);
  const replies = [];
  onRequest({ request: { payload }, response: (r) => replies.push(r) });
  await flush();
  return { replies, calls };
}

const json = (body) => ({ status: 200, body: JSON.stringify(body) });

test("GET_ENTITY keeps the old light attributes and adds the colour-mode ones", async () => {
  const entity = {
    entity_id: "light.lamp",
    state: "on",
    attributes: {
      friendly_name: "Lamp",
      brightness: 128,
      rgb_color: [255, 0, 0],
      supported_features: 44,
      supported_color_modes: ["color_temp", "hs"],
      color_mode: "hs",
      color_temp_kelvin: 4000,
      min_color_temp_kelvin: 2000,
      max_color_temp_kelvin: 6500,
      hs_color: [0, 100],
    },
  };
  const { replies } = await call({ method: "GET_ENTITY", entity_id: "light.lamp" }, [
    [(o) => o.url === `${BASE}/api/states/light.lamp`, json(entity)],
  ]);
  const attrs = replies[0].data.result.attributes;
  assert.equal(attrs.brightness, 50, "brightness is still a percent");
  assert.deepEqual(attrs.rgb_color, [255, 0, 0]);
  assert.equal(attrs.supported_features, 44);
  assert.deepEqual(attrs.supported_color_modes, ["color_temp", "hs"]);
  assert.equal(attrs.color_mode, "hs");
  assert.equal(attrs.color_temp_kelvin, 4000);
  assert.equal(attrs.min_color_temp_kelvin, 2000);
  assert.equal(attrs.max_color_temp_kelvin, 6500);
  assert.deepEqual(attrs.hs_color, [0, 100]);
  assert.equal("color_temp" in attrs, false, "absent attributes are left out");
});

test("GET_ENTITY_LIST carries the stored area of each enabled entity, empty when it has none", async () => {
  installSettings({
    localHAIP: BASE,
    HAToken: "token",
    entityList: JSON.stringify([
      { key: "light.kept", title: "Kept", value: true, area_id: "living", area_name: "Living Room" },
      { key: "switch.loose", title: "Loose", value: true },
    ]),
  });
  const states = [
    { entity_id: "light.kept", state: "on", attributes: { friendly_name: "Kept" } },
    { entity_id: "switch.loose", state: "off", attributes: { friendly_name: "Loose" } },
  ];
  const { replies } = await call({ method: "GET_ENTITY_LIST" }, [[`${BASE}/api/states`, json(states)]]);
  const result = replies[0].data.result;
  assert.equal(result[0].area_name, "Living Room");
  assert.equal(result[0].area_id, "living");
  assert.equal(result[1].area_name, "");
  assert.equal(result[1].area_id, "");
});

test("GET_ENERGY returns only energy, water and gas sensors in the contract shape", async () => {
  const states = [
    { entity_id: "sensor.house_power", state: "1200", attributes: { friendly_name: "House power", unit_of_measurement: "W", device_class: "power" } },
    { entity_id: "sensor.water", state: "42", attributes: { friendly_name: "Water", unit_of_measurement: "L" } },
    { entity_id: "sensor.gas_meter", state: "7", attributes: { friendly_name: "Gas", unit_of_measurement: "m³", device_class: "gas" } },
    { entity_id: "sensor.kitchen_temp", state: "21", attributes: { friendly_name: "Kitchen", unit_of_measurement: "°C" } },
    { entity_id: "light.lamp", state: "on", attributes: { friendly_name: "Lamp" } },
  ];
  installSettings({
    localHAIP: BASE,
    HAToken: "token",
    entityList: JSON.stringify(
      ["sensor.house_power", "sensor.water", "sensor.gas_meter", "sensor.kitchen_temp"].map((key) => ({ key, value: true })),
    ),
  });
  const { replies } = await call({ method: "GET_ENERGY" }, [[`${BASE}/api/states`, json(states)]]);
  assert.equal(replies.length, 1);
  const result = replies[0].data.result;
  assert.deepEqual(result.map((r) => r.key), ["sensor.house_power", "sensor.water", "sensor.gas_meter"]);
  assert.deepEqual(result[0], {
    key: "sensor.house_power",
    title: "House power",
    state: "1200W",
    type: "sensor",
    attributes: { device_class: "power", unit_of_measurement: "W", state_class: undefined },
  });
});

test("GET_ENERGY leaves out sensors disabled in the settings", async () => {
  installSettings({ localHAIP: BASE, HAToken: "token", entityList: JSON.stringify([{ key: "sensor.house_power", value: false }]) });
  const states = [{ entity_id: "sensor.house_power", state: "1", attributes: { unit_of_measurement: "W", device_class: "power" } }];
  const { replies } = await call({ method: "GET_ENERGY" }, [[`${BASE}/api/states`, json(states)]]);
  assert.deepEqual(replies[0].data.result, []);
});

test("GET_ENERGY turns an HTTP failure into an error reply", async () => {
  const { replies } = await call({ method: "GET_ENERGY" }, [[`${BASE}/api/states`, { status: 500, body: "" }]]);
  assert.equal(replies.length, 1);
  assert.match(replies[0].data.error, /Connection error/);
});

test("LIGHT_SET passes the value through to light.turn_on, once", async () => {
  const { replies, calls } = await call(
    { method: "LIGHT_SET", entity_id: "light.lamp", service: "light", value: JSON.stringify({ brightness_pct: 60 }) },
    [[`${BASE}/api/services/light/turn_on`, json([])]],
  );
  assert.deepEqual(JSON.parse(calls[0].body), { entity_id: "light.lamp", brightness_pct: 60 });
  assert.equal(replies.length, 1);
  assert.deepEqual(replies[0], { data: { result: [] } });
});

test("LIGHT_SET HTTP failure gets exactly one error reply (the outer catch, no duplicate)", async () => {
  const { replies } = await call(
    { method: "LIGHT_SET", entity_id: "light.lamp", service: "light", value: JSON.stringify({ brightness_pct: 60 }) },
    [[`${BASE}/api/services/light/turn_on`, { status: 500, body: "" }]],
  );
  assert.equal(replies.length, 1);
  assert.match(replies[0].data.error, /Connection error/);
});

test("the refresh key rebuilds the entity list keeping flags, unit and area", async () => {
  const settingsStore = installSettings({
    localHAIP: BASE,
    HAToken: "token",
    entityList: JSON.stringify([
      { key: "light.kept", title: "Old title", value: true },
      { key: "light.gone", title: "Gone", value: true },
    ]),
  });
  const states = [
    { entity_id: "light.kept", state: "on", attributes: { friendly_name: "Kept", unit_of_measurement: "W" } },
    { entity_id: "sensor.power", state: "12", attributes: { unit_of_measurement: "W", device_class: "power", state_class: "measurement" } },
    { entity_id: "camera.unsupported", state: "heat", attributes: {} },
  ];
  const areas = [{ area_id: "living", name: "Living Room", entities: ["light.kept"] }];
  installFetch([
    [`${BASE}/api/states`, json(states)],
    [`${BASE}/api/template`, json(areas)],
  ]);

  sideStorage.setItem("listFetchRandom", String(Date.now()));
  await flush();
  await flush();

  const list = JSON.parse(settingsStore.get("entityList"));
  assert.deepEqual(list.map((e) => e.key), ["light.kept", "sensor.power"], "order kept, gone and unsupported dropped");
  assert.equal(list[0].value, true, "the enabled flag survives a refresh");
  assert.equal(list[0].title, "Kept");
  assert.equal(list[0].area_id, "living");
  assert.equal(list[0].area_name, "Living Room");
  assert.equal(list[1].value, false);
  assert.equal(list[1].unit, "W");
  assert.equal(list[1].device_class, "power");
  assert.equal(list[1].state_class, "measurement");
  assert.equal(settingsStore.get("entityListStatus"), "2 entities");
});

test("refresh without /api/template still lists the entities, with empty areas", async () => {
  const settingsStore = installSettings({ localHAIP: BASE, HAToken: "token" });
  installFetch([
    [`${BASE}/api/states`, json([{ entity_id: "light.lamp", state: "on", attributes: { friendly_name: "Lamp" } }])],
    [`${BASE}/api/template`, { status: 404, body: "" }],
  ]);

  sideStorage.setItem("listFetchRandom", String(Date.now()));
  await flush();
  await flush();

  const list = JSON.parse(settingsStore.get("entityList"));
  assert.deepEqual(list.map((e) => e.key), ["light.lamp"]);
  assert.equal(list[0].area_id, "");
  assert.equal(settingsStore.get("entityListStatus"), "1 entities");
});

test("a failed refresh keeps the old list and reports the error", async () => {
  const settingsStore = installSettings({
    localHAIP: BASE,
    HAToken: "token",
    entityList: JSON.stringify([{ key: "light.kept", title: "Kept", value: true }]),
  });
  installFetch([[`${BASE}/api/states`, { status: 500, body: "" }]]);

  sideStorage.setItem("listFetchRandom", String(Date.now()));
  await flush();
  await flush();

  assert.deepEqual(JSON.parse(settingsStore.get("entityList")), [{ key: "light.kept", title: "Kept", value: true }]);
  assert.match(settingsStore.get("entityListStatus"), /Connection error/);
});

test("requests trim a pasted address with stray spaces around it", async () => {
  installSettings({ localHAIP: `  ${BASE}/ `, HAToken: "token" });
  const entity = { entity_id: "light.lamp", state: "on", attributes: { friendly_name: "Lamp" } };
  const { replies, calls } = await call({ method: "GET_ENTITY", entity_id: "light.lamp" }, [
    [(o) => o.url === `${BASE}/api/states/light.lamp`, json(entity)],
  ]);
  assert.equal(calls[0].url, `${BASE}/api/states/light.lamp`);
  assert.ok(replies[0].data.result, "the entity is answered");
});

test("CALL_SERVICE posts the service with the entity and its data", async () => {
  const { replies, calls } = await call(
    { method: "CALL_SERVICE", domain: "climate", service: "set_temperature", entity_id: "climate.hall", data: { temperature: 21 } },
    [[`${BASE}/api/services/climate/set_temperature`, json([])]],
  );
  assert.deepEqual(JSON.parse(calls[0].body), { entity_id: "climate.hall", temperature: 21 });
  assert.deepEqual(replies, [{ data: { result: [] } }]);
});

test("CALL_SERVICE refuses other domains and odd service names without calling HA", async () => {
  for (const bad of [{ domain: "light", service: "turn_on" }, { domain: "cover", service: "../x" }, { domain: "cover" }]) {
    const { replies, calls } = await call({ method: "CALL_SERVICE", entity_id: "cover.a", ...bad });
    assert.equal(calls.length, 0);
    assert.deepEqual(replies, [{ data: { error: "Invalid service" } }]);
  }
});

test("CALL_SERVICE rejects inherited domain names and data.entity_id cannot retarget", async () => {
  const bad = await call({ method: "CALL_SERVICE", domain: "constructor", service: "lock", entity_id: "lock.a" });
  assert.equal(bad.calls.length, 0);
  assert.deepEqual(bad.replies, [{ data: { error: "Invalid service" } }]);
  const { calls } = await call(
    { method: "CALL_SERVICE", domain: "lock", service: "lock", entity_id: "lock.door", data: { entity_id: "lock.other", code: "1" } },
    [[`${BASE}/api/services/lock/lock`, json([])]],
  );
  assert.deepEqual(JSON.parse(calls[0].body), { entity_id: "lock.door", code: "1" });
  const none = await call({ method: "CALL_SERVICE", domain: "lock", service: "lock", data: { code: "1" } }, [[`${BASE}/api/services/lock/lock`, json([])]]);
  assert.deepEqual(JSON.parse(none.calls[0].body), { code: "1" });
});

test("CALL_SERVICE HTTP failure gets one error reply", async () => {
  const { replies } = await call(
    { method: "CALL_SERVICE", domain: "lock", service: "lock", entity_id: "lock.door" },
    [[`${BASE}/api/services/lock/lock`, { status: 500, body: "" }]],
  );
  assert.equal(replies.length, 1);
  assert.match(replies[0].data.error, /Connection error/);
});

test("GET_ENTITY copies the control attributes of climate, cover, fan, vacuum and alarm", async () => {
  const cases = {
    "climate.hall": { hvac_modes: ["off", "heat"], temperature: 21, current_temperature: 19, min_temp: 7, max_temp: 30, target_temp_step: 0.5 },
    "cover.blind": { current_position: 40, supported_features: 15 },
    "fan.vent": { percentage: 50, percentage_step: 25, oscillating: false },
    "vacuum.robo": { battery_level: 80, supported_features: 8212 },
    "alarm_control_panel.home": { code_format: "number", code_arm_required: false },
  };
  for (const [id, attrs] of Object.entries(cases)) {
    const { replies } = await call(
      { method: "GET_ENTITY", entity_id: id },
      [[`${BASE}/api/states/${id}`, json({ entity_id: id, state: "x", attributes: { friendly_name: "N", junk: 1, ...attrs } })]],
    );
    assert.deepEqual(replies[0].data.result.attributes, attrs, id);
  }
  const { replies } = await call({ method: "GET_ENTITY", entity_id: "lock.door" }, [[`${BASE}/api/states/lock.door`, json({ entity_id: "lock.door", state: "locked", attributes: { x: 1 } })]]);
  assert.deepEqual(replies[0].data.result.attributes, {});
});

test("CALL_SERVICE posts {entity_id, ...data} and omits an empty entity_id", async () => {
  const route = [`${BASE}/api/services/notify/mobile_app_x`, json([])];
  let r = await call({ method: "CALL_SERVICE", domain: "notify", service: "mobile_app_x", entity_id: "", data: { message: "m" } }, [route]);
  assert.deepEqual(JSON.parse(r.calls[0].body), { message: "m" });
  assert.deepEqual(r.replies, [{ data: { result: [] } }]);
  r = await call({ method: "CALL_SERVICE", domain: "notify", service: "mobile_app_x", entity_id: "light.a" }, [route]);
  assert.deepEqual(JSON.parse(r.calls[0].body), { entity_id: "light.a" });
});

test("CALL_SERVICE rejects unknown domains (even inherited keys) and bad service names", async () => {
  for (const [domain, service] of [["notify", "../x"], ["a", "b"], ["__proto__", "x"], ["toString", "x"]]) {
    const r = await call({ method: "CALL_SERVICE", domain, service });
    assert.equal(r.calls.length, 0);
    assert.deepEqual(r.replies, [{ data: { error: "Invalid service" } }]);
  }
});

test("GET_CONFIG returns the Sleep as Android settings", async () => {
  installSettings({ localHAIP: BASE, HAToken: "token", saaNotifyService: "svc" });
  const { replies } = await call({ method: "GET_CONFIG" });
  assert.deepEqual(replies[0], { data: { result: { saaNotifyService: "svc", saaStatusEntity: "" } } });
});
