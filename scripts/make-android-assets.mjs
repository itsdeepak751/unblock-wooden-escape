/**
 * Render the Android launcher icons and splash screens from the same maths
 * artwork used by the web/PWA icons, then patch the generated Capacitor
 * resources. Run `npx cap add android` first; this script refuses to guess.
 *
 *   node scripts/make-android-assets.mjs
 */
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, encodePng, colorAt, PLAQUE, clamp01, mixColor } from './lib/icon-art.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const resDir = resolve(here, '..', 'android', 'app', 'src', 'main', 'res');

if (!existsSync(resDir)) {
  console.error('Android platform not found. Run "npx cap add android" first.');
  process.exit(1);
}

/* ------------------------------------------------------------------ helpers */

/** Artwork with a transparent surround outside the rounded wooden plaque. */
function renderPlaque(size) {
  const SS = 4;
  const big = size * SS;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let hits = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const u = ((px * SS + sx + 0.5) / big) * 512;
          const v = ((py * SS + sy + 0.5) / big) * 512;
          if (!PLAQUE(u, v)) continue;
          const c = colorAt(u, v);
          r += c[0];
          g += c[1];
          b += c[2];
          hits += 1;
        }
      }
      const i = (py * size + px) * 4;
      if (hits === 0) continue;
      rgba[i] = Math.round(r / hits);
      rgba[i + 1] = Math.round(g / hits);
      rgba[i + 2] = Math.round(b / hits);
      rgba[i + 3] = Math.round((hits / (SS * SS)) * 255);
    }
  }
  return rgba;
}

function circleCrop(rgba, size) {
  const out = new Uint8ClampedArray(rgba);
  const c = (size - 1) / 2;
  const radius = size / 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const d = Math.hypot(x - c, y - c);
      const alpha = clamp01(radius - d + 0.5);
      const i = (y * size + x) * 4;
      out[i + 3] = Math.round(out[i + 3] * alpha);
    }
  }
  return out;
}

/** Adaptive-icon foreground: the plaque inside the 72dp safe area. */
function renderForeground(size) {
  const inner = Math.round(size * 0.72);
  const artSize = inner * 2;
  const art = renderPlaque(artSize);
  const out = new Uint8ClampedArray(size * size * 4);
  const left = Math.floor((size - inner) / 2);
  const top = Math.floor((size - inner) / 2);
  for (let y = 0; y < inner; y += 1) {
    for (let x = 0; x < inner; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const si = ((y * 2 + sy) * artSize + (x * 2 + sx)) * 4;
          const alpha = art[si + 3] / 255;
          r += art[si] * alpha;
          g += art[si + 1] * alpha;
          b += art[si + 2] * alpha;
          a += alpha;
        }
      }
      const di = ((y + top) * size + (x + left)) * 4;
      if (a === 0) continue;
      out[di] = Math.round(r / a);
      out[di + 1] = Math.round(g / a);
      out[di + 2] = Math.round(b / a);
      out[di + 3] = Math.round((a / 4) * 255);
    }
  }
  return out;
}

function splashBackground(x, y, w, h) {
  const t = clamp01(y / h);
  let color = mixColor([30, 17, 9], [8, 4, 2], 0.15 + t * 0.85);
  const dx = (x - w / 2) / (w * 0.62);
  const dy = (y - h * 0.46) / (h * 0.62);
  const glow = Math.max(0, 1 - Math.hypot(dx, dy));
  color = mixColor(color, [214, 148, 72], glow * glow * 0.22);
  const grain = Math.sin(x * 0.035 + Math.sin(y * 0.017) * 2.2) * 0.5 + 0.5;
  color = mixColor(color, grain > 0.5 ? [120, 74, 40] : [6, 3, 1], Math.abs(grain - 0.5) * 0.07);
  return color;
}

function renderSplash(w, h) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const c = splashBackground(x, y, w, h);
      const i = (y * w + x) * 4;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
      out[i + 3] = 255;
    }
  }

  const logo = Math.round(Math.min(w, h) * 0.34);
  const art = renderPlaque(logo * 2);
  const left = Math.round((w - logo) / 2);
  const top = Math.round(h * 0.46 - logo / 2);
  for (let y = 0; y < logo; y += 1) {
    for (let x = 0; x < logo; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < 2; sy += 1) {
        for (let sx = 0; sx < 2; sx += 1) {
          const si = ((y * 2 + sy) * logo * 2 + (x * 2 + sx)) * 4;
          const alpha = art[si + 3] / 255;
          r += art[si] * alpha;
          g += art[si + 1] * alpha;
          b += art[si + 2] * alpha;
          a += alpha;
        }
      }
      if (a === 0) continue;
      const di = ((y + top) * w + (x + left)) * 4;
      const alpha = a / 4;
      out[di] = Math.round(out[di] * (1 - alpha) + (r / a) * alpha);
      out[di + 1] = Math.round(out[di + 1] * (1 - alpha) + (g / a) * alpha);
      out[di + 2] = Math.round(out[di + 2] * (1 - alpha) + (b / a) * alpha);
    }
  }
  return out;
}

/* ------------------------------------------------------------------- output */

const launchers = [
  ['mdpi', 48],
  ['hdpi', 72],
  ['xhdpi', 96],
  ['xxhdpi', 144],
  ['xxxhdpi', 192],
];
const foregrounds = [
  ['mdpi', 108],
  ['hdpi', 162],
  ['xhdpi', 216],
  ['xxhdpi', 324],
  ['xxxhdpi', 432],
];

for (const [density, size] of launchers) {
  const dir = join(resDir, `mipmap-${density}`);
  const square = render(size);
  writeFileSync(join(dir, 'ic_launcher.png'), encodePng(size, square));
  writeFileSync(join(dir, 'ic_launcher_round.png'), encodePng(size, circleCrop(square, size)));
  console.log(`mipmap-${density}/ic_launcher(-round).png ${size}x${size}`);
}

for (const [density, size] of foregrounds) {
  const dir = join(resDir, `mipmap-${density}`);
  writeFileSync(join(dir, 'ic_launcher_foreground.png'), encodePng(size, renderForeground(size)));
  console.log(`mipmap-${density}/ic_launcher_foreground.png ${size}x${size}`);
}

const splashes = [
  ['drawable', 480, 320],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
];

for (const [dir, w, h] of splashes) {
  writeFileSync(join(resDir, dir, 'splash.png'), encodePng(w, renderSplash(w, h), h));
  console.log(`${dir}/splash.png ${w}x${h}`);
}

// Patch the generated resources so the native shell matches the game's palette.
const bgXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#1A0F08</color>
</resources>
`;
writeFileSync(join(resDir, 'values', 'ic_launcher_background.xml'), bgXml);

console.log('Android launcher and splash assets written.');
