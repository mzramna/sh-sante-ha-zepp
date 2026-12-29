// Watch <-> phone (app-side) contract. Pages call `this.request({ method, params })`
// (ZML BasePage); app-side answers in onRequest with res(null, result) or
// res(errorMessage). A rejected request carries that message.
//
// Entity (what the watch gets for any entity):
//   { entity_id, domain, name, state, unit, area, attributes }
//   `attributes` holds only the domain fields the watch uses, copied as HA sends them
//   (missing ones are left out), except light brightness converted to percent:
export const ENTITY_ATTRIBUTES = {
  light: [
    "brightness_pct",
    "supported_color_modes",
    "color_mode",
    "color_temp",
    "min_mireds",
    "max_mireds",
    "color_temp_kelvin",
    "min_color_temp_kelvin",
    "max_color_temp_kelvin",
    "hs_color",
    "rgb_color",
    "effect",
    "effect_list",
  ],
  sensor: ["device_class", "state_class", "unit_of_measurement"],
  media_player: ["volume_level", "media_title", "media_artist", "supported_features"],
  climate: ["hvac_modes", "temperature", "current_temperature", "min_temp", "max_temp", "target_temp_step"],
  cover: ["current_position", "supported_features"],
  fan: ["percentage", "percentage_step", "oscillating"],
  vacuum: ["battery_level", "supported_features"],
  alarm_control_panel: ["code_format", "code_arm_required"],
};
//   name = friendly_name || entity_id; unit = unit_of_measurement || ""; area = "" (reserved).

export const METHOD = {
  // {ids?: string[]} -> Entity[]; no ids: the entities the user enabled in settings.
  GET_ENTITIES: "GET_ENTITIES",
  // {entity_id} -> Entity
  GET_ENTITY: "GET_ENTITY",
  // {domain, service, entity_id, data?} -> {ok: true}
  CALL_SERVICE: "CALL_SERVICE",
  // {} -> [{area_id, name, entity_ids: string[]}]  (only enabled entities)
  GET_AREAS: "GET_AREAS",
  // {} -> {favorites: string[], sensorMode, syncInterval, saaNotifyService, saaStatusEntity, connectionMode,
  //        colorWheel: boolean, colorFavorites: {color, data}[],
  //        (only when connectionMode !== "phone": localUrl, externalUrl, token, zepp2hassUrl, enabledIds)}
  GET_CONFIG: "GET_CONFIG",
  // {entity_id, width, height} -> {file}  (image sent with the file transfer API)
  CAMERA_SNAPSHOT: "CAMERA_SNAPSHOT",
  // {payload} -> {interval: minutes}  (payload: shared/zepp2hass.js shape)
  SYNC_SENSORS: "SYNC_SENSORS",
};

// settings.settingsStorage keys (phone). The first three keep their 1.x names so
// existing installs keep working after the update.
export const SETTING = {
  LOCAL_URL: "localHAIP",
  EXTERNAL_URL: "externalHAIP",
  TOKEN: "HAToken",
  ENTITY_LIST: "entityList", // JSON [{key, title, value: bool}]
  FAVORITES: "favorites", // JSON string[] of entity ids
  CONNECTION_MODE: "connectionMode", // one of CONNECTION_MODES
  SENSOR_MODE: "sensorMode", // "none" | "zepp2hass" | "mobile_app" | "rest"
  ZEPP2HASS_URL: "zepp2hassUrl",
  SYNC_INTERVAL: "syncInterval", // minutes, string
  MOBILE_APP: "mobileApp", // JSON registration, see app-side/mobile-app.js
  REGISTER_REQUEST: "mobileAppRegisterRequest", // written by the settings button
  REFRESH_ENTITIES: "listFetchRandom", // written by the settings button; app-side refills ENTITY_LIST
  // Sleep as Android: HA notify service of the phone running SaA and the HA Companion
  // app (e.g. "mobile_app_pixel_8"), and an entity showing the SaA state.
  SAA_NOTIFY_SERVICE: "saaNotifyService",
  SAA_STATUS_ENTITY: "saaStatusEntity",
  COLOR_WHEEL: "colorWheel", // "false" hides the color disc on the watch
  COLOR_FAVORITES: "colorFavorites", // text: "2700K, #FF6E54", see shared/colors.js
  STATUS: "status", // JSON {ok, message} shown in settings after register/refresh
  LAST_SYNC: "lastSync", // JSON {time, ok, error?}
};

// Route of the watch requests to Home Assistant: only the phone (BLE side service), only the watch
// (Wi-Fi), the phone with the watch as fallback, the watch with the phone as fallback.
export const CONNECTION_MODES = ["phone", "watch", "phone_first", "watch_first"];
