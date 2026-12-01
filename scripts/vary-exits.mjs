#!/usr/bin/env node
/**
 * vary-exits.mjs — give every campaign/daily level an exit on a different side.
 *
 * The board is transformed with an exact symmetry of the square grid (mirror,
 * rotation or transpose), so solvability and the optimal par are preserved: the
 * solution just plays the same moves in the transformed orientation.
 *
 * Usage:
 *   node scripts/vary-exits.mjs           # dry run, prints the plan
 *   node scripts/vary-exits.mjs --write   # rewrites campaign.json + daily-pool.json
 *
 * Backups are written to .toolchain/ before anything is overwritten.
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardSignature, normalizeLevel, validateBoard } from '../src/game/Board.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const write = process.argv.includes('--write');

// Cell mappings for a square board of size n (x right, y down).
const maps = {
  identity: (x, y, n) => ({ x, y }),
  mirrorX: (x, y, n) => ({ x: n - 1 - x, y }),
  mirrorY: (x, y, n) => ({ x, y: n - 1 - y }),
  rot180: (x, y, n) => ({ x: n - 1 - x, y: n - 1 - y }),
  rotCW: (x, y, n) => ({ x: n - 1 - y, y: x }),
  rotCCW: (x, y, n) => ({ x: y, y: n - 1 - x }),
  transpose: (x, y, n) => ({ x: y, y: x }),
  antiTranspose: (x, y, n) => ({ x: n - 1 - y, y: n - 1 - x }),
};
const swapsAxis = new Set(['rotCW', 'rotCCW', 'transpose', 'antiTranspose']);

// For a source level whose exit is on the right at row r, these transforms put
// the exit on the requested side at the returned index (row for left/right,
// column for top/bottom). Two options per side vary the position too.
const variants = {
  right: [
    { kind: 'identity', index: (r, n) => r },
    { kind: 'mirrorY', index: (r, n) => n - 1 - r },
  ],
  left: [
    { kind: 'mirrorX', index: (r, n) => r },
    { kind: 'rot180', index: (r, n) => n - 1 - r },
  ],
  bottom: [
    { kind: 'rotCW', index: (r, n) => n - 1 - r },
    { kind: 'transpose', index: (r, n) => r },
  ],
  top: [
    { kind: 'rotCCW', index: (r, n) => r },
    { kind: 'antiTranspose', index: (r, n) => n - 1 - r },
  ],
};

function transformBlock(block, kind, n) {
  const map = maps[kind];
  const swap = swapsAxis.has(kind);
  const xs = [];
  const ys = [];
  for (let i = 0; i < block.length; i += 1) {
    const x = block.orientation === 'h' ? block.x + i : block.x;
    const y = block.orientation === 'h' ? block.y : block.y + i;
    const cell = map(x, y, n);
    xs.push(cell.x);
    ys.push(cell.y);
  }
  return {
    ...block,
    x: Math.min(...xs),
    y: Math.min(...ys),
    orientation: swap ? (block.orientation === 'h' ? 'v' : 'h') : block.orientation,
  };
}

function applyVariant(level, side, variant) {
  const n = level.cols;
  if (level.rows !== n) throw new Error(`level ${level.id}: expected a square board`);
  const sourceRow = level.exit.row;
  const transformed = {
    ...level,
    exit: { side },
    blocks: level.blocks.map((b) => transformBlock(b, variant.kind, n)),
  };
  const index = variant.index(sourceRow, n);
  if (side === 'left' || side === 'right') transformed.exit.row = index;
  else transformed.exit.col = index;
  // Keep a single canonical shape for the exit object.
  if (side === 'left' || side === 'right') delete transformed.exit.col;
  else delete transformed.exit.row;
  return transformed;
}

function plan(data, sideForIndex) {
  const usedIndex = new Map();
  const signatures = new Map();
  const out = [];
  data.forEach((level, i) => {
    if (level.exit?.side !== 'right' && level.exit?.side !== undefined) {
      throw new Error(`level ${level.id}: expected a right-side source exit`);
    }
    const side = sideForIndex(i, level);
    const options = variants[side];
    const ordered = [...options].sort((a, b) => {
      const ia = usedIndex.get(`${side}:${a.index(level.exit.row, level.cols)}`) || 0;
      const ib = usedIndex.get(`${side}:${b.index(level.exit.row, level.cols)}`) || 0;
      return ia - ib;
    });
    let chosen = null;
    for (const variant of ordered) {
      const candidate = applyVariant(level, side, variant);
      const sig = boardSignature(candidate);
      if (!signatures.has(sig)) {
        chosen = { candidate, variant, sig };
        break;
      }
    }
    if (!chosen) {
      // Extremely unlikely: fall back to any unique transform on any side.
      for (const fallbackSide of Object.keys(variants)) {
        for (const variant of variants[fallbackSide]) {
          const candidate = applyVariant(level, fallbackSide, variant);
          const sig = boardSignature(candidate);
          if (!signatures.has(sig)) { chosen = { candidate, variant, sig }; break; }
        }
        if (chosen) break;
      }
    }
    if (!chosen) throw new Error(`level ${level.id}: no unique orientation found`);

    signatures.set(chosen.sig, level.id);
    const key = `${side}:${chosen.candidate.exit.row ?? chosen.candidate.exit.col}`;
    usedIndex.set(key, (usedIndex.get(key) || 0) + 1);
    out.push(chosen.candidate);
  });
  return out;
}

function load(file) {
  return JSON.parse(readFileSync(resolve(root, file), 'utf8'));
}

function summarize(name, levels) {
  const sides = {};
  const positions = {};
  for (const level of levels) {
    const side = level.exit.side;
    const index = side === 'left' || side === 'right' ? level.exit.row : level.exit.col;
    sides[side] = (sides[side] || 0) + 1;
    positions[`${side}:${index + 1}`] = (positions[`${side}:${index + 1}`] || 0) + 1;
  }
  console.log(`${name}: ${levels.length} levels`);
  console.log(`  sides: ${JSON.stringify(sides)}`);
  console.log(`  distinct exits: ${Object.keys(positions).length}`);
}

// Level 1 keeps the classic right exit so the tutorial and e2e tests read the
// same; everything after it cycles through the four sides.
const campaign = load('src/levels/campaign.json');
const nextCampaign = plan(campaign.levels, (i, level) => {
  if (level.id === 1) return 'right';
  return ['left', 'bottom', 'top', 'right'][(i - 1) % 4];
});

const daily = load('src/levels/daily-pool.json');
const nextDaily = plan(daily.levels, (i) => ['bottom', 'top', 'left', 'right'][i % 4]);

for (const [name, levels] of [['campaign', nextCampaign], ['daily', nextDaily]]) {
  levels.forEach((level) => {
    const errors = validateBoard(level);
    if (errors.length) throw new Error(`${name} ${level.id}: ${errors.join('; ')}`);
  });
}

summarize('campaign', nextCampaign);
summarize('daily', nextDaily);

if (!write) {
  console.log('\nDry run. Re-run with --write to update the JSON files.');
  process.exit(0);
}

copyFileSync(resolve(root, 'src/levels/campaign.json'), resolve(root, '.toolchain/campaign.backup.json'));
copyFileSync(resolve(root, 'src/levels/daily-pool.json'), resolve(root, '.toolchain/daily-pool.backup.json'));

writeFileSync(
  resolve(root, 'src/levels/campaign.json'),
  `${JSON.stringify({ ...campaign, levels: nextCampaign }, null, 2)}\n`,
);
writeFileSync(
  resolve(root, 'src/levels/daily-pool.json'),
  `${JSON.stringify({ ...daily, levels: nextDaily }, null, 2)}\n`,
);
console.log('\nWrote src/levels/campaign.json and src/levels/daily-pool.json.');
console.log('Backups: .toolchain/campaign.backup.json, .toolchain/daily-pool.backup.json');
console.log('Now run: npm run levels:validate && npx vitest run');
