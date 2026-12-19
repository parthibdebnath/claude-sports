# Y2K / 2006-console-era restyle: mockups (on hold)

An exploration, not a plan of record. Nothing in the games uses this style. The resort keeps its current look.

- `index.html`: the comparison page. Open it in a browser and drag the handle on each screen.
- `N-name-before.png`: a screenshot of the current build. `N-name-after.png`: the mockup. `N-name-compare.png`: both side by side.
- `7-tennis-480p-crt.png`: the tennis mockup squashed to 640×360 with scanlines, to judge how it reads on an old TV.
- `src/`: the mockups themselves, as HTML and SVG drawn in code. `y2k.css` and `kit.js` are the shared kit (glossy pane, candy title text, round key glyphs, hand cursor, clouds). Open any `src/*.html` at 1280×720 to see it. The fonts are M PLUS 1p and M PLUS Rounded 1c (SIL Open Font License), the closest free match to the Rodin gothic of the period.

## Design notes from the research

- The look is now called Frutiger Aero: glossy, rounded, skeuomorphic surfaces, blue skies, grass and water, an optimistic tone. Strict "Y2K" is the earlier chrome-and-translucent-plastic era (about 1998–2004).
- Nintendo's developers kept characters deliberately simple, and kept effects "neatly arranged" after overdoing them in an earlier tool (Iwata Asks: Wii Sports). So the mockups use one gloss band per panel, one selection halo and plain rounded figures.
- Menus read as a 3D space: volumetric buttons that grow and change outline on hover, a hand cursor, a short description after a pause (Game Developer, "Sense and Sensibility in the Nintendo Wii").
- Palette: sky blue `#29b6ec`, deep `#1386c4`, panel white, soft ink `#4a5157` (never black), gold `#ffcc33` for whose turn it is. Key hints are round glossy glyphs labelled with the real binding, so they still follow `CONTROLS.md`.
- Every scene moves to bright daylight. Starlight Lanes, Lantern Links and Glow Puck are named for the night, so this style would need new names or a dusk variant.
- Keep it original: no Nintendo characters, logos, fonts, sounds or the 4×3 channel grid with a clock tray.

Sources: iwataasks.nintendo.com (Wii Sports, Wii Channels, Wii hardware), gamedeveloper.com "Sense and Sensibility in the Nintendo Wii", Wikipedia "Frutiger Aero" and "Wii Menu".
