// Light color controls: favorite swatches and the hue/saturation disc.
import * as hmUI from "@zos/ui";
import { px } from "@zos/utils";
import { onDigitalCrown, offDigitalCrown } from "@zos/interaction";
import { crownDirection } from "./crown.js";
import { CX, COLOR, hsvToHex } from "./theme.js";
import { actionButton, createTracked } from "./ui.js";

export const WHEEL_SIZE = 216; // size of assets/common.r/color_wheel.png (scripts/make-color-wheel.js)
export const WHEEL_Y = 92;
export const HUE_STEP = 10; // degrees per crown click
export const SAT_STEP = 10; // percent per + / - press
const R = WHEEL_SIZE / 2;
const CY = WHEEL_Y + R;
const CENTER_R = R / 4; // a still tap inside it toggles the light
const MARK = 32;

/**
 * Favorite colors in centred rows of four.
 * @param {any[]} list
 * @param {{ favorites: {color: number, data: any}[], y: number, size: number, onPick: (data: any) => void }} opts
 */
export function colorSwatches(list, { favorites, y, size, onPick }) {
  const gap = 16;
  favorites.forEach((fav, i) => {
    const row = Math.floor(i / 4);
    const inRow = Math.min(4, favorites.length - row * 4);
    const left = CX - (inRow * size + (inRow - 1) * gap) / 2;
    createTracked(list, hmUI.widget.BUTTON, {
      x: left + (i % 4) * (size + gap), y: y + row * (size + 10), w: size, h: size, radius: size / 2,
      text: "", normal_color: fav.color, press_color: fav.color, click_func: () => onPick(fav.data),
    });
  });
}

/**
 * Disc: the crown or a finger turning on it picks the hue, - / + move away from the centre (saturation).
 * onTouch lets the page ignore the swipe that the same finger movement produces.
 * @param {any[]} list
 * @param {{ hue: number, sat: number, onChange: (hs: number[]) => void, onCenterClick?: () => void, onTouch?: () => void }} opts
 */
export function colorWheel(list, { hue, sat, onChange, onCenterClick = undefined, onTouch = undefined }) {
  let h = Math.round(hue);
  let s = Math.round(sat);
  const disc = createTracked(list, hmUI.widget.IMG, {
    x: CX - R, y: WHEEL_Y, w: WHEEL_SIZE, h: WHEEL_SIZE, src: "color_wheel.png", auto_scale: true,
  });

  const markAt = (size) => {
    const a = (h * Math.PI) / 180;
    const d = (s / 100) * R;
    return { x: CX + d * Math.cos(a) - size / 2, y: CY + d * Math.sin(a) - size / 2, w: size, h: size, radius: size / 2 };
  };
  const ring = createTracked(list, hmUI.widget.FILL_RECT, { ...markAt(MARK), color: COLOR.text });
  const fill = createTracked(list, hmUI.widget.FILL_RECT, { ...markAt(MARK - 10), color: hsvToHex(h, s) });
  for (const w of [ring, fill]) if (typeof w.setEnable === "function") w.setEnable(false);

  const scaled = (box) => Object.fromEntries(Object.entries(box).map(([k, v]) => [k, px(v)]));
  const set = (nextHue, nextSat) => {
    const nh = ((Math.round(nextHue) % 360) + 360) % 360;
    const ns = Math.max(0, Math.min(100, nextSat));
    if (nh === h && ns === s) return;
    h = nh;
    s = ns;
    ring.setProperty(hmUI.prop.MORE, { ...scaled(markAt(MARK)), color: COLOR.text });
    fill.setProperty(hmUI.prop.MORE, { ...scaled(markAt(MARK - 10)), color: hsvToHex(h, s) });
    onChange([h, s]);
  };

  // Touch: the angle under the finger is the hue; the saturation stays.
  const point = (e) => ({ dx: (e?.x ?? 0) - px(CX), dy: (e?.y ?? 0) - px(CY) });
  const isCenter = ({ dx, dy }) => Math.hypot(dx, dy) < px(CENTER_R);
  const turn = (p) => {
    if (!isCenter(p)) set((Math.atan2(p.dy, p.dx) * 180) / Math.PI, s);
  };
  let startedInCenter = false;
  disc.addEventListener(hmUI.event.CLICK_DOWN, (e) => {
    onTouch && onTouch();
    startedInCenter = isCenter(point(e));
    turn(point(e));
  });
  disc.addEventListener(hmUI.event.MOVE, (e) => {
    onTouch && onTouch();
    turn(point(e));
  });
  disc.addEventListener(hmUI.event.CLICK_UP, (e) => {
    onTouch && onTouch();
    if (startedInCenter && isCenter(point(e))) onCenterClick && onCenterClick();
    startedInCenter = false;
  });

  actionButton(list, { x: 40, y: CY - 36, w: 68, text: "−", onClick: () => set(h, s - SAT_STEP) });
  actionButton(list, { x: 372, y: CY - 36, w: 68, text: "+", onClick: () => set(h, s + SAT_STEP) });

  offDigitalCrown(); // one listener only: drop the one of the previous drawing
  onDigitalCrown((keyOrEvent, maybeDegree) => {
    const direction = crownDirection(keyOrEvent, maybeDegree);
    if (direction) set(h + direction * HUE_STEP, s);
  });
}
