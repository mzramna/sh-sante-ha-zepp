import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy } from "./helpers/legacy.js";

const PAGES = {
  home: "legacy/page/home/index.page.js",
  devices: "legacy/page/devices/index.page.js",
  scripts: "legacy/page/scripts/index.page.js",
  sensors: "legacy/page/sensors/index.page.js",
};

let hm;
beforeEach(() => {
  hm = installHm();
  hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false } });
});

const rect = (w) => ({ x: w.props.x, y: w.props.y, w: w.props.w, h: w.props.h });
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function assertNoTouchOverlap() {
  const switches = hm.widgets.filter((w) => w.type === "SLIDE_SWITCH");
  const buttons = hm.widgets.filter((w) => w.type === "BUTTON");
  assert.ok(switches.length > 0, "a switch is drawn");
  assert.ok(buttons.some((b) => b.props.text === "Details"), "a details button is drawn");
  for (const s of switches) {
    for (const b of buttons) {
      assert.equal(overlaps(rect(s), rect(b)), false, `details "${b.props.text}" covers the switch at y=${s.props.y}`);
    }
  }
}

test("home: the details button does not cover the light switch", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [{ key: "light.a", title: "Lamp", state: "on", type: "light", favorite: true }] },
  });
  const page = await openLegacy(PAGES.home);
  assertNoTouchOverlap();
  page.onDestroy();
});

test("devices: the details button does not cover the light switch", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [{ key: "light.a", title: "Lamp", state: "on", type: "light" }] },
  });
  const page = await openLegacy(PAGES.devices);
  assertNoTouchOverlap();
  page.onDestroy();
});

test("scripts and sensors: the details button does not cover the light switch", async () => {
  for (const name of ["scripts", "sensors"]) {
    hm = installHm();
    hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: [] } });
    const page = await openLegacy(PAGES[name]);
    page.clearWidgets();
    page.createSwitchable({ key: "light.a", title: "Lamp", state: "on", type: "light" });
    assertNoTouchOverlap();
  }
});

// The watch font has no glyphs for these; they draw as empty boxes.
const NO_GLYPH = /[★◀▶]/u;

const entities = (type, n, extra = {}) =>
  Array.from({ length: n }, (_, i) => ({ key: `${type}.${i}`, title: `T${i}`, state: "on", type, ...extra }));

test("clock pages draw no glyph the watch font lacks (favorites, pager arrows)", async () => {
  const cases = {
    home: [{ key: "light.a", title: "Lamp", state: "on", type: "light", favorite: true }],
    devices: entities("light", 9),
    scripts: entities("script", 9),
    sensors: entities("sensor", 9, { state: "21" }),
  };
  for (const [name, list] of Object.entries(cases)) {
    hm = installHm();
    hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: list } });
    const page = await openLegacy(PAGES[name]);
    const texts = hm.texts();
    assert.ok(texts.length > 0, `${name} drew text`);
    for (const text of texts) assert.doesNotMatch(text, NO_GLYPH, `${name}: "${text}"`);
    page.onDestroy?.();
  }
});
