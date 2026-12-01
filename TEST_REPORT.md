# Test Report

**Build under test:** UNBLOCK: Wooden Escape 1.0.0
**Date:** 1 December 2026 (varied-exit update)
**Platform:** Windows 10.0.26300 (x64), Node.js 26.13.0, npm 11.20.0
**Browsers:** Playwright Chromium (Desktop Chrome profile and Pixel 7 profile), Electron 33.4.11

Every result below was produced by running the command in this report. Nothing
in the "not run" section is claimed as passing.

## Summary

| Suite | Command | Result |
| --- | --- | --- |
| Level validation | `npm run levels:validate` | **PASS** — 100/100 levels solver-verified, all four exit sides |
| Unit / integration | `npx vitest run` | **PASS** — 50/50 tests, 5 files |
| Production build | `npm run build` | **PASS** — 34 modules, 321 ms |
| End-to-end | `npx playwright test` | **PASS** — 39 passed, 5 skipped, 0 failed (1.1 min) |
| Phone touch check | `npm run check:mobile` | **PASS** — 3 viewports solved by real touch input |
| Electron shell | `node scripts/verify-electron.mjs …` | **PASS** — `file://` load, 6 blocks rendered |
| Android APK | `npm run android:apk` | **PASS** — debug APK rebuilt with the varied exits, signature + manifest verified |
| Cloudflare Pages | `npm run deploy:pages` | **PASS** — live at <https://unblock-wooden-escape.pages.dev>, all four exit sides verified |
| Windows NSIS installer | `electron-builder --win` | **BLOCKED** by host application-control policy; portable target succeeded |

## 1. Campaign validation

Command:

```powershell
npm run levels:validate
```

Output:

```
UNBLOCK campaign validation
  levels: 100
  par min/median/max: 3/11/34
  tiers: {"Beginner":20,"Easy":20,"Intermediate":20,"Advanced":20,"Expert":20}
  unique layouts: 100
  solver solutions replayed & verified for every level
  BFS cross-checks: 59

PASS — all 100 levels are unique, structurally valid, solvable and par-accurate.
```

What is checked for every level:

- exactly one target block and one valid exit: side in
  `right/left/top/bottom`, `row` for horizontal edges and `col` for vertical
  edges;
- the target is horizontal on left/right exits and vertical on top/bottom exits,
  and starts in the matching exit lane;
- no starting overlaps and no out-of-bounds cells;
- no permanent non-target block sits in the exit lane (a horizontal blocker on a
  left/right row or a vertical blocker on a top/bottom column);
- the solver's solution is legal when replayed move by move through a fresh
  `GameEngine`, and the final target reaches the **declared** exit side;
- the stored `par` equals the number of slides in the solver's optimal line;
- layouts are unique across the campaign;
- 59 levels are cross-checked against an independent BFS/bucket search as a
  guard against a solver regression.

The campaign now mixes all four sides (25 levels each) and eight distinct exit
positions. Exits were re-planned with `scripts/vary-exits.mjs`, which applies an
exact square-grid symmetry, so every level keeps its original optimal par.

## 2. Unit and integration tests

Command:

```powershell
npx vitest run --reporter=json --outputFile=test-results/unit.json
```

| File | Tests | Covers |
| --- | ---: | --- |
| `tests/engine.test.js` | 15 | move legality, slides, collisions, undo/redo, solve detection, snapshots, left/top/bottom exits |
| `tests/storage.test.js` | 15 | defaults, sanitisation, migration, corrupted saves, export/import, stats, daily streaks, custom puzzles |
| `tests/levels.test.js` | 9 | campaign structure, uniqueness, pars, four-side exit variety, exit-lane blockers, daily pool solvability |
| `tests/solver.test.js` | 6 | optimality on known boards, unsolvable detection, hint generation, all 100 campaign pars |
| `tests/achievements.test.js` | 5 | unlock rules, idempotence, star counting |
| **Total** | **50** | **all passed, 0 failed** |

Wall time: 1.84 s. The full-campaign solver test alone takes ~1.5 s.

## 3. Production build

Command:

```powershell
npm run build
```

```
✓ 34 modules transformed.
dist/index.html                    6.42 kB │ gzip:  2.06 kB
dist/assets/index-*.css           60.21 kB │ gzip: 13.73 kB
dist/assets/web-*.js               0.79 kB │ gzip:  0.37 kB
dist/assets/index-*.js             8.15 kB │ gzip:  3.42 kB
dist/assets/index-*.js           245.15 kB │ gzip: 45.54 kB
✓ built in 321ms
```

The only warning is Vite noting that `achievements.js` is both statically and
dynamically imported by the router. It is harmless (the module stays in the main
chunk) and does not affect behaviour.

## 4. End-to-end tests

Command:

```powershell
npx playwright test
```

Configuration: two projects, one worker, a dedicated dev server on
`http://127.0.0.1:5180` (`reuseExistingServer: false`, so another app on port
5173 can never be mistaken for this one), service workers blocked.

```
5 skipped
39 passed (1.2m)
```

The suites:

| Spec | Cases | Coverage |
| --- | ---: | --- |
| `e2e/smoke.spec.js` | 4 × 2 projects | menu, 100 locked/unlocked tiles, mode selector, pause focus trap, unknown route fallback |
| `e2e/gameplay.spec.js` | 4 × 2 + 1 desktop | level 1 solved with real drags at exact par, save persistence + reload, keyboard slide, undo/redo, hint, restart, replay, daily challenge, and full solves of the left/bottom/top-exit levels 2–4 |
| `e2e/settings.spec.js` | 4 × 2 projects | sound/motion/hint settings persist, backup export, statistics, achievements, reduced motion |
| `e2e/editor.spec.js` | 5 × 2 projects | starter validation, save + play to victory, add/erase blocks, empty-board refusal, load starter, JSON import, JSON export, delete custom puzzle |
| `e2e/mobile.spec.js` | 3 × mobile only | touch-drag solve, no horizontal overflow, portrait board size, landscape victory dialog fully on screen |

Five skips are intentional. The editor JSON-download assertion runs only on the
desktop project because Pixel 7 emulation does not emit a browser download event
for a blob URL; the same export path is covered on desktop. The three mobile-layout
cases are skipped on desktop because there is no touch input there. The varied-exit
solve uses mouse drags and therefore also runs on desktop only; touch drags are
covered on level 1 in the mobile project.

### Phone layout and touch input

`e2e/mobile.spec.js` drives Chromium's real touch pipeline through CDP
(`Input.dispatchTouchEvent`), not synthetic mouse events. It solves level 1 in
three drags, checks `scrollWidth - clientWidth <= 0` (no sideways scroll), and
asserts the board is at least 240 px wide in portrait and 180 px in landscape.
The victory dialog's box must fit inside a 390 px-tall landscape viewport and
its title must be in the viewport without scrolling.

The standalone `npm run check:mobile` repeats the same check against the
production preview at three sizes and writes review screenshots:

```powershell
npm run build
npm run preview:lan
npm run check:mobile
```

```
mobile-360         board 282.6 px   solved 3/3 moves   victory   overlaps 0
mobile-390         board 312.4 px   solved 3/3 moves   victory   overlaps 0
mobile-landscape   board 226.9 px   solved 3/3 moves   victory   overlaps 0
```

Screens: `docs/screens/mobile-360.png`, `mobile-390.png`, `mobile-landscape.png`.

### Live deployment check

`dist/` is published to Cloudflare Pages, so the public link keeps working when
this PC is off:

```powershell
npm run deploy:pages
# https://unblock-wooden-escape.pages.dev
```

A Playwright pass against the live HTTPS URL loaded levels 1–4 with service
workers blocked. Each page returned 200, rendered 6/6/6/7 blocks, selected the
expected exit wrapper (`board-wrap--right`, `--left`, `--bottom`, `--top`) and
raised zero page errors. The eight exit review screenshots are
`exit-phone-level1..4.png` and `exit-desk-level1..4.png`.

### Overlap regression guard

After the reported "blocks overlap and do not move" bug, every drag performed by
the E2E helper now ends with a geometry assertion:

```js
await expectNoBlockOverlaps(page, `after dragging block ${index}`);
```

It reads every `.block` bounding box and fails if any two intersect by more than
1.5 px in both axes. This runs after every move of every solve, on desktop and
Pixel 7, so a regression in percentage positioning or orientation cannot pass
the suite.

## 5. Electron shell

The portable executable built successfully, but the host's application-control
policy blocks launching unsigned binaries, so the packaged `.exe` itself could
not be opened here (see [BUILD_WINDOWS.md](BUILD_WINDOWS.md)). The same main
process and bundle were verified with the Electron binary:

```powershell
node scripts/verify-electron.mjs node_modules\electron\dist\electron.exe .
```

```
{
  "url": "file:///E:/unblock-wooden-escape/dist/index.html#/game?level=1&mode=classic",
  "title": "UNBLOCK · Wooden Escape",
  "blocks": 6,
  "hasApp": true,
  "engineMoves": 0
}
screenshot: docs/screens/desktop-electron.png
```

This confirms that the production bundle loads over `file://`, the hash router
resolves `#/game`, the engine starts and six blocks render — the failure mode
most likely to affect an Electron wrapper.

## 6. Android APK

Built with the portable JDK 21 + Android SDK 35 in `.toolchain/` (recipe in
[BUILD_ANDROID.md](BUILD_ANDROID.md)):

```powershell
$env:JAVA_HOME = "$PWD\.toolchain\jdk-21.0.13+9"
$env:ANDROID_HOME = "$PWD\.toolchain\sdk"
npm run android:apk
```

```
BUILD SUCCESSFUL in 11s
112 actionable tasks: 24 executed, 88 up-to-date
APK: E:\unblock-wooden-escape\release\UNBLOCK-Wooden-Escape-1.0.0-debug.apk
Size: 4.86 MB
SHA-256: BC1B0917938A078DC3572B65A7736FCDE44290723B7733FCCEE84DB9053FD5FE
```

| Check | Result |
| --- | --- |
| Artifact | `release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk` |
| Size | 4.86 MB |
| SHA-256 | `BC1B0917938A078DC3572B65A7736FCDE44290723B7733FCCEE84DB9053FD5FE` |
| `aapt2 dump badging` | `com.unblockstudio.woodenescape`, version 1.0 (1), minSdk 23, targetSdk 35 |
| Launchable activity | `com.unblockstudio.woodenescape.MainActivity` |
| `apksigner verify` | v1 + v2 signatures valid (Android debug certificate) |
| Web assets in APK | `assets/public/assets/index-BSYr5uUu.js` and `index-DDO8Aqmd.css` — the same hash-named bundle as `dist/`, so the varied exits are inside |

The first attempt used JDK 17 and failed with `error: invalid source release:
21`; Capacitor 7 compiles its Android module with Java 21 source level, so the
build now uses JDK 21.

**Not verified:** installing and launching the APK on a physical phone or
emulator. Signing, manifest, packaged assets and build success are confirmed,
but the runtime path on Android hardware is still untested here.

## 7. Visual review

Screenshots in `docs/screens/` were captured with
`node scripts/capture-screens.mjs` (Chromium, desktop 1280×900 and Pixel 7
412×915) and reviewed manually. Issues found and fixed during review:

| Issue | Fix | Verified by |
| --- | --- | --- |
| Vertical blocks rendered as horizontal and overlapped | `positionBlock()` now derives width/height from orientation | drag-solve geometry + E2E overlap assertion + screenshots |
| Earned stars rendered hollow | filled star state added to victory and level tiles | desktop-levels / desktop-victory screenshots |
| "Hints per puzzle" select crushed its label | field/select flex rules corrected | desktop-settings screenshot |
| Exit always on the right side | added `scripts/vary-exits.mjs` (exact grid symmetry) and per-side flap/gap/arrow CSS | exit phone/desktop screenshots for levels 1–4 + E2E solves of levels 2–4 |
| Exit flap covered playable cells | moved into the board gutter; label rotated on left/right and horizontal on top/bottom | desktop/mobile game screenshots |
| Landscape board collapsed to zero width | `.game-main .board-wrap` now sizes from `min(52vw, calc(100dvh - 92px))` | 844×390 touch solve + `mobile-landscape.png` |
| Victory title hidden on short screens | focus uses `preventScroll`, dialog resets to top, compact landscape rules, toasts queue while a dialog is open | landscape E2E victory assertion + screenshot |

Screens reviewed: `desktop-menu.png`, `desktop-levels.png`, `desktop-game.png`,
`desktop-victory.png`, `desktop-settings.png`, `desktop-stats.png`,
`desktop-daily.png`, `desktop-editor.png`, `mobile-menu.png`,
`mobile-levels.png`, `mobile-game.png`, `mobile-editor.png`,
`mobile-360.png`, `mobile-390.png`, `mobile-landscape.png`, the eight varied-exit
captures `exit-phone-level1..4.png` and `exit-desk-level1..4.png`, plus
`desktop-electron.png` from the Electron shell.

## 8. Accessibility checks performed

- Keyboard-only completion of level 1 (focus block → arrow keys → win).
- Every block exposes an `aria-label` with position, length and target state;
  labels update after each move.
- Pause and victory dialogs move focus inside and trap `Tab`; `Escape` closes
  them.
- Live-region announcements for moves, hints, invalid bumps and toasts.
- `reducedMotion` disables splash delay and transitions; verified by E2E.
- Switches use `role="switch"` with `aria-checked`; icon buttons have labels.
- Colour contrast of body text and HUD labels was checked visually against the
  dark wood background; focus rings are visible on every interactive element.

Not covered: testing with real NVDA/JAWS/VoiceOver, 200% OS zoom, and
high-contrast forced-colours mode.

## 9. Known gaps and risks

1. **Android APK runtime not verified.** The debug APK is built, signed and
   statically checked, but it has not been installed or launched on a physical
   phone or emulator here. The web bundle it wraps is the one covered by all
   browser tests. Sideload `release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk` and
   check `adb logcat` if the first launch shows a blank screen.
2. **NSIS installer not produced.** The portable target succeeds. The installer
   target requires executing its own unsigned stub, which the host security
   policy blocks (`spawn UNKNOWN`). This is environmental, not a packaging
   error; signing the build or relaxing the policy should resolve it.
3. **Packaged portable EXE not launched here** for the same policy reason. The
   Electron main process and renderer were verified with the dev Electron
   binary instead.
4. **Offline service worker is not covered by an automated test.** Playwright
   deliberately blocks service workers. The SW is registered only in production
   over http(s) in a browser; Electron (`file://`) and Capacitor
   (`Capacitor.isNativePlatform()`) skip it deliberately so packaged assets
   cannot go stale. Manual verification should use `npm run preview`, load once,
   switch the browser to offline and reload.
5. **Mobile testing uses device emulation**, not physical hardware. Touch
   events are genuine Chromium touch events dispatched through CDP, and the
   viewport/DPR come from explicit profiles, but haptics, real finger size and
   vendor browsers (Safari/Firefox on Android) are not covered. A physical-phone
   pass is still recommended before shipping.
6. **Save migration** is unit-tested from v1-shaped data, but no real-world
   long-lived save older than this build exists yet.

## 10. Reproduce everything

From `E:\unblock-wooden-escape`:

```powershell
npm install
npm run levels:validate
npx vitest run
npm run build
npx playwright test
npm run check:mobile
npm run deploy:pages
node scripts/verify-electron.mjs node_modules\electron\dist\electron.exe .
```

Optional packaging checks:

```powershell
npx electron-builder --win portable --x64 --publish never
npx cap sync android
# requires JAVA_HOME (JDK 21) and ANDROID_HOME (SDK 35)
cd android
.\gradlew.bat assembleDebug
```

Expected artifacts: `release/UNBLOCK Wooden Escape 1.0.0.exe`,
`release/win-unpacked/UNBLOCK Wooden Escape.exe`,
`android/app/build/outputs/apk/debug/app-debug.apk` and the synced `android/`
project.
