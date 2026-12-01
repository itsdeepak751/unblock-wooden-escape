/**
 * Capture reference screenshots for the docs and for visual review.
 * Run the dev server first: npm run dev
 */
import { chromium, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '..', 'docs', 'screens');
mkdirSync(outDir, { recursive: true });

const BASE = 'http://127.0.0.1:5173';

async function seed(page) {
  await page.goto(`${BASE}/#/menu`);
  await page.waitForSelector('.home');
  await page.evaluate(() => {
    const app = window.__unblock;
    const save = app.saveManager;
    const names = ['First Light', 'Cedar Gate', 'Loose Knot', 'Amber Door'];
    for (let i = 1; i <= 23; i += 1) {
      save.completeLevel(i, {
        stars: i % 4 === 0 ? 1 : i % 3 === 0 ? 2 : 3,
        moves: 3 + (i % 7),
        timeMs: 12000 + i * 2500,
        hintsUsed: i % 5 === 0 ? 1 : 0,
      });
    }
    save.update((s) => {
      s.progress.lastPlayed = 23;
      s.stats.gamesStarted = 31;
      s.stats.totalMoves = 287;
      s.stats.playTimeMs = 3_930_000;
      s.stats.hintsUsed = 4;
      s.stats.undos = 38;
      s.stats.restarts = 9;
      s.stats.noHintWins = 17;
      s.stats.fastWins = 6;
    });
    save.stats.dailyStreak = 3;
    save.stats.dailyCompletions = 7;
    save.save();
    app.navigate('#/menu');
  });
}

async function shot(page, name) {
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(outDir, `${name}.png`) });
  console.log('captured', name);
}

const browser = await chromium.launch();

// Desktop
const desktop = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
page.on('pageerror', (err) => console.log('desktop pageerror:', err.message));
await seed(page);
await shot(page, 'desktop-menu');

await page.evaluate(() => window.__unblock.navigate('#/levels'));
await shot(page, 'desktop-levels');

await page.evaluate(() => window.__unblock.navigate('#/game?level=14&mode=classic'));
await page.waitForSelector('.board .block');
await shot(page, 'desktop-game');

await page.evaluate(() => window.__unblock.navigate('#/daily'));
await shot(page, 'desktop-daily');

await page.evaluate(() => window.__unblock.navigate('#/stats'));
await shot(page, 'desktop-stats');

await page.evaluate(() => window.__unblock.navigate('#/settings'));
await shot(page, 'desktop-settings');

await page.evaluate(() => window.__unblock.navigate('#/editor'));
await page.waitForSelector('#editor-stage .block');
await shot(page, 'desktop-editor');

// Victory dialog: solve level 23 (saved progress makes it unlocked) by API-driven slides.
await page.evaluate(async () => {
  const app = window.__unblock;
  app.navigate('#/game?level=23&mode=classic');
});
await page.waitForSelector('.board .block');
await page.evaluate(async () => {
  const { solveLevel } = await import('/src/solver/Solver.js');
  const screen = window.__unblock.current;
  const result = solveLevel(screen.engine.level, { maxNodes: 400000 });
  for (const move of result.moves) {
    screen.handleMove(screen.engine.blocks[move.index].id, move.delta);
    await new Promise((r) => setTimeout(r, 30));
  }
});
await page.waitForSelector('#modal-layer .modal-card');
await shot(page, 'desktop-victory');
await desktop.close();

// Mobile
const mobile = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 2 });
const mpage = await mobile.newPage();
mpage.on('pageerror', (err) => console.log('mobile pageerror:', err.message));
await seed(mpage);
await shot(mpage, 'mobile-menu');
await mpage.evaluate(() => window.__unblock.navigate('#/game?level=14&mode=classic'));
await mpage.waitForSelector('.board .block');
await shot(mpage, 'mobile-game');
await mpage.evaluate(() => window.__unblock.navigate('#/levels'));
await shot(mpage, 'mobile-levels');
await mpage.evaluate(() => window.__unblock.navigate('#/editor'));
await mpage.waitForSelector('#editor-stage .block');
await shot(mpage, 'mobile-editor');
await mobile.close();

await browser.close();
console.log('screenshots written to', outDir);
