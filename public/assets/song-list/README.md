# KELLO TAIKO — Song List assets

Use `reference/song-list-mockup.png` as the layout target, not as an interactive background. Place this directory under `public/assets/song-list/`.

- `decorations/`: shared start-screen artwork for visual consistency. PNG cutouts may retain edge colors; SVG backgrounds and waves are recreated.
- `ui/`: scalable blank SVG panels, normal/selected states, buttons, stars and icons. Render all text, ratings, heart states, search, scrolling and song metadata in HTML/CSS. For flexible sizes, use CSS equivalents of the rounded panels or stretch the SVG as a background.
- `covers/`: cropped illustrative placeholders, not official album covers. Forest-spirit artwork resembles an existing animated character; replace with original or licensed art before public distribution. No songs/audio included. Titles, artists, BPM, duration and ratings in mockup are illustrative and must be replaced with verified song data.

## Layout
Desktop: left category rail (~18%), central scrollable song list (~48%), right preview (~30%). Header: back, shared logo, Song List title, home. Selected row uses cream fill and pink outline. Right panel: banner, title, artist, duration, BPM, four difficulty choices, Play. Use keyboard navigation and real accessible buttons; keep selected and favorite states independent. Use responsive stacking on narrow screens.

Palette: #e2abe5 #b8e2f6 #eef4bc #f4bbd8 #d4a2f6; dark text #69458c. No text or numerical data baked into reusable UI SVGs.
