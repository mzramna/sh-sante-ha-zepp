// Digital crown direction for this app: +1 clockwise (value up / next page), -1 counter-clockwise, 0 none.
// Zepp OS reports the rotation as `degree`: POSITIVE is counter-clockwise, NEGATIVE is clockwise
// (docs.zepp.com, onDigitalCrown / hmApp.registerSpinEvent), so the sign is flipped here once.
// Pure (no @zos imports) so the pages and the tests share it.
/**
 * @param {any} keyOrEvent crown key or event object carrying `degree`
 * @param {number} [maybeDegree] degree when the first argument is a key
 * @returns {number} +1 clockwise, -1 counter-clockwise, 0 none
 */
export function crownDirection(keyOrEvent, maybeDegree) {
  const degree = typeof maybeDegree === "number" ? maybeDegree : Number(keyOrEvent && keyOrEvent.degree) || 0;
  if (degree < 0) return 1;
  return degree > 0 ? -1 : 0;
}

// Degrees of turn that move a list one page: small turns add up instead of paging on every event.
export const CROWN_STEP_DEG = 30;

// Adds one crown event to the running turn `acc`. Returns the new turn and the page step (+1, -1 or 0).
// The turn restarts when the direction reverses and after a step.
/**
 * @param {number} acc running turn in degrees
 * @param {any} keyOrEvent crown key or event object carrying `degree`
 * @param {number} [maybeDegree] degree when the first argument is a key
 * @returns {{acc: number, dir: number}}
 */
export function crownAccumulate(acc, keyOrEvent, maybeDegree) {
  const degree = typeof maybeDegree === "number" ? maybeDegree : Number(keyOrEvent && keyOrEvent.degree) || 0;
  if (!degree) return { acc, dir: 0 };
  const next = acc && Math.sign(acc) !== Math.sign(degree) ? degree : acc + degree;
  if (Math.abs(next) <= CROWN_STEP_DEG) return { acc: next, dir: 0 };
  return { acc: 0, dir: crownDirection(null, next) };
}
