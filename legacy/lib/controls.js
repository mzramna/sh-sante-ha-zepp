// Pure logic for the legacy control pages. Copied from utils/controls.js (without `wait`); keep both in step.
// The pages pass DEVICE_WIDTH / 2 as the centre of rowX.

// Bits of a cover's supported_features (HA CoverEntityFeature).
export const COVER_FEATURE = { OPEN: 1, CLOSE: 2, SET_POSITION: 4, STOP: 8 };

// Bits of a vacuum's supported_features (HA VacuumEntityFeature).
export const VACUUM_FEATURE = { PAUSE: 4, RETURN_HOME: 16, LOCATE: 512, START: 8192 };

/**
 * @param {any} features supported_features bitmask
 * @param {any} bit one feature bit
 * @returns {boolean} whether the bit is set
 */
export const supportsFeature = (features, bit) => ((features || 0) & bit) !== 0;

const HVAC_PREFERRED = ["off", "heat", "cool", "auto"];

// At most `max` modes for the watch: the common ones first, then the rest in HA order.
// shortcut: the current mode is swapped into the last slot when cut, so it can still be coloured
/**
 * @param {string[] | undefined} modes hvac_modes from HA
 * @param {string} [current] current hvac mode
 * @param {number} [max] most modes to return
 * @returns {string[]} the modes to draw
 */
export function pickHvacModes(modes, current, max = 4) {
  const list = modes || [];
  const preferred = HVAC_PREFERRED.filter((m) => list.includes(m));
  const picked = [...preferred, ...list.filter((m) => !preferred.includes(m))].slice(0, max);
  if (current && list.includes(current) && !picked.includes(current)) picked[max - 1] = current;
  return picked;
}

// Left x of each button in a row centred on `centre` (design units).
/**
 * @param {number} count buttons in the row
 * @param {number} w button width
 * @param {number} [gap] space between buttons
 * @param {number} [centre] x the row is centred on
 * @returns {number[]} left x of each button
 */
export function rowX(count, w, gap = 8, centre = 240) {
  const start = centre - (count * w + (count - 1) * gap) / 2;
  return Array.from({ length: count }, (_, i) => start + i * (w + gap));
}

// A code is needed when code_format is set. Arming without one needs code_arm_required false.
// Disarming with a code is not supported on the watch, so it is hidden when a code is needed.
/**
 * @param {Record<string, any>} [attrs] alarm attributes (code_format, code_arm_required)
 * @returns {{ needsCode: boolean, canArm: boolean, canDisarm: boolean }} what the watch may offer
 */
export function alarmPolicy(attrs = {}) {
  const needsCode = Boolean(attrs.code_format);
  return { needsCode, canArm: !needsCode || attrs.code_arm_required === false, canDisarm: !needsCode };
}

// Legacy only: the page that opens a domain's details (modern routes use page/<domain>/index).
export const DETAIL_PAGE = {
  climate: "climate",
  cover: "cover",
  fan: "fan",
  lock: "lock",
  vacuum: "vacuum",
  alarm_control_panel: "alarm",
};

/**
 * @param {string} type entity domain
 * @returns {boolean} true if the domain has its own detail page (own key only, not Object.prototype)
 */
export const hasDetailPage = (type) => Object.prototype.hasOwnProperty.call(DETAIL_PAGE, type);
