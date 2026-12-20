// Generates the PWA icons (Santa's hat on night navy) with no dependencies: node tools/make-icons.mjs
// Output: public/icons/icon-192.png, icon-512.png, maskable-512.png, apple-touch-icon.png (180)
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const NAVY = [0x0f, 0x16, 0x30], RED = [0xd6, 0x34, 0x2e], SHADE = [0xa8, 0x28, 0x2a], WHITE = [0xf7, 0xf3, 0xea], GOLD = [0xf2, 0xc9, 0x4c];

const circle = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const poly = (pts) => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
const rrect = (x0, y0, x1, y1, r) => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

// Layers back→front in a 0..1 square.
const layers = [
  [GOLD, circle(0.5, 0.5, 0.4)],
  [NAVY, circle(0.5, 0.5, 0.36)],
  [SHADE, poly([[0.27, 0.64], [0.73, 0.64], [0.66, 0.4], [0.56, 0.29], [0.4, 0.3]])],
  [RED, poly([[0.27, 0.64], [0.6, 0.64], [0.58, 0.4], [0.5, 0.3], [0.4, 0.3]])],
  [RED, circle(0.62, 0.3, 0.1)],
  [WHITE, circle(0.7, 0.27, 0.075)],
  [WHITE, rrect(0.22, 0.6, 0.78, 0.74, 0.07)],
];

function render(size, scale, bleed) {
  const px = Buffer.alloc(size * size * 4);
  const SS = 3;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + 0.5) / SS) / size, v = (y + (sy + 0.5) / SS) / size;
      const uu = (u - 0.5) / scale + 0.5, vv = (v - 0.5) / scale + 0.5;
      let c = NAVY; // full-bleed background
      for (const [col, f] of layers.slice(bleed ? 2 : 0)) if (f(uu, vv)) c = col;
      r += c[0]; g += c[1]; b += c[2];
    }
    const o = (y * size + x) * 4, n = SS * SS;
    px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n; px[o + 3] = 255;
  }
  return px;
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, sum]);
};
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public/icons', { recursive: true });
// "any" icons: gold ring badge on navy. Maskable: no ring, art inside the 80% safe zone. Apple: opaque, no rounded corners (iOS rounds them).
writeFileSync('public/icons/icon-192.png', png(192, render(192, 1, false)));
writeFileSync('public/icons/icon-512.png', png(512, render(512, 1, false)));
writeFileSync('public/icons/maskable-512.png', png(512, render(512, 1.15, true)));
writeFileSync('public/icons/apple-touch-icon.png', png(180, render(180, 1.1, true)));
console.log('icons written to public/icons');
