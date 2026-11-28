# KELLO TAIKO — Agent instructions

## Mission
Build a playable, visually cohesive browser rhythm game for a two-person, 90-minute Qoder workshop. Read `PRODUCT.md` and `DESIGN.md` before coding. Inspect the actual repository, asset README files and reference images before making changes. The latest cohesive gameplay pack supersedes gameplay V2 and legacy gameplay artwork.

## Working rules
- Use the existing project stack if present; otherwise initialize Vite + React + TypeScript. Use CSS and browser APIs; avoid a backend, authentication, database, heavy animation libraries or unnecessary dependencies.
- Reuse supplied PNG/SVG assets. Never use a full mockup as the interactive screen or bake changing values into images. Do not regenerate or redesign supplied artwork without approval.
- Keep UI, rhythm engine, song data and hardware adapters separate. Use typed interfaces and a single source of truth for session state. Avoid duplicate timers and scoring logic.
- Use audio playback time as the rhythm clock, not frame counts or setInterval. Use requestAnimationFrame for rendering; clean up listeners, animation frames and audio on navigation/restart.
- Implement keyboard input first and keep it working alongside hardware. Inspect the actual M5Stack model, firmware, available transport and message format before choosing Web Serial, Web Bluetooth or another adapter. Never pretend a controller is connected.
- Prefer small, working vertical slices. Do not implement stretch features before the core loop works. Ask only for blockers that cannot be resolved with a reversible default.
- Preserve teammates' work. Assign ownership of UI and game/hardware modules; avoid simultaneous edits to shared files. Inspect git status before modifying files; do not overwrite unrelated changes.
- Run build/type checks and test the main flow after integration. Report what actually works, what was not tested and any remaining blockers. Do not claim hardware testing without a real device.

## Implementation order
1. Inspect assets and existing code; agree shared types and input interface.
2. Build start → song selection → gameplay → results navigation; implement a local demo track and keyboard rhythm loop.
3. Implement timing, scoring, combo, accuracy, rolls, progress and retry.
4. Integrate supplied artwork and responsive layout in parallel with engine development.
5. Connect actual hardware through the input adapter; retain keyboard fallback.
6. Test, fix and polish; add optional features only with remaining time.

## Suggested modules
```
src/
  screens/        # Start, SongList, Gameplay, Results
  components/     # shared HUD, buttons, notes, progress
  game/           # clock, judgments, scoring, session state
  hardware/       # input adapter, keyboard, device integration
  data/           # songs and beatmaps
  styles/         # design tokens and shared styles
```

## Definition of done
The app runs locally, a playable song can be selected and completed using keyboard controls, the result reflects actual hits, retry resets state, and the visual layout matches the supplied references. Hardware connection is a separate verified milestone. Update the README with launch steps, controls, device setup and limitations. Keep a brief per-person AI collaboration log if the workshop requires it (prompt, change, validation).
