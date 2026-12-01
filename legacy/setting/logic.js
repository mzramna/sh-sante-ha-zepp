// Pure helpers of the legacy phone settings page (setting/index.js): no Zepp globals, so Node can test them.
export const PAGE_SIZE = 20;
export const INTERACTIVE = ["light.", "switch.", "input_boolean.", "media_player.", "script.", "automation."];
export const SENSORS = ["sensor.", "binary_sensor."];
const DOMAINS = [...INTERACTIVE, ...SENSORS];

const MASK = "••••••••";

// Only the last 4 characters show. A token of 4 or fewer characters shows the mask alone, never itself.
export function maskToken(token) {
  const t = String(token || "");
  if (!t) return "";
  return t.length > 4 ? MASK + t.slice(-4) : MASK;
}

// The token to save for a typed value, or null to keep the stored one: empty, or any value that still holds the
// mask (the masked value shown back, pasted with the new token). Spaces and line breaks from a paste are dropped.
export function tokenFromInput(raw) {
  const v = String(raw || "").replace(/\s+/g, "");
  if (!v || v.includes("•")) return null;
  return v;
}

// A typed Home Assistant address, without the spaces a paste brings.
export function urlFromInput(raw) {
  return String(raw || "").trim();
}

// A stored JSON array; missing, corrupt or non-array content is an empty list.
export function parseList(raw) {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch (_) {
    return [];
  }
}

// An entity is a favorite when it is in the favorites list or flagged on its own entry.
export const isFavorite = (item, favorites) => favorites.includes(item.key) || !!item.favorite;

// Entities the page lists: a supported domain, the type filter, the text (id or title), and favorites only if asked.
export function filterEntities(list, { type = "all", search = "", onlyFavorites = false, favorites = [] } = {}) {
  const query = String(search || "").toLowerCase().trim();
  const typeDomains = type === "interactive" ? INTERACTIVE : type === "sensors" ? SENSORS : DOMAINS;
  return list.filter((item) => {
    if (!item || typeof item.key !== "string") return false;
    const key = item.key;
    if (!typeDomains.some((d) => key.startsWith(d))) return false;
    if (onlyFavorites && !isFavorite(item, favorites)) return false;
    if (query && !key.toLowerCase().includes(query) && !String(item.title || "").toLowerCase().includes(query)) return false;
    return true;
  });
}

// One page of a list. The page number is clamped to the pages that exist; a missing or bad number is page 1.
export function paginate(list, page, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const n = parseInt(page, 10);
  const current = Math.min(Math.max(Number.isNaN(n) ? 1 : n, 1), totalPages);
  const start = (current - 1) * pageSize;
  return { items: list.slice(start, start + pageSize), page: current, totalPages, total: list.length };
}
