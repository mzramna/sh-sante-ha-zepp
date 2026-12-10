// Light modes for the legacy (API 1.0) light page. Same rules as utils/features.js, utils/theme.js
// and utils/ui.js (roundStep), copied because legacy/ cannot import from the modern tree.
// Pure: no hm* globals, so tests run in Node.

/** @param {string[] | undefined} colorModes */
export const supportsBrightness = (colorModes) => (colorModes || []).some((m) => m !== "onoff");

/**
 * @param {string[] | undefined} colorModes
 * @param {Record<string, any>} [attrs]
 */
export const supportsColorTemp = (colorModes, attrs = {}) =>
  (colorModes || []).some((m) => ["color_temp", "rgbww", "xy"].includes(m)) ||
  Boolean(attrs && (attrs.color_temp != null || attrs.color_temp_kelvin != null || attrs.min_color_temp_kelvin != null || attrs.min_mireds != null));

/**
 * @param {string[] | undefined} colorModes
 * @param {Record<string, any>} [attrs]
 */
export const supportsColor = (colorModes, attrs = {}) =>
  (colorModes || []).some((m) => ["hs", "rgb", "rgbw", "rgbww", "xy"].includes(m)) ||
  Boolean(attrs && (attrs.hs_color != null || attrs.rgb_color != null));

/**
 * @param {any} colorModes supported_color_modes of the light
 * @param {any} [attrs] light attributes
 */
export function lightModes(colorModes, attrs = {}) {
  if (colorModes && colorModes.length === 1 && colorModes[0] === "onoff") return [];
  const modes = [];
  if (supportsBrightness(colorModes)) modes.push("brightness");
  if (supportsColorTemp(colorModes, attrs)) modes.push("color_temp");
  if (supportsColor(colorModes, attrs)) modes.push("color");
  if (!modes.length && colorModes && colorModes.length > 0) modes.push("brightness");
  return modes;
}

/**
 * @param {number} h hue 0-360
 * @param {number} [s] saturation 0-100
 * @param {number} [v] value 0-100
 */
export function hsvToHex(h, s = 100, v = 100) {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(100, s)) / 100;
  v = Math.max(0, Math.min(100, v)) / 100;

  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;

  let r = 0, g = 0, b = 0;
  if (h < 60) {
    r = c; g = x;
  } else if (h < 120) {
    r = x; g = c;
  } else if (h < 180) {
    g = c; b = x;
  } else if (h < 240) {
    g = x; b = c;
  } else if (h < 300) {
    r = x; b = c;
  } else {
    r = c; b = x;
  }

  const r255 = Math.round((r + m) * 255);
  const g255 = Math.round((g + m) * 255);
  const b255 = Math.round((b + m) * 255);
  return (r255 << 16) | (g255 << 8) | b255;
}

// Next value on the step grid in the given direction (+1 / -1), clamped to [min, max].
/**
 * @param {number} current current value
 * @param {number} step step size
 * @param {number} direction +1 or -1
 * @param {number} [min]
 * @param {number} [max]
 */
export function stepValue(current, step, direction, min = 0, max = 100) {
  let target;
  const eps = step * 1e-6;
  if (direction > 0) {
    target = Math.floor((current + eps) / step) * step + step;
  } else if (direction < 0) {
    target = Math.ceil((current - eps) / step) * step - step;
  } else {
    target = Math.round(current / step) * step;
  }
  const decimals = (String(step).split(".")[1] || "").length;
  target = Number(target.toFixed(decimals));
  return Math.min(max, Math.max(min, target));
}

// Range, step, unit and current value of a mode. Brightness comes as a percent from the app-side.
/**
 * @param {string} mode brightness, color_temp or color
 * @param {any} [attrs] light attributes
 */
export function modeSpec(mode, attrs = {}) {
  if (mode === "brightness") {
    return { min: 0, max: 100, step: 10, unit: "%", value: attrs.brightness || 0 };
  }
  if (mode === "color_temp") {
    const min = attrs.min_color_temp_kelvin || (attrs.max_mireds ? Math.round(1000000 / attrs.max_mireds) : 2700);
    const max = attrs.max_color_temp_kelvin || (attrs.min_mireds ? Math.round(1000000 / attrs.min_mireds) : 6500);
    const value = attrs.color_temp_kelvin || (attrs.color_temp ? Math.round(1000000 / attrs.color_temp) : min);
    return { min, max, step: 250, unit: "K", value };
  }
  return { min: 0, max: 360, step: 30, unit: "°", value: attrs.hs_color ? attrs.hs_color[0] : 0 };
}

// Ring colour for a value: fixed per mode, except colour mode where the hue is the colour.
/**
 * @param {string} mode brightness, color_temp or color
 * @param {number} value current value
 */
export function modeColor(mode, value) {
  if (mode === "brightness") return 0xffc107;
  if (mode === "color_temp") return 0xffb14e;
  return hsvToHex(value, 100, 100);
}

// Body of the LIGHT_SET value (the app-side spreads it into light.turn_on).
/**
 * @param {string} mode brightness, color_temp or color
 * @param {number} value value to send
 * @param {any} attrs light attributes
 */
export function modePayload(mode, value, attrs) {
  if (mode === "brightness") return { brightness_pct: value };
  if (mode === "color_temp") return { color_temp_kelvin: value };
  const sat = attrs && attrs.hs_color && attrs.hs_color[1] != null ? attrs.hs_color[1] : 100;
  return { hs_color: [value, sat] };
}

/**
 * Light screen geometry scaled to the screen (Band 7 is 194x368, the others up to 480 wide).
 * @param {number} width screen width
 * @param {number} height screen height
 * @returns {{ring: number, ringY: number, stepW: number, btnW: number}} ring size/top, -/+ and toggle/effect button widths
 */
export function lightLayout(width, height) {
  const ringY = 176;
  return {
    ring: Math.max(60, Math.min(220, width - 40, height - ringY - 64)),
    ringY,
    stepW: Math.min(120, width / 2 - 20),
    btnW: Math.min(160, width / 2 - 20),
  };
}
