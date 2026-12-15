// The Ashes profile matches the game's pixel hero: `node --test tests/ashes.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { sheetData, readSheet } from '../sheet.js';

const root = new URL('..', import.meta.url);
const games = async () => { const ctx = { window: {} }; vm.runInNewContext(await readFile(new URL('games.js', root), 'utf8'), ctx); return JSON.parse(JSON.stringify(ctx.window.STUDIO_GAMES)); };
const fw = async () => JSON.parse(await readFile(new URL('frameworks/as.json', root), 'utf8'));

// The frames Ashes v0.7 ships in art/hero_px/hero.json (48x42, anchor 24,42), and how many the game plays per pose.
const ASHES_FRAMES = ['attack_1', 'attack_2', 'cheer_1', 'cheer_2', 'die_1', 'die_2', 'hurt_1', 'hurt_2', 'idle_1', 'idle_2',
  'jump_fall', 'jump_up', 'run_1', 'run_2', 'run_3',
  // Ashes R20 to R22 (art/hero/hero.json): ledge hang and climb, wall slide, landing, dash.
  'hang_1', 'hang_2', 'climb_1', 'climb_2', 'wall_1', 'wall_2', 'land_1', 'dash_1', 'dash_2'];
const COUNTS = { idle: 2, run: 3, jump: 1, fall: 1, attack: 2, hurt: 2, cheer: 2, die: 2, hang: 2, climb: 2, wall: 2, land: 1, dash: 2 };
// Sprite Studio names every frame <pose>_<n>; the game's two odd names map like this.
const toAshes = (key) => ({ jump_1: 'jump_up', fall_1: 'jump_fall' })[key] || key;

test('the Ashes profile and its framework agree on size, anchor and poses', async () => {
  const g = (await games()).as; const d = (await fw()).default;
  assert.equal(g.name, 'Ashes');
  assert.deepEqual(g.size, [48, 42]); assert.deepEqual(d.canvas, g.size);
  assert.deepEqual(d.anchor, [24, 42]);
  assert.deepEqual(d.poses, g.poses);
  assert.ok(g.tryPoses.every((p) => g.poses.includes(p)));
  assert.notEqual(g.key, 'spritestudio', 'Ashes keeps its drawings apart from the other games');
});

test('an Ashes sheet gives exactly the frames the game ships', async () => {
  const g = (await games()).as;
  const sheet = sheetData({ poses: g.poses.map((name) => ({ name, fps: 8, count: COUNTS[name] })), frameW: 48, frameH: 42, columns: 5, game: 'as', image: 'hero.png' });
  const read = readSheet(JSON.stringify(sheet));
  assert.equal(read.game, 'as'); assert.equal(read.version, 1);
  const keys = read.poses.flatMap((p) => p.frames.map((f) => toAshes(f.key)));
  assert.deepEqual([...keys].sort(), [...ASHES_FRAMES].sort());
  assert.deepEqual(sheet.meta.frameSize, { w: 48, h: 42 });
});
