# KELLO TAIKO — Results screen
Use reference/results-mockup.png as layout inspiration, not a static screen. The mockup uses illustrative song metadata and scores. All panels and rank medals are blank; overlay live text in HTML/CSS. Reuse the song cover from the song list pack.

- Display song title, artist, selected difficulty, final score, accuracy, maximum combo, Perfect/Good/Miss counts and calculated rank from the gameplay result object.
- Render grade S/A/B/C/D over the matching blank rank SVG; rank thresholds are not specified and should be configured in game logic.
- Retry restarts the same song/difficulty; Song List returns to selection.
- Use CSS animations for score count-up, medal pop, floating confetti and bear bounce. Respect reduced-motion preferences.
- Reused start screen art and recreated SVG panels are not exact pixel extractions. Celebrating bear is an approximate silhouette cutout from the mockup; use the alternate bear if edges are objectionable. No music files included.
