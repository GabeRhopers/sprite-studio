// Pure helpers for Sprite Studio (no page, no storage), so they can be tested on their own: `node --test tests/tools.test.mjs`.
// Frames are indexed: one palette index per pixel, row by row, -1 = transparent.

/** Scale2x (EPX): doubles a frame, rounding diagonal edges without adding colors. */
export function scale2x(src, w, h) {
  const W = w * 2, H = h * 2, out = new Int16Array(W * H);
  const at = (x, y) => src[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const P = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
    let e0 = P, e1 = P, e2 = P, e3 = P;
    if (C === A && C !== D && A !== B) e0 = A;
    if (A === B && A !== C && B !== D) e1 = B;
    if (D === C && D !== B && C !== A) e2 = C;
    if (B === D && B !== A && D !== C) e3 = D;
    const o = 2 * y * W + 2 * x;
    out[o] = e0; out[o + 1] = e1; out[o + W] = e2; out[o + W + 1] = e3;
  }
  return { data: out, w: W, h: H };
}

/**
 * Rotate and scale a frame for pixel art. 'clean' is RotSprite (Xenowhirl's method): Scale2x three times (8x),
 * then each new pixel takes the color under its center, so lines stay one pixel wide and no new colors appear.
 * 'simple' samples the original directly (nearest neighbor). Returns a canvas just big enough for the result.
 */
export function rotateScale(data, w, h, degrees, scale = 1, method = 'clean') {
  let big = { data, w, h }, k = 1;
  if (method === 'clean') { for (let i = 0; i < 3; i++) big = scale2x(big.data, big.w, big.h); k = 8; }
  const a = (degrees * Math.PI) / 180;
  let cos = Math.cos(a), sin = Math.sin(a);
  if (Math.abs(cos) < 1e-9) cos = 0; if (Math.abs(sin) < 1e-9) sin = 0;
  const sw = w * scale, sh = h * scale;
  const nw = Math.max(1, Math.round(Math.abs(sw * cos) + Math.abs(sh * sin)));
  const nh = Math.max(1, Math.round(Math.abs(sw * sin) + Math.abs(sh * cos)));
  const out = new Int16Array(nw * nh).fill(-1);
  for (let oy = 0; oy < nh; oy++) for (let ox = 0; ox < nw; ox++) {
    const dx = ox + 0.5 - nw / 2, dy = oy + 0.5 - nh / 2;
    const sx = (dx * cos + dy * sin) / scale + w / 2, sy = (-dx * sin + dy * cos) / scale + h / 2;
    const bx = Math.floor(sx * k + 1e-7), by = Math.floor(sy * k + 1e-7);
    if (bx < 0 || by < 0 || bx >= big.w || by >= big.h) continue;
    out[oy * nw + ox] = big.data[by * big.w + bx];
  }
  return { data: out, w: nw, h: nh };
}

const MAX_COLORS = 62;
const hex6 = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('');

/**
 * Reads a palette from text: Lospec JSON ({colors:[...]}), a JSON array, a GIMP palette (.gpl), a .hex file (one color per
 * line) or any text with hex color codes. Returns unique '#rrggbb' colors, at most 62.
 */
export function parsePalette(text) {
  const out = [];
  const push = (h) => { h = String(h).trim().toLowerCase(); if (!h.startsWith('#')) h = '#' + h;
    if (/^#[0-9a-f]{6}$/.test(h) && !out.includes(h) && out.length < MAX_COLORS) out.push(h); };
  const t = String(text || '').trim();
  if (!t) return out;
  if (t[0] === '{' || t[0] === '[') {
    try { const j = JSON.parse(t); const list = Array.isArray(j) ? j : j.colors; if (Array.isArray(list)) { list.forEach(push); return out; } } catch {}
  }
  if (/^GIMP Palette/i.test(t)) {
    for (const line of t.split(/\r?\n/)) { const m = /^\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\b/.exec(line); if (m) push(hex6(+m[1], +m[2], +m[3])); }
    return out;
  }
  for (const m of t.matchAll(/#?\b([0-9a-fA-F]{6})\b/g)) push(m[1]);
  return out;
}

/** A Lospec palette's slug from its name or link: "Endesga 32" or https://lospec.com/palette-list/endesga-32 -> "endesga-32". */
export function lospecSlug(input) {
  let s = String(input || '').trim();
  const m = /palette-list\/([^/?#.]+)/i.exec(s); if (m) s = m[1];
  return s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
}

const rgbOf = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
/** Index of the closest palette color (weighted RGB, close to how eyes see it). */
export function nearestColor(hex, palette) {
  const [r, g, b] = rgbOf(hex); let best = 0, bd = Infinity;
  palette.forEach((p, i) => { const [r2, g2, b2] = rgbOf(p); const rm = (r + r2) / 2;
    const d = (2 + rm / 256) * (r - r2) ** 2 + 4 * (g - g2) ** 2 + (2 + (255 - rm) / 256) * (b - b2) ** 2;
    if (d < bd) { bd = d; best = i; } });
  return best;
}
/** For replacing a palette: old index -> closest index in the new palette. */
export function remapPalette(oldPalette, newPalette) { return oldPalette.map((h) => nearestColor(h, newPalette)); }

// ------------------------------------------------------------------ cartoon helpers (RGBA images: Uint8ClampedArray, 4 bytes a pixel)

/**
 * Paper drawing -> line layer: white paper becomes see-through, darker strokes stay solid, with soft edges.
 * `soft` (0..255) is how light a pixel may be and still count a little; the pixel's own color is kept.
 */
export function paperToLines(rgba, soft = 230) {
  const out = new Uint8ClampedArray(rgba.length);
  for (let k = 0; k < rgba.length; k += 4) {
    const lo = Math.min(rgba[k], rgba[k + 1], rgba[k + 2]);
    let a = lo >= soft ? 0 : Math.min(255, Math.round(((soft - lo) / soft) * 255 * 1.6));
    a = Math.round(a * (rgba[k + 3] / 255));
    out[k] = rgba[k]; out[k + 1] = rgba[k + 1]; out[k + 2] = rgba[k + 2]; out[k + 3] = a;
  }
  return out;
}

/**
 * Paint bucket for cartoon layers. Fills the area around (x, y) on `target` that has the same color as the start point
 * (within `tol`) and is not covered by a line on `walls` (alpha >= `wallAlpha`; pass null to use no walls). The fill then
 * grows `grow` pixels under the lines, so no thin gap shows between a line's soft edge and the color.
 * Returns the number of pixels filled. `color` = [r, g, b, a].
 */
export function fillArea(target, walls, w, h, x, y, color, { tol = 32, wallAlpha = 96, grow = 2 } = {}) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= w || y >= h) return 0;
  const wall = (i) => !!walls && walls[i * 4 + 3] >= wallAlpha;
  const s = (y * w + x) * 4;
  if (wall(y * w + x)) return 0;
  const sr = target[s], sg = target[s + 1], sb = target[s + 2], sa = target[s + 3];
  if (sr === color[0] && sg === color[1] && sb === color[2] && sa === color[3]) return 0;
  const same = (i) => { const k = i * 4;
    if (sa === 0) return target[k + 3] <= tol;
    return Math.abs(target[k] - sr) <= tol && Math.abs(target[k + 1] - sg) <= tol && Math.abs(target[k + 2] - sb) <= tol && Math.abs(target[k + 3] - sa) <= tol; };
  const mark = new Uint8Array(w * h); const stack = [y * w + x]; mark[y * w + x] = 1; let n = 0;
  while (stack.length) {
    const i = stack.pop(); n++;
    const px = i % w, py = (i / w) | 0;
    const nb = [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, py > 0 ? i - w : -1, py < h - 1 ? i + w : -1];
    for (const j of nb) if (j >= 0 && !mark[j] && !wall(j) && same(j)) { mark[j] = 1; stack.push(j); }
  }
  // Grow under the lines (only into wall pixels), so the color tucks under the ink.
  let edge = []; for (let i = 0; i < w * h; i++) if (mark[i] === 1) edge.push(i);
  for (let g = 0; g < grow && walls; g++) {
    const next = [];
    for (const i of edge) { const px = i % w, py = (i / w) | 0;
      for (const j of [px > 0 ? i - 1 : -1, px < w - 1 ? i + 1 : -1, py > 0 ? i - w : -1, py < h - 1 ? i + w : -1])
        if (j >= 0 && !mark[j] && wall(j)) { mark[j] = 2; next.push(j); } }
    edge = next;
  }
  for (let i = 0; i < w * h; i++) if (mark[i]) { const k = i * 4; target[k] = color[0]; target[k + 1] = color[1]; target[k + 2] = color[2]; target[k + 3] = color[3]; }
  return n;
}

/** Checks a cartoon project file before it is opened. Returns an error message or null. */
export function checkCartoonFile(d) {
  if (!d || typeof d !== 'object' || d.kind !== 'cartoon') return 'That file is not a cartoon project.';
  if (!Number.isInteger(d.w) || !Number.isInteger(d.h) || d.w < 16 || d.h < 16 || d.w > 2048 || d.h > 2048) return 'The canvas size in that file is not valid.';
  if (!Array.isArray(d.poses) || !d.poses.length || d.poses.length > 40) return 'That file has no poses.';
  for (const po of d.poses) {
    if (!po || typeof po.name !== 'string' || !Array.isArray(po.frames) || po.frames.length > 5) return 'A pose in that file is not valid.';
    for (const f of po.frames) for (const layer of ['lines', 'colors'])
      if (f[layer] != null && !(typeof f[layer] === 'string' && f[layer].startsWith('data:image/png;base64,'))) return 'A frame in that file is not a picture.';
  }
  return null;
}
