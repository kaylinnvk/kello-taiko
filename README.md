# Kello Taiko

A two-person workshop project: a Taiko no Tatsujin-inspired browser rhythm
game with two M5Stack controllers. The gameplay loop is playable with the
keyboard, two flashable StickS3 boards or a built-in board simulator.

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

Requires Node 20.19+ (tested on Node 22).

## Controls

Keyboard (always active):

| Action | Keys |
|---|---|
| Don | `F` (left) / `J` (right) |
| Ka | `D` (left) / `K` (right) |
| Big Don / Big Ka | both sides within 50 ms |
| Drum roll | keep hitting inside the yellow tail |
| Balloon | 8 hits before the yellow balloon expires |

M5Stick S3 boards (one per side): hold the stick level and swing **down** for
Don, roll it sideways (≥22°) and swing for Ka. Striking with both boards at
once is a DON. Each board screen color-codes the hit (red Don, blue Ka,
rainbow DON, amber roll, yellow balloon with progress).

Web Serial requires Chrome or Edge on desktop. The gameplay screen has one
*Connect* button per board (the browser asks for a port on each); connected
boards show their real state. A clearly labeled on-screen simulator
(*Simulator → On*) exposes L/R Don/Ka pads when no hardware is attached.
Firmware source and flash steps: `firmware/M5StickS3_KelloTaiko` and
`docs/hardware.md`.

## Repository layout

```
src/
  App.tsx            route state: start → songSelect → gameplay → results
  app/routes.ts      Route union (navigation contract)
  screens/           Start, SongList, Gameplay, Results (+ CSS each)
  components/        shared UI (added as needed)
  game/              audio clock, lane math, multi-point input, scoring, progress
  data/              mock song library, demo chart, osu!taiko importer + tests
  hardware/          keyboard, two-board Web Serial hub, board simulator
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

- Vite + React + TS toolchain with dev/build/lint/typecheck/test scripts.
- Design tokens, asset path constants, shared `Song`/`Beatmap`/`Note`/
  `HitEvent`/`InputAdapter`/`GameState`/`GameResult` contracts.
- Pure, unit-tested `ScoreSession` implementing the PRODUCT.md scoring,
  combo, accuracy, roll/balloon and three-stage progress rules.
- Mock song library with one playable Web-Audio-demo chart (Kello Beat,
  Easy/Normal); placeholder songs are visibly unplayable.
- osu!taiko importer structure: metadata, BPM, circles→don/ka/finishers and
  spinners→rolls; slider timing is reported as unsupported, not guessed.
- Full gameplay loop: audio-clock timing (synthesized demo track), countdown,
  scrolling notes with roll tails and a balloon counter, live judgments,
  combo/score/accuracy, three-stage progress, pause/restart/quit, results.
- Two-board input: Web Serial hub with per-board connection state, DON
  fusion inside the 50 ms window, keyboard fallback and a labeled simulator.
- Board firmware (`firmware/M5StickS3_KelloTaiko`): BMI270 strike detection,
  tilt-based don/ka, color-coded screen and the serial protocol.

Remaining work (Developer B track and stretch):

- Real song library and importer UI, favorites/search, results polish,
  transitions.
- Audio: no licensed audio ships here; the demo track is synthesized with
  Web Audio and needs a matching deterministic chart. Imported osu! songs
  need an audio URL before they can be played on the audio clock.

## M5Stack hardware

The workshop board is an M5Stack StickS3 (ESP32-S3, 8 MB flash, 8 MB PSRAM,
135×240 display, BMI270 IMU). Flash the game firmware in
`firmware/M5StickS3_KelloTaiko` to each of the two boards:

```bash
arduino-cli compile --fqbn m5stack:esp32:m5stack_sticks3 firmware/M5StickS3_KelloTaiko
arduino-cli upload  --fqbn m5stack:esp32:m5stack_sticks3 -p <PORT> firmware/M5StickS3_KelloTaiko
```

- Toolchain: `arduino-cli` with the jihulab ESP32 mirror and M5Stack's China
  board index; board `m5stack:esp32:m5stack_sticks3`.
- Flashing: hold the power button until the green LED blinks (download
  mode), upload, then power-cycle the board to run the app.
- The firmware is already flashed on both workshop boards (2026-11-28). At
  boot, hold each board in its playing pose for ~1.2 s while the screen says
  `HOLD STILL`; that pose is "level" and tilting past 22° switches to Ka.
- The A button always sends a strike, so soft swings cannot block a run.
- The serial protocol, tuning (`STRIKE_G`, `KA_TILT_DEG`) and the honest
  connection states are documented in `docs/hardware.md`.

## Limitations

- No backend, database, login or online leaderboard by design.
- No audio or osu! files are bundled; the importer has only been tested with
  an inline fixture.
- Screens were checked at 1280×720 in the in-app browser; other viewports
  were not pixel-compared against every reference yet.
- Firmware is flashed on both boards; two-board Web Serial play was **not**
  exercised in this session (the browser port picker needs a real click).
- The M5Stick cannot sense which drum part was hit; Don/Ka come from how the
  stick is held at impact (see `docs/hardware.md`).
