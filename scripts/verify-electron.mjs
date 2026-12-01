/**
 * Smoke-check a packaged Windows build.
 *
 *   node scripts/verify-electron.mjs "release/UNBLOCK Wooden Escape 1.0.0.exe"
 *
 * Launches the portable executable with a local DevTools endpoint, waits for
 * the game shell, reports basic runtime facts, saves a screenshot and closes
 * the app. Fails if the window never renders a board.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const exe = process.argv[2] || 'release/UNBLOCK Wooden Escape 1.0.0.exe';
const extraArgs = process.argv.slice(3);
if (!existsSync(exe)) {
  console.error(`Executable not found: ${exe}`);
  process.exit(1);
}

const port = 9223;
const app = spawn(exe, [...extraArgs, `--remote-debugging-port=${port}`], { stdio: 'ignore' });

let browser = null;
for (let attempt = 0; attempt < 80 && !browser; attempt += 1) {
  try {
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

if (!browser) {
  app.kill();
  console.error('The packaged app did not expose a DevTools endpoint.');
  process.exit(1);
}

const pages = browser.contexts().flatMap((context) => context.pages());
const page = pages.find((p) => p.url().startsWith('file:')) || pages[0];
await page.waitForSelector('#app', { timeout: 20_000 });
await page.waitForSelector('.board, .home, .splash', { timeout: 20_000 });
await page.goto(page.url().replace(/#.*$/, '#/game?level=1&mode=classic')).catch(() => {});
await page.waitForSelector('.board .block', { timeout: 20_000 });

const info = await page.evaluate(() => ({
  url: window.location.href,
  title: document.title,
  blocks: document.querySelectorAll('.board .block').length,
  hasApp: Boolean(window.__unblock),
  engineMoves: window.__unblock?.current?.engine?.moveCount ?? null,
}));

await page.screenshot({ path: 'docs/screens/desktop-electron.png' });
console.log(JSON.stringify(info, null, 2));
console.log('screenshot: docs/screens/desktop-electron.png');

await browser.close();
app.kill();
process.exit(info.blocks > 0 && info.hasApp ? 0 : 1);
