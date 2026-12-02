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
