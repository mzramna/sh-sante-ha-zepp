import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy } from "./helpers/legacy.js";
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
