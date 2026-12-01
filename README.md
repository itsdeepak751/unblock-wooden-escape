# UNBLOCK: Wooden Escape

A premium wooden sliding-block puzzle game for the browser, Windows desktop and
Android. One shared, offline-first codebase: the game engine, solver, levels and
UI are plain JavaScript, built with Vite and wrapped by Capacitor and Electron.

**Play online:** <https://unblock-wooden-escape.pages.dev> — hosted on Cloudflare
Pages, so it stays up even when the development PC is switched off.

![Gameplay on desktop](docs/screens/desktop-game.png)

## What is in the box

- **100 hand-checked campaign puzzles** in five tiers (Beginner, Easy,
  Intermediate, Advanced, Expert). Every puzzle is solver-verified, has a unique
  layout and an honest optimal par.
- **Five ways to play** — Classic, Timed, Minimum Moves, a deterministic Daily
  Challenge, and your own puzzles from the built-in editor.
- **Real puzzle rules** — 6×6 board by default, axis-locked sliding, no jumping,
  smooth snapping, mouse/touch drag and full keyboard control. Each puzzle has a
  single exit, and exits move around all four sides of the board as you progress.
- **Solver-backed hints** with an arrow overlay, three hints per puzzle by
  default, and star ratings based on the optimal number of slides.
- **Progression that persists** — stars, unlocked levels, best moves and times,
  achievements, daily streaks and lifetime statistics, all in `localStorage`.
- **Level editor** — place blocks, set the exit, validate with the solver and
  save; puzzles can also be exported/imported as JSON.
- **Save management** — automatic local saves, schema migration, corruption
  recovery, JSON backup export and import.
- **Accessible by design** — focus rings, ARIA labels that announce moves,
  dialog focus traps, reduced-motion mode and a keyboard-only path through the
  entire game.
- **Original presentation** — every texture, gradient and sound is generated in
  code. No external images, fonts, audio files or network requests at runtime.

## Screens

| Menu | Levels | Victory |
| --- | --- | --- |
| ![Menu](docs/screens/desktop-menu.png) | ![Levels](docs/screens/desktop-levels.png) | ![Victory](docs/screens/desktop-victory.png) |

| Editor | Settings | Mobile |
| --- | --- | --- |
| ![Editor](docs/screens/desktop-editor.png) | ![Settings](docs/screens/desktop-settings.png) | ![Mobile gameplay](docs/screens/mobile-game.png) |

| Phone portrait | Phone landscape |
| --- | --- |
| ![Phone portrait](docs/screens/mobile-360.png) | ![Phone landscape](docs/screens/mobile-landscape.png) |

## Quick start

Requirements: **Node.js 20+** (developed on Node 26) and npm.

```bash
npm install
npm run dev          # http://127.0.0.1:5173
```

Production build and local preview:

```bash
npm run build        # writes dist/
npm run preview      # http://127.0.0.1:4173
```

The build uses relative asset paths (`base: './'`), so `dist/` also runs from a
plain file server or inside the native shells.

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Select a block | Click / tap | `Tab` to focus |
| Slide | Drag along the block's axis | Arrow keys |
| Undo / redo | Footer buttons | `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` |
| Pause | Top-left back button | `Escape` |
| Restart | Footer restart button | — |

Blocks only move along their own axis. A move that would collide with another
block or leave the board is rejected with a bump animation and a short message.
The golden block must reach the exit flap, which can sit on the right, left, top
or bottom edge; the flap and the glowing gap always show the target side.

## Playing on your phone

Ways to play, in order of convenience.

### Option A — install the Android APK

`release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk` is a ready, debug-signed APK
(4.9 MB, Android 6.0+/API 23 and newer).

1. Get the file onto the phone: USB, a cloud drive, or serve it over the LAN —
   `npm run preview:lan`, then open
   `http://<pc-lan-ip>:4173/unblock-wooden-escape.apk` in the phone browser.
2. Tap the downloaded APK and allow **Install unknown apps** for the browser or
   file manager when prompted.
3. Open **UNBLOCK Wooden Escape**. The PC and Wi-Fi are no longer needed.

To rebuild the APK, see [BUILD_ANDROID.md](BUILD_ANDROID.md). It needs JDK 21 and
Android SDK 35; the portable, no-admin recipe is documented there.

### Option B — browser / PWA

1. On the PC, build and serve the app over the local network:
   `npm run build`, then `npm run preview:lan`.
2. Open the LAN address printed by Vite (for example
   `http://192.168.1.28:4173`) on the phone. Both devices must be on the same
   Wi-Fi.
3. In the phone browser choose **Add to Home Screen** / **Install app**. After
   the first load the service worker serves everything from cache, so the game
   keeps working with no network at all.

The layout is tuned for 360–430 px portrait screens and for landscape: the board
scales to the shorter side, safe-area insets are respected on notched phones,
and every action has a 44 px+ touch target. Dragging works with a finger; taps
select a block and the arrow buttons still work. If the PC firewall blocks the
port, allow Node.js on the private network or pick another port with
`npx vite preview --host 0.0.0.0 --port 4180`.

### Option C — temporary public link (plays on a remote device)

When the other device is not on the same Wi-Fi, expose the preview server through
an SSH tunnel. No account, installer or router change is needed:

```powershell
npm run build
npm run serve:public   # preview + tunnel, both detached; prints the URL
```

Anyone with the printed `https://` link can open the game in a browser on any
network. `serve:public` runs the preview and tunnel as detached processes, so
they survive editor/session restarts; only rebooting or sleeping the PC stops
them. Re-run the command to get a fresh URL. The Cloudflare quick tunnel keeps
one stable URL for its lifetime and shows no interstitial; it needs
`.toolchain/cloudflared.exe` (Windows build from the cloudflared releases page).

SSH-only fallbacks: `npm run tunnel` (localhost.run) and
`npm run tunnel:serveo`. Serveo shows a one-time safety page whose
**Continue to Site** button is enough (or append
`?serveo-skip-browser-warning=true`), while localhost.run rotates the free
subdomain and throttles bandwidth after a short burst.

### Option D — permanent online link (Cloudflare Pages)

The game is deployed as static assets on Cloudflare Pages and does **not** need
this PC to stay on:

**<https://unblock-wooden-escape.pages.dev>**

To publish an update after changing the code:

```powershell
npm run deploy:pages
```

That runs `vite build` and uploads `dist/` to the `unblock-wooden-escape` Pages
project. The first time on a new machine, run `npx wrangler login` once and
authorise it in the browser. Pages serves the PWA over HTTPS, so **Add to Home
Screen** and offline caching keep working. The free `*.pages.dev` address is
enough for personal use; a custom domain can be attached in the Cloudflare
dashboard later.

Load the page once and use **Add to Home Screen** to keep playing offline
afterwards.

`vite.config.js` allow-lists the tunnel domains in `server.allowedHosts` /
`preview.allowedHosts`; without that Vite answers every tunneled request with
`403 Blocked request. This host is not allowed.`

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with hot module replacement |
| `npm run build` | Production web/PWA bundle in `dist/` |
| `npm run preview` | Serve the production bundle locally |
| `npm run preview:lan` | Serve the production bundle to your Wi-Fi so a phone can open it |
| `npm run serve:public` | Temporary public tunnel (needs this PC to stay on) |
| `npm run deploy:pages` | Build and publish to the permanent Cloudflare Pages URL |
| `npm run check:mobile` | Real touch-drag check at 360×800, 390×844 and 844×390 |
| `npm test` / `npx vitest run` | Unit and integration tests (50) |
| `npm run test:e2e` | Playwright end-to-end tests (desktop + mobile) |
| `npm run levels:validate` | Re-solve all 100 levels and check pars/unique layouts |
| `npm run levels:generate` | Deterministically regenerate campaign levels |
| `node scripts/vary-exits.mjs` | Re-plan exits across all four sides (`--write` to apply) |
| `npm run icons` | Regenerate PWA icons and `build/icon.ico` |
| `npm run android:assets` | Regenerate Android launcher/splash bitmaps |
| `npm run desktop` | Run the Electron shell against `dist/` |
| `npm run desktop:build` | Build the Windows installer/portable app |
| `npm run cap:sync` | Build the web app and sync it into the Android project |
| `npm run android:apk` | Build the Android debug APK and copy it to `release/` |

## Project layout

```
index.html                 app shell, SVG icon sprite, PWA links
src/
  main.js                  entry point + service-worker registration
  app/App.js               hash router, screens, modals, toasts, settings
  game/                    Block, Board, Collision, Movement, GameEngine
  solver/                  A*/BFS optimal solver (BFS.js) and facade
  levels/                  campaign.json, daily-pool.json, accessors
  screens/                 splash, menu, levels, game, daily, stats, editor…
  components/BoardView.js  DOM renderer, drag/keyboard input, animations
  storage/SaveManager.js   versioned save, sanitisation, migration, backup
  audio/AudioManager.js    WebAudio-synthesised effects
  styles/                  base / board / components / screens / responsive
tests/                     Vitest suites
e2e/                       Playwright suites and helpers
scripts/                   level generation/validation, icon art, screenshots
electron/main.cjs          hardened Electron main process
android/                   generated Capacitor Android project
public/                    manifest, service worker, icons
```

## Level format

Campaign levels live in `src/levels/campaign.json`:

```json
{
  "id": 1,
  "name": "First Light",
  "difficulty": "Beginner",
  "cols": 6,
  "rows": 6,
  "exit": { "side": "right", "row": 2 },
  "par": 3,
  "blocks": [
    { "id": "t", "x": 2, "y": 2, "length": 2, "orientation": "h", "target": true, "tone": 0 },
    { "id": "b1", "x": 4, "y": 1, "length": 2, "orientation": "v", "tone": 1 }
  ]
}
```

- `x`/`y` are the top-left cell; blocks are anchored there.
- `orientation` is `h` or `v`.
- `exit.side` is one of `right`, `left`, `top`, `bottom`. Left/right exits use
  `exit.row`; top/bottom exits use `exit.col`. The target block's orientation
  must match the edge (horizontal for left/right, vertical for top/bottom).
- `par` is the number of slides in the optimal solution, not the number of cells
  travelled. Solutions are deliberately **not** stored in the JSON: the
  validator re-solves every board and replays the result, so a level can never
  ship with a hand-written or stale solution.

Run `npm run levels:validate` after any edit. It re-solves every campaign
puzzle, replays the found solution against the declared exit side, cross-checks a
subset with an independent BFS and rejects duplicate layouts, overlaps, missing
targets or wrong pars.

`scripts/vary-exits.mjs` re-plans exits for the campaign and daily pool. It applies
an exact symmetry of the square grid (mirror, rotation or transpose), so the
optimal par and solvability are preserved; run it without arguments for a dry run
and with `--write` to update both JSON files (backups land in `.toolchain/`).
Corners and edges get a mix of sides and positions rather than one fixed exit.

## Offline and data

- The PWA service worker caches the built shell and assets while online; the app
  itself makes no network calls.
- Desktop and Android load the same bundle from disk, so they are offline by
  construction.
- Saves are stored under `unblock.wooden-escape.save` with a schema version,
  sanitisation, migration from older versions and a corruption backup.
- Nothing is uploaded. There are no accounts, trackers or third-party requests.

## Platform status

| Target | Status |
| --- | --- |
| Web / PWA | Production build succeeds; Vitest and Playwright suites pass |
| Windows (Electron) | Portable EXE built (`release/UNBLOCK Wooden Escape 1.0.0.exe`, 71.3 MB); the NSIS installer is blocked by this machine's application-control policy. Details in [BUILD_WINDOWS.md](BUILD_WINDOWS.md) |
| Android (Capacitor) | Debug APK built and signature-verified: `release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk` (4.9 MB, minSdk 23, targetSdk 35). Sideload it or rebuild with [BUILD_ANDROID.md](BUILD_ANDROID.md) |

## Documentation

- [DEVELOPMENT.md](DEVELOPMENT.md) — architecture, data flow, how to extend
- [BUILD_WINDOWS.md](BUILD_WINDOWS.md) — Electron packaging
- [BUILD_ANDROID.md](BUILD_ANDROID.md) — Capacitor/Gradle APK
- [TEST_REPORT.md](TEST_REPORT.md) — exact commands, results and known gaps

## License

MIT. All artwork and audio are generated by the scripts in this repository.
