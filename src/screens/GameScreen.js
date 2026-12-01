import { GameEngine } from '../game/GameEngine.js';
import { BoardView } from '../components/BoardView.js';
import { hintForState } from '../solver/Solver.js';
import { getLevel, getNextLevelId, getDailyByKey } from '../levels/index.js';
import { dateKey, formatTime, formatClock, icon, starRow, escapeHtml, announce } from '../utils/dom.js';

const MODE_LABELS = {
  classic: 'Classic',
  timed: 'Timed Challenge',
  minimum: 'Minimum Moves',
  daily: 'Daily Challenge',
  custom: 'Custom Puzzle',
};

export class GameScreen {
  constructor(app, params) {
    this.app = app;
    this.params = params;
    this.mode = params.get('mode') || 'classic';
    this.levelId = Number(params.get('level')) || 1;
    this.customId = params.get('id');
    this.dailyKey = params.get('date') || dateKey();
    this.from = params.get('from') || 'levels';
    this.levelDef = null;
    this.customPuzzle = null;
    this.engine = null;
    this.board = null;
    this.hintsLeft = Math.max(0, app.settings.hintsPerLevel);
    this.hintsUsed = 0;
    this.timeMs = 0;
    this.runStart = null;
    this.started = false;
    this.finished = false;
    this.paused = false;
    this.autoPaused = false;
    this.hintBusy = false;
    this.interval = null;
    this.timeRecorded = false;
    this.exitTimer = null;
  }

  resolveLevel() {
    if (this.mode === 'daily') {
      const daily = getDailyByKey(this.dailyKey);
      return {
        ...daily,
        name: daily.name,
        difficulty: 'Daily',
        dateKey: this.dailyKey,
      };
    }
    if (this.mode === 'custom') {
      const found = this.app.saveManager.data.customPuzzles.find((p) => p.id === this.customId);
      if (!found) return null;
      this.customPuzzle = found;
      return {
        ...found.level,
        id: found.id,
        name: found.name || 'Custom Puzzle',
        difficulty: 'Custom',
      };
    }
    const level = getLevel(this.levelId);
    if (!level) return null;
    return { ...level };
  }

  mount() {
    this.levelDef = this.resolveLevel();
    if (!this.levelDef) {
      this.app.toast('That puzzle could not be found.', 'danger');
      this.app.navigate('#/levels', { replace: true });
      return null;
    }
    if (!Array.isArray(this.levelDef.blocks) || !this.levelDef.blocks.length) {
      this.app.toast('This puzzle has no blocks.', 'danger');
      this.app.navigate('#/editor', { replace: true });
      return null;
    }

    this.par = Number(this.levelDef.par) || 0;
    this.movesLimit = null;
    this.engine = new GameEngine(this.levelDef);
    this.app.saveManager.recordStat('gamesStarted');
    if (this.mode === 'classic' || this.mode === 'timed' || this.mode === 'minimum') {
      this.app.saveManager.update((s) => { s.progress.lastPlayed = this.levelId; });
    }
    this.limitSeconds = Math.max(60, Math.round(this.par * 10));
    this.limitMs = this.mode === 'timed' ? this.limitSeconds * 1000 : 0;

    const el = document.createElement('div');
    el.className = 'screen game-screen';
    const title = this.levelDef.name || 'Puzzle';
    const difficulty = this.levelDef.difficulty || (this.mode === 'custom' ? 'Custom' : 'Puzzle');
    const modeLabel = MODE_LABELS[this.mode] || 'Classic';

    el.innerHTML = `
      <div class="screen__inner">
        <div class="game-top">
          <button class="icon-btn" type="button" data-act="back" aria-label="Back / pause">${icon('back')}</button>
          <div class="game-top__info">
            <h1>${escapeHtml(title)}</h1>
            <div class="game-top__meta">
              <span class="chip chip--gold">${escapeHtml(difficulty)}</span>
              <span class="game-top__mode">${modeLabel}</span>
            </div>
          </div>
          <button class="icon-btn" type="button" data-act="pause" aria-label="Pause game">${icon('pause')}</button>
        </div>

        <div class="game-main">
          <div class="game-hud" aria-label="Game status">
            <div class="hud-card">
              ${icon('moves')}
              <div class="hud-card__text">
                <span class="hud-card__label">Moves</span>
                <span class="hud-card__value" id="hud-moves">0 <small id="hud-par">/ ${this.par || '—'}</small></span>
              </div>
            </div>
            <div class="hud-card" id="hud-time-card">
              ${icon('timer')}
              <div class="hud-card__text">
                <span class="hud-card__label" id="hud-time-label">${this.mode === 'timed' ? 'Time left' : 'Time'}</span>
                <span class="hud-card__value" id="hud-time">${this.mode === 'timed' ? formatClock(this.limitSeconds) : '00:00'}</span>
              </div>
            </div>
            <div class="hud-card hud-card--par">
              ${icon('bulb')}
              <div class="hud-card__text">
                <span class="hud-card__label">Hints</span>
                <span class="hud-card__value" id="hud-hints">${this.hintsLeft}</span>
              </div>
            </div>
          </div>

          <div class="board-stage"></div>

          <div class="controls">
            <button class="control" type="button" data-act="undo" aria-label="Undo last move">${icon('undo')}<span>Undo</span></button>
            <button class="control" type="button" data-act="redo" aria-label="Redo move">${icon('redo')}<span>Redo</span></button>
            <button class="control control--accent" type="button" data-act="hint" aria-label="Show a hint">${icon('bulb')}<span id="hint-label">Hint (${this.hintsLeft})</span></button>
            <button class="control" type="button" data-act="restart" aria-label="Restart puzzle">${icon('restart')}<span>Restart</span></button>
          </div>

          <div class="game-footer" id="game-footer"></div>
        </div>
      </div>`;

    this.el = el;
    this.footer = el.querySelector('#game-footer');
    this.timeCard = el.querySelector('#hud-time-card');
    this.timeValue = el.querySelector('#hud-time');
    this.movesValue = el.querySelector('#hud-moves');
    this.parValue = el.querySelector('#hud-par');
    this.hintsValue = el.querySelector('#hud-hints');
    this.hintLabel = el.querySelector('#hint-label');

    const stage = el.querySelector('.board-stage');
    this.board = new BoardView(this.engine.level, {
      blocks: this.engine.blocks,
      interactive: true,
      reducedMotion: this.app.reducedMotion,
      onMove: (id, delta) => this.handleMove(id, delta),
      onSelect: (id) => this.handleSelect(id),
    });
    stage.appendChild(this.board.el);

    el.addEventListener('click', (event) => {
      const act = event.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      this.app.audio.play('click');
      if (act === 'back') this.openPause();
      else if (act === 'pause') this.openPause();
      else if (act === 'undo') this.undo();
      else if (act === 'redo') this.redo();
      else if (act === 'hint') this.showHint();
      else if (act === 'restart') this.confirmRestart();
    });

    this._keyHandler = (e) => this.onKey(e);
    this._visibilityHandler = () => this.onVisibility();
    window.addEventListener('keydown', this._keyHandler);
    document.addEventListener('visibilitychange', this._visibilityHandler);

    this.interval = setInterval(() => this.tick(), 200);
    this.updateHud();
    this.updateFooter();

    if (this.mode === 'custom' && !this.par) this.ensurePar();
    return el;
  }

  ensurePar() {
    setTimeout(() => {
      try {
        const { result } = hintForState(this.engine.level, this.engine.snapshot(), { maxNodes: 250000 });
        if (result.solvable && result.par > 0) {
          this.par = result.par;
          this.parValue.textContent = `/ ${this.par}`;
          this.updateFooter();
        }
      } catch { /* optional */ }
    }, 120);
  }

  handleSelect(id) {
    const block = this.engine.getBlock(id);
    if (!block) return;
    this.app.audio.play('select');
    announce(`${block.target ? 'Gold' : 'Wood'} block at row ${block.y + 1}, column ${block.x + 1} selected.`);
  }

  handleMove(id, delta) {
    if (this.finished || this.paused) return;
    const move = this.engine.move(id, delta);
    if (!move) {
      this.app.audio.play('bump');
      this.board.flashInvalid(id);
      return;
    }
    if (!this.started) this.startClock();
    this.board.clearHint();
    this.app.audio.play('move');
    const block = this.engine.getBlock(id);
    const cells = Math.abs(delta);
    announce(`${block.target ? 'Golden block' : 'Block'} moved ${cells} ${cells === 1 ? 'cell' : 'cells'} ${move.axis === 'x' ? (delta > 0 ? 'right' : 'left') : (delta > 0 ? 'down' : 'up')}. ${this.engine.moveCount} moves.`);
    this.updateHud();
    this.updateFooter();
    if (this.engine.isSolved()) this.win();
  }

  undo() {
    if (this.finished) return;
    const move = this.engine.undo();
    if (!move) { this.app.audio.play('error'); return; }
    this.app.audio.play('undo');
    this.app.saveManager.recordStat('undos');
    this.board.clearHint();
    this.board.sync(this.engine.blocks, { animate: true });
    this.updateHud();
    this.updateFooter();
    announce(`Undo. ${this.engine.moveCount} moves.`);
  }

  redo() {
    if (this.finished) return;
    const move = this.engine.redo();
    if (!move) { this.app.audio.play('error'); return; }
    this.app.audio.play('move');
    this.board.clearHint();
    this.board.sync(this.engine.blocks, { animate: true });
    this.updateHud();
    this.updateFooter();
    if (this.engine.isSolved()) this.win();
  }

  confirmRestart() {
    if (this.engine.moveCount === 0) { this.resetPuzzle(); return; }
    const wasPaused = this.paused;
    this.pauseClock();
    this.app.confirm({
      title: 'Restart puzzle?',
      message: 'All moves on this board will be cleared. Your best score is kept.',
      confirmLabel: 'Restart',
      cancelLabel: 'Keep playing',
      danger: true,
    }).then((confirmed) => {
      if (confirmed) this.resetPuzzle();
      else if (!wasPaused) this.resumeClock();
    });
  }

  resetPuzzle() {
    this.engine.reset();
    this.hintsLeft = Math.max(0, this.app.settings.hintsPerLevel);
    this.hintsUsed = 0;
    this.timeMs = 0;
    this.runStart = null;
    this.started = false;
    this.finished = false;
    this.paused = false;
    this.board.resetVisual();
    this.board.sync(this.engine.blocks, { animate: false });
    this.board.setLocked(false);
    this.timeCard.classList.remove('hud-card--warn');
    this.app.saveManager.recordStat('restarts');
    this.updateHud();
    this.updateFooter();
    this.app.toast('Board reset. Take a fresh look.', '', 1800);
    announce('Puzzle restarted.');
  }

  showHint() {
    if (this.finished || this.hintBusy) return;
    if (this.hintsLeft <= 0) {
      this.app.audio.play('error');
      this.app.toast('No hints left for this puzzle. Restart to refresh them.', 'danger');
      return;
    }
    this.hintBusy = true;
    this.hintLabel.textContent = 'Thinking…';
    this.app.audio.play('select');
    setTimeout(() => {
      let hint = null;
      let result = null;
      try {
        ({ result, hint } = hintForState(this.engine.level, this.engine.snapshot(), { maxNodes: 350000, maxMoves: 60 }));
      } catch (err) {
        console.error('Hint solver failed', err);
      }
      this.hintBusy = false;
      this.hintLabel.textContent = `Hint (${this.hintsLeft})`;
      if (!hint || !result?.solvable) {
        this.app.toast('No hint available from this position — try restarting.', 'danger');
        return;
      }
      this.hintsLeft -= 1;
      this.hintsUsed += 1;
      this.app.saveManager.recordStat('hintsUsed');
      this.board.showHint(hint);
      const block = this.engine.getBlock(hint.blockId);
      const dist = Math.abs(hint.delta);
      const what = block?.target ? 'golden block' : 'glowing block';
      this.footer.innerHTML = `<span class="hint-chip">${icon('bulb')} Slide the ${what} ${dist} ${dist === 1 ? 'cell' : 'cells'} ${hint.direction}. Par: ${result.par} from here.</span>`;
      this.app.audio.play('star');
      announce(`Hint: slide the ${what} ${dist} cells ${hint.direction}.`);
      this.updateHud();
    }, 60);
  }

  startClock() {
    this.started = true;
    if (this.runStart) return;
    this.runStart = performance.now();
  }

  pauseClock() {
    if (!this.runStart) return;
    this.timeMs += performance.now() - this.runStart;
    this.runStart = null;
  }

  resumeClock() {
    if (this.finished || this.paused) return;
    if (this.started && !this.runStart) this.runStart = performance.now();
  }

  getElapsed() {
    return this.timeMs + (this.runStart ? performance.now() - this.runStart : 0);
  }

  tick() {
    if (!this.started || this.finished) return;
    if (this.paused) return;
    const elapsed = this.getElapsed();
    if (this.mode === 'timed') {
      const remaining = Math.max(0, this.limitMs - elapsed);
      this.timeValue.textContent = formatClock(remaining / 1000);
      this.timeCard.classList.toggle('hud-card--warn', remaining <= 30000);
      if (remaining <= 0) this.timeUp();
    } else {
      this.timeValue.textContent = formatTime(elapsed);
    }
  }

  updateHud() {
    if (!this.el) return;
    this.movesValue.innerHTML = `${this.engine.moveCount} <small id="hud-par">/ ${this.par || '—'}</small>`;
    this.parValue = this.el.querySelector('#hud-par');
    this.hintsValue.textContent = String(this.hintsLeft);
    this.hintLabel.textContent = this.hintBusy ? 'Thinking…' : `Hint (${this.hintsLeft})`;
    const undoBtn = this.el.querySelector('[data-act="undo"]');
    const redoBtn = this.el.querySelector('[data-act="redo"]');
    if (undoBtn) undoBtn.disabled = !this.engine.canUndo || this.finished;
    if (redoBtn) redoBtn.disabled = !this.engine.canRedo || this.finished;
    const hintBtn = this.el.querySelector('[data-act="hint"]');
    if (hintBtn) hintBtn.disabled = this.finished || this.hintsLeft <= 0 || this.hintBusy;
    if (this.mode === 'timed' && !this.started) this.timeValue.textContent = formatClock(this.limitSeconds);
    else if (!this.started) this.timeValue.textContent = '00:00';
  }

  updateFooter() {
    if (!this.footer || this.footer.querySelector('.hint-chip')) return;
    const par = this.par || '—';
    if (this.mode === 'timed') {
      this.footer.innerHTML = `${icon('timer')} Beat the clock — ${formatClock(this.limitSeconds)} to clear the lane.`;
    } else if (this.mode === 'minimum') {
      this.footer.innerHTML = `${icon('moves')} Minimum moves: three stars only at par ${par}.`;
    } else if (this.mode === 'daily') {
      this.footer.innerHTML = `${icon('calendar')} Daily challenge · par ${par} · three stars at par or better.`;
    } else if (this.mode === 'custom') {
      this.footer.innerHTML = `${icon('edit')} Custom puzzle · par ${par} · drag a block or use arrow keys.`;
    } else {
      this.footer.innerHTML = `${icon('moves')} Par ${par} · three stars at par or better · drag or arrow keys.`;
    }
  }

  starsFor(moves) {
    if (!this.par) return 3;
    if (this.mode === 'minimum') {
      if (moves <= this.par) return 3;
      if (moves <= this.par + 2) return 2;
      return 1;
    }
    if (moves <= this.par) return 3;
    if (moves <= this.par + Math.max(2, Math.ceil(this.par * 0.35))) return 2;
    return 1;
  }

  win() {
    if (this.finished) return;
    this.finished = true;
    this.pauseClock();
    clearInterval(this.interval);
    this.updateHud();
    const moves = this.engine.moveCount;
    const timeMs = Math.round(this.getElapsed());
    const stars = this.starsFor(moves);
    this.board.setLocked(true);
    this.app.audio.play('win');
    this.footer.innerHTML = `<span class="hint-chip">${icon('star')} Lane clear! ${moves} moves · ${formatTime(timeMs)}</span>`;
    announce(`Puzzle solved in ${moves} moves and ${formatTime(timeMs)}.`);

    let meta = { previousBest: null, isBest: false };
    if (this.mode === 'daily') {
      const first = this.app.saveManager.recordDaily(this.dailyKey, { stars, moves, timeMs });
      this.app.saveManager.update((s) => {
        s.stats.gamesWon += 1;
        s.stats.totalMoves += moves;
        s.stats.playTimeMs += timeMs;
        if (this.hintsUsed === 0) s.stats.noHintWins += 1;
        if (timeMs < 30000) s.stats.fastWins += 1;
      });
      this.timeRecorded = true;
      meta.first = first;
      meta.previousBest = null;
      meta.isBest = first;
      this.app.evaluateAchievements();
    } else if (this.mode === 'custom') {
      this.app.saveManager.update((s) => {
        s.stats.gamesWon += 1;
        s.stats.totalMoves += moves;
        s.stats.playTimeMs += timeMs;
        if (this.hintsUsed === 0) s.stats.noHintWins += 1;
        if (timeMs < 30000) s.stats.fastWins += 1;
      });
      this.timeRecorded = true;
      this.app.evaluateAchievements();
    } else {
      meta = this.app.recordCampaignWin(this.levelId, { stars, moves, timeMs, hintsUsed: this.hintsUsed });
      this.timeRecorded = true;
    }

    const delay = this.app.reducedMotion ? 120 : 620;
    this.exitTimer = setTimeout(() => this.board.animateExit(), 60);
    setTimeout(() => this.showVictory({ stars, moves, timeMs, meta }), delay + 260);
  }

  showVictory({ stars, moves, timeMs, meta }) {
    const title = stars === 3 ? 'Perfectly Clear' : stars === 2 ? 'Lane Cleared' : 'Solved';
    const subtitle = stars === 3
      ? (moves === this.par ? 'Par on the nose. Not a single wasted move.' : 'A clean, star-worthy escape.')
      : 'The golden block is free. A little polish will earn the next star.';
    const par = this.par || moves;
    const nextId = this.mode === 'classic' || this.mode === 'timed' || this.mode === 'minimum' ? getNextLevelId(this.levelId) : null;
    const bestLine = meta?.isBest
      ? `${icon('sparkle')} New personal best!`
      : meta?.previousBest != null
        ? `${icon('trophy')} Best: ${meta.previousBest} moves`
        : `${icon('trophy')} Your first finish on this board`;

    const actions = [];
    if (nextId && nextId <= this.app.saveManager.progress.unlocked) {
      actions.push({
        label: `Next · Level ${nextId}`,
        variant: 'primary',
        icon: 'right',
        autofocus: true,
        onClick: () => this.app.navigate(`#/game?level=${nextId}&mode=${this.mode}`),
      });
    }
    actions.push({ label: 'Replay', icon: 'restart', onClick: () => this.replay() });
    if (this.mode === 'daily') actions.push({ label: 'Daily', icon: 'calendar', onClick: () => this.app.navigate('#/daily') });
    else if (this.mode === 'custom') actions.push({ label: this.from === 'editor' ? 'Editor' : 'Levels', icon: this.from === 'editor' ? 'edit' : 'grid', onClick: () => this.app.navigate(this.from === 'editor' ? '#/editor' : '#/levels') });
    else actions.push({ label: 'Levels', icon: 'grid', onClick: () => this.app.navigate('#/levels') });

    this.app.modal({
      title,
      className: 'modal-card--victory',
      wide: false,
      dismissible: true,
      body: `
        <div class="victory-rays" aria-hidden="true"></div>
        <div class="victory-head">
          <div class="victory-emblem">${icon(stars === 3 ? 'trophy' : 'star')}</div>
          <p class="victory-sub">${escapeHtml(this.levelDef.name)}</p>
          <div class="victory-stars">${starRow(stars, { animate: true })}</div>
          <p class="victory-sub" style="max-width:34ch">${subtitle}</p>
        </div>
        <div class="victory-grid">
          <div class="victory-stat"><div class="victory-stat__label">Moves</div><div class="victory-stat__value">${moves}</div><div class="victory-stat__sub">par ${par}</div></div>
          <div class="victory-stat"><div class="victory-stat__label">Time</div><div class="victory-stat__value">${formatTime(timeMs)}</div><div class="victory-stat__sub">${this.mode === 'timed' ? 'limit ' + formatClock(this.limitSeconds) : 'this attempt'}</div></div>
          <div class="victory-stat"><div class="victory-stat__label">Stars</div><div class="victory-stat__value">${stars}/3</div><div class="victory-stat__sub">best kept</div></div>
        </div>
        <div class="victory-best">${bestLine}</div>
      `,
      actions,
      onClose: () => {
        this.board?.setLocked(true);
      },
    });
    [0, 1, 2].forEach((i) => {
      if (i < stars) setTimeout(() => this.app.audio.play('star'), 320 + i * 180);
    });
  }

  replay() {
    const hash = this.mode === 'custom'
      ? `#/game?mode=custom&id=${encodeURIComponent(this.customId)}&from=${this.from}`
      : this.mode === 'daily'
        ? `#/game?mode=daily&date=${this.dailyKey}`
        : `#/game?level=${this.levelId}&mode=${this.mode}`;
    this.app.navigate(hash);
  }

  timeUp() {
    if (this.finished) return;
    this.finished = true;
    this.pauseClock();
    clearInterval(this.interval);
    this.board.setLocked(true);
    this.app.audio.play('error');
    this.timeValue.textContent = '00:00';
    announce('Time is up.');
    this.app.modal({
      title: "Time's Up",
      body: `<p class="confirm-text">The clock ran out before the golden block reached the exit. Give it another run — you know the board now.</p>`,
      actions: [
        { label: 'Quit', variant: 'ghost', onClick: () => this.app.navigate('#/levels') },
        { label: 'Retry', variant: 'primary', icon: 'restart', autofocus: true, onClick: () => this.replay() },
      ],
      onClose: () => {},
    });
  }

  openPause() {
    if (this.finished || this.paused) return;
    this.paused = true;
    this.pauseClock();
    this.board.setLocked(true);
    const elapsed = this.getElapsed();
    this.app.modal({
      title: 'Paused',
      dismissible: true,
      body: `
        <p class="confirm-text">${escapeHtml(this.levelDef.name)}</p>
        <div class="victory-grid" style="margin-top:14px">
          <div class="victory-stat"><div class="victory-stat__label">Moves</div><div class="victory-stat__value">${this.engine.moveCount}</div><div class="victory-stat__sub">par ${this.par || '—'}</div></div>
          <div class="victory-stat"><div class="victory-stat__label">Time</div><div class="victory-stat__value">${formatTime(elapsed)}</div><div class="victory-stat__sub">${this.mode === 'timed' ? 'limit ' + formatClock(this.limitSeconds) : 'elapsed'}</div></div>
          <div class="victory-stat"><div class="victory-stat__label">Hints</div><div class="victory-stat__value">${this.hintsLeft}</div><div class="victory-stat__sub">remaining</div></div>
        </div>`,
      actions: [
        { label: 'Resume', variant: 'primary', icon: 'play', autofocus: true },
        { label: 'Restart', icon: 'restart', onClick: () => this.resetPuzzle() },
        {
          label: this.mode === 'custom' ? 'Editor' : 'Levels',
          icon: 'grid',
          onClick: () => this.app.navigate(this.mode === 'custom' ? (this.from === 'editor' ? '#/editor' : '#/levels') : '#/levels'),
        },
      ],
      onClose: () => {
        if (this.finished) return;
        this.paused = false;
        this.board?.setLocked(false);
        this.resumeClock();
      },
    });
  }

  onVisibility() {
    if (document.hidden) {
      if (this.started && !this.finished && !this.paused) {
        this.autoPaused = true;
        this.pauseClock();
      }
    } else if (this.autoPaused && !this.paused && !this.finished) {
      this.autoPaused = false;
      this.resumeClock();
    }
  }

  onKey(event) {
    if (event.target.closest('input, textarea, select')) return;
    if (this.app.modalOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.openPause();
    } else if (event.key === 'z' || event.key === 'u') {
      event.preventDefault();
      this.undo();
    } else if (event.key === 'y') {
      event.preventDefault();
      this.redo();
    } else if (event.key === 'h') {
      event.preventDefault();
      this.showHint();
    } else if (event.key === 'r') {
      event.preventDefault();
      this.confirmRestart();
    }
  }

  destroy() {
    clearInterval(this.interval);
    clearTimeout(this.exitTimer);
    window.removeEventListener('keydown', this._keyHandler);
    document.removeEventListener('visibilitychange', this._visibilityHandler);
    if (!this.timeRecorded && this.started) {
      const elapsed = Math.round(this.getElapsed());
      if (elapsed > 0) this.app.saveManager.recordStat('playTimeMs', elapsed);
      this.timeRecorded = true;
    }
    this.board?.destroy();
  }
}
