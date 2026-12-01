import { HORIZONTAL } from './Block.js';

/**
 * Movement.js — legal range calculation for a single block.
 * Cells occupied by the block itself are ignored.
 */

export function slideRange(block, blocks, cols, rows) {
  const occupied = new Set();
  for (const other of blocks) {
    if (other.id === block.id) continue;
    // Support both Block instances and plain block snapshots: don't rely on
    // the cells() method, because the view renders shallow copies.
    for (let i = 0; i < other.length; i += 1) {
      const x = other.orientation === HORIZONTAL ? other.x + i : other.x;
      const y = other.orientation === HORIZONTAL ? other.y : other.y + i;
      occupied.add(y * cols + x);
    }
  }
  if (block.orientation === HORIZONTAL) {
    let min = -block.x || 0;
    for (let d = 1; block.x - d >= 0; d += 1) {
      if (occupied.has(block.y * cols + (block.x - d))) { min = -(d - 1); break; }
      min = -d;
    }
    let max = cols - (block.x + block.length);
    for (let d = 1; block.x + block.length - 1 + d < cols; d += 1) {
      if (occupied.has(block.y * cols + (block.x + block.length - 1 + d))) { max = d - 1; break; }
      max = d;
    }
    return { min, max, axis: 'x' };
  }
  let min = -block.y || 0;
  for (let d = 1; block.y - d >= 0; d += 1) {
    if (occupied.has((block.y - d) * cols + block.x)) { min = -(d - 1); break; }
    min = -d;
  }
  let max = rows - (block.y + block.length);
  for (let d = 1; block.y + block.length - 1 + d < rows; d += 1) {
    if (occupied.has((block.y + block.length - 1 + d) * cols + block.x)) { max = d - 1; break; }
    max = d;
  }
  return { min, max, axis: 'y' };
}
