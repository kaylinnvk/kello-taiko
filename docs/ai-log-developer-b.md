# AI collaboration log — Developer B (Start / Song List / Results)

Append one entry per work session. Keep it short: what you asked the AI,
what it produced, what you decided yourself, and how you validated it.

| # | Date | Prompt (summary) | AI-generated change | Human decision | Validation |
|---|---|---|---|---|---|
| 1 | 2026-11-28 | Initialize the KELLO TAIKO repo after reading AGENTS/DESIGN/PRODUCT: screen skeletons, navigation shell, mock song library, osu!taiko importer structure, asset paths, design tokens | Created `App.tsx` routes and callback contracts, Start/SongList/Results skeletons using the supplied assets, mock `Song` library with one playable demo chart, `src/data/importer/osuTaiko.ts` (circles→don/ka, spinners→roll, sliders reported as unsupported), `src/assets.ts`, `styles/tokens.css` | Init session kept placeholder songs unplayable (Play disabled, "No chart yet") instead of faking charts; importer deliberately reports slider timing as unsupported rather than guessing | `vitest` covers importer conversion/issues and shared logic; screens checked in the dev server by the init session at 1280×720 and one wider viewport |

## Notes for the next entry

- No audio or osu! beatmap files were present in the repo when it was
  initialized; add real `.osu` files or an import UI, then verify the
  importer output against the game rules before showing the chart as
  playable.
- Settings volume, favorites, sort and audio preview are intentionally not
  implemented; keep dead controls hidden or disabled with a reason.
- Record here: song data source/licensing decisions, importer fixes, and
  every prompt whose output you kept.
