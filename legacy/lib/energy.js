// Energy sensor rules for the legacy app-side (GET_ENERGY) and the energy page. Copied from
// utils/groups.js (energyCategory, categorizeEnergy); pure, no imports. The classification mirrors
// the modern tree, so both builds put a sensor in the same tab.
// Accepts a Home Assistant state ({ entity_id, attributes }) or a GET_ENERGY item ({ key, title, attributes }).

/** @param {{ entity_id?: string, key?: string }} entity */
const domainOfEntity = (entity) => {
  if (!entity) return "";
  if (typeof entity === "string") return entity.split(".")[0];
  if (entity.domain) return entity.domain;
  return (entity.entity_id || entity.key || "").split(".")[0];
};

// Device classes that are never energy or resource usage: Home Assistant gives a plain room
// thermometer state_class "measurement" too, so without this it would land in "other".
const NON_ENERGY_CLASSES = ["temperature", "humidity", "pressure", "illuminance", "moisture", "wind_speed", "co2", "pm25"];

/**
 * @param {any} entity entity from the app side
 */
export function energyCategory(entity) {
  if (!entity) return null;
  if (domainOfEntity(entity) !== "sensor") return null;

  const attrs = entity.attributes || {};
  const deviceClass = String(entity.device_class || attrs.device_class || "").toLowerCase().trim();
  const stateClass = String(entity.state_class || attrs.state_class || "").toLowerCase().trim();
  const unit = String(entity.unit || attrs.unit_of_measurement || "").toLowerCase().trim();
  const text = `${entity.entity_id || entity.key || ""} ${entity.name || entity.title || ""}`.toLowerCase();

  // 1. Electricity
  const ELEC_CLASSES = ["energy", "power", "voltage", "current"];
  const ELEC_UNITS = ["kwh", "wh", "w", "kw", "v", "a", "mwh", "mw", "va", "kva", "var", "kvar", "kvarh"];
  if (ELEC_CLASSES.includes(deviceClass) || ELEC_UNITS.includes(unit)) return "electricity";

  // 2. Gas & water
  if (deviceClass === "gas") return "gas";
  if (deviceClass === "water") return "water";
  if (["ft³", "ft3", "ccf"].includes(unit)) return "gas";
  if (["l", "gal", "gal/m", "l/min", "l/h", "gal/h"].includes(unit)) return "water";
  if (unit === "m³" || unit === "m3") return text.includes("gas") ? "gas" : "water";

  if (NON_ENERGY_CLASSES.indexOf(deviceClass) !== -1) return null;

  // Heuristics for entities without full attributes
  if (/\b(power|energy|watt|kwh|voltage|current|electric)\b/i.test(text)) return "electricity";
  if (/\b(gas)\b/i.test(text)) return "gas";
  if (/\b(water|hidro|agua|água)\b/i.test(text)) return "water";

  // 3. Other cumulative / measurement sensors
  if (stateClass === "total" || stateClass === "total_increasing" || stateClass === "measurement" || attrs.state_class || entity.state_class) {
    return "other";
  }
  return null;
}

// Buckets sensors into electricity / water / gas / other (the energy page tabs), with the same rules
// as energyCategory. The app-side filters GET_ENERGY with energyCategory and this groups the result,
// so using one rule set keeps the two from disagreeing (a sensor that passes the filter also lands
// in a real tab; a temperature sensor does not show up under "other").
/**
 * @param {any[]} [entities] entity list
 */
export function categorizeEnergy(entities = []) {
  const result = { electricity: [], water: [], gas: [], other: [] };
  for (const en of entities || []) {
    const category = energyCategory(en);
    if (category) result[category].push(en);
  }
  return result;
}
