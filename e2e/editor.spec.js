import { readFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { expectVictory, readSave, solvePuzzle } from './helpers.js';

/** The editor's solver-verified starter board (par 4). */
const STARTER = {
  name: 'Starter Puzzle',
  cols: 6,
  rows: 6,
  exit: { side: 'right', row: 2 },
  par: 4,
  blocks: [
    { id: 'b0', x: 0, y: 2, length: 2, orientation: 'h', target: true, tone: 0 },
    { id: 'b1', x: 2, y: 1, length: 2, orientation: 'v', tone: 2 },
    { id: 'b2', x: 4, y: 0, length: 3, orientation: 'v', tone: 5 },
    { id: 'b3', x: 3, y: 4, length: 2, orientation: 'h', tone: 4 },
  ],
};

async function openEditor(page) {
  await page.goto('/#/editor');
  await expect(page.locator('.editor-screen')).toBeVisible();
  await expect(page.locator('#editor-stage .block')).toHaveCount(4);
}

async function validate(page) {
  await page.locator('[data-action="validate"]').click();
  await expect(page.locator('#editor-side .editor-validation--ok')).toBeVisible({ timeout: 20_000 });
}

/** Click the centre of a board cell using real pointer events. */
async function clickCell(page, x, y, cols = 6, rows = 6) {
  const inner = page.locator('#editor-stage .board__inner');
  await inner.scrollIntoViewIfNeeded();
  const box = await inner.boundingBox();
  if (!box) throw new Error('Editor board is not measurable');
  await page.mouse.click(box.x + ((x + 0.5) / cols) * box.width, box.y + ((y + 0.5) / rows) * box.height);
}

test.describe('level editor', () => {
  test('validates the starter, saves it and plays the saved puzzle to victory', async ({ page }) => {
    await openEditor(page);
    await validate(page);
    await expect(page.locator('#editor-side')).toContainText('Par 4');
    await expect(page.locator('#editor-side .editor-validation--ok')).toContainText('exact minimum');

    await page.locator('[data-field="name"]').fill('Spec Puzzle');
    await page.locator('[data-action="save"]').click();
    await expect(page.locator('#toast-layer')).toContainText('Spec Puzzle');

    const saved = page.locator('.saved-item');
    await expect(saved).toHaveCount(1);
    await expect(saved).toContainText('Spec Puzzle');
    await expect(saved).toContainText('par 4');

    const save = await readSave(page);
    expect(save.customPuzzles).toHaveLength(1);
    expect(save.customPuzzles[0]).toMatchObject({ name: 'Spec Puzzle' });
    expect(save.customPuzzles[0].level).toMatchObject({ cols: 6, rows: 6, par: 4 });
    expect(save.customPuzzles[0].level.blocks).toHaveLength(4);

    await saved.locator('[data-play-id]').click();
    await expect(page).toHaveURL(/#\/game\?mode=custom&id=/);
    await expect(page.locator('.game-top__info h1')).toHaveText('Spec Puzzle');
    await expect(page.locator('#game-footer')).toContainText('Custom puzzle');

    await solvePuzzle(page, STARTER);
    await expectVictory(page);
    await expect(page.locator('#modal-layer .modal-card')).toContainText('par 4');
    await expect(page.getByRole('button', { name: 'Editor' })).toBeVisible();
  });

  test('adds and erases blocks, then refuses to save an empty board', async ({ page }) => {
    await openEditor(page);

    await page.locator('[data-tool="add-h"]').click();
    await expect(page.locator('[data-tool="add-h"]')).toHaveClass(/tool--active/);
    await clickCell(page, 0, 0);
    await expect(page.locator('#editor-stage .block')).toHaveCount(5);
    await expect(page.locator('#editor-side')).toContainText('5 blocks');

    await page.locator('[data-tool="erase"]').click();
    await page.locator('#editor-stage .block').last().click();
    await expect(page.locator('#editor-stage .block')).toHaveCount(4);
    await expect(page.locator('#editor-side')).toContainText('4 blocks');

    await page.locator('[data-action="clear"]').click();
    await expect(page.locator('#editor-stage .block')).toHaveCount(0);
    await expect(page.locator('#editor-side')).toContainText('0 blocks');

    await page.locator('[data-action="validate"]').click();
    await expect(page.locator('#editor-side .editor-validation--bad')).toBeVisible();
    await expect(page.locator('#editor-side .editor-validation--bad')).toContainText(/target/i);

    await page.locator('[data-action="save"]').click();
    await expect(page.locator('#toast-layer')).toContainText(/solver-verified/i);

    const save = await readSave(page);
    expect(save?.customPuzzles ?? []).toHaveLength(0);
  });

  test('loads the starter back after a clear', async ({ page }) => {
    await openEditor(page);
    await page.locator('[data-action="clear"]').click();
    await expect(page.locator('#editor-stage .block')).toHaveCount(0);
    await page.locator('[data-action="starter"]').click();
    await expect(page.locator('#editor-stage .block')).toHaveCount(4);
    await validate(page);
    await expect(page.locator('#editor-side')).toContainText('Par 4');
  });

  test('imports a level from JSON', async ({ page }) => {
    await openEditor(page);
    const payload = {
      app: 'UNBLOCK: Wooden Escape',
      type: 'custom-level',
      level: { ...STARTER, name: 'Imported Board' },
    };
    await page.setInputFiles('#editor-import', {
      name: 'imported-board.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(payload)),
    });
    await expect(page.locator('#toast-layer')).toContainText('Level imported');
    await expect(page.locator('[data-field="name"]')).toHaveValue('Imported Board');
    await expect(page.locator('#editor-stage .block')).toHaveCount(4);
    await validate(page);
    await expect(page.locator('#editor-side')).toContainText('Par 4');
  });

  test('exports the validated level as a downloadable JSON file', async ({ page, isMobile }) => {
    test.skip(isMobile, 'File downloads are exercised on the desktop project.');
    await openEditor(page);
    await validate(page);

    const downloadPromise = page.waitForEvent('download');
    await page.locator('[data-action="export"]').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^unblock-my-puzzle-\d{4}-\d{2}-\d{2}\.json$/);

    const path = await download.path();
    const exported = JSON.parse(readFileSync(path, 'utf8'));
    expect(exported.type).toBe('custom-level');
    expect(exported.level).toMatchObject({ cols: 6, rows: 6, par: 4 });
    expect(exported.level.blocks).toHaveLength(4);
    expect(exported.level.exit).toEqual({ side: 'right', row: 2 });
  });

  test('deletes a saved puzzle after confirming', async ({ page }) => {
    await openEditor(page);
    await validate(page);
    await page.locator('[data-action="save"]').click();
    await expect(page.locator('.saved-item')).toHaveCount(1);

    await page.locator('.saved-item [data-delete-id]').click();
    await expect(page.locator('#modal-layer .modal-head h2')).toHaveText('Delete custom puzzle?');
    await page.locator('#modal-layer .btn').filter({ hasText: 'Delete' }).click();
    await expect(page.locator('.saved-item')).toHaveCount(0);
    await expect(page.locator('#toast-layer')).toContainText('deleted');

    const save = await readSave(page);
    expect(save.customPuzzles).toHaveLength(0);
  });
});
