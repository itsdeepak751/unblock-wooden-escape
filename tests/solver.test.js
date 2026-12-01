import { describe, it, expect } from 'vitest';
import { solveLevel, hintForState, hintFromSolution } from '../src/solver/Solver.js';
import { GameEngine } from '../src/game/GameEngine.js';
import { CAMPAIGN } from '../src/levels/index.js';

const STARTER = {
  cols: 6,
  rows: 6,
  exit: { side: 'right', row: 2 },
  par: 4,
  blocks: [
    { id: 'b0', x: 0, y: 2, length: 2, orientation: 'h', target: true },
    { id: 'b1', x: 2, y: 1, length: 2, orientation: 'v' },
    { id: 'b2', x: 4, y: 0, length: 3, orientation: 'v' },
    { id: 'b3', x: 3, y: 4, length: 2, orientation: 'h' },
  ],
};

const UNSOLVABLE = {
  cols: 6,
  rows: 6,
  exit: { side: 'right', row: 2 },
  blocks: [
    { id: 't', x: 0, y: 2, length: 2, orientation: 'h', target: true },
    { id: 'a', x: 2, y: 2, length: 2, orientation: 'h' },
  ],
};

describe('Solver', () => {
  it('computes the exact par of the editor starter board', () => {
    const result = solveLevel(STARTER);
    expect(result.solvable).toBe(true);
    expect(result.par).toBe(4);
    expect(result.moves).toHaveLength(4);
    expect(result.complete).toBe(true);
  });

  it('proves a permanently blocked exit is unsolvable', () => {
    const result = solveLevel(UNSOLVABLE, { maxNodes: 50000 });
    expect(result.solvable).toBe(false);
    expect(result.par).toBeNull();
  });

  it('reports missing targets instead of throwing', () => {
    const result = solveLevel({ cols: 6, rows: 6, exit: { side: 'right', row: 2 }, blocks: [] });
    expect(result.solvable).toBe(false);
    expect(result.reason).toBe('missing-target');
  });

  it('returns a legal first hint for the pristine board', () => {
    const result = solveLevel(STARTER);
    const hint = hintFromSolution(STARTER, result);
    expect(hint).toMatchObject({ blockId: 'b3', delta: -3, direction: 'left' });
    const engine = new GameEngine(STARTER);
    expect(engine.canMove(hint.blockId, hint.delta)).toBe(true);
  });

  it('hints from a mid-game snapshot rather than the initial board', () => {
    const engine = new GameEngine(STARTER);
    const first = solveLevel(STARTER).moves[0];
    engine.move(engine.blocks[first.index].id, first.delta);
    const { result, hint } = hintForState(STARTER, engine.snapshot());
    expect(result.solvable).toBe(true);
    expect(result.par).toBe(3);
    expect(hint).toBeTruthy();
    expect(engine.canMove(hint.blockId, hint.delta)).toBe(true);
    const engine2 = new GameEngine(STARTER);
    engine2.move(engine.blocks[first.index].id, first.delta);
    expect(engine2.move(hint.blockId, hint.delta)).toBeTruthy();
    expect(hintForState(STARTER, engine2.snapshot()).result.par).toBe(2);
  });

  it('solves every campaign level at its declared par and replays the solution', () => {
    for (const level of CAMPAIGN) {
      const result = solveLevel(level, { maxNodes: 500000, maxMoves: 80 });
      expect(result.solvable, `level ${level.id} should be solvable`).toBe(true);
      expect(result.par, `level ${level.id} par`).toBe(level.par);

      const engine = new GameEngine(level);
      for (const move of result.moves) {
        const block = engine.blocks[move.index];
        expect(block, `level ${level.id} move index ${move.index}`).toBeTruthy();
        expect(engine.move(block.id, move.delta), `level ${level.id} replay`).toBeTruthy();
      }
      expect(engine.isSolved(), `level ${level.id} solved by replay`).toBe(true);
      expect(engine.moveCount).toBe(level.par);
    }
  }, 120000);
});
