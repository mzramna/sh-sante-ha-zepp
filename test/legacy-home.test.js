import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy, flush } from "./helpers/legacy.js";
import { API_LEVEL, VERSION } from "../legacy/config/build.js";

const PAGE = "legacy/page/home/index.page.js";

let hm;
beforeEach(() => {
  hm = installHm();
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [] },
  });
});

test("home shows an Energia button that opens the energy page", async () => {
  const page = await openLegacy(PAGE);
  assert.ok(hm.texts().includes("Energy"), "energy heading");
  const open = hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === "Open");
  assert.ok(open, "open button drawn");
  hm.click(open);
  assert.deepEqual(hm.routes.at(-1), { type: "gotoPage", file: "page/energy/index.page" });
  page.onDestroy();
});

test("home ends with a small version footer", async () => {
  const page = await openLegacy(PAGE);
  const footer = hm.findText(`API ${API_LEVEL} · v${VERSION}`);
  assert.ok(footer, "footer text drawn");
  assert.equal(footer.props.text_size, 12);
  page.onDestroy();
});

// Holds the replies named in `hold` until the test answers them; the rest are answered at once.
function holdReplies(hold) {
  const late = {};
  hm.responder = (payload) => {
    if (payload.method === "GET_UPDATE_SENSORS_STATE") return Promise.resolve({ result: false });
    if (payload.method === "GET_CONFIG" && !hold.includes("GET_CONFIG")) return Promise.resolve({ result: { saaNotifyService: "" } });
    if (hold.includes(payload.method)) return new Promise((resolve) => { late[payload.method] = resolve; });
    return Promise.resolve({ result: [] });
  };
  return late;
}

test("a late GET_ENTITY_LIST reply does not redraw a destroyed home", async () => {
  const late = holdReplies(["GET_ENTITY_LIST"]);
  const page = await openLegacy(PAGE);
  await flush();
  page.onDestroy();
  const before = hm.widgets.length;
  late.GET_ENTITY_LIST({ result: [{ key: "light.a", title: "A", state: "on" }] });
  await flush();
  assert.equal(hm.widgets.length, before, "no widget drawn after destroy");
});

test("a late GET_CONFIG reply does not add the Sleep entry to a destroyed home", async () => {
  const late = holdReplies(["GET_CONFIG"]);
  const page = await openLegacy(PAGE);
  await flush();
  assert.ok(hm.widgets.length > 0, "home drawn before the config answer");
  page.onDestroy();
  const before = hm.widgets.length;
  late.GET_CONFIG({ result: { saaNotifyService: "svc" } });
  await flush();
  assert.equal(hm.widgets.length, before, "no widget drawn after destroy");
});
