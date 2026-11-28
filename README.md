# Kello Taiko

A two-person workshop project: a Taiko no Tatsujin-inspired browser rhythm
game with M5Stack controllers, built in 90 minutes alongside the supplied
design pack. This repository currently contains the initialized app shell —
Vite + React + TypeScript, shared contracts, engine core, screen skeletons
and the hardware stub — not the finished game.

Read `PRODUCT.md` (rules), `DESIGN.md` (visual direction), `AGENTS.md`
(working rules) and `COLLABORATION.md` (ownership, contracts, branches).

## Quick start

```bash
npm install            # add --registry=https://registry.npmmirror.com in China
npm run dev            # http://localhost:5173
npm run typecheck
npm run test:run
npm run build
```

Requires Node 20.19+ (tested on Node 22).

## Controls (keyboard)

| Action | Keys |
|---|---|
| Don | `F` (left) / `J` (right) |
| Ka | `D` (left) / `K` (right) |
| Big Don / Big Ka | hit both sides within 50 ms |
| Drum roll | keep hitting inside the yellow tail |
| Balloon | hit the required count before it expires |

M5Stack hardware mapping is **not** implemented yet; see below.

## Repository layout

```
src/
  App.tsx            route state: start → songSelect → gameplay → results
  app/routes.ts      Route union (navigation contract)
  screens/           Start, SongList, Gameplay, Results (+ CSS each)
  components/        shared UI (added as needed)
  game/              config, judgment, scoring (ScoreSession), progress, rank, tests
  data/              mock song library, demo chart, osu!taiko importer + tests
  hardware/          keyboard adapter, M5Stick adapter (stub)
  styles/            tokens.css (design tokens), base.css (globals)
  types/contracts.ts shared domain contracts
  assets.ts          central asset paths
public/assets/       start-screen, song-list, gameplay, results artwork
references/          original design references
other/               alternative drum/bear art
COLLABORATION.md     ownership, contracts, branches, acceptance criteria
docs/                per-developer AI collaboration logs, hardware notes
src/HelloQoder/      M5Stack smoke-test sketch
```

The cohesive gameplay pack now lives at `public/assets/gameplay/` (moved from
`gameplay-v2/` per DESIGN.md); `gameplay-old/` is kept out of production use.

## Current status

Done in the initialization milestone:

- Vite + React + TS toolchain with dev/build/lint/typecheck/test scripts.
- Design tokens, asset path constants, shared `Song`/`Beatmap`/`Note`/
  `HitEvent`/`InputAdapter`/`GameState`/`GameResult` contracts.
- Pure, unit-tested `ScoreSession` implementing the PRODUCT.md scoring,
  combo, accuracy, roll/balloon and three-stage progress rules.
- Mock song library with one playable Web-Audio-demo chart (Kello Beat,
  Easy/Normal); placeholder songs are visibly unplayable.
- osu!taiko importer structure: metadata, BPM, circles→don/ka/finishers and
  spinners→rolls; slider timing is reported as unsupported, not guessed.
- Screen skeletons using the supplied artwork, with working navigation and
  honest keyboard/device status. "Preview results" fabricates a run only to
  exercise the Results screen.

Not implemented yet (the two development tracks):

- Developer A: audio clock, countdown, scrolling notes, live judgments,
  pause/retry cleanup, drum animations, keyboard+device input handling.
- Developer B: real song library and importer UI, favorites/search,
  results polish, transitions.
- Audio: no licensed audio ships here; the demo track is synthesized with
  Web Audio and needs a matching deterministic chart.

## M5Stack hardware

The workshop board is an M5Stack StickS3 (ESP32-S3, 8 MB flash, 8 MB PSRAM,
135×240 display, BMI270 IMU). The smoke test sketch is
`src/HelloQoder/HelloQoder.ino` / `M5StickS3_HelloQoder` and prints
"Hello,Qoder" on screen.

- Toolchain: `arduino-cli` with the jihulab ESP32 mirror and M5Stack's China
  board index; board `m5stack:esp32:m5stack_sticks3`.
- Flashing: hold the power button until the green LED blinks (download
  mode), upload, then power-cycle the board to run the app.
- Transport and message format for the rhythm controller are **not yet
  inspected**. `src/hardware/m5Stick.ts` reports `disconnected` and refuses
  to connect until the device protocol is confirmed — never fake a
  connection. Keyboard remains the supported input path.

## Limitations

- No backend, database, login or online leaderboard by design.
- No audio or osu! files are bundled; the importer has only been tested with
  an inline fixture.
- Screens are skeletons; layout has not been pixel-compared against every
  reference viewport yet.
- Hardware integration is unverified on the real device.
