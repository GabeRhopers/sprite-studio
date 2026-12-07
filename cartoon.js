// Cartoon Studio: smooth, pressure-sensitive drawing for cartoon sprites, with the same games, poses and frames as the
// pixel studio. Each frame has two layers: Lines (ink) and Colors (under the lines; the bucket stops at the lines).
// Projects are kept in this browser's IndexedDB (cartoon frames are too big for the pixel studio's storage).
import { getStroke } from './vendor/perfect-freehand.js';
import { paperToLines, fillArea, checkCartoonFile } from './tools.js';

const $ = (id) => document.getElementById(id);
const GAMES = window.STUDIO_GAMES;
const GAME_ID = (() => { const q = new URLSearchParams(location.search).get('game');
  let last = null; try { last = localStorage.getItem('centralstudio.game'); } catch {}
  const g = q && GAMES[q] ? q : last && GAMES[last] ? last : 'ce';
  try { localStorage.setItem('centralstudio.game', g); } catch {}
  return g; })();
const GAME = GAMES[GAME_ID];
const SIZE = GAME.cartoonSize || [512, 512];
const SLOTS = 5, UNDO_MAX = 25;
const PALETTE = ['#181425', '#262b44', '#3a4466', '#5a6988', '#8b9bb4', '#c0cbdc', '#ffffff', '#ead4aa', '#e4a672', '#b86f50', '#733e39', '#3e2731',
  '#a22633', '#e43b44', '#f77622', '#feae34', '#fee761', '#63c74d', '#3e8948', '#265c42', '#193c3e', '#124e89', '#0099db', '#2ce8f5',
  '#ff0044', '#68386c', '#b55088', '#f6757a', '#e8b796', '#c28569', '#be4a2f', '#d77643']; // Endesga 32 (lospec.com)

const S = { id: null, name: '', w: SIZE[0], h: SIZE[1], poses: [], pose: 0, frame: 0, layer: 'lines', tool: 'brush', color: '#181425',
  size: 8, smooth: 55, onion: false, white: true, zoom: 1, panX: 0, panY: 0, undo: [], redo: [], dirty: false, stamp: null };

// ------------------------------------------------------------------ small helpers
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2400); }
function openModal(html, bind) { $('dialog').innerHTML = html; $('modal').classList.add('open'); bind && bind(); }
function closeModal() { $('modal').classList.remove('open'); }
const mk = (w = S.w, h = S.h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const ctx2 = (c) => c.getContext('2d', { willReadFrequently: true });
const blankFrame = () => ({ lines: mk(), colors: mk(), stale: { lines: true, colors: true }, url: { lines: null, colors: null } });
const P = () => S.poses[S.pose];
const F = () => P().frames[S.frame] || null;
const hexRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
function setSave(t, ok) { $('saveState').textContent = t; $('saveState').style.color = ok ? 'var(--good)' : ''; }
function loadImg(src) { return new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }); }
function cloneCanvas(c) { const n = mk(c.width, c.height); ctx2(n).drawImage(c, 0, 0); return n; }
function isEmpty(c) { const d = ctx2(c).getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; }

// ------------------------------------------------------------------ storage (IndexedDB)
let idb = null;
const openDb = () => new Promise((res) => { try { const r = indexedDB.open('centralstudio-cartoon', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('projects', { keyPath: 'key' }); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
const store = (mode) => idb.transaction('projects', mode).objectStore('projects');
const req = (r) => new Promise((res) => { r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
const dbGet = (id) => (idb ? req(store('readonly').get(GAME_ID + ':' + id)) : Promise.resolve(null));
const dbPut = (v) => (idb ? req(store('readwrite').put(v)).then((x) => x !== null) : Promise.resolve(false));
const dbDel = (id) => (idb ? req(store('readwrite').delete(GAME_ID + ':' + id)) : Promise.resolve(null));
const dbList = async () => (idb ? ((await req(store('readonly').getAll())) || []).filter((p) => p.game === GAME_ID) : []);

/** The project as a file/record: every layer as a PNG (null when empty). Only changed layers are re-encoded. */
function serialize() {
  const poses = S.poses.map((po) => ({ name: po.name, fps: po.fps, frames: po.frames.map((f) => {
    for (const L of ['lines', 'colors']) if (f.stale[L]) { f.url[L] = isEmpty(f[L]) ? null : f[L].toDataURL('image/png'); f.stale[L] = false; }
    return { lines: f.url.lines, colors: f.url.colors }; }) }));
  return { kind: 'cartoon', name: S.name, w: S.w, h: S.h, game: GAME_ID, poses };
}
async function deserialize(d) {
  S.name = String(d.name || 'Untitled'); S.w = d.w; S.h = d.h;
  S.poses = await Promise.all(d.poses.map(async (po) => ({ name: String(po.name), fps: po.fps || 6, frames: await Promise.all((po.frames || []).slice(0, SLOTS).map(async (fr) => {
    const f = { lines: mk(), colors: mk(), stale: { lines: false, colors: false }, url: { lines: fr.lines || null, colors: fr.colors || null } };
    for (const L of ['lines', 'colors']) { const im = await loadImg(fr[L]); if (im) ctx2(f[L]).drawImage(im, 0, 0); }
    return f; })) })));
  S.pose = 0; S.frame = 0; S.undo = []; S.redo = [];
}
let saveTimer = 0;
function changed() { S.dirty = true; S.stamp = new Date().toISOString(); setSave('Saving…'); clearTimeout(saveTimer); saveTimer = setTimeout(save, 700); }
async function save() {
  clearTimeout(saveTimer); if (!S.dirty || !S.id) return true;
  const ok = await dbPut({ key: GAME_ID + ':' + S.id, id: S.id, updatedAt: S.stamp || new Date().toISOString(), ...serialize() });
  if (ok) { S.dirty = false; setSave(idb ? 'Saved on this device' : 'Not saved', !!idb); try { localStorage.setItem('centralstudio.cartoon.last.' + GAME_ID, S.id); } catch {} }
  else setSave('Could not save: use Export > Project file');
  return ok;
}
function startNew(name, w, h) {
  S.id = 'c' + Date.now().toString(36); S.name = name; S.w = w; S.h = h;
  S.poses = (GAME.poses.length ? GAME.poses : ['idle']).map((n, i) => ({ name: n, fps: 6, frames: i === 0 ? [blankFrame()] : [] }));
  S.pose = 0; S.frame = 0; S.undo = []; S.redo = []; layout(); fit(); renderAll(); changed();
}
async function openProject(id) {
  const d = await dbGet(id); if (!d) return false;
  S.id = id; await deserialize(d); S.dirty = false; S.stamp = d.updatedAt; layout(); fit(); renderAll(); setSave('Saved on this device', true);
  try { localStorage.setItem('centralstudio.cartoon.last.' + GAME_ID, id); } catch {}
  return true;
}

// ------------------------------------------------------------------ view
function layout() { for (const id of ['onion', 'colors', 'lines', 'live']) { $(id).width = S.w; $(id).height = S.h; } $('paper').style.width = S.w + 'px'; $('paper').style.height = S.h + 'px'; }
function applyView() { $('paper').style.transform = `translate(${S.panX}px, ${S.panY}px) scale(${S.zoom})`; $('coords').textContent = `${S.w}×${S.h} · ${Math.round(S.zoom * 100)}% · ${S.layer === 'lines' ? 'Lines' : 'Colors'}`; }
function fit() { const r = $('stage').getBoundingClientRect(); S.zoom = Math.max(0.05, Math.min((r.width - 40) / S.w, (r.height - 40) / S.h, 4));
  S.panX = (r.width - S.w * S.zoom) / 2; S.panY = (r.height - S.h * S.zoom) / 2; applyView(); }
function zoomAt(f, cx, cy) { const r = $('stage').getBoundingClientRect(); cx ??= r.width / 2; cy ??= r.height / 2;
  const z = Math.max(0.05, Math.min(16, S.zoom * f)); S.panX = cx - ((cx - S.panX) * z) / S.zoom; S.panY = cy - ((cy - S.panY) * z) / S.zoom; S.zoom = z; applyView(); }
function drawLayers() {
  const f = F();
  for (const L of ['colors', 'lines']) { const g = ctx2($(L)); g.clearRect(0, 0, S.w, S.h); if (f) g.drawImage(f[L], 0, 0); }
  const o = ctx2($('onion')); o.clearRect(0, 0, S.w, S.h);
  const prev = S.onion ? P().frames[S.frame - 1] : null; if (prev) { o.drawImage(prev.colors, 0, 0); o.drawImage(prev.lines, 0, 0); }
}
function composite(f, c, bg) { const g = ctx2(c); g.clearRect(0, 0, c.width, c.height); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height); }
  if (!f) return; const s = Math.min(c.width / S.w, c.height / S.h), w = S.w * s, h = S.h * s;
  g.drawImage(f.colors, (c.width - w) / 2, (c.height - h) / 2, w, h); g.drawImage(f.lines, (c.width - w) / 2, (c.height - h) / 2, w, h); }
function renderPoses() {
  $('poses').innerHTML = S.poses.map((po, i) => `<button role="tab" data-pose="${i}" class="${i === S.pose ? 'on' : ''}">${esc(po.name)} <span class="label">${po.frames.length}/${SLOTS}</span></button>`).join('')
    + '<button id="addPose">+ Pose</button><button id="renPose">Rename</button>';
  document.querySelectorAll('[data-pose]').forEach((b) => b.onclick = () => { S.pose = +b.dataset.pose; S.frame = 0; renderAll(); });
  $('addPose').onclick = () => askText('New pose', 'walk', (n) => { S.poses.push({ name: n, fps: 6, frames: [] }); S.pose = S.poses.length - 1; S.frame = 0; renderAll(); changed(); });
  $('renPose').onclick = () => askText('Rename pose', P().name, (n) => { P().name = n; renderPoses(); changed(); });
}
function renderFrames() {
  const po = P();
  $('frames').innerHTML = po.frames.map((_, i) => `<button class="slot${i === S.frame ? ' on' : ''}" data-frame="${i}" aria-label="${esc(po.name)} frame ${i + 1}"><canvas width="120" height="90"></canvas><span class="n">${i + 1}</span></button>`).join('')
    + `<div class="row" style="flex-direction:column;align-items:stretch"><button id="fBlank" ${po.frames.length >= SLOTS ? 'disabled' : ''}>+ Blank</button><button id="fCopy" ${po.frames.length >= SLOTS || !F() ? 'disabled' : ''}>+ Copy</button></div>`
    + `<div class="row" style="flex-direction:column;align-items:stretch"><button id="fDel" ${F() ? '' : 'disabled'}>Delete</button><div class="row"><button id="fL" ${S.frame > 0 ? '' : 'disabled'}>◀</button><button id="fR" ${S.frame < po.frames.length - 1 ? '' : 'disabled'}>▶</button></div></div>`;
  document.querySelectorAll('[data-frame]').forEach((b) => { composite(po.frames[+b.dataset.frame], b.querySelector('canvas')); b.onclick = () => { S.frame = +b.dataset.frame; renderAll(); }; });
  const framesUndo = () => pushUndo({ kind: 'frames', pose: S.pose, frame: S.frame, frames: po.frames.map((f) => ({ lines: cloneCanvas(f.lines), colors: cloneCanvas(f.colors) })) });
  $('fBlank').onclick = () => { framesUndo(); po.frames.splice(S.frame + 1, 0, blankFrame()); S.frame = Math.min(S.frame + 1, po.frames.length - 1); renderAll(); changed(); };
  $('fCopy').onclick = () => { framesUndo(); const f = F(); po.frames.splice(S.frame + 1, 0, { lines: cloneCanvas(f.lines), colors: cloneCanvas(f.colors), stale: { lines: true, colors: true }, url: { lines: null, colors: null } }); S.frame++; renderAll(); changed(); };
  $('fDel').onclick = () => { framesUndo(); po.frames.splice(S.frame, 1); S.frame = Math.max(0, Math.min(S.frame, po.frames.length - 1)); renderAll(); changed(); toast('Frame deleted (Undo brings it back)'); };
  $('fL').onclick = () => { framesUndo(); [po.frames[S.frame - 1], po.frames[S.frame]] = [po.frames[S.frame], po.frames[S.frame - 1]]; S.frame--; renderAll(); changed(); };
  $('fR').onclick = () => { framesUndo(); [po.frames[S.frame + 1], po.frames[S.frame]] = [po.frames[S.frame], po.frames[S.frame + 1]]; S.frame++; renderAll(); changed(); };
}
function renderTools() {
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === S.tool));
  $('layLines').classList.toggle('on', S.layer === 'lines'); $('layColors').classList.toggle('on', S.layer === 'colors');
  $('btnOnion').classList.toggle('on', S.onion); $('btnPaper').classList.toggle('on', S.white); $('paper').classList.toggle('white', S.white);
  $('btnUndo').disabled = !S.undo.length; $('btnRedo').disabled = !S.redo.length;
  $('sizeVal').textContent = S.size; $('fps').value = P().fps; $('fpsVal').textContent = P().fps + ' fps'; $('curColor').value = S.color;
  document.querySelectorAll('#swatches button').forEach((b) => b.classList.toggle('on', b.dataset.c === S.color));
  $('live').style.cursor = S.tool === 'hand' ? 'grab' : 'crosshair'; applyView();
}
function renderAll() { if (!P()) S.pose = 0; if (S.frame >= P().frames.length) S.frame = Math.max(0, P().frames.length - 1);
  $('projName').value = S.name; drawLayers(); renderPoses(); renderFrames(); renderTools(); }
function previewTick(t) {
  const po = P(); const c = $('prev');
  if (po && po.frames.length) composite(po.frames[Math.floor(t / (1000 / po.fps)) % po.frames.length], c, '#2a8fc4'); else composite(null, c, '#2a8fc4');
  requestAnimationFrame(previewTick);
}

// ------------------------------------------------------------------ undo
function pushUndo(entry) { S.undo.push(entry); if (S.undo.length > UNDO_MAX) S.undo.shift(); S.redo = []; renderTools(); }
function pixelsEntry(layer = S.layer) { const f = F(); return { kind: 'pixels', pose: S.pose, frame: S.frame, layer, img: ctx2(f[layer]).getImageData(0, 0, S.w, S.h) }; }
function swap(entry) {
  S.pose = entry.pose; const po = P();
  if (entry.kind === 'pixels') { S.frame = entry.frame; const f = F(); if (!f) return null;
    const now = ctx2(f[entry.layer]).getImageData(0, 0, S.w, S.h); ctx2(f[entry.layer]).putImageData(entry.img, 0, 0); f.stale[entry.layer] = true; return { ...entry, img: now }; }
  const now = { ...entry, frame: S.frame, frames: po.frames };
  po.frames = entry.frames.map((f) => ({ ...f, stale: { lines: true, colors: true }, url: { lines: null, colors: null } })); S.frame = Math.min(entry.frame, Math.max(0, po.frames.length - 1));
  return now;
}
function undo() { const e = S.undo.pop(); if (!e) return; const back = swap(e); if (back) S.redo.push(back); renderAll(); changed(); }
function redo() { const e = S.redo.pop(); if (!e) return; const back = swap(e); if (back) S.undo.push(back); renderAll(); changed(); }

// ------------------------------------------------------------------ drawing
function ensureFrame() { if (!F()) { P().frames.push(blankFrame()); S.frame = P().frames.length - 1; renderFrames(); } return F(); }
function strokePath(points, pen) {
  const outline = getStroke(points, { size: S.size, thinning: S.tool === 'eraser' ? 0 : 0.6, smoothing: 0.5, streamline: S.smooth / 100, simulatePressure: !pen, last: true });
  const p = new Path2D(); if (!outline.length) return p;
  p.moveTo(outline[0][0], outline[0][1]);
  for (let i = 1; i < outline.length; i++) { const [x0, y0] = outline[i - 1], [x1, y1] = outline[i]; p.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2); }
  p.closePath(); return p;
}
function toCanvas(e) { const r = $('live').getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * S.w, ((e.clientY - r.top) / r.height) * S.h]; }
let stroke = null, pan = null, penSeen = false, spaceDown = false;
function drawLive() { const g = ctx2($('live')); g.clearRect(0, 0, S.w, S.h); if (!stroke) return;
  g.fillStyle = S.tool === 'eraser' ? 'rgba(255,255,255,.55)' : S.color; g.fill(strokePath(stroke.points, stroke.pen)); }
function commitStroke() {
  const f = ensureFrame(); pushUndo(pixelsEntry());
  const g = ctx2(f[S.layer]); g.save(); if (S.tool === 'eraser') g.globalCompositeOperation = 'destination-out';
  g.fillStyle = S.color; g.fill(strokePath(stroke.points, stroke.pen)); g.restore();
  f.stale[S.layer] = true; stroke = null; drawLive(); drawLayers(); renderFrames(); changed();
}
function doFill(x, y) {
  const f = ensureFrame(); const tgt = ctx2(f[S.layer]); const img = tgt.getImageData(0, 0, S.w, S.h);
  const walls = S.layer === 'colors' ? ctx2(f.lines).getImageData(0, 0, S.w, S.h).data : null;
  const before = new ImageData(new Uint8ClampedArray(img.data), S.w, S.h);
  const n = fillArea(img.data, walls, S.w, S.h, x, y, [...hexRgb(S.color), 255]);
  if (!n) { toast(walls && walls[(Math.floor(y) * S.w + Math.floor(x)) * 4 + 3] >= 96 ? 'That spot is on a line: tap inside the shape' : 'Already that color'); return; }
  pushUndo({ kind: 'pixels', pose: S.pose, frame: S.frame, layer: S.layer, img: before });
  tgt.putImageData(img, 0, 0); f.stale[S.layer] = true; drawLayers(); renderFrames(); changed();
}
function pick(x, y) { const f = F(); if (!f) return; x = Math.floor(x); y = Math.floor(y); if (x < 0 || y < 0 || x >= S.w || y >= S.h) return;
  for (const L of ['lines', 'colors']) { const d = ctx2(f[L]).getImageData(x, y, 1, 1).data; if (d[3] > 20) { S.color = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''); renderTools(); return; } } }
let tap = null; // a fill or pick with a finger waits for the finger to lift (a pinch never fills by accident)
$('live').addEventListener('pointerdown', (e) => {
  if (GEST.busy()) return;
  if (e.pointerType === 'pen') penSeen = true;
  // Once an Apple Pencil was used, fingers move the drawing (palm rejection) instead of drawing.
  const wantsPan = S.tool === 'hand' || spaceDown || e.button === 1 || (penSeen && e.pointerType === 'touch');
  capture($('live'), e);
  if (wantsPan) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY, px: S.panX, py: S.panY }; return; }
  const [x, y] = toCanvas(e);
  if (S.tool === 'fill' || S.tool === 'picker') {
    if (e.pointerType === 'touch') { tap = { id: e.pointerId, x, y, cx: e.clientX, cy: e.clientY, tool: S.tool }; return; }
    if (S.tool === 'fill') doFill(x, y); else pick(x, y); return;
  }
  stroke = { id: e.pointerId, pen: e.pointerType === 'pen', points: [[x, y, e.pressure || 0.5]] }; drawLive();
});
$('live').addEventListener('pointermove', (e) => {
  if (GEST.busy()) return;
  if (pan && e.pointerId === pan.id) { S.panX = pan.px + e.clientX - pan.x; S.panY = pan.py + e.clientY - pan.y; applyView(); return; }
  if (tap && e.pointerId === tap.id) { if (Math.hypot(e.clientX - tap.cx, e.clientY - tap.cy) > 12) tap = null; return; }
  if (!stroke || e.pointerId !== stroke.id) return;
  for (const ev of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) { const [x, y] = toCanvas(ev); stroke.points.push([x, y, ev.pressure || 0.5]); }
  drawLive();
});
const endPointer = (e) => { if (pan && e.pointerId === pan.id) { pan = null; return; }
  if (tap && e.pointerId === tap.id) { const t = tap; tap = null; if (t.tool === 'fill') doFill(t.x, t.y); else pick(t.x, t.y); return; }
  if (stroke && e.pointerId === stroke.id) commitStroke(); };
$('live').addEventListener('pointerup', endPointer); $('live').addEventListener('pointercancel', (e) => { if (stroke && e.pointerId === stroke.id) { stroke = null; drawLive(); } pan = null; });
// Two fingers: pinch to zoom and move, from any tool; quick two-finger tap = undo, three = redo (gestures.js).
const GEST = window.StudioGestures.attach($('stage'), {
  cancelStroke() { stroke = null; pan = null; tap = null; drawLive(); },
  view(scale, dx, dy, cx, cy) { zoomAt(scale, cx, cy); S.panX += dx; S.panY += dy; applyView(); },
  undo() { undo(); toast('Undo'); }, redo() { redo(); toast('Redo'); }, tip: (t) => setTimeout(() => toast(t), 900),
});
window.StudioGestures.wheel($('stage'), { zoomStep: (dir, cx, cy) => zoomAt(dir > 0 ? 1.15 : 1 / 1.15, cx, cy), pan: (dx, dy) => { S.panX += dx; S.panY += dy; applyView(); } });
// Dragging the empty space around the paper moves it, whatever the tool.
$('stage').addEventListener('pointerdown', (e) => { if (e.target !== $('stage') || GEST.busy()) return; capture($('stage'), e); pan = { id: e.pointerId, x: e.clientX, y: e.clientY, px: S.panX, py: S.panY }; });
$('stage').addEventListener('pointermove', (e) => { if (pan && e.pointerId === pan.id && e.target === $('stage') && !GEST.busy()) { S.panX = pan.px + e.clientX - pan.x; S.panY = pan.py + e.clientY - pan.y; applyView(); } });
$('stage').addEventListener('pointerup', (e) => { if (pan && e.pointerId === pan.id && e.target === $('stage')) pan = null; });

// ------------------------------------------------------------------ dialogs
function askText(title, value, ok) {
  openModal(`<h3>${esc(title)}</h3><input type="text" id="atv" value="${esc(value)}"><div class="row"><button id="atOk" class="on">OK</button><button id="atNo">Cancel</button></div>`, () => {
    $('atv').focus(); $('atv').select(); const go = () => { const v = $('atv').value.trim(); closeModal(); if (v) ok(v); };
    $('atOk').onclick = go; $('atNo').onclick = closeModal; $('atv').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }; });
}
async function openProjects() {
  await save(); const list = (await dbList()).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  const sizes = [[SIZE[0], SIZE[1], `${SIZE[0]}×${SIZE[1]} (${GAME.name})`], [256, 256, '256×256'], [512, 512, '512×512'], [768, 512, '768×512'], [1024, 768, '1024×768']];
  openModal(`<h3>Cartoon projects · ${esc(GAME.name)}</h3>
    <div class="plist">${list.map((p) => `<div class="item"><button data-open="${esc(p.id)}">${esc(p.name)} <span class="label">&nbsp;${p.w}×${p.h}</span></button><button data-del="${esc(p.id)}">Delete</button></div>`).join('') || '<p class="label">No cartoon projects yet.</p>'}</div>
    <div class="row"><button id="pFile">Open project file…</button></div>
    <h3>New</h3>
    <div class="row"><input type="text" id="pName" value="My cartoon" aria-label="Name" style="flex:1"><select id="pSize" aria-label="Canvas size">${sizes.map(([w, h, t], i) => `<option value="${i}">${t}</option>`).join('')}</select></div>
    <div class="row"><button id="pGo" class="on">Create</button><button id="pNo">Close</button></div>
    <p class="label">${idb ? 'Cartoon projects are kept in this browser on this device. Export > Project file makes a copy you can move or back up.' : 'This browser cannot keep cartoon projects: use Export > Project file to keep your work.'}</p>`, () => {
    document.querySelectorAll('[data-open]').forEach((b) => b.onclick = async () => { closeModal(); await openProject(b.dataset.open); });
    document.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => openModal(`<h3>Delete this project?</h3><p class="label">It is removed from this device. Export it first if you want to keep a copy.</p>
      <div class="row"><button id="dYes" class="on">Yes, delete</button><button id="dNo">Cancel</button></div>`, () => {
      $('dNo').onclick = openProjects; $('dYes').onclick = async () => { await dbDel(b.dataset.del); if (b.dataset.del === S.id) { S.id = null; startNew('My cartoon', SIZE[0], SIZE[1]); } openProjects(); }; }));
    $('pFile').onclick = () => { closeModal(); $('projIn').click(); };
    $('pGo').onclick = () => { const [w, h] = sizes[+$('pSize').value]; closeModal(); startNew($('pName').value.trim() || 'My cartoon', w, h); };
    $('pNo').onclick = closeModal;
  });
}
$('projIn').onchange = async () => {
  const file = $('projIn').files[0]; $('projIn').value = ''; if (!file) return;
  let d = null; try { d = JSON.parse(await file.text()); } catch {}
  const err = checkCartoonFile(d); if (err) { toast(err); return; }
  await save(); S.id = 'c' + Date.now().toString(36); await deserialize(d);
  for (const po of S.poses) for (const f of po.frames) f.stale = { lines: true, colors: true };
  layout(); fit(); renderAll(); changed(); toast(d.game && d.game !== GAME_ID && GAMES[d.game] ? `Opened. It was made for ${GAMES[d.game].name}; it is now saved in ${GAME.name}.` : 'Project opened');
};
let downloads; const dl = async () => (downloads !== undefined ? downloads
  : (downloads = window.claude && window.claude.use ? await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 3000))]).catch(() => null) : null));
async function saveFile(name, data) {
  const d = await dl(); if (d) { try { await d.save({ filename: name, data }); return true; } catch { toast('Download cancelled'); return false; } }
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
}
const slug = () => (S.name || 'cartoon').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cartoon';
/** One row per pose, one column per frame (5), same frame data as the pixel studio, so games load both the same way. */
export function buildSheet(scale) {
  const fw = Math.round(S.w * scale), fh = Math.round(S.h * scale);
  const c = mk(fw * SLOTS, fh * S.poses.length); const g = ctx2(c); g.imageSmoothingQuality = 'high'; const frames = {};
  S.poses.forEach((po, r) => po.frames.forEach((f, i) => { g.drawImage(f.colors, i * fw, r * fh, fw, fh); g.drawImage(f.lines, i * fw, r * fh, fw, fh);
    frames[`${po.name}_${i + 1}`] = { frame: { x: i * fw, y: r * fh, w: fw, h: fh }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w: fw, h: fh }, sourceSize: { w: fw, h: fh } }; }));
  const animations = Object.fromEntries(S.poses.map((po) => [po.name, { frames: po.frames.map((_, i) => `${po.name}_${i + 1}`), fps: po.fps }]));
  return { canvas: c, json: { frames, meta: { app: 'Cartoon Studio', image: `${slug()}.png`, size: { w: c.width, h: c.height }, scale: String(scale), animations } } };
}
$('btnExport').onclick = () => openModal(`<h3>Export</h3><p class="label">Sprite sheet: one row per pose, one column per frame, plus the frames JSON the games already read.</p>
  <div class="row"><label class="label" for="exS">Size</label><select id="exS"><option value="1">100%</option><option value="0.5">50%</option><option value="0.25">25%</option></select></div>
  <div class="row"><button id="exPng" class="on">Sprite sheet PNG</button><button id="exJson">Frames JSON</button><button id="exFrame">This frame PNG</button><button id="exProj">Project file</button></div>
  <div class="row"><button id="exNo">Close</button></div>`, () => {
  const sc = () => +$('exS').value;
  $('exPng').onclick = () => buildSheet(sc()).canvas.toBlob((b) => saveFile(`${slug()}.png`, b), 'image/png');
  $('exJson').onclick = () => saveFile(`${slug()}.json`, JSON.stringify(buildSheet(sc()).json, null, 1));
  $('exFrame').onclick = () => { const c = mk(Math.round(S.w * sc()), Math.round(S.h * sc())); composite(F(), c); c.toBlob((b) => saveFile(`${slug()}-${P().name}-${S.frame + 1}.png`, b), 'image/png'); };
  $('exProj').onclick = () => saveFile(`${slug()}.cartoon.json`, JSON.stringify(serialize()));
  $('exNo').onclick = closeModal;
});
$('btnImport').onclick = () => openModal(`<h3>Import a picture</h3><p class="label">Puts a drawing or photo on the <b>${S.layer === 'lines' ? 'Lines' : 'Colors'}</b> layer of this frame, fitted to the canvas.</p>
  <label class="row"><input type="checkbox" id="imPaper"${S.layer === 'lines' ? ' checked' : ''}> White paper becomes see-through (for drawings and scans)</label>
  <label class="row"><input type="checkbox" id="imClear" checked> Replace what is on this layer</label>
  <div class="row"><button id="imGo" class="on">Choose picture…</button><button id="imNo">Cancel</button></div>`, () => {
  $('imNo').onclick = closeModal;
  $('imGo').onclick = () => { S.imp = { paper: $('imPaper').checked, clear: $('imClear').checked }; closeModal(); $('picIn').click(); };
});
$('picIn').onchange = async () => {
  const file = $('picIn').files[0]; $('picIn').value = ''; if (!file) return;
  const im = await loadImg(URL.createObjectURL(file)); if (!im) { toast('That file is not a picture'); return; }
  const o = S.imp || { paper: true, clear: true }; const f = ensureFrame();
  const t = mk(); const tg = ctx2(t); const s = Math.min(S.w / im.width, S.h / im.height); const w = im.width * s, h = im.height * s;
  tg.imageSmoothingQuality = 'high'; tg.drawImage(im, (S.w - w) / 2, (S.h - h) / 2, w, h);
  if (o.paper) { const d = tg.getImageData(0, 0, S.w, S.h); d.data.set(paperToLines(d.data)); tg.putImageData(d, 0, 0); }
  pushUndo(pixelsEntry()); const g = ctx2(f[S.layer]); if (o.clear) g.clearRect(0, 0, S.w, S.h); g.drawImage(t, 0, 0);
  f.stale[S.layer] = true; drawLayers(); renderFrames(); changed(); toast('Picture imported');
};

// ------------------------------------------------------------------ wiring
$('gamePick').innerHTML = Object.entries(GAMES).map(([id, g]) => `<option value="${id}"${id === GAME_ID ? ' selected' : ''}>${esc(g.name)}</option>`).join('');
$('gamePick').onchange = async () => { const g = $('gamePick').value; await save(); try { localStorage.setItem('centralstudio.game', g); } catch {} location.href = location.pathname + '?game=' + g; };
$('toPixel').href = 'index.html?game=' + GAME_ID;
document.title = 'Cartoon Studio · ' + GAME.name;
document.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => { S.tool = b.dataset.tool; renderTools(); });
$('layLines').onclick = () => { S.layer = 'lines'; renderTools(); }; $('layColors').onclick = () => { S.layer = 'colors'; renderTools(); };
$('btnOnion').onclick = () => { S.onion = !S.onion; drawLayers(); renderTools(); };
$('btnPaper').onclick = () => { S.white = !S.white; renderTools(); };
$('zIn').onclick = () => zoomAt(1.25); $('zOut').onclick = () => zoomAt(0.8); $('zFit').onclick = fit;
$('btnUndo').onclick = undo; $('btnRedo').onclick = redo; $('btnProjects').onclick = openProjects;
$('projName').onchange = () => { S.name = $('projName').value.trim() || 'Untitled'; changed(); };
$('size').oninput = () => { S.size = +$('size').value; renderTools(); };
$('smooth').oninput = () => { S.smooth = +$('smooth').value; };
$('curColor').oninput = () => { S.color = $('curColor').value; renderTools(); };
$('fps').oninput = () => { P().fps = +$('fps').value; renderTools(); changed(); };
$('swatches').innerHTML = PALETTE.map((h) => `<button data-c="${h}" style="background:${h}" title="${h}" aria-label="Color ${h}"></button>`).join('');
document.querySelectorAll('#swatches button').forEach((b) => b.onclick = () => { S.color = b.dataset.c; if (S.tool === 'eraser' || S.tool === 'picker') S.tool = 'brush'; renderTools(); });
addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select') || $('modal').classList.contains('open')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  const tools = { b: 'brush', e: 'eraser', g: 'fill', i: 'picker', h: 'hand' }; if (tools[k]) { S.tool = tools[k]; renderTools(); }
  if (k === '[') { S.size = Math.max(1, S.size - 1); $('size').value = S.size; renderTools(); } if (k === ']') { S.size = Math.min(80, S.size + 1); $('size').value = S.size; renderTools(); }
  if (k === 'l') { S.layer = S.layer === 'lines' ? 'colors' : 'lines'; renderTools(); }
});
addEventListener('keyup', (e) => { if (e.key === ' ') spaceDown = false; });
addEventListener('resize', () => fit());
addEventListener('pagehide', () => { save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
$('modal').addEventListener('pointerdown', (e) => { if (e.target === $('modal')) closeModal(); });

window.cartoon = { S, save, buildSheet, openProject }; // for tests
(async () => {
  idb = await openDb();
  let last = null; try { last = localStorage.getItem('centralstudio.cartoon.last.' + GAME_ID); } catch {}
  if (!(last && await openProject(last))) { const list = await dbList(); const pick = list.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
    if (!(pick && await openProject(pick.id))) startNew('My cartoon', SIZE[0], SIZE[1]); }
  if (!idb) setSave('Not saved on this device');
  requestAnimationFrame(previewTick);
})();
