# Sprite Studio sheet format (version 1)

Sprite Studio is the one place where sprites for all of Rhopers' projects are drawn. Projects never
share code with the studio: they read the files it exports. This page is that contract.

An export is two files with the same name:

- `<name>.png`: the sprite sheet. One row per pose, one column per frame, every frame the same size.
- `<name>.json`: the frames JSON described here (schema: `schema/sprite-studio-sheet.v1.schema.json`).

Both studios (pixel `index.html` and Cartoon `cartoon.html`) write this format through `sheet.js`.

## The JSON

The layout is TexturePacker's "JSON Hash", so tools that read TexturePacker atlases (Phaser's
`load.atlas`, for one) load it as is. Sprite Studio adds fields under `meta`.

```json
{
  "frames": {
    "idle_1": { "frame": { "x": 0, "y": 0, "w": 144, "h": 144 }, "rotated": false, "trimmed": false,
                "spriteSourceSize": { "x": 0, "y": 0, "w": 144, "h": 144 }, "sourceSize": { "w": 144, "h": 144 } },
    "walk_1": { "frame": { "x": 0, "y": 144, "w": 144, "h": 144 }, "...": "..." },
    "walk_2": { "frame": { "x": 144, "y": 144, "w": 144, "h": 144 }, "...": "..." }
  },
  "meta": {
    "app": "Sprite Studio",
    "format": "sprite-studio-sheet",
    "version": 1,
    "image": "zink.png",
    "size": { "w": 720, "h": 1008 },
    "scale": "3",
    "frameSize": { "w": 144, "h": 144 },
    "game": "gm",
    "markers": { "framework": "default" },
    "animations": {
      "idle": { "frames": ["idle_1"], "fps": 4 },
      "walk": { "frames": ["walk_1", "walk_2"], "fps": 8 }
    }
  }
}
```

| Field | Meaning |
|---|---|
| `frames` | One entry per frame, named `<pose>_<n>`, `n` counted from 1. Positions are in sheet pixels. |
| `meta.format`, `meta.version` | Always `"sprite-studio-sheet"` and `1` for this version. |
| `meta.size` | The whole PNG. `meta.frameSize` is one frame (drawing size times `scale`). |
| `meta.scale` | Export scale as a string, as TexturePacker writes it. `"3"` means every drawing pixel is 3x3. |
| `meta.animations` | Pose name to its frames in play order and its speed. A pose with no drawing has `frames: []`. |
| `meta.game` | The studio profile the drawing was made for (`ce`, `jv`, `sb`, `my`, `gm`, `as`...). Optional. |
| `meta.markers` | Optional drawing markers in drawing pixels, before scale: `framework`, `mouth` `[x, y]`, `bodyRadius`, `pixelScale`. |

Rules every drawing follows (the studio's frameworks enforce them): frames face right, feet on the
bottom row, transparent background, no trimming or rotation.

### Versions

- `version` goes up only when a reader would misread the file. Adding an optional field does not change it.
- Readers must refuse a version newer than they know (`readSheet` does, with a plain message).
- Files exported before this page existed have no `format`/`version`. They have the same layout, and
  `readSheet` reads them as version 0.

## Reading a sheet in a project

### Phaser 3

Phaser loads TexturePacker atlases directly. Build the animations from `meta.animations`:

```js
// preload: the atlas, plus the same JSON as data so the poses and speeds can be read
this.load.atlas('zink', 'sprites/zink.png', 'sprites/zink.json');
this.load.json('zink-meta', 'sprites/zink.json');
// create
const { meta } = this.cache.json.get('zink-meta');
for (const [pose, a] of Object.entries(meta.animations)) {
  if (!a.frames.length) continue;
  this.anims.create({ key: `zink-${pose}`, frames: a.frames.map((frame) => ({ key: 'zink', frame })), frameRate: a.fps, repeat: -1 });
}
```

### Any web project (one picture per frame)

`sheet.js` is a plain ES module with no dependencies:

```js
import { readSheet, cutFrames } from 'sprite-studio/sheet';
const sheet = readSheet(await (await fetch('zink.json')).text()); // throws a plain Error if the file is wrong
const img = new Image(); img.src = 'zink.png'; await img.decode();
const frames = cutFrames(img, sheet);          // { idle: [canvas], walk: [canvas, canvas], ... }
const walk2 = frames.walk[1].toDataURL('image/png');
```

Types are in `sheet.d.ts`.

### Getting `sheet.js` into a project

- **npm projects (Vite, TypeScript):** install it from GitHub, pinned to a release tag, so a studio
  change never reaches a game until you move the tag:
  `npm install github:GabeRhopers/sprite-studio#v1.5.0`, then `import ... from 'sprite-studio/sheet'`.
- **Plain static pages:** import it from the published studio:
  `import { readSheet } from 'https://gaberhopers.github.io/sprite-studio/sheet.js'`, or copy the file in.
- **Engines that read TexturePacker atlases:** nothing to install; read `meta.animations` for poses and speeds.

## Adding a new project to the studio

1. A profile in `games.js`: name, storage `key`, canvas `size`, the project's own pose names (`poses`).
   Name poses the way the project names them, so the import needs no translation table.
2. `frameworks/<id>.json` with a `default` framework (canvas, margin, rules).
3. A line for the framework file in `sw.js` CORE, and a check in `tests/e2e.mjs`.
4. In the project: read exported sheets with `readSheet` (or `load.atlas`).
