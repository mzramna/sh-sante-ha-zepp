import { test } from "node:test";
import assert from "node:assert/strict";
import { state, reset, respond, openOnce as open, texts, findText, click, flush } from "./helpers/watch.js";
import { emitGesture, emitDigitalCrown, GESTURE_LEFT, GESTURE_RIGHT, onGesture, offGesture, onDigitalCrown, offDigitalCrown, registrations } from "./mocks/zos/interaction.js";
import { categorizeEnergy } from "../utils/groups.js";

const SENSORS = [
  { entity_id: "sensor.main_power", name: "Main Power", state: "1200", unit: "W", attributes: { device_class: "power" } },
  { entity_id: "sensor.daily_energy", name: "Daily Energy", state: "14.5", unit: "kWh", attributes: { device_class: "energy" } },
  { entity_id: "sensor.water_meter", name: "Water Meter", state: "340", unit: "L", attributes: { device_class: "water" } },
  { entity_id: "sensor.gas_consumption", name: "Gas Consumption", state: "2.1", unit: "m³", attributes: { device_class: "gas" } },
  { entity_id: "sensor.outdoor_temperature", name: "Outdoor Temp", state: "22", unit: "°C", attributes: {} },
];

function setup(entities = SENSORS) {
  reset();
  state.strings = {
    energy: "Energy",
    no_entities: "No entities",
  };
  respond({ GET_ENTITIES: entities });
}

test("energy page loads and displays title, tabs and first tab items", async () => {
  setup();
  const page = await open("page/energy/index.js");
  const t = texts();
  assert.ok(t.includes("Energy"), "page title shown");
  // The watch font has no emoji: tabs are translated text (the mock getText returns the key).
  for (const key of ["tab_electricity", "tab_water", "tab_gas", "tab_other"]) assert.ok(t.includes(key), `${key} tab label`);
  assert.equal(t.some((x) => /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(x)), false, "no emoji drawn");
  assert.ok(t.includes("Main Power"), "electricity sensor shown");
  assert.ok(t.includes("Daily Energy"), "second electricity sensor shown");
  page.onDestroy();
});

test("energy page tab switching via tab button tap", async () => {
  setup();
  const page = await open("page/energy/index.js");
  const waterTab = findText("tab_water");
  assert.ok(waterTab);
  await click(waterTab);
  const t = texts();
  assert.ok(t.includes("Water Meter"), "water sensor shown after clicking water tab");
  assert.ok(!t.includes("Main Power"), "electricity sensors hidden");
  page.onDestroy();
});

test("energy page lateral swipe advances tabs left and back right", async () => {
  setup();
  const page = await open("page/energy/index.js");
  assert.ok(texts().includes("Main Power"));

  // Swipe left: moves to water tab
  const handledLeft = emitGesture(GESTURE_LEFT);
  await flush();
  assert.equal(handledLeft, true);
  assert.ok(texts().includes("Water Meter"), "swiped left to water");

  // Swipe left again: moves to gas tab
  emitGesture(GESTURE_LEFT);
  await flush();
  assert.ok(texts().includes("Gas Consumption"), "swiped left to gas");

  // Swipe right: goes back to water tab
  const handledRight = emitGesture(GESTURE_RIGHT);
  await flush();
  assert.equal(handledRight, true);
  assert.ok(texts().includes("Water Meter"), "swiped right back to water");

  page.onDestroy();
});

test("energy page crown scroll paginates items when more than page size", async () => {
  const manyElectricity = Array.from({ length: 7 }, (_, i) => ({
    entity_id: `sensor.power_${i}`,
    name: `Power ${i}`,
    state: `${100 + i}`,
    unit: "W",
    attributes: { device_class: "power" },
  }));
  setup(manyElectricity);
  const page = await open("page/energy/index.js");

  assert.ok(texts().includes("1/2"), "shows pagination indicator");
  assert.ok(texts().includes("Power 0"));
  assert.ok(!texts().includes("Power 5"));

  // Crown scroll forward
  emitDigitalCrown(-31);
  await flush();
  assert.ok(texts().includes("2/2"), "moved to page 2");
  assert.ok(texts().includes("Power 5"), "shows item from page 2");

  // Crown scroll backward
  emitDigitalCrown(31);
  await flush();
  assert.ok(texts().includes("1/2"), "moved back to page 1");

  page.onDestroy();
});

test("energy page shows empty state message when a tab has no entities", async () => {
  setup([]);
  const page = await open("page/energy/index.js");
  assert.ok(texts().includes("No entities"), "empty state text shown");
  page.onDestroy();
});

test("energy page: small crown turns do not change the page until they add up past 30 degrees", async () => {
  const manyElectricity = Array.from({ length: 7 }, (_, i) => ({
    entity_id: `sensor.power_${i}`, name: `Power ${i}`, state: `${100 + i}`, unit: "W", attributes: { device_class: "power" },
  }));
  setup(manyElectricity);
  const page = await open("page/energy/index.js");
  emitDigitalCrown(-10);
  await flush();
  assert.ok(texts().includes("1/2"), "one small turn stays on page 1");
  emitDigitalCrown(-10);
  emitDigitalCrown(-10);
  await flush();
  assert.ok(texts().includes("1/2"), "exactly 30 degrees still stays");
  emitDigitalCrown(-10);
  await flush();
  assert.ok(texts().includes("2/2"), "the small turns add up to one page change");
  page.onDestroy();
});

test("energy page buckets with the shared classifier, the same rules the phone settings use", () => {
  const list = [
    { entity_id: "sensor.flow", state: "3", attributes: { unit_of_measurement: "m³" } },
    { entity_id: "sensor.gas_ft3", state: "9", attributes: { unit_of_measurement: "ft³" } },
    { entity_id: "sensor.grid_voltage", state: "230", attributes: { device_class: "voltage" } },
    { entity_id: "sensor.battery_level", state: "80", attributes: { device_class: "battery", state_class: "measurement" } },
    { entity_id: "sensor.outdoor_temperature", state: "22", attributes: { unit_of_measurement: "°C" } },
    // Home Assistant marks real thermometers with state_class "measurement" too.
    { entity_id: "sensor.kitchen_temperature", state: "21", attributes: { unit_of_measurement: "°C", device_class: "temperature", state_class: "measurement" } },
  ];
  // A cubic-metre flow without "water" in the id is water (the old page rule put it under other),
  // and a temperature is not an energy sensor at all: it must not show up in "other".
  const result = categorizeEnergy(list);
  assert.deepEqual(result.water.map((e) => e.entity_id), ["sensor.flow"]);
  assert.deepEqual(result.gas.map((e) => e.entity_id), ["sensor.gas_ft3"]);
  assert.deepEqual(result.electricity.map((e) => e.entity_id), ["sensor.grid_voltage"]);
  assert.deepEqual(result.other.map((e) => e.entity_id), ["sensor.battery_level"]);
  assert.deepEqual(categorizeEnergy(undefined), { electricity: [], water: [], gas: [], other: [] });
});

test("energy page: onResume takes the swipe back after a page pushed over it", async () => {
  setup();
  const page = await open("page/energy/index.js");
  offGesture();
  onGesture(() => false);
  offDigitalCrown();
  onDigitalCrown(() => {});
  const before = { ...registrations };
  page.onResume();
  assert.deepEqual(registrations, before);
  assert.equal(emitGesture(GESTURE_LEFT), true);
  await flush();
  assert.ok(texts().includes("Water Meter"), "swipe left reaches the water tab again");
  page.onDestroy();
});
