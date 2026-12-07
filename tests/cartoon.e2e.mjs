// Browser checks for Cartoon Studio (cartoon.html): `node tests/cartoon.e2e.mjs` (add --shots for screenshots in tests/out).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SHOTS = process.argv.includes('--shots') ? join(ROOT, 'tests/out') : null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const URL0 = `http://localhost:${server.address().port}/`;
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) fails++; };
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
const G = (fn, arg) => page.evaluate(fn, arg);
const waitFor = async (fn, ms = 15000, arg) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
if (SHOTS) await mkdir(SHOTS, { recursive: true });
// Alpha of a layer pixel, in canvas pixels.
const alphaAt = (layer, x, y) => G(([l, x, y]) => { const f = window.cartoon.S.poses[window.cartoon.S.pose].frames[window.cartoon.S.frame]; return f ? f[l].getContext('2d').getImageData(x, y, 1, 1).data[3] : -1; }, [layer, x, y]);
// Drag across the canvas in canvas pixels.
async function drag(points) {
  const box = await page.locator('#live').boundingBox(); const s = await G(() => [window.cartoon.S.w, window.cartoon.S.h]);
  const at = ([x, y]) => [box.x + (x / s[0]) * box.width, box.y + (y / s[1]) * box.height];
  await page.mouse.move(...at(points[0])); await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...at(p), { steps: 8 });
  await page.mouse.up();
}
async function tap([x, y]) { const box = await page.locator('#live').boundingBox(); const s = await G(() => [window.cartoon.S.w, window.cartoon.S.h]);
  await page.mouse.click(box.x + (x / s[0]) * box.width, box.y + (y / s[1]) * box.height); }

// 1. Opens for JurassicVania with its poses and cartoon size.
await page.goto(URL0 + 'cartoon.html?game=jv');
ok(await waitFor(() => window.cartoon && window.cartoon.S.id && /Saved/.test(document.getElementById('saveState').textContent)), 'Cartoon Studio opens and saves a new project');
ok(await G(() => window.cartoon.S.w === 480 && window.cartoon.S.h === 288), 'the canvas is JurassicVania\'s cartoon size (480x288)');
ok(await G(() => /run/.test(document.getElementById('poses').textContent) && /dash/.test(document.getElementById('poses').textContent)), 'it has the raptor\'s poses');
ok(await G(() => document.getElementById('toPixel').getAttribute('href') === 'index.html?game=jv'), 'the Pixel studio link keeps the game');

// 2. Brush on Lines: a closed box.
await page.click('#size'); await page.fill('#size', '6'); await page.dispatchEvent('#size', 'input');
await drag([[100, 60], [300, 60], [300, 220], [100, 220], [100, 60]]);
ok(await alphaAt('lines', 200, 60) > 100, 'a brush stroke lands on the Lines layer');
ok(await alphaAt('lines', 200, 140) === 0, 'the inside stays empty');

// 3. Fill on Colors stops at the lines and tucks under them.
await page.click('#layColors'); await page.click('[data-c="#63c74d"]'); await page.click('[data-tool=fill]');
await tap([200, 140]);
ok(await alphaAt('colors', 200, 140) === 255, 'fill colors the inside of the box');
ok(await alphaAt('colors', 40, 20) === 0, 'and stops at the line (outside stays empty)');
ok(await alphaAt('colors', 200, 60) === 255, 'the color tucks under the line');
await tap([200, 60]);
ok(await waitFor(() => /on a line/.test(document.getElementById('toast').textContent)), 'tapping on a line explains why nothing filled');

// 4. Undo and redo.
await page.click('#btnUndo');
ok(await alphaAt('colors', 200, 140) === 0, 'Undo removes the fill');
await page.click('#btnRedo');
ok(await alphaAt('colors', 200, 140) === 255, 'Redo brings it back');

// 5. Eraser on Lines.
await page.click('#layLines'); await page.click('[data-tool=eraser]'); await page.fill('#size', '30'); await page.dispatchEvent('#size', 'input');
await drag([[190, 60], [210, 60]]);
ok(await alphaAt('lines', 200, 60) === 0, 'the eraser clears the line');
await page.click('#btnUndo');

// 6. Frames: copy, preview, reload keeps everything.
await page.click('#fCopy');
ok(await G(() => window.cartoon.S.poses[0].frames.length === 2 && window.cartoon.S.frame === 1), '+ Copy adds a second frame');
ok(await alphaAt('colors', 200, 140) === 255, 'the copy has the drawing');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/cartoon.png` });
await waitFor(() => /Saved/.test(document.getElementById('saveState').textContent));
await page.reload();
ok(await waitFor(() => window.cartoon && window.cartoon.S.poses.length && window.cartoon.S.poses[0].frames.length === 2), 'after reloading, the project comes back with both frames');
ok(await alphaAt('lines', 100, 140) > 100 && await alphaAt('colors', 200, 140) === 255, 'with its lines and colors');

// 7. Sprite sheet: one row per pose, 5 columns, frame names the games use.
const sheet = await G(() => { const { canvas, json } = window.cartoon.buildSheet(0.5); return { w: canvas.width, h: canvas.height, poses: window.cartoon.S.poses.length, keys: Object.keys(json.frames), idle: json.meta.animations.idle }; });
ok(sheet.w === 240 * 5 && sheet.h === 144 * sheet.poses, `the sheet is 5 frames wide, one row per pose (${sheet.w}x${sheet.h})`);
ok(sheet.keys.includes('idle_1') && sheet.keys.includes('idle_2') && sheet.idle.frames.length === 2, 'the frames JSON lists idle_1 and idle_2');

// 8. Import a paper drawing on Lines: white goes see-through, ink stays.
const png = await G(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 180; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 180); g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); g.arc(150, 90, 60, 0, Math.PI * 2); g.stroke(); return c.toDataURL('image/png').split(',')[1]; });
await page.click('#fBlank');
await page.click('#btnImport'); await waitFor(() => !!document.getElementById('imGo'));
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#imGo')]);
await chooser.setFiles({ name: 'drawing.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
ok(await waitFor(() => /imported/.test(document.getElementById('toast').textContent)), 'the drawing imports');
ok(await alphaAt('lines', 240, 144) === 0, 'the paper in the middle is see-through');
ok(await alphaAt('lines', 240, 48) > 150, 'the ink line is solid (top of the circle)');

// 9. Project file round trip, opened in another game.
const proj = await G(async () => { await window.cartoon.save(); const req = indexedDB.open('centralstudio-cartoon'); return await new Promise((res) => { req.onsuccess = () => {
  const r = req.result.transaction('projects').objectStore('projects').getAll(); r.onsuccess = () => res(r.result[0]); }; }); });
await page.goto(URL0 + 'cartoon.html?game=my');
await waitFor(() => window.cartoon && window.cartoon.S.id);
await page.setInputFiles('#projIn', { name: 'raptor.cartoon.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(proj)) });
ok(await waitFor(() => /made for JurassicVania/.test(document.getElementById('toast').textContent)), 'a cartoon project file opens in another game and says where it came from');
ok(await G(() => window.cartoon.S.poses[0].frames.length === 3 && window.cartoon.S.w === 480), 'with all its frames');
await page.setInputFiles('#projIn', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"pixel"}') });
ok(await waitFor(() => /not a cartoon project/.test(document.getElementById('toast').textContent)), 'a pixel or broken file is refused');

// 10. The pixel studio links here.
await page.goto(URL0 + '?game=sb');
ok(await waitFor(() => document.getElementById('toCartoon')?.getAttribute('href') === 'cartoon.html?game=sb'), 'the pixel studio has a Cartoon link for the same game');

// 11. iPad portrait.
await page.setViewportSize({ width: 820, height: 1180 });
await page.goto(URL0 + 'cartoon.html?game=jv');
await waitFor(() => window.cartoon && window.cartoon.S.id);
ok(await G(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'iPad portrait: nothing runs off the side');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/cartoon_ipad.png` });

// Touch gestures: a pinch zooms without leaving a stroke; a two-finger tap undoes; the empty space moves the paper.
await page.goto(URL0 + 'cartoon.html?game=my');
await waitFor(() => !!window.cartoon && !!window.cartoon.S.poses);
const fire = (steps) => G(async (steps) => {
  const live = document.getElementById('live'), stage = document.getElementById('stage');
  for (const [type, id, x, y, wait] of steps) {
    const r = live.getBoundingClientRect(); const cx = r.left + x * r.width, cy = r.top + y * r.height;
    live.dispatchEvent(new PointerEvent('pointer' + type, { pointerId: id, pointerType: 'touch', clientX: cx, clientY: cy, bubbles: true, cancelable: true, buttons: type === 'up' ? 0 : 1, pressure: 0.5 }));
    if (wait) await new Promise((res) => setTimeout(res, wait));
  }
}, steps);
const cz = await G(() => window.cartoon.S.zoom), cu = await G(() => window.cartoon.S.undo.length);
await fire([['down', 1, 0.45, 0.5], ['down', 2, 0.55, 0.5], ['move', 1, 0.35, 0.5], ['move', 2, 0.65, 0.5, 40], ['up', 1, 0.35, 0.5], ['up', 2, 0.65, 0.5]]);
ok(await G((z) => window.cartoon.S.zoom > z * 1.5, cz), 'cartoon: pinching apart zooms in');
ok(await G((u) => window.cartoon.S.undo.length === u, cu), 'cartoon: pinching leaves no stroke');
await fire([['down', 1, 0.3, 0.3], ['move', 1, 0.4, 0.35], ['move', 1, 0.5, 0.4], ['up', 1, 0.5, 0.4, 50]]);
ok(await G((u) => window.cartoon.S.undo.length === u + 1, cu), 'cartoon: one finger draws a stroke');
await fire([['down', 1, 0.3, 0.6], ['down', 2, 0.6, 0.6], ['up', 1, 0.3, 0.6], ['up', 2, 0.6, 0.6]]);
ok(await waitFor((u) => window.cartoon.S.undo.length === u, 3000, cu), 'cartoon: a two-finger tap undoes');
await page.click('#zFit');
const cp = await G(() => window.cartoon.S.panX);
await G(() => { const st = document.getElementById('stage'), r = st.getBoundingClientRect();
  const ev = (t, x) => new PointerEvent('pointer' + t, { pointerId: 9, pointerType: 'touch', clientX: r.left + x, clientY: r.top + 8, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1 });
  st.dispatchEvent(ev('down', 10)); st.dispatchEvent(ev('move', 70)); st.dispatchEvent(ev('up', 70)); });
ok(await G((p) => Math.abs(window.cartoon.S.panX - p - 60) < 2, cp), 'cartoon: dragging the empty space moves the paper');

ok(errs.length === 0, `no page errors (${errs.join(' | ')})`);
await browser.close(); server.close();
console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
