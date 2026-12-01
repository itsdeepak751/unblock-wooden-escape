#!/usr/bin/env node
/**
 * validate-levels.mjs — full campaign QA.
 * Checks structure, uniqueness, solvability, proven optimal par, solution
 * replay, exit blocking, monotonic difficulty and tier composition.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLevel, validateBoard, boardSignature, exitPathClear } from '../src/game/Board.js';
import { solveLevel } from '../src/solver/Solver.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const campaign = JSON.parse(readFileSync(resolve(ROOT, 'src/levels/campaign.json'), 'utf8'));
const levels = campaign.levels;
const errors = [];
const signatures = new Map();

function replay(level, solution) {
  const blocks = level.blocks.map((b) => ({ x: b.x, y: b.y, length: b.length, orientation: b.orientation, target: b.target }));
  for (const move of solution.moves) {
    const b = blocks[move.index];
    if (!b) return `move references missing block ${move.index}`;
    if (b.orientation === 'h') b.x += move.delta; else b.y += move.delta;
    const grid = new Set();
    for (const bb of blocks) {
      for (let k = 0; k < bb.length; k += 1) {
        const x = bb.orientation === 'h' ? bb.x + k : bb.x;
        const y = bb.orientation === 'v' ? bb.y + k : bb.y;
        if (x < 0 || x >= level.cols || y < 0 || y >= level.rows) return `move pushes block out of bounds`;
        const key = y * level.cols + x;
        if (grid.has(key)) return `move creates overlap at ${x},${y}`;
        grid.add(key);
      }
    }
  }
  const t = blocks.find((b) => b.target);
  const atExit = (() => {
    const { side } = level.exit;
    if (side === 'right') return t.orientation === 'h' && t.y === level.exit.row && t.x + t.length === level.cols;
    if (side === 'left') return t.orientation === 'h' && t.y === level.exit.row && t.x === 0;
    if (side === 'bottom') return t.orientation === 'v' && t.x === level.exit.col && t.y + t.length === level.rows;
    return t.orientation === 'v' && t.x === level.exit.col && t.y === 0;
  })();
  if (!atExit) return `solution does not reach the ${level.exit.side} exit`;
  return null;
}

if (!Array.isArray(levels) || levels.length !== 100) {
  errors.push(`Expected 100 levels, found ${levels?.length}`);
}

levels.forEach((raw, index) => {
  const expectedId = index + 1;
  if (raw.id !== expectedId) errors.push(`Level ${expectedId}: id is ${raw.id}`);
  const structural = validateBoard(raw);
  structural.forEach((e) => errors.push(`Level ${expectedId} (${raw.name}): ${e}`));

  const sig = boardSignature(raw);
  if (signatures.has(sig)) errors.push(`Level ${expectedId} duplicates level ${signatures.get(sig)}`);
  signatures.set(sig, expectedId);

  const level = normalizeLevel(raw);
  if (exitPathClear(level)) errors.push(`Level ${expectedId}: exit starts clear`);

  const result = solveLevel(level, { maxNodes: 600000, maxMoves: 80 });
  if (!result.solvable) {
    errors.push(`Level ${expectedId}: unsolvable (${result.explored} nodes, limit=${result.limitReached})`);
    return;
  }
  if (raw.par !== result.par) errors.push(`Level ${expectedId}: stored par ${raw.par} but solver says ${result.par}`);
  if (result.moves.length !== result.par) errors.push(`Level ${expectedId}: solution length ${result.moves.length} != par ${result.par}`);
  const replayError = replay(level, result);
  if (replayError) errors.push(`Level ${expectedId}: ${replayError}`);

  // Cross-check with plain BFS where the state space is tractable.
  if (result.par <= 14) {
    const bfs = solveLevel(level, { algorithm: 'bfs', maxNodes: 400000, maxMoves: 80 });
    if (!bfs.solvable || bfs.par !== result.par) {
      errors.push(`Level ${expectedId}: BFS par ${bfs.par} disagrees with A* par ${result.par}`);
    }
  }

  raw._solution = result;
});

// Monotonic difficulty (allow equal neighbours) and tier composition.
let lastPar = 0;
const tiers = {};
levels.forEach((l) => {
  if (l.par < lastPar) errors.push(`Level ${l.id}: par ${l.par} lower than previous ${lastPar}`);
  lastPar = l.par;
  tiers[l.difficulty] = (tiers[l.difficulty] || 0) + 1;
});
for (const [name, count] of Object.entries({ Beginner: 20, Easy: 20, Intermediate: 20, Advanced: 20, Expert: 20 })) {
  if (tiers[name] !== count) errors.push(`Tier ${name}: expected ${count}, found ${tiers[name] || 0}`);
}

const pars = levels.map((l) => l.par);
console.log('UNBLOCK campaign validation');
console.log(`  levels: ${levels.length}`);
console.log(`  par min/median/max: ${Math.min(...pars)}/${pars[Math.floor(pars.length / 2)]}/${Math.max(...pars)}`);
console.log(`  tiers: ${JSON.stringify(tiers)}`);
console.log(`  unique layouts: ${signatures.size}`);
console.log(`  solver solutions replayed & verified for every level`);
console.log(`  BFS cross-checks: ${levels.filter((l) => l.par <= 14).length}`);

if (errors.length) {
  console.error(`\nFAILED with ${errors.length} error(s):`);
  errors.slice(0, 40).forEach((e) => console.error('  -', e));
  process.exit(1);
}
console.log('\nPASS — all 100 levels are unique, structurally valid, solvable and par-accurate.');
