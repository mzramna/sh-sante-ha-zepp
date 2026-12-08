// Energy sensor classification shared by the legacy app-side (GET_ENERGY) and the energy page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { energyCategory, categorizeEnergy } from "../legacy/lib/energy.js";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// Home Assistant state shape.
const ha = (entity_id, unit, attributes = {}) => ({ entity_id, state: "1", attributes: { unit_of_measurement: unit, ...attributes } });
// GET_ENERGY item shape (key/title, attributes with the fields the rule reads).
const item = (key, title, attributes = {}) => ({ key, title, state: "1", type: "sensor", attributes });

test("electricity: energy/power classes and electrical units", () => {
  assert.equal(energyCategory(ha("sensor.meter", "kWh", { device_class: "energy" })), "electricity");
  assert.equal(energyCategory(item("sensor.house", "House", { unit_of_measurement: "W" })), "electricity");
  assert.equal(energyCategory(item("sensor.x", "X", { device_class: "voltage" })), "electricity");
});

test("gas and water: device classes, units and the m3 tie-break", () => {
  assert.equal(energyCategory(item("sensor.g", "G", { device_class: "gas" })), "gas");
  assert.equal(energyCategory(item("sensor.g", "G", { unit_of_measurement: "ft³" })), "gas");
  assert.equal(energyCategory(item("sensor.w", "W", { device_class: "water" })), "water");
  assert.equal(energyCategory(item("sensor.w", "W", { unit_of_measurement: "L" })), "water");
  assert.equal(energyCategory(item("sensor.gas_m3", "Meter", { unit_of_measurement: "m³" })), "gas");
  assert.equal(energyCategory(item("sensor.flow", "Flow", { unit_of_measurement: "m³" })), "water");
});

test("name heuristics apply when the attributes say nothing", () => {
  // \b word boundaries: the word has to stand alone in the id or the name.
  assert.equal(energyCategory(item("sensor.meter_1", "House power", {})), "electricity");
  assert.equal(energyCategory(item("sensor.meter_2", "Water", {})), "water");
  assert.equal(energyCategory(item("sensor.x", "Gas meter", {})), "gas");
});

test("other: cumulative or measurement sensors without a clear kind", () => {
  assert.equal(energyCategory(item("sensor.counter", "Counter", { state_class: "total_increasing" })), "other");
  assert.equal(energyCategory(ha("sensor.count", "", { state_class: "measurement" })), "other");
});

test("not energy: other domains, plain sensors and missing input", () => {
  assert.equal(energyCategory({ entity_id: "light.lamp", state: "on", attributes: { unit_of_measurement: "W" } }), null);
  assert.equal(energyCategory(item("sensor.kitchen_temp", "Kitchen", { unit_of_measurement: "°C" })), null);
  assert.equal(energyCategory(null), null);
});

test("a measurement sensor whose device class is not energy stays out of the Other tab", () => {
  assert.equal(
    energyCategory(ha("sensor.kitchen_temperature", "°C", { device_class: "temperature", state_class: "measurement" })),
    null
  );
  assert.equal(energyCategory(ha("sensor.humidity", "%", { device_class: "humidity", state_class: "measurement" })), null);
  assert.equal(energyCategory(ha("sensor.battery", "%", { device_class: "battery", state_class: "measurement" })), "other");
});

test("categorizeEnergy buckets sensors and skips other domains", () => {
  const list = [
    item("sensor.house_power", "House", { device_class: "power", unit_of_measurement: "W" }),
    item("sensor.water_total", "Water", { unit_of_measurement: "L" }),
    item("sensor.gas_meter", "Gas", { device_class: "gas" }),
    item("sensor.counter", "Counter", { state_class: "total_increasing" }),
    item("sensor.flow", "Flow", { unit_of_measurement: "m³" }),
    item("sensor.gas_ft3", "Meter", { unit_of_measurement: "ft³" }),
    item("sensor.kitchen_temp", "Kitchen", { unit_of_measurement: "°C" }),
    { key: "light.lamp", state: "on", attributes: {} },
  ];
  const result = categorizeEnergy(list);
  assert.deepEqual(result.electricity.map((e) => e.key), ["sensor.house_power"]);
  // The page uses energyCategory's rules, so the app-side filter and the tabs agree.
  assert.deepEqual(result.water.map((e) => e.key), ["sensor.water_total", "sensor.flow"]);
  assert.deepEqual(result.gas.map((e) => e.key), ["sensor.gas_meter", "sensor.gas_ft3"]);
  assert.deepEqual(result.other.map((e) => e.key), ["sensor.counter"]);
  assert.deepEqual(categorizeEnergy(undefined), { electricity: [], water: [], gas: [], other: [] });
});

// The legacy tree is compiled by the 1.0 toolchain, which does not take optional chaining.
test("legacy sources have no optional chaining", () => {
  const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? files(p) : p.endsWith(".js") ? [p] : [];
  });
  const root = fileURLToPath(new URL("../legacy/", import.meta.url));
  const offenders = files(root).filter((f) => /[\w)\]]\?\.(?!\d)/.test(readFileSync(f, "utf8")));
  assert.deepEqual(offenders.map((f) => relative(root, f)), []);
});
