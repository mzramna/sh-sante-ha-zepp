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

test("more than 8 rows are paged, 8 rows per page, with Prev and Next", async () => {
  const many = Array.from({ length: 8 }, (_, i) => entity(`switch.e${i + 1}`, `E${i + 1}`, "off", "Kitchen"));
  hm.respond({ GET_ENTITY_LIST: { result: many } }); // 1 area header + 8 entities = 9 rows
  const page = await openLegacy(PAGE);
  assert.ok(hm.findText("1 / 2"), "two pages");
  assert.ok(hm.texts().includes("E7") && !hm.texts().includes("E8"), "page 1 ends at the 7th entity");
  assert.equal(hm.findText("Prev"), undefined, "no Prev on the first page");
  hm.click(hm.widgets.find((w) => w.props.text === "Next"));
  assert.ok(hm.findText("2 / 2"));
  assert.ok(hm.texts().includes("E8") && !hm.texts().includes("E7"), "page 2 holds the rest");
  assert.equal(hm.findText("Next"), undefined, "no Next on the last page");
  hm.click(hm.widgets.find((w) => w.props.text === "Prev"));
  assert.ok(hm.findText("1 / 2") && hm.texts().includes("E1"));
  page.onDestroy();
});

test("a page that starts inside an area repeats that area's header before its entities", async () => {
  const nine = Array.from({ length: 9 }, (_, i) => entity(`switch.e${i + 1}`, `E${i + 1}`, "off", "Kitchen"));
  hm.respond({ GET_ENTITY_LIST: { result: nine } }); // 1 area header + 9 entities = 10 rows
  const page = await openLegacy(PAGE);
  hm.click(hm.widgets.find((w) => w.props.text === "Next"));
  assert.ok(hm.findText("2 / 2"));
  const texts = hm.texts();
  assert.ok(texts.includes("Kitchen"), "the area header is repeated");
  assert.equal(texts.indexOf("Kitchen"), texts.lastIndexOf("Kitchen"), "the header is drawn once on this page");
  assert.ok(texts.indexOf("Kitchen") < texts.indexOf("E8"), "Kitchen comes before the first entity of page 2");
  assert.ok(texts.includes("E9"));
  page.onDestroy();
});

test("8 rows or fewer have no pagination controls", async () => {
  hm.respond({ GET_ENTITY_LIST: { result: [entity("switch.a", "A", "off", "Kitchen")] } });
  await openLegacy(PAGE);
  assert.equal(hm.findText(" / "), undefined);
  assert.equal(hm.findText("Next"), undefined);
});

test("exactly 8 rows (1 header + 7 entities) fit on one page with no controls", async () => {
  const seven = Array.from({ length: 7 }, (_, i) => entity(`switch.e${i + 1}`, `E${i + 1}`, "off", "Kitchen"));
  hm.respond({ GET_ENTITY_LIST: { result: seven } });
  const page = await openLegacy(PAGE);
  assert.ok(hm.texts().includes("E7"), "the 7th entity is drawn");
  assert.equal(hm.findText(" / "), undefined, "no page counter");
  assert.equal(hm.findText("Next"), undefined, "no Next");
  page.onDestroy();
});

test("the page ends with a spacer of the top and bottom offset", async () => {
  hm.respond({ GET_ENTITY_LIST: { result: [entity("switch.a", "A", "off", "Kitchen")] } });
  await openLegacy(PAGE);
  const spacer = hm.widgets.at(-1);
  assert.equal(spacer.type, "TEXT");
  assert.equal(spacer.props.h, 46, "TOP_BOTTOM_OFFSET");
  assert.equal(spacer.props.text, undefined, "no text");
});

test("raw states are translated (unavailable included)", async () => {
  hm.respond({ GET_ENTITY_LIST: { result: [entity("light.a", "Lamp", "unavailable", "Kitchen"), entity("switch.b", "Fan", "off", "Kitchen")] } });
  await openLegacy(PAGE);
  assert.ok(!hm.texts().includes("unavailable") && !hm.texts().includes("off"));
});
