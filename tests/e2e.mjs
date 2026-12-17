// Browser checks for the central Sprite Studio: run with `node tests/e2e.mjs` (add --shots to save screenshots in tests/out).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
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
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => { errs.push(String(e)); if (process.env.STACK) console.log(e.stack); });
const G = (fn, arg) => page.evaluate(fn, arg);
const waitFor = async (fn, ms = 15000, arg) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const name = () => G(() => document.getElementById('projName').value);
if (SHOTS) { const { mkdir } = await import('node:fs/promises'); await mkdir(SHOTS, { recursive: true }); }

// 1. Creature Evolution is the default game and opens with its starter drawings.
await page.goto(URL0);
ok(await waitFor(() => document.getElementById('projName').value && !/My character/.test(document.getElementById('projName').value)), `opens a Creature Evolution drawing (${await name()})`);
ok(await G(() => document.getElementById('gamePick').options.length === 6), 'the game list has 6 games');
ok(await G(() => document.getElementById('gamePick').value === 'ce'), 'Creature Evolution is picked');
ok(await G(() => Object.keys(localStorage).filter((k) => k.startsWith('spritestudio:')).length >= 50), 'all Creature Evolution starter drawings are there, under its own storage name');
ok(await G(() => !document.getElementById('btnSkin').hidden), 'New skin is offered for Creature Evolution');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ce.png` });

// 2. Switching game: JurassicVania opens Mike's raptor, with its own poses and storage.
await page.selectOption('#gamePick', 'jv');
await page.waitForURL(/game=jv/);
ok(await waitFor(() => /Raptor/.test(document.getElementById('projName').value)), `JurassicVania opens the raptor (${await name()})`);
ok(await G(() => /run/.test(document.getElementById('poses')?.textContent || document.body.textContent)), 'the raptor has its run pose');
ok(await G(() => !!localStorage.getItem('zmstudio:raptor') && !localStorage.getItem('spritestudio:raptor')), 'the raptor is stored under JurassicVania only');
ok(await G(() => document.getElementById('btnSkin').hidden), 'New skin (Creature Evolution only) is hidden');
ok(await G(() => JSON.parse(localStorage.getItem('zmstudio:raptor')).anchor?.length === 2), 'the raptor keeps its feet anchor');
ok(await G(() => document.getElementById('openRow').offsetParent === null), 'no Jaws button outside the Creature Evolution bite pose');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/jv.png` });

// 3. The game choice is remembered.
await page.goto(URL0);
ok(await waitFor(() => /Raptor/.test(document.getElementById('projName').value)), 'reopening the studio goes back to JurassicVania');

// 4. Season's Battle: a 16x16 card picture, no mouth marker.
await page.goto(URL0 + '?game=sb');
ok(await waitFor(() => document.getElementById('projName').value === 'My character'), "Season's Battle starts a new drawing");
ok(await waitFor(() => /Card art · 16×16/.test(document.getElementById('coords').textContent)), `the card canvas is 16x16 (${await G(() => document.getElementById('coords').textContent)})`);
ok(await G(() => document.querySelector('[data-tool=mouth]').hidden), 'the mouth marker tool is hidden');
// Draw a pixel and check it is saved for this game.
const box = await page.locator('#stage canvas, canvas#cv, main canvas').first().boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
ok(await waitFor(() => Object.keys(localStorage).some((k) => k.startsWith('sbstudio:p') && /[^.]/.test(JSON.stringify(JSON.parse(localStorage.getItem(k)).poses[0].frames[0]).replace(/[".]/g, ''))), 8000), 'a drawn pixel is saved for Season\'s Battle');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/sb.png` });

// 4b. Rhopers Game Maker: a 48x48 hero with the game's own pose names, exported in the shared sheet format.
await page.goto(URL0 + '?game=gm');
ok(await waitFor(() => document.getElementById('projName').value === 'My character'), 'Rhopers Game Maker starts a new drawing');
ok(await waitFor(() => /Hero · 48×48/.test(document.getElementById('coords').textContent)), `the hero canvas is 48x48 (${await G(() => document.getElementById('coords').textContent)})`);
ok(await G(() => window.studio.S.project.poses.map((p) => p.name).join(',')) === 'idle,walk,jump,swim,cast,win,lose', 'the poses are the game\'s character states');
const gmBox = await page.locator('#stage canvas, canvas#cv, main canvas').first().boundingBox();
await page.mouse.click(gmBox.x + gmBox.width / 2, gmBox.y + gmBox.height / 2);
ok(await waitFor(() => window.StudioSheet && window.studio.S.project.poses[0].frames.length > 0), 'a frame is drawn');
const gmSheet = await G(() => { const { canvas, json } = window.studio.buildSheet(1); const r = window.StudioSheet.readSheet(JSON.stringify(json));
  return { w: canvas.width, h: canvas.height, format: json.meta.format, version: r.version, game: r.game, idle: r.poses[0].frames[0], frameSize: r.frameSize }; });
ok(gmSheet.format === 'sprite-studio-sheet' && gmSheet.version === 1 && gmSheet.game === 'gm', `the export is a version 1 sheet for gm (${JSON.stringify(gmSheet)})`);
ok(gmSheet.w === 48 * 5 && gmSheet.h === 48 * 7 && gmSheet.idle.key === 'idle_1' && gmSheet.idle.w === 48, 'the sheet has one 48x48 row per pose and reads back');

// 4c. Ashes: the pixel hero is 48x42 with the game's poses, and its sheet is a version 1 sheet for 'as'.
await page.goto(URL0 + '?game=as');
ok(await waitFor(() => /^Ash/.test(document.getElementById('projName').value)), 'Ashes opens the starter Ash, the game\'s own hero (R29)');
ok(await waitFor(() => /Ashes hero · 48×42/.test(document.getElementById('coords').textContent)), `the Ashes canvas is 48x42 (${await G(() => document.getElementById('coords').textContent)})`);
ok(await G(() => window.studio.S.project.poses.map((p) => p.name).join(',')) === 'idle,run,jump,fall,attack,attack_up,attack_down,hurt,cheer,die,hang,climb,wall,land,dash,turn', 'the poses are the Ashes hero poses');
const asBox = await page.locator('#stage canvas, canvas#cv, main canvas').first().boundingBox();
await page.mouse.click(asBox.x + asBox.width / 2, asBox.y + asBox.height / 2);
ok(await waitFor(() => window.StudioSheet && window.studio.S.project.poses[0].frames.length > 0), 'an Ashes frame is drawn');
const asSheet = await G(() => { const { canvas, json } = window.studio.buildSheet(1); const r = window.StudioSheet.readSheet(JSON.stringify(json));
  return { w: canvas.width, h: canvas.height, game: r.game, version: r.version, idle: r.poses[0].frames[0] }; });
ok(asSheet.game === 'as' && asSheet.version === 1 && asSheet.w === 48 * 8 && asSheet.h === 42 * 16 && asSheet.idle.key === 'idle_1' && asSheet.idle.h === 42,
  `the Ashes export has one 48x42 row per pose (${JSON.stringify(asSheet)})`);

// 4d. Ashes (R30): Use in game copies the drawing for the game and links to it.
await page.click('#btnTry');
ok(await waitFor(() => !!document.getElementById('useAshes') && !!document.getElementById('usePlay')), 'Ashes: Use in game offers Copy for Ashes and a link to the game');
await page.click('#useNo');

// 5. Open project file: a Creature Evolution drawing opened while in JurassicVania is checked and saved there.
await page.goto(URL0 + '?game=jv');
await waitFor(() => /Raptor/.test(document.getElementById('projName').value));
const croc = JSON.parse(await readFile(join(ROOT, 'seeds/ce/croc-adult.json'), 'utf8'));
await page.setInputFiles('#projIn', { name: 'croc.sprite.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...croc, game: 'ce' })) });
ok(await waitFor(() => /Croc/i.test(document.getElementById('projName').value)), `the project file opens (${await name()})`);
ok(await waitFor(() => /made for Creature Evolution/.test(document.getElementById('toast').textContent)), 'it says where the drawing came from');
// A broken file is refused.
await page.setInputFiles('#projIn', { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"w":4,"h":4,"palette":["#000000"],"poses":[{"name":"idle","frames":["..."]}]}') });
ok(await waitFor(() => /wrong size/.test(document.getElementById('toast').textContent)), 'a broken project file is refused with a clear message');

// 6. Use in game: offers the project file and the game link (different web address than the game).
await page.click('#btnTry');
ok(await waitFor(() => !!document.getElementById('useFile') && !!document.getElementById('usePlay')), 'Use in game offers the project file and a link to the game');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/use.png` });

// 7. Rotate / Scale (RotSprite): a line turned 90 degrees stands up; a 30 degree turn keeps only palette colors.
await page.goto(URL0 + '?game=my');
await waitFor(() => !!document.getElementById('projName').value);
const line = { name: 'Line test', w: 8, h: 8, palette: ['#000000', '#e43b44', '#63c74d'], game: 'my',
  poses: [{ name: 'idle', fps: 6, frames: ['........' + '........' + '........' + '.111111.' + '........' + '........' + '........' + '........'] }] };
await page.setInputFiles('#projIn', { name: 'line.sprite.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(line)) });
await waitFor(() => document.getElementById('projName').value === 'Line test');
await waitFor(() => !!window.StudioTools);
await page.click('#rotFree');
ok(await waitFor(() => !!document.getElementById('rsPrev')), 'Rotate / Scale opens with a preview');
await page.click('[data-ang="90"]');
ok(await G(() => /8×8/.test(document.getElementById('rsInfo').textContent)), 'a 90 degree turn of the 8x8 frame stays 8x8');
await page.click('#rsGo');
await page.click('#applyBtn');
const frame0 = () => G(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('mystudio:p') && JSON.parse(localStorage.getItem(x)).name === 'Line test');
  return k ? JSON.parse(localStorage.getItem(k)).poses[0].frames[0] : ''; });
ok(await waitFor(async () => true) && await (async () => { for (let i = 0; i < 40; i++) { const f = await frame0(); const cols = new Set(); let n = 0;
  for (let j = 0; j < f.length; j++) if (f[j] === '1') { n++; cols.add(j % 8); } if (n === 6 && cols.size === 1) return true; await page.waitForTimeout(150); } return false; })(), 'the line now stands up (6 pixels in one column)');
await page.click('#rotFree'); await waitFor(() => !!document.getElementById('rsPrev'));
await page.fill('#rsAn', '30'); await page.dispatchEvent('#rsAn', 'change');
ok(await G(() => { const c = document.getElementById('rsPrev'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return seen.size === 1 && seen.has('228,59,68'); }), 'a 30 degree turn uses only the line\'s own color');
await page.click('#rsNo');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/rotate.png` });

// 8. Import a palette: paste codes and add them; Lospec by name; replace remaps the drawing.
await page.selectOption('#presets', 'import');
await waitFor(() => !!document.getElementById('piText'));
await page.fill('#piText', '#123456 #abcdef nonsense #123456');
ok(await G(() => document.querySelectorAll('#piSw span').length === 2), 'pasted codes show as 2 colors');
await page.click('#piGo');
ok(await waitFor(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('mystudio:p') && JSON.parse(localStorage.getItem(x)).name === 'Line test');
  return k && JSON.parse(localStorage.getItem(k)).palette.includes('#abcdef'); }), 'Add puts them in the palette');
await page.route('https://lospec.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ name: 'Two Tone', author: 'Tester', colors: ['ff0000', '0000ff'] }) }));
await page.selectOption('#presets', 'import');
await waitFor(() => !!document.getElementById('piName'));
await page.fill('#piName', 'https://lospec.com/palette-list/two-tone');
await page.click('#piGet');
ok(await waitFor(() => /Two Tone by Tester/.test(document.getElementById('piMsg').textContent)), 'a Lospec palette is fetched by its link, with credit');
await page.check('input[name=piMode][value=replace]');
await page.click('#piGo');
ok(await waitFor(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('mystudio:p') && JSON.parse(localStorage.getItem(x)).name === 'Line test'); if (!k) return false;
  const d = JSON.parse(localStorage.getItem(k)); return d.palette.join() === '#ff0000,#0000ff' && /0/.test(d.poses[0].frames[0]) && !/[1-9]/.test(d.poses[0].frames[0]); }),
  'Replace swaps the palette and moves the red line to the closest new color');

// 9. Picture import with image-q: a gradient photo, 4 new colors, dithered.
const png = await G(() => { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 64); const gr = g.createLinearGradient(8, 0, 88, 0); gr.addColorStop(0, '#20c060'); gr.addColorStop(1, '#2040e0');
  g.fillStyle = gr; g.fillRect(8, 8, 80, 48); return c.toDataURL('image/png').split(',')[1]; });
await page.click('#btnProjects'); await waitFor(() => !!document.getElementById('npGo')); await page.fill('#npName', 'Photo test'); await page.click('#npGo');
await page.click('#btnImport'); await waitFor(() => !!document.getElementById('imDither'));
await page.selectOption('#imSmooth', '1'); await page.fill('#imCols', '4'); await page.selectOption('#imDither', 'floyd-steinberg');
const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#imPick')]);
await chooser.setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
ok(await waitFor(() => /Imported/.test(document.getElementById('toast').textContent), 20000), 'the picture imports');
const photo = await (async () => { for (let i = 0; i < 40; i++) { const d = await G(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('mystudio:p') && JSON.parse(localStorage.getItem(x)).name === 'Photo test');
  return k ? JSON.parse(localStorage.getItem(k)) : null; }); if (d && /[^.]/.test(d.poses[0].frames[0])) return d; await page.waitForTimeout(150); } return null; })();
ok(!!photo, 'the frame is filled');
if (photo) {
  const f = photo.poses[0].frames[0], used = new Set([...f].filter((c) => c !== '.'));
  ok([...used].every((c) => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'.indexOf(c) < photo.palette.length), 'every pixel uses a palette color');
  ok(photo.palette.length >= 32 && photo.palette.length <= 36, `at most 4 colors were added (${photo.palette.length})`);
  ok(used.size >= 3, `dithering mixes several colors across the gradient (${used.size})`);
  ok(f.indexOf('.') === 0, 'the white border stays transparent');
}
if (SHOTS) await page.screenshot({ path: `${SHOTS}/photo.png` });

// 10. iPad portrait fits.
await page.setViewportSize({ width: 820, height: 1180 });
await page.goto(URL0 + '?game=ce');
await waitFor(() => !/My character/.test(document.getElementById('projName').value));
ok(await G(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'iPad portrait: nothing runs off the side');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ipad.png` });

// 11. Sprite set: a sheet with two drawings becomes a whole JurassicVania set (base rigged, the second drawing as run frames).
await page.setViewportSize({ width: 1180, height: 820 });
await page.goto(URL0 + '?game=jv');
await waitFor(() => /Raptor/.test(document.getElementById('projName').value));
const sheetPng = await G(() => {
  const c = document.createElement('canvas'); c.width = 260; c.height = 100; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 260, 100);
  for (let i = 0; i < 2; i++) { const o = i * 130 + 10; g.fillStyle = '#181425';
    g.fillRect(o + 6, 32, 104, 14); g.fillRect(o + 34, 22, 44, 34); g.fillRect(o + 68, 12, 34, 26); g.fillRect(o + 44 + i * 6, 52, 10, 30); g.fillRect(o + 60 - i * 6, 52, 10, 30);
    g.fillStyle = '#3c8c46'; g.fillRect(o + 8, 34, 100, 10); g.fillRect(o + 36, 24, 40, 30); g.fillStyle = '#e6c83c'; g.fillRect(o + 70, 14, 30, 22);
    g.fillStyle = '#286432'; g.fillRect(o + 46 + i * 6, 54, 6, 26); g.fillRect(o + 62 - i * 6, 54, 6, 26); }
  return c.toDataURL('image/png').split(',')[1];
});
await page.click('#btnSet');
ok(await waitFor(() => !!document.getElementById('stPick')), 'Sprite set opens');
await page.setInputFiles('#setFile', { name: 'dino.png', mimeType: 'image/png', buffer: Buffer.from(sheetPng, 'base64') });
ok(await waitFor(() => document.querySelectorAll('[data-use]').length === 2), 'both drawings are found');
ok(await waitFor(() => document.querySelectorAll('#setPrev canvas').length === 8), 'a preview for each of the 8 JurassicVania poses');
await page.selectOption('[data-use="1"]', 'run');
ok(await waitFor(() => /your drawings/.test(document.getElementById('setPrev').textContent)), 'the second drawing becomes the run frames');
// Drag the neck joint a little: the parts follow.
const before = await G(() => JSON.stringify(window.setMaker.ST.joints.neck));
const rig = await page.locator('#setRig').boundingBox();
const nj = await G(() => { const c = document.getElementById('setRig'), r = c.getBoundingClientRect(), Z = c.width / window.setMaker.ST.drawings.W, [x, y] = window.setMaker.ST.joints.neck;
  return [r.left + ((x + 0.5) * Z) * r.width / c.width, r.top + ((y + 0.5) * Z) * r.height / c.height]; });
await page.mouse.move(nj[0], nj[1]); await page.mouse.down(); await page.mouse.move(nj[0] - rig.width * 0.06, nj[1], { steps: 4 }); await page.mouse.up();
ok(await G((b) => JSON.stringify(window.setMaker.ST.joints.neck) !== b, before), 'the neck joint can be dragged');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/spriteset.png` });
await page.fill('#setName', 'Test dino');
await page.click('#setMake');
ok(await waitFor(() => document.getElementById('projName').value === 'Test dino'), 'the sprite set opens as a new project');
const dino = await G(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('zmstudio:p') && JSON.parse(localStorage.getItem(x)).name === 'Test dino'); return k ? JSON.parse(localStorage.getItem(k)) : null; });
ok(!!dino && dino.w === 32 && dino.h === 32, 'saved on the JurassicVania canvas');
ok(!!dino && dino.poses.length === 8 && dino.poses.every((p) => p.frames.length >= 1 && p.frames.every((f) => /[^.]/.test(f))), 'every pose has drawn frames');
ok(!!dino && dino.poses.find((p) => p.name === 'run').frames.length === 1 && dino.poses.find((p) => p.name === 'idle').frames.length === 4, 'run = the drawing, idle = 4 breathing frames');

// 12. Touch: two-finger pinch zooms without drawing, two fingers move, a two-finger tap undoes, dragging the empty space
// moves the drawing, Pencil only turns fingers into moving, touch and hold picks a color.
await page.goto(URL0 + '?game=my');
await waitFor(() => !!document.getElementById('projName').value);
await page.click('#zoomFit');
// Fire touch / pen pointer events like a finger or an Apple Pencil would.
const touch = (steps) => G(async (steps) => {
  const cv = document.getElementById('cv'), stage = document.getElementById('stage');
  for (const [type, id, x, y, kind, wait] of steps) {
    const r = cv.getBoundingClientRect(); const cx = r.left + x * r.width, cy = r.top + y * r.height;
    const target = document.elementFromPoint(cx, cy) === cv ? cv : stage;
    (type === 'down' ? target : cv.hasPointerCapture(id) ? cv : stage.hasPointerCapture(id) ? stage : target).dispatchEvent(new PointerEvent('pointer' + type,
      { pointerId: id, pointerType: kind || 'touch', clientX: cx, clientY: cy, bubbles: true, cancelable: true, isPrimary: id === 1, button: 0, buttons: type === 'up' ? 0 : 1 }));
    if (wait) await new Promise((res) => setTimeout(res, wait));
  }
}, steps);
await G(() => { document.querySelector('[data-tool=pencil]').click(); });
const before12 = await G(() => window.studio.frame());
const z0 = await G(() => window.studio.S.zoom);
await touch([['down', 1, 0.45, 0.5], ['down', 2, 0.55, 0.5], ['move', 1, 0.35, 0.5], ['move', 2, 0.65, 0.5], ['move', 1, 0.25, 0.5], ['move', 2, 0.75, 0.5, 0, 50], ['up', 1, 0.25, 0.5], ['up', 2, 0.75, 0.5]]);
ok(await G((z) => window.studio.S.zoom > z, z0), `pinching apart zooms in (${z0}x -> ${await G(() => window.studio.S.zoom)}x)`);
ok(await G((b) => window.studio.frame() === b, before12), 'pinching leaves no dot on the drawing');
const p0 = await G(() => [window.studio.S.panX, window.studio.S.panY]);
await touch([['down', 1, 0.4, 0.4], ['down', 2, 0.6, 0.4], ['move', 1, 0.45, 0.5], ['move', 2, 0.65, 0.5, 0, 50], ['up', 1, 0.45, 0.5], ['up', 2, 0.65, 0.5]]);
ok(await G((p) => Math.abs(window.studio.S.panX - p[0]) > 5 && Math.abs(window.studio.S.panY - p[1]) > 5, p0), 'two fingers move the drawing');
// Draw a dot with one finger, then a quick two-finger tap takes it back.
await page.click('#zoomFit');
await touch([['down', 1, 0.5, 0.5], ['up', 1, 0.5, 0.5, 0, 60]]);
ok(await G((b) => window.studio.frame() !== b, before12), 'one finger draws');
await touch([['down', 1, 0.3, 0.3], ['down', 2, 0.6, 0.3], ['up', 1, 0.3, 0.3], ['up', 2, 0.6, 0.3]]);
ok(await waitFor((b) => window.studio.frame() === b, 3000, before12), 'a two-finger tap undoes');
// The empty space around the drawing: zoom out so there is some, then drag it with one finger.
await page.click('#zoomFit');
const p1 = await G(() => window.studio.S.panX);
await G(() => { const st = document.getElementById('stage'), r = st.getBoundingClientRect();
  const ev = (t, x) => new PointerEvent('pointer' + t, { pointerId: 9, pointerType: 'touch', clientX: r.left + x, clientY: r.top + 12, bubbles: true, cancelable: true, buttons: t === 'up' ? 0 : 1 });
  st.dispatchEvent(ev('down', 20)); st.dispatchEvent(ev('move', 80)); st.dispatchEvent(ev('up', 80)); });
ok(await G((p) => Math.abs(window.studio.S.panX - p - 60) < 2, p1), 'dragging the empty space moves the drawing');
// Pencil only: fingers move, the pencil draws.
await page.click('#penOnly');
ok(await G(() => window.studio.S.penOnly && document.getElementById('penOnly').classList.contains('on')), 'Pencil only can be turned on');
const p2 = await G(() => window.studio.S.panX);
await touch([['down', 1, 0.5, 0.5], ['move', 1, 0.6, 0.5], ['up', 1, 0.6, 0.5]]);
ok(await G((a) => window.studio.frame() === a[0] && window.studio.S.panX !== a[1], [before12, p2]), 'with Pencil only a finger moves instead of drawing');
await G(() => { window.studio.S.color = 1; });
await touch([['down', 3, 0.5, 0.5, 'pen'], ['up', 3, 0.5, 0.5, 'pen']]);
ok(await G((b) => window.studio.frame() !== b, before12), 'the pencil still draws');
// Touch and hold with the pencil on that dot picks its color (and leaves nothing new).
const drawn = await G(() => window.studio.frame());
await G(() => { window.studio.S.color = 0; });
await touch([['down', 3, 0.5, 0.5, 'pen']]);
const picked = await waitFor(() => window.studio.S.color === 1, 5000);
await touch([['up', 3, 0.5, 0.5, 'pen']]);
ok(await G((d) => window.studio.frame() === d, drawn), 'touch and hold does not draw');
ok(picked, 'touch and hold picks the color' + (picked ? '' : ' ' + JSON.stringify(await G(() => ({ c: window.studio.S.color, t: document.getElementById('toast').textContent, tool: window.studio.S.tool })))));
await page.click('#penOnly');
// Zoom keys and the wheel.
const z1 = await G(() => window.studio.S.zoom);
await page.keyboard.press('+');
ok(await G((z) => window.studio.S.zoom > z, z1), 'the + key zooms in');
await page.keyboard.press('0');

ok(errs.length === 0, `no page errors (${errs.join(' | ')})`);
await browser.close(); server.close();
console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
