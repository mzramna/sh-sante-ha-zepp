// The single router of watch -> Home Assistant requests: the phone (`requester.request`, BLE) or
// directly over the watch Wi-Fi (`globalThis.fetch`, LAN URL first, then external URL), as chosen by
// the user's `connectionMode` (phone | watch | phone_first | watch_first, see routeOrder).
// Every screen calls `requestOrDirect`; credentials come from `localStorage` (filled by GET_CONFIG).
import { localStorage } from "@zos/storage";
import { getText } from "@zos/i18n";
import { connectStatus } from "@zos/ble";
import { FEATURES } from "../config/build.js";
import { METHOD, ENTITY_ATTRIBUTES } from "../shared/protocol.js";
import { ENTITY_ID, NAME, normalizeConnectionMode } from "../shared/validate.js";
import { areasTemplate } from "../shared/ha-templates.js";
import { SENSOR_DEFS, getPath } from "../shared/zepp2hass.js";

/**
 * HTTP statuses sent by a gateway/proxy/tunnel in front of HA (not by HA itself): the request did not reach HA,
 * so they count as transport failures (next URL/route, no lastGoodBase, Wi-Fi backoff) and repeating a write is safe.
 * 504/524 are not here: the gateway may have forwarded the request, so they stay "answered".
 * Mirrors app-side/http.js and legacy/app-side/http.js (separate bundles): keep the three lists equal (test/legacy-http.test.js).
 */
export const GATEWAY_STATUSES = [502, 503, 521, 522, 523, 525, 526, 530];

const KEY_HA_CONFIG = "ha_direct_config";
const TIMEOUT_MS = 4000;

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const isEntityId = (id) => typeof id === "string" && ENTITY_ID.test(id);
const isName = (s) => typeof s === "string" && NAME.test(s);

// An error raised by local checks, outside any network transport: nothing was sent (or the answer was
// malformed), so it neither proves the Wi-Fi is down nor that a write might have reached HA.
/** @param {string} msg */
const localError = (msg) => Object.assign(new Error(msg), { local: true });
// Methods that change state in HA and are not idempotent (a repeated toggle undoes the first one).
// SYNC_SENSORS only sets states, so repeating it is harmless and keeps its fallback.
const WRITE_METHODS = [METHOD.CALL_SERVICE];

/**
 * @param {Record<string, any>} cfg
 */
export function saveDirectConfig(cfg) {
  if (!cfg || typeof cfg !== "object") return;
  try {
    // Replace, not merge: every GET_CONFIG carries the full set, so going back to "phone" drops the token.
    localStorage.setItem(KEY_HA_CONFIG, JSON.stringify(cfg));
  } catch (e) {
    // Ignore storage block
  }
}

export function loadDirectConfig() {
  try {
    const raw = /** @type {any} */ (localStorage).getItem(KEY_HA_CONFIG, "");
    return raw ? JSON.parse(raw) || {} : {};
  } catch (e) {
    return {};
  }
}

/**
 * @param {string} base
 * @param {string} path
 */
export function joinUrl(base, path) {
  return String(base || "").replace(/\/+$/, "") + "/" + String(path || "").replace(/^\/+/, "");
}

/**
 * @param {Record<string, any>} [cfg]
 */
export function directBaseUrls(cfg = loadDirectConfig()) {
  return [cfg.localUrl, cfg.externalUrl]
    .filter((u) => typeof u === "string" && u.trim() !== "")
    .map((u) => u.trim());
}

/** @param {any} cfg */
const REST_SENSORS_OK = (cfg) => cfg.sensorMode === "rest" && directBaseUrls(cfg).length > 0 && Boolean(cfg.token);

// "" when `method` can run over the watch Wi-Fi, else the i18n key explaining why not.
/** @param {string} method @param {any} [cfg] */
export function directUnavailableReason(method, cfg = loadDirectConfig()) {
  if (!FEATURES.directWifi || method === METHOD.CAMERA_SNAPSHOT) return "conn_needs_phone";
  if (typeof globalThis.fetch !== "function") return "conn_watch_no_wifi";
  if (method === METHOD.SYNC_SENSORS) {
    // mobile_app needs the registration webhook, which stays on the phone.
    if (!cfg.sensorMode || cfg.sensorMode === "none") return ""; // direct answers {disabled:true}
    return (cfg.sensorMode === "zepp2hass" && cfg.zepp2hassUrl) || REST_SENSORS_OK(cfg) ? "" : "conn_needs_phone";
  }
  return directBaseUrls(cfg).length > 0 && cfg.token ? "" : "conn_no_credentials";
}

/** @param {Record<string, any>} [cfg] */
export function canDirectHa(cfg = loadDirectConfig()) {
  return !directUnavailableReason(METHOD.GET_ENTITY, cfg);
}

// Is the phone link up? Without the API, assume yes and let the request fail.
export function phoneAvailable() {
  try {
    return connectStatus() !== false;
  } catch (e) {
    return true;
  }
}

// Routes to try, in order, for a mode. `phone`/`wifi` say whether each is currently usable.
// "phone" is the last resort when nothing is usable (the request then fails with its own error),
// except in "watch" mode, which never touches the phone.
/** @param {string} mode @param {{phone: boolean, wifi: boolean}} avail */
export function routeOrder(mode, { phone, wifi }) {
  if (mode === "watch") return wifi ? ["direct"] : [];
  if (mode === "phone_first") return phone ? (wifi ? ["phone", "direct"] : ["phone"]) : wifi ? ["direct"] : ["phone"];
  if (mode === "watch_first") return wifi ? ["direct", "phone"] : ["phone"];
  return ["phone"];
}

// After a direct transport failure (no HTTP status) skip Wi-Fi for a while: each try costs up to 2 x timeout.
const DIRECT_BACKOFF_MS = 30000;
let directDownUntil = 0;
// Base URL that answered last (like app-side lastGood): tried first, so a write away from home does not stop at the dead LAN URL.
let lastGoodBase = "";

/** Forget a past direct failure (tests only). */
export function resetDirectBackoff() {
  directDownUntil = 0;
  lastGoodBase = "";
}

/**
 * @param {any} raw
 */
export function toEntity(raw) {
  const id = raw.entity_id;
  const a = Array.isArray(raw.attributes) ? Object.fromEntries(raw.attributes) : raw.attributes || {};
  const domain = id.split(".")[0];
  const keys = hasOwn(ENTITY_ATTRIBUTES, domain) ? ENTITY_ATTRIBUTES[domain] : [];
  const attributes = {};
  for (const key of keys) {
    if (a[key] !== undefined) attributes[key] = a[key];
  }
  if (domain === "light") {
    if (typeof a.brightness === "number") {
      attributes.brightness_pct = Math.round((a.brightness / 255) * 100);
    }
    if (attributes.hs_color !== undefined && attributes.hs_color !== null) {
      attributes.hs_color = Array.isArray(attributes.hs_color) ? attributes.hs_color : Array.from(attributes.hs_color);
    }
    if (attributes.rgb_color !== undefined && attributes.rgb_color !== null) {
      attributes.rgb_color = Array.isArray(attributes.rgb_color) ? attributes.rgb_color : Array.from(attributes.rgb_color);
    }
  }
  return {
    entity_id: id,
    domain,
    name: a.friendly_name || id,
    state: raw.state,
    unit: a.unit_of_measurement || "",
    area: raw.area || "",
    attributes,
  };
}

/** @param {string} url @param {{method?: string, headers?: Record<string, string>, body?: any, timeout?: number}} [opts] */
export async function directFetch(url, { method = "GET", headers = {}, body, timeout = TIMEOUT_MS } = {}) {
  const fetchFn = /** @type {any} */ (globalThis.fetch);
  const res = await fetchFn({
    url,
    method,
    timeout,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  if (!res || !res.status) throw new Error(`No response from ${url}`);
  let data = res.body;
  if (typeof data === "string" && data !== "") {
    try {
      data = JSON.parse(data);
    } catch (e) {
      // keep plain text
    }
  }
  if (res.status < 200 || res.status >= 300) {
    const err = new Error(`HTTP ${res.status}`);
    // A gateway status carries no `status`: callers read that as "HA answered".
    if (GATEWAY_STATUSES.includes(res.status)) /** @type {any} */ (err).gateway = true;
    else /** @type {any} */ (err).status = res.status;
    throw err;
  }
  return data;
}

// `write`: the request is not idempotent, so after a transport error (it may have reached HA) the next URL is not tried.
/** @param {string} path @param {{method?: string, headers?: Record<string, string>, body?: any, write?: boolean}} [opts] @param {any} [cfg] */
export async function directHaRequest(path, { write = false, ...opts } = {}, cfg = loadDirectConfig()) {
  const all = directBaseUrls(cfg);
  if (!all.length || !cfg.token) throw localError("Direct HA credentials not available");
  const urls = all.includes(lastGoodBase) ? [lastGoodBase, ...all.filter((u) => u !== lastGoodBase)] : all;
  let lastErr;
  for (const base of urls) {
    try {
      const data = await directFetch(joinUrl(base, path), {
        ...opts,
        headers: { Authorization: `Bearer ${cfg.token}`, ...opts.headers },
      });
      lastGoodBase = base;
      return data;
    } catch (e) {
      if (e && typeof /** @type {any} */ (e).status === "number") lastGoodBase = base; // HTTP error: this URL did answer
      if ((write && !(e && /** @type {any} */ (e).gateway)) || (e && typeof /** @type {any} */ (e).status === "number")) throw e;
      lastErr = e;
    }
  }
  throw lastErr || new Error("Direct HA connection failed");
}

const REST_SENSORS = ["heart_rate", "heart_rate_resting", "battery", "steps", "calories", "distance", "pai"];

/**
 * @param {any} payload
 * @param {Record<string, any>} [cfg]
 */
export async function directSyncSensors(payload, cfg = loadDirectConfig()) {
  if (!payload || typeof payload !== "object") throw localError("No sensor payload");
  const mode = cfg.sensorMode || "none";
  if (mode === "none") return { disabled: true };
  const interval = Number(cfg.syncInterval) || 5;

  if (mode === "zepp2hass") {
    if (!cfg.zepp2hassUrl) throw localError("zepp2hass webhook URL not set");
    const res = await directFetch(cfg.zepp2hassUrl, { method: "POST", body: payload });
    if (!res || res.status !== "ok") throw localError("Unexpected response from zepp2hass");
    return { interval };
  }

  if (mode === "rest") {
    const device =
      String((payload.device && payload.device.deviceName) || "zepp")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "") || "zepp";
    for (const def of SENSOR_DEFS) {
      const value = getPath(payload, def.path);
      if (value === undefined || !REST_SENSORS.includes(def.unique_id)) continue;
      await directHaRequest(
        `/api/states/sensor.${device}_${def.unique_id}`,
        {
          method: "POST",
          body: {
            state: value,
            attributes: {
              friendly_name: def.name,
              unit_of_measurement: def.unit,
              icon: def.icon,
              state_class: def.state_class,
            },
          },
        },
        cfg
      );
    }
    return { interval };
  }

  throw localError(`Direct sync not supported for mode: ${mode}`);
}

/** @param {string} method @param {Record<string, any>} [params] @param {any} [cfg] */
export async function tryDirectMethod(method, params = {}, cfg = loadDirectConfig()) {
  if (method === METHOD.SYNC_SENSORS) {
    if (typeof globalThis.fetch !== "function") throw localError("No watch fetch");
    const mode = cfg.sensorMode;
    if (!mode || mode === "none") return { disabled: true };
    if (mode === "zepp2hass" && cfg.zepp2hassUrl) {
      return directSyncSensors(params.payload, cfg);
    }
    if (mode === "rest" && canDirectHa(cfg)) {
      return directSyncSensors(params.payload, cfg);
    }
    throw localError("Direct sensor sync unavailable");
  }

  if (!canDirectHa(cfg)) throw localError("Direct HA unavailable");

  if (method === METHOD.GET_ENTITY) {
    const { entity_id } = params;
    if (!isEntityId(entity_id)) throw localError("Invalid entity_id");
    const raw = await directHaRequest(`/api/states/${entity_id}`, {}, cfg);
    return toEntity(raw);
  }

  if (method === METHOD.CALL_SERVICE) {
    const { domain, service, entity_id, data = {} } = params;
    if (!isName(domain) || !isName(service)) throw localError("Invalid service");
    await directHaRequest(
      `/api/services/${domain}/${service}`,
      { method: "POST", body: { entity_id, ...data }, write: true },
      cfg
    );
    return { ok: true };
  }

  if (method === METHOD.GET_AREAS) {
    const ids = (cfg.enabledIds || []).filter(isEntityId);
    if (!ids.length) return [];
    try {
      return await directHaRequest("/api/template", { method: "POST", body: { template: areasTemplate(ids) } }, cfg);
    } catch (e) {
      // Like the phone: an HA without /api/template just has no areas.
      if (e && typeof (/** @type {any} */ (e).status) === "number") return [];
      throw e;
    }
  }

  if (method === METHOD.GET_ENTITIES) {
    const wanted = Array.isArray(params.ids) ? params.ids.filter(isEntityId) : (cfg.enabledIds || []).filter(isEntityId);
    if (!wanted.length) return []; // like the phone
    const states = await directHaRequest("/api/states", {}, cfg);
    const byId = new Map((Array.isArray(states) ? states : []).map((s) => [s.entity_id, s]));
    return wanted.filter((id) => byId.has(id)).map((id) => toEntity(byId.get(id)));
  }

  throw localError(`Method ${method} requires phone bridge`);
}

/** @param {any} requester @param {{method: string, params?: any}} req @param {any} [opts] */
const callPhone = (requester, req, opts) => (opts !== undefined ? requester.request(req, opts) : requester.request(req));
// The phone side service forwards only e.message, so an HA error from it reads "HTTP 500" (format: HttpError in app-side/http.js).
/** @param {any} e */
const phoneStatus = (e) => {
  if (!e) return 0;
  if (typeof (/** @type {any} */ (e).status) === "number") return /** @type {any} */ (e).status;
  const m = /\bHTTP (\d{3})\b/.exec(String(e.message !== undefined ? e.message : e));
  return m ? Number(m[1]) : 0;
};
// A gateway status ("HTTP 530" from the phone, or from directFetch) is a transport failure, not an HA answer.
/** @param {any} e */
const isGateway = (e) => Boolean(e) && (e.gateway === true || GATEWAY_STATUSES.includes(phoneStatus(e)));
/** @param {any} e */
const hasStatus = (e) => phoneStatus(e) > 0 && !isGateway(e);

// GET_CONFIG asks the phone (that is where the settings live) and caches the answer. With a Wi-Fi mode
// cached, a missing or failing phone falls back to that cache (no cache means mode "phone": plain request).
/** @param {any} requester @param {{method: string, params?: any}} req @param {any} [opts] */
async function requestConfig(requester, req, opts) {
  const cached = loadDirectConfig();
  const wifiMode = normalizeConnectionMode(cached.connectionMode) !== "phone";
  if (wifiMode && !phoneAvailable()) return cached;
  try {
    const res = await callPhone(requester, req, opts);
    if (res && typeof res === "object") saveDirectConfig(res);
    return res;
  } catch (e) {
    if (wifiMode) return cached;
    throw e;
  }
}

// The one entry point for requests to Home Assistant; same signature as `requester.request`.
/** @param {any} requester @param {{method: string, params?: any}} req @param {any} [opts] */
export async function requestOrDirect(requester, req, opts) {
  const { method, params = {} } = req || {};
  // Kill switch: always the phone, and never cache credentials on the watch.
  if (!FEATURES.directWifi) {
    // A token cached by a build with the flag on must not outlive it: saveDirectConfig({}) empties the cache.
    if (method === METHOD.GET_CONFIG) saveDirectConfig({});
    return callPhone(requester, req, opts);
  }
  if (method === METHOD.GET_CONFIG) return requestConfig(requester, req, opts);

  const cfg = loadDirectConfig();
  const mode = normalizeConnectionMode(cfg.connectionMode);
  const reason = directUnavailableReason(method, cfg);
  const order = routeOrder(mode, { phone: phoneAvailable(), wifi: !reason && (mode === "watch" || Date.now() >= directDownUntil) });
  if (!order.length) throw new Error(getText(reason || "conn_watch_no_wifi"));
  const write = WRITE_METHODS.includes(method);
  let firstErr;
  for (const route of order) {
    try {
      return route === "phone" ? await callPhone(requester, req, opts) : await tryDirectMethod(method, params, cfg);
    } catch (e) {
      if (firstErr === undefined) firstErr = e; // the preferred route's error is the one shown
      if (hasStatus(e)) throw e; // the other side answered: do not repeat the action
      const local = Boolean(e) && /** @type {any} */ (e).local === true;
      // A write that failed in transport may have arrived: repeating it on the other route could undo it.
      if (route === "direct" && mode !== "watch" && !local) directDownUntil = Date.now() + DIRECT_BACKOFF_MS;
      if (write && !local && !isGateway(e)) throw firstErr; // a gateway error: the write never reached HA
    }
  }
  throw firstErr;
}
