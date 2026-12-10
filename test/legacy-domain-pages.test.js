// Legacy (API 1.0) pages for climate, cover, fan, lock, vacuum and alarm: what they draw and
// the CALL_SERVICE each control sends; plus how devices and home open them.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy, flush } from "./helpers/legacy.js";

let hm;
beforeEach(() => {
  hm = installHm();
});

// Destroys a page and drops its widgets (the harness keeps them), so a second page starts clean.
const close = (page) => {
  page.onDestroy();
  hm.widgets.length = 0;
};
const sent = () => hm.requests.filter((r) => r.method === "CALL_SERVICE");
const btn = (text) => hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === text);
const entity = (key, state, attributes = {}) => ({ key, title: key, state, type: key.split(".")[0], attributes });

// Opens a page whose GET_ENTITY answers `ent` (and again after each action); services are accepted.
async function open(file, ent) {
  hm.respond({ GET_ENTITY: () => ({ result: ent }), CALL_SERVICE: { result: [] } });
  return openLegacy(`legacy/page/${file}/index.page.js`, { key: ent.key, title: ent.title, state: ent.state, type: ent.type });
}

test("an error from GET_ENTITY is shown", async () => {
  hm.respond({ GET_ENTITY: { error: "boom" } });
  await openLegacy("legacy/page/lock/index.page.js", { key: "lock.a", type: "lock" });
  assert.ok(hm.findText("boom"));
  hm.respond({ GET_ENTITY: new Error("ble") });
  await openLegacy("legacy/page/lock/index.page.js", { key: "lock.a", type: "lock" });
  assert.ok(hm.findText("ble"));
});

test("climate: modes, set_hvac_mode and one debounced set_temperature", async () => {
  const page = await open("climate", entity("climate.hall", "heat", {
    hvac_modes: ["off", "heat", "cool", "auto", "dry"], temperature: 21, current_temperature: 19, min_temp: 7, max_temp: 22, target_temp_step: 0.5,
  }));
  assert.ok(btn("Heat") && btn("Off") && !btn("Dry") && !btn("dry"));
  assert.ok(hm.findText("Current 19°"));
  hm.click(btn("Cool"));
  await flush();
  assert.deepEqual(sent()[0], { method: "CALL_SERVICE", domain: "climate", service: "set_hvac_mode", entity_id: "climate.hall", data: { hvac_mode: "cool" } });

  hm.click(btn("+"));
  hm.click(btn("+"));
  hm.click(btn("+")); // 22: at max, ignored
  assert.ok(hm.findText("22°"));
  assert.equal(sent().length, 1, "nothing sent before the debounce settles");
  hm.tickTimers();
  await flush();
  assert.equal(sent().length, 2);
  assert.deepEqual(sent()[1].data, { temperature: 22 });
  page.onDestroy();
});

test("climate without a target temperature draws no stepper", async () => {
  const page = await open("climate", entity("climate.x", "off", { hvac_modes: ["off"] }));
  assert.equal(btn("+"), undefined);
  page.onDestroy();
});

test("cover: buttons follow supported_features, position steps by 10", async () => {
  const page = await open("cover", entity("cover.blind", "open", { supported_features: 15, current_position: 40 }));
  hm.click(btn("Open"));
  hm.click(btn("Stop"));
  hm.click(btn("Close"));
  await flush();
  assert.deepEqual(sent().map((r) => r.service), ["open_cover", "stop_cover", "close_cover"]);
  hm.click(btn("-"));
  assert.ok(hm.findText("30%"));
  hm.tickTimers();
  await flush();
  assert.deepEqual(sent().at(-1), { method: "CALL_SERVICE", domain: "cover", service: "set_cover_position", entity_id: "cover.blind", data: { position: 30 } });
  close(page);
  const only = await open("cover", entity("cover.gate", "closed", { supported_features: 1 }));
  assert.ok(btn("Open") && !btn("Stop") && !btn("-"));
  only.onDestroy();
});

test("fan: power toggles, oscillate flips, speed steps", async () => {
  const page = await open("fan", entity("fan.vent", "on", { percentage: 50, percentage_step: 25, oscillating: false }));
  hm.click(btn("Turn off"));
  hm.click(btn("Oscillate"));
  hm.click(btn("+"));
  hm.tickTimers();
  await flush();
  assert.deepEqual(sent().map((r) => [r.service, r.data]), [
    ["toggle", {}], ["oscillate", { oscillating: true }], ["set_percentage", { percentage: 75 }],
  ]);
  close(page);
  const plain = await open("fan", entity("fan.simple", "off"));
  assert.ok(btn("Turn on") && !btn("Turn off") && !btn("Oscillate") && !btn("+"));
  plain.onDestroy();
});

test("lock: locking goes straight through, unlocking needs two taps", async () => {
  const page = await open("lock", entity("lock.door", "unlocked"));
  hm.click(btn("Lock"));
  await flush();
  assert.equal(sent()[0].service, "lock");
  page.onDestroy();

  const locked = await open("lock", entity("lock.door", "locked"));
  hm.click(btn("Unlock"));
  assert.ok(btn("Tap again to confirm"));
  assert.equal(sent().length, 1, "first tap only arms");
  hm.click(btn("Tap again to confirm"));
  await flush();
  assert.deepEqual(sent()[1], { method: "CALL_SERVICE", domain: "lock", service: "unlock", entity_id: "lock.door", data: {} });
  locked.onDestroy();
});

test("lock: the confirmation expires", async () => {
  const page = await open("lock", entity("lock.door", "locked"));
  hm.click(btn("Unlock"));
  hm.tickTimers();
  assert.ok(btn("Unlock"));
  assert.equal(sent().length, 0);
  page.onDestroy();
});

test("vacuum: only the supported commands, battery shown", async () => {
  const page = await open("vacuum", entity("vacuum.robo", "docked", { battery_level: 80, supported_features: 4 | 16 }));
  assert.ok(hm.findText("Battery 80%"));
  assert.ok(btn("Pause") && btn("Dock") && !btn("Start") && !btn("Locate"));
  hm.click(btn("Dock"));
  await flush();
  assert.equal(sent()[0].service, "return_to_base");
  close(page);
  const old = await open("vacuum", entity("vacuum.old", "docked"));
  assert.ok(btn("Start") && btn("Pause") && btn("Dock") && btn("Locate"));
  hm.click(btn("Start"));
  hm.click(btn("Locate"));
  await flush();
  assert.deepEqual(sent().slice(1).map((r) => r.service), ["start", "locate"]);
  old.onDestroy();
});

test("alarm without a code: arm home/away and a two-tap disarm", async () => {
  const page = await open("alarm", entity("alarm_control_panel.home", "disarmed"));
  hm.click(btn("Arm home"));
  hm.click(btn("Arm away"));
  hm.click(btn("Disarm"));
  assert.equal(sent().length, 2, "disarm only armed itself");
  hm.click(btn("Tap again to confirm"));
  await flush();
  assert.deepEqual(sent().map((r) => [r.domain, r.service]), [
    ["alarm_control_panel", "alarm_arm_home"], ["alarm_control_panel", "alarm_arm_away"], ["alarm_control_panel", "alarm_disarm"],
  ]);
  page.onDestroy();
});

test("alarm with a code: only what the policy allows, plus a notice", async () => {
  const page = await open("alarm", entity("alarm_control_panel.home", "disarmed", { code_format: "number", code_arm_required: true }));
  assert.ok(hm.findText("Code required"));
  assert.ok(!btn("Arm home") && !btn("Disarm"));
  close(page);
  const armOnly = await open("alarm", entity("alarm_control_panel.home", "disarmed", { code_format: "number", code_arm_required: false }));
  assert.ok(btn("Arm home") && !btn("Disarm"));
  armOnly.onDestroy();
});

test("a service error is shown, and nothing is drawn or sent after the page is destroyed", async () => {
  const page = await open("lock", entity("lock.door", "unlocked"));
  hm.respond({ GET_ENTITY: () => ({ result: entity("lock.door", "unlocked") }), CALL_SERVICE: { error: "denied" } });
  hm.click(btn("Lock"));
  await flush();
  assert.ok(hm.findText("denied"));
  hm.respond({ GET_ENTITY: () => ({ result: entity("lock.door", "unlocked") }), CALL_SERVICE: new Error("ble") });
  await page.act("lock");
  assert.ok(hm.findText("ble"));
  page.onDestroy();
  assert.equal(await page.act("lock"), false);
  assert.equal(page.later(10, () => {}), null);
  await page.load();
  page.debounced("k", () => assert.fail("sent after destroy"))(1);
});

test("a debounced change still waiting is sent on destroy", async () => {
  const page = await open("fan", entity("fan.vent", "on", { percentage: 50 }));
  hm.click(btn("+"));
  page.onDestroy();
  await flush();
  assert.equal(sent().at(-1).service, "set_percentage");
});

test("a fired debounce leaves no timer id behind", async () => {
  const page = await open("fan", entity("fan.vent", "on", { percentage: 50 }));
  hm.click(btn("+"));
  assert.equal(Object.keys(page.state.debounce).length, 1);
  hm.tickTimers();
  await flush();
  assert.deepEqual(page.state.debounce, {});
  page.onDestroy();
});

test("after an action the entity is reloaded", async () => {
  let state = "unlocked";
  hm.respond({ GET_ENTITY: () => ({ result: entity("lock.door", state) }), CALL_SERVICE: () => ((state = "locked"), { result: [] }) });
  const page = await openLegacy("legacy/page/lock/index.page.js", { key: "lock.door", type: "lock" });
  hm.click(btn("Lock"));
  await flush();
  hm.tickTimers();
  await flush();
  assert.ok(btn("Unlock"), "redrawn with the new state");
  page.onDestroy();
});

test("devices lists the control domains with a details button to the right page", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [
      { key: "climate.hall", title: "Hall", state: "heat", type: "climate" },
      { key: "alarm_control_panel.home", title: "Alarm", state: "disarmed", type: "alarm_control_panel" },
      { key: "lock.door", title: "Door", state: "locked", type: "lock" },
      { key: "sensor.t", title: "T", state: "1", type: "sensor" },
    ] },
  });
  const page = await openLegacy("legacy/page/devices/index.page.js");
  const details = hm.widgets.filter((w) => w.type === "BUTTON" && w.props.text === "Details");
  assert.equal(details.length, 3);
  details.forEach((d) => hm.click(d));
  assert.deepEqual(hm.routes.map((r) => r.file), ["page/climate/index.page", "page/alarm/index.page", "page/lock/index.page"]);
  assert.equal(JSON.parse(hm.routes[1].param).key, "alarm_control_panel.home");
  page.onDestroy();
});

test("home opens a favourite control domain from its details button", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [{ key: "alarm_control_panel.home", title: "Alarm", state: "disarmed", type: "alarm_control_panel", favorite: true }] },
  });
  const page = await openLegacy("legacy/page/home/index.page.js");
  hm.click(hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === "Details"));
  assert.equal(hm.routes.at(-1).file, "page/alarm/index.page");
  page.onDestroy();
});

// Pages are laid out on a 480 grid and scaled uniformly (entity-page K), so the 480 circle also covers 466/454 and square screens.
test("climate: with 4 modes every button stays inside the chord of a round 480 screen", async () => {
  const page = await open("climate", entity("climate.hall", "heat", { hvac_modes: ["off", "heat", "cool", "auto"], temperature: 21 }));
  const row = hm.widgets.filter((w) => w.type === "BUTTON" && ["Off", "Heat", "Cool", "Auto"].includes(w.props.text));
  assert.equal(row.length, 4);
  for (const { props: p } of row) {
    const half = Math.sqrt(240 * 240 - Math.max(Math.abs(p.y - 240), Math.abs(p.y + p.h - 240)) ** 2);
    assert.ok(p.x >= 240 - half && p.x + p.w <= 240 + half, `button at x=${p.x} is cut off`);
  }
  page.onDestroy();
});
