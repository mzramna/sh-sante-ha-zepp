// Pure light-mode rules for the legacy light page (legacy/lib/light-modes.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lightModes, hsvToHex, stepValue, modeSpec, modeColor, modePayload } from "../legacy/lib/light-modes.js";

test("modes follow supported_color_modes like the modern lightModes", () => {
  assert.deepEqual(lightModes(["onoff"]), []);
  assert.deepEqual(lightModes(undefined), []);
  assert.deepEqual(lightModes(["brightness"]), ["brightness"]);
  assert.deepEqual(lightModes(["brightness", "color_temp"]), ["brightness", "color_temp"]);
  assert.deepEqual(lightModes(["hs"]), ["brightness", "color"]);
  assert.deepEqual(lightModes(["rgbww"]), ["brightness", "color_temp", "color"]);
  // Colour temperature can come from attributes alone (no colour modes listed).
  assert.deepEqual(lightModes(["brightness"], { min_mireds: 153 }), ["brightness", "color_temp"]);
  // An unknown mode still gets brightness, as the modern build does.
  assert.deepEqual(lightModes(["xyz"]), ["brightness"]);
});

test("hsvToHex gives the primary colours and wraps the hue", () => {
  assert.equal(hsvToHex(0), 0xff0000);
  assert.equal(hsvToHex(60), 0xffff00);
  assert.equal(hsvToHex(120), 0x00ff00);
  assert.equal(hsvToHex(240), 0x0000ff);
  assert.equal(hsvToHex(300), 0xff00ff);
  assert.equal(hsvToHex(360), 0xff0000);
  assert.equal(hsvToHex(120, 0, 100), 0xffffff);
});

test("stepValue moves one step on the grid and clamps to the range", () => {
  assert.equal(stepValue(50, 10, 1, 0, 100), 60);
  assert.equal(stepValue(50, 10, -1, 0, 100), 40);
  assert.equal(stepValue(55, 10, 1, 0, 100), 60);
  assert.equal(stepValue(55, 10, -1, 0, 100), 50);
  assert.equal(stepValue(100, 10, 1, 0, 100), 100);
  assert.equal(stepValue(0, 10, -1, 0, 100), 0);
  assert.equal(stepValue(3900, 250, 1, 2000, 6500), 4000);
  assert.equal(stepValue(350, 30, 1, 0, 360), 360);
});

test("modeSpec reads brightness (already a percent), kelvin and hue", () => {
  assert.deepEqual(modeSpec("brightness", { brightness: 40 }), { min: 0, max: 100, step: 10, unit: "%", value: 40 });
  assert.deepEqual(modeSpec("brightness", {}), { min: 0, max: 100, step: 10, unit: "%", value: 0 });

  const kelvin = modeSpec("color_temp", { color_temp_kelvin: 4000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500 });
  assert.deepEqual(kelvin, { min: 2000, max: 6500, step: 250, unit: "K", value: 4000 });

  // Derived from mireds when the kelvin range is missing.
  const mireds = modeSpec("color_temp", { color_temp: 250, max_mireds: 370, min_mireds: 153 });
  assert.equal(mireds.min, 2703);
  assert.equal(mireds.max, 6536);
  assert.equal(mireds.value, 4000);

  assert.deepEqual(modeSpec("color", { hs_color: [120, 100] }), { min: 0, max: 360, step: 30, unit: "°", value: 120 });
  assert.equal(modeSpec("color", {}).value, 0);
});

test("modeColor is fixed per mode, and the hue for colour", () => {
  assert.equal(modeColor("brightness", 50), 0xffc107);
  assert.equal(modeColor("color_temp", 4000), 0xffb14e);
  assert.equal(modeColor("color", 120), 0x00ff00);
});

test("modePayload is the body the app-side passes to light.turn_on", () => {
  assert.deepEqual(modePayload("brightness", 60), { brightness_pct: 60 });
  assert.deepEqual(modePayload("color_temp", 4250), { color_temp_kelvin: 4250 });
  assert.deepEqual(modePayload("color", 120), { hs_color: [120, 100] });
});
