// Copied from utils/crown.js: the legacy tree does not import from the modern one.
// Degrees of turn that move a list one page: small turns add up instead of paging on every event.
export const CROWN_STEP_DEG = 30;

/**
 * Adds one crown event to the running turn. Zepp reports POSITIVE degree as counter-clockwise.
 * @param {number} acc running turn in degrees
 * @param {number} degree degree of this event
 * @returns {{acc: number, dir: number}} new turn and the page step (+1 clockwise, -1, or 0)
 */
export function crownAccumulate(acc, degree) {
  if (!degree) return { acc, dir: 0 };
  const next = acc && Math.sign(acc) !== Math.sign(degree) ? degree : acc + degree;
  if (Math.abs(next) <= CROWN_STEP_DEG) return { acc: next, dir: 0 };
  return { acc: 0, dir: next < 0 ? 1 : -1 };
}
