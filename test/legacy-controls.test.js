// legacy/lib/controls.js is a copy of utils/controls.js: same behaviour, plus the legacy page routes.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as modern from "../utils/controls.js";
import * as legacy from "../legacy/lib/controls.js";

test("the legacy copy behaves like utils/controls.js", () => {
  assert.deepEqual(legacy.COVER_FEATURE, modern.COVER_FEATURE);
  assert.deepEqual(legacy.VACUUM_FEATURE, modern.VACUUM_FEATURE);
  assert.equal(legacy.supportsFeature(15, 4), true);
  assert.equal(legacy.supportsFeature(undefined, 4), false);
  assert.deepEqual(legacy.pickHvacModes(["dry", "heat", "off", "auto", "cool"]), ["off", "heat", "cool", "auto"]);
  assert.deepEqual(legacy.pickHvacModes(["off", "heat", "cool", "auto", "dry"], "dry"), ["off", "heat", "cool", "dry"]);
  assert.deepEqual(legacy.rowX(2, 160, 16), modern.rowX(2, 160, 16));
  assert.deepEqual(legacy.rowX(1, 100, 8, 200), [150]);
  assert.deepEqual(legacy.alarmPolicy({ code_format: "number" }), modern.alarmPolicy({ code_format: "number" }));
});

test("every control domain has a detail page, alarm_control_panel opens page/alarm", () => {
  assert.deepEqual(Object.keys(legacy.DETAIL_PAGE).sort(), ["alarm_control_panel", "climate", "cover", "fan", "lock", "vacuum"]);
  assert.equal(legacy.DETAIL_PAGE.alarm_control_panel, "alarm");
});

test("hasDetailPage only trusts own keys of DETAIL_PAGE", async () => {
  const { hasDetailPage } = await import("../legacy/lib/controls.js");
  assert.equal(hasDetailPage("climate"), true);
  assert.equal(hasDetailPage("constructor"), false);
  assert.equal(hasDetailPage("toString"), false);
});
