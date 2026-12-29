// Phone settings page of the legacy tree (legacy/setting/index.js), driven through fake components.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { load } from "./helpers/watch.js";
import { API_LEVEL, VERSION } from "../legacy/config/build.js";

const TOKEN = "SECRET-TOKEN-9x7Q";
const MASK = "••••••••";
const ENTITIES = [
  { key: "light.a", title: "A", value: true },
  { key: "switch.b", title: "B", value: false },
  { key: "sensor.s", title: "S", value: false },
  { key: "binary_sensor.d", title: "D", value: false },
  { key: "camera.x", title: "X", value: false }, // unsupported domain, never listed
];

let store;
let props;
let page;

// Components return plain objects: { type, props, children }.
function installComponents() {
  for (const type of ["View", "Text", "Button", "Toggle", "Section", "TextInput", "Select"]) {
    globalThis[type] = (props = {}, children) => ({ type, props, children });
  }
}

function nodes(tree) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(walk);
    if (n.type) out.push(n);
    walk(n.children);
  };
  walk(tree);
  return out;
}

// Every child of every array must be a component or text: null, undefined and booleans break the Zepp render.
function checkChildren(list, where) {
  list.forEach((child, i) => {
    const at = `${where}[${i}]`;
    assert.ok(child !== null && child !== undefined && typeof child !== "boolean", `bad child at ${at}: ${child}`);
    if (Array.isArray(child)) checkChildren(child, at);
    else if (typeof child === "object") checkNode(child, at);
  });
}
function checkNode(node, where) {
  if (node.children === undefined) return;
  checkChildren(Array.isArray(node.children) ? node.children : [node.children], `${where}/${node.type}`);
}

const ofType = (tree, type) => nodes(tree).filter((n) => n.type === type);
const buttons = (tree, label) => ofType(tree, "Button").filter((n) => n.props.label === label);
const button = (tree, label) => {
  const found = buttons(tree, label);
  assert.equal(found.length, 1, `Button "${label}" count`);
  return found[0];
};
const texts = (tree) => ofType(tree, "Text").map((n) => n.children);
const entityRows = (tree) => ofType(tree, "Toggle").map((n) => n.props.label).filter((l) => l.includes(" ("));
const tokenInput = (tree) => {
  const found = ofType(tree, "TextInput").filter((n) => n.props.subStyle && n.props.subStyle.overflow === "hidden");
  assert.equal(found.length, 1);
  return found[0];
};
const build = () => page.build(props);

async function open(initial = {}) {
  store = new Map(Object.entries(initial));
  props = {
    settingsStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
  page = await load("legacy/setting/index.js", "settingsPage");
  return build();
}

const list = (entities) => JSON.stringify(entities);

beforeEach(() => installComponents());

test("no tab renders null, undefined or booleans between children", async () => {
  const many = Array.from({ length: 45 }, (_, i) => ({ key: `light.l${i}`, title: `L${i}`, value: false }));
  const favs = JSON.stringify(["light.a", "switch.b"]);
  const cases = [
    { settingsActiveTab: "access", HAToken: TOKEN },
    { settingsActiveTab: "favorites", favorites: favs, entityList: list(ENTITIES) },
    { settingsActiveTab: "favorites" },
    { settingsActiveTab: "entities", entityList: list(ENTITIES) },
    { settingsActiveTab: "entities", entityList: list(many), entityPage: "2" },
    { settingsActiveTab: "entities", entityList: list(ENTITIES), filter: "zzz" },
    { settingsActiveTab: "entities" },
    { settingsActiveTab: "areas", entityList: list(ENTITIES) },
    { settingsActiveTab: "areas" },
    { settingsActiveTab: "energy", entityList: list(ENTITIES) },
    { settingsActiveTab: "energy" },
  ];
  for (const initial of cases) {
    const tree = await open(initial);
    checkChildren([tree], "page");
  }
});

test("the favorites tab moves up and down only where there is a neighbour", async () => {
  const tree = await open({
    settingsActiveTab: "favorites",
    favorites: JSON.stringify(["light.a", "switch.b"]),
    entityList: list(ENTITIES),
  });
  assert.equal(buttons(tree, "↑").length, 1);
  assert.equal(buttons(tree, "↓").length, 1);
  assert.equal(buttons(tree, "Remove").length, 2);
});

test("switching tabs saves settingsActiveTab", async () => {
  let tree = await open({ entityList: list(ENTITIES) });
  button(tree, "Entities").props.onClick();
  assert.equal(store.get("settingsActiveTab"), "entities");

  tree = build();
  assert.ok(texts(tree).includes("SearchEntities"));
  button(tree, "Favorites").props.onClick();
  assert.equal(store.get("settingsActiveTab"), "favorites");
});

test("the token field shows only the mask, never the token, in any node", async () => {
  const tree = await open({ settingsActiveTab: "access", HAToken: TOKEN });
  assert.equal(tokenInput(tree).props.value, MASK + "9x7Q");
  assert.equal(JSON.stringify(tree).includes(TOKEN), false);
  assert.equal(JSON.stringify(tree).includes("SECRET"), false);
  assert.ok(tokenInput(tree).props.subStyle.overflow === "hidden");
});

test("the token input ignores empty values and the mask shown back", async () => {
  let tree = await open({ settingsActiveTab: "access", HAToken: TOKEN });
  tokenInput(tree).props.onChange(MASK + "9x7Q");
  tokenInput(tree).props.onChange("   ");
  assert.equal(store.get("HAToken"), TOKEN);

  tokenInput(tree).props.onChange("  new-token ");
  assert.equal(store.get("HAToken"), "new-token");
  tree = build();
  assert.equal(tokenInput(tree).props.value, MASK + "oken");
});

test("the type filter saves entityTypeFilter and goes back to page 1", async () => {
  let tree = await open({ settingsActiveTab: "entities", entityList: list(ENTITIES), entityPage: "3" });
  buttons(tree, "Sensors")[0].props.onClick();
  assert.equal(store.get("entityTypeFilter"), "sensors");
  assert.equal(store.get("entityPage"), "1");

  tree = build();
  assert.deepEqual(entityRows(tree), ["S (sensor.s)", "D (binary_sensor.d)"]);
  buttons(tree, "Interactive")[0].props.onClick();
  tree = build();
  assert.deepEqual(entityRows(tree), ["A (light.a)", "B (switch.b)"]);
});

test("the text filter narrows the list by id or title", async () => {
  let tree = await open({ settingsActiveTab: "entities", entityList: list(ENTITIES), filter: "switch" });
  assert.deepEqual(entityRows(tree), ["B (switch.b)"]);

  store.set("filter", "zzz");
  tree = build();
  assert.deepEqual(entityRows(tree), []);
  assert.ok(texts(tree).includes("NoMatch"));
});

test("favorites only: the toggle saves filterFav and lists favorites", async () => {
  let tree = await open({
    settingsActiveTab: "entities",
    entityList: list(ENTITIES),
    favorites: JSON.stringify(["sensor.s"]),
  });
  assert.equal(entityRows(tree).length, 4);
  const only = ofType(tree, "Toggle").find((n) => n.props.label === "OnlyFavorites");
  only.props.onChange(true);
  assert.equal(store.get("filterFav"), "true");

  tree = build();
  assert.deepEqual(entityRows(tree), ["S (sensor.s)"]);
});

test("pagination shows only when there is more than one page", async () => {
  const twenty = Array.from({ length: 20 }, (_, i) => ({ key: `light.l${i}`, title: `L${i}` }));
  let tree = await open({ settingsActiveTab: "entities", entityList: list(twenty) });
  assert.equal(buttons(tree, "◀ Prev").length, 0);
  assert.equal(texts(tree).filter((t) => String(t).startsWith("Page ")).length, 0);

  const twentyOne = [...twenty, { key: "light.extra", title: "Extra" }];
  tree = await open({ settingsActiveTab: "entities", entityList: list(twentyOne) });
  assert.equal(texts(tree).filter((t) => t === "Page 1 / 2 (21)").length, 2, "top and bottom");
  assert.equal(entityRows(tree).length, 20);

  buttons(tree, "Next ▶")[0].props.onClick(); // the top bar; the bottom bar is the same control
  assert.equal(store.get("entityPage"), "2");
  tree = build();
  assert.deepEqual(entityRows(tree), ["Extra (light.extra)"]);
  assert.equal(buttons(tree, "◀ Prev")[0].props.style.opacity, "1");
  assert.equal(buttons(tree, "Next ▶")[0].props.style.opacity, "0.5");
});

test("the search field shows the saved text and saves what is typed, back on page 1", async () => {
  let tree = await open({ settingsActiveTab: "entities", entityList: list(ENTITIES), entityPage: "2" });
  const filterInput = () => ofType(tree, "TextInput").find((n) => n.props.subStyle && n.props.subStyle.marginBottom === "0px");
  assert.equal(filterInput().props.value, "");

  filterInput().props.onChange("switch");
  assert.equal(store.get("filter"), "switch");
  assert.equal(store.get("entityPage"), "1");

  tree = build();
  assert.equal(filterInput().props.value, "switch");
  assert.deepEqual(entityRows(tree), ["B (switch.b)"]);
});

test("the filter has no Search button, and typing in it keeps the saved entity choices", async () => {
  const saved = list(ENTITIES);
  let tree = await open({ settingsActiveTab: "entities", entityList: saved, entityPage: "2" });
  assert.equal(buttons(tree, "Search").length, 0);
  store.set("filter", "light");
  tree = build();
  assert.equal(store.get("entityList"), saved);
});

test("the address fields save the trimmed address", async () => {
  const tree = await open({ settingsActiveTab: "access" });
  const [local, external] = ofType(tree, "TextInput").filter((n) => n.props.value !== undefined && n.props.subStyle.overflow !== "hidden");
  local.props.onChange("  http://homeassistant.local:8123/ ");
  external.props.onChange(" https://ha.example/ ");
  assert.equal(store.get("localHAIP"), "http://homeassistant.local:8123/");
  assert.equal(store.get("externalHAIP"), "https://ha.example/");
});

test("Sleep as Android fields save the service without notify. and the trimmed entity", async () => {
  const tree = await open({ settingsActiveTab: "access" });
  const idx = nodes(tree).findIndex((n) => n.children === "SaaNotifyService");
  const [svc, ent] = nodes(tree).slice(idx).filter((n) => n.type === "TextInput");
  svc.props.onChange("  notify.mobile_app_x ");
  ent.props.onChange(" sensor.saa ");
  assert.equal(store.get("saaNotifyService"), "mobile_app_x");
  assert.equal(store.get("saaStatusEntity"), "sensor.saa");
});

test("invalid Sleep as Android service is not saved and shows the error", async () => {
  let tree = await open({ settingsActiveTab: "access", saaNotifyService: "keep" });
  const idx = nodes(tree).findIndex((n) => n.children === "SaaNotifyService");
  const input = nodes(tree).slice(idx).find((n) => n.type === "TextInput");
  input.props.onChange("bad name!");
  assert.equal(store.get("saaNotifyService"), "keep");
  assert.equal(store.get("saaNotifyError"), "SaaNotifyInvalid");
  tree = await open({ settingsActiveTab: "access", saaNotifyError: "SaaNotifyInvalid" });
  assert.ok(texts(tree).includes("SaaNotifyInvalid"));
  nodes(tree).slice(idx).find((n) => n.type === "TextInput").props.onChange("ok_1");
  assert.equal(store.get("saaNotifyError"), "");
});

test("Sleep as Android validation matches the modern one (no uppercase service, digits in entity domain)", async () => {
  const tree = await open({ settingsActiveTab: "access" });
  const idx = nodes(tree).findIndex((n) => n.children === "SaaNotifyService");
  const [svc, ent] = nodes(tree).slice(idx).filter((n) => n.type === "TextInput");
  svc.props.onChange("Mobile_App");
  assert.equal(store.get("saaNotifyError"), "SaaNotifyInvalid");
  ent.props.onChange("sensor2.saa");
  assert.equal(store.get("saaStatusEntity"), "sensor2.saa");
});

test("access tab: Refresh entities writes the key the phone side listens to", async () => {
  const tree = await open({ settingsActiveTab: "access" });
  const before = Date.now();
  button(tree, "RefreshEntities").props.onClick();
  assert.ok(Number(store.get("listFetchRandom")) >= before);
});

test("access tab: the last refresh result is shown", async () => {
  const tree = await open({ settingsActiveTab: "access", entityListStatus: "42 entities" });
  assert.ok(texts(tree).includes("42 entities"));
});

test("areas tab: grouped by area, paged, and the toggle keeps the entity choice", async () => {
  const entities = Array.from({ length: 6 }, (_, i) => ({
    key: `light.r${i}`,
    title: `L${i}`,
    value: true,
    area_id: `a${i}`,
    area_name: `A${i}`,
  }));
  let tree = await open({ settingsActiveTab: "areas", entityList: list(entities) });
  assert.ok(texts(tree).includes("AreasTab"));
  assert.ok(texts(tree).includes("A0 (1)"));
  assert.ok(!texts(tree).includes("A5 (1)"), "the last area is on the second page");
  assert.ok(texts(tree).includes("Page 1 / 2"));

  button(tree, "Next ▶").props.onClick();
  assert.equal(store.get("areaPage"), "2");
  tree = build();
  assert.ok(texts(tree).includes("A5 (1)"));
  assert.ok(!texts(tree).includes("A0 (1)"));

  ofType(tree, "Toggle").find((n) => n.props.label === "L5 (light.r5)").props.onChange(false);
  assert.equal(JSON.parse(store.get("entityList")).find((e) => e.key === "light.r5").value, false);
});

test("areas tab: entities without an area go to a final No Area group", async () => {
  const tree = await open({
    settingsActiveTab: "areas",
    entityList: list([{ key: "light.a", title: "A", area_id: "living", area_name: "Living" }, { key: "switch.b", title: "B" }]),
  });
  assert.deepEqual(texts(tree).filter((t) => String(t).endsWith("(1)")), ["Living (1)", "No Area (1)"]);
});

test("energy tab: sensors in the four categories, temperature left out, toggle keeps the choice", async () => {
  const entities = [
    { key: "sensor.power", title: "Power", value: true, unit: "W" },
    { key: "sensor.water", title: "Water", value: false, unit: "L" },
    { key: "sensor.gas", title: "Gas", value: true, device_class: "gas" },
    { key: "sensor.temp", title: "Kitchen", value: true, unit: "°C" },
  ];
  const tree = await open({ settingsActiveTab: "energy", entityList: list(entities) });
  assert.ok(texts(tree).includes("EnergyElectricity (1)"));
  assert.ok(texts(tree).includes("EnergyWater (1)"));
  assert.ok(texts(tree).includes("EnergyGas (1)"));
  assert.equal(texts(tree).some((t) => String(t).startsWith("EnergyOther")), false, "a temperature is not energy");

  ofType(tree, "Toggle").find((n) => n.props.label === "Water (sensor.water)").props.onChange(true);
  assert.equal(JSON.parse(store.get("entityList")).find((e) => e.key === "sensor.water").value, true);
});

test("areas and energy tabs show their empty hints", async () => {
  let tree = await open({ settingsActiveTab: "areas" });
  assert.ok(texts(tree).includes("NoAreas"));
  tree = await open({ settingsActiveTab: "energy" });
  assert.ok(texts(tree).includes("NoEnergySensors"));
});

test("the footer shows the build API level and version", async () => {
  const tree = await open({ settingsActiveTab: "access" });
  assert.ok(texts(tree).includes(`API ${API_LEVEL} · v${VERSION}`));
});

// Every key the page passes to gettext has a translation in en-US, pt-BR and es-ES (no msgstr left equal to its msgid).
test("gettext keys of the page exist in the en-US, pt-BR and es-ES catalogues", () => {
  const dir = new URL("../legacy/setting/", import.meta.url);
  const src = readFileSync(new URL("index.js", dir), "utf8");
  const keys = new Set([...src.matchAll(/gettext\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]));
  // The tab and type-filter tables pass their labels to gettext(label): ["access", "Access"] pairs.
  for (const m of src.matchAll(/\["\w+", "(\w+)"\]/g)) keys.add(m[1]);
  assert.ok(keys.size >= 20, `only ${keys.size} keys found`);

  for (const lang of ["en-US", "pt-BR", "es-ES"]) {
    const po = readFileSync(new URL(`i18n/${lang}.po`, dir), "utf8");
    const pairs = new Map([...po.matchAll(/^msgid "([^"]*)"\nmsgstr "([^"]*)"/gm)].map((m) => [m[1], m[2]]));
    const missing = [...keys].filter((k) => !pairs.has(k));
    assert.deepEqual(missing, [], `${lang}: no msgid for`);
    const empty = [...keys].filter((k) => !pairs.get(k));
    assert.deepEqual(empty, [], `${lang}: empty msgstr for`);
    if (lang !== "en-US") {
      const same = [...keys].filter((k) => pairs.get(k) === k);
      assert.deepEqual(same, [], `${lang}: msgstr equal to msgid for`);
    }
  }
});

test("sensor sync card: mode buttons save sensorMode, the old toggle shows as rest, extras per mode", async () => {
  let tree = await open({ updateSensorsBool: "true" });
  const mode = (t, label) => button(t, label);
  mode(tree, "ModeZepp2hass").props.onClick();
  assert.equal(store.get("sensorMode"), "zepp2hass");
  tree = build();
  assert.ok(texts(tree).includes("Zepp2hassUrl"));
  ofType(tree, "TextInput").filter((n) => n.props.value === "").forEach((n) => n.props.onChange(" https://z/h "));
  assert.equal(store.get("zepp2hassUrl"), "https://z/h");
  // An address without http(s) is not saved; the warning shows until a valid one replaces it.
  // The input that follows its label (other address fields also hold the same test value).
  const zInput = () => { const all = nodes(build()); return all[all.findIndex((n) => n.type === "Text" && n.children === "Zepp2hassUrl") + 1]; };
  zInput().props.onChange("ftp://no");
  assert.equal(store.get("zepp2hassUrl"), "https://z/h", "invalid address not saved");
  assert.ok(texts(build()).includes("Zepp2hassUrlInvalid"));
  zInput().props.onChange("https://ok.example/");
  assert.equal(store.get("zepp2hassUrl"), "https://ok.example/");
  assert.equal(texts(build()).includes("Zepp2hassUrlInvalid"), false, "warning cleared");
  tree = await open({ sensorMode: "mobile_app", mobileApp: "{}", lastSync: JSON.stringify({ ok: false, error: "HTTP 500" }) });
  assert.ok(texts(tree).includes("RegisteredHA"));
  assert.ok(texts(tree).includes("HTTP 500"));
  button(tree, "RegisterHA").props.onClick();
  assert.ok(store.get("mobileAppRegisterRequest"));
  tree = await open({ sensorMode: "mobile_app" });
  assert.ok(texts(tree).includes("NotRegisteredHA"));
  checkChildren([tree], "page");
});

test("invalid Sleep as Android status entity is not saved and shows the error", async () => {
  let tree = await open({ settingsActiveTab: "access", saaStatusEntity: "sensor.keep" });
  const idx = nodes(tree).findIndex((n) => n.children === "SaaStatusEntity");
  const input = () => nodes(tree).slice(idx).find((n) => n.type === "TextInput");
  input().props.onChange("Sensor Bad!");
  assert.equal(store.get("saaStatusEntity"), "sensor.keep");
  assert.equal(store.get("saaStatusError"), "SaaStatusInvalid");
  tree = await open({ settingsActiveTab: "access", saaStatusError: "SaaStatusInvalid" });
  assert.ok(texts(tree).includes("SaaStatusInvalid"));
  input().props.onChange("");
  assert.equal(store.get("saaStatusEntity"), "");
  assert.equal(store.get("saaStatusError"), "");
  input().props.onChange(" sensor.sleep_as_android ");
  assert.equal(store.get("saaStatusEntity"), "sensor.sleep_as_android");
});

// The Zepp page scrolls sideways (a white strip appears) as soon as one long word is wider than the phone.
test("every tab is exactly the phone's width and long words wrap", async () => {
  for (const tab of ["access", "favorites", "entities", "areas", "energy"]) {
    const s = (await open({ settingsActiveTab: tab, entityList: JSON.stringify(ENTITIES) })).props.style;
    assert.deepEqual(
      [s.width, s.maxWidth, s.boxSizing, s.overflowX, s.wordBreak, s.overflowWrap],
      ["100%", "100vw", "border-box", "hidden", "break-word", "break-word"]
    );
  }
});
