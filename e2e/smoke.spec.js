import { test, expect } from '@playwright/test';

test.describe('shell and campaign navigation', () => {
  test('menu, level grid and locked-level feedback', async ({ page }) => {
    await page.goto('/#/menu');
    await expect(page.locator('.home')).toBeVisible();
    await expect(page.locator('.wordmark')).toContainText('UNBLOCK');
    await expect(page.locator('.menu-btn--primary')).toContainText(/Continue|Play/);

    await page.locator('[data-action="levels"]').click();
    await expect(page).toHaveURL(/#\/levels/);
    await expect(page.locator('[data-level]')).toHaveCount(100);
    await expect(page.locator('.tier-section')).toHaveCount(5);
    await expect(page.locator('.levels-summary__big').first()).toContainText('0');

    // Tiles use aria-disabled rather than the disabled attribute, so bypass
    // the actionability check to emulate a real tap on a locked level.
    await page.locator('[data-level="2"]').click({ force: true });
    await expect(page.locator('#toast-layer')).toContainText(/unlock/i);

    await page.locator('[data-level="1"]').click();
    await expect(page).toHaveURL(/#\/game\?level=1&mode=classic/);
    await expect(page.locator('.board .block')).toHaveCount(6);
    await expect(page.locator('.game-top__info h1')).toHaveText('First Light');
  });

  test('challenge mode selector changes the launch mode', async ({ page }) => {
    await page.goto('/#/levels');
    await page.locator('[data-mode="timed"]').click();
    await expect(page.locator('#mode-description')).toContainText('clock');
    await page.locator('[data-level="1"]').click();
    await expect(page).toHaveURL(/mode=timed/);
    await expect(page.locator('#hud-time-label')).toHaveText('Time left');
    await expect(page.locator('#game-footer')).toContainText('Beat the clock');

    await page.goto('/#/levels');
    await page.locator('[data-mode="minimum"]').click();
    await page.locator('[data-level="1"]').click();
    await expect(page).toHaveURL(/mode=minimum/);
    await expect(page.locator('#game-footer')).toContainText('Minimum moves');
  });

  test('pause dialog traps focus and returns to the level list', async ({ page }) => {
    await page.goto('/#/game?level=1&mode=classic');
    await page.keyboard.press('Escape');
    await expect(page.locator('#modal-layer .modal-head h2')).toHaveText('Paused');
    await expect.poll(() => page.evaluate(() => {
      const layer = document.querySelector('#modal-layer');
      return Boolean(layer && layer.contains(document.activeElement));
    })).toBe(true);

    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(page.locator('#modal-layer .modal-card')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await page.locator('#modal-layer .btn').filter({ hasText: 'Levels' }).click();
    await expect(page).toHaveURL(/#\/levels/);
  });

  test('unknown routes fall back to the menu', async ({ page }) => {
    await page.goto('/#/not-a-route');
    await expect(page).toHaveURL(/#\/menu/);
    await expect(page.locator('.home')).toBeVisible();
  });
});
