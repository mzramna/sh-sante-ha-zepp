import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { installHm, openLegacy, flush } from "./helpers/legacy.js";

const PAGE = "legacy/page/energy/index.page.js";

const ENERGY = [
  { key: "sensor.main_power", title: "Main Power", state: "1200W", type: "sensor", attributes: { device_class: "power", unit_of_measurement: "W" } },
  { key: "sensor.daily_energy", title: "Daily Energy", state: "14.5kWh", type: "sensor", attributes: { device_class: "energy", unit_of_measurement: "kWh" } },
  { key: "sensor.water_meter", title: "Water Meter", state: "340L", type: "sensor", attributes: { device_class: "water", unit_of_measurement: "L" } },
  { key: "sensor.gas_meter", title: "Gas Meter", state: "2.1m³", type: "sensor", attributes: { device_class: "gas", unit_of_measurement: "m³" } },
];

const many = (n) =>
  Array.from({ length: n }, (_, i) => ({
    key: `sensor.power_${i}`,
    title: `Power ${i}`,
    state: `${100 + i}`,
    type: "sensor",
    attributes: { device_class: "power", unit_of_measurement: "W" },
  }));

let hm;
beforeEach(() => {
  hm = installHm();
});

const tab = (label) => hm.widgets.find((w) => w.type === "BUTTON" && w.props.text === label);

test("loads and shows the four tabs with the electricity sensors first", async () => {
  hm.respond({ GET_ENERGY: { result: ENERGY } });
  const page = await openLegacy(PAGE);
  const t = hm.texts();
  for (const label of ["Elec.", "Water", "Gas", "Other"]) assert.ok(t.includes(label), label);
  assert.ok(t.includes("Main Power") && t.includes("1200W") && !t.includes("1200W W"), "value shows the unit once");
  assert.ok(t.includes("Daily Energy") && t.includes("14.5kWh"));
  assert.ok(!t.includes("Water Meter"), "water hidden on the electricity tab");
  page.onDestroy();
});

test("tab buttons and lateral swipes switch the categorized list", async () => {
  hm.respond({ GET_ENERGY: { result: ENERGY } });
  const page = await openLegacy(PAGE);

  hm.click(tab("Water"));
  assert.ok(hm.texts().includes("Water Meter") && hm.texts().includes("340L"));

  assert.equal(hm.swipe("LEFT"), true, "left goes to the next tab");
  assert.ok(hm.texts().includes("Gas Meter") && hm.texts().includes("2.1m³"));

  assert.equal(hm.swipe("RIGHT"), true, "right goes back when there is a tab before");
  assert.ok(hm.texts().includes("Water Meter"));

  hm.click(tab("Other"));
  assert.ok(hm.texts().includes("No energy sensors"), "empty tab shows the empty state");
  page.onDestroy();
});

test("RIGHT on the first tab and LEFT on the last tab are not consumed", async () => {
  hm.respond({ GET_ENERGY: { result: ENERGY } });
  const page = await openLegacy(PAGE);
  assert.equal(hm.gesture(hmApp.gesture.RIGHT), false);
  hm.click(tab("Other"));
  assert.equal(hm.gesture(hmApp.gesture.LEFT), false);
  page.onDestroy();
});

test("crown pages the list: clockwise goes forward, counter-clockwise back, within bounds", async () => {
  hm.respond({ GET_ENERGY: { result: many(6) } });
  const page = await openLegacy(PAGE);
  assert.ok(hm.texts().includes("1/2"));
  assert.ok(hm.texts().includes("Power 0") && !hm.texts().includes("Power 4"));

  assert.equal(hm.spinTurn(-40), true, "clockwise turn goes to the next page");
  assert.ok(hm.texts().includes("2/2") && hm.texts().includes("Power 4") && !hm.texts().includes("Power 0"));

  assert.equal(hm.spinTurn(-40), false, "no page after the last one");
  assert.equal(hm.spinTurn(40), true, "counter-clockwise goes back");
  assert.ok(hm.texts().includes("1/2"));
  assert.equal(hm.spinTurn(40), false, "no page before the first one");
  page.onDestroy();
});

test("small crown events add up: only a full turn changes the page", async () => {
  hm.respond({ GET_ENERGY: { result: many(6) } });
  const page = await openLegacy(PAGE);
  for (let i = 0; i < 3; i++) assert.equal(hm.spinTurn(-10), false, "below the step: no page");
  assert.ok(hm.texts().includes("1/2"));
  assert.equal(hm.spinTurn(-10), true, "past 30 degrees: one page");
  assert.ok(hm.texts().includes("2/2"));
  assert.equal(hm.spinTurn(-5), false, "the turn restarted after the step");
  page.onDestroy();
});

test("an error from GET_ENERGY shows its message", async () => {
  hm.respond({ GET_ENERGY: { error: "HA offline" } });
  const page = await openLegacy(PAGE);
  const t = hm.texts().join("\n");
  assert.ok(t.includes("An error occurred") && t.includes("HA offline"));
  page.onDestroy();
});

test("a rejected request shows the error too", async () => {
  hm.respond({ GET_ENERGY: new Error("network down") });
  const page = await openLegacy(PAGE);
  assert.ok(hm.texts().join("\n").includes("network down"));
  page.onDestroy();
});

test("onDestroy releases the crown, the gesture and the refresh timer", async () => {
  hm.respond({ GET_ENERGY: { result: ENERGY } });
  const page = await openLegacy(PAGE);
  assert.ok(hm.spin && hm.gesture, "listeners registered");
  assert.equal(hm.timers.size, 1, "refresh timer running");

  page.onDestroy();
  assert.equal(hm.spin, null);
  assert.equal(hm.gesture, null);
  assert.equal(hm.timers.size, 0);

  // A page opened afterwards can register again without a dropped registration.
  await openLegacy(PAGE);
  assert.equal(hm.ignoredRegistrations, 0);
});

test("the refresh timer asks for the energy list again without a loading screen", async () => {
  hm.respond({ GET_ENERGY: { result: ENERGY } });
  const page = await openLegacy(PAGE);
  const before = hm.requests.filter((r) => r.method === "GET_ENERGY").length;
  hm.tickTimers();
  await flush();
  assert.equal(hm.requests.filter((r) => r.method === "GET_ENERGY").length, before + 1);
  assert.ok(hm.texts().includes("Main Power"), "list still shown");
  page.onDestroy();
});
