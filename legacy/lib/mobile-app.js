// Home Assistant mobile_app sync for the legacy phone side, adapted from app-side/mobile-app.js.
// Pure: HTTP and storage come in through `io` (only GATEWAY_STATUSES is imported from app-side/http.js), so Node can test it without Zepp globals.
//   io.post(url, body)   -> parsed response; throws an Error with .status on an HTTP error
//   io.ha(path, body)    -> same, on the configured HA addresses with the token (LAN first)
//   io.urls()            -> base URLs for the webhook, io.load()/save(reg)/clear() the stored registration
import { SENSOR_DEFS, getPath } from "./zepp2hass.js";
import { GATEWAY_STATUSES } from "../app-side/http.js";

/** @param {string|undefined} mode @param {string|undefined} legacyToggle @returns {string} */
// The mode in force: the new key wins; installs from before it keep the old on/off toggle as "rest".
export function sensorMode(mode, legacyToggle) {
  return mode || (legacyToggle === "true" ? "rest" : "none");
}

const join = (base, path) => base.replace(/\/+$/, "") + "/" + path.replace(/^\/+/, "");
const newDeviceId = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

/** @param {any} def a SENSOR_DEFS entry @returns {object} the register_sensor body */
function sensorRegistration(def) {
  const data = {
    unique_id: def.unique_id,
    name: def.name,
    type: def.type,
    // HA needs a state at registration; the first update replaces it.
    state: def.type === "binary_sensor" ? false : "unknown",
    device_class: def.device_class,
    unit_of_measurement: def.unit,
    state_class: def.state_class,
    icon: def.icon,
    entity_category: def.entity_category,
  };
  for (const key of Object.keys(data)) {
    if (data[key] == null) delete data[key];
  }
  return data;
}

/** @param {{post: Function, ha: Function, urls: () => string[], load: () => any, save: (reg: any) => void, clear: () => void}} io */
export function createMobileApp(io) {
  // Webhooks need no token. Network errors and gateway statuses (530, 502...) try the next URL; an HTTP error is final.
  /** @param {string} type webhook message type @param {any} data @returns {Promise<any>} */
  async function webhook(type, data) {
    const reg = io.load();
    if (!reg || !reg.webhook_id) throw new Error("Not registered: press Register in the settings");
    const path = "api/webhook/" + reg.webhook_id;
    const urls = [reg.cloudhook_url, reg.remote_ui_url && join(reg.remote_ui_url, path), ...io.urls().map((b) => join(b, path))].filter(Boolean);
    if (!urls.length) throw new Error("Home Assistant address not set");
    let lastError;
    for (const url of urls) {
      try {
        return await io.post(url, { type, data });
      } catch (e) {
        if (!e || !e.status || GATEWAY_STATUSES.includes(e.status)) {
          lastError = e;
          continue;
        }
        // Home Assistant deleted the integration entry; the stored registration is dead.
        if (e.status === 410) {
          io.clear();
          throw new Error("Home Assistant removed this watch: press Register in the settings again");
        }
        throw e;
      }
    }
    throw new Error("Connection error: " + ((lastError && lastError.message) || lastError));
  }

  /** @returns {Promise<void>} */
  async function register() {
    const deviceId = (io.load() || {}).device_id || newDeviceId();
    const reg = await io.ha("/api/mobile_app/registrations", {
      device_id: deviceId,
      app_id: "ha_zepp",
      app_name: "HA Zepp",
      app_version: "2.0.0",
      device_name: "Zepp watch",
      manufacturer: "Amazfit",
      model: "Zepp OS watch",
      os_name: "Zepp OS",
      os_version: "",
      supports_encryption: false,
      app_data: {},
    });
    if (!reg || !reg.webhook_id) throw new Error("Unexpected response from Home Assistant");
    io.save({
      device_id: deviceId,
      webhook_id: reg.webhook_id,
      secret: reg.secret,
      cloudhook_url: reg.cloudhook_url,
      remote_ui_url: reg.remote_ui_url,
    });
    for (const def of SENSOR_DEFS) await webhook("register_sensor", sensorRegistration(def));
  }

  // Same rules as the modern build: only values a SENSOR_DEFS path resolves to; sensors HA reports
  // as not_registered are registered and sent again.
  /** @param {object} payload a buildPayload result @returns {Promise<any>} the update_sensor_states answer */
  async function updateSensors(payload) {
    const states = [];
    for (const def of SENSOR_DEFS) {
      const value = getPath(payload, def.path);
      if (value === undefined) continue;
      states.push({ unique_id: def.unique_id, type: def.type, state: def.type === "binary_sensor" ? Boolean(value) : value });
    }
    const result = await webhook("update_sensor_states", states);
    const missing = SENSOR_DEFS.filter((d) => result && result[d.unique_id] && result[d.unique_id].error && result[d.unique_id].error.code === "not_registered");
    for (const def of missing) await webhook("register_sensor", sensorRegistration(def));
    if (missing.length) {
      const ids = missing.map((d) => d.unique_id);
      await webhook("update_sensor_states", states.filter((s) => ids.indexOf(s.unique_id) !== -1));
    }
    return result;
  }

  return { register, webhook, updateSensors };
}
