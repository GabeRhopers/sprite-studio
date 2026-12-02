# Central Sprite Studio: notes for Claude

- Plain static site, no build. `index.html` is the studio (one inline script), `games.js` holds one profile per game.
- Game profile fields: `name`, `key` (browser storage name; MUST equal the game's own studio prefix: CE `spritestudio`, JurassicVania `zmstudio`), `size`, `poses`, `tryPoses`, `markers` (mouth tool + mouth guide), `jaws` (CE bite "jaws open"), `newSkin` (CE skin maker), `home` (drawing opened first), `play` (game link), `liveTry` (same-site direct try), `seeds` (id -> design version; bump to ship a new version), `stamps`.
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
- Cartoon Studio: `cartoon.html` + `cartoon.js` (ES module). Frame = { lines, colors } canvases (+ `stale`/`url` PNG cache);
  project file `{kind:'cartoon', name, w, h, game, poses:[{name,fps,frames:[{lines,colors}]}]}` (PNG data URLs or null),
  `checkCartoonFile`. Stored in IndexedDB `centralstudio-cartoon` / store `projects`, key `<game>:<id>`; last project in
  `centralstudio.cartoon.last.<game>`. Profiles: `cartoonSize`. Fill = `fillArea` (walls = Lines alpha >= 96, grows 2 px under
  them); paper import = `paperToLines`. Brush = `vendor/perfect-freehand.js` (`getStroke`, `simulatePressure` unless pen).
  `window.cartoon` (S, save, buildSheet, openProject) is for tests. Not in the Claude page's cloud db yet (frames are too big for a doc).
- Tests: `npm test` (unit + 36 pixel + 28 cartoon Playwright checks) must pass before release; GitHub Actions runs them, then publishes to Pages.
- Release: bump `CACHE` in `sw.js` and the version in package.json; list new files in `sw.js` CORE and the Pages copy step.
