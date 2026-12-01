import { test } from "node:test";
import assert from "node:assert/strict";
import { crownDirection } from "../utils/crown.js";

// Zepp OS: degree > 0 is counter-clockwise, degree < 0 is clockwise (docs.zepp.com, onDigitalCrown).
test("clockwise (negative degree) is +1, counter-clockwise (positive) is -1, zero is 0", () => {
  assert.equal(crownDirection(1, -30), 1);
  assert.equal(crownDirection(1, 30), -1);
  assert.equal(crownDirection(1, 0), 0);
});

test("the speed of the turn (size of the degree) does not change the direction", () => {
  assert.equal(crownDirection(1, -2), 1);
  assert.equal(crownDirection(1, -400), 1);
  assert.equal(crownDirection(1, 3), -1);
  assert.equal(crownDirection(1, 500), -1);
});

test("the single-argument form carries the degree on the first argument", () => {
  assert.equal(crownDirection({ degree: -15 }), 1);
  assert.equal(crownDirection({ degree: 15 }), -1);
});

test("missing, empty or non-numeric input means no turn", () => {
  assert.equal(crownDirection(), 0);
  assert.equal(crownDirection(null), 0);
  assert.equal(crownDirection({}), 0);
  assert.equal(crownDirection(1, undefined), 0);
  assert.equal(crownDirection({ degree: "x" }), 0);
});
