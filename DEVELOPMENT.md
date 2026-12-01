# Development Guide

This document explains how UNBLOCK: Wooden Escape is put together and how to
work on it without breaking the parts that are easy to get wrong (move
legality, par values, rendering geometry and save compatibility).

## Stack and principles

| Layer | Choice | Why |
| --- | --- | --- |
| Build | Vite 6, plain ES modules | instant HMR, tiny offline bundle, no framework runtime |
| UI | Vanilla JS + template strings | full control over the wooden visual system |
| Persistence | `localStorage` | synchronous, offline, trivial backup/export |
| Audio | WebAudio oscillators/noise | no binary assets, instant load |
| Tests | Vitest (unit) + Playwright (E2E) | fast logic tests and real mouse/keyboard coverage |
| Windows | Electron 33 | same `dist/` bundle, hardened main process |
| Android | Capacitor 7 | same `dist/` bundle inside a native WebView |

Rules of the codebase:

1. **Game logic never touches the DOM.** `src/game/*` and `src/solver/*` run in
   Node for tests and level validation.
2. **Level data never contains code.** Levels are JSON; the solver reads them
   directly.
3. **No runtime network requests.** Fonts are system stacks; art is CSS or the
   generated sprite; sound is synthesised.
4. **Every campaign par is real.** Pars come from the solver, and the validator
   re-checks them on every run.

## Data flow

```
campaign.json ──► GameEngine(level) ──► BoardView.sync(engine.blocks)
                        │                        ▲
                        │ move/undo/redo         │ drag, keyboard
                        ▼                        │
                   move history            GameScreen.handleMove
                        │
                        └──► SaveManager.completeLevel / recordStat
```

A screen is created by the router, calls `render()` and `mount()`, and appends
its root element to `#app`. Screens that own timers or global listeners must
clean them up in `destroy()`; `App` calls it before routing away.

## The engine

Files: `src/game/Block.js`, `Collision.js`, `Movement.js`, `Board.js`,
`GameEngine.js`.

- A block is anchored at its **top-left cell** (`x`, `y`), with `length` and
  `orientation` (`h` | `v`).
- A move is **one slide of one block in one direction, any distance**. This is
  the definition used for par, hints, undo and statistics.
- `GameEngine.move(id, delta)`:
  - rejects `delta` that is not an integer or a move against the block's axis;
  - asks `slideRange()` for the legal distance in that direction;
  - rejects the move if it would leave the grid or overlap another block;
  - records `{ id, delta, axis, before, after }` for undo/redo;
  - returns a move descriptor or `null` (never throws for illegal player input).
- `GameEngine.isSolved()` is side-aware: the target block must sit in the exit
  lane (`row` for left/right, `col` for top/bottom) with its end cell adjacent to
  the exit edge. The target is horizontal on left/right exits and vertical on
  top/bottom exits.
- `snapshot()` returns plain data; use it in tests and for solver input.

`slideRange(block, blocks, cols, rows)` deliberately works with **plain objects**,
not `Block` instances. The renderer keeps shallow copies, so any code path that
calls `block.cells()` on a renderer copy will crash. Treat block objects as
`{ id, x, y, length, orientation, target, tone }` everywhere outside the engine.

## Solver and level pipeline

Files: `src/solver/BFS.js`, `src/solver/Solver.js`,
`scripts/generate-levels.mjs`, `scripts/validate-levels.mjs`.

- States are packed positions, hashed with `encodePositions()`.
- The search is a weighted A*/BFS with a lower-bound heuristic (target distance
  plus blocking pieces), a visited set and a node budget.
- `solveLevel(level)` returns `{ solvable, par, moves, explored, elapsedMs }`.
  Each move is `{ index, delta, distance, direction, orientation }`.
- Campaign levels are generated with a fixed seed and filtered for uniqueness,
  minimum par, tier-appropriate difficulty and a solvable target lane.
- `npm run levels:validate` re-solves all 100 levels, **replays** the solver's
  solution through a fresh `GameEngine`, checks the final target reaches the
  declared exit side (all four sides are supported), and cross-checks 59 levels
  with an independent search. Do not hand-edit a par without running it.
- `scripts/vary-exits.mjs` re-plans exits across the campaign and daily pool by
  applying an exact square-grid symmetry (mirror, 180° rotation, transpose or
  anti-transpose). A symmetry maps moves one-to-one, so solvability and optimal
  par are unchanged; only the exit side/position and block orientation change.
  Level 1 keeps its classic right exit for the tutorial and e2e tests, the rest
  rotate through left → bottom → top → right. Use `--write` to apply; it backs up
  both JSON files into `.toolchain/` first.

To add a campaign level:

1. Add the object to `src/levels/campaign.json` (copy the shape in the README).
2. Keep `id` sequential and inside the right tier range.
3. Run `npm run levels:validate`.
4. If you changed the count, update any UI copy that mentions 100.

## Rendering and input

File: `src/components/BoardView.js`.

- Blocks are positioned with percentages inside `.board__inner`
  (`left/top/width/height`), so the board scales without recomputation.
- **Orientation matters**: horizontal blocks are `length × 1` cells, vertical
  blocks are `1 × length`. Getting this wrong makes every vertical block look
  horizontal and overlap its neighbours — the exact bug fixed in
  `positionBlock()`. Keep the width/height calculation in one place.
- Dragging writes a `translate3d` transform for live feedback and clears it on
  commit, letting the CSS transition animate the snap back to the grid anchor.
- `slideRange()` is re-evaluated during the drag so the piece stops at the first
  wall; on release the nearest whole-cell delta is committed.
- Keyboard arrows commit one slide immediately; `aria-label`s are refreshed
  after every move so screen readers announce the new position.
- The exit flap lives in the board gutter, not over playable cells. BoardView adds
  `board-wrap--right|left|top|bottom`, then exposes `--exit-index` (row or
  column) and `--exit-span` (6) so `board.css` can place the flap, gap and arrow
  on the correct edge. The label is rotated for left/right exits and horizontal
  for top/bottom exits.

The E2E drag helper asserts after every drag that no two block rectangles
overlap. If you change positioning, that assertion is your safety net.

## Screens and routing

File: `src/app/App.js`.

- Routes are hash-based: `#/splash`, `#/menu`, `#/levels`, `#/game?level=1&mode=classic`,
  `#/daily`, `#/stats`, `#/settings`, `#/editor`. Hash routing works identically
  in browsers, Electron and Capacitor (Android back button).
- `App` owns shared services: `saveManager`, `audio`, settings, toasts and the
  modal layer.
- Modal actions execute **before** the dialog is removed. Confirmation helpers
  return a promise that resolves from the action handler; calling `closeModal()`
  first would leave the promise unresolved.
- Announcements go through the live region (`announce()`), not `alert()`.

### Adding a screen

1. Create `src/screens/MyScreen.js` exporting a class with `constructor(app, params)`,
   `render()`, optional `mount()` and `destroy()`.
2. Register it in `ROUTES` in `App.js`.
3. Add styles to `src/styles/screens.css` using the existing tokens.
4. Add a smoke test to `e2e/smoke.spec.js`.

## Save data

File: `src/storage/SaveManager.js`, key `unblock.wooden-escape.save`.

```js
{
  version: 2,
  settings: { sound, volume, reducedMotion, hintsPerLevel },
  progress: { unlocked, levels: { "1": { stars, bestMoves, bestTime } } },
  stats: { gamesWon, moves, timePlayed, hintsUsed, undos, ... },
  daily: { date, streak, bestStreak, completed: {} },
  customPuzzles: [],
  achievements: []
}
```

- `sanitizeSave()` runs on every load and on import: unknown fields are dropped,
  numbers are clamped, malformed levels are discarded.
- If parsing fails, the raw value is copied to a `.corrupt` backup key and a
  fresh save is used.
- Schema migrations run in `migrate()`; bump `SCHEMA_VERSION` and add a branch
  when the shape changes.
- `exportBackup()` / `importBackup()` are the only supported cross-device path.
  Never read `localStorage` directly from a screen; go through `SaveManager`.

## Audio and motion

`AudioManager` synthesises clicks, wood knocks, bumps, chimes and victory
arpeggios with short oscillator/noise envelopes. It must stay behind a user
gesture (the first pointer event unlocks the context). `reducedMotion` disables
CSS transitions and shortens splash/victory delays; check
`prefers-reduced-motion` as the default.

## Styling

`src/styles/main.css` imports the layers:

- `base.css` — reset, tokens, typography, background texture
- `components.css` — buttons, cards, switches, stars, modals, toasts
- `board.css` — board frame, cells, blocks, exit flap, hint arrows
- `screens.css` — per-screen layouts
- `responsive.css` — phone/tablet breakpoints

Use the existing custom properties (`--wood-*`, `--gold-*`, spacing scale).
Avoid hard-coded pixel sizes for anything inside the board; it must scale from a
320 px phone to a 1280 px desktop.

## Testing

```bash
npx vitest run                 # 50 unit/integration tests
npx playwright test            # 44 E2E cases; 39 run, 5 intentional skips
npm run check:mobile           # touch-drag check at three phone sizes
npm run levels:validate        # solver proof for all campaign levels
```

- Unit tests run in Node; no DOM is needed for engine/solver/level tests.
- `tests/storage.test.js` uses a small in-memory `localStorage` stub.
- E2E helpers (`e2e/helpers.js`) solve levels with the real solver, then perform
  genuine pointer drags. `dragSlide()` also checks block geometry, and
  `touchSlide()` does the same through Chromium's CDP touch pipeline.
- `e2e/mobile.spec.js` runs only on the Pixel 7 project: it solves level 1 by
  touch, asserts there is no horizontal overflow, and checks that the victory
  dialog fits a 390 px-tall landscape viewport.
- The mobile project also skips the editor download assertion (`isMobile`),
  because the download event is not emitted by the emulated WebView.
- Set `CI=1` to enable retries and forbid `test.only`.

## Deployment

The static build is published to Cloudflare Pages, so it stays online without
this PC:

- Production URL: <https://unblock-wooden-escape.pages.dev>
- Publish an update: `npm run deploy:pages` (`vite build` + `wrangler pages deploy`)
- First run on a new machine: `npx wrangler login`

No Worker or server is involved; Pages only serves `dist/`. Because Vite uses
`base: './'`, the same bundle also works from a subdirectory, `file://` in
Electron and the Capacitor WebView. The PWA service worker registers on HTTPS,
so **Add to Home Screen** and offline caching work on the Pages URL.

## Development gotchas

- **Vite watches generated folders.** `vite.config.js` ignores `release/`,
  `android/`, `.toolchain/`, `playwright-report/` and `test-results/`; native
  builds write locked files there and would otherwise crash the dev server with
  `EBUSY`.
- **Playwright owns port 5180.** It always starts a fresh dev server there
  (`reuseExistingServer: false`), so a different app running on 5173 cannot
  silently be tested instead. The normal dev server stays on 5173.
- **Service workers are blocked in Playwright** so a stale cache cannot mask
  changes; test offline behaviour manually in a normal browser.
- **Timed mode** computes its limit from par (`max(60, par × 10)` seconds). Do
  not hard-code a limit per level.
- **Editor saves require solver validation.** The editor will not persist an
  unsolvable board, so a saved custom puzzle is always playable.

## Regenerating assets

```bash
npm run icons          # public/icons/* + build/icon.ico + build/icon.png
npm run android:assets # Android mipmaps + splash screens (needs android/)
node scripts/capture-screens.mjs  # refresh docs/screens (needs dev server)
```

The art is drawn by `scripts/lib/icon-art.mjs` with a 4× supersampled software
rasterizer — no native image dependencies, reproducible on any machine.
