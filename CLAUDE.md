# Central Sprite Studio: notes for Claude

- Plain static site, no build. `index.html` is the studio (one inline script), `games.js` holds one profile per game.
- Game profile fields: `name`, `key` (browser storage name; MUST equal the game's own studio prefix: CE `spritestudio`, JurassicVania `zmstudio`), `size`, `poses`, `tryPoses`, `markers` (mouth tool + mouth guide), `jaws` (CE bite "jaws open"), `newSkin` (CE skin maker), `home` (drawing opened first), `play` (game link), `liveTry` (same-site direct try), `seeds` (id -> design version; bump to ship a new version), `stamps`.
- Export contract (v1.5): `sheet.js` (ES module, `window.StudioSheet` in the pixel studio, imported by `cartoon.js`): `sheetData`
  writes the frames JSON (TexturePacker hash + `meta.format: 'sprite-studio-sheet'`, `version: 1`, `frameSize`, `game`,
  `markers`, `animations`), `readSheet` reads v1, older unversioned exports (v0) and plain TexturePacker hashes, `cutFrames`
  slices the PNG. Spec `docs/EXPORT_FORMAT.md`, schema `schema/sprite-studio-sheet.v1.schema.json`, types `sheet.d.ts`,
  unit tests `tests/sheet.test.mjs`. Projects install it pinned to a tag (`package.json` `exports['./sheet']`, `files`).
  Bump `version` in the format only when a reader would misread the file; never change frame naming (`<pose>_<n>`).
- `gm` profile = Rhopers Game Maker (GabeRhopers/CODEX): poses are its `CharacterSituation`s, hero 48x48, max 4 frames a pose
  (CODEX stores them as `SkinAsset.frames["<pose>.<index from 0>"]`).
- `as` profile = Ashes (Godot 4.7 + MetSys metroidvania, repo GabeRhopers/Ashes): pixel hero 48x42, anchor (24, 42), poses
  idle, run, jump, fall, attack, attack_up, attack_down, hurt, cheer, die, hang, climb, wall, land, dash, turn; `slots: 8`
  frames per pose (other games keep 5); starter `seeds/as/ash.json` = the game's R29 hero (made from the game's
  `art/hero/hero.png` by Ashes' `tools/art/hero_rig.py`). Frame names match the game's `art/hero/hero.json` except `jump_1` =
  `jump_up` and `fall_1` = `jump_fall`. `tests/ashes.test.mjs` checks the profile against the game's frame list.
- Per game: `frameworks/<id>.json` (canvas rules, must have `default`), `seeds/<id>/<seed>.json` (starter drawings).
- Cloud storage (when published as a Claude page with `db`): `g/<game>/projects|history|trash/<id>`, `g/<game>/meta/seeds`.
- Project file = studio format `{name,w,h,palette,poses:[{name,fps,frames:[string]}], ...framework fields}` plus `game`. `checkProjectFile` validates every import.
- To add a game: profile in `games.js`, `frameworks/<id>.json`, optional seeds, a line in `sw.js` CORE, and a test in `tests/e2e.mjs`.
- Keep in step with the game copies: Creature Evolution `public/studio/`, JurassicVania `studio/` (published page). Plan: games link here and keep only "Open project file".
- Roadmap: `sprite-studio/CENTRAL_STUDIO_PLAN.md` in the Game Makers project (next: cleanEdge + Lospec + image-q, then cartoon mode, then converters).
- `tools.js` (ES module, also `window.StudioTools`): pure helpers `scale2x`, `rotateScale` (RotSprite / simple), `parsePalette`
  (Lospec JSON, .hex, .gpl, loose hex), `lospecSlug`, `nearestColor`, `remapPalette`. Unit tests: `tests/tools.test.mjs`.
- Picture import uses image-q (`vendor/image-q.js`, ESM, loaded on first import with `import()`; keep the `.js` name: hosts
  serve `.mjs` with the wrong type). Options in `S.importOpts` / `centralstudio.import`.
- Lospec: `https://lospec.com/palette-list/<slug>.json` (CORS open); blocked inside a Claude page, so the dialog falls back to file/paste.
- Touch (v1.4): `gestures.js` (plain script, `window.StudioGestures`: `attach(stage, {cancelStroke, view, end, undo, redo,
  tip})` -> `{busy()}`, `wheel(stage, {zoomStep, pan})`, `capture(el, e)`). Two-finger pinch/pan in capture phase (tools must
  return when `GEST.busy()`), 2-finger tap undo, 3 redo, first-touch tip (`centralstudio.touchTip`). Pixel studio view =
  `S.zoom` (whole steps, crisp) + `S.pinch` (CSS scale while pinching) + `S.panX/panY` (`applyView`, `zoomTo`, `fitZoom`);
  the stage no longer scrolls. Pencil only `S.penOnly` (`centralstudio.penOnly`, auto on first pen). Touch taps for
  fill/replace/picker/mouth run on lift (`tapAction`); hold 500 ms = pick color. `window.studio` (S, frame) for tests.
- Sprite Set Maker (v1.3): `setmaker.js` (ES module, `window.SetMaker`; pure, unit tests `tests/setmaker.test.mjs`) reuses
  skinmaker's sheet reader. `prepareDrawings` (base + "Frame of <pose>" drawings, one scale, game or picture colors, feet on
  the bottom margin) -> `guessBody` / `autoJoints` (neck, mouth, hip, tail, wing) -> `rigParts` (head, jaw, body, tail,
  front/back leg, wing; pivots) -> `prepareRig` (per-part layers, Scale2x x3, parts overlap the body by ~1.5 px) ->
  `recipeFrames` (per pose name via `recipeFor`: idle, rest, walk, run, swim, fly, jump, fall, bite (`open`), claw, hurt
  (flash), celebrate, dash, still) -> `drawPose` (inverse RotSprite sampling, `fillGaps`) -> `makeSet` (project + mouth).
  UI: topbar "Sprite set" (`#btnSet`, `#setFile`), `window.setMaker` (start, ST, save) for tests. Research and next steps:
  `sprite-studio/AUTO_ANIMATION_RESEARCH.md` (Claude assist on the Claude page, cartoon output, in-betweens).
- Cartoon Studio: `cartoon.html` + `cartoon.js` (ES module). Frame = { lines, colors } canvases (+ `stale`/`url` PNG cache);
  project file `{kind:'cartoon', name, w, h, game, poses:[{name,fps,frames:[{lines,colors}]}]}` (PNG data URLs or null),
  `checkCartoonFile`. Stored in IndexedDB `centralstudio-cartoon` / store `projects`, key `<game>:<id>`; last project in
  `centralstudio.cartoon.last.<game>`. Profiles: `cartoonSize`. Fill = `fillArea` (walls = Lines alpha >= 96, grows 2 px under
  them); paper import = `paperToLines`. Brush = `vendor/perfect-freehand.js` (`getStroke`, `simulatePressure` unless pen).
  `window.cartoon` (S, save, buildSheet, openProject) is for tests. Not in the Claude page's cloud db yet (frames are too big for a doc).
- Tests: `npm test` (unit + 58 pixel + 34 cartoon Playwright checks) must pass before release; GitHub Actions runs them, then publishes to Pages.
- Release: bump `CACHE` in `sw.js` and the version in package.json; list new files in `sw.js` CORE and the Pages copy step.
