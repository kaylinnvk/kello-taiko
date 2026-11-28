# AI collaboration log — Developer B (Start / Song List / Results)

Append one entry per work session. Keep it short: what you asked the AI,
what it produced, what you decided yourself, and how you validated it.

| # | Date | Prompt (summary) | AI-generated change | Human decision | Validation |
|---|---|---|---|---|---|
| 1 | 2026-11-28 | Initialize the KELLO TAIKO repo after reading AGENTS/DESIGN/PRODUCT: screen skeletons, navigation shell, mock song library, osu!taiko importer structure, asset paths, design tokens | Created `App.tsx` routes and callback contracts, Start/SongList/Results skeletons using the supplied assets, mock `Song` library with one playable demo chart, `src/data/importer/osuTaiko.ts` (circles→don/ka, spinners→roll, sliders reported as unsupported), `src/assets.ts`, `styles/tokens.css` | Init session kept placeholder songs unplayable (Play disabled, "No chart yet") instead of faking charts; importer deliberately reports slider timing as unsupported rather than guessing | `vitest` covers importer conversion/issues and shared logic; screens checked in the dev server by the init session at 1280×720 and one wider viewport |
| 2 | 2026-11-28 | Continue as Developer B on branch `kay`: build the real local song library from the supplied osu! packs, extend the importer with native-taiko/roll/balloon semantics, then finish Song List, Start and Results against the mockups without touching Developer A files | Auto-generating library script (`scripts/generate-song-manifest.ts` → gitignored `src/data/generated/songManifest.ts`, copied local audio/covers), rewritten importer with Mode 1 native support, explicit `convertStandard` for Mode 0, SV-aware slider-roll durations, spinner/denden and hold warnings, `convertedFrom` provenance; real 3-song/6-chart library; fully styled Song List with search/category/sort/favorites/difficulty/15s preview; asset-backed Start with lantern/petal/button animation and functional settings/help dialogs; Results using live `GameResult` with count-up, medal pop, bear/confetti animation, Retry and Song List; shared UI click/preview audio module; screen-stage transitions | Kept Developer A's gameplay/engine/hardware files untouched; used an opt-in `convertStandard` flag and surfaced conversion in the UI instead of mislabelling Mode 0 as native; refused mania charts and did not invent balloon counts; kept commercial audio out of git; moved Developer B's branch name to `kay` | `npm run typecheck`, `npm run test:run` (20 tests, 8 importer) and `npm run build` pass; headless Chrome end-to-end checks (22 assertions) cover dialogs, search, category, favorites, difficulty, trusted-gesture preview audio, Play, Results data, Retry, Quit, Home and Back with zero runtime errors; screenshots reviewed at 1280×720 and 1600×900 |

## Notes for the next entry

- Developer A still owns the gameplay loop, audio clock and hit sounds. The
  Results screen consumes the existing `GameResult` boundary unchanged.
  Hand over the `convertedFrom` provenance note and confirm the gameplay HUD
  can show converted charts honestly.
- Real library is generated from `audio/songs` (gitignored local osu! packs).
  The supplied packs are Mode 0/Mode 3 only: 3 songs and 6 converted charts
  are playable; Touch (mania) is shown but intentionally has no chart. A
  native Mode 1 chart is covered by fixtures but not present in the local
  packs.
- Song preview starts 30% into the track (max 30 s) and stops after 15 s or
  on any navigation. Settings volume remains disabled until Developer A's
  audio layer exposes a volume contract; do not add a second audio manager.
- Pending work: integrate the real gameplay audio/clock, keep keyboard input
  working, verify the hardware protocol, and replace the system font fallback
  if a licensed rounded font is supplied.
