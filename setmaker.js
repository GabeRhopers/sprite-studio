// Sprite Set Maker: from one picture with 1 to 10 drawings of a character, a full pixel sprite set (idle, walk or swim,
// run, jump, fall, bite, claw, hurt, celebrate, dash...) for any game's poses. Pure (no page, no storage), so it is
// unit tested in Node: `node --test tests/setmaker.test.mjs`. The page loads it as window.SetMaker.
//
// How it works (see sprite-studio/AUTO_ANIMATION_RESEARCH.md in the Game Makers project):
//  1. Read the sheet with the skin engine (skinmaker.js): background out, each drawing found, labels skipped.
//  2. One drawing is the base. It is shrunk to art pixels at one scale and mapped to the game's colors (Endesga 32 plus up
//     to 3 signature colors) or to the picture's own colors; the head must point right.
//  3. Rig: a body type (two legs, four legs, swimmer, snake, flyer) and a few joints (neck, mouth corner, hip line, tail
//     root, wing) cut the drawing into parts: head, jaw, body, tail, front and back legs, wing.
//  4. Motion recipes move the parts per frame (rotate around a joint, shift), with a whole-body bob, squash, lean and a
//     swimming wave. Each frame is drawn with RotSprite-style sampling (Scale2x three times, then the color under each new
//     pixel's center), so lines stay crisp and no new colors appear. Small gaps at joints are filled.
//  5. Drawings from the sheet given a pose are used as that pose's frames instead (hand-drawn beats generated).

import { findSprites, sampleSprite, buildPalette, mapColors, compactPalette, encodeGrid, flipGrid, bbox, hexToRgb, rgbToHex, ENDESGA32 } from './skinmaker.js';
import { scale2x } from './tools.js';

export { findSprites };
export const MAX_DRAWINGS = 10;
export const MAX_FRAMES = 5;
const UP = 8; // RotSprite: Scale2x three times

// ------------------------------------------------------------------ body types and parts
/** Body types: which joints they use and the order their parts are drawn in (back to front). */
export const BODIES = {
  biped: { name: 'Two legs', joints: ['neck', 'mouth', 'hip', 'tail'], order: ['backLeg', 'tail', 'body', 'head', 'jaw', 'frontLeg'] },
  quadruped: { name: 'Four legs', joints: ['neck', 'mouth', 'hip', 'tail'], order: ['backLeg', 'tail', 'body', 'head', 'jaw', 'frontLeg'] },
  swimmer: { name: 'Fish or swimmer', joints: ['neck', 'mouth', 'hip', 'tail'], order: ['backLeg', 'tail', 'body', 'head', 'jaw', 'frontLeg'] },
  snake: { name: 'Snake or eel', joints: ['neck', 'mouth'], order: ['body', 'head', 'jaw'] },
  flyer: { name: 'Flyer (wings)', joints: ['neck', 'mouth', 'hip', 'tail', 'wing'], order: ['backLeg', 'tail', 'body', 'head', 'jaw', 'frontLeg', 'wing'] },
};
export const JOINT_LABELS = { neck: 'Neck', mouth: 'Mouth corner', hip: 'Hip (legs start)', tail: 'Tail root', wing: 'Wing root' };
export const PART_COLORS = { body: '#8b9bb4', head: '#feae34', jaw: '#e43b44', tail: '#3e8948', frontLeg: '#0099db', backLeg: '#124e89', wing: '#b55088' };
const PART_IDS = ['body', 'head', 'jaw', 'tail', 'frontLeg', 'backLeg', 'wing'];

const emptyGrid = (w, h) => Array.from({ length: h }, () => new Array(w).fill(-1));

/** A first guess at the body type from the drawing's shape: long and thin = snake, long = swimmer, feet = legs. */
export function guessBody(grid) {
  const b = bbox(grid); if (!b) return 'biped';
  const W = b.x1 - b.x0 + 1, H = b.y1 - b.y0 + 1, aspect = W / H;
  if (aspect >= 3.6) return 'snake';
  // Feet: separate runs of filled columns in the lowest eighth of the drawing.
  const band = Math.max(1, Math.round(H / 8));
  const cols = new Array(W).fill(false);
  for (let y = b.y1 - band + 1; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (grid[y][x] >= 0) cols[x - b.x0] = true;
  let runs = 0, filled = 0; cols.forEach((c, i) => { if (c) { filled++; if (!i || !cols[i - 1]) runs++; } });
  const feet = filled / W < 0.6;
  if (feet && runs >= 3) return 'quadruped';
  if (feet && aspect < 2.4) return 'biped';
  return 'swimmer';
}

/** Where the joints probably are, from the drawing's outline (facing right). Every joint is [x, y] in canvas pixels. */
export function autoJoints(grid, body) {
  const b = bbox(grid); if (!b) return {};
  const W = b.x1 - b.x0 + 1, H = b.y1 - b.y0 + 1;
  const rows = [], cols = [];
  for (let y = b.y0; y <= b.y1; y++) { let n = 0; for (let x = b.x0; x <= b.x1; x++) if (grid[y][x] >= 0) n++; rows.push(n); }
  for (let x = b.x0; x <= b.x1; x++) { let n = 0; for (let y = b.y0; y <= b.y1; y++) if (grid[y][x] >= 0) n++; cols.push(n); }
  const midY = (x) => { let s = 0, n = 0; for (let y = b.y0; y <= b.y1; y++) if (grid[y][x] >= 0) { s += y; n++; } return n ? Math.round(s / n) : Math.round(b.y0 + H / 2); };
  const clamp = (v, a, c) => Math.max(a, Math.min(c, v));
  const maxCol = Math.max(...cols), maxRow = Math.max(...rows);
  // Tail root: the first column from the back that is at least half as tall as the thickest one.
  let tx = cols.findIndex((n) => n >= maxCol * 0.5); if (tx < 0) tx = Math.round(W * 0.3);
  tx = b.x0 + clamp(tx, Math.round(W * 0.12), Math.round(W * 0.45));
  // Neck: the narrowest column between 55% and 85% of the length (heads are thicker than necks).
  let nx = -1, nBest = Infinity;
  for (let i = Math.round(W * 0.58); i <= Math.round(W * 0.76); i++) if (cols[i] < nBest - 0.01) { nBest = cols[i]; nx = i; }
  if (nx < 0 || nBest > maxCol * 0.75) nx = Math.round(W * (body === 'snake' ? 0.8 : 0.68));
  nx += b.x0;
  // Hip line: legs start where the rows get much thinner, below a third of the height.
  let hy = -1;
  if (body !== 'snake') {
    for (let i = Math.round(H * 0.4); i < H; i++) if (rows[i] < maxRow * 0.55) { hy = i - 1; break; }
    if (hy < 0 || body === 'swimmer') hy = Math.round(H * (body === 'swimmer' ? 0.72 : 0.7));
    hy = b.y0 + clamp(hy, Math.round(H * 0.42), Math.round(H * 0.88));
  }
  let legSum = 0, legN = 0;
  if (hy >= 0) for (let y = hy + 1; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (grid[y][x] >= 0) { legSum += x; legN++; }
  const fx = b.x1 - Math.max(1, Math.round(W * 0.06));
  const mx = Math.round(nx + (b.x1 - nx) * 0.4);
  const j = { neck: [nx, midY(nx)], mouth: [mx, midY(fx)] };
  if (hy >= 0) { j.hip = [legN ? Math.round(legSum / legN) : Math.round(b.x0 + W / 2), hy]; j.tail = [tx, midY(tx)]; }
  if (body === 'flyer') j.wing = [Math.round((tx + nx) / 2), Math.round(b.y0 + H * 0.35)];
  const out = {};
  for (const k of BODIES[body].joints) if (j[k]) out[k] = j[k];
  return out;
}

/**
 * Cut the drawing into parts with the joints. Returns a grid of part names (null = empty) and each part's pivot.
 * Tail: behind the tail root. Head: in front of the neck, above the hip line; the jaw is the head below and in front of
 * the mouth corner. Legs: below the hip line (two legs split at the hip, four legs at the middle of the body). Wing:
 * above the wing root, between tail and neck.
 */
export function rigParts(grid, body, joints) {
  const H = grid.length, W = grid[0].length;
  const parts = Array.from({ length: H }, () => new Array(W).fill(null));
  const j = joints, has = (k) => Array.isArray(j[k]);
  const split = body === 'quadruped' && has('tail') && has('neck') ? (j.tail[0] + j.neck[0]) / 2 : has('hip') ? j.hip[0] : W / 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x] < 0) continue;
    let p = 'body';
    const low = has('hip') && y > j.hip[1];
    if (has('tail') && x <= j.tail[0]) p = 'tail';
    else if (low) p = x >= split ? 'frontLeg' : 'backLeg';
    else if (has('neck') && x >= j.neck[0]) p = (has('mouth') && x >= j.mouth[0] && y > j.mouth[1]) ? 'jaw' : 'head';
    else if (has('wing') && y < j.wing[1] && (!has('tail') || x > j.tail[0])) p = 'wing';
    parts[y][x] = p;
  }
  // Pivots: joints, and for legs the middle of each leg's top row.
  const pivots = { body: [W / 2, H / 2] };
  if (has('neck')) pivots.head = j.neck.slice();
  if (has('mouth')) pivots.jaw = j.mouth.slice();
  if (has('tail')) pivots.tail = j.tail.slice();
  if (has('wing')) pivots.wing = j.wing.slice();
  for (const leg of ['frontLeg', 'backLeg']) {
    let top = Infinity, sx = 0, n = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (parts[y][x] === leg) { if (y < top) { top = y; sx = 0; n = 0; } if (y === top) { sx += x; n++; } }
    if (n) pivots[leg] = [sx / n, has('hip') ? j.hip[1] + 0.5 : top];
  }
  const counts = {}; for (const row of parts) for (const p of row) if (p) counts[p] = (counts[p] || 0) + 1;
  return { parts, pivots, counts };
}

// ------------------------------------------------------------------ motion recipes
/**
 * Which recipe makes a pose, from its name (each game names its poses its own way). Swimmers and snakes swim where
 * others walk; flyers fly.
 */
export function recipeFor(poseName, body) {
  const n = String(poseName).toLowerCase();
  const moving = body === 'swimmer' || body === 'snake' ? 'swim' : body === 'flyer' ? 'fly' : 'walk';
  if (/^(move|walk|swim|fly|crawl)/.test(n)) return n.startsWith('walk') && moving !== 'swim' ? 'walk' : moving;
  if (/^run/.test(n)) return moving === 'walk' ? 'run' : moving;
  if (/^(attack|bite|chomp)/.test(n)) return 'bite';
  if (/^(claw|kick|slash|swipe|punch)/.test(n)) return 'claw';
  if (/^(damage|hurt|hit)/.test(n)) return 'hurt';
  if (/^(celebrate|roar|win|cheer)/.test(n)) return 'celebrate';
  if (/^(jump|hop|leap)/.test(n)) return 'jump';
  if (/^fall/.test(n)) return 'fall';
  if (/^dash/.test(n)) return 'dash';
  if (/^(rest|sleep)/.test(n)) return 'rest';
  if (/^(card|still|icon|portrait)/.test(n)) return 'still';
  return 'idle';
}
export const RECIPE_LABELS = { idle: 'Idle (breathing)', rest: 'Rest', walk: 'Walk', run: 'Run', swim: 'Swim', fly: 'Fly', jump: 'Jump', fall: 'Fall', bite: 'Bite', claw: 'Claw', hurt: 'Hurt', celebrate: 'Celebrate', dash: 'Dash', still: 'Still' };

/**
 * The frames of a recipe. Each frame: { root: {dx, dy, a, sx, sy}, head|jaw|tail|frontLeg|backLeg|wing: {a, dx, dy},
 * wave: {amp, phase}, flash }. Angles in degrees (positive = clockwise on screen), offsets in pixels, scaled by `k`
 * (the drawing's height / 24) and `amt` (the strength slider). `open` = the frame where the jaws are widest.
 */
export function recipeFrames(name, body, k = 1, amt = 1) {
  const A = (d) => d * amt, P = (px) => Math.round(px * k * amt);
  const TAU = Math.PI * 2;
  const F = [];
  const legs = (f, a) => { f.frontLeg = { a: -a }; f.backLeg = { a }; if (body === 'quadruped') { f.frontLeg.a *= 0.9; } };
  const swimmy = body === 'swimmer' || body === 'snake';
  let fps = 8, open;
  switch (name) {
    case 'idle': case 'rest': {
      const n = name === 'rest' ? 2 : 4, m = name === 'rest' ? 0.5 : 1; fps = name === 'rest' ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const s = Math.sin((i / n) * TAU);
        F.push({ root: { sy: 1 + 0.04 * s * amt * m, sx: 1 - 0.02 * s * amt * m, dy: 0 }, head: { a: A(2.5 * s * m) }, tail: { a: A(5 * Math.sin((i / n) * TAU + 1) * m) },
          wing: { a: A(-4 * s * m) }, wave: swimmy ? { amp: 0.5 * k * amt * m, phase: (i / n) * TAU } : null });
      }
      break;
    }
    case 'walk': case 'run': case 'fly': {
      const run = name === 'run', n = 6; fps = run ? 12 : name === 'fly' ? 10 : 8;
      for (let i = 0; i < n; i++) {
        // Legs swing (cos), the leg moving forward is lifted (sin), the body is highest when the legs pass.
        const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t);
        const f = { root: { dy: -P((run ? 1.6 : 0.8) * (1 - Math.abs(c))), a: run ? A(4) : 0 }, head: { a: A((run ? 3 : 2.5) * Math.sin(2 * t) + (run ? 2 : 0)) }, tail: { a: A((run ? 9 : 6) * s - (run ? 4 : 0)) } };
        if (name === 'fly') { f.wing = { a: A(-28 * c) }; f.frontLeg = { a: A(-10) }; f.backLeg = { a: A(12) }; f.root.dy = P(1.2 * c); }
        else { legs(f, A((run ? 36 : 22) * c)); const lift = P(run ? 1.5 : 1); f.frontLeg.dy = -Math.round(lift * Math.max(0, s)); f.backLeg.dy = -Math.round(lift * Math.max(0, -s)); }
        if (body === 'flyer' && name !== 'fly') f.wing = { a: A(-4 * s) };
        F.push(f);
      }
      break;
    }
    case 'swim': {
      const n = 6; fps = 8;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * TAU, s = Math.sin(t);
        const f = { root: { dy: P(0.6 * s) }, tail: { a: A(14 * s) }, head: { a: A(-2 * s) }, wave: { amp: (body === 'snake' ? 1.6 : 1.1) * k * amt, phase: t } };
        f.frontLeg = { a: A(-16 * Math.cos(t)) }; f.backLeg = { a: A(16 * Math.cos(t)) };
        F.push(f);
      }
      break;
    }
    case 'jump':
      fps = 8;
      F.push({ root: { sy: 1 - 0.1 * amt, sx: 1 + 0.06 * amt }, head: { a: A(6) }, tail: { a: A(-4) } });
      F.push({ root: { sy: 1 + 0.08 * amt, sx: 1 - 0.05 * amt, dy: -P(1) }, frontLeg: { a: A(20) }, backLeg: { a: A(30) }, head: { a: A(-5) }, tail: { a: A(-8) }, wing: { a: A(-30) } });
      F.push({ root: { dy: -P(2) }, frontLeg: { a: A(-28) }, backLeg: { a: A(-16) }, head: { a: A(-3) }, tail: { a: A(10) }, wing: { a: A(20) } });
      F.push({ root: { sy: 1 - 0.06 * amt, sx: 1 + 0.04 * amt }, head: { a: A(4) }, tail: { a: A(-2) } });
      break;
    case 'fall':
      fps = 6;
      F.push({ frontLeg: { a: A(-16) }, backLeg: { a: A(-6) }, tail: { a: A(14) }, head: { a: A(-6) }, wing: { a: A(-24) } });
      F.push({ frontLeg: { a: A(-20) }, backLeg: { a: A(-10) }, tail: { a: A(18) }, head: { a: A(-8) }, wing: { a: A(-30) }, root: { dy: P(0.5) } });
      break;
    case 'bite':
      fps = 10; open = 1;
      F.push({ root: { dx: -P(0.8) }, head: { a: A(-7) }, jaw: { a: A(16) }, tail: { a: A(3) } });
      F.push({ root: { dx: -P(1) }, head: { a: A(-10) }, jaw: { a: A(28) }, tail: { a: A(5) } });
      F.push({ root: { dx: P(1.4) }, head: { a: A(5) }, jaw: { a: 0 }, tail: { a: A(-3) } });
      F.push({ head: { a: A(1) }, jaw: { a: A(4) } });
      break;
    case 'claw':
      fps = 10;
      F.push({ root: { dx: -P(0.6), a: A(-3) }, frontLeg: { a: A(20) }, head: { a: A(-4) } });
      F.push({ root: { dx: -P(0.8), a: A(-5) }, frontLeg: { a: A(-30) }, head: { a: A(-6) }, wing: { a: A(-20) } });
      F.push({ root: { dx: P(1.2), a: A(4) }, frontLeg: { a: A(-62) }, head: { a: A(4) }, jaw: { a: A(8) }, wing: { a: A(25) } });
      F.push({ root: { dx: P(0.4) }, frontLeg: { a: A(-12) }, head: { a: A(1) } });
      break;
    case 'hurt':
      fps = 8;
      F.push({ flash: true, root: { dx: -P(1), a: A(-6) }, head: { a: A(-10) }, tail: { a: A(8) }, jaw: { a: A(10) } });
      F.push({ root: { dx: -P(1.6), a: A(-4) }, head: { a: A(-7) }, tail: { a: A(10) }, jaw: { a: A(6) }, frontLeg: { a: A(10) }, backLeg: { a: A(8) } });
      F.push({ root: { dx: -P(0.5), a: A(-1) }, head: { a: A(-2) }, tail: { a: A(3) } });
      break;
    case 'celebrate':
      fps = 6;
      F.push({ head: { a: A(-12) }, jaw: { a: A(14) }, tail: { a: A(14) }, wing: { a: A(-25) } });
      F.push({ root: { dy: -P(1.2) }, head: { a: A(-18) }, jaw: { a: A(24) }, tail: { a: A(20) }, frontLeg: { a: A(-14) }, backLeg: { a: A(6) }, wing: { a: A(-40) } });
      F.push({ head: { a: A(-14) }, jaw: { a: A(18) }, tail: { a: A(16) }, wing: { a: A(-28) } });
      F.push({ head: { a: A(-5) }, jaw: { a: A(5) }, tail: { a: A(6) } });
      break;
    case 'dash':
      fps = 12;
      for (let i = 0; i < 3; i++) F.push({ root: { sx: 1 + 0.1 * amt, sy: 1 - 0.08 * amt, dx: P(1), a: A(3) }, frontLeg: { a: A(30 + 6 * i) }, backLeg: { a: A(38 - 6 * i) },
        head: { a: A(4) }, tail: { a: A(-4 + 3 * i) }, wing: { a: A(30) }, wave: swimmy ? { amp: 0.6 * k * amt, phase: i * 2 } : null });
      break;
    default: // still
      fps = 1; F.push({});
  }
  return { frames: F, fps, open };
}

// ------------------------------------------------------------------ drawing a posed frame
const rad = (d) => (d * Math.PI) / 180;
/** Rotate point (x, y) by `a` degrees around (cx, cy), then shift. */
function rot(x, y, cx, cy, a, dx = 0, dy = 0) {
  if (!a) return [x + dx, y + dy];
  const c = Math.cos(rad(a)), s = Math.sin(rad(a)); const vx = x - cx, vy = y - cy;
  return [cx + vx * c - vy * s + dx, cy + vx * s + vy * c + dy];
}
const unrot = (x, y, cx, cy, a, dx = 0, dy = 0) => rot(x - dx, y - dy, cx, cy, -a);

/** Get ready to draw poses: each part's own layer, scaled up 8x with Scale2x (RotSprite). */
export function prepareRig(grid, rig) {
  const H = grid.length, W = grid[0].length;
  const layers = {};
  const b0 = bbox(grid);
  // Moving parts overlap the body a little (like cut-out puppets), so turning them never opens a crack at the joint.
  const band = Math.max(1, Math.round(((b0.y1 - b0.y0 + 1) / 24) * 1.5));
  for (const id of PART_IDS) {
    if (!rig.counts[id]) continue;
    let d = new Int16Array(W * H).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rig.parts[y][x] === id) d[y * W + x] = grid[y][x];
    if (id !== 'body' && id !== 'jaw') {
      const own = d.slice();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (own[y * W + x] >= 0 || rig.parts[y][x] !== 'body') continue;
        let near = false;
        for (let dy = -band; dy <= band && !near; dy++) for (let dx = -band; dx <= band; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && own[Y * W + X] >= 0) { near = true; break; } }
        if (near) d[y * W + x] = grid[y][x];
      }
    }
    let big = { data: d, w: W, h: H };
    for (let i = 0; i < 3; i++) big = scale2x(big.data, big.w, big.h);
    layers[id] = big;
  }
  const b = bbox(grid);
  return { W, H, layers, pivots: rig.pivots, feet: [(b.x0 + b.x1 + 1) / 2, b.y1 + 1], box: b, base: grid };
}

/** Draw one frame: every part moved by the frame's spec, back to front. Returns a grid of palette indices. */
export function drawPose(prep, body, spec, opts = {}) {
  const { W, H, layers, pivots, feet, box } = prep;
  const out = emptyGrid(W, H);
  const r = spec.root || {};
  const sx = r.sx || 1, sy = r.sy || 1;
  const wave = spec.wave;
  const head = pivots.head ? pivots.head[0] : box.x1;
  const tailEnd = box.x0;
  const waveAt = (x) => {
    if (!wave || !wave.amp) return 0;
    // Bends more toward the tail; the head stays steady (snakes ripple along the whole body).
    const w = body === 'snake' ? Math.min(1, Math.max(0.15, (head + 2 - x) / Math.max(1, head - tailEnd))) : Math.max(0, Math.min(1, (head - x) / Math.max(1, head - tailEnd)));
    return wave.amp * w * Math.sin(wave.phase - (x - tailEnd) * (Math.PI * 2) / Math.max(8, (box.x1 - box.x0) * 1.1));
  };
  for (const id of BODIES[body].order) {
    const L = layers[id]; if (!L) continue;
    const m = spec[id] || {};
    const hm = spec.head || {};
    for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < W; ox++) {
      // Undo the whole-body move (shift, lean around the feet, squash and stretch from the feet).
      let [x, y] = unrot(ox + 0.5, oy + 0.5, feet[0], feet[1], r.a || 0, r.dx || 0, r.dy || 0);
      x = feet[0] + (x - feet[0]) / sx; y = feet[1] + (y - feet[1]) / sy;
      if (id !== 'head' && id !== 'jaw') y -= waveAt(x);
      else { y -= waveAt(pivots.head ? pivots.head[0] : x); if (pivots.head) [x, y] = unrot(x, y, pivots.head[0], pivots.head[1], hm.a || 0, hm.dx || 0, hm.dy || 0); }
      if (id !== 'head' && id !== 'body' && pivots[id]) [x, y] = unrot(x, y, pivots[id][0], pivots[id][1], m.a || 0, m.dx || 0, m.dy || 0);
      const bx = Math.floor(x * UP + 1e-6), by = Math.floor(y * UP + 1e-6);
      if (bx < 0 || by < 0 || bx >= L.w || by >= L.h) continue;
      const v = L.data[by * L.w + bx];
      if (v >= 0) out[oy][ox] = v;
    }
  }
  fillGaps(out, prep.base);
  if (spec.flash && opts.flash) for (const row of out) for (let x = 0; x < row.length; x++) if (row[x] >= 0 && row[x] !== opts.outline) row[x] = opts.flash[row[x]];
  return out;
}

/**
 * One-pixel cracks that open at joints are closed with the most common color around them: a hole with all four
 * neighbors filled, or three when the drawing had a pixel there (so outlines and notches of the drawing stay).
 */
export function fillGaps(g, base) {
  const H = g.length, W = g[0].length;
  const fills = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    if (g[y][x] >= 0) continue;
    const filled = [g[y - 1][x], g[y + 1][x], g[y][x - 1], g[y][x + 1]].filter((v) => v >= 0);
    if (filled.length < 3 || (filled.length === 3 && !(base && base[y][x] >= 0))) continue;
    const c = new Map(); for (const v of filled) c.set(v, (c.get(v) || 0) + 1);
    fills.push([x, y, [...c.entries()].sort((a, b) => b[1] - a[1])[0][0]]);
  }
  for (const [x, y, v] of fills) g[y][x] = v;
  return g;
}

// ------------------------------------------------------------------ colors
/** The picture's own colors: up to `n` (k-means), darkest first. */
export function pictureColors(rgbGrids, n = 16) {
  const px = []; for (const g of rgbGrids) for (const row of g) for (const c of row) if (c) px.push(c);
  if (!px.length) return ['#000000'];
  const step = Math.max(1, Math.floor(px.length / 4000)); const sample = px.filter((_, i) => i % step === 0);
  const key = (c) => (c[0] >> 3) << 10 | (c[1] >> 3) << 5 | (c[2] >> 3);
  const uniq = new Map(); for (const c of sample) uniq.set(key(c), c);
  if (uniq.size <= n) return [...uniq.values()].map((c) => rgbToHex(...c)).sort((a, b) => lum(a) - lum(b));
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const centers = [sample[0]];
  while (centers.length < n) { let best = null, bd = -1; for (const c of sample) { const d = Math.min(...centers.map((m) => d2(c, m))); if (d > bd) { bd = d; best = c; } } if (bd < 64) break; centers.push(best); }
  for (let it = 0; it < 8; it++) {
    const acc = centers.map(() => [0, 0, 0, 0]);
    for (const c of sample) { let bi = 0, bd = Infinity; centers.forEach((m, i) => { const d = d2(c, m); if (d < bd) { bd = d; bi = i; } }); const a = acc[bi]; a[0] += c[0]; a[1] += c[1]; a[2] += c[2]; a[3]++; }
    acc.forEach((a, i) => { if (a[3]) centers[i] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  return [...new Set(centers.map((c) => rgbToHex(...c)))].sort((a, b) => lum(a) - lum(b));
}
const lum = (h) => { const [r, g, b] = hexToRgb(h); return 0.299 * r + 0.587 * g + 0.114 * b; };

// ------------------------------------------------------------------ putting it together
/**
 * Shrink the drawings to art pixels on the canvas and map their colors. One scale for all, so the base and any hand-drawn
 * frames match. The base stands on the bottom margin, centered, with room above for jumps.
 * opts: { base, flips: {i: bool}, assign: {i: poseName}, canvas: [w, h], margin, size (0.4..1), colors: 'game'|'picture' }
 */
export function prepareDrawings(img, found, opts) {
  const [W, H] = opts.canvas; const m = opts.margin ?? 1; const size = opts.size ?? 1;
  const base = found.sprites[opts.base];
  if (!base) throw new Error('No base drawing');
  const used = [opts.base, ...Object.keys(opts.assign || {}).map(Number).filter((i) => i !== opts.base && found.sprites[i] && opts.assign[i] && opts.assign[i] !== 'skip')];
  const room = Math.max(1, Math.round(H * 0.1));
  const maxW = Math.max(...used.map((i) => found.sprites[i].w)), maxH = Math.max(...used.map((i) => found.sprites[i].h));
  const scale = Math.min((W - 2 * m - 2) / maxW, (H - 2 * m - room) / maxH) * size;
  const rgb = used.map((i) => { const g = sampleSprite(img, found.labels, found.sprites[i], scale); return opts.flips && opts.flips[i] ? g.map((r) => r.slice().reverse()) : g; });
  const palette = opts.colors === 'picture' ? pictureColors(rgb, opts.maxColors || 16) : buildPalette(rgb);
  const placed = rgb.map((g) => {
    const t = mapColors(g, palette); const h = t.length, w = t[0].length;
    const out = emptyGrid(W, H);
    const x0 = Math.floor((W - w) / 2), y0 = H - m - h;
    t.forEach((row, y) => row.forEach((v, x) => { const X = x0 + x, Y = y0 + y; if (v >= 0 && X >= 0 && Y >= 0 && X < W && Y < H) out[Y][X] = v; }));
    return out;
  });
  const hand = {};
  used.slice(1).forEach((i, n) => { const p = opts.assign[i]; (hand[p] = hand[p] || []).push(placed[n + 1]); });
  return { W, H, palette, base: placed[0], hand, scale };
}

/**
 * The whole set as a studio project: { name, w, h, palette, poses: [{ name, fps, frames: [string] }], mouth? }.
 * input: prepareDrawings' result; opts: { body, joints, poses: [names], strength, name, outline }
 */
export function makeSet(drawings, opts) {
  const { W, H } = drawings; const body = opts.body || guessBody(drawings.base);
  const joints = opts.joints || autoJoints(drawings.base, body);
  const rig = rigParts(drawings.base, body, joints);
  const prep = prepareRig(drawings.base, rig);
  const k = Math.max(0.6, (prep.box.y1 - prep.box.y0 + 1) / 24);
  // Flash = the lightest color; the outline (kept on hurt flashes) = the darkest.
  let palette = drawings.palette.slice();
  if (!palette.some((c) => lum(c) > 235)) palette.push('#ffffff');
  const used = new Set(); for (const row of drawings.base) for (const v of row) if (v >= 0) used.add(v);
  const usedArr = [...used];
  const outline = usedArr.length ? usedArr.reduce((a, b) => (lum(palette[a]) <= lum(palette[b]) ? a : b)) : 0;
  // The hurt flash: every color turned most of the way to white (the nearest palette color to that).
  const pr = palette.map(hexToRgb);
  const flash = pr.map((c) => { const t = c.map((v) => v + (255 - v) * 0.7); let bi = 0, bd = Infinity;
    pr.forEach((q, i) => { const d = (q[0] - t[0]) ** 2 + (q[1] - t[1]) ** 2 + (q[2] - t[2]) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; });
  const poses = [];
  const grids = [];
  for (const name of opts.poses) {
    const own = drawings.hand[name];
    const rec = recipeFor(name, body);
    const R = recipeFrames(rec, body, k, opts.strength ?? 1);
    let frames;
    if (own && own.length) frames = own.slice(0, MAX_FRAMES);
    else frames = R.frames.slice(0, MAX_FRAMES).map((spec) => drawPose(prep, body, spec, { flash, outline }));
    const start = grids.length; grids.push(...frames);
    poses.push({ name, fps: R.fps, start, count: frames.length, ...(R.open !== undefined && !own ? { open: Math.min(R.open, frames.length - 1) } : {}), recipe: own && own.length ? 'drawn' : rec });
  }
  const c = compactPalette(palette, grids);
  const project = { name: opts.name || 'New character', w: W, h: H, palette: c.palette,
    poses: poses.map((p) => ({ name: p.name, fps: p.fps, frames: c.grids.slice(p.start, p.start + p.count).map(encodeGrid), ...(p.open !== undefined ? { open: p.open } : {}) })) };
  if (joints.mouth) project.mouth = [Math.min(W - 1, Math.round((joints.mouth[0] + prep.box.x1) / 2)), joints.mouth[1]];
  return { project, body, joints, rig, recipes: Object.fromEntries(poses.map((p) => [p.name, p.recipe])) };
}

/** Turn a drawing around (for heads that point left). */
export const turn = flipGrid;
export { ENDESGA32 };
