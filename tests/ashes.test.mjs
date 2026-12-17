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
  'hang_1', 'hang_2', 'climb_1', 'climb_2', 'wall_1', 'wall_2', 'land_1', 'dash_1', 'dash_2',
  // Ashes R29 (one rig, 52 frames): more frames per pose, up and down slashes, the turn.
  'idle_3', 'idle_4', 'run_4', 'run_5', 'run_6', 'run_7', 'run_8', 'jump_2', 'fall_2', 'land_2', 'attack_3', 'attack_4',
  'attack_up_1', 'attack_up_2', 'attack_up_3', 'attack_down_1', 'attack_down_2', 'attack_down_3', 'cheer_3', 'cheer_4',
  'die_3', 'die_4', 'die_5', 'die_6', 'climb_3', 'dash_3', 'turn_1', 'turn_2'];
const COUNTS = { idle: 4, run: 8, jump: 2, fall: 2, attack: 4, attack_up: 3, attack_down: 3, hurt: 2, cheer: 4, die: 6, hang: 2, climb: 3,
  wall: 2, land: 2, dash: 3, turn: 2 };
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
  const sheet = sheetData({ poses: g.poses.map((name) => ({ name, fps: 8, count: COUNTS[name] })), frameW: 48, frameH: 42, columns: 8, game: 'as', image: 'hero.png' });
  const read = readSheet(JSON.stringify(sheet));
  assert.equal(read.game, 'as'); assert.equal(read.version, 1);
  const keys = read.poses.flatMap((p) => p.frames.map((f) => toAshes(f.key)));
  assert.deepEqual([...keys].sort(), [...ASHES_FRAMES].sort());
  assert.deepEqual(sheet.meta.frameSize, { w: 48, h: 42 });
});

test('the starter Ash is the game hero: 48x42, every pose, the profile palette size', async () => {
  const g = (await games()).as;
  const seed = JSON.parse(await readFile(new URL('seeds/as/ash.json', root), 'utf8'));
  assert.equal(seed.w, 48); assert.equal(seed.h, 42); assert.deepEqual(seed.anchor, [24, 42]);
  assert.deepEqual(seed.poses.map((p) => p.name), g.poses);
  for (const p of seed.poses) {
    assert.equal(p.frames.length, COUNTS[p.name], p.name);
    for (const f of p.frames) assert.equal(f.length, 48 * 42);
  }
  assert.ok(seed.palette.length <= 62);
  assert.ok(g.stamps.includes(seed.updatedAt), 'the starter keeps its stamp until someone edits it');
  assert.equal(g.seeds.ash, seed.seedVersion);
});
