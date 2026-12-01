import { icon, starRow } from '../utils/dom.js';
import { CAMPAIGN, TOTAL_LEVELS, getLevel } from '../levels/index.js';
import { totalStars } from '../game/achievements.js';

const MINI_BLOCKS = [
  { x: 0, y: 2, w: 2, h: 1, target: true },
  { x: 3, y: 0, w: 1, h: 3, tone: 1 },
  { x: 4, y: 0, w: 2, h: 1, tone: 5 },
  { x: 2, y: 3, w: 1, h: 3, tone: 2 },
  { x: 3, y: 3, w: 3, h: 1, tone: 0 },
  { x: 0, y: 5, w: 2, h: 1, tone: 4 },
  { x: 5, y: 4, w: 1, h: 2, tone: 6 },
  { x: 1, y: 4, w: 1, h: 1, tone: 3 },
];

export class MenuScreen {
  constructor(app) {
    this.app = app;
  }

  mount() {
    const save = this.app.saveManager;
    const stars = totalStars(save.data);
    const completed = Object.keys(save.progress.levels).length;
    const unlocked = save.progress.unlocked;
    const lastPlayed = save.progress.lastPlayed;

    let playLevel = 1;
    for (let i = 1; i <= Math.min(unlocked, TOTAL_LEVELS); i += 1) {
      if (!save.progress.levels[i]) { playLevel = i; break; }
      playLevel = Math.min(i + 1, TOTAL_LEVELS);
    }
    const continueLevel = lastPlayed || playLevel;
    const continueData = save.progress.levels[continueLevel];
    const continueTitle = `Continue · Level ${continueLevel}`;
    const continueSub = continueData
      ? `${getLevel(continueLevel)?.name ?? 'Puzzle'} · ${continueData.stars}/3 stars`
      : `${getLevel(continueLevel)?.name ?? 'Puzzle'} · Not yet solved`;
    const levelName = getLevel(playLevel)?.name ?? 'Puzzle';
    const percent = Math.round((completed / TOTAL_LEVELS) * 100);

    const el = document.createElement('div');
    el.className = 'screen';
    el.innerHTML = `
      <div class="screen__inner">
        <div class="home">
          <div class="home__hero">
            <div class="home__brand">
              <div class="wordmark"><span>U</span><span>N</span><span>B</span><span>L</span><span>O</span><span>C</span><span>K</span></div>
              <div class="logo-sub">Wooden Escape</div>
              <p class="home__tagline">A premium wooden brain-teaser. Slide the pieces, open the lane, and guide the golden block to the light — one hundred handcrafted puzzles deep.</p>
            </div>

            <div class="puzzle-art" aria-hidden="true">
              <div class="puzzle-art__grid" id="menu-art"></div>
              <div class="puzzle-art__exit" style="top: calc(8px + (100% - 16px) / 6 * 2 + 8px)"></div>
            </div>

            <div class="home__progress">
              <div class="grow">
                <div class="home__progress-label"><span>Campaign</span><span>${completed} / ${TOTAL_LEVELS}</span></div>
                <div class="progress"><i style="width:${percent}%"></i></div>
              </div>
              <div class="home__stats">${icon('star')} ${stars} <span class="muted">/ 300</span></div>
            </div>
          </div>

          <div class="home__panel">
            <div class="menu-list">
              ${lastPlayed ? `
              <button class="menu-btn menu-btn--primary" type="button" data-action="continue">
                <span class="menu-btn__icon">${icon('play')}</span>
                <span class="menu-btn__text"><strong>${continueTitle}</strong><span>${continueSub}</span></span>
                <span class="menu-btn__chev">${icon('right')}</span>
              </button>` : ''}
              <button class="menu-btn ${lastPlayed ? '' : 'menu-btn--primary'}" type="button" data-action="play">
                <span class="menu-btn__icon">${icon(lastPlayed ? 'grid' : 'play')}</span>
                <span class="menu-btn__text"><strong>${lastPlayed ? 'Play Campaign' : 'Play'}</strong><span>Level ${playLevel} · ${levelName}</span></span>
                <span class="menu-btn__chev">${icon('right')}</span>
              </button>
              <button class="menu-btn" type="button" data-action="daily">
                <span class="menu-btn__icon">${icon('calendar')}</span>
                <span class="menu-btn__text"><strong>Daily Challenge</strong><span>A fresh puzzle every day</span></span>
                <span class="menu-btn__chev">${icon('right')}</span>
              </button>
              <button class="menu-btn" type="button" data-action="levels">
                <span class="menu-btn__icon">${icon('grid')}</span>
                <span class="menu-btn__text"><strong>Level Selection</strong><span>${completed} solved · ${unlocked} unlocked</span></span>
                <span class="menu-btn__chev">${icon('right')}</span>
              </button>
              <div class="row gap-8">
                <button class="menu-btn" type="button" data-action="stats" style="flex:1">
                  <span class="menu-btn__icon">${icon('chart')}</span>
                  <span class="menu-btn__text"><strong>Statistics</strong><span>${stars} stars earned</span></span>
                </button>
                <button class="menu-btn" type="button" data-action="settings" style="flex:1">
                  <span class="menu-btn__icon">${icon('gear')}</span>
                  <span class="menu-btn__text"><strong>Settings</strong><span>Sound · motion · data</span></span>
                </button>
              </div>
              <button class="menu-btn" type="button" data-action="editor">
                <span class="menu-btn__icon">${icon('edit')}</span>
                <span class="menu-btn__text"><strong>Level Editor</strong><span>Design, validate and share puzzles</span></span>
                <span class="menu-btn__chev">${icon('right')}</span>
              </button>
            </div>

            <div class="menu-foot">
              <span>v1.0 · Offline · ${save.data.customPuzzles.length ? `${save.data.customPuzzles.length} custom` : 'No custom puzzles yet'}</span>
              <span class="menu-foot__icons">
                <button class="icon-btn icon-btn--sm" type="button" data-action="sound" aria-label="${save.settings.sound ? 'Mute sound' : 'Enable sound'}">${icon(save.settings.sound ? 'sound' : 'mute')}</button>
              </span>
            </div>
          </div>
        </div>
      </div>`;

    const art = el.querySelector('#menu-art');
    for (const b of MINI_BLOCKS) {
      const block = document.createElement('span');
      block.className = `mini-block ${b.target ? 'mini-block--target' : ''}`;
      if (b.tone != null) {
        const tones = [
          ['#d3a36b', '#986333'], ['#9c6a40', '#633a20'], ['#c08a52', '#83542a'], ['#ad7147', '#713f24'],
          ['#bb6f49', '#763a24'], ['#cba874', '#92703f'], ['#94553a', '#5d2d1c'], ['#a9935c', '#6f5c33'],
        ];
        block.style.setProperty('--mini-hi', tones[b.tone][0]);
        block.style.setProperty('--mini-lo', tones[b.tone][1]);
      }
      block.style.left = `${(b.x / 6) * 100}%`;
      block.style.top = `${(b.y / 6) * 100}%`;
      block.style.width = `${(b.w / 6) * 100}%`;
      block.style.height = `${(b.h / 6) * 100}%`;
      block.style.transform = 'scale(0.94)';
      art.appendChild(block);
    }

    el.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      this.app.audio.play('click');
      const action = btn.dataset.action;
      switch (action) {
        case 'continue': this.app.navigate(`#/game?level=${continueLevel}&mode=classic`); break;
        case 'play': this.app.navigate(`#/game?level=${playLevel}&mode=classic`); break;
        case 'daily': this.app.navigate('#/daily'); break;
        case 'levels': this.app.navigate('#/levels'); break;
        case 'stats': this.app.navigate('#/stats'); break;
        case 'settings': this.app.navigate('#/settings'); break;
        case 'editor': this.app.navigate('#/editor'); break;
        case 'sound': {
          const enabled = this.app.toggleSound();
          btn.innerHTML = icon(enabled ? 'sound' : 'mute');
          btn.setAttribute('aria-label', enabled ? 'Mute sound' : 'Enable sound');
          break;
        }
        default: break;
      }
    });

    // keyboard shortcut: Enter on primary
    this.el = el;
    return el;
  }

  destroy() {
    this.el = null;
  }
}
