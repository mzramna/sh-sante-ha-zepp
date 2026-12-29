import { test } from "node:test";
import assert from "node:assert/strict";
import { parseColorFavorites, kelvinToHex } from "../shared/colors.js";

test("parseColorFavorites reads temperatures and hex colors and skips the rest", () => {
  assert.deepEqual(parseColorFavorites(" 2700k; #7FACFF, banana, ff6e54 ").map((f) => f.data), [
    { color_temp_kelvin: 2700 },
    { rgb_color: [127, 172, 255] },
    { rgb_color: [255, 110, 84] },
  ]);
});

test("parseColorFavorites falls back to the eight default colors and caps at eight", () => {
  assert.equal(parseColorFavorites("").length, 8);
  assert.equal(parseColorFavorites("nothing here").length, 8);
  assert.equal(parseColorFavorites(Array(12).fill("#000000").join(",")).length, 8);
});

test("kelvinToHex goes from orange to white", () => {
  assert.equal(kelvinToHex(2000) >> 16, 255);
  assert.ok((kelvinToHex(2000) & 255) < 40, "warm has almost no blue");
  assert.ok((kelvinToHex(6500) & 255) > 240);
});
