# Sprite Studio (central)

One sprite editor for all of Rhopers' games. Pick the game at the top; each game has its own drawings, poses, canvas rules and storage, so nothing mixes.

| Game | What you get |
|---|---|
| Creature Evolution | Every hero and reef creature as a starter drawing, New skin, mouth marker, bite "jaws open" frame |
| JurassicVania | Mike's raptor with its poses (idle, run, jump, fall, land, bite, claw, hurt, dash) |
| Season's Battle | 16x16 card pictures, Endesga 32 palette |
| Rhopers Game Maker | 48x48 hero with the game's states (idle, walk, jump, swim, cast, win, lose); 32x32 enemies, items and blocks |
| Ashes | 48x42 pixel hero, 16 poses and up to 8 frames each (idle, run, jump, fall, attack, up and down slashes, hurt, cheer, die, hang, climb, wall, land, dash, turn); opens on the starter "Ash", the game's own hero (R29) |
| My own sprites | Free canvas for new ideas (default, small 16x16, tall 32x48) |

## One export for every project (v1.5)
Every project reads the same two files from **Export**: the sprite sheet PNG and the **Frames JSON**. The JSON is
TexturePacker's "JSON Hash" layout (Phaser's `load.atlas` reads it as is) plus `meta.format`, `meta.version`,
`meta.frameSize`, `meta.game` and `meta.animations` (each pose's frames and speed). The format is written down in
[docs/EXPORT_FORMAT.md](docs/EXPORT_FORMAT.md), with a JSON schema in `schema/`.
- `sheet.js` writes it (both studios) and reads it: `readSheet(json)` gives each pose's frame rectangles and refuses
  broken files with a plain message; `cutFrames(image, sheet)` cuts the PNG into one picture per frame.
- Projects get `sheet.js` pinned to a release: `npm install github:GabeRhopers/sprite-studio#v1.5.0`, then
  `import { readSheet, cutFrames } from 'sprite-studio/sheet'` (types in `sheet.d.ts`).
- A new project = a profile in `games.js` with the project's own pose names, plus `frameworks/<id>.json`.

## Tools added in v1.1
- **Rotate / Scale…** (Edit panel): any angle and size, on the selection, the moving piece or the whole frame, with a live preview. *Clean pixel art* uses RotSprite (Scale2x three times, then each new pixel takes the color under its center), so lines stay one pixel wide and no new colors appear; *Simple* is plain nearest pixel.
- **Import a palette** (top of the "Add preset colors" menu): a Lospec palette by name or link (lospec.com), a palette file (.hex, .gpl, .json, .txt) or pasted color codes. *Add* puts the new colors in your palette; *Replace* swaps the whole palette and moves every frame to the closest new colors (Undo brings it back). Inside Claude the page cannot reach Lospec; download the .hex there and use Open palette file.
- **Import picture**, now with choices: Sharp (pixel art, drawings, sheets) or Smooth (photos, paintings) resizing, up to 32 new colors picked from the picture (Wu quantizer), and dithering (None, Floyd-Steinberg, Atkinson, Sierra Lite). Choices are remembered.

## Touch controls (v1.4, both studios, `gestures.js`)
- **Two fingers:** pinch to zoom, drag to move the drawing, with any tool. A quick two-finger tap undoes, three fingers redo.
  If the first finger already started a line or a dot, it is taken back when the second one lands.
- **Drag the empty space** around the drawing with one finger (or the mouse) to move it, whatever the tool.
- **Pencil only** (✍️ next to Fit): fingers only move and zoom, only the Apple Pencil draws. It turns on by itself the
  first time a pencil touches the screen; tap ✍️ to change. (Cartoon Studio does the same after a pencil touch.)
- **Touch and hold** with the pencil tool (finger or pencil) to pick the color under it.
- With a finger, Fill, Replace, Pick and the mouth marker act when the finger lifts, so a pinch never fills by accident.
- Mouse and trackpad: the wheel zooms where the pointer is, trackpad two-finger scroll moves, trackpad pinch zooms.
  Keys: + and - zoom, 0 fits, Space or H to move.

## Sprite set from a picture (v1.3, the "Sprite set" button)
Give it a picture with 1 to 10 drawings of one character (a sprite sheet, or one drawing on a plain background or a
transparent PNG) and it makes every pose of the current game: idle, walk or swim, run, jump, fall, bite, claw, hurt,
celebrate, dash, rest...
- One drawing is the **base**. Pick a **body** (two legs, four legs, fish or swimmer, snake or eel, flyer) and drag the
  yellow **joints** (neck, mouth corner, hip line, tail root, wing root); the colored parts show how it is cut.
- Motion recipes move the parts per frame: breathing, leg swings with a lifted foot and a bob, a swimming wave, the jaw
  opening for the bite (the widest frame is the "jaws open" frame), a light flash and recoil for hurt, a roar, a crouch and
  leap. Drawn with RotSprite sampling, so lines stay crisp and no new colors appear; moving parts overlap the body so joints
  never crack.
- Other drawings on the sheet can be set as **Frame of <pose>**: your own drawings beat generated frames.
- **Size**, **Motion** strength, **Canvas** (the game's frameworks) and **Colors** (the game palette, or the picture's own 16).
- The set opens as a new project: touch up any frame with the normal tools.

## Cartoon Studio (v1.2, `cartoon.html`, the "Cartoon ✏️" button)
Smooth drawing for cartoon sprites, with the same games, poses and up to 5 frames a pose.
- **Brush** with Apple Pencil pressure (perfect-freehand), size and smoothing, **eraser**, **fill**, **color picker**, the game palette.
- **Two layers a frame:** Lines (ink) and Colors underneath. Draw the outline on Lines, then fill on Colors: the bucket stops at
  the lines and tucks the color under their soft edges.
- Once an Apple Pencil touches the screen, fingers no longer draw (palm rejection); use the hand tool or Space to move the view.
- Onion skin, white or see-through paper, zoom, undo/redo (25 steps), live animation preview.
- **Import picture** onto the current layer; a paper drawing's white becomes see-through (scans of Mike's drawings).
- **Export:** sprite sheet PNG + frames JSON (same format as the pixel studio), one frame as PNG, or a project file (`.cartoon.json`).
- Projects are kept in this browser (IndexedDB), per device, not in the cloud yet: export a project file to move or back it up.

## Moving drawings between the studio and a game
- **Use in game** saves the drawing for its game. Where the studio and the game share a web address (both on `gaberhopers.github.io`), Creature Evolution opens it right away.
- Otherwise it gives you a **project file** (`.sprite.json`) and a link to the game. Open the file in the game's own studio with **Open project file**, or paste it to Claude to make it the official drawing.
- **Ashes:** Use in game > **Copy for Ashes**, then in Ashes Settings > **Paste Ash from the studio**. Works on an iPad with no files. Ashes' Settings > **Edit Ash in Sprite Studio** opens the studio here on Ash.
- **Projects > Open project file** opens a `.sprite.json` from any studio. Files are checked first; broken ones are refused with a clear message.

## Run and test
Open `index.html` through any static web server. Tests: `npm install && npx playwright install chromium && npm test` (unit tests for `tools.js`, `setmaker.js` and `sheet.js`, then 58 pixel and 34 cartoon browser checks; add `--shots` to `node tests/e2e.mjs` for screenshots in `tests/out`).

## Credits
Palette: Endesga 32 by ENDESGA (lospec.com). Picture colors and dithering: image-q by Igor Bezkrovnyi (MIT, `vendor/`). Cartoon brush: perfect-freehand by Steve Ruiz (MIT, `vendor/`). Rotation: RotSprite method by Xenowhirl, Scale2x/EPX by Andrea Mazzoleni and Eric Johnston (own code in `tools.js`). Palettes fetched from Lospec belong to their authors (credited in the import dialog). Fonts: Pixelify Sans and Work Sans, SIL Open Font License (see `fonts/`). Studio code started from Creature Evolution's Sprite Studio.
