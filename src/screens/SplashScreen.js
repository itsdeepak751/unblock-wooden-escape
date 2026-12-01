import { icon } from '../utils/dom.js';

export class SplashScreen {
  constructor(app) {
    this.app = app;
    this.timer = null;
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen screen--center splash';
    el.innerHTML = `
      <div class="splash__inner">
        <div class="splash__emblem" aria-hidden="true"><span class="gold-block"></span></div>
        <div>
          <div class="wordmark" aria-label="UNBLOCK"><span>U</span><span>N</span><span>B</span><span>L</span><span>O</span><span>C</span><span>K</span></div>
          <div class="logo-sub">Wooden Escape</div>
        </div>
        <p class="splash__tag">A quiet wooden puzzle. One golden way out.</p>
        <div class="splash__loader" role="progressbar" aria-label="Loading"><i></i></div>
        <p class="tiny muted" style="letter-spacing:.18em;text-transform:uppercase">Crafted in oak, walnut &amp; patience</p>
      </div>`;
    const delay = this.app.reducedMotion ? 350 : 1500;
    this.timer = setTimeout(() => {
      this.app.navigate('#/menu', { replace: true });
    }, delay);
    return el;
  }

  destroy() {
    clearTimeout(this.timer);
  }
}
