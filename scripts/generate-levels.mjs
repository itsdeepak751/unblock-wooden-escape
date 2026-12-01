#!/usr/bin/env node
/**
 * generate-levels.mjs
 * -------------------------------------------------------------------------
 * Builds the 100-level campaign and the daily-challenge pool.
 *
 * Method (no fake pars):
 *   1. Generate a random, legal, solvable 6x6 arrangement.
 *   2. Solve it and replay the solution to obtain a solved (goal) state.
 *   3. BFS the entire connected component of states from that goal.
 *   4. Pick a state at an exact BFS distance from the goal. That distance is
 *      the proven minimum number of slides, i.e. the level's par.
 *   5. Bucket by tier, deduplicate, sort by par and write the campaign.
 *
 * Horizontal pieces on the exit row are forbidden (they could never leave
 * the target's lane), and every board must start with the lane obstructed.
 *
 * Usage: node scripts/generate-levels.mjs [--seed 20261118]
 */

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLevel, boardSignature, validateBoard, tierForLevel } from '../src/game/Board.js';
import { solveLevel } from '../src/solver/Solver.js';
import { exploreComponent, levelFromState } from '../src/solver/BFS.js';
import { makeRng } from '../src/utils/rng.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const args = process.argv.slice(2);
const seedArg = args.indexOf('--seed');
const SEED = seedArg >= 0 ? Number(args[seedArg + 1]) : 20261118;
const rng = makeRng(SEED);

const NAME_POOLS = {
  beginner: ['First Light', 'Cedar Gate', 'Loose Knot', 'Morning Oak', 'Soft Landing', 'Pine Whistle', 'Sunlit Path', 'Little Sparrow', 'Warm Grain', 'Open Door', 'Acorn Trail', 'Honey Oak', 'Simple Song', 'Dewdrop', 'Kindling', 'Ash & Amber', 'Quiet Grove', 'Maple Wink', 'First Step', 'Golden Hour'],
  easy: ['Walnut Ways', "Robin's Knot", 'Split Rail', 'Copper Leaf', 'Rustic Turn', 'Hollow Log', 'Cider Mill', 'Bramble Gate', 'Sawdust Trail', 'Autumn Post', 'Willow Bend', 'Twisted Pine', 'Barn Latch', 'Hearthside', 'Root Cellar', "Carpenter's Rest", 'Lantern Lane', 'Mill Wheel', 'Chestnut Row', 'Peg & Groove'],
  intermediate: ['Ironbark', 'The Long Grain', 'Mahogany Maze', "Joiner's Riddle", 'Cider Press', 'Knot & Cross', 'Timber Wolf', "Cooper's Hoop", 'Smokehouse', 'Harrow Field', 'Candlewood', 'The Turning', 'Blackthorn', 'Yew & Vine', 'Plane Truth', 'Dovetail Dance', 'Hollow Heart', 'Riven Oak', 'The Warden', 'Splintered Sun'],
  advanced: ['Mahogany Snare', 'The Cabinetmaker', 'Dark Grain', 'Burl & Bone', 'Ebony Lattice', 'The Long Winter', "Warden's Ledger", 'Hammerfall', 'Ironwood Vault', 'The Gilded Cage', 'Rootbound', "Shipwright's Sin", 'Cinder & Oak', 'The Lock Keeper', 'Heartwood', "Master's Mark", 'Silent Sawmill', 'The Third Joint', 'Deep Grain', 'Timberline'],
  expert: ['The Gilded Knot', 'Old Growth', 'The Final Grain', "Carpenter's Crown", 'Aged Mahogany', 'The Unmaking', 'Blackwood Riddle', 'Master Joiner', 'The Last Latch', 'Ironbark Requiem', 'Splintered Crown', 'The Heartwood Vault', 'Golden Mortise', 'The Silent Guild', 'Grain of Truth', 'Elderwood', 'The Hundredth Knot', 'Unblocked', 'Cabinet of Echoes', 'Wooden Escape'],
};

const TIERS = [
  { id: 'beginner', label: 'Beginner', blocks: [6, 8], par: [3, 6] },
  { id: 'easy', label: 'Easy', blocks: [7, 10], par: [6, 10] },
  { id: 'intermediate', label: 'Intermediate', blocks: [9, 12], par: [10, 15] },
  { id: 'advanced', label: 'Advanced', blocks: [10, 13], par: [15, 21] },
  { id: 'expert', label: 'Expert', blocks: [11, 14], par: [20, 40] },
];

function randInt(min, max) { return min + Math.floor(rng() * (max - min + 1)); }
function pick(arr) { return arr[Math.floor(rng() * arr.length)]; }

function blockCells(b) {
  const cells = [];
  for (let i = 0; i < b.length; i += 1) cells.push(b.orientation === 'h' ? [b.x + i, b.y] : [b.x, b.y + i]);
  return cells;
}

function makeRandomBoard(blockCount) {
  const cols = 6;
  const rows = 6;
  const exitRow = 2;
  const targetX = rng() < 0.7 ? 0 : 1;
  const blocks = [{ id: 't', x: targetX, y: exitRow, length: 2, orientation: 'h', target: true }];
  const occupied = new Set();
  for (const [x, y] of blockCells(blocks[0])) occupied.add(y * cols + x);
  let attempts = 0;
  let verticalInLane = 0;

  while (blocks.length < blockCount && attempts < 300) {
    attempts += 1;
    const orientation = rng() < 0.52 ? 'h' : 'v';
    const length = rng() < 0.72 ? 2 : 3;
    let x;
    let y;
    if (orientation === 'h') {
      x = randInt(0, cols - length);
      y = randInt(0, rows - 1);
      if (y === exitRow) continue; // would be a permanent lane blocker
    } else {
      x = randInt(0, cols - 1);
      y = randInt(0, rows - length);
    }
    const cells = [];
    for (let i = 0; i < length; i += 1) cells.push(orientation === 'h' ? [x + i, y] : [x, y + i]);
    if (cells.some(([cx, cy]) => occupied.has(cy * cols + cx))) continue;
    blocks.push({ id: `b${blocks.length}`, x, y, length, orientation });
    for (const [cx, cy] of cells) occupied.add(cy * cols + cx);
    if (orientation === 'v' && x >= targetX + 2) verticalInLane += 1;
  }

  if (verticalInLane === 0) return null;
  const level = normalizeLevel({ cols, rows, exit: { side: 'right', row: exitRow }, blocks });
  if (validateBoard(level).length) return null;
  return level;
}

function goalState(level, solution) {
  const blocks = level.blocks.map((b) => ({ x: b.x, y: b.y, length: b.length, orientation: b.orientation, target: b.target }));
  for (const m of solution.moves) {
    const b = blocks[m.index];
    if (b.orientation === 'h') b.x += m.delta; else b.y += m.delta;
  }
  return normalizeLevel({ cols: level.cols, rows: level.rows, exit: level.exit, blocks });
}

/** Returns { level, par } with an exact BFS-proven distance, or null. */
function makePuzzle(tier, band) {
  const blockCount = randInt(tier.blocks[0], tier.blocks[1]);
  const base = makeRandomBoard(blockCount);
  if (!base) return null;
  const solved = solveLevel(base, { maxNodes: 220000, maxMoves: 60 });
  if (!solved.solvable) return null;
  const goal = goalState(base, solved);
  const comp = exploreComponent(goal, { maxNodes: 220000, maxDistance: band[1] + 6 });
  if (!comp || comp.maxDistance < band[0]) return null;

  const distances = [...comp.buckets.keys()].filter((d) => d >= band[0] && d <= band[1]);
  if (!distances.length) return null;
  // Bias toward the harder half of the available band for stronger progression.
  const sorted = distances.sort((a, b) => a - b);
  const window = sorted.slice(Math.floor(sorted.length * 0.25));
  const distance = pick(window);
  const keys = comp.buckets.get(distance);
  const state = pick(keys);
  const level = normalizeLevel(levelFromState(goal, comp.meta, state));
  const errors = validateBoard(level);
  if (errors.length) return null;
  const verify = solveLevel(level, { maxNodes: 300000, maxMoves: 60 });
  if (!verify.solvable || verify.par !== distance) {
    // Component exploration can be truncated on very large state spaces.
    // Treat an inexact distance as a rejected candidate rather than a level.
    return null;
  }
  return { level, par: distance, explored: comp.explored };
}

function generateTier(tier, count, minPar) {
  const out = [];
  const signatures = new Set();
  let attempts = 0;
  const maxAttempts = 5000;
  let upper = tier.par[1];
  while (out.length < count && attempts < maxAttempts) {
    attempts += 1;
    const lower = Math.max(tier.par[0], minPar);
    const puzzle = makePuzzle(tier, [lower, upper]);
    if (!puzzle) {
      if (attempts % 700 === 0 && upper < 48) upper += 4; // widen upward when scarce
      continue;
    }
    const sig = boardSignature(puzzle.level);
    if (signatures.has(sig)) continue;
    signatures.add(sig);
    out.push(puzzle);
  }
  if (out.length < count) {
    throw new Error(`${tier.id}: only ${out.length}/${count} levels after ${attempts} attempts`);
  }
  out.sort((a, b) => a.par - b.par || a.level.blocks.length - b.level.blocks.length);
  return out;
}

function toLevelRecord(puzzle, number, tier) {
  const names = NAME_POOLS[tier.id];
  const inTier = (number - 1) % 20;
  return {
    id: number,
    name: names[inTier],
    difficulty: tierForLevel(number).label,
    cols: puzzle.level.cols,
    rows: puzzle.level.rows,
    exit: puzzle.level.exit,
    par: puzzle.par,
    blocks: puzzle.level.blocks.map((b, index) => ({
      id: b.target ? 't' : `b${index}`,
      x: b.x,
      y: b.y,
      length: b.length,
      orientation: b.orientation,
      ...(b.target ? { target: true } : {}),
      tone: index % 8,
    })),
  };
}

async function main() {
  console.log(`Generating campaign (seed ${SEED})...`);
  const started = Date.now();
  const levels = [];
  let previousPar = 0;

  for (const tier of TIERS) {
    const t0 = Date.now();
    const puzzles = generateTier(tier, 20, previousPar);
    for (let i = 0; i < 20; i += 1) {
      levels.push(toLevelRecord(puzzles[i], levels.length + 1, tier));
      previousPar = puzzles[i].par;
    }
    const pars = puzzles.map((p) => p.par);
    console.log(`  ${tier.label.padEnd(13)} ${((Date.now() - t0) / 1000).toFixed(1)}s par ${Math.min(...pars)}..${Math.max(...pars)}`);
  }

  // Daily pool: 45 mid-difficulty puzzles, unique from the campaign.
  const campaignSigs = new Set(levels.map((l) => boardSignature(l)));
  const dailyTier = { id: 'intermediate', label: 'Intermediate', blocks: [9, 13], par: [8, 22] };
  const daily = [];
  let dailyAttempts = 0;
  while (daily.length < 45 && dailyAttempts < 1600) {
    dailyAttempts += 1;
    const p = makePuzzle(dailyTier, [8, 22]);
    if (!p) continue;
    const sig = boardSignature(p.level);
    if (campaignSigs.has(sig)) continue;
    campaignSigs.add(sig);
    daily.push(p);
  }
  if (daily.length < 45) console.warn(`Only ${daily.length} daily puzzles generated.`);

  const dailyPool = daily.map((p, i) => ({
    id: `daily-${i + 1}`,
    name: `Daily ${i + 1}`,
    cols: p.level.cols,
    rows: p.level.rows,
    exit: p.level.exit,
    par: p.par,
    blocks: p.level.blocks.map((b, index) => ({
      id: b.target ? 't' : `b${index}`,
      x: b.x,
      y: b.y,
      length: b.length,
      orientation: b.orientation,
      ...(b.target ? { target: true } : {}),
      tone: index % 8,
    })),
  }));

  mkdirSync(resolve(ROOT, 'src/levels'), { recursive: true });
  writeFileSync(resolve(ROOT, 'src/levels/campaign.json'), JSON.stringify({
    version: 1,
    game: 'UNBLOCK: Wooden Escape',
    generatedAt: new Date().toISOString(),
    seed: SEED,
    levels,
  }, null, 2));
  writeFileSync(resolve(ROOT, 'src/levels/daily-pool.json'), JSON.stringify({ version: 1, levels: dailyPool }, null, 2));

  const pars = levels.map((l) => l.par);
  console.log(`\nWrote ${levels.length} campaign levels. par ${pars[0]}..${pars[pars.length - 1]} (median ${pars[Math.floor(pars.length / 2)]})`);
  console.log(`Daily pool: ${dailyPool.length}. Total time ${((Date.now() - started) / 1000).toFixed(1)}s`);
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });


export { makePuzzle, makeRandomBoard, generateTier, goalState, TIERS };

