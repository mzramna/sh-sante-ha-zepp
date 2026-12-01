// Energy sensor rules for the legacy app-side (GET_ENERGY) and the energy page. Copied from
// utils/groups.js (energyCategory) and page/energy/index.js (categorizeEnergy); pure, no imports.
// Accepts a Home Assistant state ({ entity_id, attributes }) or a GET_ENERGY item ({ key, title, attributes }).

const domainOfEntity = (entity) => {
  if (!entity) return "";
  if (typeof entity === "string") return entity.split(".")[0];
  if (entity.domain) return entity.domain;
  return (entity.entity_id || entity.key || "").split(".")[0];
};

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

// Buckets sensors into electricity / water / gas / other (the energy page tabs).
export function categorizeEnergy(entities = []) {
  const result = { electricity: [], water: [], gas: [], other: [] };
  for (const en of entities) {
    const id = (en && (en.entity_id || en.key) || "").toLowerCase();
    if (!id || id.split(".")[0] !== "sensor") continue;
    const dc = ((en.attributes || {}).device_class || "").toLowerCase();
    const unit = (en.unit || (en.attributes || {}).unit_of_measurement || "").toLowerCase();

    if (dc === "gas" || id.includes("gas")) {
      result.gas.push(en);
    } else if (dc === "water" || id.includes("water") || id.includes("agua") || unit === "l" || unit === "gal" || (unit === "m³" && id.includes("water"))) {
      result.water.push(en);
    } else if (
      dc === "energy" || dc === "power" || dc === "battery" || dc === "monetary" ||
      ["kwh", "wh", "w", "kw", "va", "v", "a"].includes(unit) ||
      id.includes("energy") || id.includes("power") || id.includes("kwh") || id.includes("consumo") || id.includes("electric") || id.includes("eletric")
    ) {
      result.electricity.push(en);
    } else {
      result.other.push(en);
    }
  }
  return result;
}
