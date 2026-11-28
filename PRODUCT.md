# KELLO TAIKO — Product specification

## Goal and scope
A browser-based Taiko-inspired rhythm game for two players collaborating on development during a 90-minute workshop (single-player gameplay). Physical drumstick input is intended using workshop M5Stack hardware; exact device/firmware/transport is not yet confirmed. Keyboard fallback is mandatory. The specifications below propose practical MVP rules, not claims about official Taiko no Tatsujin mechanics.

## Core flow
Start → Song List → select playable song and difficulty → countdown → Gameplay → Results → Retry or Song List. Pause offers Resume, Restart and Quit. How to Play may be a small overlay describing controls. Settings can be deferred or limited to volume. No login, multiplayer, online leaderboard or backend.

## Song data
At least one complete playable local track and matching timestamped chart. Use original or appropriately licensed audio; supplied mockup song names, durations, BPM and cover illustrations are placeholders, not validated song data or licensed music. If no audio is provided, create an original metronome/percussion demo with Web Audio and a matching deterministic chart. Do not claim commercial songs are playable without actual authorized audio and charts.

```ts
type NoteType = 'don' | 'ka' | 'bigDon' | 'bigKa' | 'roll';
type Note = { id: string; timeMs: number; type: NoteType; durationMs?: number };
type Chart = { difficulty: 'Easy' | 'Normal' | 'Hard' | 'Extreme'; stars: number; notes: Note[] };
type Song = { id: string; title: string; artist: string; bpm: number; durationMs: number; audioUrl?: string; coverUrl?: string; category: string; charts: Chart[] };
```
Times are milliseconds from audio start. Chart notes sorted ascending; IDs unique; roll duration positive. Only expose difficulties with actual charts. Validate charts and handle audio loading errors visibly.

## Input and timing
- Don: red center hit; keyboard F (left), J (right).
- Ka: blue rim hit; keyboard D (left), K (right).
- Large Don/Ka: larger matching notes. MVP accepts a single correct hit for base points; optional two-hand bonus if matching left and right hits occur within 50 ms. Implement only if reliably tested.
- Roll: yellow head and tail; each fresh Don/Ka strike during the roll time interval earns bonus points. Ignore keyboard auto-repeat; rolls do not add combo or count as ordinary accuracy judgments.
- All input goes through a common event interface: `{ kind: 'don' | 'ka', side: 'left' | 'right', timestampMs: number }` where timestampMs is calibrated song time. Keyboard and device adapters normalize to the same format. Do not assume motion sensors can distinguish center vs rim; confirm device capabilities and use buttons/alternate mapping if needed, documenting the chosen mapping.
- Start audio on user gesture, after countdown. Use audio clock (AudioContext or media currentTime) as source of truth. Note position = targetX + (noteTimeMs - songTimeMs) × pixelsPerMs. Use constant velocity; no easing. Default travel lead time 1500 ms (configurable). Pause freezes audio and judgments; resume continues from same position. Reset fully on retry.

## Proposed MVP scoring
For the nearest unresolved ordinary note of matching type within the timing window (choose nearest, break ties by earlier time), judge absolute timing error:
| Judgment | Error | Points | Combo |
|---|---:|---:|---|
| Perfect | ≤ 50 ms | 1000 | +1 |
| Good | >50 to ≤120 ms | 500 | +1 |
| Miss | >120 ms after target | 0 | reset |

A wrong-type or early hit does not resolve a note; it may show feedback but no score. Each note resolved once. Expire overdue notes before processing new input. Large notes use same base points for MVP; optional bonus tracked separately. Rolls grant 100 points per valid fresh hit. Ordinary notes take precedence over rolls when both eligible. Keep scoring settings centralized. Score starts at 0. Max combo tracks highest combo. Accuracy = 100 × (Perfect + 0.5 × Good) / number of ordinary notes; for live accuracy use resolved notes as denominator, and display 0 or dash before any resolved notes. If no ordinary notes, display N/A and omit rank or use explicit no-notes state. Do not count rolls in accuracy denominator. At song end resolve remaining ordinary notes as Miss only after their timing windows close; ensure chart fits audio duration or allow a short silent judgment tail.

## Three-stage top progress bar
Proposed default: song completion progress = clamp(songTimeMs / durationMs, 0, 1). Three segments with thresholds 1/3, 2/3, 1, each fills continuously within its own interval and unlocks its star at threshold. Stars increase in size. This is completion progress, not skill rating; if the team prefers a performance gauge, replace the normalized metric and thresholds centrally rather than changing artwork. Pause freezes progress; retry resets all stages. Formula for equal segments: fill[i] = clamp(3 × progress - i, 0, 1), i = 0,1,2. Keep separate from difficulty stars.

## Results
Show actual final score, accuracy, max combo, Perfect, Good, Miss, song and difficulty. Proposed rank by unrounded accuracy: S ≥ 95%, A ≥ 85%, B ≥ 70%, C ≥ 50%, D otherwise. Retry reuses selection and clears session. Song List returns to selection. No fabricated values.

## Hardware integration
Inspect the workshop device and firmware before selecting transport. Keep device-specific parsing and calibration outside scoring. Show each controller's actual state; no green indicator until connection is confirmed. Provide connect/disconnect interaction when transport requires user gesture. Handle permission denial, disconnect, malformed data and duplicate events gracefully. Keyboard always works. Browser hardware APIs may require secure context/localhost and supported Chromium browser; verify on the workshop machine. Do not promise physical integration until tested.

## Priority and time budget
| Minutes | UI owner | Engine/hardware owner |
|---|---|---|
| 0–10 | Repo, assets, shared interfaces | Inspect device and agree event contract |
| 10–30 | Start/song selection | Audio clock, chart, keyboard |
| 30–50 | Gameplay HUD and sprites | Judgment, score, progress, roll |
| 50–65 | Results, pause, instructions | Hardware adapter and integration |
| 65–80 | Integrate and fix layout | Test timing, retry, disconnect |
| 80–90 | Polish and demo | Build verification and demo |

MVP: one complete playable chart, four screens, timing and scoring, three-step progress, keyboard fallback, actual results. Hardware is a priority parallel task but must not block a keyboard demo. Stretch: additional songs/difficulties, favorites, search/sort/category filtering, audio previews, calibration UI, two-hand bonuses, extra effects. Do not leave visible buttons doing nothing: implement minimal behavior or hide/disable with an explanation.

## Acceptance tests
- Start → selection → countdown → gameplay → results works end-to-end.
- Correct hits at 0 ms and 80 ms error yield Perfect/Good respectively; overdue notes miss exactly once; wrong hits do not award points.
- A Perfect, Good, Miss sequence yields 1500 points, max combo 2, final combo 0, accuracy 50% (excluding roll bonuses).
- Rolls add points without changing ordinary note counts; large notes are visually larger and playable.
- Progress crosses all three thresholds; pause freezes time; retry resets score, notes, progress and input listeners.
- Results match engine state. No duplicated audio, scoring events or listeners after navigation/retry.
- Keyboard works without hardware; actual device input and disconnect tested if hardware available.
- Production build succeeds and references are visually respected.
