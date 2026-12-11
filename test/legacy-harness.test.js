import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy } from "./helpers/legacy.js";

let hm;
beforeEach(() => {
  hm = installHm();
});

test("a real legacy page (home) renders from messageBuilder answers", async () => {
  hm.respond({
    GET_UPDATE_SENSORS_STATE: { result: false },
    GET_ENTITY_LIST: { result: [{ key: "light.a", title: "Lamp", state: "on", type: "light" }] },
  });
  await openLegacy("legacy/page/home/index.page.js");
  assert.ok(hm.requests.length >= 1, "page asked the phone for data");
  assert.ok(hm.widgets.length > 0, "page drew widgets");
});

test("crown and gesture follow the 1.0 single-listener rule", () => {
  const calls = [];
  hmApp.registerSpinEvent((k, d) => calls.push(["a", d]));
  hmApp.registerSpinEvent((k, d) => calls.push(["b", d]));
  assert.equal(hm.ignoredRegistrations, 1, "second registration is dropped");
  hm.spinTurn(-1);
  assert.deepEqual(calls, [["a", -1]]);
  hmApp.unregisterSpinEvent();
  hmApp.registerSpinEvent((k, d) => calls.push(["c", d]));
  hm.spinTurn(1);
  assert.deepEqual(calls.at(-1), ["c", 1]);
});

test("each installHm starts clean and pages keep working after a second install", async () => {
  hm.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: [] } });
  await openLegacy("legacy/page/home/index.page.js");
  const second = installHm();
  second.respond({ GET_UPDATE_SENSORS_STATE: { result: false }, GET_ENTITY_LIST: { result: [] } });
  await openLegacy("legacy/page/home/index.page.js");
  assert.ok(second.requests.length >= 1, "requests go to the current hm, not the first one");
  assert.equal(second.widgets.length > 0, true);
});
