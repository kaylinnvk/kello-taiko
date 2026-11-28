# AI collaboration log — Developer A (Gameplay)

Append one entry per work session. Keep it short: what you asked the AI,
what it produced, what you decided yourself, and how you validated it.

| # | Date | Prompt (summary) | AI-generated change | Human decision | Validation |
|---|---|---|---|---|---|
| 1 | 2026-11-28 | Initialize the KELLO TAIKO repo after reading AGENTS/DESIGN/PRODUCT: Vite+React+TS, shared contracts, engine skeleton split between two owners, no full game yet | Created `src/types/contracts.ts` (Note/Beatmap/Song/HitEvent/InputAdapter/GameState/GameResult), `src/game/config.ts`, `judgment.ts`, `scoring.ts` (reference `ScoreSession`), `progress.ts`, `rank.ts`, keyboard adapter, honest M5Stick stub, Gameplay screen skeleton with real assets | Init session accepted the contract field names and the decision to keep timing constants centralized in `game/config.ts`; hardware transport left undecided on purpose | `vitest` covers Perfect/Good/Miss (1500 pts, max combo 2, 50%), wrong-type hits, rolls, balloons, progress and rank; typecheck and production build run by the init session |

## Notes for the next entry

- Replace the gameplay skeleton body with the audio-clock loop
  (`AudioContext.currentTime` based), countdown, pause, retry cleanup.
- Keep `onFinish(result: GameResult)` and the `ScoreSession` contract used by
  the unit tests; extend rather than fork scoring rules.
- Do not mark the device connected until the real StickS3 protocol is
  verified; keyboard must keep working.
- Record here: audio demo track approach (Web Audio percussion), hardware
  findings, and every prompt whose output you kept.
