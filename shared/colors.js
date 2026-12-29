// The favorite light colors, one list for every light (pure, used by both sides).
// Home Assistant keeps its own favorites per light and only serves them over WebSocket, which the
// Zepp side service does not have, so the app keeps this list; the default is HA's default palette.
export const DEFAULT_COLOR_FAVORITES = "2000K, 3500K, 5000K, 6500K, #7FACFF, #D796FF, #FF9EF3, #FF6E54";
export const MAX_COLOR_FAVORITES = 8;

const clamp = (v) => Math.round(Math.max(0, Math.min(255, v)));
const hex = (r, g, b) => (clamp(r) << 16) | (clamp(g) << 8) | clamp(b);

// Approximate screen color of a white temperature (the formula HA's frontend uses).
export function kelvinToHex(kelvin) {
  const t = kelvin / 100;
  const r = t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592;
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492;
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return hex(r, g, b);
}

// "2700K, #FF6E54" -> [{ color (swatch), data (light.turn_on) }]. Unreadable items are skipped;
// nothing readable means the default list.
/** @param {string} [text] @returns {{color: number, data: Record<string, any>}[]} */
export function parseColorFavorites(text) {
  const out = [];
  for (const item of String(text || "").split(/[\s,;]+/)) {
    const k = /^(\d{4,5})k$/i.exec(item);
    const c = /^#?([0-9a-f]{6})$/i.exec(item);
    if (k) out.push({ color: kelvinToHex(Number(k[1])), data: { color_temp_kelvin: Number(k[1]) } });
    else if (c) {
      const n = parseInt(c[1], 16);
      out.push({ color: n, data: { rgb_color: [n >> 16, (n >> 8) & 255, n & 255] } });
    }
  }
  if (!out.length) return parseColorFavorites(DEFAULT_COLOR_FAVORITES);
  return out.slice(0, MAX_COLOR_FAVORITES);
}
