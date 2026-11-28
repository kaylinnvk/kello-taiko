# Hardware notes — M5Stack StickS3

Two boards, one per drum side. The current firmware was **flashed to both
boards** via `arduino-cli`; serial output has not been confirmed yet because
the StickS3 does not auto-reset after upload (see Quick start).

## Quick start (do this first)

1. Plug in one board, hold **PWR** until the green LED blinks (download mode),
   then flash. Repeat for the second board:
   ```
   arduino-cli upload -p COM6 --fqbn m5stack:esp32:m5stack_sticks3 firmware/M5StickS3_KelloTaiko
   arduino-cli upload -p COM7 --fqbn m5stack:esp32:m5stack_sticks3 firmware/M5StickS3_KelloTaiko
   ```
2. Unplug and replug each board once so the new firmware runs (upload alone
   does not reset it).
3. Hold each board **in the pose you will play in** for ~1.2 s while the
   screen says `HOLD STILL`. That pose becomes "level"; tilting away from it
   past 22° means KA. The debug line under the tilt bar shows the live angle.
4. In the app: Gameplay → **Connect** on *Left board*, pick the port, repeat
   for *Right board*. Chrome shows the serial picker; two ports must be
   different. The board's screen shows `LEFT`/`RIGHT` once assigned.
5. Hit the board with your hand/stick: red `DON` flash = don, blue `KA` flash
   = ka, rainbow `DON!` = both boards. If a swing is too soft to register,
   **press the A button** — it always counts as a strike.

## Device facts (verified earlier)
## Device facts (verified earlier)

- M5Stack StickS3, ESP32-S3-PICO-1-N8R8, 8 MB flash, 8 MB octal PSRAM.
- Display: ST7789P3, 135×240 (portrait here), M5GFX.
- PMIC: M5PM1 @ I2C 0x6E; IMU: BMI270 @ 0x68; audio codec: ES8311.
- Board core: `m5stack:esp32:m5stack_sticks3` (M5Unified 0.3.0 detects it).

## Why tilt instead of drum-strike sensors

The StickS3 has no force/piezo sensor and only one side button, which cannot
distinguish drum center from rim. The mapping used here:

| Gesture | Reported | Game meaning |
| --- | --- | --- |
| Hold level, swing down | `E,0` | Don |
| Roll sideways (≥22°) then swing down | `E,1` | Ka |
| Both boards strike the same kind within 50 ms | host fuses them | DON (big note) |
| Repeated strikes during a roll interval | each press | roll hit |
| 8 strikes during a balloon interval | each press | balloon pop |

A "strike" is a dynamic acceleration spike: `|accel − gravityEMA| > 0.55 g`
with a 130 ms refractory period. The A button is a manual strike fallback. Classifying by attitude at the moment of
impact matches the requested behavior ("facing downwards is don, tilt is
ka") while keeping the strike itself the action.

Tuning lives at the top of
`firmware/M5StickS3_KelloTaiko/M5StickS3_KelloTaiko.ino`:

- `STRIKE_G` — raise if idle handling triggers hits, lower if soft hits are
  missed.
- `KA_TILT_DEG` — how far the board must roll before a strike counts as Ka.
- `REFRACTORY_MS` — minimum gap between strikes from one board.

The board prints `D,<pitch>,<roll>` at 5 Hz, and the screen shows the same
angles, so calibration needs no host. If the tilt axis is wrong for how the
board is held, swap the axes in the `rollDeg` formula.

## Serial protocol (implemented, 115200 baud, line based)

Board → host:

```
B,<id>            boot banner, repeats every 1 s until the side is set
E,<seq>,<kind>    strike; kind 0 = don, 1 = ka
D,<pitch>,<roll>  calibration telemetry, 5 Hz
```

Host → board:

```
S,<left|right>    which side this board plays
L,<mode>[,a,b]    display: 0 idle, 1 don, 2 ka, 3 DON (rainbow),
                  4 roll, 5 balloon (a = hits, b = required)
```

The host stamps presses with the audio clock on arrival (Web Serial latency
is a few ms); the board's USB-CDC serial is polled without blocking. Each
board screen is color-coded: idle shows the current aim (red DON / blue KA),
hits flash the judged color, DON flashes rainbow, roll amber, balloon yellow
with hit progress.

LED/display updates are push-only: the host sends `L` when the judged state
changes (tracker de-duplicates), never per frame, so the link cannot flood.

## Browser side

- `src/hardware/webSerial.ts` — `M5StickHub` opens one port per side. Chrome
  requires a user gesture for each `requestPort()`, so the UI has a
  **Connect** button per board; already-authorized ports are reopened on
  mount without a prompt.
- `src/game/input.ts` — `MultiPointTracker` holds
  each press for the 50 ms simultaneous window, fuses two boards of the same
  kind into one `bothSides` event (timestamped at the pair average, so
  buffering does not cost accuracy), and passes everything else through.
- `src/hardware/simulator.ts` — labeled on-screen L/R Don/Ka pads for
  hardware-free demos.
- Web Serial needs Chrome/Edge on desktop; Firefox/Safari show an honest
  "unavailable" state and keyboard/simulator still work.

## Flashing (verified steps, unverified with this firmware)

1. `arduino-cli compile --fqbn m5stack:esp32:m5stack_sticks3 firmware/M5StickS3_KelloTaiko`
2. Hold the power button ≈2 s until the green LED blinks (download mode).
3. `arduino-cli upload --fqbn m5stack:esp32:m5stack_sticks3 -p <PORT> firmware/M5StickS3_KelloTaiko`
4. Power-cycle the board (double-click off, single-click on) — it does not
   auto-boot the app after flashing.
5. Open the game in Chrome, Start a song, then click *Connect left board* and
   *Connect right board*, choosing the two StickS3 ports. A board shows its
   side and aim color once the host sends `S,left|right`.

## Known limits

- The board cannot detect which physical drum part was hit; don/ka come from
  how the stick is held when it is swung.
- The board screen is 135×240 and shows one word at a time, not the whole
  chart.
- USB serial needs a desktop Chromium browser; two simultaneous ports are
  supported by Chrome but not tested here.
