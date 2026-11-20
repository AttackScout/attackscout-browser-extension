// Icônes PNG de l'extension, dessinées à partir du logo du site
// (apps/web/public/favicon.svg) : le « A » et son fanion, sur un carré
// arrondi blanc pour rester lisible sur une barre d'outils sombre.
// Aucune dépendance : tracé par sur-échantillonnage, PNG encodé à la main.

import { deflateSync } from "node:zlib";

export const SIZES = [16, 32, 48, 128];

const INK = [0x14, 0x21, 0x2b];
const FLAG_COLOR = [0xe8, 0xa3, 0x3d];
const PAPER = [0xff, 0xff, 0xff];
// Boîte du dessin, en unités du favicon (viewBox 0 0 36 36) : le logo est centré.
const BOX = { x: -2, y: -4, size: 40, radius: 8 };
// Traits du favicon : x1, y1, x2, y2, demi-épaisseur.
const STROKES = [
  [6, 30, 18, 7, 1.75],
  [18, 7, 30, 30, 1.75],
  [11, 22, 25, 22, 1.75],
  [18, 7, 18, 2, 1],
];
const FLAG = [
  [18, 2],
  [26, 4.5],
  [18, 7],
];

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function inTriangle(px, py, [[ax, ay], [bx, by], [cx, cy]]) {
  const s1 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
  const s2 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
  const s3 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

function inRoundedBox(px, py) {
  const { x, y, size, radius } = BOX;
  const cx = Math.max(x + radius, Math.min(x + size - radius, px));
  const cy = Math.max(y + radius, Math.min(y + size - radius, py));
  return Math.hypot(px - cx, py - cy) <= radius;
}

/** Couleur (ou null : transparent) d'un point du dessin. */
export function colorAt(px, py) {
  if (!inRoundedBox(px, py)) return null;
  if (inTriangle(px, py, FLAG)) return FLAG_COLOR;
  if (STROKES.some(([x1, y1, x2, y2, h]) => distToSegment(px, py, x1, y1, x2, y2) <= h)) return INK;
  return PAPER;
}

/** Pixels RGBA d'une icône carrée, 4 × 4 échantillons par pixel. */
export function renderPixels(size) {
  const n = 4;
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < n; sy++) {
        for (let sx = 0; sx < n; sx++) {
          const c = colorAt(BOX.x + ((x + (sx + 0.5) / n) * BOX.size) / size, BOX.y + ((y + (sy + 0.5) / n) * BOX.size) / size);
          if (!c) continue;
          r += c[0];
          g += c[1];
          b += c[2];
          a++;
        }
      }
      const i = (y * size + x) * 4;
      if (a) {
        out[i] = Math.round(r / a);
        out[i + 1] = Math.round(g / a);
        out[i + 2] = Math.round(b / a);
        out[i + 3] = Math.round((a * 255) / (n * n));
      }
    }
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** PNG (RGBA 8 bits) d'une icône. */
export function renderPng(size) {
  const pixels = renderPixels(size);
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filtre « aucun »
    Buffer.from(pixels.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bits par canal
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
