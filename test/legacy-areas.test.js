// Legacy Areas page (API 1.0): entities grouped by area name, unassigned last, empty and error states,
// details for lights and media players, and the Areas entry on the home page.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { flush, installHm, openLegacy } from "./helpers/legacy.js";

const PAGE = "legacy/page/areas/index.page.js";

const entity = (key, title, state, area) => ({
  key,
  title,
  state,
  type: key.split(".")[0],
  area_id: area ? area.toLowerCase() : "",
  area_name: area || "",
});

let hm;
beforeEach(() => {
  hm = installHm();
});

const headers = (names) => hm.texts().filter((x) => names.includes(x));

test("entities are grouped under their area name, areas sorted by name", async () => {
  hm.respond({
    GET_ENTITY_LIST: {
      result: [
        entity("light.a", "Lamp", "on", "Kitchen"),
        entity("sensor.t", "Temp", "21", "Bedroom"),
        entity("switch.x", "Fan", "off", "Kitchen"),
      ],
    },
  });
  await openLegacy(PAGE);
  assert.deepEqual(headers(["Bedroom", "Kitchen"]), ["Bedroom", "Kitchen"]);
  const texts = hm.texts();
  assert.ok(texts.indexOf("Temp") < texts.indexOf("Kitchen"), "Bedroom group comes before Kitchen");
  assert.ok(texts.indexOf("Lamp") < texts.indexOf("Fan"), "entities keep their order inside an area");
});

test("entities without an area are listed last, under No Area", async () => {
  hm.respond({
    GET_ENTITY_LIST: {
      result: [
        entity("switch.loose", "Loose", "on", ""),
        entity("sensor.t", "Temp", "21", "Kitchen"),
      ],
    },
  });
  await openLegacy(PAGE);
  assert.deepEqual(headers(["Kitchen", "No Area"]), ["Kitchen", "No Area"]);
  const texts = hm.texts();
  assert.ok(texts.indexOf("Temp") < texts.indexOf("Loose"), "the unassigned entity is last");
});

test("an empty list shows that there are no areas", async () => {
  hm.respond({ GET_ENTITY_LIST: { result: [] } });
  await openLegacy(PAGE);
  assert.ok(hm.texts().includes("No areas"));
});

test("a light or media player gets a details button that opens its page, other rows have none", async () => {
  hm.respond({
    GET_ENTITY_LIST: {
      result: [entity("light.a", "Lamp", "on", "Kitchen"), entity("switch.x", "Fan", "off", "Kitchen")],
    },
  });
  await openLegacy(PAGE);
  const buttons = hm.widgets.filter((w) => w.type === "BUTTON");
  assert.equal(buttons.length, 1, "only the light has details");
  hm.click(buttons[0]);
  const route = hm.routes.at(-1);
  assert.equal(route.type, "gotoPage");
  assert.equal(route.file, "page/light/index.page");
  assert.equal(JSON.parse(route.param).key, "light.a");
});

test("an error from the watch request shows the error", async () => {
  hm.respond({ GET_ENTITY_LIST: { error: "boom" } });
  await openLegacy(PAGE);
  assert.ok(hm.findText("An error occurred"), "error heading drawn");
  assert.ok(hm.findText("boom"), "error text drawn");
});

test("a rejected request shows a generic error", async () => {
  hm.respond({ GET_ENTITY_LIST: () => new Error("network down") });
  await openLegacy(PAGE);
  assert.ok(hm.findText("An error occurred"));
});

test("without a BLE connection nothing is requested", async () => {
  hm = installHm({ bleConnected: false });
  hm.respond({ GET_ENTITY_LIST: { result: [] } });
  await openLegacy(PAGE);
  assert.equal(hm.requests.length, 0);
  assert.ok(hm.findText("No connection to"));
});

test("the home page has an Areas entry that opens the areas page", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [] },
  });
  const page = await openLegacy("legacy/page/home/index.page.js");
  assert.ok(hm.texts().includes("Areas"), "Areas heading");
  const open = hm.widgets.filter((w) => w.type === "BUTTON" && w.props.text === "Open");
  assert.equal(open.length, 2, "energy and areas each have an Open button");
  hm.click(open[1]);
  assert.deepEqual(hm.routes.at(-1), { type: "gotoPage", file: "page/areas/index.page" });
  page.onDestroy();
});

test("a reply that arrives after leaving the page draws nothing", async () => {
  let answer;
  hm.respond({ GET_ENTITY_LIST: () => new Promise((resolve) => (answer = resolve)) });
  const page = await openLegacy(PAGE);
  page.onDestroy();
  const drawn = hm.widgets.length;
  answer({ result: [entity("light.a", "Lamp", "on", "Kitchen")] });
  await flush();
  assert.equal(hm.widgets.length, drawn, "nothing is drawn on the next page");
  assert.ok(!hm.texts().includes("Kitchen"));
});

test("a failure after leaving the page is not drawn either", async () => {
  let fail;
  hm.respond({ GET_ENTITY_LIST: () => new Promise((_, reject) => (fail = reject)) });
  const page = await openLegacy(PAGE);
  page.onDestroy();
  const drawn = hm.widgets.length;
  fail(new Error("late"));
  await flush();
  assert.equal(hm.widgets.length, drawn);
});
