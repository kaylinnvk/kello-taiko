# Kello Taiko

A two-person workshop project: a Taiko no Tatsujin-inspired browser rhythm
game with M5Stack controllers, built in 90 minutes alongside the supplied
design pack. Developer B's Start, Song List and Results screens are
implemented against the real local song library; Developer A's gameplay
screen is still the integration skeleton, so this is not yet the finished
game.

Read `PRODUCT.md` (rules), `DESIGN.md` (visual direction), `AGENTS.md`
(working rules) and `COLLABORATION.md` (ownership, contracts, branches).

## Quick start

```bash
npm install            # add --registry=https://registry.npmmirror.com in China
npm run songs:import   # scan audio/songs and copy playable local songs
npm run dev            # http://localhost:5173
npm run typecheck
npm run test:run
npm run build
```

Requires Node 20.19+ (tested on Node 22). `songs:import` also runs
automatically before `dev`, `build`, `typecheck`, `test:run` and on install.
The kit's songs are commercial audio and are gitignored; see
[Local songs](#local-songs).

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
  data/              generated song library, osu!taiko importer + tests
  data/generated/    generated manifest (gitignored, rebuilt from audio/songs)
  hardware/          keyboard adapter, M5Stick adapter (stub)
  styles/            tokens.css (design tokens), base.css (globals)
  types/contracts.ts shared domain contracts
  assets.ts          central asset paths
scripts/             generate-song-manifest.ts (local osu! library importer)
public/assets/       start-screen, song-list, gameplay, results artwork
public/local-songs/  copied audio/covers for playable local songs (gitignored)
audio/songs/         extracted osu! song folders (gitignored)
references/          original design references
other/               alternative drum/bear art
COLLABORATION.md     ownership, contracts, branches, acceptance criteria
docs/                per-developer AI collaboration logs, hardware notes
src/HelloQoder/      M5Stack smoke-test sketch
```

The cohesive gameplay pack now lives at `public/assets/gameplay/` (moved from
`gameplay-v2/` per DESIGN.md); `gameplay-old/` is kept out of production use.

## Local songs

Extract each osu! song pack into its own folder under `audio/songs/`:

```
audio/songs/<song-folder>/
  Artist - Title.osu
  audio.mp3 (or .ogg/.wav/.m4a)
  background.jpg/png (optional)
```

Run `npm run songs:import`. The script reads metadata, BPM, timing points and
hit objects, chooses the best chart per difficulty, copies audio/cover into
`public/local-songs/`, and regenerates the gitignored
`src/data/generated/songManifest.ts`. The current kit yields 3 songs and 6
charts: Hot N Cold (Easy/Normal/Hard), Try (Easy/Normal/Hard), and Touch
(mania only, shown but not playable). No native Mode 1 taiko chart is present
in the kit, so the playable charts are generated from osu!standard Mode 0.

The source packs contain commercial music and are **not redistributable**;
`audio/`, `public/local-songs/` and the generated manifest stay out of git.
Without them the app still builds and shows an empty Song List with import
instructions.

Importer rules:

- Native taiko (Mode 1): circles → don/ka, whistle/clap → ka, finish → big,
  sliders → rolls with SV/timing-derived duration, spinners → denden rolls
  with a warning (osu! files carry no balloon hit count, so balloons are not
  invented), holds flagged as unsupported.
- Standard (Mode 0): imported only with the explicit `convertStandard` flag;
  the UI marks the chart "Converted from osu!standard".
- Mania (Mode 3) is rejected with a visible reason. Original note timestamps
  are preserved.

## Current status

Done:

- Vite + React + TS toolchain with dev/build/lint/typecheck/test scripts and
  generated local-song library.
- Design tokens, asset path constants, shared contracts, and the pure,
  unit-tested `ScoreSession` scoring/progress engine.
- Developer B screens using the supplied artwork: Start (animated menu,
  settings/help dialogs), Song List (real songs, search, category, sort,
  favorites, difficulty, audio preview), Results (real `GameResult`,
  score count-up, rank medal, bear, confetti, Retry/Song List).
- End-to-end navigation with a screen transition; keyboard and mouse work.
- Honest keyboard/device status on the gameplay skeleton.

Not implemented yet (Developer A's milestone):

- Audio clock, countdown, scrolling notes, live judgments, pause/retry
  cleanup, drum animations, and real keyboard hardware input handling.
- M5Stick transport/protocol; the UI still reports "not connected".
- Settings volume is disabled until the gameplay audio layer exposes volume.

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
- Commercial song audio is not bundled. The local run uses the kit provided
  in the workspace; a fresh clone starts with an empty library.
- The supplied packs are Mode 0/Mode 3 only. Standard charts are converted
  and labelled; mania charts are not playable. No balloons can be produced
  without an explicit hit count.
- Category assignment is currently `Pop` for the kit's songs; there is no
  metadata editor or import UI.
- Developer B screens were checked at 1280×720 and 1600×900 in headless
  Chrome; other viewports and real-device rendering are unverified.
- Gameplay remains a skeleton and hardware integration is unverified on the
  real device. The menu font falls back to the system rounded sans because
  no licensed font file ships with the kit.
