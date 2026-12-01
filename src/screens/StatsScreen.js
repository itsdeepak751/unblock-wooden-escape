import { icon, starRow, formatTime, escapeHtml, formatDateShort } from '../utils/dom.js';
import { TIER_LIST, CAMPAIGN, TOTAL_LEVELS } from '../levels/index.js';
import { ACHIEVEMENTS, totalStars } from '../game/achievements.js';

function formatDuration(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  if (minutes > 0) return `${minutes}m ${String(total % 60).padStart(2, '0')}s`;
  return `${total}s`;
}

export class StatsScreen {
  constructor(app) {
    this.app = app;
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen stats-screen';
    this.el = el;

    const save = this.app.saveManager;
    const data = save.data;
    const progress = data.progress;
    const stats = data.stats;
    const levels = progress.levels;
    const completed = Object.keys(levels).length;
    const stars = totalStars(data);
    const perfect = Object.values(levels).filter((l) => l.stars === 3).length;
    const unlockedAchievements = ACHIEVEMENTS.filter((a) => data.achievements[a.id]).length;
    const averageStars = completed ? (stars / completed).toFixed(2) : '0.00';
    const days = Math.max(1, Math.round(stats.playTimeMs / 86400000));
    const recent = Object.entries(levels)
      .map(([id, record]) => ({ id: Number(id), ...record }))
      .sort((a, b) => String(b.completedAt || '').localeCompare(String(a.completedAt || '')) || b.id - a.id)
      .slice(0, 10);

    el.innerHTML = `
      <div class="screen__inner">
        <div class="topbar">
          <button class="icon-btn" type="button" data-action="back" aria-label="Back to menu">${icon('back')}</button>
          <div class="topbar__title">
            <h1>Statistics</h1>
            <span class="tiny muted">Every number is stored on this device</span>
          </div>
          <div class="topbar__spacer"></div>
          <div class="topbar__actions">
            <button class="icon-btn" type="button" data-action="settings" aria-label="Open settings">${icon('gear')}</button>
          </div>
        </div>

        <div class="stat-cards">
          <div class="stat-card">
            <div class="stat-card__top">${icon('grid')} Solved</div>
            <div class="stat-card__value">${completed}<small> / ${TOTAL_LEVELS}</small></div>
            <div class="stat-card__sub">${Math.round((completed / TOTAL_LEVELS) * 100)}% of the campaign</div>
          </div>
          <div class="stat-card">
            <div class="stat-card__top">${icon('star')} Stars</div>
            <div class="stat-card__value">${stars}<small> / 300</small></div>
            <div class="stat-card__sub">${perfect} perfect ${perfect === 1 ? 'board' : 'boards'}</div>
          </div>
          <div class="stat-card">
            <div class="stat-card__top">${icon('moves')} Moves</div>
            <div class="stat-card__value">${stats.totalMoves.toLocaleString()}</div>
            <div class="stat-card__sub">${stats.gamesWon} ${stats.gamesWon === 1 ? 'victory' : 'victories'} recorded</div>
          </div>
          <div class="stat-card">
            <div class="stat-card__top">${icon('timer')} Play time</div>
            <div class="stat-card__value">${formatDuration(stats.playTimeMs)}</div>
            <div class="stat-card__sub">Across ${days} ${days === 1 ? 'day' : 'days'}</div>
          </div>
        </div>

        <div class="stats-columns">
          <div class="stack gap-16">
            <section class="card" style="padding:18px 20px" aria-labelledby="tier-progress-title">
              <div class="row gap-8">
                <h2 id="tier-progress-title" style="font-size:18px">Tier progress</h2>
                <span class="grow"></span>
                <span class="chip">${stars} ${icon('star')}</span>
              </div>
              <div class="tier-progress">
                ${TIER_LIST.map((tier) => {
                  const tierLevels = CAMPAIGN.filter((l) => l.id >= tier.range[0] && l.id <= tier.range[1]);
                  const done = tierLevels.filter((l) => levels[l.id]).length;
                  const tierStars = tierLevels.reduce((sum, l) => sum + (levels[l.id]?.stars || 0), 0);
                  return `
                    <div class="tier-row">
                      <div class="tier-row__top">
                        <strong>${tier.label}</strong>
                        <span>${done}/20 · ${tierStars}/60 ${icon('star')}</span>
                      </div>
                      <div class="progress progress--thin"><i style="width:${(tierStars / 60) * 100}%"></i></div>
                    </div>`;
                }).join('')}
              </div>
              <div class="row gap-12" style="margin-top:16px;flex-wrap:wrap">
                <span class="tiny muted">Average ${averageStars} stars per solved board.</span>
                <span class="grow"></span>
                <button class="btn btn--ghost btn--sm" type="button" data-action="levels">${icon('grid')} View levels</button>
              </div>
            </section>

            <section class="card" style="padding:18px 20px" aria-labelledby="records-title">
              <div class="row gap-8">
                <h2 id="records-title" style="font-size:18px">Recent records</h2>
                <span class="grow"></span>
                <span class="tiny muted">Best kept per level</span>
              </div>
              ${recent.length ? `
                <table class="best-table">
                  <thead><tr><th>Level</th><th>Moves</th><th>Par</th><th>Time</th><th>Stars</th></tr></thead>
                  <tbody>
                    ${recent.map((r) => {
                      const level = CAMPAIGN.find((l) => l.id === r.id);
                      return `<tr>
                        <td>${r.id}. ${escapeHtml(level?.name || 'Puzzle')}${r.completedAt ? `<div class="tiny muted">${formatDateShort(new Date(r.completedAt))}</div>` : ''}</td>
                        <td>${r.bestMoves ?? '—'}</td>
                        <td>${level?.par ?? '—'}</td>
                        <td>${r.bestTimeMs ? formatTime(r.bestTimeMs) : '—'}</td>
                        <td>${starRow(r.stars)}</td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table>` : `
                <div class="empty-state" style="padding:28px 12px">
                  ${icon('target')}
                  <p class="small muted">No records yet. Solve your first puzzle and it will appear here.</p>
                  <button class="btn btn--primary btn--sm" type="button" data-action="play">${icon('play')} Play level 1</button>
                </div>`}
            </section>
          </div>

          <div class="stack gap-16">
            <section class="card" style="padding:18px 20px" aria-labelledby="detail-title">
              <h2 id="detail-title" style="font-size:18px">Details</h2>
              <dl style="margin-top:8px">
                <div class="stat-line"><dt>Games started</dt><dd>${stats.gamesStarted}</dd></div>
                <div class="stat-line"><dt>Victories</dt><dd>${stats.gamesWon}</dd></div>
                <div class="stat-line"><dt>Win rate</dt><dd>${stats.gamesStarted ? Math.min(100, Math.round((stats.gamesWon / stats.gamesStarted) * 100)) : 0}%</dd></div>
                <div class="stat-line"><dt>Hints used</dt><dd>${stats.hintsUsed}</dd></div>
                <div class="stat-line"><dt>Undos</dt><dd>${stats.undos}</dd></div>
                <div class="stat-line"><dt>Restarts</dt><dd>${stats.restarts}</dd></div>
                <div class="stat-line"><dt>No-hint wins</dt><dd>${stats.noHintWins}</dd></div>
                <div class="stat-line"><dt>Sub-30s wins</dt><dd>${stats.fastWins}</dd></div>
                <div class="stat-line"><dt>Daily streak</dt><dd>${stats.dailyStreak} ${stats.dailyStreak === 1 ? 'day' : 'days'}</dd></div>
                <div class="stat-line"><dt>Daily challenges</dt><dd>${stats.dailyCompletions}</dd></div>
              </dl>
            </section>

            <section class="card" style="padding:18px 20px" aria-labelledby="achievements-title">
              <div class="row gap-8">
                <h2 id="achievements-title" style="font-size:18px">Achievements</h2>
                <span class="grow"></span>
                <span class="chip chip--gold">${unlockedAchievements}/${ACHIEVEMENTS.length}</span>
              </div>
              <div class="achievement-grid">
                ${ACHIEVEMENTS.map((a) => {
                  const unlocked = Boolean(data.achievements[a.id]);
                  return `
                    <div class="achievement ${unlocked ? 'achievement--unlocked' : ''}" title="${escapeHtml(a.desc)}">
                      <div class="achievement__icon">${icon(unlocked ? a.icon : 'lock')}</div>
                      <div>
                        <div class="achievement__name">${escapeHtml(a.name)}</div>
                        <div class="achievement__desc">${escapeHtml(a.desc)}</div>
                      </div>
                    </div>`;
                }).join('')}
              </div>
            </section>
          </div>
        </div>

        <div class="row" style="justify-content:center;margin-top:24px">
          <button class="btn btn--ghost btn--sm" type="button" data-action="back">${icon('back')} Back to menu</button>
        </div>
      </div>`;

    el.addEventListener('click', (event) => {
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (!action) return;
      this.app.audio.play('click');
      if (action === 'back') this.app.navigate('#/menu');
      else if (action === 'settings') this.app.navigate('#/settings');
      else if (action === 'levels') this.app.navigate('#/levels');
      else if (action === 'play') this.app.navigate('#/game?level=1&mode=classic');
    });

    return el;
  }

  destroy() {
    this.el = null;
  }
}
