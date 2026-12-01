/**
 * Block.js — immutable-ish description of one sliding piece plus helpers.
 *
 * A block occupies `length` cells, either horizontally (orientation "h")
 * or vertically (orientation "v"), anchored at (x, y) which is its
 * top-left cell. `x`/`y` are mutable during play.
 */

export const HORIZONTAL = 'h';
export const VERTICAL = 'v';

let autoId = 0;

export class Block {
  constructor({ id, x, y, length = 2, len, orientation = HORIZONTAL, target = false, tone = 0 }) {
    this.id = id ?? `b${++autoId}`;
    this.x = x;
    this.y = y;
    this.length = length ?? len ?? 2;
    this.orientation = orientation;
    this.target = Boolean(target);
    this.tone = tone;
  }

  get endX() { return this.orientation === HORIZONTAL ? this.x + this.length - 1 : this.x; }
  get endY() { return this.orientation === VERTICAL ? this.y + this.length - 1 : this.y; }
  get isHorizontal() { return this.orientation === HORIZONTAL; }
  get isVertical() { return this.orientation === VERTICAL; }

  cells() {
    const out = [];
    for (let i = 0; i < this.length; i += 1) {
      out.push(this.isHorizontal ? [this.x + i, this.y] : [this.x, this.y + i]);
    }
    return out;
  }

  contains(col, row) {
    if (this.isHorizontal) {
      return row === this.y && col >= this.x && col < this.x + this.length;
    }
    return col === this.x && row >= this.y && row < this.y + this.length;
  }

  clone() {
    return new Block({
      id: this.id,
      x: this.x,
      y: this.y,
      length: this.length,
      orientation: this.orientation,
      target: this.target,
      tone: this.tone,
    });
  }

  toJSON() {
    return {
      id: this.id,
      x: this.x,
      y: this.y,
      length: this.length,
      orientation: this.orientation,
      ...(this.target ? { target: true } : {}),
      tone: this.tone,
    };
  }

  static fromJSON(raw, index = 0) {
    return new Block({
      id: raw.id || `b${index}`,
      x: raw.x,
      y: raw.y,
      length: raw.length ?? raw.len ?? 2,
      orientation: raw.orientation ?? (raw.dir === 'v' ? VERTICAL : HORIZONTAL),
      target: raw.target,
      tone: raw.tone ?? index,
    });
  }
}

export function resetBlockIds() { autoId = 0; }
