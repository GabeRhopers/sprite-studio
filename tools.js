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
