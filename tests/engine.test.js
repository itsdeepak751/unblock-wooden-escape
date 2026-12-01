import { describe, it, expect, beforeEach } from 'vitest';
import { GameEngine } from '../src/game/GameEngine.js';
import { slideRange } from '../src/game/Movement.js';
import { normalizeLevel, validateBoard, boardSignature, exitPathClear } from '../src/game/Board.js';

function tinyLevel(overrides = {}) {
  return {
    id: 1,
    name: 'Tiny',
    cols: 6,
    rows: 6,
    exit: { side: 'right', row: 2 },
    par: 2,
    blocks: [
      { id: 't', x: 0, y: 2, length: 2, orientation: 'h', target: true },
      { id: 'a', x: 4, y: 1, length: 2, orientation: 'v' },
    ],
    ...overrides,
  };
}

describe('GameEngine', () => {
  let engine;

  beforeEach(() => {
    engine = new GameEngine(tinyLevel());
  });

  it('normalizes level data and keeps blocks independent from the definition', () => {
    expect(engine.cols).toBe(6);
    expect(engine.exit).toEqual({ side: 'right', row: 2 });
    expect(engine.blocks).toHaveLength(2);
    expect(engine.getTarget().id).toBe('t');
    engine.blocks[0].x = 3;
    expect(engine.level.blocks[0].x).toBe(0);
    engine.reset();
    expect(engine.blocks[0].x).toBe(0);
  });

  it('reports legal slide ranges in both directions', () => {
    const target = engine.getBlock('t');
    const range = slideRange(target, engine.blocks, 6, 6);
    expect(range).toEqual({ min: 0, max: 2, axis: 'x' });
    engine.getBlock('a').y = 4;
    expect(slideRange(engine.getBlock('t'), engine.blocks, 6, 6).max).toBe(4);
  });

  it('slides any legal distance as one move and detects the solved state', () => {
    expect(engine.canMove('t', 1)).toBe(true);
    expect(engine.canMove('t', 3)).toBe(false);
    expect(engine.move('a', -1)).not.toBeNull();
    const move = engine.move('t', 4);
    expect(move).toMatchObject({ blockId: 't', delta: 4, axis: 'x' });
    expect(engine.moveCount).toBe(2);
    expect(engine.getBlock('t').x).toBe(4);
    expect(engine.isSolved()).toBe(true);
  });

  it('rejects illegal moves without changing state', () => {
    expect(engine.move('a', 10)).toBeNull();
    expect(engine.move('t', 3)).toBeNull();
    expect(engine.move('t', -1)).toBeNull();
    expect(engine.move('nope', 1)).toBeNull();
    expect(engine.move('t', 0)).toBeNull();
    expect(engine.moveCount).toBe(0);
    expect(engine.canUndo).toBe(false);
  });

  it('undoes and redoes moves including the solved flag', () => {
    engine.move('a', -1);
    engine.move('t', 2);
    engine.move('t', 2);
    expect(engine.getBlock('t').x).toBe(4);
    expect(engine.isSolved()).toBe(true);
    expect(engine.undo()).toBeTruthy();
    expect(engine.getBlock('t').x).toBe(2);
    expect(engine.isSolved()).toBe(false);
    expect(engine.canRedo).toBe(true);
    expect(engine.redo()).toBeTruthy();
    expect(engine.getBlock('t').x).toBe(4);
    expect(engine.isSolved()).toBe(true);
    expect(engine.moveCount).toBe(3);
  });

  it('clears redo history when a new move is made', () => {
    engine.move('a', -1);
    engine.undo();
    expect(engine.canRedo).toBe(true);
    engine.move('t', 1);
    expect(engine.canRedo).toBe(false);
    expect(engine.history).toHaveLength(1);
  });

  it('resets back to the pristine board', () => {
    engine.move('a', -1);
    engine.move('t', 4);
    engine.reset();
    expect(engine.moveCount).toBe(0);
    expect(engine.getBlock('t').x).toBe(0);
    expect(engine.canUndo).toBe(false);
    expect(engine.isSolved()).toBe(false);
  });

  it('exposes a compact snapshot in block order', () => {
    const snap = engine.snapshot();
    expect(snap).toEqual([
      { id: 't', x: 0, y: 2, length: 2, orientation: 'h', target: true },
      { id: 'a', x: 4, y: 1, length: 2, orientation: 'v', target: false },
    ]);
  });

  it('supports a left exit', () => {
    const level = tinyLevel({ exit: { side: 'left', row: 4 }, par: 1 });
    level.blocks = [
      { id: 't', x: 4, y: 4, length: 2, orientation: 'h', target: true },
      { id: 'a', x: 1, y: 1, length: 2, orientation: 'v' },
    ];
    const e = new GameEngine(level);
    expect(e.isSolved()).toBe(false);
    e.move('t', -4);
    expect(e.isSolved()).toBe(true);
  });

  it('supports top and bottom exits for vertical targets', () => {
    const top = new GameEngine(tinyLevel({
      exit: { side: 'top', col: 3 },
      blocks: [
        { id: 't', x: 3, y: 3, length: 2, orientation: 'v', target: true },
        { id: 'a', x: 0, y: 0, length: 2, orientation: 'h' },
      ],
    }));
    expect(top.isSolved()).toBe(false);
    top.move('t', -3);
    expect(top.isSolved()).toBe(true);

    const bottom = new GameEngine(tinyLevel({
      exit: { side: 'bottom', col: 3 },
      blocks: [
        { id: 't', x: 3, y: 0, length: 2, orientation: 'v', target: true },
        { id: 'a', x: 0, y: 0, length: 2, orientation: 'h' },
      ],
    }));
    expect(bottom.isSolved()).toBe(false);
    bottom.move('t', 4);
    expect(bottom.isSolved()).toBe(true);
  });
});

describe('Board utilities', () => {
  it('validates a correct board', () => {
    expect(validateBoard(tinyLevel())).toEqual([]);
  });

  it('rejects overlapping blocks, missing targets and a clear exit path', () => {
    const overlap = tinyLevel();
    overlap.blocks[1] = { id: 'a', x: 1, y: 2, length: 2, orientation: 'v' };
    expect(validateBoard(overlap).some((e) => /overlap/i.test(e))).toBe(true);

    const missing = tinyLevel();
    missing.blocks[0].target = false;
    missing.blocks.push({ id: 't2', x: 4, y: 4, length: 2, orientation: 'v', target: false });
    expect(validateBoard(missing).some((e) => /exactly one target/i.test(e))).toBe(true);

    const clear = tinyLevel({ blocks: [{ id: 't', x: 4, y: 2, length: 2, orientation: 'h', target: true }] });
    expect(validateBoard(clear).some((e) => /already has a clear path/i.test(e))).toBe(true);
  });

  it('rejects a target off the exit row', () => {
    const bad = tinyLevel();
    bad.blocks[0].y = 3;
    expect(validateBoard(bad).some((e) => /exit row/i.test(e))).toBe(true);
  });

  it('detects blocked exit paths', () => {
    const level = normalizeLevel(tinyLevel());
    expect(exitPathClear(level)).toBe(false);
    const open = normalizeLevel(tinyLevel({
      blocks: [{ id: 't', x: 0, y: 2, length: 2, orientation: 'h', target: true }],
    }));
    expect(exitPathClear(open)).toBe(true);
  });

  it('ignores block order and ids in the signature', () => {
    const a = tinyLevel();
    const b = { ...a, blocks: [{ ...a.blocks[1], id: 'other' }, { ...a.blocks[0], id: 'gold' }] };
    expect(boardSignature(a)).toBe(boardSignature(b));
  });
});
