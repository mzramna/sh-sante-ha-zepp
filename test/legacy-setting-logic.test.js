// Pure helpers of the legacy phone settings page (legacy/setting/logic.js): masking, token input, filters, pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as logic from "../legacy/setting/logic.js";

const {
  maskToken,
  tokenFromInput,
  urlFromInput,
  isHttpUrl,
  parseList,
  isFavorite,
  filterEntities,
  paginate,
  groupByArea,
  areaRowsOf,
  groupByEnergy,
  PAGE_SIZE,
  AREA_PAGE_SIZE,
} = logic;
const MASK = "••••••••";
const TOKEN = "SECRET-TOKEN-9x7Q";

test("maskToken: only the last 4 characters of a long token", () => {
  assert.equal(maskToken(TOKEN), MASK + "9x7Q");
  assert.equal(maskToken("abcde"), MASK + "bcde");
  assert.ok(!maskToken(TOKEN).includes("SECRET"));
});

test("maskToken: a short token shows the mask alone, never itself", () => {
  assert.equal(maskToken("abcd"), MASK);
  assert.equal(maskToken("ab"), MASK);
});

test("maskToken: empty or missing token gives an empty field", () => {
  assert.equal(maskToken(""), "");
  assert.equal(maskToken(null), "");
  assert.equal(maskToken(undefined), "");
});

test("tokenFromInput: empty, blank or the shown mask keeps the stored token", () => {
  assert.equal(tokenFromInput("", TOKEN), null);
  assert.equal(tokenFromInput("   ", TOKEN), null);
  assert.equal(tokenFromInput(maskToken(TOKEN), TOKEN), null);
});

test("tokenFromInput: a pasted token loses every space and line break", () => {
  assert.equal(tokenFromInput(" eyJ.abc \n def\t"), "eyJ.abcdef");
});

test("tokenFromInput: a value still holding the mask is ignored, never stored", () => {
  assert.equal(tokenFromInput("••••••••9x7QeyJnew.token"), null);
  assert.equal(tokenFromInput("eyJnew ••••••••9x7Q"), null);
});

test("urlFromInput: a pasted address is trimmed", () => {
  assert.equal(urlFromInput(" https://ha.local:8123/ \n"), "https://ha.local:8123/");
  assert.equal(urlFromInput(undefined), "");
});

test("isHttpUrl: only http(s) with something after the scheme, as the modern page", () => {
  assert.equal(isHttpUrl("http://a"), true);
  assert.equal(isHttpUrl("https://a.b/c"), true);
  assert.equal(isHttpUrl("https://"), false);
  assert.equal(isHttpUrl("ws://a"), false);
  assert.equal(isHttpUrl("ftp://no"), false);
  assert.equal(isHttpUrl(""), false);
  assert.equal(isHttpUrl(undefined), false);
});

test("tokenFromInput: a new value is trimmed and saved", () => {
  assert.equal(tokenFromInput("  new-token ", TOKEN), "new-token");
  assert.equal(tokenFromInput("first", ""), "first");
  assert.equal(tokenFromInput(undefined, ""), null);
});

test("parseList: arrays pass; corrupt, missing or non-array text is empty", () => {
  assert.deepEqual(parseList('[{"key":"light.a"}]'), [{ key: "light.a" }]);
  assert.deepEqual(parseList("{not json"), []);
  assert.deepEqual(parseList('{"key":"light.a"}'), []);
  assert.deepEqual(parseList(null), []);
});

test("isFavorite: in the favorites list or flagged on the entry", () => {
  assert.equal(isFavorite({ key: "light.a" }, ["light.a"]), true);
  assert.equal(isFavorite({ key: "light.a", favorite: true }, []), true);
  assert.equal(isFavorite({ key: "light.a" }, []), false);
});

const LIST = [
  { key: "light.kitchen", title: "Kitchen" },
  { key: "switch.fan", title: "Fan", favorite: true },
  { key: "sensor.temp", title: "Temperature" },
  { key: "binary_sensor.door", title: "Front door" },
  { key: "climate.x", title: "Thermostat" },
  { key: "camera.x", title: "Cam" }, // unsupported domain
  { key: "foo.bar" }, // unsupported domain
  null, // not an entry
  { title: "no key" }, // no key
  { key: 42 }, // key not a string
];

test("filterEntities: only supported domains, whatever the filter", () => {
  const keys = filterEntities(LIST).map((i) => i.key);
  assert.deepEqual(keys, ["light.kitchen", "switch.fan", "sensor.temp", "binary_sensor.door", "climate.x"]);
  assert.deepEqual(filterEntities(LIST, { type: "bogus" }).map((i) => i.key), keys);
  assert.deepEqual(filterEntities(LIST, {}).map((i) => i.key), keys);
});

test("filterEntities: type Interactive keeps controls, Sensors keeps sensors, All keeps both", () => {
  const interactive = filterEntities(LIST, { type: "interactive" }).map((i) => i.key);
  assert.deepEqual(interactive, ["light.kitchen", "switch.fan", "climate.x"]);
  const sensors = filterEntities(LIST, { type: "sensors" }).map((i) => i.key);
  assert.deepEqual(sensors, ["sensor.temp", "binary_sensor.door"]);
  assert.equal(filterEntities(LIST, { type: "all" }).length, 5);
});

test("filterEntities: text matches id or title, ignoring case and spaces", () => {
  assert.deepEqual(filterEntities(LIST, { search: "  KITCHEN " }).map((i) => i.key), ["light.kitchen"]);
  assert.deepEqual(filterEntities(LIST, { search: "sensor." }).map((i) => i.key), ["sensor.temp", "binary_sensor.door"]);
  assert.deepEqual(filterEntities(LIST, { search: "front" }).map((i) => i.key), ["binary_sensor.door"]);
  assert.deepEqual(filterEntities(LIST, { search: "nothing" }), []);
  assert.equal(filterEntities(LIST, { search: "" }).length, 5);
});

test("filterEntities: favorites only, by favorites list or by the entry flag", () => {
  assert.deepEqual(filterEntities(LIST, { onlyFavorites: true }).map((i) => i.key), ["switch.fan"]);
  assert.deepEqual(
    filterEntities(LIST, { onlyFavorites: true, favorites: ["sensor.temp"] }).map((i) => i.key),
    ["switch.fan", "sensor.temp"]
  );
});

test("filterEntities: type, text and favorites combine", () => {
  const out = filterEntities(LIST, { type: "sensors", search: "temp", onlyFavorites: true, favorites: ["sensor.temp"] });
  assert.deepEqual(out.map((i) => i.key), ["sensor.temp"]);
  assert.deepEqual(filterEntities(LIST, { type: "interactive", search: "temp" }), []);
});

const AREA_LIST = [
  { key: "light.living", title: "Living", area_id: "living", area_name: "Living Room" },
  { key: "switch.kitchen", title: "Kitchen", area_id: "kitchen", area_name: "Kitchen" },
  { key: "sensor.hall", title: "Hall" },
  { key: "camera.x", title: "Unsupported", area_id: "living", area_name: "Living Room" },
];

test("groupByArea: supported entities by area, sorted, unassigned last", () => {
  const groups = groupByArea(AREA_LIST);
  assert.deepEqual(groups.map((g) => g.name), ["Kitchen", "Living Room", "No Area"]);
  assert.deepEqual(groups[1].entities.map((e) => e.key), ["light.living"]);
  assert.equal(groups[2].area_id, "unassigned");
  assert.deepEqual(groupByArea(null), []);
});

test("areaRowsOf: one row per area name and one per entity, for pagination", () => {
  const rows = areaRowsOf(AREA_LIST);
  assert.deepEqual(rows.map((r) => (r.kind === "area" ? r.group.name : r.item.key)), [
    "Kitchen",
    "switch.kitchen",
    "Living Room",
    "light.living",
    "No Area",
    "sensor.hall",
  ]);
  assert.equal(AREA_PAGE_SIZE, 10);
});

test("groupByEnergy: the same classifier as the energy page and the modern settings", () => {
  const groups = groupByEnergy([
    { key: "sensor.power", title: "Power", unit: "W" },
    { key: "sensor.water", title: "Water", unit: "L" },
    { key: "sensor.gas", title: "Gas", device_class: "gas" },
    { key: "sensor.counter", title: "Counter", state_class: "total_increasing" },
    { key: "sensor.temp", title: "Kitchen", unit: "°C" },
    { key: "light.lamp", title: "Lamp", unit: "W" },
  ]);
  assert.deepEqual(groups.electricity.map((e) => e.key), ["sensor.power"]);
  assert.deepEqual(groups.water.map((e) => e.key), ["sensor.water"]);
  assert.deepEqual(groups.gas.map((e) => e.key), ["sensor.gas"]);
  assert.deepEqual(groups.other.map((e) => e.key), ["sensor.counter"]);
});

test("paginate: empty list is one empty page", () => {
  assert.deepEqual(paginate([], "5"), { items: [], page: 1, totalPages: 1, total: 0 });
});

test("paginate: 20 fit on one page, the 21st starts a second", () => {
  const list = Array.from({ length: 21 }, (_, i) => i);
  assert.equal(PAGE_SIZE, 20);
  assert.deepEqual(paginate(list.slice(0, 20), "1"), { items: list.slice(0, 20), page: 1, totalPages: 1, total: 20 });
  const second = paginate(list, "2");
  assert.deepEqual(second.items, [20]);
  assert.equal(second.totalPages, 2);
  assert.equal(second.total, 21);
});

test("paginate: the page number is clamped to the existing pages", () => {
  const list = Array.from({ length: 45 }, (_, i) => i);
  assert.equal(paginate(list, "99").page, 3);
  assert.equal(paginate(list, "0").page, 1);
  assert.equal(paginate(list, "-4").page, 1);
  assert.equal(paginate(list, "abc").page, 1);
  assert.equal(paginate(list, null).page, 1);
  assert.equal(paginate(list, undefined).items.length, 20);
});

test("paginate: a custom page size", () => {
  const out = paginate([1, 2, 3, 4, 5], 2, 2);
  assert.deepEqual(out, { items: [3, 4], page: 2, totalPages: 3, total: 5 });
});
