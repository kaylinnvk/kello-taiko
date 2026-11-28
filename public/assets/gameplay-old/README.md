# Pastel Taiko assets
Transparent PNG sprites cropped from the supplied sheet; stars and empty difficulty panel are SVG. Original standalone bear and drum included as alternatives.

## Dynamic UI
- score-panel.png: render score with HTML/CSS under Total Points.
- combo-panel.png: render combo count separately (above or below the label).
- song-title-panel.png: overlay song title beside the music icon.
- difficulty-panel.svg + star-filled.svg / star-empty.svg: render stars dynamically; difficulty-reference.png is a static reference only.
- Progress decoration is artwork; render progress separately using CSS.
- Stick states: swap connected/disconnected sprites or overlay a CSS status light; rotate each stick independently.
- Notes: animate using CSS/JS; use chart timestamps and audio clock for timing.

Palette: #e2abe5 #b8e2f6 #eef4bc #f4bbd8 #d4a2f6.
