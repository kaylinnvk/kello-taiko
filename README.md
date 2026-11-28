# Kello Taiko

A two-person workshop project for a Taiko-inspired browser rhythm game. The game design and supplied visual assets are included here; the browser implementation is still to be built.

## Repository layout

- `PRODUCT.md` — gameplay requirements and acceptance checks
- `DESIGN.md` — visual direction
- `public/` — supplied game artwork
- `references/` — design references
- `src/HelloQoder/HelloQoder.ino` — current M5Stack hardware smoke test

## M5Stack smoke test

1. Install the ESP32 board support and the `M5Unified` library in Arduino IDE.
2. Open `src/HelloQoder/HelloQoder.ino`.
3. Select the connected ESP32-S3/M5Stack board and upload.

The sketch displays “Hello, Qoder” and is only a hardware check; it is not the rhythm game controller integration yet.

## Git notes

The included `.gitignore` excludes local Arduino SDK packages, downloaded libraries, Arduino CLI binaries, and compiled build output. Keep source sketches, artwork, and documentation under version control.
