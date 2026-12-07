// Unit tests for the Sprite Set Maker (setmaker.js): node --test tests/setmaker.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SM from '../setmaker.js';
import { decodeGrid } from '../skinmaker.js';

// A test sheet: white paper, `n` little two-legged creatures side by side (outline, green body, yellow head, long tail).
export function sheet(n = 1, opts = {}) {
  const cw = 120, w = cw * n, h = 90; const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const k = (y * w + x) * 4; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = 255; };
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < n; i++) {
    const ox = i * cw + 10, legShift = opts.legShift ? i * 4 : 0;
    const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { put(ox + x, y, c); mask[y * w + ox + x] = 1; } };
    fill(8, 34, 40, 42, [60, 140, 70]);        // tail
    fill(36, 26, 74, 52, [60, 140, 70]);       // body
    fill(70, 16, 98, 34, [230, 200, 60]);      // head
    fill(80, 35, 98, 40, [200, 60, 60]);       // lower jaw
    fill(44 + legShift, 53, 50 + legShift, 76, [40, 100, 50]);  // back leg
    fill(60 - legShift, 53, 66 - legShift, 76, [40, 100, 50]);  // front leg
  }
  // Dark outline around everything.
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (mask[y * w + x] && (!mask[y * w + x - 1] || !mask[y * w + x + 1] || !mask[(y - 1) * w + x] || !mask[(y + 1) * w + x])) put(x, y, [24, 20, 37]);
  return { w, h, data };
}

const filled = (s, w, h) => decodeGrid(s, w, h).flat().filter((v) => v >= 0).length;

test('finds every drawing on a sheet', () => {
  const img = sheet(3);
  const found = SM.findSprites(img);
  assert.equal(found.sprites.length, 3);
});

test('guesses a two-legged body and puts the joints in sensible places', () => {
  const img = sheet(1); const found = SM.findSprites(img);
  const d = SM.prepareDrawings(img, found, { base: 0, canvas: [48, 32], margin: 1 });
  assert.equal(SM.guessBody(d.base), 'biped');
  const j = SM.autoJoints(d.base, 'biped');
  for (const k of ['neck', 'mouth', 'hip', 'tail']) assert.ok(Array.isArray(j[k]), k);
  assert.ok(j.tail[0] < j.hip[0] && j.hip[0] < j.neck[0] && j.neck[0] <= j.mouth[0], 'tail, hip, neck, mouth from back to front');
  const rig = SM.rigParts(d.base, 'biped', j);
  for (const p of ['body', 'head', 'tail', 'frontLeg', 'backLeg']) assert.ok(rig.counts[p] > 0, 'has a ' + p);
});

test('a whole set for each game: every pose filled, frames the right size, only palette colors', () => {
  const img = sheet(1); const found = SM.findSprites(img);
  const games = { ce: [[48, 32], ['idle', 'move', 'attack', 'damage', 'celebrate', 'rest']], jv: [[32, 32], ['idle', 'run', 'jump', 'fall', 'bite', 'claw', 'hurt', 'dash']], sb: [[16, 16], ['card']], my: [[48, 32], ['idle', 'move', 'attack', 'hurt']] };
  for (const [g, [canvas, poses]] of Object.entries(games)) {
    const d = SM.prepareDrawings(img, found, { base: 0, canvas, margin: 1 });
    const { project } = SM.makeSet(d, { poses, name: g });
    assert.equal(project.poses.length, poses.length, g);
    for (const p of project.poses) {
      assert.ok(p.frames.length >= 1 && p.frames.length <= SM.MAX_FRAMES, `${g} ${p.name} frames`);
      for (const f of p.frames) {
        assert.equal(f.length, canvas[0] * canvas[1]);
        for (const ch of f) if (ch !== '.') assert.ok('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.indexOf(ch) < project.palette.length, 'color in palette');
        assert.ok(filled(f, canvas[0], canvas[1]) > 0, `${g} ${p.name} frame is not empty`);
      }
    }
    assert.ok(project.palette.length <= 62);
  }
});

test('the motion is real: walk frames differ, the bite opens the jaws, hurt flashes', () => {
  const img = sheet(1); const found = SM.findSprites(img);
  const d = SM.prepareDrawings(img, found, { base: 0, canvas: [48, 32], margin: 1 });
  const { project, recipes } = SM.makeSet(d, { poses: ['idle', 'move', 'attack', 'damage'] });
  const pose = (n) => project.poses.find((p) => p.name === n);
  assert.equal(recipes.move, 'walk');
  assert.equal(recipes.attack, 'bite');
  const walk = pose('move').frames; assert.ok(new Set(walk).size >= 4, 'walk frames are different');
  assert.equal(pose('attack').open, 1, 'jaws widest on frame 2');
  assert.notEqual(pose('attack').frames[1], pose('attack').frames[2], 'jaws snap shut');
  // Hurt frame 1 is mostly the flash color.
  const pal = project.palette;
  const bright = (s) => { const f = decodeGrid(s, 48, 32).flat().filter((v) => v >= 0); return f.reduce((t, v) => { const n = parseInt(pal[v].slice(1), 16); return t + ((n >> 16) + ((n >> 8) & 255) + (n & 255)); }, 0) / f.length; };
  assert.ok(bright(pose('damage').frames[0]) > bright(pose('idle').frames[0]) * 1.5, 'hurt flashes light');
  // The idle stays close to the drawing (no part flies off).
  const base = filled(pose('idle').frames[0], 48, 32), next = filled(pose('idle').frames[1], 48, 32);
  assert.ok(Math.abs(base - next) < base * 0.15, 'idle keeps its size');
});

test('every body type and recipe draws without losing the character', () => {
  const img = sheet(1); const found = SM.findSprites(img);
  const d = SM.prepareDrawings(img, found, { base: 0, canvas: [48, 32], margin: 1 });
  const base = d.base.flat().filter((v) => v >= 0).length;
  for (const body of Object.keys(SM.BODIES)) {
    const { project } = SM.makeSet(d, { body, poses: ['idle', 'walk', 'run', 'swim', 'fly', 'jump', 'fall', 'bite', 'claw', 'hurt', 'celebrate', 'dash', 'rest', 'card'] });
    for (const p of project.poses) for (const f of p.frames) {
      const n = filled(f, 48, 32);
      assert.ok(n > base * 0.7 && n < base * 1.35, `${body} ${p.name}: ${n} pixels vs ${base}`);
    }
  }
});

test('hand-drawn frames from the sheet are used for their pose', () => {
  const img = sheet(3, { legShift: true }); const found = SM.findSprites(img);
  const d = SM.prepareDrawings(img, found, { base: 0, assign: { 1: 'run', 2: 'run' }, canvas: [32, 32], margin: 1 });
  const { project, recipes } = SM.makeSet(d, { poses: ['idle', 'run', 'bite'] });
  assert.equal(recipes.run, 'drawn');
  assert.equal(project.poses.find((p) => p.name === 'run').frames.length, 2);
  assert.equal(recipes.bite, 'bite');
});

test('recipes follow each game\'s pose names', () => {
  assert.equal(SM.recipeFor('move', 'swimmer'), 'swim');
  assert.equal(SM.recipeFor('move', 'biped'), 'walk');
  assert.equal(SM.recipeFor('run', 'quadruped'), 'run');
  assert.equal(SM.recipeFor('move', 'flyer'), 'fly');
  assert.equal(SM.recipeFor('damage'), 'hurt');
  assert.equal(SM.recipeFor('celebrate'), 'celebrate');
  assert.equal(SM.recipeFor('card'), 'still');
  assert.equal(SM.recipeFor('something'), 'idle');
});

test('picture colors keep the drawing\'s own palette', () => {
  const img = sheet(1); const found = SM.findSprites(img);
  const d = SM.prepareDrawings(img, found, { base: 0, canvas: [48, 32], colors: 'picture' });
  assert.ok(d.palette.length <= 16);
  assert.ok(d.palette.some((c) => c.toLowerCase() === '#3c8c46'), 'the body green is kept: ' + d.palette.join(' '));
});
