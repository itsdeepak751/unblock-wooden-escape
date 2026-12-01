/**
 * Generate the app icons locally. No external art, no image libraries.
 * Renders the wooden-puzzle motif with a supersampled software rasterizer and
 * writes optimised RGBA PNGs, an SVG favicon and the Windows .ico container.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, encodePng } from './lib/icon-art.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

for (const size of [192, 512]) {
  const png = encodePng(size, render(size));
  writeFileSync(resolve(outDir, `icon-${size}.png`), png);
  console.log(`icon-${size}.png ${(png.length / 1024).toFixed(1)} KB`);
}
writeFileSync(resolve(outDir, 'icon-180.png'), encodePng(180, render(180)));
writeFileSync(resolve(outDir, 'icon-512-maskable.png'), encodePng(512, render(512)));

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#52331f"/><stop offset="1" stop-color="#170c06"/></linearGradient>
    <linearGradient id="plaque" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7c512d"/><stop offset="1" stop-color="#301c10"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe098"/><stop offset="1" stop-color="#b87d28"/></linearGradient>
    <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c4915c"/><stop offset="1" stop-color="#986333"/></linearGradient>
  </defs>
  <rect width="512" height="512" rx="88" fill="url(#bg)"/>
  <rect x="48" y="48" width="416" height="416" rx="80" fill="url(#plaque)"/>
  <rect x="112" y="112" width="288" height="288" rx="36" fill="#1b0f08"/>
  <g fill="none" stroke="#f6ead6" stroke-opacity="0.07" stroke-width="2">
    <path d="M160 112v288M208 112v288M256 112v288M304 112v288M352 112v288"/>
    <path d="M112 160h288M112 208h288M112 256h288M112 304h288M112 352h288"/>
  </g>
  <rect x="304" y="256" width="48" height="144" rx="9" fill="url(#wood)" stroke="#4a2b18" stroke-width="2"/>
  <rect x="112" y="304" width="96" height="48" rx="9" fill="#ad7147" stroke="#4a2b18" stroke-width="2"/>
  <rect x="208" y="256" width="48" height="96" rx="9" fill="#bb6f49" stroke="#4a2b18" stroke-width="2"/>
  <rect x="112" y="208" width="96" height="48" rx="10" fill="url(#gold)" stroke="#8c6122" stroke-width="2"/>
  <path d="M137 232h44m-10-9 10 9-10 9" fill="none" stroke="#43240a" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="400" y="212" width="46" height="40" rx="8" fill="#ffd98c" opacity="0.55"/>
</svg>
`;
writeFileSync(resolve(outDir, 'icon.svg'), svg);
console.log('icon.svg written');

// ---------------------------------------------------------------------------
// Windows .ico for Electron / electron-builder. A 32-bit BMP payload is used
// (rather than PNG-in-ICO) because every Windows toolchain understands it.
// ---------------------------------------------------------------------------

function bmpEntry(size) {
  const rgba = render(size);
  const maskRowBytes = Math.ceil(size / 32) * 4;
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0); // biSize
  header.writeInt32LE(size, 4); // biWidth
  header.writeInt32LE(size * 2, 8); // biHeight (XOR + AND masks)
  header.writeUInt16LE(1, 12); // biPlanes
  header.writeUInt16LE(32, 14); // biBitCount
  header.writeUInt32LE(0, 16); // biCompression = BI_RGB
  header.writeUInt32LE(size * size * 4 + maskRowBytes * size, 20);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    const srcRow = (size - 1 - y) * size * 4; // bottom-up
    for (let x = 0; x < size; x += 1) {
      const s = srcRow + x * 4;
      const d = (y * size + x) * 4;
      pixels[d] = rgba[s + 2]; // B
      pixels[d + 1] = rgba[s + 1]; // G
      pixels[d + 2] = rgba[s]; // R
      pixels[d + 3] = rgba[s + 3]; // A
    }
  }
  const mask = Buffer.alloc(maskRowBytes * size); // opaque: all bits clear
  return Buffer.concat([header, pixels, mask]);
}

function encodeIco(sizes) {
  const images = sizes.map((size) => ({ size, data: bmpEntry(size) }));
  const dir = Buffer.alloc(6 + images.length * 16);
  dir.writeUInt16LE(0, 0);
  dir.writeUInt16LE(1, 2);
  dir.writeUInt16LE(images.length, 4);
  let offset = dir.length;
  images.forEach(({ size, data }, i) => {
    const e = 6 + i * 16;
    dir[e] = size >= 256 ? 0 : size;
    dir[e + 1] = size >= 256 ? 0 : size;
    dir[e + 2] = 0;
    dir[e + 3] = 0;
    dir.writeUInt16LE(1, e + 4);
    dir.writeUInt16LE(32, e + 6);
    dir.writeUInt32LE(data.length, e + 8);
    dir.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([dir, ...images.map((i) => i.data)]);
}

const buildDir = resolve(here, '..', 'build');
mkdirSync(buildDir, { recursive: true });
const ico = encodeIco([256, 128, 64, 48, 32, 16]);
writeFileSync(resolve(buildDir, 'icon.ico'), ico);
writeFileSync(resolve(buildDir, 'icon.png'), encodePng(512, render(512)));
console.log(`build/icon.ico ${(ico.length / 1024).toFixed(1)} KB`);
