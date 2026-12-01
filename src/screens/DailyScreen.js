import { icon, starRow, formatTime, formatDateLong, formatDateShort, dateKey, addDays, escapeHtml } from '../utils/dom.js';
import { getDailyPuzzle } from '../levels/index.js';

export class DailyScreen {
  constructor(app) {
    this.app = app;
  }

  mount() {
    const el = document.createElement('div');
    el.className = 'screen daily-screen';
    this.el = el;

    const save = this.app.saveManager;
    const today = new Date();
    const todayKey = dateKey(today);
    const puzzle = getDailyPuzzle(today);
    const record = save.data.daily[todayKey];
    const streak = save.stats.dailyStreak;
    const completedToday = Boolean(record?.completed);

    const days = [];
    for (let offset = -6; offset <= 0; offset += 1) {
      const date = addDays(today, offset);
      const key = dateKey(date);
      days.push({ date, key, record: save.data.daily[key], isToday: offset === 0 });
    }

    const history = Object.entries(save.data.daily)
      .filter(([, value]) => value?.completed)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 12);

    el.innerHTML = `
      <div class="screen__inner">
        <div class="topbar">
          <button class="icon-btn" type="button" data-action="back" aria-label="Back to menu">${icon('back')}</button>
          <div class="topbar__title">
            <h1>Daily Challenge</h1>
            <span class="tiny muted">One board, every day, the same for everyone</span>
          </div>
          <div class="topbar__spacer"></div>
          <div class="topbar__actions">
            <button class="icon-btn" type="button" data-action="levels" aria-label="Open campaign">${icon('grid')}</button>
          </div>
        </div>

        <div class="daily-layout">
          <div class="stack gap-16">
            <section class="daily-hero" aria-labelledby="daily-title">
              <div class="daily-date">${icon('calendar')} ${formatDateLong(today)}</div>
              <h1 id="daily-title">${escapeHtml(puzzle.name || 'Daily Puzzle')}</h1>
              <p>
                ${completedToday
                  ? `You cleared today's board in ${record.moves} moves. Come back tomorrow for a fresh cut of wood.`
                  : 'A single handpicked board, identical on every device. Clear it to extend your streak and collect up to three stars.'}
              </p>
              <div class="row gap-16" style="flex-wrap:wrap;align-items:center">
                <button class="btn btn--primary btn--lg" type="button" data-action="play">
                  ${icon(completedToday ? 'restart' : 'play')} ${completedToday ? 'Replay today' : "Play today's puzzle"}
                </button>
                ${completedToday ? `<div class="victory-stars" style="margin:0">${starRow(record.stars)}</div>` : ''}
              </div>
              <div class="daily-streak">
                ${icon('flame')}
                <div>
                  <strong>${streak} ${streak === 1 ? 'day' : 'days'}</strong>
                  <span>current streak${save.stats.dailyCompletions ? ` · ${save.stats.dailyCompletions} total` : ''}</span>
                </div>
              </div>
              <div class="tiny muted" style="margin-top:12px">
                Par ${puzzle.par ?? '—'} · ${puzzle.blocks?.length ?? 0} blocks · ${puzzle.cols}×${puzzle.rows}
                ${completedToday ? ` · Best ${record.moves} moves · ${formatTime(record.timeMs)}` : ''}
              </div>
            </section>

            <section class="card" style="padding:18px 20px" aria-labelledby="daily-week-title">
              <div class="row gap-8">
                <h2 id="daily-week-title" style="font-size:18px">This week</h2>
                <span class="grow"></span>
                <span class="tiny muted">${days.filter((d) => d.record?.completed).length} of 7 cleared</span>
              </div>
              <div class="daily-strip">
                ${days.map((day) => `
                  <div class="daily-day ${day.record?.completed ? 'daily-day--done' : ''} ${day.isToday ? 'daily-day--today' : ''}"
                    aria-label="${formatDateShort(day.date)}${day.record?.completed ? `, completed with ${day.record.stars} stars` : ', not completed'}">
                    <span class="tiny muted">${day.date.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                    <strong>${day.date.getDate()}</strong>
                    ${day.record?.completed ? starRow(day.record.stars) : '<span class="tiny muted">—</span>'}
                  </div>`).join('')}
              </div>
              <div class="daily-rules">
                ${icon('info')}
                <span>
                  The daily puzzle is chosen deterministically from a 45-puzzle pool, so every player sees the same
                  board on the same date. Complete it before local midnight to keep your streak alive. Replaying a
                  solved day keeps your best score.
                </span>
              </div>
            </section>
          </div>

          <div class="stack gap-16">
            <section class="card" style="padding:18px 20px" aria-labelledby="daily-how-title">
              <h2 id="daily-how-title" style="font-size:18px">How it works</h2>
              <ol class="editor-steps" style="font-size:12px">
                <li>Slide the golden block to the open exit lane.</li>
                <li>Every slide of a block counts as one move, regardless of distance.</li>
                <li>Match the verified par for three stars; a few extra slides still earn two.</li>
                <li>Your first finish each day extends the streak and is kept in the history below.</li>
              </ol>
              <div class="settings-actions">
                <button class="btn btn--ghost btn--sm" type="button" data-action="stats">${icon('chart')} Statistics</button>
                <button class="btn btn--ghost btn--sm" type="button" data-action="levels">${icon('grid')} Campaign</button>
              </div>
            </section>

            <section class="card" style="padding:18px 20px" aria-labelledby="daily-history-title">
              <div class="row gap-8">
                <h2 id="daily-history-title" style="font-size:18px">History</h2>
                <span class="grow"></span>
                <span class="chip">${history.length}${history.length === 12 ? '+' : ''}</span>
              </div>
              ${history.length ? `
                <div class="daily-history">
                  ${history.map(([key, value]) => `
                    <div class="daily-history__row">
                      <span>${formatDateShort(new Date(`${key}T12:00:00`))}</span>
                      <span class="tiny muted">${value.moves} moves · ${formatTime(value.timeMs)}</span>
                      ${starRow(value.stars)}
                    </div>`).join('')}
                </div>` : `
                <div class="empty-state" style="padding:26px 10px">
                  ${icon('calendar')}
                  <p class="small muted">Your completed dailies will be listed here.</p>
                </div>`}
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
      else if (action === 'levels') this.app.navigate('#/levels');
      else if (action === 'stats') this.app.navigate('#/stats');
      else if (action === 'play') this.app.navigate(`#/game?mode=daily&date=${todayKey}`);
    });

    return el;
  }

  destroy() {
    this.el = null;
  }
}
