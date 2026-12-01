import { normalizeLevel } from '../game/Board.js';
import { search } from './BFS.js';

/**
 * Solver.js — public facade used by hints, the level validator and the editor.
 */

export function solveLevel(level, options = {}) {
  const normalized = normalizeLevel(level);
  return search(normalized, options);
}

/** Convert a solver move (block index) into an engine-independent hint. */
export function hintFromSolution(level, solution) {
  if (!solution?.solvable || !solution.moves.length) return null;
  const first = solution.moves[0];
  const block = level.blocks[first.index];
  if (!block) return null;
  return {
    blockId: block.id ?? `b${first.index}`,
    index: first.index,
    delta: first.delta,
    direction: first.direction,
    orientation: first.orientation,
    movesLeft: solution.par,
    solution: solution.moves,
  };
}

/**
 * Hint for the *current* board state (not the pristine level).
 * `snapshot` must be an array of {x, y, ...} in engine order.
 */
export function hintForState(level, snapshot, options = {}) {
  const current = {
    ...normalizeLevel(level),
    blocks: snapshot.map((b, i) => ({ ...b, id: b.id ?? `b${i}` })),
  };
  const result = search(current, options);
  return { result, hint: hintFromSolution(current, result) };
}
