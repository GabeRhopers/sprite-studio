# Sprite Studio (central)

One sprite editor for all of Rhopers' games. Pick the game at the top; each game has its own drawings, poses, canvas rules and storage, so nothing mixes.

| Game | What you get |
|---|---|
| Creature Evolution | Every hero and reef creature as a starter drawing, New skin, mouth marker, bite "jaws open" frame |
| JurassicVania | Mike's raptor with its poses (idle, run, jump, fall, land, bite, claw, hurt, dash) |
| Season's Battle | 16x16 card pictures, Endesga 32 palette |
| My own sprites | Free canvas for new ideas (default, small 16x16, tall 32x48) |

## Tools added in v1.1
- **Rotate / Scale…** (Edit panel): any angle and size, on the selection, the moving piece or the whole frame, with a live preview. *Clean pixel art* uses RotSprite (Scale2x three times, then each new pixel takes the color under its center), so lines stay one pixel wide and no new colors appear; *Simple* is plain nearest pixel.
- **Import a palette** (top of the "Add preset colors" menu): a Lospec palette by name or link (lospec.com), a palette file (.hex, .gpl, .json, .txt) or pasted color codes. *Add* puts the new colors in your palette; *Replace* swaps the whole palette and moves every frame to the closest new colors (Undo brings it back). Inside Claude the page cannot reach Lospec; download the .hex there and use Open palette file.
- **Import picture**, now with choices: Sharp (pixel art, drawings, sheets) or Smooth (photos, paintings) resizing, up to 32 new colors picked from the picture (Wu quantizer), and dithering (None, Floyd-Steinberg, Atkinson, Sierra Lite). Choices are remembered.

## Moving drawings between the studio and a game
- **Use in game** saves the drawing for its game. Where the studio and the game share a web address (both on `gaberhopers.github.io`), Creature Evolution opens it right away.
- Otherwise it gives you a **project file** (`.sprite.json`) and a link to the game. Open the file in the game's own studio with **Open project file**, or paste it to Claude to make it the official drawing.
- **Projects > Open project file** opens a `.sprite.json` from any studio. Files are checked first; broken ones are refused with a clear message.

## Run and test
Open `index.html` through any static web server. Tests: `npm install && npx playwright install chromium && npm test` (unit tests for `tools.js`, then 36 browser checks; add `--shots` to `node tests/e2e.mjs` for screenshots in `tests/out`).

## Credits
Palette: Endesga 32 by ENDESGA (lospec.com). Picture colors and dithering: image-q by Igor Bezkrovnyi (MIT, `vendor/`). Rotation: RotSprite method by Xenowhirl, Scale2x/EPX by Andrea Mazzoleni and Eric Johnston (own code in `tools.js`). Palettes fetched from Lospec belong to their authors (credited in the import dialog). Fonts: Pixelify Sans and Work Sans, SIL Open Font License (see `fonts/`). Studio code started from Creature Evolution's Sprite Studio.
