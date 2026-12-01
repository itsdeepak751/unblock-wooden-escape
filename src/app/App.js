import { SaveManager } from '../storage/SaveManager.js';
import { AudioManager } from '../audio/AudioManager.js';
import { icon, trapFocus } from '../utils/dom.js';
import { SplashScreen } from '../screens/SplashScreen.js';
import { MenuScreen } from '../screens/MenuScreen.js';
import { LevelsScreen } from '../screens/LevelsScreen.js';
import { GameScreen } from '../screens/GameScreen.js';
import { SettingsScreen } from '../screens/SettingsScreen.js';
import { StatsScreen } from '../screens/StatsScreen.js';
import { DailyScreen } from '../screens/DailyScreen.js';
import { EditorScreen } from '../screens/EditorScreen.js';

const ROUTES = {
  splash: SplashScreen,
  menu: MenuScreen,
  levels: LevelsScreen,
  game: GameScreen,
  settings: SettingsScreen,
  stats: StatsScreen,
  daily: DailyScreen,
  editor: EditorScreen,
};

export function parseHash(hash = window.location.hash) {
  const clean = (hash || '#/menu').replace(/^#\/?/, '');
  const [path, query = ''] = clean.split('?');
  const name = path || 'menu';
  const params = new URLSearchParams(query);
  return { name, params };
}

export class App {
  constructor(root) {
    this.root = root;
    this.modalLayer = document.getElementById('modal-layer');
    this.toastLayer = document.getElementById('toast-layer');
    this.saveManager = new SaveManager({ totalLevels: 100 });
    this.audio = new AudioManager({
      enabled: this.saveManager.settings.sound,
      volume: this.saveManager.settings.volume,
    });
    this.current = null;
    this.currentRoute = null;
    this.modalCleanup = null;
    this.modalOnClose = null;
    this.modalOpen = false;
    this.pendingToasts = [];
    this._hashHandler = () => this.route();
    this.applySettings();
  }

  start() {
    if (!window.location.hash) {
      this.navigate('#/splash', { replace: true });
    } else {
      this.route();
    }
    window.addEventListener('hashchange', this._hashHandler);
    this.installNativeBack();
    if (this.saveManager.recovered) {
      setTimeout(() => this.toast('Save data was damaged and has been reset. A backup copy was kept.', 'danger', 5200), 900);
    }
    // Unlock audio on the first interaction (browser autoplay policy).
    const unlock = () => {
      this.audio.init();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
  }

  async installNativeBack() {
    try {
      if (!window.Capacitor?.isNativePlatform?.()) return;
      const { App: NativeApp } = await import('@capacitor/app');
      NativeApp.addListener('backButton', () => this.handleHardwareBack());
    } catch {
      /* web / electron: browser history handles it */
    }
  }

  handleHardwareBack() {
    if (this.modalOpen) { this.closeModal(); return; }
    const route = this.currentRoute;
    if (route?.name === 'game' || route?.name === 'editor') {
      this.navigate(route.name === 'editor' ? '#/menu' : '#/levels', { replace: true });
      return;
    }
    if (route?.name !== 'menu' && route?.name !== 'splash') {
      this.navigate('#/menu', { replace: true });
      return;
    }
    window.history.back();
  }

  route() {
    const route = parseHash();
    this.currentRoute = route;
    const Screen = ROUTES[route.name];
    if (!Screen) {
      this.navigate('#/menu', { replace: true });
      return;
    }
    this.closeModal();
    if (this.current?.destroy) {
      try { this.current.destroy(); } catch (err) { console.error('Screen cleanup failed', err); }
    }
    this.root.innerHTML = '';
    try {
      const screen = new Screen(this, route.params);
      this.current = screen;
      const el = screen.mount();
      if (el) this.root.appendChild(el);
      this.root.classList.remove('app--error');
    } catch (err) {
      console.error(err);
      this.root.innerHTML = `<div class="screen screen--center"><div class="screen__inner"><div class="card" style="text-align:center;max-width:420px"><h1>Something went wrong</h1><p class="muted" style="margin:10px 0 18px">The screen could not be opened. Your progress is safe.</p><button class="btn btn--primary" data-action="menu">Back to menu</button></div></div></div>`;
      this.root.querySelector('[data-action="menu"]')?.addEventListener('click', () => this.navigate('#/menu', { replace: true }));
    }
    window.scrollTo(0, 0);
  }

  navigate(hash, { replace = false } = {}) {
    const target = hash.startsWith('#') ? hash : `#/${hash.replace(/^\/?/, '')}`;
    if (window.location.hash === target) {
      this.route();
      return;
    }
    if (replace) {
      const url = new URL(window.location.href);
      url.hash = target;
      window.location.replace(url.toString());
      // location.replace does not always emit hashchange when the path is the same
      setTimeout(() => { if (window.location.hash === target) this.route(); }, 0);
    } else {
      window.location.hash = target;
    }
  }

  goBack(fallback = '#/menu') {
    if (window.history.length > 1) window.history.back();
    else this.navigate(fallback, { replace: true });
  }

  get settings() { return this.saveManager.settings; }

  applySettings() {
    const settings = this.settings;
    if (settings.reducedMotion) document.documentElement.dataset.reducedMotion = 'true';
    else delete document.documentElement.dataset.reducedMotion;
    this.audio.configure({ enabled: settings.sound, volume: settings.volume });
  }

  get reducedMotion() {
    if (this.settings.reducedMotion) return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }

  updateSettings(partial) {
    Object.assign(this.saveManager.settings, partial);
    this.saveManager.save();
    this.applySettings();
  }

  toggleSound() {
    const next = !this.settings.sound;
    this.updateSettings({ sound: next });
    if (next) this.audio.play('click');
    return next;
  }

  evaluateAchievements() {
    import('../game/achievements.js').then(({ evaluateAchievements }) => {
      const unlocked = evaluateAchievements(this.saveManager.data);
      if (unlocked.length) {
        this.saveManager.save();
        unlocked.forEach((a, i) => {
          setTimeout(() => {
            this.audio.play('unlock');
            this.toast(`${icon('trophy')} Achievement: ${a.name}`, 'gold', 3200, true);
          }, 1200 + i * 700);
        });
      }
    });
  }

  modal({ title = '', body = '', actions = [], dismissible = true, wide = false, className = '', onClose = null }) {
    this.closeModal();
    this.modalOpen = true;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';

    const card = document.createElement('div');
    card.className = `modal-card ${wide ? 'modal-card--wide' : ''} ${className}`;
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-label', title || 'Dialog');

    const head = document.createElement('div');
    head.className = 'modal-head';
    head.innerHTML = `<h2>${title}</h2>`;
    if (dismissible) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'icon-btn icon-btn--sm';
      closeBtn.setAttribute('aria-label', 'Close dialog');
      closeBtn.innerHTML = icon('close');
      closeBtn.addEventListener('click', () => this.closeModal());
      head.appendChild(closeBtn);
    }
    card.appendChild(head);

    const bodyEl = document.createElement('div');
    bodyEl.className = 'modal-body';
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else if (body) bodyEl.appendChild(body);
    card.appendChild(bodyEl);

    if (actions.length) {
      const actionRow = document.createElement('div');
      actionRow.className = `modal-actions ${actions.length > 1 ? 'modal-actions--row' : ''}`;
      for (const action of actions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn ${action.variant === 'primary' ? 'btn--primary' : action.variant === 'danger' ? 'btn--danger' : 'btn--ghost'}`;
        btn.innerHTML = `${action.icon ? icon(action.icon) : ''}<span>${action.label}</span>`;
        if (action.autofocus) btn.dataset.autofocus = 'true';
        btn.addEventListener('click', () => {
          // Run the action before closing so confirmation dialogs settle their
          // promise as "confirmed" — closeModal() invokes onClose (cancel).
          action.onClick?.();
          if (action.keepOpen !== true) this.closeModal();
        });
        actionRow.appendChild(btn);
      }
      card.appendChild(actionRow);
    }

    this.modalLayer.append(backdrop, card);
    const onKey = (e) => {
      if (e.key === 'Escape' && dismissible) {
        e.preventDefault();
        this.closeModal();
      }
    };
    backdrop.addEventListener('click', () => { if (dismissible) this.closeModal(); });
    card.addEventListener('keydown', onKey);
    this.modalCleanup = trapFocus(card);
    this.modalOnClose = onClose;
    return { card, body: bodyEl, close: () => this.closeModal() };
  }

  closeModal() {
    if (!this.modalOpen) return;
    this.modalOpen = false;
    this.modalCleanup?.();
    this.modalCleanup = null;
    this.modalLayer.innerHTML = '';
    const onClose = this.modalOnClose;
    this.modalOnClose = null;
    onClose?.();
    if (this.pendingToasts.length) {
      const queued = this.pendingToasts;
      this.pendingToasts = [];
      // Defer one tick so a dialog opened immediately after this one still
      // gets priority; toast() will re-queue if a modal is open again.
      setTimeout(() => {
        for (const item of queued) this.toast(item.message, item.type, item.duration, item.allowHtml);
      }, 0);
    }
  }

  confirm({ title = 'Are you sure?', message = '', confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false }) {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      this.modal({
        title,
        body: `<p class="confirm-text">${message}</p>`,
        actions: [
          { label: cancelLabel, variant: 'ghost', onClick: () => finish(false) },
          { label: confirmLabel, variant: danger ? 'danger' : 'primary', autofocus: true, onClick: () => finish(true) },
        ],
        onClose: () => finish(false),
      });
    });
  }

  toast(message, type = '', duration = 2600, allowHtml = false) {
    // A dialog always owns the screen. Notifications raised while it is open
    // (for example an achievement unlocked at the moment of victory) are held
    // back so they cannot cover the dialog's title on short screens.
    if (this.modalOpen) {
      this.pendingToasts.push({ message, type, duration, allowHtml });
      if (this.pendingToasts.length > 5) this.pendingToasts.shift();
      return;
    }
    const el = document.createElement('div');
    el.className = `toast ${type ? `toast--${type}` : ''}`;
    if (allowHtml) el.innerHTML = message;
    else el.textContent = message;
    this.toastLayer.appendChild(el);
    while (this.toastLayer.children.length > 3) this.toastLayer.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('toast--leaving');
      setTimeout(() => el.remove(), 240);
    }, duration);
  }

  /** Shared completion bookkeeping for campaign levels. */
  recordCampaignWin(levelId, { stars, moves, timeMs, hintsUsed }) {
    const before = this.saveManager.data.progress.levels[levelId];
    const previousBest = before?.bestMoves ?? null;
    this.saveManager.completeLevel(levelId, { stars, moves, timeMs, hintsUsed });
    this.saveManager.recordStat('playTimeMs', timeMs);
    this.evaluateAchievements();
    return {
      previousBest,
      isBest: previousBest == null || moves < previousBest,
      unlockedNext: this.saveManager.progress.unlocked,
    };
  }
}
