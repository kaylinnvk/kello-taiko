# KELLO TAIKO — Collaboration guide

Two developers, one 90-minute workshop, one playable keyboard-first MVP.
Read `AGENTS.md`, `PRODUCT.md` and `DESIGN.md` first; this file defines who
owns what and how the two halves meet.

## Branches

| Branch | Owner | Purpose |
|---|---|---|
| `main` | both | Always type-checks, tests and builds. Merge only via pull request. |
| `feat/gameplay` | Developer A | Gameplay screen, engine, audio, input. |
| `kay` | Developer B | Start, Song List, Results, library, importer, navigation shell. |

Create the branch from `main`, commit small vertical slices, open a PR early.
Merge `kay` first when the navigation shell changes, then `feat/gameplay`,
running `npm run typecheck && npm run test:run && npm run build` before each
merge. Developer B never rewrites or deletes `feat/gameplay`.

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
- `BeatmapSource.convertedFrom?: 'osu-standard'` is an **additive** Developer B
  field. It is only present when a Mode 0 osu!standard file was intentionally
  mapped into taiko notes; native Mode 1 and demo charts omit it. No existing
  field was renamed or removed, so Developer A's code is unaffected.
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
   The `prepare` hook runs `npm run songs:import`.
2. Put extracted osu! song folders under `audio/songs/<folder>/` (`.osu` +
   audio + optional background), then run `npm run songs:import`.
   `predev`, `prebuild` and `pretypecheck` also regenerate the manifest.
3. `npm run dev` — Start screen at http://localhost:5173.
4. Start → Song List → select a playable chart and difficulty → Play reaches
   Developer A's gameplay skeleton. "Preview results →" fabricates a run to
   exercise Results until the real loop lands.
5. Developer A replaces the skeleton body with the real clock/loop; the
   `onFinish(result)` boundary and `GameResult` fields stay the same.
6. Hardware: see below. Keyboard must keep working while the device path is
   developed.

### Developer B integration notes (2026-11-28)

- The visible library is generated, not mocked: 3 local songs / 6 playable
  charts from the supplied Mode 0 packs. Touch is Mode 3 (mania) and is
  shown as unavailable. No native Mode 1 chart exists in the local packs,
  though the importer fixtures cover native taiko, rolls, spinners and holds.
- Commercial audio, copied covers and the generated manifest are gitignored.
  A fresh clone without `audio/songs` builds with an empty library and the
  Song List instructs how to import songs.
- Song preview is Developer B's menu audio: one shared `Audio` element,
  15 s limit, stops on song change/navigation/unmount. Do not add a second
  preview or menu-click manager. Gameplay hit sounds stay with Developer A.
- Shared additive changes by Developer B: `BeatmapSource.convertedFrom`,
  extra `assets.ts` paths (`sfx`, song-list icons, results stars/UI), the
  `screen-stage` fade wrapper in `base.css`, and `tsx`/`music-metadata`
  dev dependencies for the manifest script.

## Hardware status

The workshop device is an M5Stack StickS3 (ESP32-S3, BMI270 IMU, screen,
side buttons) already flashed with `M5StickS3_HelloQoder` for a smoke test.
Transport (USB-CDC/Web Serial vs. Wi-Fi/WebSocket) and the action message
format are **not yet inspected**. `src/hardware/m5Stick.ts` therefore reports
`disconnected` and refuses to connect; no UI shows a green device indicator.
Inspect the board and firmware with the team before choosing the transport,
then implement `M5StickInputAdapter` and document the mapping and the
calibration (hit → song time) in `docs/hardware.md`.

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
- [x] Developer B navigation (Start → Song List → Play → Results → Retry /
      Song List) works with keyboard and mouse; selected difficulty is kept.
- [x] Song List uses generated local charts, search/category/sort/favorites,
      valid-chart-only Play, and a preview that stops on navigation.
- [x] Results renders the real `GameResult` (score, accuracy, combo,
      Perfect/Good/Miss, rank) with count-up, medal, bear and confetti.
- [x] `npm run typecheck`, `npm run test:run`, `npm run build` all pass.
- [x] Developer B screens match references at 1280×720 and 1600×900.
- [ ] Gameplay/audio/hardware criteria above remain Developer A's milestone.
