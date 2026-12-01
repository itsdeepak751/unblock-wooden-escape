import { BoardView } from '../components/BoardView.js';
import { validateBoard, normalizeLevel } from '../game/Board.js';
import { solveLevel } from '../solver/Solver.js';
import { icon, escapeHtml, downloadFile, dateKey } from '../utils/dom.js';

const TONES = [0, 2, 4, 5, 6, 3, 1, 7];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function cellsOf(block) {
  const cells = [];
  for (let i = 0; i < block.length; i += 1) {
    cells.push(block.orientation === 'h' ? [block.x + i, block.y] : [block.x, block.y + i]);
  }
  return cells;
}

/** A tiny, solver-verified starter puzzle: par 4. */
function starterBlocks() {
  return [
    { id: 'b0', x: 0, y: 2, length: 2, orientation: 'h', target: true, tone: 0 },
    { id: 'b1', x: 2, y: 1, length: 2, orientation: 'v', tone: 2 },
    { id: 'b2', x: 4, y: 0, length: 3, orientation: 'v', tone: 5 },
    { id: 'b3', x: 3, y: 4, length: 2, orientation: 'h', tone: 4 },
  ];
}

export class EditorScreen {
  constructor(app) {
    this.app = app;
    this.cols = 6;
    this.rows = 6;
    this.exit = { side: 'right', row: 2 };
    this.blocks = starterBlocks();
    this.name = 'My Puzzle';
    this.tool = 'select';
    this.selectedId = 'b0';
    this.nextId = 4;
    this.par = null;
    this.dirty = true;
    this.puzzleId = null;
    this.busy = false;
    this.validation = { state: 'idle', message: 'Validate the board to compute its exact par before saving.' };
    this.board = null;
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen editor-screen';
    this.el = el;

    el.innerHTML = `
      <div class="screen__inner">
        <div class="topbar">
          <button class="icon-btn" type="button" data-action="back" aria-label="Back to menu">${icon('back')}</button>
          <div class="topbar__title">
            <h1>Level Editor</h1>
            <span class="tiny muted">Design, verify and share a puzzle</span>
          </div>
          <div class="topbar__spacer"></div>
          <div class="topbar__actions">
            <button class="icon-btn" type="button" data-action="help" aria-label="Editor help">${icon('info')}</button>
          </div>
        </div>

        <div class="editor-layout">
          <div class="editor-board-column">
            <div class="board-stage" id="editor-stage"></div>
            <div class="editor-tools" role="toolbar" aria-label="Editor tools">
              <button class="tool" type="button" data-tool="select" title="Select a block">${icon('target')} Select</button>
              <button class="tool" type="button" data-tool="add-h" title="Add a horizontal block">
                <span class="swatch" style="width:18px;height:8px"></span> H block
              </button>
              <button class="tool" type="button" data-tool="add-v" title="Add a vertical block">
                <span class="swatch" style="width:8px;height:18px"></span> V block
              </button>
              <button class="tool" type="button" data-tool="target" title="Place the golden target block">
                <span class="swatch swatch--target" style="width:18px;height:8px"></span> Target
              </button>
              <button class="tool tool--danger" type="button" data-tool="erase" title="Erase a block">${icon('trash')} Erase</button>
            </div>
            <p class="tiny muted center" id="editor-tool-hint" style="max-width:52ch"></p>
          </div>

          <aside class="editor-side" id="editor-side" aria-label="Editor settings"></aside>
        </div>
      </div>`;

    this.stage = el.querySelector('#editor-stage');
    this.side = el.querySelector('#editor-side');
    this.toolHint = el.querySelector('#editor-tool-hint');

    el.addEventListener('click', (event) => this.onClick(event));
    el.addEventListener('change', (event) => this.onChange(event));
    el.addEventListener('input', (event) => this.onInput(event));

    this._keyHandler = (event) => this.onKey(event);
    window.addEventListener('keydown', this._keyHandler);

    this.createBoard();
    this.updateTools();
    this.updateSide();
    return el;
  }

  createBoard() {
    if (this.board) {
      this.board.destroy();
      this.board = null;
    }
    this.stage.innerHTML = '';
    this.board = new BoardView(this.buildLevel(), {
      interactive: false,
      selectable: true,
      reducedMotion: this.app.reducedMotion,
      onSelect: (id) => this.onBlockClick(id),
      onCellPointer: ({ x, y }) => this.onCellClick(x, y),
    });
    this.stage.appendChild(this.board.el);
    this.markSelection();
  }

  markSelection() {
    if (!this.board) return;
    for (const [id, el] of this.board.blockEls) {
      el.classList.toggle('is-selected', id === this.selectedId);
      el.setAttribute('aria-pressed', String(id === this.selectedId));
    }
    this.board.selectedId = this.selectedId;
  }

  buildLevel() {
    return {
      name: this.name || 'Untitled Puzzle',
      cols: this.cols,
      rows: this.rows,
      exit: { side: this.exit.side, row: this.exit.row },
      par: this.par,
      blocks: this.blocks.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        length: b.length,
        orientation: b.orientation,
        ...(b.target ? { target: true } : {}),
        tone: b.tone ?? 0,
      })),
    };
  }

  getBlock(id) {
    return this.blocks.find((b) => b.id === id) || null;
  }

  getTarget() {
    return this.blocks.find((b) => b.target) || null;
  }

  fits(candidate, ignoreId = null) {
    if (candidate.x < 0 || candidate.y < 0) return false;
    if (candidate.orientation === 'h') {
      if (candidate.x + candidate.length > this.cols || candidate.y >= this.rows) return false;
    } else if (candidate.y + candidate.length > this.rows || candidate.x >= this.cols) {
      return false;
    }
    const cells = cellsOf(candidate);
    for (const other of this.blocks) {
      if (other.id === ignoreId) continue;
      const otherCells = cellsOf(other);
      for (const [x, y] of cells) {
        if (otherCells.some(([ox, oy]) => ox === x && oy === y)) return false;
      }
    }
    return true;
  }

  nextBlockId() {
    let id;
    do {
      id = `b${this.nextId}`;
      this.nextId += 1;
    } while (this.getBlock(id));
    return id;
  }

  setDirty(message = 'Board changed — validate again to refresh the par.') {
    this.dirty = true;
    this.par = null;
    this.validation = { state: 'idle', message };
  }

  refreshBoard() {
    if (!this.board) return;
    this.board.setLevel(this.buildLevel());
    this.markSelection();
    this.updateTools();
    this.updateSide();
  }

  updateTools() {
    if (!this.el) return;
    for (const btn of this.el.querySelectorAll('[data-tool]')) {
      btn.classList.toggle('tool--active', btn.dataset.tool === this.tool);
      btn.setAttribute('aria-pressed', String(btn.dataset.tool === this.tool));
    }
    const hints = {
      select: 'Select a block to resize, rotate or delete it. Click empty squares to deselect.',
      'add-h': 'Click an empty square to place a 2-cell horizontal block anchored there.',
      'add-v': 'Click an empty square to place a 2-cell vertical block anchored there.',
      target: 'Click an empty square on the exit row, or an existing block, to make it the golden target.',
      erase: 'Click a block to remove it from the board.',
    };
    if (this.toolHint) this.toolHint.textContent = hints[this.tool] || '';
  }

  updateSide() {
    if (!this.side) return;
    const selected = this.getBlock(this.selectedId);
    const target = this.getTarget();
    const save = this.app.saveManager;
    const custom = save.data.customPuzzles;
    const validationClass = this.validation.state === 'ok'
      ? 'editor-validation editor-validation--ok'
      : this.validation.state === 'bad' ? 'editor-validation editor-validation--bad' : 'editor-validation';
    const validationIcon = this.validation.state === 'ok' ? 'check' : this.validation.state === 'bad' ? 'close' : 'info';
    const parKnown = Number.isFinite(this.par) && this.validation.state === 'ok';

    this.side.innerHTML = `
      <section class="card editor-panel" aria-labelledby="ed-setup">
        <h2 id="ed-setup">${icon('grid')} Board setup</h2>
        <div class="field">
          <div class="field__text"><strong>Name</strong><span>Shown while playing and in the level list.</span></div>
        </div>
        <input class="text-input" type="text" maxlength="42" value="${escapeHtml(this.name)}" data-field="name" aria-label="Puzzle name" placeholder="My Puzzle" />

        <div class="editor-row" style="margin-top:12px">
          <label class="small muted" for="ed-size" style="min-width:54px">Grid</label>
          <select class="select" id="ed-size" data-field="size" aria-label="Board size">
            ${[5, 6, 7].map((n) => `<option value="${n}" ${n === this.cols ? 'selected' : ''}>${n} × ${n}</option>`).join('')}
          </select>
          <label class="small muted" for="ed-row" style="min-width:42px">Exit row</label>
          <select class="select" id="ed-row" data-field="exit-row" aria-label="Exit row">
            ${Array.from({ length: this.rows }, (_, i) => `<option value="${i}" ${i === this.exit.row ? 'selected' : ''}>${i + 1}</option>`).join('')}
          </select>
        </div>
        <div class="editor-row" style="margin-top:10px">
          <span class="small muted" style="min-width:54px">Exit</span>
          <div class="segmented" style="flex:1" role="group" aria-label="Exit side">
            <button type="button" data-exit-side="right" aria-selected="${this.exit.side === 'right'}">${icon('right')} Right</button>
            <button type="button" data-exit-side="left" aria-selected="${this.exit.side === 'left'}">${icon('back')} Left</button>
          </div>
        </div>
        <div class="editor-row" style="margin-top:12px">
          <span class="chip ${target ? 'chip--gold' : 'chip--red'}">${target ? 'Target placed' : 'No target'}</span>
          <span class="chip">${this.blocks.length} blocks</span>
          <span class="grow"></span>
          ${parKnown ? `<span class="chip chip--green">Par ${this.par}</span>` : ''}
        </div>
        <div class="settings-actions">
          <button class="btn btn--ghost btn--sm" type="button" data-action="starter">${icon('restart')} Starter</button>
          <button class="btn btn--ghost btn--sm" type="button" data-action="clear">${icon('trash')} Clear</button>
        </div>
      </section>

      <section class="card editor-panel" aria-labelledby="ed-selected">
        <h2 id="ed-selected">${icon('target')} Selected block</h2>
        ${selected ? `
          <p class="small muted">
            ${selected.target ? 'Golden target' : 'Wooden block'} · ${selected.orientation === 'h' ? 'horizontal' : 'vertical'} ·
            length ${selected.length} · row ${selected.y + 1}, column ${selected.x + 1}
          </p>
          <div class="settings-actions">
            <button class="btn btn--ghost btn--sm" type="button" data-action="shrink" ${selected.length <= 2 ? 'disabled' : ''}>${icon('minus')} Shorter</button>
            <button class="btn btn--ghost btn--sm" type="button" data-action="grow" ${selected.length >= Math.min(this.cols, this.rows) ? 'disabled' : ''}>${icon('plus')} Longer</button>
            <button class="btn btn--ghost btn--sm" type="button" data-action="rotate">${icon('rotate')} Rotate</button>
            <button class="btn btn--danger btn--sm" type="button" data-action="delete-block">${icon('trash')} Delete</button>
          </div>` : `
          <p class="small muted">Choose the Select tool, then tap a block on the board to resize, rotate or remove it.</p>`}
      </section>

      <section class="card editor-panel" aria-labelledby="ed-solver">
        <h2 id="ed-solver">${icon('bulb')} Solver &amp; save</h2>
        <p class="small">Every saved puzzle is checked by the exact solver so its par is a true minimum.</p>
        <div class="${validationClass}" role="status">
          ${icon(this.busy ? 'timer' : validationIcon)} ${escapeHtml(this.busy ? 'Solving the board…' : this.validation.message)}
        </div>
        <div class="settings-actions">
          <button class="btn btn--ghost btn--sm" type="button" data-action="validate" ${this.busy ? 'disabled' : ''}>${icon('check')} Validate</button>
          <button class="btn btn--primary btn--sm" type="button" data-action="save" ${this.busy ? 'disabled' : ''}>${icon('download')} Save</button>
          <button class="btn btn--ghost btn--sm" type="button" data-action="save-play" ${this.busy ? 'disabled' : ''}>${icon('play')} Save &amp; play</button>
        </div>
        <p class="tiny muted" style="margin-top:8px">${this.puzzleId ? 'Editing a saved puzzle.' : 'New puzzle.'} ${custom.length}/40 saved.</p>
      </section>

      <section class="card editor-panel" aria-labelledby="ed-saved">
        <h2 id="ed-saved">${icon('grid')} Saved puzzles</h2>
        ${custom.length ? `
          <div class="editor-saved">
            ${custom.map((p) => `
              <div class="saved-item">
                <span class="saved-item__name" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</span>
                <span class="editor-badge">par ${p.level?.par ?? '?'}</span>
                <button class="icon-btn" type="button" data-load-id="${escapeHtml(p.id)}" aria-label="Edit ${escapeHtml(p.name)}" title="Load into editor">${icon('edit')}</button>
                <button class="icon-btn" type="button" data-play-id="${escapeHtml(p.id)}" aria-label="Play ${escapeHtml(p.name)}" title="Play">${icon('play')}</button>
                <button class="icon-btn" type="button" data-delete-id="${escapeHtml(p.id)}" aria-label="Delete ${escapeHtml(p.name)}" title="Delete">${icon('trash')}</button>
              </div>`).join('')}
          </div>` : `
          <p class="small muted" style="margin-top:8px">Nothing saved yet. Validate a board, give it a name, then save it here.</p>`}
        <div class="settings-actions">
          <button class="btn btn--ghost btn--sm" type="button" data-action="export">${icon('download')} Export JSON</button>
          <button class="btn btn--ghost btn--sm" type="button" data-action="import">${icon('upload')} Import JSON</button>
        </div>
        <input type="file" class="hidden" id="editor-import" accept="application/json,.json" aria-hidden="true" tabindex="-1" />
      </section>

      <section class="card editor-panel" aria-labelledby="ed-steps">
        <h2 id="ed-steps">${icon('info')} Quick guide</h2>
        <ol class="editor-steps">
          <li>Place a golden target on the exit row; it leaves through the open side.</li>
          <li>Add wooden blocks to block the lane. Horizontal blocks on the exit row can never move aside — use vertical blockers.</li>
          <li>Validate: the solver must find a solution and a par of at least 1.</li>
          <li>Save, then play-test from the saved list or with Save &amp; play.</li>
        </ol>
      </section>`;
  }

  onClick(event) {
    const tool = event.target.closest('[data-tool]')?.dataset.tool;
    if (tool) {
      this.tool = tool;
      this.app.audio.play('click');
      this.updateTools();
      return;
    }

    const exitSide = event.target.closest('[data-exit-side]')?.dataset.exitSide;
    if (exitSide) {
      this.setExitSide(exitSide);
      return;
    }

    const loadId = event.target.closest('[data-load-id]')?.dataset.loadId;
    if (loadId) { this.loadSaved(loadId); return; }
    const playId = event.target.closest('[data-play-id]')?.dataset.playId;
    if (playId) {
      this.app.audio.play('click');
      this.app.navigate(`#/game?mode=custom&id=${encodeURIComponent(playId)}&from=editor`);
      return;
    }
    const deleteId = event.target.closest('[data-delete-id]')?.dataset.deleteId;
    if (deleteId) { this.deleteSaved(deleteId); return; }

    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    if (action !== 'back') this.app.audio.play('click');

    switch (action) {
      case 'back':
        this.app.navigate('#/menu');
        break;
      case 'help':
        this.app.modal({
          title: 'How the editor works',
          body: `<p class="confirm-text">Click an empty square with the H block or V block tool to add a two-cell piece. Use Select to resize or rotate a piece, and Target to move the golden block onto the exit row.</p>
            <p class="confirm-text" style="margin-top:10px">Validate runs the same exact solver used by the campaign: a puzzle can only be saved when it has a solution and a real par. Export produces a JSON file that can be imported on any device.</p>`,
          actions: [{ label: 'Got it', variant: 'primary', autofocus: true }],
        });
        break;
      case 'starter': this.loadStarter(); break;
      case 'clear': this.clearBoard(); break;
      case 'shrink': this.resizeSelected(-1); break;
      case 'grow': this.resizeSelected(1); break;
      case 'rotate': this.rotateSelected(); break;
      case 'delete-block': this.deleteSelected(); break;
      case 'validate': this.runValidation(); break;
      case 'save': this.save(false); break;
      case 'save-play': this.save(true); break;
      case 'export': this.exportJson(); break;
      case 'import': this.el.querySelector('#editor-import')?.click(); break;
      default: break;
    }
  }

  onChange(event) {
    const field = event.target.dataset.field;
    if (field === 'size') {
      this.setSize(Number(event.target.value));
    } else if (field === 'exit-row') {
      this.setExitIndex(Number(event.target.value));
    }
    if (event.target.id === 'editor-import') {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) this.importJson(file);
    }
  }

  onInput(event) {
    if (event.target.dataset.field === 'name') {
      this.name = event.target.value.slice(0, 42);
    }
  }

  onKey(event) {
    if (event.target.closest('input, textarea, select')) return;
    if (this.app.modalOpen) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && this.selectedId) {
      event.preventDefault();
      this.deleteSelected();
    }
  }

  onBlockClick(id) {
    const block = this.getBlock(id);
    if (!block) return;
    this.app.audio.play('select');

    if (this.tool === 'erase') {
      this.removeBlock(id);
      return;
    }
    if (this.tool === 'target') {
      this.makeTarget(block);
      return;
    }
    if (this.tool === 'add-h' || this.tool === 'add-v') {
      this.app.toast('Choose an empty square for a new block.', '', 1600);
      return;
    }

    this.selectedId = id;
    this.markSelection();
    this.updateSide();
  }

  onCellClick(x, y) {
    if (this.tool === 'add-h' || this.tool === 'add-v') {
      this.addBlock(x, y, this.tool === 'add-h' ? 'h' : 'v');
      return;
    }
    if (this.tool === 'target') {
      this.placeNewTarget(x, y);
      return;
    }
    if (this.tool === 'erase') return;
    this.selectedId = null;
    this.markSelection();
    this.updateSide();
  }

  addBlock(x, y, orientation) {
    const length = 2;
    const candidate = {
      id: this.nextBlockId(),
      x: orientation === 'h' ? Math.min(x, this.cols - length) : x,
      y: orientation === 'v' ? Math.min(y, this.rows - length) : y,
      length,
      orientation,
      tone: TONES[this.blocks.length % TONES.length],
    };
    if (!this.fits(candidate)) {
      this.app.audio.play('bump');
      this.app.toast('There is no room for a block there.', 'danger', 2000);
      return;
    }
    this.blocks.push(candidate);
    this.selectedId = candidate.id;
    this.setDirty();
    this.app.audio.play('move');
    this.refreshBoard();
  }

  placeNewTarget(x, y) {
    const length = 2;
    const candidate = {
      id: this.nextBlockId(),
      x: clamp(x, 0, this.cols - length),
      y: this.exit.row,
      length,
      orientation: 'h',
      target: true,
      tone: 0,
    };
    if (!this.findTargetSpot(candidate)) {
      this.app.audio.play('bump');
      this.app.toast('No free space on the exit row for the target.', 'danger', 2400);
      return;
    }
    const previous = this.getTarget();
    if (previous) previous.target = false;
    this.blocks.push(candidate);
    this.selectedId = candidate.id;
    this.setDirty();
    this.app.audio.play('star');
    this.refreshBoard();
  }

  makeTarget(block) {
    const length = Math.min(block.length, this.cols);
    const candidate = {
      ...block,
      x: clamp(block.x, 0, this.cols - length),
      y: this.exit.row,
      length,
      orientation: 'h',
      target: true,
    };
    if (!this.findTargetSpot(candidate, block.id)) {
      this.app.audio.play('bump');
      this.app.toast('No free space on the exit row. Place the target on an empty square instead.', 'danger', 2600);
      return;
    }
    const previous = this.getTarget();
    if (previous && previous.id !== block.id) previous.target = false;
    Object.assign(block, { x: candidate.x, y: candidate.y, length: candidate.length, orientation: 'h', target: true });
    this.selectedId = block.id;
    this.setDirty('Target moved — validate again.');
    this.app.audio.play('star');
    this.refreshBoard();
  }

  /** Mutates candidate.x/y until it fits, or returns false. */
  findTargetSpot(candidate, ignoreId = null) {
    const anchor = candidate.x;
    const order = [];
    for (let x = 0; x <= this.cols - candidate.length; x += 1) order.push(x);
    order.sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor));
    for (const x of order) {
      const attempt = { ...candidate, x, y: this.exit.row };
      if (this.fits(attempt, ignoreId)) {
        candidate.x = x;
        candidate.y = this.exit.row;
        return true;
      }
    }
    return false;
  }

  removeBlock(id) {
    const block = this.getBlock(id);
    if (!block) return;
    this.blocks = this.blocks.filter((b) => b.id !== id);
    if (this.selectedId === id) this.selectedId = null;
    this.setDirty();
    this.app.audio.play('undo');
    this.refreshBoard();
  }

  deleteSelected() {
    if (!this.selectedId) return;
    this.removeBlock(this.selectedId);
  }

  resizeSelected(delta) {
    const block = this.getBlock(this.selectedId);
    if (!block) return;
    const max = Math.min(this.cols, this.rows);
    const length = clamp(block.length + delta, 2, max);
    if (length === block.length) return;
    const candidate = {
      ...block,
      length,
      x: block.orientation === 'h' ? Math.min(block.x, this.cols - length) : block.x,
      y: block.orientation === 'v' ? Math.min(block.y, this.rows - length) : block.y,
    };
    if (!this.fits(candidate, block.id)) {
      this.app.audio.play('bump');
      this.app.toast('The longer block would overlap something.', 'danger', 2000);
      return;
    }
    Object.assign(block, { length, x: candidate.x, y: candidate.y });
    this.setDirty();
    this.app.audio.play('move');
    this.refreshBoard();
  }

  rotateSelected() {
    const block = this.getBlock(this.selectedId);
    if (!block) return;
    if (block.target) {
      this.app.toast('The target must stay horizontal on the exit row.', 'danger', 2200);
      return;
    }
    const orientation = block.orientation === 'h' ? 'v' : 'h';
    const candidate = {
      ...block,
      orientation,
      x: orientation === 'h' ? Math.min(block.x, this.cols - block.length) : block.x,
      y: orientation === 'v' ? Math.min(block.y, this.rows - block.length) : block.y,
    };
    if (!this.fits(candidate, block.id)) {
      this.app.audio.play('bump');
      this.app.toast('There is no room to rotate this block here.', 'danger', 2200);
      return;
    }
    Object.assign(block, { orientation, x: candidate.x, y: candidate.y });
    this.setDirty();
    this.app.audio.play('move');
    this.refreshBoard();
  }

  setExitSide(side) {
    if (side !== 'left' && side !== 'right') return;
    if (this.exit.side === side) return;
    this.exit.side = side;
    const target = this.getTarget();
    if (target) {
      const candidate = { ...target, x: clamp(target.x, 0, this.cols - target.length), y: this.exit.row };
      if (this.findTargetSpot(candidate, target.id)) {
        target.x = candidate.x;
        target.y = candidate.y;
      }
    }
    this.setDirty('Exit moved — validate again.');
    this.app.audio.play('click');
    this.refreshBoard();
  }

  setExitIndex(index) {
    const row = clamp(index, 0, this.rows - 1);
    if (row === this.exit.row) return;
    this.exit.row = row;
    const target = this.getTarget();
    if (target) {
      const candidate = { ...target, y: row };
      if (this.findTargetSpot(candidate, target.id)) {
        target.x = candidate.x;
        target.y = candidate.y;
      }
    }
    this.setDirty('Exit moved — validate again.');
    this.refreshBoard();
  }

  setSize(size) {
    const next = clamp(Math.round(size), 5, 7);
    if (next === this.cols && next === this.rows) return;
    const before = this.blocks.length;
    this.cols = next;
    this.rows = next;
    this.exit.row = clamp(this.exit.row, 0, this.rows - 1);
    this.blocks = this.blocks.filter((b) => {
      if (b.orientation === 'h') return b.x + b.length <= this.cols && b.y < this.rows;
      return b.y + b.length <= this.rows && b.x < this.cols;
    });
    for (const b of this.blocks) b.length = Math.min(b.length, Math.min(this.cols, this.rows));
    const removed = before - this.blocks.length;
    if (!this.getBlock(this.selectedId)) this.selectedId = null;
    this.setDirty();
    this.app.audio.play('click');
    this.refreshBoard();
    if (removed) this.app.toast(`${removed} block${removed === 1 ? '' : 's'} no longer fit and were removed.`, 'danger', 2600);
  }

  loadStarter() {
    this.cols = 6;
    this.rows = 6;
    this.exit = { side: 'right', row: 2 };
    this.blocks = starterBlocks();
    this.name = 'Starter Puzzle';
    this.selectedId = 'b0';
    this.nextId = 4;
    this.puzzleId = null;
    this.par = null;
    this.setDirty();
    this.app.audio.play('undo');
    this.createBoard();
    this.updateSide();
    this.app.toast('Starter board loaded.', '', 1600);
  }

  clearBoard() {
    this.blocks = [];
    this.selectedId = null;
    this.par = null;
    this.setDirty('Empty board — add a golden target and some wooden blockers.');
    this.app.audio.play('undo');
    this.createBoard();
    this.updateSide();
  }

  /** Resolves true when the board is valid, solvable and par is known. */
  async runValidation({ silent = false } = {}) {
    if (this.busy) return false;
    const level = this.buildLevel();
    const errors = validateBoard(level);
    if (errors.length) {
      this.validation = { state: 'bad', message: errors.slice(0, 2).join(' · ') };
      this.par = null;
      this.dirty = true;
      this.updateSide();
      if (!silent) this.app.audio.play('error');
      return false;
    }

    this.busy = true;
    this.updateSide();
    const result = await new Promise((resolve) => {
      window.setTimeout(() => {
        try {
          resolve(solveLevel(level, { maxNodes: 500000, maxMoves: 80 }));
        } catch (err) {
          console.error('Editor solver failed', err);
          resolve({ solvable: false, error: true });
        }
      }, 60);
    });
    this.busy = false;

    if (result.solvable && result.par > 0) {
      this.par = result.par;
      this.dirty = false;
      this.validation = {
        state: 'ok',
        message: `Solvable in ${result.par} move${result.par === 1 ? '' : 's'} (exact minimum). Explored ${result.explored.toLocaleString()} states in ${result.elapsedMs} ms.`,
      };
      this.app.audio.play('star');
      this.updateSide();
      return true;
    }

    this.par = null;
    this.dirty = true;
    this.validation = {
      state: 'bad',
      message: result.limitReached
        ? 'The solver reached its search limit. Simplify the board and try again.'
        : result.error
          ? 'The solver failed to run on this board.'
          : 'No solution exists. The golden target cannot reach the exit.',
    };
    this.app.audio.play('error');
    this.updateSide();
    return false;
  }

  async save(play = false) {
    if (this.busy) return;
    this.name = (this.name || '').trim() || 'Untitled Puzzle';
    if (!this.name) {
      this.app.toast('Give the puzzle a name first.', 'danger');
      return;
    }
    const valid = this.validation.state === 'ok' && Number.isFinite(this.par) && !this.dirty
      ? true
      : await this.runValidation();
    if (!valid) {
      this.app.toast('Only solver-verified boards can be saved.', 'danger', 2800);
      return;
    }
    const level = { ...this.buildLevel(), par: this.par };
    this.puzzleId = this.puzzleId || `custom-${Date.now().toString(36)}`;
    this.app.saveManager.saveCustomPuzzle({ id: this.puzzleId, name: this.name, level });
    this.app.evaluateAchievements();
    this.app.audio.play('unlock');
    this.app.toast(`“${this.name}” saved.`, 'gold');
    this.updateSide();

    if (play) {
      this.app.navigate(`#/game?mode=custom&id=${encodeURIComponent(this.puzzleId)}&from=editor`);
    }
  }

  loadSaved(id) {
    const puzzle = this.app.saveManager.data.customPuzzles.find((p) => p.id === id);
    if (!puzzle) {
      this.app.toast('That puzzle could not be found.', 'danger');
      return;
    }
    const level = normalizeLevel(puzzle.level);
    this.cols = level.cols;
    this.rows = level.rows;
    this.exit = { side: level.exit.side === 'left' ? 'left' : 'right', row: level.exit.row ?? 2 };
    this.blocks = level.blocks.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      length: b.length,
      orientation: b.orientation,
      ...(b.target ? { target: true } : {}),
      tone: b.tone ?? 0,
    }));
    this.name = puzzle.name || level.name;
    this.puzzleId = puzzle.id;
    this.selectedId = this.getTarget()?.id ?? null;
    this.nextId = this.blocks.length + 1;
    this.par = Number.isFinite(level.par) ? level.par : null;
    this.dirty = false;
    this.validation = {
      state: this.par ? 'ok' : 'idle',
      message: this.par ? `Saved with par ${this.par}.` : 'Loaded. Validate to compute the par.',
    };
    this.app.audio.play('click');
    this.createBoard();
    this.updateSide();
    this.app.toast('Puzzle loaded into the editor.', '', 1800);
  }

  async deleteSaved(id) {
    const puzzle = this.app.saveManager.data.customPuzzles.find((p) => p.id === id);
    if (!puzzle) return;
    const confirmed = await this.app.confirm({
      title: 'Delete custom puzzle?',
      message: `“${puzzle.name}” will be permanently removed from this device.`,
      confirmLabel: 'Delete',
      cancelLabel: 'Keep it',
      danger: true,
    });
    if (!confirmed) return;
    this.app.saveManager.deleteCustomPuzzle(id);
    if (this.puzzleId === id) this.puzzleId = null;
    this.app.audio.play('undo');
    this.app.toast('Custom puzzle deleted.', '', 1800);
    this.updateSide();
  }

  exportJson() {
    try {
      const payload = {
        app: 'UNBLOCK: Wooden Escape',
        type: 'custom-level',
        exportedAt: new Date().toISOString(),
        level: { ...this.buildLevel(), par: this.par },
      };
      const safeName = (this.name || 'puzzle').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'puzzle';
      downloadFile(`unblock-${safeName}-${dateKey()}.json`, JSON.stringify(payload, null, 2));
      this.app.toast('Level exported.', 'gold');
    } catch (err) {
      console.error(err);
      this.app.toast('Could not export the level.', 'danger');
    }
  }

  async importJson(file) {
    if (file.size > 1024 * 1024) {
      this.app.toast('That file is too large to be a level.', 'danger');
      return;
    }
    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      this.app.toast('That file is not valid JSON.', 'danger');
      return;
    }
    const raw = parsed?.level && typeof parsed.level === 'object' ? parsed.level : parsed;
    if (!raw || !Array.isArray(raw.blocks) || !raw.exit) {
      this.app.toast('That file does not contain an UNBLOCK level.', 'danger');
      return;
    }
    const level = normalizeLevel(raw);
    this.cols = level.cols;
    this.rows = level.rows;
    this.exit = { side: level.exit.side === 'left' ? 'left' : 'right', row: level.exit.row ?? 2 };
    this.blocks = level.blocks.map((b) => ({
      id: b.id,
      x: b.x,
      y: b.y,
      length: b.length,
      orientation: b.orientation,
      ...(b.target ? { target: true } : {}),
      tone: b.tone ?? 0,
    }));
    this.name = (raw.name || 'Imported Puzzle').slice(0, 42);
    this.puzzleId = null;
    this.selectedId = this.getTarget()?.id ?? null;
    this.nextId = this.blocks.length + 1;
    this.par = Number.isFinite(raw.par) ? raw.par : null;
    this.dirty = true;
    this.validation = { state: 'idle', message: 'Imported. Validate before saving to this device.' };
    this.app.audio.play('click');
    this.createBoard();
    this.updateSide();
    this.app.toast('Level imported.', 'gold');
  }

  destroy() {
    window.removeEventListener('keydown', this._keyHandler);
    this.board?.destroy();
    this.board = null;
    this.el = null;
  }
}
