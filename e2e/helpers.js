import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { expect } from '@playwright/test';
import { solveLevel } from '../src/solver/Solver.js';

const here = dirname(fileURLToPath(import.meta.url));
const campaign = JSON.parse(readFileSync(resolve(here, '..', 'src', 'levels', 'campaign.json'), 'utf8'));
const solutions = new Map();

export function campaignLevel(id) {
  return campaign.levels.find((level) => level.id === Number(id));
}

export function solutionFor(level) {
  const key = typeof level === 'number' ? `campaign-${level}` : JSON.stringify(level);
  if (!solutions.has(key)) {
    const def = typeof level === 'number' ? campaignLevel(level) : level;
    const result = solveLevel(def, { maxNodes: 500000, maxMoves: 80 });
    if (!result.solvable) throw new Error(`Level is not solvable: ${key}`);
    solutions.set(key, {
      par: result.par,
      moves: result.moves.map((move) => ({
        index: move.index,
        delta: move.delta,
        orientation: def.blocks[move.index].orientation,
      })),
    });
  }
  return solutions.get(key);
}

/** Fail if any two rendered block rectangles physically overlap. */
export async function expectNoBlockOverlaps(page, context = '') {
  const overlaps = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.board .block')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.id, x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const found = [];
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i];
        const b = rects[j];
        const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (w > 1.5 && h > 1.5) found.push(`${a.id} / ${b.id} (${Math.round(w)}x${Math.round(h)}px)`);
      }
    }
    return found;
  });
  expect(overlaps, `overlapping blocks ${context}`.trim()).toEqual([]);
}

/** Drag one block by `delta` cells with the mouse (commits a single move). */
export async function dragSlide(page, index, delta, orientation, cols = 6, rows = 6) {
  const block = page.locator('.block').nth(index);
  await block.scrollIntoViewIfNeeded();
  const box = await block.boundingBox();
  const inner = await page.locator('.board__inner').boundingBox();
  if (!box || !inner) throw new Error('Board geometry unavailable');
  const cellW = inner.width / cols;
  const cellH = inner.height / rows;
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height / 2;
  const dx = orientation === 'h' ? delta * cellW + Math.sign(delta) * 2 : 0;
  const dy = orientation === 'v' ? delta * cellH + Math.sign(delta) * 2 : 0;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + dx, sy + dy, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(120);
  await expectNoBlockOverlaps(page, `after dragging block ${index}`);
}

/**
 * Drag one block with Chromium's real touch pipeline (not mouse events).
 * `client` is a CDP session from `context.newCDPSession(page)`.
 */
export async function touchSlide(page, client, index, delta, orientation, cols = 6, rows = 6) {
  const block = page.locator('.block').nth(index);
  await block.scrollIntoViewIfNeeded();
  const box = await block.boundingBox();
  const inner = await page.locator('.board__inner').boundingBox();
  if (!box || !inner) throw new Error('Board geometry unavailable');
  const cellW = inner.width / cols;
  const cellH = inner.height / rows;
  const sx = box.x + box.width / 2;
  const sy = box.y + box.height / 2;
  const dx = orientation === 'h' ? delta * cellW : 0;
  const dy = orientation === 'v' ? delta * cellH : 0;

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
  await expectNoBlockOverlaps(page, `after touch-dragging block ${index}`);
}

/** Play an entire puzzle through genuine pointer drags. */
export async function solvePuzzle(page, level, def = null) {
  const definition = def || (typeof level === 'number' ? campaignLevel(level) : level);
  const solution = solutionFor(def || level);
  for (const move of solution.moves) {
    await dragSlide(page, move.index, move.delta, move.orientation, definition.cols, definition.rows);
  }
  return solution;
}

export async function expectVictory(page) {
  const dialog = page.locator('#modal-layer .modal-card');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.modal-head h2')).toHaveText(/Perfectly Clear|Lane Cleared|Solved/);
  return dialog;
}

export async function readSave(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('unblock.wooden-escape.save');
    return raw ? JSON.parse(raw) : null;
  });
}

export async function seedSave(page, save) {
  await page.addInitScript((data) => {
    localStorage.setItem('unblock.wooden-escape.save', JSON.stringify(data));
  }, save);
}
