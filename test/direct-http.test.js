import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { state, reset } from "./helpers/watch.js";
import { METHOD } from "../shared/protocol.js";
import { FEATURES } from "../config/build.js";
import {
  saveDirectConfig,
  loadDirectConfig,
  canDirectHa,
  directBaseUrls,
  joinUrl,
  toEntity,
  directFetch,
  directHaRequest,
  directSyncSensors,
  tryDirectMethod,
  requestOrDirect,
  routeOrder,
  resetDirectBackoff,
  directUnavailableReason,
  phoneAvailable,
  GATEWAY_STATUSES,
} from "../utils/direct-http.js";

const realFetch = globalThis.fetch;
const realDirectWifi = FEATURES.directWifi;

// Each test starts with the kill switch on (the build default).
beforeEach(() => {
  reset();
  resetDirectBackoff();
  delete globalThis.fetch;
  FEATURES.directWifi = true;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  FEATURES.directWifi = realDirectWifi;
  reset();
});

test("saveDirectConfig and loadDirectConfig persist and replace config in localStorage", () => {
  assert.deepEqual(loadDirectConfig(), {});
  saveDirectConfig(null);
  assert.deepEqual(loadDirectConfig(), {});

  saveDirectConfig({ localUrl: "http://192.168.1.10:8123", token: "tok123" });
  assert.deepEqual(loadDirectConfig(), { localUrl: "http://192.168.1.10:8123", token: "tok123" });

  // replaced, not merged: going back to "phone" drops the token from the watch
  saveDirectConfig({ externalUrl: "https://ha.example.com", connectionMode: "phone" });
  assert.deepEqual(loadDirectConfig(), { externalUrl: "https://ha.example.com", connectionMode: "phone" });
});

test("canDirectHa requires both fetch and cached credentials", () => {
  saveDirectConfig({ localUrl: "http://192.168.1.10:8123", token: "tok123" });
  assert.equal(canDirectHa(), false, "no fetch on watch");

  globalThis.fetch = async () => ({ status: 200, body: "{}" });
  assert.equal(canDirectHa(), true);
  assert.deepEqual(directBaseUrls(), ["http://192.168.1.10:8123"]);
  assert.equal(joinUrl("http://192.168.1.10:8123/", "/api/states"), "http://192.168.1.10:8123/api/states");
});

test("toEntity maps attributes, brightness_pct, hs_color, and rgb_color", () => {
  const ent = toEntity({
    entity_id: "light.desk",
    state: "on",
    attributes: {
      friendly_name: "Desk",
      brightness: 255,
      hs_color: [120, 100],
      rgb_color: [0, 255, 0],
    },
  });
  assert.equal(ent.name, "Desk");
  assert.equal(ent.attributes.brightness_pct, 100);
  assert.deepEqual(ent.attributes.hs_color, [120, 100]);
  assert.deepEqual(ent.attributes.rgb_color, [0, 255, 0]);
});

test("directHaRequest tries LAN URL first and falls back to external URL on network error", async () => {
  const urls = [];
  globalThis.fetch = async (opts) => {
    urls.push(opts.url);
    if (opts.url.startsWith("http://192.168")) throw new Error("LAN unreachable");
    return { status: 200, body: JSON.stringify({ entity_id: "light.a", state: "on", attributes: { friendly_name: "A" } }) };
  };
  const cfg = { localUrl: "http://192.168.1.10:8123", externalUrl: "https://ha.example.com", token: "secret" };
  const entity = await tryDirectMethod(METHOD.GET_ENTITY, { entity_id: "light.a" }, cfg);
  assert.equal(entity.name, "A");
  assert.deepEqual(urls, [
    "http://192.168.1.10:8123/api/states/light.a",
    "https://ha.example.com/api/states/light.a",
  ]);
});

test("tryDirectMethod handles CALL_SERVICE and GET_ENTITIES over watch Wi-Fi", async () => {
  const calls = [];
  globalThis.fetch = async (opts) => {
    calls.push(opts);
    if (opts.url.endsWith("/api/services/light/turn_on")) {
      return { status: 200, body: "[]" };
    }
    if (opts.url.endsWith("/api/states")) {
      return {
        status: 200,
        body: JSON.stringify([
          { entity_id: "light.a", state: "on", attributes: { friendly_name: "Light A" } },
          { entity_id: "sensor.power", state: "450", attributes: { unit_of_measurement: "W", device_class: "power" } },
        ]),
      };
    }
    return { status: 404, body: "{}" };
  };
  const cfg = { localUrl: "http://ha.local:8123", token: "tok", enabledIds: ["light.a"] };

  const svcRes = await tryDirectMethod(
    METHOD.CALL_SERVICE,
    { domain: "light", service: "turn_on", entity_id: "light.a", data: { brightness_pct: 80 } },
    cfg
  );
  assert.deepEqual(svcRes, { ok: true });

  const entities = await tryDirectMethod(METHOD.GET_ENTITIES, {}, cfg);
  assert.equal(entities.length, 1);
  assert.equal(entities[0].entity_id, "light.a");

});

test("directSyncSensors supports zepp2hass webhook and REST sensor modes directly over Wi-Fi", async () => {
  const calls = [];
  globalThis.fetch = async (opts) => {
    calls.push(opts);
    return { status: 200, body: JSON.stringify({ status: "ok" }) };
  };

  const z2hCfg = { sensorMode: "zepp2hass", zepp2hassUrl: "http://ha.local:8123/api/webhook/zepp", syncInterval: 10 };
  const res1 = await tryDirectMethod(METHOD.SYNC_SENSORS, { payload: { battery: { current: 90 } } }, z2hCfg);
  assert.deepEqual(res1, { interval: 10 });
  assert.equal(calls[0].url, "http://ha.local:8123/api/webhook/zepp");

  const restCfg = {
    localUrl: "http://ha.local:8123",
    token: "tok",
    sensorMode: "rest",
    syncInterval: 7,
  };
  const res2 = await tryDirectMethod(
    METHOD.SYNC_SENSORS,
    { payload: { device: { deviceName: "Balance" }, battery: { current: 85 } } },
    restCfg
  );
  assert.deepEqual(res2, { interval: 7 });
  assert.ok(calls.some((c) => c.url.endsWith("/api/states/sensor.balance_battery")));
});

test("requestOrDirect uses watch Wi-Fi first when configured and falls back to BLE on failure", async () => {
  saveDirectConfig({ localUrl: "http://ha.local:8123", token: "tok", connectionMode: "watch_first" });
  let wifiShouldFail = false;
  globalThis.fetch = async (opts) => {
    if (wifiShouldFail) throw new Error("Wi-Fi dropped");
    return { status: 200, body: JSON.stringify({ entity_id: "switch.fan", state: "on", attributes: { friendly_name: "Fan" } }) };
  };

  const bleRequests = [];
  const requester = {
    request: async (req) => {
      bleRequests.push(req);
      if (req.method === METHOD.GET_CONFIG) {
        return { favorites: ["switch.fan"], localUrl: "http://ha.local:8123", token: "tok2" };
      }
      return { entity_id: "switch.fan", state: "off", name: "Fan (BLE)" };
    },
  };

  // 1. Direct Wi-Fi succeeds -> BLE is NOT called
  const entWifi = await requestOrDirect(requester, { method: METHOD.GET_ENTITY, params: { entity_id: "switch.fan" } });
  assert.equal(entWifi.name, "Fan");
  assert.equal(entWifi.state, "on");
  assert.equal(bleRequests.length, 0);

  // 2. Wi-Fi fails -> transparently falls back to BLE
  wifiShouldFail = true;
  const entBle = await requestOrDirect(requester, { method: METHOD.GET_ENTITY, params: { entity_id: "switch.fan" } });
  assert.equal(entBle.name, "Fan (BLE)");
  assert.equal(bleRequests.length, 1);

  // 3. GET_CONFIG saves returned config to localStorage
  await requestOrDirect(requester, { method: METHOD.GET_CONFIG, params: {} });
  assert.equal(loadDirectConfig().token, "tok2");
});

// A GET_CONFIG answer for the next test round.
const cfgOf = (mode, extra = {}) => ({ connectionMode: mode, localUrl: "http://ha:8123", token: "tok", enabledIds: ["light.a"], ...extra });
const okFetch = (log = []) => async (o) => (log.push(o.url), { status: 200, body: JSON.stringify({ entity_id: "light.a", state: "on", attributes: {} }) });
const mkPhone = (fail = false) => {
  const asked = [];
  return {
    asked,
    request: async (req, opts) => {
      asked.push([req.method, opts]);
      if (fail) throw new Error("ble down");
      return { entity_id: "light.a", state: "off", name: "BLE" };
    },
  };
};
const GET = { method: METHOD.GET_ENTITY, params: { entity_id: "light.a" } };

test("routeOrder: 4 modes x phone x wifi", () => {
  const T = true, F = false;
  const table = {
    phone: [["phone"], ["phone"], ["phone"], ["phone"]],
    watch: [["direct"], [], ["direct"], []],
    phone_first: [["phone", "direct"], ["phone"], ["direct"], ["phone"]],
    watch_first: [["direct", "phone"], ["phone"], ["direct", "phone"], ["phone"]],
  };
  const avail = [[T, T], [T, F], [F, T], [F, F]];
  for (const [mode, rows] of Object.entries(table)) {
    avail.forEach(([phone, wifi], i) => assert.deepEqual(routeOrder(mode, { phone, wifi }), rows[i], `${mode} phone=${phone} wifi=${wifi}`));
  }
  assert.deepEqual(routeOrder("bogus", { phone: true, wifi: true }), ["phone"]);
});

test("directUnavailableReason explains why Wi-Fi cannot be used", () => {
  const cfg = cfgOf("watch");
  assert.equal(directUnavailableReason(METHOD.GET_ENTITY, cfg), "conn_watch_no_wifi");
  globalThis.fetch = okFetch();
  assert.equal(directUnavailableReason(METHOD.GET_ENTITY, cfg), "");
  assert.equal(directUnavailableReason(METHOD.GET_ENTITY, { connectionMode: "watch" }), "conn_no_credentials");
  assert.equal(directUnavailableReason(METHOD.CAMERA_SNAPSHOT, cfg), "conn_needs_phone");
  assert.equal(directUnavailableReason(METHOD.SYNC_SENSORS, cfgOf("watch", { sensorMode: "mobile_app" })), "conn_needs_phone");
  assert.equal(directUnavailableReason(METHOD.SYNC_SENSORS, cfgOf("watch", { sensorMode: "rest" })), "");
  assert.equal(directUnavailableReason(METHOD.SYNC_SENSORS, cfgOf("watch", { sensorMode: "zepp2hass", zepp2hassUrl: "http://z" })), "");
  FEATURES.directWifi = false;
  assert.equal(directUnavailableReason(METHOD.GET_ENTITY, cfg), "conn_needs_phone");
});

test("phoneAvailable follows the BLE link", () => {
  assert.equal(phoneAvailable(), true);
  state.bleConnected = false;
  assert.equal(phoneAvailable(), false);
  Object.defineProperty(state, "bleConnected", { get() { throw new Error("no ble"); }, configurable: true });
  assert.equal(phoneAvailable(), true, "no BLE API: assume up");
  delete state.bleConnected;
});

test("watch mode: GET_ENTITIES without enabled ids is an empty list; phone_first does not repeat an HA error", async () => {
  const log = [];
  globalThis.fetch = okFetch(log);
  saveDirectConfig(cfgOf("watch", { enabledIds: [] }));
  assert.deepEqual(await requestOrDirect(mkPhone(), { method: METHOD.GET_ENTITIES, params: {} }), []);
  saveDirectConfig(cfgOf("phone_first"));
  const haErr = { request: async () => { throw new Error("HTTP 500"); } };
  await assert.rejects(() => requestOrDirect(haErr, GET), /HTTP 500/);
  const zmlErr = { request: async () => { throw "HTTP 500"; } }; // ZML rejects with the raw string
  await assert.rejects(() => requestOrDirect(zmlErr, GET), /HTTP 500/);
  assert.equal(log.length, 0);
  assert.equal(directUnavailableReason(METHOD.SYNC_SENSORS, { sensorMode: "none" }), "");
  assert.deepEqual(await tryDirectMethod(METHOD.SYNC_SENSORS, { payload: {} }, { sensorMode: "none" }), { disabled: true });
  await assert.rejects(() => tryDirectMethod("bogus", {}, cfgOf("watch")), /requires phone bridge/);
});

test("mode phone: never touches fetch", async () => {
  const log = [];
  globalThis.fetch = okFetch(log);
  saveDirectConfig(cfgOf("phone"));
  const phone = mkPhone();
  assert.equal((await requestOrDirect(phone, GET)).name, "BLE");
  assert.equal(log.length, 0);
});

test("mode watch: direct only, with clear errors", async () => {
  state.strings = { conn_watch_no_wifi: "NOWIFI", conn_no_credentials: "NOCRED", conn_needs_phone: "NEEDPHONE" };
  const phone = mkPhone();
  saveDirectConfig(cfgOf("watch"));
  await assert.rejects(() => requestOrDirect(phone, GET), /NOWIFI/);
  globalThis.fetch = okFetch();
  assert.equal((await requestOrDirect(phone, GET)).state, "on");
  saveDirectConfig(cfgOf("watch", { token: "" }));
  await assert.rejects(() => requestOrDirect(phone, GET), /NOCRED/);
  saveDirectConfig(cfgOf("watch"));
  await assert.rejects(() => requestOrDirect(phone, { method: METHOD.CAMERA_SNAPSHOT, params: {} }), /NEEDPHONE/);
  // a transport failure is rethrown without asking the phone, and does not lock the mode out
  globalThis.fetch = async () => { throw new Error("timeout"); };
  await assert.rejects(() => requestOrDirect(phone, GET), /timeout/);
  globalThis.fetch = okFetch();
  assert.equal((await requestOrDirect(phone, GET)).state, "on");
  assert.equal(phone.asked.length, 0, "the phone is never used in watch mode");
});

test("mode phone_first: phone, then Wi-Fi when the phone fails or is away", async () => {
  const log = [];
  globalThis.fetch = okFetch(log);
  saveDirectConfig(cfgOf("phone_first"));
  assert.equal((await requestOrDirect(mkPhone(), GET)).name, "BLE");
  assert.equal(log.length, 0);
  assert.equal((await requestOrDirect(mkPhone(true), GET)).state, "on");
  assert.equal(log.length, 1);
  state.bleConnected = false;
  const away = mkPhone();
  assert.equal((await requestOrDirect(away, GET)).state, "on");
  assert.equal(away.asked.length, 0, "no request to a disconnected phone");
  // no Wi-Fi and phone failing: the phone error surfaces
  delete globalThis.fetch;
  state.bleConnected = true;
  await assert.rejects(() => requestOrDirect(mkPhone(true), GET), /ble down/);
});

test("mode watch_first: Wi-Fi, then phone with a backoff; HTTP errors do not fall back", async () => {
  const log = [];
  let fail = false;
  globalThis.fetch = async (o) => {
    log.push(o.url);
    if (fail) throw new Error("no route");
    return { status: 200, body: JSON.stringify({ entity_id: "light.a", state: "on", attributes: {} }) };
  };
  saveDirectConfig(cfgOf("watch_first"));
  const phone = mkPhone();
  assert.equal((await requestOrDirect(phone, GET)).state, "on");
  assert.equal(phone.asked.length, 0);

  fail = true;
  const realNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    assert.equal((await requestOrDirect(phone, GET)).name, "BLE");
    const tries = log.length;
    assert.equal((await requestOrDirect(phone, GET)).name, "BLE");
    assert.equal(log.length, tries, "Wi-Fi skipped during the backoff");
    now += 31_000;
    fail = false;
    assert.equal((await requestOrDirect(phone, GET)).state, "on", "Wi-Fi is tried again after the backoff");

    globalThis.fetch = async () => ({ status: 401, body: "no" });
    const before = phone.asked.length;
    await assert.rejects(() => requestOrDirect(phone, GET), /HTTP 401/);
    assert.equal(phone.asked.length, before, "HA answered: no repeat on the phone");
    assert.ok(!/tok/.test(String((await requestOrDirect(phone, GET).catch((e) => e)).message)), "the token is not in the error");
  } finally {
    Date.now = realNow;
  }
});

test("GET_CONFIG: phone mode saves the answer and drops a previous token", async () => {
  saveDirectConfig(cfgOf("watch"));
  const phone = { request: async () => ({ connectionMode: "phone", favorites: [] }) };
  // cached mode is a Wi-Fi one, phone is up: the fresh answer replaces the cache
  await requestOrDirect(phone, { method: METHOD.GET_CONFIG });
  assert.deepEqual(loadDirectConfig(), { connectionMode: "phone", favorites: [] });
  assert.equal(loadDirectConfig().token, undefined);
  await requestOrDirect(phone, { method: METHOD.GET_CONFIG }, { timeout: 3 });
  assert.equal(await requestOrDirect({ request: async () => null }, { method: METHOD.GET_CONFIG }), null);
});

test("GET_CONFIG: Wi-Fi modes use the cache when the phone is away or fails; phone mode does not", async () => {
  const boom = { request: async () => { throw new Error("ble down"); } };
  saveDirectConfig(cfgOf("watch"));
  state.bleConnected = false;
  assert.equal((await requestOrDirect(boom, { method: METHOD.GET_CONFIG })).connectionMode, "watch");
  state.bleConnected = true;
  assert.equal((await requestOrDirect(boom, { method: METHOD.GET_CONFIG })).token, "tok");
  saveDirectConfig(cfgOf("phone"));
  await assert.rejects(() => requestOrDirect(boom, { method: METHOD.GET_CONFIG }), /ble down/);
});

test("GET_AREAS goes direct with the areas template; HTTP errors give no areas", async () => {
  let sent;
  globalThis.fetch = async (o) => ((sent = o), { status: 200, body: JSON.stringify([{ area_id: "a", name: "A", entity_ids: ["light.a"] }]) });
  saveDirectConfig(cfgOf("watch"));
  const phone = mkPhone();
  const areas = await requestOrDirect(phone, { method: METHOD.GET_AREAS, params: {} });
  assert.equal(areas[0].area_id, "a");
  assert.match(sent.url, /\/api\/template$/);
  assert.match(JSON.parse(sent.body).template, /light\.a/);
  globalThis.fetch = async () => ({ status: 404, body: "" });
  assert.deepEqual(await requestOrDirect(phone, { method: METHOD.GET_AREAS, params: {} }), []);
  saveDirectConfig(cfgOf("watch", { enabledIds: [] }));
  assert.deepEqual(await requestOrDirect(phone, { method: METHOD.GET_AREAS, params: {} }), []);
  saveDirectConfig(cfgOf("watch"));
  globalThis.fetch = async () => { throw new Error("net"); };
  await assert.rejects(() => requestOrDirect(phone, { method: METHOD.GET_AREAS, params: {} }), /net/);
});

test("SYNC_SENSORS with mobile_app in watch mode needs the phone", async () => {
  state.strings = { conn_needs_phone: "NEEDPHONE" };
  globalThis.fetch = okFetch();
  saveDirectConfig(cfgOf("watch", { sensorMode: "mobile_app" }));
  await assert.rejects(() => requestOrDirect(mkPhone(), { method: METHOD.SYNC_SENSORS, params: { payload: {} } }), /NEEDPHONE/);
});

test("opts reach the phone request in phone_first", async () => {
  saveDirectConfig(cfgOf("phone_first"));
  const phone = mkPhone();
  await requestOrDirect(phone, GET, { timeout: 9 });
  assert.deepEqual(phone.asked[0][1], { timeout: 9 });
});

test("directFetch and error branches throw expected errors", async () => {
  globalThis.fetch = async () => ({ status: 0 });
  await assert.rejects(() => directFetch("http://ha.local/api"), /No response/);

  globalThis.fetch = async () => ({ status: 401, body: "Unauthorized" });
  await assert.rejects(() => directFetch("http://ha.local/api"), /HTTP 401/);

  await assert.rejects(() => directHaRequest("/api/states", {}, {}), /Direct HA credentials not available/);
  await assert.rejects(() => directSyncSensors(null, {}), /No sensor payload/);
  assert.deepEqual(await directSyncSensors({}, { sensorMode: "none" }), { disabled: true });
});

// ---- the kill switch (FEATURES.directWifi) ----

test("the build default makes the Connection setting available (default mode stays phone)", () => {
  assert.equal(realDirectWifi, true);
});

test("flag off: canDirectHa is false even with fetch and cached credentials", () => {
  globalThis.fetch = async () => ({ status: 200, body: "[]" });
  saveDirectConfig({ localUrl: "http://ha:8123", token: "tok" });
  assert.equal(canDirectHa(), true);
  FEATURES.directWifi = false;
  assert.equal(canDirectHa(), false);
});

test("flag off: requestOrDirect always uses the phone and does not cache GET_CONFIG credentials", async () => {
  FEATURES.directWifi = false;
  let direct = 0;
  globalThis.fetch = async () => {
    direct++;
    return { status: 200, body: "{}" };
  };
  saveDirectConfig({ localUrl: "http://ha:8123", token: "tok" });
  const asked = [];
  const requester = { request: async (req, opts) => (asked.push([req.method, opts]), { favorites: [], token: "from-phone" }) };

  const entity = await requestOrDirect(requester, { method: METHOD.GET_ENTITY, params: { entity_id: "light.a" } });
  assert.deepEqual(entity, { favorites: [], token: "from-phone" });
  await requestOrDirect(requester, { method: METHOD.GET_CONFIG });
  assert.equal(direct, 0, "no request leaves the watch");
  assert.deepEqual(asked.map((a) => a[0]), [METHOD.GET_ENTITY, METHOD.GET_CONFIG]);
  assert.deepEqual(loadDirectConfig(), {}, "GET_CONFIG clears the cache and never stores the phone answer");

  await requestOrDirect(requester, { method: METHOD.GET_ENTITY, params: {} }, { timeout: 5 });
  assert.deepEqual(asked.at(-1)[1], { timeout: 5 }, "options still reach the phone request");
});

test("flag off: GET_CONFIG clears a token cached by an earlier build with the flag on", async () => {
  saveDirectConfig({ localUrl: "http://ha:8123", token: "stale" });
  FEATURES.directWifi = false;
  const requester = { request: async () => ({ favorites: [] }) };
  await requestOrDirect(requester, { method: METHOD.GET_CONFIG });
  assert.deepEqual(loadDirectConfig(), {}, "stale token removed from the watch");
});

const CALL = { method: METHOD.CALL_SERVICE, params: { domain: "light", service: "toggle", entity_id: "light.a" } };

test("writes are not repeated on the other route after a transport error", async () => {
  saveDirectConfig(cfgOf("watch_first"));
  const log = [];
  globalThis.fetch = async (o) => { log.push(o.url); throw new Error("timeout"); };
  const phone = mkPhone();
  await assert.rejects(() => requestOrDirect(phone, CALL), /timeout/);
  assert.equal(phone.asked.length, 0, "Wi-Fi may have delivered it: the phone does not repeat it");
  saveDirectConfig(cfgOf("phone_first"));
  globalThis.fetch = okFetch(log);
  const before = log.length;
  await assert.rejects(() => requestOrDirect(mkPhone(true), CALL), /ble down/);
  assert.equal(log.length, before, "the phone may have delivered it: Wi-Fi does not repeat it");
});

test("a write is not retried on the external URL after a transport error, a read is", async () => {
  const urls = [];
  globalThis.fetch = async (o) => { urls.push(o.url); throw new Error("timeout"); };
  const cfg = { localUrl: "http://l", externalUrl: "http://e", token: "t" };
  await assert.rejects(() => directHaRequest("/api/x", { method: "POST", write: true }, cfg), /timeout/);
  assert.deepEqual(urls, ["http://l/api/x"]);
  await assert.rejects(() => directHaRequest("/api/x", {}, cfg), /timeout/);
  assert.equal(urls.length, 3);
});

test("a write falls back when the first route certainly sent nothing (local validation error)", async () => {
  saveDirectConfig(cfgOf("watch_first"));
  globalThis.fetch = okFetch();
  const phone = mkPhone();
  const bad = { method: METHOD.CALL_SERVICE, params: { domain: "light", service: "bad service", entity_id: "light.a" } };
  assert.equal((await requestOrDirect(phone, bad)).name, "BLE");
});

test("local validation errors do not start the Wi-Fi backoff", async () => {
  saveDirectConfig(cfgOf("watch_first"));
  globalThis.fetch = okFetch();
  const bad = { method: METHOD.GET_ENTITY, params: { entity_id: "nope" } };
  await requestOrDirect(mkPhone(), bad);
  assert.equal((await requestOrDirect(mkPhone(), GET)).state, "on", "Wi-Fi still tried");
});

test("phone_first: when both fail, the phone (preferred route) error is shown; an HTTP answer wins", async () => {
  saveDirectConfig(cfgOf("phone_first"));
  globalThis.fetch = async () => { throw new Error("wifi down"); };
  await assert.rejects(() => requestOrDirect(mkPhone(true), GET), /ble down/);
  resetDirectBackoff();
  globalThis.fetch = async () => ({ status: 401, body: "no" });
  await assert.rejects(() => requestOrDirect(mkPhone(true), GET), /HTTP 401/);
});

test("after a read answered on the external URL, a write goes straight to it", async () => {
  resetDirectBackoff();
  const urls = [];
  globalThis.fetch = async (o) => {
    urls.push(o.url);
    if (o.url.startsWith("http://l")) throw new Error("timeout");
    return { status: 200, body: "{}" };
  };
  const cfg = { localUrl: "http://l", externalUrl: "http://e", token: "t" };
  await directHaRequest("/api/states", {}, cfg);
  urls.length = 0;
  await directHaRequest("/api/services/light/toggle", { method: "POST", write: true }, cfg);
  assert.deepEqual(urls, ["http://e/api/services/light/toggle"]);
  resetDirectBackoff();
});

test("a failed direct write still starts the Wi-Fi backoff", async () => {
  resetDirectBackoff();
  saveDirectConfig(cfgOf("watch_first"));
  const log = [];
  globalThis.fetch = async (o) => { log.push(o.url); throw new Error("timeout"); };
  await assert.rejects(() => requestOrDirect(mkPhone(), CALL), /timeout/);
  const n = log.length;
  await requestOrDirect(mkPhone(), CALL); // Wi-Fi in backoff: goes to the phone
  assert.equal(log.length, n, "second tap skips the dead Wi-Fi");
  resetDirectBackoff();
});

test("gateway statuses (502/503/521-523/525/526/530) are transport failures; 504/524 and the rest answered", async () => {
  assert.deepEqual(GATEWAY_STATUSES, [502, 503, 521, 522, 523, 525, 526, 530]);
  const cfg = { localUrl: "http://l", externalUrl: "http://e", token: "t" };
  for (const code of GATEWAY_STATUSES) {
    resetDirectBackoff();
    const urls = [];
    globalThis.fetch = async (o) => (urls.push(o.url), o.url.startsWith("http://l") ? { status: code, body: "x" } : { status: 200, body: "{}" });
    await directHaRequest("/api/states", {}, cfg);
    assert.deepEqual(urls, ["http://l/api/states", "http://e/api/states"], `${code}: next URL`);
    urls.length = 0;
    await directHaRequest("/api/states", {}, cfg); // lastGoodBase is the external URL, not the gateway one
    assert.deepEqual(urls, ["http://e/api/states"]);
    // a write is repeated on the next URL: the first never reached HA
    resetDirectBackoff();
    urls.length = 0;
    await directHaRequest("/api/services/a/b", { method: "POST", write: true }, cfg);
    assert.equal(urls.length, 2, `${code}: write retried`);
  }
  for (const code of [504, 524, 500, 401]) {
    resetDirectBackoff();
    const urls = [];
    globalThis.fetch = async (o) => (urls.push(o.url), { status: code, body: "x" });
    await assert.rejects(() => directHaRequest("/api/states", {}, cfg), new RegExp(`HTTP ${code}`));
    assert.equal(urls.length, 1, `${code}: answered`);
  }
  resetDirectBackoff();
});

test("requestOrDirect: a gateway status is a transport failure (Wi-Fi backoff, next route, writes repeated)", async () => {
  resetDirectBackoff();
  saveDirectConfig(cfgOf("watch_first"));
  const log = [];
  globalThis.fetch = async (o) => (log.push(o.url), { status: 530, body: "" });
  const phone = mkPhone();
  assert.equal((await requestOrDirect(phone, GET)).name, "BLE");
  const n = log.length;
  await requestOrDirect(phone, CALL);
  assert.equal(log.length, n, "backoff started by the gateway error");
  resetDirectBackoff();
  // a write: direct 530 does not reach HA, so the phone is tried
  const phone2 = mkPhone();
  await requestOrDirect(phone2, CALL);
  assert.equal(phone2.asked.length, 1);
  // "HTTP 530" from the phone: not an HA answer, so the Wi-Fi is tried next
  resetDirectBackoff();
  saveDirectConfig(cfgOf("phone_first"));
  globalThis.fetch = okFetch();
  const gw = { request: async () => { throw new Error("HTTP 530"); } };
  assert.equal((await requestOrDirect(gw, GET)).state, "on");
  const gwWrite = { request: async () => { throw new Error("HTTP 502"); } };
  assert.deepEqual(await requestOrDirect(gwWrite, CALL), { ok: true });
  // 504 from the phone is still "answered"
  await assert.rejects(() => requestOrDirect({ request: async () => { throw new Error("HTTP 504"); } }, GET), /HTTP 504/);
  resetDirectBackoff();
});
