import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLabel } from "../utils/build-info.js";
import { API_LEVEL, VERSION } from "../config/build.js";
import { reset, respond, open, texts } from "./helpers/watch.js";

test("buildLabel shows the API level and the app version of the build", () => {
  assert.equal(buildLabel(), `API ${API_LEVEL} · v${VERSION}`);
  assert.match(buildLabel(), /^API \d+\.\d+ · v\d+\.\d+\.\d+$/);
});

test("the watch home page ends with the build label", async () => {
  reset();
  respond({
    GET_CONFIG: { favorites: [], sensorMode: "none", saaNotifyService: "" },
    GET_ENTITIES: [],
  });
  await open("page/home/index.js");
  assert.ok(texts().includes(buildLabel()), texts().join("|"));
});
