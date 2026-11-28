# KELLO TAIKO — Collaboration guide

Two developers, one 90-minute workshop, one playable keyboard-first MVP.
Read `AGENTS.md`, `PRODUCT.md` and `DESIGN.md` first; this file defines who
owns what and how the two halves meet.

## Branches

| Branch | Owner | Purpose |
|---|---|---|
| `main` | both | Always type-checks, tests and builds. Merge only via pull request. |
| `feat/gameplay` | Developer A | Gameplay screen, engine, audio, input. |
| `feat/game-screens` | Developer B | Start, Song List, Results, library, importer, navigation shell. |

Create the branch from `main`, commit small vertical slices, open a PR early.
Merge `feat/game-screens` first when the navigation shell changes, then
`feat/gameplay`, running `npm run typecheck && npm test && npm run build`
before each merge.

## Ownership

### Developer A — Gameplay

- `src/screens/GameplayScreen.tsx` + `GameplayScreen.css`
- `src/game/**` (engine, judgment, scoring, progress, rank, audio clock)
- `src/hardware/**` (adapters: keyboard, M5Stick)
- Gameplay-only components under `src/components/gameplay/`

### Developer B — Other screens

- `src/screens/StartScreen.*`, `SongListScreen.*`, `ResultsScreen.*`
- `src/data/**` (song library, importer, mock data)
- `src/App.tsx`, `src/app/**` (navigation and shared app state)
- Menu/overlay components under `src/components/menu/`

### Shared (change only with agreement)

- `src/types/contracts.ts` — domain contracts
- `src/assets.ts` — asset paths
- `src/styles/tokens.css`, `src/styles/base.css` — design tokens and globals
- `package.json`, tsconfig, Vite/ESLint config, `index.html`
- `COLLABORATION.md`, `README.md`

Rule of thumb: if a change would make the other developer's code stop
compiling, it is a shared-contract change — announce it in the PR
description and agree before merging. Never edit the other owner's files
without a short heads-up.

## Shared contracts at a glance

All types live in [src/types/contracts.ts](../src/types/contracts.ts).

- **Time unit: milliseconds from audio start (song time), everywhere.**
  Adapters stamp `HitEvent.timestampMs` with the injected `SongClock`, never
  with wall-clock time.
- `NoteType = 'don' | 'ka' | 'bigDon' | 'bigKa' | 'roll' | 'balloon'`;
  rolls and balloons carry positive `durationMs`; balloons carry `hitCount`.
- `Song.beatmaps: Beatmap[]` lists only difficulties with real charts.
- `SongSelection` is `{ songId, difficulty }`; `PlayableSelection` is the
  resolved `{ song, beatmap }` that gameplay consumes.
- `HitEvent` is `{ kind, side, timestampMs, source }`.
- `InputAdapter` is `connect / disconnect / subscribe / getState`; device
  state is reported honestly, keyboard always works.
- `GameState` is the live HUD snapshot (score, combo, counts, accuracy,
  progress,stageFill, roll/balloon hits, status).
- `GameResult` is the immutable object results renders; rank is `null` when
  the chart has no ordinary notes.
- `ScoreSession` (`src/game/scoring.ts`) is the reference implementation of
  the PRODUCT.md rules; it is pure (no timers/audio), unit-tested, and safe
  for Developer A to wrap with the audio clock.

### Screen prop contracts

```ts
// StartScreen
{ onPlay(): void; onSongList(): void }

// SongListScreen
{ songs: Song[]; onBack(): void; onHome(): void;
  onPlay(selection: PlayableSelection): void }

// GameplayScreen (current skeleton; Developer A may extend, not break, props)
{ selection: PlayableSelection; onQuit(): void;
  onFinish(result: GameResult): void }

// ResultsScreen
{ selection: PlayableSelection; result: GameResult;
  onRetry(): void; onSongList(): void }
```

`App.tsx` owns routes: `start → songSelect → gameplay → results`, Retry
re-enters gameplay with the same `PlayableSelection`, Song List returns to
selection. Keep route state in `App.tsx`; do not add global stores.

## Integration instructions

1. `npm install` (China mirror: `--registry=https://registry.npmmirror.com`).
2. `npm run dev` — Start screen at http://localhost:5173.
3. Song List → Kello Beat → any difficulty → Play reaches the gameplay
   screen; press Start to run the audio clock and keyboard input.
4. Gameplay wiring is complete: clock, countdown, scrolling notes, live
   judgments, pause/restart, results. Keep the `onFinish(result)` boundary.
5. Developer B wires the osu! importer into the library after verifying the
   importer output with `npm run test:run`.
6. Hardware: see below. Keyboard must keep working while the device path is
   developed.

## Hardware status

Two M5Stack StickS3 boards, one per drum side. The game talks to both over
**Web Serial** (Chromium, USB-CDC, 115200 baud) through
`src/hardware/webSerial.ts` (`M5StickHub`): the browser owns the clock and
stamps each press on arrival, which is what lets the host fuse two boards
into a DON. The firmware lives in `firmware/M5StickS3_KelloTaiko` and is
documented in `docs/hardware.md`.

- Every press is sent as `E,<seq>,<kind>` (0 don, 1 ka); the board classifies
  don/ka by IMU attitude (level vs. tilted ≥22°) at the strike impulse.
- The host sends `L,<mode>[,a,b]` so each board color-codes what was judged
  (red DON, blue KA, rainbow DON, amber roll, yellow balloon).
- The UI has one *Connect* button per side because Chrome requires a user
  gesture per port; connected boards show their real state and device id.
- `HitEvent` now carries `boardId` and optional `bothSides` instead of
  `side`; keyboard presses report `boardId: left|right` (F/J, D/K).
- A clearly-labeled on-screen **simulator** (L/R Don/Ka pads) exercises the
  same two-board path when hardware is not attached.

**Still unverified:** the firmware has been compiled for
`m5stack:esp32:m5stack_sticks3` but not flashed or played against the web
app. Tilt axis, strike threshold (`STRIKE_G`) and `KA_TILT_DEG` need a real
board; treat the current values as starting points.

Note for whoever flashes firmware: the StickS3 enters download mode only by
holding power until the green LED blinks, and needs a power-cycle after
flashing before the app runs.

## Acceptance criteria (MVP)

- [ ] Start → selection → countdown → gameplay → results works end-to-end.
- [ ] Perfect at 0 ms, Good at 80 ms; overdue notes miss exactly once.
- [ ] Perfect + Good + Miss example yields 1500 points, max combo 2, 50%.
- [ ] Rolls and balloons score without changing ordinary accuracy counts.
- [ ] Three progress segments fill independently and stars unlock in order.
- [ ] Pause freezes audio/judgments; Retry resets score, notes, progress,
      listeners and audio; no duplicated listeners or audio.
- [ ] Keyboard-only play works; results match engine state exactly.
- [ ] Hardware: connect/disconnect/protocol verified on the real device, or
      the UI says "not connected" and keyboard is used.
- [ ] `npm run typecheck`, `npm run test:run`, `npm run build` all pass.
- [ ] Screens match references at 1280×720 and 1600×900.
