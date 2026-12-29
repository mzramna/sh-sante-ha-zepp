#!/usr/bin/env node
// Draws the hue/saturation disc of the light page: hue 0 at 3 o'clock growing clockwise,
// saturation 0 (white) in the centre, like Home Assistant's picker. No dependencies.
// Run from the repo root: node scripts/make-color-wheel.js
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const SIZE = 216; // keep equal to WHEEL_SIZE in utils/color-picker.js
const R = SIZE / 2;

// Same HSV maths as hsvToHex in utils/theme.js, with v = 1.
function rgb(h, s) {
  const f = (n) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return [f(5), f(3), f(1)];
}

const raw = Buffer.alloc(SIZE * (1 + SIZE * 4)); // one filter byte (0) per row, then RGBA
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const dx = x + 0.5 - R;
    const dy = y + 0.5 - R;
    const d = Math.hypot(dx, dy);
    const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
    const alpha = Math.round(255 * Math.max(0, Math.min(1, R - d))); // 1px anti-aliased edge
    raw.set([...rgb(hue, Math.min(1, d / R)), alpha], y * (1 + SIZE * 4) + 1 + x * 4);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (buf) => (buf.reduce((c, b) => crcTable[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}

const header = Buffer.alloc(13);
header.writeUInt32BE(SIZE, 0);
header.writeUInt32BE(SIZE, 4);
header.set([8, 6, 0, 0, 0], 8); // 8 bit RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", header),
  chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.writeFileSync(path.join(__dirname, "../assets/common.r/color_wheel.png"), png);
