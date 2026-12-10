// Unit tests for sheet.js, the shared export format: `node --test tests/sheet.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sheetData, readSheet, cutFrames, frameKey, FORMAT, VERSION } from '../sheet.js';

const poses = [{ name: 'idle', fps: 4, count: 2 }, { name: 'walk', fps: 8, count: 3 }, { name: 'win', fps: 6, count: 0 }];
const json = () => sheetData({ poses, frameW: 48, frameH: 48, columns: 5, image: 'zink.png', scale: 1, game: 'gm', markers: { framework: 'default' } });

test('sheetData writes TexturePacker hash frames, one row per pose', () => {
  const j = json();
  assert.deepEqual(Object.keys(j.frames), ['idle_1', 'idle_2', 'walk_1', 'walk_2', 'walk_3']);
  assert.deepEqual(j.frames.walk_3.frame, { x: 96, y: 48, w: 48, h: 48 });
  assert.deepEqual(j.frames.walk_3.sourceSize, { w: 48, h: 48 });
  assert.equal(j.frames.walk_3.rotated, false);
  assert.equal(j.meta.format, FORMAT); assert.equal(j.meta.version, VERSION);
  assert.deepEqual(j.meta.size, { w: 240, h: 144 });
  assert.deepEqual(j.meta.frameSize, { w: 48, h: 48 });
  assert.equal(j.meta.game, 'gm'); assert.deepEqual(j.meta.markers, { framework: 'default' });
  assert.deepEqual(j.meta.animations.walk, { frames: ['walk_1', 'walk_2', 'walk_3'], fps: 8 });
  assert.deepEqual(j.meta.animations.win, { frames: [], fps: 6 });
});

test('readSheet reads back what sheetData wrote, from an object or text', () => {
  for (const input of [json(), JSON.stringify(json())]) {
    const s = readSheet(input);
    assert.equal(s.version, 1); assert.equal(s.game, 'gm'); assert.equal(s.image, 'zink.png');
    assert.deepEqual(s.poses.map((p) => [p.name, p.fps, p.frames.length]), [['idle', 4, 2], ['walk', 8, 3], ['win', 6, 0]]);
    assert.deepEqual(s.poses[1].frames[2], { key: 'walk_3', x: 96, y: 48, w: 48, h: 48 });
  }
});

test('readSheet still reads exports made before the format had a version', () => {
  const old = json(); delete old.meta.format; delete old.meta.version; delete old.meta.frameSize; delete old.meta.game;
  const s = readSheet(old);
  assert.equal(s.version, 0); assert.equal(s.game, null); assert.deepEqual(s.frameSize, { w: 48, h: 48 });
  assert.equal(s.poses[1].frames.length, 3);
});

test('readSheet groups a plain TexturePacker hash by frame name', () => {
  const f = (x) => ({ frame: { x, y: 0, w: 8, h: 8 } });
  const s = readSheet({ frames: { 'run_2.png': f(8), 'run_1.png': f(0), 'run_10.png': f(16), jump: f(24) } });
  assert.deepEqual(s.poses.map((p) => [p.name, p.frames.map((r) => r.key)]), [['run', ['run_1.png', 'run_2.png', 'run_10.png']], ['jump', ['jump']]]);
});

test('readSheet refuses broken or foreign files with a plain message', () => {
  assert.throws(() => readSheet('not json'), /not JSON/);
  assert.throws(() => readSheet({}), /no frames/);
  assert.throws(() => readSheet({ frames: {}, meta: { format: 'other' } }), /"other" file/);
  const newer = json(); newer.meta.version = 2; assert.throws(() => readSheet(newer), /version 2/);
  const missing = json(); missing.meta.animations.idle.frames.push('idle_9'); assert.throws(() => readSheet(missing), /missing frame "idle_9"/);
  const outside = json(); outside.frames.idle_1.frame.x = 999; assert.throws(() => readSheet(outside), /outside the sheet/);
  const bad = json(); bad.frames.idle_1.frame.w = -1; assert.throws(() => readSheet(bad), /no valid position/);
});

test('cutFrames copies each frame rectangle into its own canvas', () => {
  const calls = [];
  const make = (w, h) => ({ w, h, getContext: () => ({ set imageSmoothingEnabled(v) { calls.push(['smooth', v]); }, drawImage: (...a) => calls.push(a.slice(1)) }) });
  const out = cutFrames('IMG', readSheet(json()), make);
  assert.deepEqual(Object.keys(out), ['idle', 'walk', 'win']);
  assert.equal(out.walk.length, 3); assert.equal(out.win.length, 0); assert.deepEqual([out.walk[2].w, out.walk[2].h], [48, 48]);
  assert.ok(calls.some((c) => c[0] === 'smooth' && c[1] === false));
  assert.ok(calls.some((c) => JSON.stringify(c) === JSON.stringify([96, 48, 48, 48, 0, 0, 48, 48])));
});

test('frameKey counts from 1', () => assert.equal(frameKey('bite', 0), 'bite_1'));

test('the JSON schema and the format constants agree', async () => {
  const schema = JSON.parse(await readFile(new URL('../schema/sprite-studio-sheet.v1.schema.json', import.meta.url), 'utf8'));
  assert.equal(schema.properties.meta.properties.format.const, FORMAT);
  assert.equal(schema.properties.meta.properties.version.const, VERSION);
  for (const k of schema.properties.meta.required) assert.ok(k in json().meta, `meta.${k} is written`);
});
