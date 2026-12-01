/**
 * Shared software rasterizer for the app artwork.
 *
 * Everything is drawn from maths (no external images, no native deps) so the
 * same 512x512 design can be emitted at any size: PNG icons, Windows ICO
 * entries and Android launcher/splash bitmaps.
 */
import { deflateSync } from 'node:zlib';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, t) => a + (b - a) * t;
const mixColor = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function rounded(x0, y0, x1, y1, r) {
  return (x, y) => {
    const cx = Math.max(x0 + r, Math.min(x1 - r, x));
    const cy = Math.max(y0 + r, Math.min(y1 - r, y));
    if (x >= x0 && x <= x1 && y >= cy && y <= y1) return true;
    if (y >= y0 && y <= y1 && x >= cx && x <= x1) return true;
    const dx = x - cx;
    const dy = y - cy;
    return dx * dx + dy * dy <= r * r;
  };
}

function segment(x, y, ax, ay, bx, by, width) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = x - ax;
  const wy = y - ay;
  const t = clamp01((wx * vx + wy * vy) / (vx * vx + vy * vy));
  const px = ax + vx * t;
  const py = ay + vy * t;
  return Math.hypot(x - px, y - py) <= width;
}

const PLAQUE = rounded(48, 48, 464, 464, 96);
const BOARD = rounded(112, 112, 400, 400, 42);
const CELL = 48;
const BOARD_X = 112;
const BOARD_Y = 112;

function blockRect(colorTop, colorBottom, x, y, w, h, radius = 9) {
  return (px, py) => {
    const inside = rounded(x, y, x + w, y + h, radius)(px, py);
    if (!inside) return null;
    const t = clamp01((py - y) / h);
    let color = mixColor(colorTop, colorBottom, t);
    // Top bevel and bottom shade.
    if (py < y + 3.5) color = mixColor(color, [255, 246, 224], 0.3);
    if (py > y + h - 3.5) color = mixColor(color, [20, 8, 3], 0.34);
    if (px < x + 2.5 || px > x + w - 2.5) color = mixColor(color, [24, 11, 5], 0.18);
    return color;
  };
}

const GOLD_TOP = [255, 224, 152];
const GOLD_BOTTOM = [184, 125, 40];
const WOOD_A = [[196, 145, 92], [152, 99, 51]];
const WOOD_B = [[173, 113, 71], [113, 63, 36]];
const WOOD_C = [[187, 111, 73], [118, 58, 36]];

const blocks = [
  blockRect(WOOD_A[0], WOOD_A[1], BOARD_X + 4 * CELL, BOARD_Y + 3 * CELL, CELL, CELL * 3),
  blockRect(WOOD_B[0], WOOD_B[1], BOARD_X, BOARD_Y + 4 * CELL, CELL * 2, CELL),
  blockRect(WOOD_C[0], WOOD_C[1], BOARD_X + 2 * CELL, BOARD_Y + 3 * CELL, CELL, CELL * 2),
];

const target = blockRect(GOLD_TOP, GOLD_BOTTOM, BOARD_X, BOARD_Y + 2 * CELL, CELL * 2, CELL, 10);

function colorAt(x, y) {
  // Base: warm wood gradient.
  const t = clamp01((x + y) / 1024);
  let color = mixColor([82, 51, 31], [20, 11, 6], t);
  // Grain: deterministic soft waves.
  const grain = Math.sin(x * 0.055 + Math.sin(y * 0.013) * 2.4) * 0.5 + 0.5;
  color = mixColor(color, [118, 74, 42], grain * 0.1);
  // Warm glow in the upper right.
  const glow = Math.max(0, 1 - Math.hypot(x - 390, y - 80) / 430);
  color = mixColor(color, [255, 201, 112], glow * 0.2);

  if (PLAQUE(x, y)) {
    const pt = clamp01((y - 48) / 416);
    color = mixColor([124, 81, 45], [48, 28, 16], pt);
    if (!rounded(60, 60, 452, 452, 84)(x, y)) color = mixColor(color, [255, 232, 190], 0.26);
    if (x < 70 || x > 442 || y < 70 || y > 442) color = mixColor(color, [20, 10, 5], 0.18);
  }

  if (BOARD(x, y)) {
    const bt = clamp01((y - 112) / 288);
    color = mixColor([38, 22, 12], [17, 9, 4], bt);
    // Grid.
    const gx = (x - BOARD_X) % CELL;
    const gy = (y - BOARD_Y) % CELL;
    if (gx < 1.4 || gy < 1.4) color = mixColor(color, [246, 234, 214], 0.055);
  }

  // Exit lane on the right of the target row.
  const laneY = BOARD_Y + 2 * CELL;
  if (x >= 400 && x <= 446 && y >= laneY + 5 && y <= laneY + CELL - 5) {
    const lt = clamp01((x - 400) / 46);
    color = mixColor([255, 219, 140], [190, 125, 40], lt);
    color = mixColor(color, [255, 244, 214], 0.18);
  }

  for (const paint of blocks) {
    const c = paint(x, y);
    if (c) color = c;
  }
  const tc = target(x, y);
  if (tc) {
    color = tc;
    // Arrow carved into the golden target.
    const cy = laneY + CELL / 2;
    if (segment(x, y, 137, cy, 184, cy, 3) || segment(x, y, 174, cy - 9, 186, cy, 2.8) || segment(x, y, 174, cy + 9, 186, cy, 2.8)) {
      color = mixColor(color, [60, 32, 9], 0.68);
    }
  }

  return color;
}

function render(size) {
  const SS = 4;
  const big = size * SS;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const u = ((px * SS + sx + 0.5) / big) * 512;
          const v = ((py * SS + sy + 0.5) / big) * 512;
          const c = colorAt(u, v);
          r += c[0]; g += c[1]; b += c[2];
        }
      }
      const n = SS * SS;
      const i = (py * size + px) * 4;
      rgba[i] = Math.round(r / n);
      rgba[i + 1] = Math.round(g / n);
      rgba[i + 2] = Math.round(b / n);
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

const TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, rgba, height = width) {
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
export { render, encodePng, colorAt, PLAQUE, clamp01, mixColor };
