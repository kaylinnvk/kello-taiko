# Hardware notes — M5Stack StickS3

Verified on the workshop board during setup; keep this file updated as the
controller integration progresses.

## Device facts (verified)

- M5Stack StickS3, ESP32-S3-PICO-1-N8R8, 8 MB flash, 8 MB octal PSRAM.
- Display: ST7789P3, 135×240 (landscape 240×135 in the smoke test).
- PMIC: M5PM1 @ I2C 0x6E; IMU: BMI270 @ 0x68; audio codec: ES8311.
- Board core: `m5stack:esp32:m5stack_sticks3` (M5Unified 0.3.0 detects it).

## Flashing (verified)

1. Hold the power button ≈2 s until the green LED blinks (download mode).
2. Upload with `arduino-cli` (FQBN above, port from `arduino-cli board list`).
3. Power-cycle the board (double-click off, single-click on) — it does not
   auto-boot the app after flashing.

## Protocol (not yet inspected)

Do **not** implement a transport or message format before checking the actual
device and firmware with the team. Open questions:

- Transport: USB CDC serial (Web Serial, requires a user gesture and a
  Chromium-based browser) or Wi-Fi/WebSocket from the board?
- Message shape: one line per hit (`kind,side,t_ms`) or events queued in a
  binary frame?
- Clock: does the board timestamp hits, or does the browser stamp on
  arrival? Browser arrival time adds USB/Wi-Fi latency that must be
  calibrated.
- Which physical interaction maps to Don vs. Ka (buttons vs. IMU tilt)? IMUs
  cannot distinguish center/rim — use buttons or documented alternates.

Until this is answered, `src/hardware/m5Stick.ts` stays disconnected and the
UI must not show a green device indicator.
