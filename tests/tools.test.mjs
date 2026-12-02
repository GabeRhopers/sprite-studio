// Unit tests for tools.js: `node --test tests/tools.test.mjs`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scale2x, rotateScale, parsePalette, lospecSlug, nearestColor, remapPalette } from '../tools.js';

const grid = (rows) => ({ w: rows[0].length, h: rows.length, data: Int16Array.from(rows.join('').split('').map((c) => (c === '.' ? -1 : +c))) });
const show = (r) => Array.from({ length: r.h }, (_, y) => Array.from(r.data.slice(y * r.w, y * r.w + r.w)).map((v) => (v < 0 ? '.' : v)).join(''));
const colors = (r) => new Set(Array.from(r.data).filter((v) => v >= 0));

test('scale2x doubles and rounds a diagonal', () => {
  const g = grid(['1.', '.1']);
  const r = scale2x(g.data, g.w, g.h);
  assert.equal(r.w, 4); assert.equal(r.h, 4);
  assert.deepEqual(show(r), ['11..', '1.1.', '.1.1', '..11']); // the diagonal stays a thin diagonal
  assert.deepEqual([...colors(r)], [1]);
});

test('rotating by 0 at 1x changes nothing, both methods', () => {
  const g = grid(['.12.', '1221', '.12.']);
  for (const m of ['clean', 'simple']) assert.deepEqual(show(rotateScale(g.data, g.w, g.h, 0, 1, m)), show(g));
});

test('rotating 90 degrees swaps width and height and keeps every pixel', () => {
  const g = grid(['1122', '1122', '3344']);
  const r = rotateScale(g.data, g.w, g.h, 90, 1, 'clean');
  assert.equal(r.w, 3); assert.equal(r.h, 4);
  assert.equal(Array.from(r.data).filter((v) => v >= 0).length, 12);
  assert.deepEqual(colors(r), colors(g));
});

test('clean rotation never invents colors and keeps a line about as long', () => {
  const g = grid(['................', '................', '1111111111111111', '................']);
  const r = rotateScale(g.data, g.w, g.h, 30, 1, 'clean');
  assert.deepEqual([...colors(r)], [1]);
  const n = Array.from(r.data).filter((v) => v === 1).length;
  assert.ok(n >= 13 && n <= 22, `line pixels ${n}`);
});

test('scaling 2x doubles the size', () => {
  const g = grid(['12', '34']);
  const r = rotateScale(g.data, g.w, g.h, 0, 2, 'simple');
  assert.equal(r.w, 4); assert.equal(r.h, 4);
  assert.deepEqual(show(r), ['1122', '1122', '3344', '3344']);
});

test('parsePalette reads Lospec JSON, .hex, GIMP and loose text', () => {
  assert.deepEqual(parsePalette('{"name":"x","author":"y","colors":["FF0000","00ff00"]}'), ['#ff0000', '#00ff00']);
  assert.deepEqual(parsePalette('ff0000\n00FF00\r\nff0000\n'), ['#ff0000', '#00ff00']);
  assert.deepEqual(parsePalette('GIMP Palette\nName: test\n#\n255   0   0\tRed\n  0 128 255 Blue'), ['#ff0000', '#0080ff']);
  assert.deepEqual(parsePalette('colors: #112233, #445566 and #zzzzzz'), ['#112233', '#445566']);
  assert.equal(parsePalette(Array.from({ length: 80 }, (_, i) => (i * 3 + 0x100000).toString(16)).join('\n')).length, 62);
  assert.deepEqual(parsePalette(''), []);
});

test('lospecSlug takes names and links', () => {
  assert.equal(lospecSlug('Endesga 32'), 'endesga-32');
  assert.equal(lospecSlug('https://lospec.com/palette-list/sweetie-16'), 'sweetie-16');
  assert.equal(lospecSlug('https://lospec.com/palette-list/pico-8.json'), 'pico-8');
});

test('nearestColor and remapPalette', () => {
  const pal = ['#000000', '#ffffff', '#ff0000'];
  assert.equal(nearestColor('#101010', pal), 0);
  assert.equal(nearestColor('#eeeeee', pal), 1);
  assert.equal(nearestColor('#cc2222', pal), 2);
  assert.deepEqual(remapPalette(['#fefefe', '#020202'], pal), [1, 0]);
});

import { paperToLines, fillArea, checkCartoonFile } from '../tools.js';
const img = (w, h, f) => { const a = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a.set(f(x, y), (y * w + x) * 4); return a; };

test('paperToLines: white paper vanishes, dark ink stays, color kept', () => {
  const out = paperToLines(Uint8ClampedArray.from([255, 255, 255, 255, 20, 20, 20, 255, 200, 40, 40, 255, 240, 240, 240, 255]));
  assert.equal(out[3], 0); assert.equal(out[7], 255); assert.ok(out[11] > 200); assert.equal(out[15], 0);
  assert.deepEqual([out[8], out[9], out[10]], [200, 40, 40]);
});

test('fillArea stays inside a closed line and tucks under it', () => {
  const W = 12, H = 12; // a square ring of ink from 2..9
  const walls = img(W, H, (x, y) => [0, 0, 0, (x === 2 || x === 9 || y === 2 || y === 9) && x >= 2 && x <= 9 && y >= 2 && y <= 9 ? 255 : 0]);
  const colors = new Uint8ClampedArray(W * H * 4);
  const n = fillArea(colors, walls, W, H, 5, 5, [255, 0, 0, 255]);
  assert.equal(n, 36); // the 6x6 inside
  assert.equal(colors[(5 * W + 5) * 4 + 3], 255);
  assert.equal(colors[(2 * W + 5) * 4 + 3], 255, 'grew under the ink');
  assert.equal(colors[(0 * W + 0) * 4 + 3], 0, 'outside untouched');
  assert.equal(fillArea(colors, walls, W, H, 2, 2, [0, 0, 255, 255]), 0, 'starting on a line fills nothing');
});

test('fillArea with no walls replaces one color region', () => {
  const W = 4, H = 1; const t = Uint8ClampedArray.from([10, 10, 10, 255, 10, 10, 10, 255, 200, 0, 0, 255, 10, 10, 10, 255]);
  assert.equal(fillArea(t, null, W, H, 0, 0, [0, 255, 0, 255]), 2);
  assert.deepEqual(Array.from(t.slice(12, 16)), [10, 10, 10, 255]);
});

test('checkCartoonFile', () => {
  const ok = { kind: 'cartoon', w: 64, h: 64, poses: [{ name: 'idle', fps: 6, frames: [{ lines: 'data:image/png;base64,AAA', colors: null }] }] };
  assert.equal(checkCartoonFile(ok), null);
  assert.match(checkCartoonFile({ ...ok, kind: 'pixel' }), /not a cartoon/);
  assert.match(checkCartoonFile({ ...ok, w: 5000 }), /size/);
  assert.match(checkCartoonFile({ ...ok, poses: [{ name: 'idle', frames: [{ lines: 'http://x' }] }] }), /picture/);
});
