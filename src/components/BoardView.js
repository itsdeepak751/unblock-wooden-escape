import { normalizeLevel } from '../game/Board.js';
import { slideRange } from '../game/Movement.js';
import { icon } from '../utils/dom.js';

/**
 * BoardView — rendering + input only. It never owns game rules; it asks the
 * level geometry for move ranges and reports committed slides to the parent.
 */

/** Row for left/right exits, column for top/bottom exits. */
function exitIndex(level) {
  return level.exit.side === 'left' || level.exit.side === 'right' ? level.exit.row : level.exit.col;
}

export class BoardView {
  constructor(level, options = {}) {
    this.level = normalizeLevel(level);
    this.cols = this.level.cols;
    this.rows = this.level.rows;
    this.blocks = (options.blocks || this.level.blocks).map((b) => ({ ...b }));
    this.interactive = options.interactive !== false;
    this.selectable = options.selectable !== false;
    this.onMove = options.onMove || (() => {});
    this.onSelect = options.onSelect || (() => {});
    this.onCellPointer = options.onCellPointer || null;
    this.reducedMotion = Boolean(options.reducedMotion);
    this.selectedId = null;
    this.locked = false;
    this.drag = null;
    this.blockEls = new Map();
    this.hintEl = null;
    this.build();
  }

  build() {
    const { cols, rows, level } = this;
    const side = level.exit.side;
    const wrap = document.createElement('div');
    wrap.className = `board-wrap board-wrap--${side}`;

    const board = document.createElement('div');
    board.className = 'board';
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--rows', rows);
    board.style.setProperty('--exit-index', exitIndex(level));
    board.style.setProperty('--exit-span', side === 'left' || side === 'right' ? rows : cols);

    const inner = document.createElement('div');
    inner.className = 'board__inner';

    const cells = document.createElement('div');
    cells.className = 'board__cells';
    for (let i = 0; i < cols * rows; i += 1) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      cells.appendChild(cell);
    }

    const blocksLayer = document.createElement('div');
    blocksLayer.className = 'board__blocks';

    const exitGap = document.createElement('div');
    exitGap.className = 'board__exit-gap';

    inner.append(cells, blocksLayer, exitGap);

    const flap = document.createElement('div');
    flap.className = `exit-flap exit-flap--${side}`;
    flap.setAttribute('aria-hidden', 'true');
    const flapIcon = side === 'left' ? 'back' : side === 'bottom' ? 'down' : 'right';
    flap.innerHTML = `${icon(flapIcon)}<span class="exit-flap__label">Exit</span>`;

    board.append(inner, flap);
    wrap.append(board);

    this.el = wrap;
    this.boardEl = board;
    this.innerEl = inner;
    this.blocksLayer = blocksLayer;

    inner.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.block')) return;
      if (this.onCellPointer) {
        const rect = inner.getBoundingClientRect();
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * cols);
        const y = Math.floor(((event.clientY - rect.top) / rect.height) * rows);
        if (x >= 0 && x < cols && y >= 0 && y < rows) this.onCellPointer({ x, y, event });
      } else if (this.selectable) {
        this.select(null);
      }
    });

    this.renderBlocks();
    this.updateAriaLabels();
  }

  renderBlocks() {
    this.blocksLayer.innerHTML = '';
    this.blockEls.clear();
    for (const block of this.blocks) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'block';
      el.dataset.id = block.id;
      el.dataset.tone = block.tone ?? 0;
      if (block.target) el.classList.add('block--target');
      el.classList.add(`tone-${(block.tone ?? 0) % 8}`);
      el.innerHTML = '<span class="block__body"></span>';
      el.setAttribute('aria-pressed', 'false');
      this.positionBlock(el, block);
      if (this.interactive || this.selectable) {
        el.tabIndex = 0;
        el.addEventListener('keydown', (e) => this.onKeyDown(e, block.id));
        el.addEventListener('pointerdown', (e) => this.onPointerDown(e, block.id));
        el.addEventListener('click', (e) => {
          if (this.suppressClick) { this.suppressClick = false; return; }
          e.preventDefault();
          // Force the callback even when the block is already selected (the
          // editor's erase/target tools act on repeat taps).
          this.select(block.id, { force: true });
        });
      } else {
        el.tabIndex = -1;
      }
      this.blocksLayer.appendChild(el);
      this.blockEls.set(block.id, el);
    }
  }

  positionBlock(el, block) {
    const horizontal = block.orientation === 'h';
    const widthCells = horizontal ? block.length : 1;
    const heightCells = horizontal ? 1 : block.length;
    el.style.left = `${(block.x / this.cols) * 100}%`;
    el.style.top = `${(block.y / this.rows) * 100}%`;
    el.style.width = `${(widthCells / this.cols) * 100}%`;
    el.style.height = `${(heightCells / this.rows) * 100}%`;
  }

  updateAriaLabels() {
    for (const block of this.blocks) {
      const el = this.blockEls.get(block.id);
      if (!el) continue;
      const kind = block.target ? 'Golden target block' : 'Wooden block';
      const axis = block.orientation === 'h' ? 'horizontal' : 'vertical';
      el.setAttribute('aria-label', `${kind}, ${axis}, ${block.length} cells, row ${block.y + 1}, column ${block.x + 1}. Use arrow keys to slide.`);
    }
  }

  sync(blocks, { animate = true, keepFocus = true } = {}) {
    this.blocks = blocks.map((b) => ({ ...b }));
    if (this.blockEls.size !== this.blocks.length) {
      this.renderBlocks();
      this.updateAriaLabels();
      return;
    }
    for (const block of this.blocks) {
      const el = this.blockEls.get(block.id);
      if (!el) continue;
      if (!animate) el.style.transition = 'none';
      el.style.transform = '';
      this.positionBlock(el, block);
      if (!animate) {
        void el.offsetWidth;
        el.style.transition = '';
      }
    }
    this.updateAriaLabels();
    if (!keepFocus && document.activeElement?.classList?.contains('block')) document.activeElement.blur();
  }

  getBlockEl(id) { return this.blockEls.get(id) || null; }

  getBlock(id) { return this.blocks.find((b) => b.id === id) || null; }

  select(id, { force = false } = {}) {
    if (this.selectedId === id && !force) return;
    if (id != null && !this.getBlock(id)) return;
    for (const [blockId, el] of this.blockEls) {
      const on = blockId === id;
      el.classList.toggle('is-selected', on);
      el.setAttribute('aria-pressed', String(on));
    }
    this.selectedId = id;
    this.onSelect(id);
  }

  setLocked(locked) {
    this.locked = locked;
    this.boardEl.classList.toggle('board--locked', locked);
    if (locked) this.clearHint();
  }

  /** Clear win/exit/error visuals so the same view can render a fresh attempt. */
  resetVisual() {
    this.el.classList.remove('is-won');
    this.boardEl.classList.remove('board--solved', 'board--locked');
    this.clearHint();
    this.blocksLayer.querySelectorAll('.hint-arrow').forEach((arrow) => arrow.remove());
    for (const el of this.blockEls.values()) {
      el.classList.remove('is-exiting', 'is-snapping', 'is-blocked', 'is-hint', 'is-dragging', 'is-selected');
      el.style.transform = '';
      el.style.opacity = '';
      el.setAttribute('aria-pressed', 'false');
    }
    this.selectedId = null;
    this.locked = false;
    this.drag = null;
  }

  setInteractive(interactive) {
    this.interactive = interactive;
    this.setLocked(!interactive);
  }

  onPointerDown(event, id) {
    if (!this.interactive || this.locked || event.button > 0) return;
    const block = this.getBlock(id);
    if (!block) return;
    event.preventDefault();
    event.stopPropagation();
    this.select(id);
    const el = this.blockEls.get(id);
    const range = slideRange(block, this.blocks, this.cols, this.rows);
    if (range.min === 0 && range.max === 0) {
      this.flashInvalid(id);
      return;
    }
    const rect = this.innerEl.getBoundingClientRect();
    const cellW = rect.width / this.cols;
    const cellH = rect.height / this.rows;
    this.drag = {
      id,
      startX: event.clientX,
      startY: event.clientY,
      cellW,
      cellH,
      range,
      axis: block.orientation === 'h' ? 'x' : 'y',
      moved: false,
      pointerId: event.pointerId,
    };
    el.classList.add('is-dragging');
    el.setPointerCapture?.(event.pointerId);
    const move = (e) => this.onPointerMove(e);
    const up = (e) => this.onPointerUp(e);
    const cancel = () => this.onPointerCancel();
    this._moveHandler = move;
    this._upHandler = up;
    this._cancelHandler = cancel;
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', up, { once: true });
  }

  onPointerMove(event) {
    const drag = this.drag;
    if (!drag) return;
    event.preventDefault();
    const el = this.blockEls.get(drag.id);
    const raw = drag.axis === 'x'
      ? (event.clientX - drag.startX) / drag.cellW
      : (event.clientY - drag.startY) / drag.cellH;
    const clamped = Math.max(drag.range.min, Math.min(drag.range.max, raw));
    drag.offset = clamped;
    drag.moved = drag.moved || Math.abs(raw) > 0.08;
    const dx = drag.axis === 'x' ? clamped * drag.cellW : 0;
    const dy = drag.axis === 'y' ? clamped * drag.cellH : 0;
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
    this.lastDragOffset = { raw, clamped, min: drag.range.min, max: drag.range.max };
  }

  onPointerUp(event) {
    const drag = this.drag;
    if (!drag) return;
    const el = this.blockEls.get(drag.id);
    if (el) {
      el.removeEventListener('pointermove', this._moveHandler);
      el.removeEventListener('pointerup', this._upHandler);
      el.removeEventListener('pointercancel', this._cancelHandler);
      if (el.hasPointerCapture?.(drag.pointerId)) el.releasePointerCapture(drag.pointerId);
    }
    const raw = drag.offset || 0;
    const delta = Math.max(drag.range.min, Math.min(drag.range.max, Math.round(raw)));
    this.drag = null;
    if (drag.moved) this.suppressClick = true;
    if (el) {
      el.classList.remove('is-dragging');
      if (delta !== 0) this.commitMove(drag.id, delta, el);
      else this.animateBack(el);
    }
    if (raw !== 0 && delta === 0) this.flashInvalid(drag.id);
  }

  onPointerCancel() {
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    const el = this.blockEls.get(drag.id);
    if (el) {
      el.classList.remove('is-dragging');
      this.animateBack(el);
    }
  }

  animateBack(el) {
    el.classList.add('is-snapping');
    el.style.transform = '';
    window.setTimeout(() => {
      el.classList.remove('is-snapping');
      el.style.transform = '';
    }, 190);
  }

  commitMove(id, delta, el) {
    const block = this.getBlock(id);
    if (!block) return;
    const next = { ...block };
    if (block.orientation === 'h') next.x += delta; else next.y += delta;
    Object.assign(block, next);
    // Move the grid anchor under the dragged piece, then animate the leftover
    // pointer offset back to zero for a satisfying snap.
    el.style.transition = 'none';
    this.positionBlock(el, block);
    void el.offsetWidth;
    el.style.transition = '';
    el.classList.add('is-snapping');
    el.style.transform = '';
    window.setTimeout(() => el.classList.remove('is-snapping'), 200);
    this.updateAriaLabels();
    this.onMove(id, delta);
  }

  onKeyDown(event, id) {
    if (this.locked || !this.interactive) return;
    const block = this.getBlock(id);
    if (!block) return;
    const range = slideRange(block, this.blocks, this.cols, this.rows);
    let delta = 0;
    if (block.orientation === 'h') {
      if (event.key === 'ArrowLeft') delta = Math.max(range.min, -1);
      else if (event.key === 'ArrowRight') delta = Math.min(range.max, 1);
    } else {
      if (event.key === 'ArrowUp') delta = Math.max(range.min, -1);
      else if (event.key === 'ArrowDown') delta = Math.min(range.max, 1);
    }
    if (delta !== 0) {
      event.preventDefault();
      event.stopPropagation();
      this.select(id);
      const el = this.blockEls.get(id);
      if (block.orientation === 'h') block.x += delta; else block.y += delta;
      this.positionBlock(el, block);
      el.classList.add('is-snapping');
      window.setTimeout(() => el.classList.remove('is-snapping'), 190);
      this.updateAriaLabels();
      this.onMove(id, delta);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.flashInvalid(id);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.select(id);
    }
  }

  flashInvalid(id) {
    const el = this.blockEls.get(id);
    if (!el) return;
    el.classList.remove('is-blocked');
    void el.offsetWidth;
    el.classList.add('is-blocked');
    window.setTimeout(() => el.classList.remove('is-blocked'), 380);
  }

  showHint(hint) {
    this.clearHint();
    if (!hint) return;
    const el = this.blockEls.get(hint.blockId);
    const block = this.getBlock(hint.blockId);
    if (!el || !block) return;
    el.classList.add('is-hint');
    const dir = hint.direction || (block.orientation === 'h' ? 'right' : 'down');
    const arrow = document.createElement('span');
    arrow.className = `hint-arrow hint-arrow--${dir}`;
    const rotation = dir === 'left' ? 180 : dir === 'up' ? -90 : dir === 'down' ? 90 : 0;
    arrow.innerHTML = `<svg class="icon" style="transform: rotate(${rotation}deg)" aria-hidden="true"><use href="#i-right"></use></svg>`;
    el.appendChild(arrow);
    this.hintEl = { el, arrow };
    this.hintBlockId = hint.blockId;
  }

  clearHint() {
    if (!this.hintEl) return;
    this.hintEl.el.classList.remove('is-hint');
    this.hintEl.arrow.remove();
    this.hintEl = null;
    this.hintBlockId = null;
  }

  /** Slide the target through the exit. Resolves after the animation. */
  animateExit() {
    const target = this.blocks.find((b) => b.target);
    const el = target ? this.blockEls.get(target.id) : null;
    this.boardEl.classList.add('board--solved');
    this.el.classList.add('is-won');
    if (!el || !target) return Promise.resolve();
    if (this.reducedMotion) {
      el.classList.add('is-exiting');
      el.style.opacity = '0';
      return Promise.resolve();
    }
    const rect = this.innerEl.getBoundingClientRect();
    const cellW = rect.width / this.cols;
    const cellH = rect.height / this.rows;
    const side = this.level.exit.side;
    let tx = 0;
    let ty = 0;
    if (side === 'right') tx = cellW * (this.cols - target.x) + rect.width * 0.12;
    else if (side === 'left') tx = -cellW * (target.x + target.length) - rect.width * 0.12;
    else if (side === 'bottom') ty = cellH * (this.rows - target.y) + rect.height * 0.12;
    else ty = -cellH * (target.y + target.length) - rect.height * 0.12;
    el.classList.add('is-exiting');
    el.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    el.style.opacity = '0.15';
    return new Promise((resolve) => setTimeout(resolve, 720));
  }

  setExitRow(row) {
    if (this.level.exit.side === 'left' || this.level.exit.side === 'right') this.level.exit.row = row;
    else this.level.exit.col = row;
    this.boardEl.style.setProperty('--exit-index', row);
  }

  setLevel(level, blocks) {
    this.level = normalizeLevel(level);
    this.cols = this.level.cols;
    this.rows = this.level.rows;
    this.blocks = (blocks || this.level.blocks).map((b) => ({ ...b }));
    this.el.className = `board-wrap board-wrap--${this.level.exit.side}`;
    this.boardEl.style.setProperty('--cols', this.cols);
    this.boardEl.style.setProperty('--rows', this.rows);
    this.boardEl.style.setProperty('--exit-index', exitIndex(this.level));
    this.boardEl.style.setProperty(
      '--exit-span',
      this.level.exit.side === 'left' || this.level.exit.side === 'right' ? this.rows : this.cols,
    );
    this.renderBlocks();
    this.updateAriaLabels();
  }

  destroy() {
    this.clearHint();
    this.el.remove();
  }
}
