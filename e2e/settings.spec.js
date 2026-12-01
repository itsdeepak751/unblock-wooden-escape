import { test, expect } from '@playwright/test';
import { readSave } from './helpers.js';

test.describe('settings and accessibility preferences', () => {
  test('sound, motion and hint settings persist across reloads', async ({ page }) => {
    await page.goto('/#/settings');
    const sound = page.locator('[data-toggle="sound"]');
    await expect(sound).toHaveAttribute('aria-checked', 'true');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('[data-setting="volume"]')).toBeDisabled();

    const motion = page.locator('[data-toggle="reducedMotion"]');
    await motion.click();
    await expect(motion).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');

    await page.locator('[data-setting="hintsPerLevel"]').selectOption('5');

    await page.reload();
    await expect(page.locator('[data-toggle="sound"]')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('[data-toggle="reducedMotion"]')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('[data-setting="hintsPerLevel"]')).toHaveValue('5');
    await expect(page.locator('#volume-output')).toHaveText('65%');

    const save = await readSave(page);
    expect(save.settings).toMatchObject({ sound: false, reducedMotion: true, hintsPerLevel: 5 });
  });

  test('exports a backup file and offers import and reset controls', async ({ page }) => {
    await page.goto('/#/settings');
    await expect(page.getByRole('button', { name: /Import/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^Reset/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Erase/ })).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^unblock-backup-\d{4}-\d{2}-\d{2}\.json$/);
    await expect(page.locator('#toast-layer')).toContainText('Backup exported');
  });

  test('statistics page lists all achievements and empty records', async ({ page }) => {
    await page.goto('/#/stats');
    await expect(page.locator('.stat-card')).toHaveCount(4);
    await expect(page.locator('.achievement')).toHaveCount(12);
    await expect(page.locator('.achievement--unlocked')).toHaveCount(0);
    await expect(page.locator('.tier-row')).toHaveCount(5);
    await expect(page.locator('.empty-state')).toContainText('No records yet');

    await page.getByRole('button', { name: 'Play level 1' }).click();
    await expect(page).toHaveURL(/#\/game\?level=1&mode=classic/);
  });

  test('reduced motion removes the splash delay', async ({ page }) => {
    await page.addInitScript(() => {
      const save = {
        version: 2,
        settings: { sound: false, volume: 0.4, reducedMotion: true, hintsPerLevel: 3 },
        progress: { unlocked: 1, levels: {}, lastPlayed: null },
      };
      localStorage.setItem('unblock.wooden-escape.save', JSON.stringify(save));
    });
    await page.goto('/');
    await expect(page.locator('.home')).toBeVisible({ timeout: 3_000 });
    await expect(page).toHaveURL(/#\/menu/);
  });
});
