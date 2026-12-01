import { test, expect } from '@playwright/test';
import { expectVictory, readSave, solutionFor, solvePuzzle } from './helpers.js';

test.describe('gameplay', () => {
  test('solves level 1 with exact-par drags, saves progress and survives reload', async ({ page }) => {
    await page.goto('/#/game?level=1&mode=classic');
    await expect(page.locator('.board .block')).toHaveCount(6);
    const solution = await solvePuzzle(page, 1);
    expect(solution.par).toBe(3);

    const dialog = await expectVictory(page);
    await expect(dialog).toContainText('par 3');
    await expect(dialog).toContainText('3/3');

    const save = await readSave(page);
    expect(save.progress.levels['1']).toMatchObject({ stars: 3, bestMoves: 3 });
    expect(save.progress.unlocked).toBe(2);
    expect(save.stats.gamesWon).toBe(1);

    await page.goto('/#/menu');
    await expect(page.locator('.home__progress-label')).toContainText('1 / 100');
    await expect(page.locator('.home__stats')).toContainText('3');

    await page.locator('[data-action="levels"]').click();
    const tile = page.locator('[data-level="1"]');
    await expect(tile).toHaveClass(/level-tile--done/);
    await expect(tile.locator('.stars .on')).toHaveCount(3);
    await expect(page.locator('[data-level="2"]')).not.toHaveClass(/level-tile--locked/);
  });

  test('keyboard slide, undo, hint and restart', async ({ page }) => {
    await page.goto('/#/game?level=1&mode=classic');
    const first = solutionFor(1).moves[0];
    const block = page.locator('.block').nth(first.index);
    await block.focus();
    const key = first.orientation === 'h'
      ? (first.delta > 0 ? 'ArrowRight' : 'ArrowLeft')
      : (first.delta > 0 ? 'ArrowDown' : 'ArrowUp');
    await page.keyboard.press(key);
    await expect(page.locator('#hud-moves')).toContainText('1');
    await expect(block).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Undo last move' }).click();
    await expect(page.locator('#hud-moves')).toContainText('0');
    await expect(page.getByRole('button', { name: 'Redo move' })).toBeEnabled();

    await page.getByRole('button', { name: 'Show a hint' }).click();
    await expect(page.locator('.hint-arrow')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#hud-hints')).toHaveText('2');
    await expect(page.locator('#game-footer')).toContainText('Par');

    // Play the hinted move so restarting asks for confirmation.
    await block.focus();
    await page.keyboard.press(key);
    await expect(page.locator('#hud-moves')).toContainText('1');

    await page.getByRole('button', { name: 'Restart puzzle' }).click();
    await expect(page.locator('#modal-layer .modal-head h2')).toHaveText('Restart puzzle?');
    await page.locator('#modal-layer .btn').filter({ hasText: 'Restart' }).click();
    await expect(page.locator('#toast-layer')).toContainText('Board reset');
    await expect(page.locator('#hud-moves')).toContainText('0');
    await expect(page.locator('#hud-hints')).toHaveText('3');
  });

  test('replay resets a completed board', async ({ page }) => {
    await page.goto('/#/game?level=1&mode=classic');
    await solvePuzzle(page, 1);
    await expectVictory(page);

    await page.getByRole('button', { name: 'Replay' }).click();
    await expect(page.locator('#hud-moves')).toContainText('0');
    await expect(page.locator('#modal-layer .modal-card')).toHaveCount(0);
    await expect(page.locator('.board .block')).toHaveCount(6);
    await expect(page.locator('#game-footer')).toContainText('Par 3');
  });

  test('solves levels whose exits are on the left, bottom and top sides', async ({ page, isMobile }) => {
    test.skip(isMobile, 'mouse drags are covered by the desktop project');
    // Levels 2, 3 and 4 use left, bottom and top exits respectively.
    for (const id of [2, 3, 4]) {
      await page.goto(`/#/game?level=${id}&mode=classic`);
      await expect(page.locator('.board .block')).not.toHaveCount(0);
      const side = await page.locator('.board-wrap').evaluate((el) => el.className.replace('board-wrap', '').trim());
      expect(side, `level ${id} exit side`).toMatch(/board-wrap--(left|bottom|top)/);
      await solvePuzzle(page, id);
      const dialog = await expectVictory(page);
      await expect(dialog).toContainText('par 3');
    }
  });

  test('daily challenge opens the deterministic daily board', async ({ page }) => {
    await page.goto('/#/daily');
    await expect(page.locator('.daily-hero h1')).not.toHaveText('');
    const title = await page.locator('.daily-hero h1').innerText();
    const hero = await page.locator('.daily-hero').innerText();
    expect(hero).toMatch(/Par \d+/);

    await page.reload();
    await expect(page.locator('.daily-hero h1')).toHaveText(title);

    await page.getByRole('button', { name: /Play today/ }).click();
    await expect(page).toHaveURL(/mode=daily/);
    await expect(page.locator('.game-top__mode')).toHaveText('Daily Challenge');
    await expect(page.locator('.board .block')).not.toHaveCount(0);
  });
});
