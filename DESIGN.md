# KELLO TAIKO — Design specification

## Identity
A cheerful kawaii rhythm arcade game inspired by Japanese festival imagery: pastel gradients, rounded cartoon forms, dark purple outlines, seigaiha waves, lanterns, sakura petals, stars and a friendly bear mascot. Avoid generic dashboard cards, dark cyberpunk aesthetics and emoji substitutes for supplied artwork.

## Design tokens
| Token | Value |
|---|---|
| Lavender pink | #E2ABE5 |
| Sky blue | #B8E2F6 |
| Pale lime | #EEF4BC |
| Soft pink | #F4BBD8 |
| Lavender | #D4A2F6 |
| Ink (proposed) | #63347C |
| Deep ink (proposed) | #503064 |
| Cream (proposed) | #FFF4E5 |
| Don coral (proposed) | #FF7180 |
| Ka blue (proposed) | #66BDE9 |
| Roll gold (proposed) | #FFD66E |

Use a bold rounded typeface (e.g. Fredoka). Use tabular numerals for score and combo. Keep text legible, with consistent thick purple outlines and soft cream borders. Use assets' original colors rather than recoloring illustrations arbitrarily.

## Asset setup and precedence
Extract the complete asset pack into the repository (the archive has a `KELLO-TAIKO/` wrapper). Replace the old `public/assets/gameplay/` folder with the contents of `KELLO-TAIKO-cohesive-gameplay-assets.zip` (its `art/`, `ui/`, `progress/`, `reference/` and README are at archive root). Keep the older gameplay pack outside production assets if desired. Inspect filenames before coding; paths below are relative to `public/assets/`.

| Screen | Reference |
|---|---|
| Start | `start-screen/full-screen-reference.png` |
| Song list | `song-list/reference/song-list-mockup.png` |
| Gameplay (authoritative) | `gameplay/reference/mockup.png` |
| Results | `results/reference/results-mockup.png` |

Use the supplied title logo consistently, including `gameplay/art/logo.png` and `start-screen/title-logo.png`. Use references for composition, not as rendered UI backgrounds. Artwork is approximate cutouts/recreated SVGs; minor edges may need cleanup with CSS or better source sprites. Do not stretch illustrations; preserve aspect ratio. Use flexible CSS containers for panels with dynamic text.

## Screen layouts
### Start
Logo prominently near top; bear drummer on left; large Play button and smaller Song List, Settings, How to Play buttons on right. Shared festival background, lanterns above, waves at bottom. Play leads to song selection. Use `start-screen/button-primary.svg` and `button-secondary.svg` as blank button art, with actual HTML labels/icons.

### Song selection
Three-column landscape layout: category navigation left, searchable scrollable song rows center, selected-song preview and difficulty controls right. Highlight selected row in cream/pink. Use `song-list/ui/`, `covers/`, `decorations/`. Metadata, selected category, favorites and stars are live state. Only playable songs should enable Play; do not present placeholder tracks as playable. Back/home navigation must work.

### Gameplay — highest priority
Use a 16:9 design canvas as a proportional guide, not a fixed-pixel screenshot. Scale with viewport while preserving note geometry; prioritize landscape desktop. Header: original logo upper left, song thumbnail/title/artist and difficulty upper right, pause button. Beneath: peeking bear above left HUD; three rising progress steps across remaining header width. Middle: combo and score stacked left, connected visually to a wide dark-purple horizontal note highway. Notes travel right to left toward a fixed circular hit target near lane left. Bottom: large centered taiko drum with independent inward-angled drumsticks, controller status lower left; decorative waves behind or around drum, never covering essential controls.

Use these exact latest assets:
- `gameplay/art/`: `logo.png`, `bear.png`, `drum.png`, `stick-left.png`, `stick-right.png`, `don.png`, `ka.png`, `don-large.png`, `roll-head.png`, `background.svg`, `foreground-waves.svg`, `lantern.png`, `petal.png`, `star.png`. A large Ka uses `ka.png` scaled to the same diameter as large Don; no separate large Ka in this pack.
- `gameplay/ui/`: `hud-frame.svg`, `combo-panel.svg`, `score-panel.svg`, `song-panel.svg`, `difficulty-pill.svg`, `note-lane.svg`, `hit-target.svg`, `roll-tail.svg`, `pause.svg`, `status-panel.svg`, `signal-connected.svg`, `signal-disconnected.svg`, `star-filled.svg`, `star-empty.svg`.
- `gameplay/progress/`: `step-{1,2,3}-empty.svg`, `step-{1,2,3}-fill.svg`, `milestone-{1,2,3}-locked.svg`, `milestone-{1,2,3}-unlocked.svg` (expand braces to actual filenames).

Progress has exactly three connected segments with increasing heights and small, medium, large milestone stars. Align their bottoms; place stars at segment ends. Render empty tracks first and clip fill overlays horizontally, preserving geometry. Switch each star from locked to unlocked when its threshold is met. Use configurable thresholds from PRODUCT.md; do not use the static full bar from the legacy pack.

Notes share one centerline. Small Don/Ka have the same diameter; large variants ~1.4× diameter. Drum roll head is followed by a stretchable tail proportional to duration. Keep target centered on note trajectory. Render notes as separate moving sprites clipped within lane. Labels, scores and judgments are HTML/SVG text, never rasterized placeholders. Add hit flash at target, center/rim glow on drum and independent stick rotation about handle. Connected indicators reflect real per-device state; if the sprite has a baked green dot, cover it with the correct live indicator or use the separate signal icons. Keep decorations behind controls.

### Results
Use `results/` assets and reference. Celebrating bear and rank medal left, selected song summary and score/accuracy/max combo/Perfect/Good/Miss cards right, Retry and Song List actions below. Render rank letter and all numerical values dynamically. Ensure displayed totals match the completed session.

## Motion and accessibility
Use short spring-like button hover/press effects, gentle mascot bounce, lantern swing and sparse drifting petals. During play, prioritize timing and note readability; do not animate layout positions or apply easing to note travel. Hit judgments briefly pop and fade. Respect reduced-motion preference for decorative effects; never disable essential note motion. Keep keyboard focus visible, buttons semantic, status text explicit (not color alone), and provide text labels for Don/Ka in instructions. Avoid blocking audio or gameplay with decorative animation.

## Visual acceptance
Compare each screen to its reference at 1280×720 and 1600×900. No overlapping HUD text, stretched sprites, clipped essential controls, duplicate logos, broken images or hardcoded sample statistics. Verify the three steps fill independently, stars unlock, and score updates without layout jumping.
