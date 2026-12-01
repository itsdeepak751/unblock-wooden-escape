/**
 * BFS.js — shortest-path search over sliding-block state space.
 *
 * A *move* is one slide of one block, in one direction, by any number of
 * free cells. This matches how the player drags a piece. Both A* (default)
 * and plain BFS are supported; both return genuinely shortest solutions.
 *
 * State encoding: one character per block storing (y * cols + x). Only
 * positions change, so lengths/orientations are constant per block index.
 */

class MinHeap {
  constructor(compare) {
    this.items = [];
    this.compare = compare;
  }
  get size() { return this.items.length; }
  push(item) {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(a[i], a[parent]) >= 0) break;
      [a[i], a[parent]] = [a[parent], a[i]];
      i = parent;
    }
  }
  pop() {
    const a = this.items;
    if (a.length === 0) return null;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < a.length && this.compare(a[l], a[best]) < 0) best = l;
        if (r < a.length && this.compare(a[r], a[best]) < 0) best = r;
        if (best === i) break;
        [a[i], a[best]] = [a[best], a[i]];
        i = best;
      }
    }
    return top;
  }
}

export function encodePositions(positions) {
  let out = '';
  for (let i = 0; i < positions.length; i += 1) out += String.fromCharCode(48 + positions[i]);
  return out;
}

export function decodePositions(state, count) {
  const out = new Array(count);
  for (let i = 0; i < count; i += 1) out[i] = state.charCodeAt(i) - 48;
  return out;
}

function isSolved(positions, meta) {
  const t = meta.targetIndex;
  if (t < 0) return false;
  const pos = positions[t];
  const x = pos % meta.cols;
  const y = (pos - x) / meta.cols;
  const { side, row, col } = meta.exit;
  const block = meta.blocks[t];
  if (side === 'right') return block.orientation === 'h' && y === row && x + block.length === meta.cols;
  if (side === 'left') return block.orientation === 'h' && y === row && x === 0;
  if (side === 'bottom') return block.orientation === 'v' && x === col && y + block.length === meta.rows;
  return block.orientation === 'v' && x === col && y === 0;
}

function buildOccupancy(positions, meta, grid) {
  grid.fill(-1);
  for (let i = 0; i < meta.blocks.length; i += 1) {
    const b = meta.blocks[i];
    const pos = positions[i];
    const x = pos % meta.cols;
    const y = (pos - x) / meta.cols;
    if (b.orientation === 'h') {
      for (let k = 0; k < b.length; k += 1) grid[y * meta.cols + x + k] = i;
    } else {
      for (let k = 0; k < b.length; k += 1) grid[(y + k) * meta.cols + x] = i;
    }
  }
}

function blockedCount(positions, meta, grid) {
  const t = meta.targetIndex;
  if (t < 0) return 0;
  buildOccupancy(positions, meta, grid);
  const pos = positions[t];
  const x = pos % meta.cols;
  const y = (pos - x) / meta.cols;
  const seen = new Set();
  const { side, row, col } = meta.exit;
  if (side === 'right') {
    for (let cx = x + meta.blocks[t].length; cx < meta.cols; cx += 1) {
      const v = grid[y * meta.cols + cx];
      if (v >= 0 && v !== t) seen.add(v);
    }
  } else if (side === 'left') {
    for (let cx = 0; cx < x; cx += 1) {
      const v = grid[y * meta.cols + cx];
      if (v >= 0 && v !== t) seen.add(v);
    }
  } else if (side === 'bottom') {
    for (let cy = y + meta.blocks[t].length; cy < meta.rows; cy += 1) {
      const v = grid[cy * meta.cols + x];
      if (v >= 0 && v !== t) seen.add(v);
    }
  } else {
    for (let cy = 0; cy < y; cy += 1) {
      const v = grid[cy * meta.cols + x];
      if (v >= 0 && v !== t) seen.add(v);
    }
  }
  return seen.size;
}

export function buildMeta(level) {
  return {
    cols: level.cols,
    rows: level.rows,
    exit: level.exit,
    blocks: level.blocks.map((b) => ({ length: b.length, orientation: b.orientation, x: b.x, y: b.y, target: b.target })),
    targetIndex: level.blocks.findIndex((b) => b.target),
  };
}

function initialPositions(meta) {
  return meta.blocks.map((b) => b.y * meta.cols + b.x);
}

/** Generate neighbours: every (block, delta) one-slide move. */
function neighbours(positions, meta, grid) {
  buildOccupancy(positions, meta, grid);
  const { cols, rows } = meta;
  const out = [];
  for (let i = 0; i < meta.blocks.length; i += 1) {
    const b = meta.blocks[i];
    const pos = positions[i];
    const x = pos % cols;
    const y = (pos - x) / cols;
    if (b.orientation === 'h') {
      for (let d = -1; x + d >= 0; d -= 1) {
        if (grid[y * cols + x + d] !== -1) break;
        out.push([i, d]);
      }
      for (let d = 1; x + b.length - 1 + d < cols; d += 1) {
        if (grid[y * cols + x + b.length - 1 + d] !== -1) break;
        out.push([i, d]);
      }
    } else {
      for (let d = -1; y + d >= 0; d -= 1) {
        if (grid[(y + d) * cols + x] !== -1) break;
        out.push([i, d]);
      }
      for (let d = 1; y + b.length - 1 + d < rows; d += 1) {
        if (grid[(y + b.length - 1 + d) * cols + x] !== -1) break;
        out.push([i, d]);
      }
    }
  }
  return out;
}

function applyMove(positions, meta, move) {
  const [index, delta] = move;
  const next = positions.slice();
  next[index] += meta.blocks[index].orientation === 'h' ? delta : delta * meta.cols;
  return next;
}

function reconstruct(parent, key, meta) {
  const moves = [];
  let cursor = key;
  let guard = 0;
  while (parent.has(cursor) && guard < 10000) {
    const { prev, move } = parent.get(cursor);
    const [index, delta] = move;
    const b = meta.blocks[index];
    const orientation = b.orientation;
    moves.push({
      blockId: index,
      index,
      delta,
      orientation,
      direction: orientation === 'h' ? (delta > 0 ? 'right' : 'left') : (delta > 0 ? 'down' : 'up'),
      distance: Math.abs(delta),
    });
    cursor = prev;
    guard += 1;
  }
  moves.reverse();
  return moves;
}

/**
 * Solve a puzzle.
 * @param {object} level normalized level (blocks array)
 * @param {object} options { algorithm:'astar'|'bfs', maxNodes, maxMoves }
 */
export function search(level, options = {}) {
  const started = Date.now();
  const meta = buildMeta(level);
  const algorithm = options.algorithm === 'bfs' ? 'bfs' : 'astar';
  const maxNodes = options.maxNodes ?? 400000;
  const maxMoves = options.maxMoves ?? 80;

  if (meta.targetIndex < 0) {
    return { solvable: false, complete: true, par: null, moves: [], explored: 0, elapsedMs: 0, reason: 'missing-target' };
  }

  const start = initialPositions(meta);
  const startKey = encodePositions(start);
  const grid = new Int16Array(meta.cols * meta.rows);

  if (isSolved(start, meta)) {
    return { solvable: true, complete: true, par: 0, moves: [], explored: 0, elapsedMs: Date.now() - started };
  }

  const h0 = algorithm === 'astar' ? blockedCount(start, meta, grid) : 0;
  const open = new MinHeap((a, b) => (a.f - b.f) || (a.h - b.h) || (b.g - a.g));
  const bestG = new Map([[startKey, 0]]);
  const parent = new Map();
  const closed = new Set();
  open.push({ key: startKey, pos: start, g: 0, h: h0, f: h0 });
  let explored = 0;
  let limitReached = false;

  while (open.size > 0) {
    const node = open.pop();
    if (closed.has(node.key)) continue;
    closed.add(node.key);
    explored += 1;

    if (explored > maxNodes) { limitReached = true; break; }
    if (isSolved(node.pos, meta)) {
      return {
        solvable: true,
        complete: true,
        par: node.g,
        moves: reconstruct(parent, node.key, meta),
        explored,
        elapsedMs: Date.now() - started,
        algorithm,
      };
    }
    if (node.g >= maxMoves) continue;

    for (const mv of neighbours(node.pos, meta, grid)) {
      const nextPos = applyMove(node.pos, meta, mv);
      const nextKey = encodePositions(nextPos);
      if (closed.has(nextKey)) continue;
      const g = node.g + 1;
      const prevBest = bestG.get(nextKey);
      if (prevBest !== undefined && prevBest <= g) continue;
      bestG.set(nextKey, g);
      const h = algorithm === 'astar' ? blockedCount(nextPos, meta, grid) : 0;
      open.push({ key: nextKey, pos: nextPos, g, h, f: g + h });
      parent.set(nextKey, { prev: node.key, move: mv });
    }
  }

  return {
    solvable: false,
    complete: !limitReached,
    par: null,
    moves: [],
    explored,
    elapsedMs: Date.now() - started,
    limitReached,
    algorithm,
  };
}

export function solveBFS(level, options = {}) {
  return search(level, { ...options, algorithm: 'bfs' });
}

/**
 * Explore every state reachable from a SOLVED position and bucket states by
 * their exact distance from the goal. Used by the level generator to pick
 * provably optimal puzzles at a desired difficulty (par = distance).
 *
 * @returns {{buckets: Map<number,string[]>, maxDistance:number, explored:number, complete:boolean}|null}
 */
export function exploreComponent(level, options = {}) {
  const meta = buildMeta(level);
  const maxNodes = options.maxNodes ?? 30000;
  const maxDistance = options.maxDistance ?? 64;
  if (meta.targetIndex < 0) return null;
  const start = initialPositions(meta);
  const startKey = encodePositions(start);
  if (!isSolved(start, meta)) return null;

  const grid = new Int16Array(meta.cols * meta.rows);
  const total = meta.cols * meta.rows;

  // ---------------------------------------------------------------------
  // Phase A: discover every solved state reachable through unsolved states.
  // Solved states are terminal, so we record them but never expand them.
  // ---------------------------------------------------------------------
  const seen = new Set([startKey]);
  const queue = [startKey];
  let head = 0;
  const solvedKeys = new Set([startKey]);
  let explored = 0;
  while (head < queue.length && explored < maxNodes) {
    const key = queue[head];
    head += 1;
    explored += 1;
    const pos = decodePositions(key, meta.blocks.length);
    for (const mv of neighbours(pos, meta, grid)) {
      const nextPos = applyMove(pos, meta, mv);
      const nextKey = encodePositions(nextPos);
      if (seen.has(nextKey)) continue;
      seen.add(nextKey);
      if (isSolved(nextPos, meta)) {
        solvedKeys.add(nextKey);
      } else {
        queue.push(nextKey);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Phase B: multi-source BFS from every solved state. Resulting distances
  // are exactly the minimum slides needed to win from each state.
  // ---------------------------------------------------------------------
  const dist = new Map();
  const buckets = new Map();
  const frontier = [];
  for (const key of solvedKeys) {
    dist.set(key, 0);
    frontier.push(key);
  }
  let qh = 0;
  let qd = 0; // distance of current layer is tracked via dist map
  let maxDist = 0;
  let complete = true;
  let phaseNodes = 0;
  while (qh < frontier.length) {
    const key = frontier[qh];
    qh += 1;
    const d = dist.get(key);
    phaseNodes += 1;
    if (phaseNodes + explored > maxNodes) { complete = false; break; }
    if (d > 0) {
      if (!buckets.has(d)) buckets.set(d, []);
      buckets.get(d).push(key);
      if (d > maxDist) maxDist = d;
    }
    if (d >= maxDistance) continue;
    const pos = decodePositions(key, meta.blocks.length);
    for (const mv of neighbours(pos, meta, grid)) {
      const nextPos = applyMove(pos, meta, mv);
      const nextKey = encodePositions(nextPos);
      if (dist.has(nextKey)) continue;
      const nd = d + 1;
      dist.set(nextKey, nd);
      frontier.push(nextKey);
      qd = Math.max(qd, nd);
    }
  }
  void qd;

  return { meta, buckets, maxDistance: maxDist, explored: explored + phaseNodes, complete };
}

/** Rebuild a normalized level from an encoded component state. */
export function levelFromState(level, meta, state) {
  const positions = decodePositions(state, meta.blocks.length);
  return {
    cols: meta.cols,
    rows: meta.rows,
    exit: meta.exit,
    blocks: meta.blocks.map((b, i) => {
      const x = positions[i] % meta.cols;
      const y = (positions[i] - x) / meta.cols;
      return {
        id: i,
        x,
        y,
        length: b.length,
        orientation: b.orientation,
        target: b.target,
      };
    }),
  };
}


export function solve(level, options = {}) {
  return search(level, { ...options, algorithm: 'astar' });
}
