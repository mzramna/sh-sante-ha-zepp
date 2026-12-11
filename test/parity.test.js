// Parity between the modern tree (API 3.x/4.0) and legacy/ (API 1.0): same page lists per target,
// an explicit page map with allowlists for what only one side has, the settings tabs, the shared
// settings keys, and the rule that the experimental direct Wi-Fi path never reaches legacy/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SETTINGS_TABS } from "../setting/logic.js";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const LEGACY = path.join(ROOT, "legacy");

const build = require("../scripts/build.js");
const config = require("../build.config.js");

const profile = config.profiles["4.0"];
const modernJson = build.appJson(profile, { debug: false }, profile.features);
const legacyJson = JSON.parse(fs.readFileSync(path.join(LEGACY, "app.json"), "utf8"));

const modernPages = modernJson.targets.common.module.page.pages;
const legacyTargets = Object.values(legacyJson.targets);
const legacyPages = legacyTargets[0].module.page.pages;

// modern page -> the legacy pages that replace it.
const PAGE_MAP = {
  "page/home/index": ["page/home/index.page"],
  "page/areas/index": ["page/areas/index.page"],
  "page/entities/index": ["page/devices/index.page", "page/scripts/index.page", "page/sensors/index.page"],
  "page/energy/index": ["page/energy/index.page"],
  "page/sleep/index": ["page/sleep/index.page"],
  "page/light/index": ["page/light/index.page"],
  "page/light/effect": ["page/light/effectPicker.page"],
  "page/media_player/index": ["page/media_player/index.page"],
  "page/climate/index": ["page/climate/index.page"],
  "page/cover/index": ["page/cover/index.page"],
  "page/fan/index": ["page/fan/index.page"],
  "page/lock/index": ["page/lock/index.page"],
  "page/vacuum/index": ["page/vacuum/index.page"],
  "page/alarm/index": ["page/alarm/index.page"],
};

// Modern-only pages, with the reason each one has no API 1.0 counterpart.
const MODERN_ONLY = {
  "page/camera/index": "experimental: the camera feature is off (features.camera)",
  "page/sync/index": "sync page, no legacy counterpart",
};

// Legacy-only pages, with the reason each one has no modern counterpart.
const LEGACY_ONLY = {
  "page/sensors_update/index.page": "legacy-only: sensor update screen, no modern page",
  "page/test_page/index.page": "legacy-only: test screen, no modern page",
};

const SHARED_SETTINGS_KEYS = [
  "localHAIP",
  "externalHAIP",
  "HAToken",
  "entityList",
  "favorites",
  "listFetchRandom",
  "settingsActiveTab",
  "filter",
  "filterFav",
  "entityTypeFilter",
  "entityPage",
  "areaPage",
];

/**
 * Reads the given files relative to ROOT and joins them into one string.
 * @param {string[]} files paths relative to the repository root
 * @returns {string} the concatenated file contents
 */
function readAll(files) {
  return files.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
}

/**
 * Lists every file below a directory, recursively.
 * @param {string} dir absolute directory path
 * @returns {string[]} absolute file paths
 */
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

/**
 * Extracts the tab ids from the `const TABS = [...]` array of the legacy settings page.
 * @param {string} source contents of legacy/setting/index.js
 * @returns {string[]} the tab ids in declaration order
 */
function legacyTabIds(source) {
  const match = source.match(/const TABS = \[([\s\S]*?)\];/);
  if (!match) throw new Error("const TABS not found in legacy/setting/index.js");
  return [...match[1].matchAll(/\[\s*["']([^"']+)["']/g)].map((m) => m[1]);
}

/**
 * Returns the names of the modern-only and legacy-only pages that are not covered by the map.
 * @param {string[]} pages modern page names
 * @returns {string[]} pages without a mapping or allowlist entry
 */
function unmappedModern(pages) {
  return pages.filter((p) => !(p in PAGE_MAP) && !(p in MODERN_ONLY));
}

/**
 * @param {string[]} pages legacy page names
 * @returns {string[]} pages not reached by PAGE_MAP and not in LEGACY_ONLY
 */
function unmappedLegacy(pages) {
  const mapped = new Set(Object.values(PAGE_MAP).flat());
  return pages.filter((p) => !mapped.has(p) && !(p in LEGACY_ONLY));
}

test("every legacy/app.json target declares the same page list", () => {
  assert.ok(legacyTargets.length > 0);
  for (const target of legacyTargets) {
    assert.deepEqual(target.module.page.pages, legacyPages);
  }
});

test("every modern page is mapped to a legacy page or allowlisted as modern-only", () => {
  assert.deepEqual(unmappedModern(modernPages), []);
});

test("every legacy page is mapped from a modern page or allowlisted as legacy-only", () => {
  assert.deepEqual(unmappedLegacy(legacyPages), []);
});

test("PAGE_MAP keys exist in the modern build and values exist in legacy/app.json", () => {
  for (const [modern, legacy] of Object.entries(PAGE_MAP)) {
    assert.ok(modernPages.includes(modern), `${modern} missing from modern pages`);
    for (const page of legacy) assert.ok(legacyPages.includes(page), `${page} missing from legacy pages`);
  }
});

test("PAGE_MAP entries point to the expected legacy pages", () => {
  assert.deepEqual(PAGE_MAP["page/home/index"], ["page/home/index.page"]);
  assert.deepEqual(PAGE_MAP["page/entities/index"], [
    "page/devices/index.page",
    "page/scripts/index.page",
    "page/sensors/index.page",
  ]);
  assert.deepEqual(PAGE_MAP["page/areas/index"], ["page/areas/index.page"]);
  assert.deepEqual(PAGE_MAP["page/energy/index"], ["page/energy/index.page"]);
  assert.deepEqual(PAGE_MAP["page/light/index"], ["page/light/index.page"]);
  assert.deepEqual(PAGE_MAP["page/light/effect"], ["page/light/effectPicker.page"]);
  assert.deepEqual(PAGE_MAP["page/media_player/index"], ["page/media_player/index.page"]);
});

test("every MODERN_ONLY entry exists in the modern build and has a justification", () => {
  for (const [page, reason] of Object.entries(MODERN_ONLY)) {
    assert.ok(modernPages.includes(page), `${page} is no longer a modern page; drop it from MODERN_ONLY`);
    assert.ok(reason.length > 0, `${page} needs a justification`);
  }
});

test("every LEGACY_ONLY entry exists in legacy/app.json and has a justification", () => {
  for (const [page, reason] of Object.entries(LEGACY_ONLY)) {
    assert.ok(legacyPages.includes(page), `${page} is no longer a legacy page; drop it from LEGACY_ONLY`);
    assert.ok(reason.length > 0, `${page} needs a justification`);
  }
});

test("SETTINGS_TABS matches the TABS of legacy/setting/index.js", () => {
  const legacySource = fs.readFileSync(path.join(LEGACY, "setting", "index.js"), "utf8");
  assert.deepEqual([...SETTINGS_TABS], legacyTabIds(legacySource));
});

test("shared settings keys are present in both the modern and the legacy settings sources", () => {
  const modernSource = readAll(["setting/index.js", "setting/logic.js", "shared/protocol.js"]);
  const legacySource = readAll(["legacy/setting/index.js", "legacy/setting/logic.js"]);
  for (const key of SHARED_SETTINGS_KEYS) {
    assert.ok(modernSource.includes(`"${key}"`), `modern settings do not use "${key}"`);
    assert.ok(legacySource.includes(`"${key}"`), `legacy settings do not use "${key}"`);
  }
});

test("the connection route (directWifi, direct-http, connectionMode) never reaches legacy/", () => {
  assert.equal(profile.features.directWifi, true);
  for (const file of walk(LEGACY)) {
    const source = fs.readFileSync(file, "utf8");
    const rel = path.relative(ROOT, file);
    assert.ok(!source.includes("directWifi"), `${rel} mentions directWifi`);
    assert.ok(!source.includes("direct-http"), `${rel} mentions direct-http`);
    assert.ok(!source.includes("connectionMode"), `${rel} mentions connectionMode`);
  }
});
