// Legacy light page (API 1.0): modes, swipe, tap outside, crown, debounced LIGHT_SET, release on destroy.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy, flush } from "./helpers/legacy.js";

const PAGE = "legacy/page/light/index.page.js";
const KELVIN = { color_temp_kelvin: 4000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500 };
const light = (attributes = {}, state = "on") => ({
  key: "light.lamp", title: "Lamp", state, type: "light",
  attributes: { brightness: 50, ...attributes },
});
const item = { key: "light.lamp", title: "Lamp", state: "on", type: "light" };

let hm;
beforeEach(() => {
  hm = installHm();
});

// GET_ENTITY answers with the entity; the writes are accepted.
function answer(entity) {
  hm.respond({
    GET_ENTITY: () => ({ result: entity }),
    LIGHT_SET: { result: [] },
    TOGGLE_SWITCH: { result: [] },
  });
}

const modeLabel = () => hm.texts().find((x) => /^(Brightness|Color temperature|Color)( \(\d\/\d\))?$/.test(x));
const sent = (method) => hm.requests.filter((r) => r.method === method);

test("only the modes the light supports are shown", async () => {
  answer(light({ supported_color_modes: ["brightness"] }));
  await openLegacy(PAGE, item);
  assert.equal(modeLabel(), "Brightness", "one mode: no index");
});

test("several modes get an index label", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp"], ...KELVIN }));
  await openLegacy(PAGE, item);
  assert.equal(modeLabel(), "Brightness (1/2)");
});

test("an on/off light has no mode and no ring", async () => {
  answer(light({ supported_color_modes: ["onoff"] }));
  await openLegacy(PAGE, item);
  assert.equal(modeLabel(), undefined);
  assert.equal(hm.widgets.some((w) => w.type === "ARC"), false);
});

test("swipe left cycles through the modes with wrap-around", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp", "hs"], hs_color: [120, 100], ...KELVIN }));
  await openLegacy(PAGE, item);
  assert.equal(modeLabel(), "Brightness (1/3)");
  assert.equal(hm.swipe("LEFT"), true);
  assert.equal(modeLabel(), "Color temperature (2/3)");
  hm.swipe("LEFT");
  assert.equal(modeLabel(), "Color (3/3)");
  hm.swipe("LEFT");
  assert.equal(modeLabel(), "Brightness (1/3)");
});

test("swipe right goes back, and is not consumed on the first mode", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp"], ...KELVIN }));
  await openLegacy(PAGE, item);
  assert.equal(hm.swipe("RIGHT"), false, "nothing to go back to: the system handles it");
  assert.equal(modeLabel(), "Brightness (1/2)");
  hm.swipe("LEFT");
  assert.equal(hm.swipe("RIGHT"), true);
  assert.equal(modeLabel(), "Brightness (1/2)");
});

test("a tap outside the controls moves to the next mode", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp"], ...KELVIN }));
  await openLegacy(PAGE, item);
  const outside = hm.widgets.find((w) => w.type === "FILL_RECT" && w.props.w === 480);
  hm.click(outside);
  assert.equal(modeLabel(), "Color temperature (2/2)");
});

test("the crown changes the current value and sends one debounced LIGHT_SET", async () => {
  answer(light({ supported_color_modes: ["brightness"] }));
  await openLegacy(PAGE, item);
  assert.equal(hm.spinTurn(-1), true);
  assert.equal(hm.spinTurn(-1), true);
  assert.ok(hm.findText("70%"), "the ring shows the new value at once");
  assert.equal(sent("LIGHT_SET").length, 0, "not sent while the user is still turning");

  hm.tickTimers();
  await flush();
  const [call] = sent("LIGHT_SET");
  assert.equal(sent("LIGHT_SET").length, 1);
  assert.equal(call.entity_id, "light.lamp");
  assert.equal(call.service, "light");
  assert.deepEqual(JSON.parse(call.value), { brightness_pct: 70 });
});

test("clockwise (negative degree) increases, counter-clockwise decreases", async () => {
  answer(light({ supported_color_modes: ["brightness"] }));
  await openLegacy(PAGE, item);
  hm.spinTurn(-1);
  assert.ok(hm.findText("60%"));
  hm.spinTurn(1);
  assert.ok(hm.findText("50%"));
});

test("the colour temperature mode steps by 250 K and sends color_temp_kelvin", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp"], ...KELVIN }));
  await openLegacy(PAGE, item);
  hm.swipe("LEFT");
  hm.spinTurn(-1);
  hm.tickTimers();
  await flush();
  assert.deepEqual(JSON.parse(sent("LIGHT_SET")[0].value), { color_temp_kelvin: 4250 });
});

test("a turn at the limit changes nothing and sends nothing", async () => {
  answer(light({ supported_color_modes: ["brightness"], brightness: 100 }));
  await openLegacy(PAGE, item);
  assert.equal(hm.spinTurn(-1), false);
  hm.tickTimers();
  assert.equal(sent("LIGHT_SET").length, 0);
});

test("the centre value and the power button both toggle the light", async () => {
  answer(light({ supported_color_modes: ["brightness"] }));
  await openLegacy(PAGE, item);
  hm.click(hm.findText("50%"));
  assert.equal(sent("TOGGLE_SWITCH")[0].value, false);
  hm.click(hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === "On"));
  assert.equal(sent("TOGGLE_SWITCH")[1].value, false);
  await flush();
});

test("crown and swipe are registered once and redraws do not register again", async () => {
  answer(light({ supported_color_modes: ["brightness", "color_temp"], ...KELVIN }));
  const page = await openLegacy(PAGE, item);
  assert.ok(hm.spin && hm.gesture, "both listeners are set");
  hm.swipe("LEFT");
  assert.equal(hm.ignoredRegistrations, 0, "unregister before register: nothing dropped");
  assert.ok(hm.spin && hm.gesture);
  page.onDestroy();
});

test("leaving the page releases crown and gesture and sends the change still waiting", async () => {
  answer(light({ supported_color_modes: ["brightness"] }));
  const page = await openLegacy(PAGE, item);
  hm.spinTurn(-1);
  page.onDestroy();
  assert.equal(hm.spin, null);
  assert.equal(hm.gesture, null);
  assert.deepEqual(JSON.parse(sent("LIGHT_SET")[0].value), { brightness_pct: 60 });
  assert.equal(hm.timers.size, 0, "the debounce timer is stopped");
});

test("lightLayout keeps every control on a 194x368 screen and keeps 480 px as before", async () => {
  const { lightLayout } = await import("../legacy/lib/light-modes.js");
  for (const [w, h] of [[194, 368], [336, 384], [480, 480]]) {
    const l = lightLayout(w, h);
    assert.ok(l.ringY + l.ring + 8 + 56 <= h, `buttons fit vertically ${w}x${h}`);
    assert.ok(l.ring <= w - 40 && l.stepW * 2 + 20 <= w && l.btnW * 2 + 20 <= w, `fit horizontally ${w}x${h}`);
  }
  assert.deepEqual(lightLayout(480, 480), { ring: 220, ringY: 176, stepW: 120, btnW: 160 });
});
