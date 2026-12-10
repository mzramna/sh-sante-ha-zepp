// Pure helpers of the legacy phone settings page (setting/index.js): no Zepp globals, so Node can test them.
import { energyCategory } from "../lib/energy";

export const PAGE_SIZE = 20;
// Area rows on one page of the Areas tab (an area name and each of its entities is one row).
export const AREA_PAGE_SIZE = 10;
export const INTERACTIVE = ["light.", "switch.", "input_boolean.", "media_player.", "script.", "automation.", "climate.", "cover.", "fan.", "lock.", "vacuum.", "alarm_control_panel."];
export const SENSORS = ["sensor.", "binary_sensor."];
const DOMAINS = [...INTERACTIVE, ...SENSORS];

const MASK = "••••••••";

// Only the last 4 characters show. A token of 4 or fewer characters shows the mask alone, never itself.
/** @param {any} token stored token */
export function maskToken(token) {
  const t = String(token || "");
  if (!t) return "";
  return t.length > 4 ? MASK + t.slice(-4) : MASK;
}

// The token to save for a typed value, or null to keep the stored one: empty, or any value that still holds the
// mask (the masked value shown back, pasted with the new token). Spaces and line breaks from a paste are dropped.
/** @param {any} raw typed or pasted token */
export function tokenFromInput(raw) {
  const v = String(raw || "").replace(/\s+/g, "");
  if (!v || v.includes("•")) return null;
  return v;
}

// A typed Home Assistant address, without the spaces a paste brings.
/** @param {string} raw */
export function urlFromInput(raw) {
  return String(raw || "").trim();
}

// A stored JSON array; missing, corrupt or non-array content is an empty list.
/** @param {string} raw */
export function parseList(raw) {
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value) ? value : [];
  } catch (_) {
    return [];
  }
}

// An entity is a favorite when it is in the favorites list or flagged on its own entry.
/** @param {{key: string, favorite?: boolean}} item @param {string[]} favorites */
export const isFavorite = (item, favorites) => favorites.includes(item.key) || !!item.favorite;

// Entities the page lists: a supported domain, the type filter, the text (id or title), and favorites only if asked.
/** @param {any[]} list @param {{type?: string, search?: string, onlyFavorites?: boolean, favorites?: string[]}} [opts] */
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
/** @param {any[]} list @param {any} page @param {number} [pageSize] */
export function paginate(list, page, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const n = parseInt(page, 10);
  const current = Math.min(Math.max(Number.isNaN(n) ? 1 : n, 1), totalPages);
  const start = (current - 1) * pageSize;
  return { items: list.slice(start, start + pageSize), page: current, totalPages, total: list.length };
}

/** @param {string} key */
const hasSupportedDomain = (key) => DOMAINS.some((d) => key.startsWith(d));

// Entities grouped by their Home Assistant area; entities without one go to a final "No Area" group.
/** @param {any[]} entities */
export function groupByArea(entities) {
  const list = Array.isArray(entities) ? entities : [];
  const groups = {};
  const order = [];

  for (const item of list) {
    if (!item || typeof item.key !== "string" || !hasSupportedDomain(item.key)) continue;
    const areaId = String(item.area_id || "unassigned").trim() || "unassigned";
    const areaName = String(item.area_name || (areaId === "unassigned" ? "No Area" : areaId)).trim();
    if (!groups[areaId]) {
      groups[areaId] = { area_id: areaId, name: areaName, entities: [] };
      order.push(areaId);
    }
    groups[areaId].entities.push(item);
  }

  const result = order.map((id) => groups[id]);
  result.sort((a, b) => {
    if (a.area_id === "unassigned") return 1;
    if (b.area_id === "unassigned") return -1;
    return a.name.localeCompare(b.name);
  });
  return result;
}

// Flattens the area groups into rows (an area name, then one row per entity) so the tab can page
// them instead of building one huge settings page.
/** @param {any[]} entities */
export function areaRowsOf(entities) {
  const rows = [];
  groupByArea(entities).forEach((group) => {
    rows.push({ kind: "area", group });
    group.entities.forEach((item) => rows.push({ kind: "entity", item }));
  });
  return rows;
}

// Sensors grouped by the energy tabs, with the same classifier as the energy page and the modern tree.
/** @param {any[]} entities */
export function groupByEnergy(entities) {
  const groups = { electricity: [], water: [], gas: [], other: [] };
  for (const item of Array.isArray(entities) ? entities : []) {
    const category = energyCategory(item);
    if (category && groups[category]) groups[category].push(item);
  }
  return groups;
}
