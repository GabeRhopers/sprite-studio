# Sprite Studio (central)

One sprite editor for all of Rhopers' games. Pick the game at the top; each game has its own drawings, poses, canvas rules and storage, so nothing mixes.

| Game | What you get |
|---|---|
| Creature Evolution | Every hero and reef creature as a starter drawing, New skin, mouth marker, bite "jaws open" frame |
| JurassicVania | Mike's raptor with its poses (idle, run, jump, fall, land, bite, claw, hurt, dash) |
| Season's Battle | 16x16 card pictures, Endesga 32 palette |
| My own sprites | Free canvas for new ideas (default, small 16x16, tall 32x48) |

## Moving drawings between the studio and a game
- **Use in game** saves the drawing for its game. Where the studio and the game share a web address (both on `gaberhopers.github.io`), Creature Evolution opens it right away.
- Otherwise it gives you a **project file** (`.sprite.json`) and a link to the game. Open the file in the game's own studio with **Open project file**, or paste it to Claude to make it the official drawing.
- **Projects > Open project file** opens a `.sprite.json` from any studio. Files are checked first; broken ones are refused with a clear message.

## Run and test
Open `index.html` through any static web server. Tests: `npm install && npx playwright install chromium && npm test` (add `-- --shots` for screenshots in `tests/out`).

## Credits
Palette: Endesga 32 by ENDESGA (lospec.com). Fonts: Pixelify Sans and Work Sans, SIL Open Font License (see `fonts/`). Studio code started from Creature Evolution's Sprite Studio.
