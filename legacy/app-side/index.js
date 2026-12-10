import { MessageBuilder } from "../shared/message";
import { energyCategory } from "../lib/energy";
import { createMobileApp, sensorMode } from "../lib/mobile-app";

const messageBuilder = new MessageBuilder();

function getEntityList() {
  return settings.settingsStorage.getItem("entityList")
    ? JSON.parse(settings.settingsStorage.getItem("entityList"))
    : [];
}

function getFavoritesList() {
  const raw = settings.settingsStorage.getItem("favorites");
  if (!raw) return [];
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

async function fetchRequest(url, path, fetchParams = {}) {
  const token = settings.settingsStorage.getItem("HAToken");
  const res = await fetch({
    // Keep a base path such as https://host/ha behind a reverse proxy.
    url: url.trim().replace(/\/+$/, "") + "/" + path.replace(/^\/+/, ""),
    method: "GET",
    ...fetchParams,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...fetchParams.headers,
    },
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error("HTTP response code: " + res.status);
  }
  return res;
}

async function request(path, fetchParams) {
  const localHAIP = settings.settingsStorage.getItem("localHAIP");
  const externalHAIP = settings.settingsStorage.getItem("externalHAIP");
  const hasLocalIP = typeof localHAIP === "string";
  const hasExternalIP = typeof externalHAIP === "string";
  if (!hasLocalIP && !hasExternalIP) {
    throw new Error("No addresses to requests");
  }
  let error = "";
  if (hasLocalIP) {
    try {
      const res = await fetchRequest(localHAIP, path, fetchParams);
      return res;
    } catch (e) {
      error = e;
    }
  }
  if (hasExternalIP) {
    try {
      const res = await fetchRequest(externalHAIP, path, fetchParams);
      return res;
    } catch (e) {
      error = e;
    }
  }
  throw new Error("Connection error:\n" + error);
}

async function getEnabledEntities() {
  const { body } = await request("/api/states");
  const entities = typeof body === "string" ? JSON.parse(body) : body;
  const favList = getFavoritesList();
  const enabledEntities = getEntityList()
    .filter((item) => item.value || item.favorite || favList.includes(item.key))
    .map((item) => {
      const actualEntity = entities.find((it) => it.entity_id === item.key);
      if (!actualEntity) return null;
      let title = actualEntity.entity_id;
      let state = actualEntity.state;
      if (actualEntity.attributes) {
        if (typeof actualEntity.attributes.friendly_name === "string") {
          title = actualEntity.attributes.friendly_name;
        }
        if (typeof actualEntity.attributes.unit_of_measurement === "string") {
          state += actualEntity.attributes.unit_of_measurement;
        }
      }
      return {
        key: actualEntity.entity_id,
        title,
        state,
        type: actualEntity.entity_id.split(".")[0],
        favorite: !!(item.favorite || favList.includes(item.key)),
        area_id: item.area_id || "",
        area_name: item.area_name || "",
      };
    })
    .filter((item) => item);
  return enabledEntities;
}

// Enabled energy, water and gas sensors for the energy page; same rule as the modern build.
async function getEnergySensors() {
  const enabled = getEntityList().filter((i) => i && i.value).map((i) => i.key);
  const { body } = await request("/api/states");
  const entities = typeof body === "string" ? JSON.parse(body) : body;
  return entities
    .map((entity) => {
      const attrs = entity.attributes || {};
      const unit = typeof attrs.unit_of_measurement === "string" ? attrs.unit_of_measurement : "";
      return {
        key: entity.entity_id,
        title: typeof attrs.friendly_name === "string" ? attrs.friendly_name : entity.entity_id,
        state: entity.state + unit,
        type: "sensor",
        attributes: {
          device_class: attrs.device_class,
          unit_of_measurement: attrs.unit_of_measurement,
          state_class: attrs.state_class,
        },
      };
    })
    .filter((item) => enabled.includes(item.key) && energyCategory(item) !== null);
}

const CONTROL_ATTRIBUTES = {
  climate: ["hvac_modes", "temperature", "current_temperature", "min_temp", "max_temp", "target_temp_step"],
  cover: ["current_position", "supported_features"],
  fan: ["percentage", "percentage_step", "oscillating"],
  vacuum: ["battery_level", "supported_features"],
  alarm_control_panel: ["code_format", "code_arm_required"],
  lock: [],
};
// Domains the watch may call: the control domains plus notify (Sleep as Android).
const SERVICE_DOMAINS = [...Object.keys(CONTROL_ATTRIBUTES), "notify"];

async function getEntityState(entity_id) {
  const { body } = await request(`/api/states/${entity_id}`);
  const entity = typeof body === "string" ? JSON.parse(body) : body;
  if (!entity) return null;

  let title = entity.entity_id;
  let state = entity.state;
  if (entity.attributes) {
    if (typeof entity.attributes.friendly_name === "string") {
      title = entity.attributes.friendly_name;
    }
    if (typeof entity.attributes.unit_of_measurement === "string") {
      state += entity.attributes.unit_of_measurement;
    }
  }

  const actualEntity = {
    key: entity.entity_id,
    title,
    state,
    type: entity.entity_id.split(".")[0],
    attributes: {},
  };

  if (actualEntity.type === "light") {
    if (typeof entity.attributes.brightness === "number")
      actualEntity.attributes.brightness = Math.round(
        (entity.attributes.brightness / 255) * 100
      );

    if (Array.isArray(entity.attributes.rgb_color))
      actualEntity.attributes.rgb_color = entity.attributes.rgb_color;

    if (typeof entity.attributes.effect === "string")
      actualEntity.attributes.effect = entity.attributes.effect;

    if (Array.isArray(entity.attributes.effect_list))
      actualEntity.attributes.effect_list = entity.attributes.effect_list;

    actualEntity.attributes.supported_features =
      entity.attributes.supported_features;

    // Mode selection (legacy/lib/light-modes.js) needs these; undefined ones are left out.
    for (const key of ["supported_color_modes", "color_mode", "color_temp", "color_temp_kelvin", "min_color_temp_kelvin", "max_color_temp_kelvin", "min_mireds", "max_mireds", "hs_color"]) {
      if (entity.attributes[key] !== undefined) actualEntity.attributes[key] = entity.attributes[key];
    }
  }

  if (actualEntity.type === "media_player") {
    if (typeof entity.attributes.volume_level === "number")
      actualEntity.attributes.volume_level = entity.attributes.volume_level;

    if (typeof entity.attributes.is_volume_muted === "boolean")
      actualEntity.attributes.is_volume_muted =
        entity.attributes.is_volume_muted;

    if (typeof entity.attributes.media_position === "number")
      actualEntity.attributes.media_position = entity.attributes.media_position;

    if (typeof entity.attributes.media_duration === "number")
      actualEntity.attributes.media_duration = entity.attributes.media_duration;

    if (typeof entity.attributes.media_title === "string")
      actualEntity.attributes.media_title = entity.attributes.media_title;

    if (typeof entity.attributes.media_artist === "string")
      actualEntity.attributes.media_artist = entity.attributes.media_artist;

    actualEntity.attributes.supported_features =
      entity.attributes.supported_features;
  }

  // Attributes the control pages need (same lists as ENTITY_ATTRIBUTES in shared/protocol.js).
  for (const key of CONTROL_ATTRIBUTES[actualEntity.type] || []) {
    if (entity.attributes[key] !== undefined) actualEntity.attributes[key] = entity.attributes[key];
  }

  console.log(actualEntity);
  return actualEntity;
}

// Domains the legacy settings page and watch pages can list and control.
const SUPPORTED_DOMAINS = [
  "light",
  "switch",
  "input_boolean",
  "media_player",
  "script",
  "automation",
  "sensor",
  "binary_sensor",
  "climate",
  "cover",
  "fan",
  "lock",
  "vacuum",
  "alarm_control_panel",
];

/** @param {string} entityId */
const isSupportedEntity = (entityId) =>
  SUPPORTED_DOMAINS.indexOf(String(entityId || "").split(".")[0]) !== -1;

// area_id/area_name per entity, read from Home Assistant. An HA without /api/template leaves them
// empty and the Areas tab shows its hint; the entity list still refreshes.
async function getAreaMap() {
  const map = {};
  try {
    const res = await request("/api/template", {
      method: "POST",
      body: JSON.stringify({
        template:
          '{% set ns = namespace(out=[]) %}{% for a in areas() %}' +
          '{% set ns.out = ns.out + [{"area_id": a, "name": area_name(a), "entities": area_entities(a)}] %}' +
          '{% endfor %}{{ ns.out | tojson }}',
      }),
    });
    const body = typeof res.body === "string" ? JSON.parse(res.body) : res.body;
    (Array.isArray(body) ? body : []).forEach((area) => {
      if (!area || !area.area_id || !Array.isArray(area.entities)) return;
      area.entities.forEach((entityId) => {
        map[entityId] = { area_id: area.area_id, area_name: area.name || area.area_id };
      });
    });
  } catch (e) {
    // Areas are optional
  }
  return map;
}

/**
 * @param {any} state HA state object
 * @param {any} previous previous list item, if any
 * @param {Record<string, any>} areas entity_id to area
 */
function entityListItem(state, previous, areas) {
  const attrs = state.attributes || {};
  const area = areas[state.entity_id] || {};
  const kept = previous || {};
  return {
    key: state.entity_id,
    title: typeof attrs.friendly_name === "string" ? attrs.friendly_name : state.entity_id,
    value: !!kept.value,
    favorite: !!kept.favorite,
    unit: typeof attrs.unit_of_measurement === "string" ? attrs.unit_of_measurement : "",
    device_class: typeof attrs.device_class === "string" ? attrs.device_class : "",
    state_class: typeof attrs.state_class === "string" ? attrs.state_class : "",
    area_id: area.area_id || "",
    area_name: area.area_name || "",
  };
}

// Rebuilds the settings entity list from Home Assistant: known entities keep their order, their
// enabled flag and their favorite flag; new supported entities are appended disabled; vanished
// ones are dropped. Unit and area come along so the Energy and Areas tabs can group them.
/** @returns {Promise<any[]>} the merged list */
async function refreshEntityList() {
  const { body } = await request("/api/states");
  const states = typeof body === "string" ? JSON.parse(body) : body;
  const areas = await getAreaMap();
  const previous = getEntityList();
  const seen = {};
  const merged = [];

  previous.forEach((item) => {
    if (!item || !item.key || seen[item.key] || !isSupportedEntity(item.key)) return;
    const live = states.find((state) => state.entity_id === item.key);
    if (!live) return;
    seen[item.key] = true;
    merged.push(entityListItem(live, item, areas));
  });
  states.forEach((state) => {
    if (!state || !isSupportedEntity(state.entity_id) || seen[state.entity_id]) return;
    seen[state.entity_id] = true;
    merged.push(entityListItem(state, null, areas));
  });

  settings.settingsStorage.setItem("entityList", JSON.stringify(merged));
  settings.settingsStorage.setItem("entityListStatus", merged.length + " entities");
  return merged;
}

// --- Sensor sync modes (zepp2hass / mobile_app / rest); the watch only sends its readings. ---
const getSetting = (key) => settings.settingsStorage.getItem(key);
const setJson = (key, value) => settings.settingsStorage.setItem(key, JSON.stringify(value));

// POST JSON and parse the answer. An HTTP error carries .status so callers can tell it from a network error.
/** @param {string} url @param {object} body @param {object} [headers] @returns {Promise<any>} */
async function postJson(url, body, headers) {
  const res = await fetch({
    url,
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!res || !res.status) throw new Error("No response from " + url);
  if (res.status < 200 || res.status >= 300) {
    const err = new Error("HTTP " + res.status);
    err.status = res.status;
    throw err;
  }
  try {
    return typeof res.body === "string" && res.body !== "" ? JSON.parse(res.body) : res.body;
  } catch (e) {
    return res.body;
  }
}

const haBaseUrls = () =>
  [getSetting("localHAIP"), getSetting("externalHAIP")].filter((u) => typeof u === "string" && u.trim() !== "").map((u) => u.trim());

const joinHaUrl = (base, path) => base.replace(/\/+$/, "") + "/" + path.replace(/^\/+/, "");

// Local address first, then external; an HTTP error means HA answered, so it is not retried.
/** @param {string} path @param {object} body @returns {Promise<any>} */
async function haPost(path, body) {
  const bases = haBaseUrls();
  if (!bases.length) throw new Error("Home Assistant address not set");
  const token = getSetting("HAToken");
  if (!token) throw new Error("Home Assistant token not set");
  let lastError;
  for (const base of bases) {
    try {
      return await postJson(joinHaUrl(base, path), body, { Authorization: `Bearer ${token}` });
    } catch (e) {
      if (e && e.status) throw e;
      lastError = e;
    }
  }
  throw new Error("Connection error: " + ((lastError && lastError.message) || lastError));
}

const mobileApp = createMobileApp({
  post: postJson,
  ha: haPost,
  urls: haBaseUrls,
  load() {
    try {
      return JSON.parse(getSetting("mobileApp"));
    } catch (e) {
      return null;
    }
  },
  save: (reg) => setJson("mobileApp", reg),
  // A removed registration must not keep the "Registered" status on the settings page.
  clear: () => {
    settings.settingsStorage.removeItem("mobileApp");
    setJson("status", { ok: false, message: "Home Assistant removed this watch: press Register in the settings again" });
  },
});

/** @param {object} payload @returns {Promise<void>} */
async function sendZepp2hass(payload) {
  const url = (getSetting("zepp2hassUrl") || "").trim();
  if (!url) throw new Error("zepp2hass webhook URL not set");
  const res = await postJson(url, payload);
  if (!res || res.status !== "ok") throw new Error("Unexpected response from zepp2hass");
}

const currentSensorMode = () => sensorMode(getSetting("sensorMode"), getSetting("updateSensorsBool"));

// Returns what the watch needs: {disabled}, {mode: "rest"} (it then posts one sensor at a time via
// UPDATE_SENSORS) or {mode} once sent. A failure is saved in lastSync, without the token, and rethrown.
/** @param {object} payload @returns {Promise<object>} */
async function syncSensors(payload) {
  const mode = currentSensorMode();
  if (mode === "none") return { disabled: true };
  if (mode === "rest") return { mode: "rest" };
  try {
    if (!payload || typeof payload !== "object") throw new Error("No sensor payload");
    if (mode === "zepp2hass") await sendZepp2hass(payload);
    else await mobileApp.updateSensors(payload);
    setJson("lastSync", { time: Date.now(), ok: true });
  } catch (e) {
    setJson("lastSync", { time: Date.now(), ok: false, error: (e && e.message) || String(e) });
    throw e;
  }
  return { mode };
}

/** @returns {Promise<void>} */
async function registerMobileApp() {
  try {
    await mobileApp.register();
    setJson("status", { ok: true, message: "Registered" });
  } catch (e) {
    setJson("status", { ok: false, message: (e && e.message) || String(e) });
  }
}

AppSideService({
  onInit() {
    console.log("onInit");
    messageBuilder.listen(() => {});
    settings.settingsStorage.addListener(
      "change",
      async ({ key, newValue, oldValue }) => {
        if (key === "entityList" || key === "favorites") {
          const enabledEntities = await getEnabledEntities();
          messageBuilder.call({
            action: "listUpdate",
            value: enabledEntities,
          });
        }
        if (key === "mobileAppRegisterRequest") await registerMobileApp();
        if (key === "listFetchRandom") {
          try {
            await refreshEntityList();
          } catch (e) {
            settings.settingsStorage.setItem(
              "entityListStatus",
              (e && e.message) || String(e)
            );
          }
        }
      }
    );
    messageBuilder.on("request", async (ctx) => {
      try {
      const payload = messageBuilder.buf2Json(ctx.request.payload);
      if (payload.method === "TOGGLE_SWITCH") {
        let state = "off";
        let service = "switch";
        if (payload.value) {
          state = "on";
        }
        if (payload.service) {
          service = payload.service;
        }
        await request(`/api/services/${service}/turn_${state}`, {
          method: "POST",
          body: JSON.stringify({
            entity_id: payload.entity_id,
          }),
        });
        ctx.response({ data: { result: [] } });
      }
      if (payload.method == "PRESS_BUTTON") {
        let state = "off";
        if (payload.current_state === "off") {
          state = "on";
        }
        await request(`/api/services/${payload.service}/turn_${state}`, {
          method: "POST",
          body: JSON.stringify({
            entity_id: payload.entity_id,
          }),
        });
        ctx.response({ data: { result: [] } });
      }
      if (payload.method === "LIGHT_SET") {
        await request(`/api/services/${payload.service}/turn_on`, {
          method: "POST",
          body: JSON.stringify({
            entity_id: payload.entity_id,
            ...JSON.parse(payload.value),
          }),
        });
        ctx.response({ data: { result: [] } });
      }
      if (payload.method === "MEDIA_ACTION") {
        await request(`/api/services/media_player/${payload.service}`, {
          method: "POST",
          body: JSON.stringify({
            entity_id: payload.entity_id,
            ...JSON.parse(payload.value),
          }),
        });
        ctx.response({ data: { result: [] } });
      }
      if (payload.method === "CALL_SERVICE") {
        // Only known domains, and plain service names: the path comes from the watch.
        if (!SERVICE_DOMAINS.includes(payload.domain) || typeof payload.service !== "string" || !/^[a-z0-9_]+$/.test(payload.service)) {
          ctx.response({ data: { error: "Invalid service" } });
          return;
        }
        await request(`/api/services/${payload.domain}/${payload.service}`, {
          method: "POST",
          body: JSON.stringify({ ...payload.data, ...(payload.entity_id ? { entity_id: payload.entity_id } : {}) }),
        });
        ctx.response({ data: { result: [] } });
      }
      if (payload.method === "GET_ENTITY_LIST") {
        try {
          const enabledEntities = await getEnabledEntities();
          ctx.response({ data: { result: enabledEntities } });
        } catch (e) {
          ctx.response({ data: { error: e.message } });
        }
      }
      if (payload.method === "GET_ENTITY") {
        try {
          const entityState = await getEntityState(payload.entity_id);
          ctx.response({ data: { result: entityState } });
        } catch (e) {
          ctx.response({ data: { error: e.message } });
        }
      }
      if (payload.method === "GET_ENERGY") {
        try {
          const result = await getEnergySensors();
          ctx.response({ data: { result } });
        } catch (e) {
          ctx.response({ data: { error: e.message } });
        }
      }
      // Sleep as Android settings for the watch page.
      if (payload.method === "GET_CONFIG") {
        const get = (key) => settings.settingsStorage.getItem(key) || "";
        ctx.response({
          data: { result: { saaNotifyService: get("saaNotifyService"), saaStatusEntity: get("saaStatusEntity") } },
        });
      }
      if (payload.method === "GET_UPDATE_SENSORS_STATE") {
        ctx.response({ data: { result: currentSensorMode() !== "none" } });
      }
      if (payload.method === "SYNC_SENSORS") {
        try {
          ctx.response({ data: { result: await syncSensors(payload.payload) } });
        } catch (e) {
          ctx.response({ data: { error: e.message } });
        }
      }
      if (payload.method === "UPDATE_SENSORS") {
        const attributes = payload.attributes;
        try {
          // send request and await in case of caught error
          await request(
            `/api/states/sensor.${payload.device_id}_${payload.sensor_name}`,
            {
              method: "POST",
              body: JSON.stringify({
                state: payload.state,
                attributes,
              }),
            }
          );
          ctx.response({ data: { result: [] } });
        } catch (e) {
          ctx.response({ data: { error: e.message } });
        }
      }
      } catch (e) {
        // Without a response the watch waits until the request times out.
        ctx.response({ data: { error: e.message } });
      }
    });
  },

  async onRun() {
    console.log("onRun");
  },

  onDestroy() {},
});
