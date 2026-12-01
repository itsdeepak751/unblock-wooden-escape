/**
 * Collision.js — pure geometry helpers. No rendering, no state mutation.
 */

/** Build a grid of block ids (or null) for occupancy checks. */
export function occupancyGrid(blocks, cols, rows) {
  const grid = new Array(cols * rows).fill(null);
  for (const block of blocks) {
    for (let i = 0; i < block.length; i += 1) {
      const x = block.orientation === 'h' ? block.x + i : block.x;
      const y = block.orientation === 'v' ? block.y + i : block.y;
      if (x >= 0 && x < cols && y >= 0 && y < rows) grid[y * cols + x] = block.id;
    }
  }
  return grid;
}

export function cellsInBounds(block, cols, rows) {
  if (block.isHorizontal) {
    return block.y >= 0 && block.y < rows && block.x >= 0 && block.x + block.length <= cols;
  }
  return block.x >= 0 && block.x < cols && block.y >= 0 && block.y + block.length <= rows;
}

export function overlaps(a, b) {
  const aw = a.orientation === 'h' ? a.length : 1;
  const ah = a.orientation === 'h' ? 1 : a.length;
  const bw = b.orientation === 'h' ? b.length : 1;
  const bh = b.orientation === 'h' ? 1 : b.length;
  return a.x < b.x + bw && b.x < a.x + aw && a.y < b.y + bh && b.y < a.y + ah;
}

export function boardIsFree(blocks, cols, rows) {
  const grid = new Array(cols * rows).fill(null);
  for (const block of blocks) {
    for (let i = 0; i < block.length; i += 1) {
      const x = block.orientation === 'h' ? block.x + i : block.x;
      const y = block.orientation === 'v' ? block.y + i : block.y;
      if (x < 0 || x >= cols || y < 0 || y >= rows) return false;
      if (grid[y * cols + x]) return false;
      grid[y * cols + x] = block.id;
    }
  }
  return true;
}
