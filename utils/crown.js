// Digital crown direction for this app: +1 clockwise (value up / next page), -1 counter-clockwise, 0 none.
// Zepp OS reports the rotation as `degree`: POSITIVE is counter-clockwise, NEGATIVE is clockwise
// (docs.zepp.com, onDigitalCrown / hmApp.registerSpinEvent), so the sign is flipped here once.
// Pure (no @zos imports) so the pages and the tests share it.
export function crownDirection(keyOrEvent, maybeDegree) {
  const degree = typeof maybeDegree === "number" ? maybeDegree : Number(keyOrEvent && keyOrEvent.degree) || 0;
  if (degree < 0) return 1;
  return degree > 0 ? -1 : 0;
}
