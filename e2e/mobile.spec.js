import { test, expect } from '@playwright/test';
import { campaignLevel, expectVictory, solutionFor, touchSlide } from './helpers.js';

/**
 * Phone-specific checks. Touch input only exists in the mobile project, so the
 * suite is skipped on desktop-chromium.
 */
test.describe('mobile view and touch input', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch input only');

  test('solves level 1 with real touch drags and never overflows sideways', async ({ page, context }) => {
    await page.goto('/#/game?level=1&mode=classic');
    await expect(page.locator('.board .block')).toHaveCount(6);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, 'horizontal overflow on a phone viewport').toBeLessThanOrEqual(0);

    const def = campaignLevel(1);
    const solution = solutionFor(1);
    const client = await context.newCDPSession(page);

    for (const move of solution.moves) {
      await touchSlide(page, client, move.index, move.delta, move.orientation, def.cols, def.rows);
    }

    await expect(page.locator('#hud-moves')).toContainText('3');
    const dialog = await expectVictory(page);
    await expect(dialog).toContainText('par 3');
    await expect(dialog.locator('.victory-stat__value').first()).toHaveText('3');
  });

  test('portrait board is large enough to play and the controls stay on screen', async ({ page }) => {
    await page.goto('/#/game?level=1&mode=classic');
    await expect(page.locator('.board .block')).toHaveCount(6);

    const layout = await page.evaluate(() => {
      const board = document.querySelector('.board__inner').getBoundingClientRect();
      const controls = document.querySelector('.controls').getBoundingClientRect();
      return {
        board: { w: board.width, h: board.height, top: board.top },
        controlsBottom: controls.bottom,
        viewport: { w: innerWidth, h: innerHeight },
      };
    });

    expect(layout.board.w).toBeGreaterThanOrEqual(240);
    expect(Math.abs(layout.board.w - layout.board.h)).toBeLessThan(2);
    expect(layout.board.top).toBeGreaterThanOrEqual(0);
    expect(layout.controlsBottom).toBeLessThanOrEqual(layout.viewport.h);
  });

  test('landscape keeps a usable board and a fully visible victory dialog', async ({ page, context }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto('/#/game?level=1&mode=classic');
    await expect(page.locator('.board .block')).toHaveCount(6);

    const board = await page.locator('.board__inner').boundingBox();
    expect(board.width).toBeGreaterThanOrEqual(180);
    expect(board.y).toBeGreaterThanOrEqual(0);

    const def = campaignLevel(1);
    const solution = solutionFor(1);
    const client = await context.newCDPSession(page);
    for (const move of solution.moves) {
      await touchSlide(page, client, move.index, move.delta, move.orientation, def.cols, def.rows);
    }

    const dialog = await expectVictory(page);
    const box = await dialog.boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(390);
    // The title must be visible without scrolling inside the dialog.
    const title = dialog.locator('.modal-head h2');
    await expect(title).toBeInViewport();
  });
});
