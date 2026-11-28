# AI collaboration log — Developer A (Gameplay)

Append one entry per work session. Keep it short: what you asked the AI,
what it produced, what you decided yourself, and how you validated it.

| # | Date | Prompt (summary) | AI-generated change | Human decision | Validation |
|---|---|---|---|---|---|
| 1 | 2026-11-28 | Initialize the KELLO TAIKO repo after reading AGENTS/DESIGN/PRODUCT: Vite+React+TS, shared contracts, engine skeleton split between two owners, no full game yet | Created `src/types/contracts.ts` (Note/Beatmap/Song/HitEvent/InputAdapter/GameState/GameResult), `src/game/config.ts`, `judgment.ts`, `scoring.ts` (reference `ScoreSession`), `progress.ts`, `rank.ts`, keyboard adapter, honest M5Stick stub, Gameplay screen skeleton with real assets | Init session accepted the contract field names and the decision to keep timing constants centralized in `game/config.ts`; hardware transport left undecided on purpose | `vitest` covers Perfect/Good/Miss (1500 pts, max combo 2, 50%), wrong-type hits, rolls, balloons, progress and rank; typecheck and production build run by the init session |

| 2 | 2026-11-28 | "We’re using two boards; each board screen must show which part is being hit, color-coded: strike down = Don, tilt+strike = Ka, both boards = big DON, plus drum roll and balloon" | Built the real gameplay loop: `game/audio.ts` (synthesized Web Audio clock), `game/lane.ts`, `game/input.ts` (`MultiPointTracker` fusing both boards into DON inside 50 ms), Web Serial hub `hardware/webSerial.ts`, `hardware/simulator.ts`, full `GameplayScreen` (countdown, scrolling notes, roll tail, pinned balloon with hit counter, live HUD, pause/restart, per-board color-coded tags, connect buttons) and the StickS3 firmware in `firmware/M5StickS3_KelloTaiko` with tilt strike detection and a color-coded screen; extended `HitEvent` with `boardId`/`bothSides` and `ScoreSession` with big-note/both-sides scoring and balloon HUD accessors | Kept Don/Ka as attitude at impact because the StickS3 has no strike sensor and one button only; chose Web Serial over Wi-Fi because two boards need one shared clock and only the browser has the song clock; a single one-handed hit on a big note scores Good, both sides Perfect; balloons wait at the hit target while the interval is open | `vitest` 27 tests incl. multi-point fusion, one-hand vs both-sides big notes, balloon progress; typecheck + ESLint clean; firmware compiles for `m5stack:esp32:m5stack_sticks3`; browser run at 1280×720 verified start→countdown→notes→keyboard hits→pause→restart→results with real hits, plus simulator pads and roll/balloon HUD. Firmware not flashed, Web Serial not exercised with real boards |

| 3 | 2026-11-28 | "I only have 20 mins left — work on the boards so that it works" | Replaced the fixed tilt axis with boot-pose calibration (angle from the pose captured during `HOLD STILL`), lowered `STRIKE_G` to 0.55 g, added the A button as a manual strike, updated debug line to `D,tilt,pitch`, added serial-read script (removed), documented quick-start; flashed both boards with `arduino-cli` (COM6/COM7) | Keep Don/Ka as tilt at impact; accept button fallback because a missed IMU strike would otherwise look like a broken board | Firmware recompiled and uploaded to both boards (hash verified); serial output could not be read back — StickS3 needs a manual power-cycle after upload; two-board Web Serial not exercised because Chrome's port picker needs a user click |

## Notes for the next entry

- Both boards are flashed. Power-cycle each board, confirm the screen goes
  `HOLD STILL` → `READY`, connect both ports in Chrome and verify `LEFT` /
  `RIGHT` appear and Don/Ka flashes match the gestures.
- Tune `STRIKE_G` (0.55 g) and `KA_TILT_DEG` (22°) from the `D,tilt,pitch`
  line if soft hits are missed or handling triggers hits.
- Only then mark the hardware milestone done; the UI currently reports
  connected only when a port actually opened.
- Keep `onFinish(result: GameResult)` and the `ScoreSession` contract used by
  the unit tests; extend rather than fork scoring rules.
- Record here: real-hardware findings and any tuning values that changed.
