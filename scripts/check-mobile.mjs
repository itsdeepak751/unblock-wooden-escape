/**
 * Mobile layout + real touch-drag check against a running production preview.
 *
 *   node scripts/check-mobile.mjs [baseUrl]
 *
 * Uses Chromium's touch input pipeline (not mouse events) to solve level 1 on
 * three phone viewports, asserts there is no horizontal overflow and saves
 * review screenshots.
 */
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { solveLevel } from '../src/solver/Solver.js';

const base = process.argv[2] || 'http://127.0.0.1:4173';
const campaign = JSON.parse(readFileSync(new URL('../src/levels/campaign.json', import.meta.url), 'utf8'));
const solution = solveLevel(campaign.levels[0], { maxNodes: 400000 });

const profiles = [
  { name: 'mobile-360', width: 360, height: 800, mobile: true },
  { name: 'mobile-390', width: 390, height: 844, mobile: true },
  { name: 'mobile-landscape', width: 844, height: 390, mobile: true },
];

const browser = await chromium.launch();
let failures = 0;

for (const profile of profiles) {
  const context = await browser.newContext({
    viewport: { width: profile.width, height: profile.height },
    deviceScaleFactor: 2,
    isMobile: profile.mobile,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => console.log(`${profile.name} pageerror:`, err.message));
  await page.goto(`${base}/#/game?level=1&mode=classic`);
  await page.waitForSelector('.board .block');

  const layout = await page.evaluate(() => {
    const de = document.documentElement;
    const board = document.querySelector('.board__inner')?.getBoundingClientRect();
    const footer = document.querySelector('.controls')?.getBoundingClientRect();
    return {
      overflowX: de.scrollWidth - de.clientWidth,
      board: board && { x: board.x, y: board.y, w: board.width, h: board.height },
      footerBottom: footer ? Math.round(footer.bottom) : null,
      viewport: { w: innerWidth, h: innerHeight },
      blocks: document.querySelectorAll('.board .block').length,
    };
  });

  // Solve with genuine touch input.
  const inner = await page.locator('.board__inner').boundingBox();
  const cellW = inner.width / 6;
  const cellH = inner.height / 6;
  const client = await context.newCDPSession(page);

  for (const move of solution.moves) {
    const box = await page.locator('.block').nth(move.index).boundingBox();
    const sx = box.x + box.width / 2;
    const sy = box.y + box.height / 2;
    const dx = move.orientation === 'h' ? move.delta * cellW : 0;
    const dy = move.orientation === 'v' ? move.delta * cellH : 0;
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: sx, y: sy, id: 1 }],
    });
    for (let step = 1; step <= 8; step += 1) {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: sx + (dx * step) / 8, y: sy + (dy * step) / 8, id: 1 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(150);
  }

  // The target slides through the exit before the win dialog appears.
  await page.waitForSelector('#modal-layer .modal-card', { timeout: 8000 }).catch(() => {});
  // Let the staggered star animation finish so the review screenshot shows
  // the final, fully earned star row rather than a half-played animation.
  await page.waitForTimeout(900);

  const result = await page.evaluate(() => {
    const overlap = [];
    const rects = [...document.querySelectorAll('.board .block')].map((el) => ({
      id: el.dataset.id,
      r: el.getBoundingClientRect(),
    }));
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i].r;
        const b = rects[j].r;
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1.5 && h > 1.5) overlap.push(`${rects[i].id}/${rects[j].id}`);
      }
    }
    return {
      moves: document.querySelector('#hud-moves')?.textContent?.trim(),
      victory: Boolean(document.querySelector('#modal-layer .modal-card')),
      overlap,
    };
  });

  const ok = layout.overflowX <= 0
    && layout.blocks === 6
    && result.overlap.length === 0
    && result.victory
    && /3/.test(result.moves || '');
  if (!ok) failures += 1;

  await page.screenshot({ path: `docs/screens/${profile.name}.png` });
  console.log(profile.name, JSON.stringify({ layout, result, ok }));
  await context.close();
}

await browser.close();
if (failures) {
  console.error(`${failures} profile(s) failed`);
  process.exit(1);
}
console.log('All mobile profiles rendered without horizontal overflow and solved level 1 by touch with no overlaps.');
