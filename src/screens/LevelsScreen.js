import { icon, starRow, escapeHtml } from '../utils/dom.js';
import { CAMPAIGN, TIER_LIST, TOTAL_LEVELS } from '../levels/index.js';
import { totalStars } from '../game/achievements.js';

export class LevelsScreen {
  constructor(app) {
    this.app = app;
    this.filter = 'all';
    this.mode = 'classic';
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen levels-screen';
    const save = this.app.saveManager;
    const completed = Object.keys(save.progress.levels).length;
    const stars = totalStars(save.data);
    const unlocked = save.progress.unlocked;

    el.innerHTML = `
      <div class="screen__inner">
        <div class="topbar">
          <button class="icon-btn" type="button" data-action="back" aria-label="Back to menu">${icon('back')}</button>
          <div class="topbar__title">
            <h1>Campaign</h1>
            <span class="tiny muted">100 puzzles · five tiers</span>
          </div>
          <div class="topbar__spacer"></div>
          <div class="topbar__actions">
            <button class="icon-btn" type="button" data-action="current" aria-label="Jump to current level">${icon('target')}</button>
          </div>
        </div>

        <div class="levels-summary">
          <div>
            <div class="levels-summary__big">${completed}<span class="muted" style="font-size:16px">/${TOTAL_LEVELS}</span></div>
            <div class="levels-summary__label">Solved</div>
          </div>
          <div>
            <div class="levels-summary__big">${stars}<span class="muted" style="font-size:16px">/300</span></div>
            <div class="levels-summary__label">Stars</div>
          </div>
          <div class="grow">
            <div class="home__progress-label"><span>Journey</span><span>${Math.round((completed / TOTAL_LEVELS) * 100)}%</span></div>
            <div class="progress"><i style="width:${(completed / TOTAL_LEVELS) * 100}%"></i></div>
          </div>
          <button class="btn btn--primary btn--sm" type="button" data-action="play-next">${icon('play')} Play</button>
        </div>

        <div class="segmented level-tabs" role="tablist" aria-label="Filter levels">
          <button type="button" role="tab" data-filter="all" aria-selected="true">All</button>
          ${TIER_LIST.map((t) => `<button type="button" role="tab" data-filter="${t.id}" aria-selected="false">${t.label}</button>`).join('')}
          <button type="button" role="tab" data-filter="custom" aria-selected="false">Custom</button>
        </div>

        <div class="row gap-8" style="flex-wrap:wrap;margin:0 0 16px">
          <span class="eyebrow">Challenge</span>
          <div class="segmented" role="group" aria-label="Game mode">
            <button type="button" data-mode="classic" aria-selected="true">Classic</button>
            <button type="button" data-mode="timed" aria-selected="false">Timed</button>
            <button type="button" data-mode="minimum" aria-selected="false">Minimum</button>
          </div>
          <span class="tiny muted" id="mode-description">Relaxed play. Three stars at par or better.</span>
        </div>

        <div id="levels-content"></div>
      </div>`;

    this.el = el;
    this.content = el.querySelector('#levels-content');
    this.modeDescription = el.querySelector('#mode-description');

    el.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-filter]');
      if (tab) {
        this.setFilter(tab.dataset.filter);
        return;
      }
      const modeBtn = event.target.closest('[data-mode]');
      if (modeBtn) {
        this.setMode(modeBtn.dataset.mode);
        return;
      }
      const tile = event.target.closest('[data-level]');
      if (tile) {
        const id = Number(tile.dataset.level);
        if (tile.getAttribute('aria-disabled') === 'true') {
          this.app.audio.play('error');
          this.app.toast(`Complete level ${id - 1} to unlock this puzzle.`, 'danger');
          return;
        }
        this.app.audio.play('click');
        this.app.navigate(`#/game?level=${id}&mode=${this.mode}`);
        return;
      }
      const custom = event.target.closest('[data-custom-id]');
      if (custom) {
        this.app.audio.play('click');
        this.app.navigate(`#/game?mode=custom&id=${encodeURIComponent(custom.dataset.customId)}`);
        return;
      }
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'back') this.app.navigate('#/menu');
      else if (action === 'current') {
        const current = el.querySelector('.level-tile--current');
        current?.scrollIntoView({ behavior: this.app.reducedMotion ? 'auto' : 'smooth', block: 'center' });
        current?.focus?.({ preventScroll: true });
      } else if (action === 'play-next') {
        this.app.navigate(`#/game?level=${unlocked}&mode=${this.mode}`);
      } else if (action === 'editor') {
        this.app.navigate('#/editor');
      }
    });

    this.renderContent();
    return el;
  }

  setFilter(filter) {
    this.filter = filter;
    for (const btn of this.el.querySelectorAll('[data-filter]')) {
      btn.setAttribute('aria-selected', String(btn.dataset.filter === filter));
    }
    this.renderContent();
  }

  setMode(mode) {
    if (!['classic', 'timed', 'minimum'].includes(mode) || mode === this.mode) return;
    this.mode = mode;
    for (const btn of this.el.querySelectorAll('[data-mode]')) {
      btn.setAttribute('aria-selected', String(btn.dataset.mode === mode));
    }
    const notes = {
      classic: 'Relaxed play. Three stars at par or better.',
      timed: 'Beat a clock scaled to the par.',
      minimum: 'Three stars only at the exact par.',
    };
    if (this.modeDescription) this.modeDescription.textContent = notes[mode];
    this.app.audio.play('click');
  }

  renderContent() {
    const save = this.app.saveManager;
    const unlocked = save.progress.unlocked;
    if (this.filter === 'custom') {
      this.content.innerHTML = this.renderCustom(save);
      return;
    }
    const tiers = this.filter === 'all' ? TIER_LIST : TIER_LIST.filter((t) => t.id === this.filter);
    this.content.innerHTML = tiers.map((tier) => {
      const levels = CAMPAIGN.filter((l) => l.id >= tier.range[0] && l.id <= tier.range[1]);
      const done = levels.filter((l) => save.progress.levels[l.id]).length;
      const tierStars = levels.reduce((sum, l) => sum + (save.progress.levels[l.id]?.stars || 0), 0);
      return `
        <section class="tier-section" id="tier-${tier.id}" aria-label="${tier.label} levels">
          <div class="tier-head">
            <h3>${tier.label}</h3>
            <span class="chip">${tier.range[0]}–${tier.range[1]}</span>
            <span class="tiny muted">${done}/20 solved · ${tierStars}/60 ${icon('star')}</span>
            <span class="tier-head__line"></span>
          </div>
          <div class="level-grid">
            ${levels.map((level) => this.renderTile(level, save, unlocked)).join('')}
          </div>
        </section>`;
    }).join('');

    const current = this.content.querySelector('.level-tile--current');
    if (this.filter === 'all' && current && window.innerWidth < 700) {
      // Keep the current puzzle visible without stealing focus.
      requestAnimationFrame(() => current.scrollIntoView({ block: 'nearest' }));
    }
  }

  renderTile(level, save, unlocked) {
    const record = save.progress.levels[level.id];
    const locked = level.id > unlocked;
    const current = level.id === unlocked && !record;
    const cls = ['level-tile'];
    if (record) cls.push('level-tile--done');
    if (current) cls.push('level-tile--current');
    if (locked) cls.push('level-tile--locked');
    const label = record
      ? `Level ${level.id}, ${level.name}, ${record.stars} stars, par ${level.par}`
      : locked
        ? `Level ${level.id}, locked. Complete level ${level.id - 1} first.`
        : `Level ${level.id}, ${level.name}, par ${level.par}, current`;
    return `
      <button class="${cls.join(' ')}" type="button" data-level="${level.id}"
        aria-label="${escapeHtml(label)}" ${locked ? 'aria-disabled="true"' : ''}
        title="${escapeHtml(`${level.name} · ${level.difficulty} · par ${level.par}`)}">
        <span class="level-tile__num">${level.id}</span>
        ${locked ? `<span class="lock-badge">${icon('lock')}</span>` : starRow(record?.stars || 0)}
        ${!locked && !record ? '<span class="level-tile__par">Start</span>' : ''}
      </button>`;
  }

  renderCustom(save) {
    if (!save.customPuzzles.length) {
      return `<div class="empty-state card card--flat">
        ${icon('edit')}
        <h3 style="font-size:18px">No custom puzzles yet</h3>
        <p class="small" style="max-width:38ch">Build a board in the level editor, ask the solver to validate it, and save it here to play any time.</p>
        <button class="btn btn--primary btn--sm" type="button" data-action="editor" style="margin-top:6px">${icon('edit')} Open Editor</button>
      </div>`;
    }
    return `<div class="custom-grid">
      ${save.customPuzzles.map((p) => `
        <button class="custom-card" type="button" data-custom-id="${escapeHtml(p.id)}" aria-label="Play custom puzzle ${escapeHtml(p.name)}">
          <span class="custom-card__icon">${icon('grid')}</span>
          <span class="custom-card__text">
            <strong>${escapeHtml(p.name)}</strong>
            <span>par ${p.level.par ?? '?'} · ${p.level.cols}×${p.level.rows}</span>
          </span>
          <span class="menu-btn__chev">${icon('play')}</span>
        </button>`).join('')}
    </div>
    <div class="row" style="justify-content:center;margin-top:16px">
      <button class="btn btn--ghost btn--sm" type="button" data-action="editor">${icon('edit')} Open Editor</button>
    </div>`;
  }

  destroy() {
    this.el = null;
    this.content = null;
  }
}
