import { Block } from './Block.js';
import { boardIsFree, cellsInBounds, overlaps } from './Collision.js';

/**
 * Board.js — level normalization + structural validation.
 * Level data is kept separate from gameplay state (GameEngine owns state).
 */

export const DIFFICULTY_TIERS = [
  { id: 'beginner', label: 'Beginner', range: [1, 20], color: '#7fb069' },
  { id: 'easy', label: 'Easy', range: [21, 40], color: '#d9a441' },
  { id: 'intermediate', label: 'Intermediate', range: [41, 60], color: '#d97b41' },
  { id: 'advanced', label: 'Advanced', range: [61, 80], color: '#b45a3c' },
  { id: 'expert', label: 'Expert', range: [81, 100], color: '#8c3b2e' },
];

export function tierForLevel(levelNumber) {
  const n = Number(levelNumber) || 1;
  return DIFFICULTY_TIERS.find((t) => n >= t.range[0] && n <= t.range[1]) || DIFFICULTY_TIERS[0];
}

export function normalizeExit(raw, rows, cols) {
  const exit = raw && typeof raw === 'object' ? raw : {};
  const side = ['right', 'left', 'top', 'bottom'].includes(exit.side) ? exit.side : 'right';
  if (side === 'right' || side === 'left') {
    return { side, row: clampInt(exit.row, 0, rows - 1, Math.floor(rows / 2)) };
  }
  return { side, col: clampInt(exit.col, 0, cols - 1, Math.floor(cols / 2)) };
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Convert raw JSON level into a normalized board definition. */
export function normalizeLevel(raw) {
  const cols = clampInt(raw?.cols, 4, 10, 6);
  const rows = clampInt(raw?.rows, 4, 10, 6);
  const exit = normalizeExit(raw?.exit, rows, cols);
  const blocks = (Array.isArray(raw?.blocks) ? raw.blocks : []).map((b, i) => Block.fromJSON(b, i));
  return {
    id: raw?.id ?? null,
    name: raw?.name || 'Untitled Puzzle',
    difficulty: raw?.difficulty || null,
    cols,
    rows,
    exit,
    par: Number.isFinite(raw?.par) ? raw.par : null,
    hint: raw?.hint || '',
    blocks,
  };
}

/** Exit is blocked directly in front of the target block? (used by generator) */
export function exitPathClear(level) {
  const target = level.blocks.find((b) => b.target);
  if (!target) return false;
  const grid = new Array(level.cols * level.rows).fill(null);
  for (const b of level.blocks) for (const [x, y] of b.cells()) grid[y * level.cols + x] = b.id;
  const { side } = level.exit;
  if (side === 'right') {
    for (let x = target.x + target.length; x < level.cols; x += 1) if (grid[target.y * level.cols + x]) return false;
    return true;
  }
  if (side === 'left') {
    for (let x = 0; x < target.x; x += 1) if (grid[target.y * level.cols + x]) return false;
    return true;
  }
  if (side === 'bottom') {
    for (let y = target.y + target.length; y < level.rows; y += 1) if (grid[y * level.cols + target.x]) return false;
    return true;
  }
  for (let y = 0; y < target.y; y += 1) if (grid[y * level.cols + target.x]) return false;
  return true;
}

/** Structural validation. Returns [] when valid. */
export function validateBoard(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object') return ['Level must be an object'];
  const level = normalizeLevel(raw);
  const { cols, rows, exit, blocks } = level;
  if (!blocks.length) errors.push('Board has no blocks');
  const targets = blocks.filter((b) => b.target);
  if (targets.length !== 1) errors.push(`Board must have exactly one target block (found ${targets.length})`);

  for (const b of blocks) {
    if (!Number.isInteger(b.x) || !Number.isInteger(b.y)) errors.push(`Block ${b.id} has non-integer coordinates`);
    if (b.length < 2 || b.length > Math.min(cols, rows)) errors.push(`Block ${b.id} has invalid length ${b.length}`);
    if (b.orientation !== 'h' && b.orientation !== 'v') errors.push(`Block ${b.id} has invalid orientation`);
    if (!cellsInBounds(b, cols, rows)) errors.push(`Block ${b.id} is out of bounds`);
  }
  for (let i = 0; i < blocks.length; i += 1) {
    for (let j = i + 1; j < blocks.length; j += 1) {
      if (overlaps(blocks[i], blocks[j])) errors.push(`Blocks ${blocks[i].id} and ${blocks[j].id} overlap`);
    }
  }
  if (targets.length === 1) {
    const t = targets[0];
    if (exit.side === 'right' || exit.side === 'left') {
      if (!t.isHorizontal) errors.push('Target block must be horizontal for a side exit');
      if (t.y !== exit.row) errors.push('Target block is not on the exit row');
    } else {
      if (!t.isVertical) errors.push('Target block must be vertical for a top/bottom exit');
      if (t.x !== exit.col) errors.push('Target block is not on the exit column');
    }
    if (exitPathClear(level)) errors.push('Target already has a clear path to the exit');
  }
  if (!boardIsFree(blocks, cols, rows) && errors.length === 0) errors.push('Blocks overlap or leave the board');
  return errors;
}

/** Canonical signature for duplicate detection (block identity/order ignored). */
export function boardSignature(raw) {
  const level = normalizeLevel(raw);
  const parts = level.blocks
    .map((b) => `${b.x},${b.y},${b.length},${b.orientation === 'h' ? 'h' : 'v'}${b.target ? 'T' : ''}`)
    .sort();
  return `${level.cols}x${level.rows}|${level.exit.side}:${level.exit.row ?? level.exit.col}|${parts.join('|')}`;
}

export function exitCell(level) {
  const { exit, cols, rows } = level;
  if (exit.side === 'right') return { x: cols, y: exit.row };
  if (exit.side === 'left') return { x: -1, y: exit.row };
  if (exit.side === 'bottom') return { x: exit.col, y: rows };
  return { x: exit.col, y: -1 };
}
