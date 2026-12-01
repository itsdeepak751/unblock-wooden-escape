import { icon, downloadFile, dateKey, formatDateShort } from '../utils/dom.js';

const HINT_OPTIONS = [0, 1, 2, 3, 5, 7];

export class SettingsScreen {
  constructor(app) {
    this.app = app;
    this.busy = false;
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen settings-screen';
    this.el = el;

    el.addEventListener('click', (event) => this.onClick(event));
    el.addEventListener('input', (event) => this.onInput(event));
    el.addEventListener('change', (event) => this.onChange(event));

    this.render();
    return el;
  }

  render() {
    const save = this.app.saveManager;
    const settings = save.settings;
    const data = save.data;
    const completed = Object.keys(data.progress.levels).length;
    const updated = data.updatedAt ? new Date(data.updatedAt) : null;
    const updatedLabel = updated && !Number.isNaN(updated.getTime()) ? formatDateShort(updated) : 'never';

    this.el.innerHTML = `
      <div class="screen__inner">
        <div class="topbar">
          <button class="icon-btn" type="button" data-action="back" aria-label="Back to menu">${icon('back')}</button>
          <div class="topbar__title">
            <h1>Settings</h1>
            <span class="tiny muted">Sound, motion and saved data</span>
          </div>
          <div class="topbar__spacer"></div>
          <div class="topbar__actions">
            <button class="icon-btn" type="button" data-action="stats" aria-label="View statistics">${icon('chart')}</button>
          </div>
        </div>

        <div class="settings-grid">
          <section class="card settings-card" aria-labelledby="set-sound">
            <div class="settings-card__head">${icon('sound')}<h2 id="set-sound">Sound &amp; motion</h2></div>
            <div class="field">
              <div class="field__text">
                <strong>Sound effects</strong>
                <span>Original wood, chime and UI sounds synthesized on device.</span>
              </div>
              <button class="switch" type="button" role="switch" aria-checked="${settings.sound}" aria-label="Sound effects" data-toggle="sound"></button>
            </div>
            <div class="field">
              <div class="field__text">
                <strong>Volume</strong>
                <span>Applies to every effect immediately.</span>
              </div>
              <div class="volume-row">
                <input class="range" type="range" min="0" max="100" step="1" value="${Math.round(settings.volume * 100)}"
                  aria-label="Sound volume" data-setting="volume" ${settings.sound ? '' : 'disabled'} />
                <output id="volume-output">${Math.round(settings.volume * 100)}%</output>
              </div>
            </div>
            <div class="field">
              <div class="field__text">
                <strong>Reduced motion</strong>
                <span>Minimal sliding and exit animations. Your device preference is respected automatically.</span>
              </div>
              <button class="switch" type="button" role="switch" aria-checked="${settings.reducedMotion}" aria-label="Reduced motion" data-toggle="reducedMotion"></button>
            </div>
          </section>

          <section class="card settings-card" aria-labelledby="set-gameplay">
            <div class="settings-card__head">${icon('bulb')}<h2 id="set-gameplay">Gameplay</h2></div>
            <div class="field">
              <div class="field__text">
                <strong>Hints per puzzle</strong>
                <span>Hints refresh whenever you restart a board.</span>
              </div>
              <select class="select" aria-label="Hints per puzzle" data-setting="hintsPerLevel">
                ${HINT_OPTIONS.map((n) => `<option value="${n}" ${settings.hintsPerLevel === n ? 'selected' : ''}>${n === 0 ? 'Off' : n}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <div class="field__text">
                <strong>Difficulty comfort</strong>
                <span>Stars are earned against the solver-verified par for each puzzle. Three stars means par or better.</span>
              </div>
              <span class="chip chip--gold">${completed}/100 solved</span>
            </div>
            <div class="settings-actions">
              <button class="btn btn--ghost btn--sm" type="button" data-action="levels">${icon('grid')} Campaign</button>
              <button class="btn btn--ghost btn--sm" type="button" data-action="daily">${icon('calendar')} Daily</button>
            </div>
          </section>

          <section class="card settings-card" aria-labelledby="set-data">
            <div class="settings-card__head">${icon('download')}<h2 id="set-data">Saved data</h2></div>
            <div class="field">
              <div class="field__text">
                <strong>Backup</strong>
                <span>Export progress, settings, achievements and custom puzzles as a single JSON file.</span>
              </div>
            </div>
            <div class="settings-actions">
              <button class="btn btn--ghost btn--sm" type="button" data-action="export">${icon('download')} Export</button>
              <button class="btn btn--ghost btn--sm" type="button" data-action="import">${icon('upload')} Import</button>
            </div>
            <div class="divider"></div>
            <div class="field">
              <div class="field__text">
                <strong>Reset progress</strong>
                <span>Clears stars and level unlocks. Settings and custom puzzles are kept.</span>
              </div>
              <button class="btn btn--danger btn--sm" type="button" data-action="reset-progress">${icon('restart')} Reset</button>
            </div>
            <div class="field">
              <div class="field__text">
                <strong>Reset everything</strong>
                <span>Restores the app to first launch, including settings and custom puzzles.</span>
              </div>
              <button class="btn btn--danger btn--sm" type="button" data-action="reset-all">${icon('trash')} Erase</button>
            </div>
            <p class="tiny muted" style="margin-top:12px">Last saved ${updatedLabel} · local to this device.</p>
            <input type="file" accept="application/json,.json" class="hidden" id="import-file" aria-hidden="true" tabindex="-1" />
          </section>

          <section class="card settings-card" aria-labelledby="set-about">
            <div class="settings-card__head">${icon('info')}<h2 id="set-about">About</h2></div>
            <p class="about-text">
              <strong>UNBLOCK: Wooden Escape</strong> is a handcrafted sliding-block puzzle.
              One hundred campaign levels are generated from solved positions and verified by an exact solver,
              so every par is a true minimum. The same codebase runs in the browser, on Windows and on Android,
              and every puzzle works offline.
            </p>
            <div class="divider"></div>
            <dl>
              <div class="stat-line"><dt>Version</dt><dd>1.0.0</dd></div>
              <div class="stat-line"><dt>Campaign</dt><dd>100 puzzles · 5 tiers</dd></div>
              <div class="stat-line"><dt>Daily pool</dt><dd>45 verified puzzles</dd></div>
              <div class="stat-line"><dt>Storage</dt><dd>On this device</dd></div>
              <div class="stat-line"><dt>Network</dt><dd>Not required</dd></div>
            </dl>
            <p class="tiny muted" style="margin-top:12px">
              All art, textures and sound are generated locally. No tracking, no accounts, no external requests.
            </p>
          </section>
        </div>

        <div class="row" style="justify-content:center;margin-top:24px">
          <button class="btn btn--ghost btn--sm" type="button" data-action="back">${icon('back')} Back to menu</button>
        </div>
      </div>`;
  }

  onClick(event) {
    const toggle = event.target.closest('[data-toggle]');
    if (toggle) {
      const key = toggle.dataset.toggle;
      const next = !this.app.settings[key];
      this.app.updateSettings({ [key]: next });
      this.app.audio.play('click');
      if (key === 'sound' && next) this.app.audio.play('star');
      this.render();
      return;
    }

    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;
    this.app.audio.play('click');

    switch (action) {
      case 'back': this.app.navigate('#/menu'); break;
      case 'stats': this.app.navigate('#/stats'); break;
      case 'levels': this.app.navigate('#/levels'); break;
      case 'daily': this.app.navigate('#/daily'); break;
      case 'export': this.exportBackup(); break;
      case 'import': this.el.querySelector('#import-file')?.click(); break;
      case 'reset-progress': this.confirmReset(false); break;
      case 'reset-all': this.confirmReset(true); break;
      default: break;
    }
  }

  onInput(event) {
    if (event.target.matches('[data-setting="volume"]')) {
      const value = Math.max(0, Math.min(100, Number(event.target.value) || 0));
      this.app.updateSettings({ volume: value / 100 });
      const output = this.el.querySelector('#volume-output');
      if (output) output.textContent = `${value}%`;
      this.app.audio.play('select');
    }
  }

  onChange(event) {
    const setting = event.target.dataset.setting;
    if (setting === 'hintsPerLevel') {
      const value = Number(event.target.value) || 0;
      this.app.updateSettings({ hintsPerLevel: value });
      this.app.toast(value ? `${value} hint${value === 1 ? '' : 's'} per puzzle.` : 'Hints turned off.', '', 1800);
    } else if (setting === 'volume') {
      this.onInput(event);
    }

    if (event.target.id === 'import-file') {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (file) this.importBackup(file);
    }
  }

  exportBackup() {
    try {
      const stamp = dateKey();
      downloadFile(`unblock-backup-${stamp}.json`, this.app.saveManager.exportBackup());
      this.app.toast('Backup exported.', 'gold');
    } catch (err) {
      console.error(err);
      this.app.toast('Could not export the backup.', 'danger');
    }
  }

  async importBackup(file) {
    if (this.busy) return;
    if (file.size > 2 * 1024 * 1024) {
      this.app.toast('That file is too large to be an UNBLOCK backup.', 'danger');
      return;
    }
    let text = '';
    try {
      text = await file.text();
    } catch {
      this.app.toast('That file could not be read.', 'danger');
      return;
    }
    const confirmed = await this.app.confirm({
      title: 'Import backup?',
      message: 'This replaces your current progress, settings, achievements and custom puzzles with the contents of the file.',
      confirmLabel: 'Import',
      cancelLabel: 'Cancel',
      danger: true,
    });
    if (!confirmed) return;
    this.busy = true;
    const result = this.app.saveManager.importBackup(text);
    this.busy = false;
    if (!result.ok) {
      this.app.toast(result.error || 'The backup could not be imported.', 'danger', 4200);
      this.app.audio.play('error');
      return;
    }
    this.app.applySettings();
    this.app.evaluateAchievements();
    this.app.audio.play('unlock');
    this.app.toast('Backup imported.', 'gold');
    this.render();
  }

  async confirmReset(everything) {
    const confirmed = await this.app.confirm({
      title: everything ? 'Erase all data?' : 'Reset progress?',
      message: everything
        ? 'Every star, unlock, statistic, achievement and custom puzzle will be removed. Settings return to their defaults. This cannot be undone.'
        : 'Stars and level unlocks will be cleared. Your settings, statistics and custom puzzles are kept. This cannot be undone.',
      confirmLabel: everything ? 'Erase everything' : 'Reset progress',
      cancelLabel: 'Keep my data',
      danger: true,
    });
    if (!confirmed) return;
    if (everything) {
      this.app.saveManager.resetAll();
    } else {
      this.app.saveManager.resetProgress();
      this.app.saveManager.update((s) => {
        s.stats.gamesStarted = 0;
        s.stats.gamesWon = 0;
        s.stats.totalMoves = 0;
        s.stats.playTimeMs = 0;
        s.stats.hintsUsed = 0;
        s.stats.undos = 0;
        s.stats.restarts = 0;
        s.stats.noHintWins = 0;
        s.stats.fastWins = 0;
        s.stats.dailyCompletions = 0;
        s.stats.lastDailyDate = null;
        s.stats.dailyStreak = 0;
        s.daily = {};
      });
    }
    this.app.applySettings();
    this.app.audio.play('undo');
    this.app.toast(everything ? 'All data erased.' : 'Progress reset.', 'gold');
    this.render();
  }

  destroy() {
    this.el = null;
  }
}
