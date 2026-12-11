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

// Pagination: every item counted toward the 8 per page is drawn (no gaps), and nothing is dropped.
const titles = () => hm.widgets.filter((w) => w.type === "TEXT" && /^Item \d+$/.test(w.props.text)).map((w) => w.props.text);

test("devices: input_boolean is a switch that toggles via TOGGLE_SWITCH", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    TOGGLE_SWITCH: { result: [] },
    GET_ENTITY_LIST: { result: [{ key: "input_boolean.x", title: "X", state: "off", type: "input_boolean" }] },
  });
  const page = await openLegacy(PAGES.devices);
  const sw = hm.widgets.find((w) => w.type === "SLIDE_SWITCH");
  assert.ok(sw, "switch drawn");
  sw.props.checked_change_func(sw, true);
  const req = hm.requests.at(-1);
  assert.deepEqual([req.method, req.entity_id, req.value, req.service], ["TOGGLE_SWITCH", "input_boolean.x", true, "input_boolean"]);
  page.onDestroy();
});

test("devices: pages are full, unavailable items show state without action, unknown types are not counted", async () => {
  const list = [];
  for (let i = 0; i < 12; i++) {
    list.push({ key: `light.l${i}`, title: `Item ${i}`, state: i % 3 === 0 ? "unavailable" : "on", type: i % 2 ? "light" : "input_boolean" });
    list.push({ key: `scene.s${i}`, title: `Scene ${i}`, state: "on", type: "scene" });
  }
  hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: list } });
  const page = await openLegacy(PAGES.devices);
  assert.equal(titles().length, 8);
  assert.ok(hm.findText("Unavailable"), "unavailable state text drawn");
  page.state.currentPage = 1;
  page.createAndUpdateList();
  assert.equal(titles().length, 4, "last page holds the remaining 4, none lost");
  assert.equal(hm.widgets.filter((w) => w.type === "TEXT" && /^Scene/.test(w.props.text)).length, 0);
  page.onDestroy();
});

test("scripts: unavailable scripts are drawn (state only) so pages have no gaps", async () => {
  const list = Array.from({ length: 10 }, (_, i) => ({ key: `script.s${i}`, title: `Item ${i}`, state: i < 3 ? "unavailable" : "off", type: "script" }));
  hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: list } });
  const page = await openLegacy(PAGES.scripts);
  assert.equal(titles().length, 8);
  assert.equal(hm.widgets.filter((w) => w.type === "BUTTON" && w.props.text === "Run").length, 5);
  page.onDestroy();
});
