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

test("a small turn does not step; turns add up and step once past 30 degrees", async () => {
  const { crownAccumulate } = await import("../utils/crown.js");
  let r = crownAccumulate(0, 1, -10);
  assert.deepEqual(r, { acc: -10, dir: 0 });
  r = crownAccumulate(r.acc, 1, -10);
  assert.deepEqual(r, { acc: -20, dir: 0 });
  r = crownAccumulate(r.acc, 1, -10);
  assert.deepEqual(r, { acc: -30, dir: 0 }, "30 degrees exactly is not past the step");
  r = crownAccumulate(r.acc, 1, -10);
  assert.deepEqual(r, { acc: 0, dir: 1 }, "past 30 steps once, clockwise is the next page");
});

test("reversing the direction restarts the turn; counter-clockwise steps back", async () => {
  const { crownAccumulate } = await import("../utils/crown.js");
  assert.deepEqual(crownAccumulate(-20, 1, 5), { acc: 5, dir: 0 });
  assert.deepEqual(crownAccumulate(20, 1, 40), { acc: 0, dir: -1 });
});

test("a zero or non-numeric event changes nothing", async () => {
  const { crownAccumulate } = await import("../utils/crown.js");
  assert.deepEqual(crownAccumulate(12, 1, 0), { acc: 12, dir: 0 });
  assert.deepEqual(crownAccumulate(12, {}), { acc: 12, dir: 0 });
});
