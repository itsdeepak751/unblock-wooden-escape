import { normalizeLevel } from './Board.js';
import { slideRange } from './Movement.js';
import { resetBlockIds } from './Block.js';

/**
 * GameEngine — authoritative, render-free game state.
 * Every mutation validates first; history powers undo/redo.
 */

export class GameEngine {
  constructor(levelDefinition) {
    this.level = normalizeLevel(levelDefinition);
    this.cols = this.level.cols;
    this.rows = this.level.rows;
    this.exit = this.level.exit;
    this.par = this.level.par;
    this.reset();
  }

  reset() {
    resetBlockIds();
    this.blocks = this.level.blocks.map((b) => b.clone());
    this.history = [];
    this.redoStack = [];
    this.moveCount = 0;
    this.totalMoves = 0;
    this.startedAt = null;
    this.solved = false;
  }

  getBlock(id) { return this.blocks.find((b) => b.id === id) || null; }
  getTarget() { return this.blocks.find((b) => b.target) || null; }

  legalRange(blockId) {
    const block = this.getBlock(blockId);
    if (!block) return null;
    return slideRange(block, this.blocks, this.cols, this.rows);
  }

  canMove(blockId, delta) {
    if (this.solved || !Number.isInteger(delta) || delta === 0) return false;
    const range = this.legalRange(blockId);
    return Boolean(range) && delta >= range.min && delta <= range.max;
  }

  /**
   * Slide a block by `delta` cells. Returns the move record, or null when illegal.
   * A move is one slide of any distance (par is measured in slides).
   */
  move(blockId, delta) {
    if (!this.canMove(blockId, delta)) return null;
    const block = this.getBlock(blockId);
    const move = {
      blockId,
      delta,
      axis: block.isHorizontal ? 'x' : 'y',
      before: { x: block.x, y: block.y },
      after: block.isHorizontal ? { x: block.x + delta, y: block.y } : { x: block.x, y: block.y + delta },
    };
    if (block.isHorizontal) block.x += delta; else block.y += delta;
    this.history.push(move);
    this.redoStack = [];
    this.moveCount += 1;
    this.totalMoves += 1;
    if (!this.startedAt) this.startedAt = Date.now();
    this.solved = this.isSolved();
    return move;
  }

  undo() {
    const move = this.history.pop();
    if (!move) return null;
    const block = this.getBlock(move.blockId);
    block.x = move.before.x;
    block.y = move.before.y;
    this.moveCount = Math.max(0, this.moveCount - 1);
    this.redoStack.push(move);
    this.solved = this.isSolved();
    return move;
  }

  redo() {
    const move = this.redoStack.pop();
    if (!move) return null;
    const block = this.getBlock(move.blockId);
    block.x = move.after.x;
    block.y = move.after.y;
    this.history.push(move);
    this.moveCount += 1;
    this.totalMoves += 1;
    this.solved = this.isSolved();
    return move;
  }

  get canUndo() { return this.history.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  isSolved() {
    const target = this.getTarget();
    if (!target) return false;
    const { side } = this.exit;
    if (side === 'right') return target.isHorizontal && target.x + target.length === this.cols && target.y === this.exit.row;
    if (side === 'left') return target.isHorizontal && target.x === 0 && target.y === this.exit.row;
    if (side === 'bottom') return target.isVertical && target.y + target.length === this.rows && target.x === this.exit.col;
    return target.isVertical && target.y === 0 && target.x === this.exit.col;
  }

  /** Compact state used by the solver/hint system. */
  snapshot() {
    return this.blocks.map((b) => ({ id: b.id, x: b.x, y: b.y, length: b.length, orientation: b.orientation, target: b.target }));
  }

  /** Move list in the normalized level (used by solver). */
  static levelState(level) {
    return level.blocks.map((b) => ({ x: b.x, y: b.y, length: b.length, orientation: b.orientation, target: b.target }));
  }

  get moveLabel() {
    return `${this.moveCount} ${this.moveCount === 1 ? 'move' : 'moves'}`;
  }
}
