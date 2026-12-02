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
const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
const G = (fn, arg) => page.evaluate(fn, arg);
const waitFor = async (fn, ms = 15000, arg) => { try { await page.waitForFunction(fn, arg, { timeout: ms }); return true; } catch { return false; } };
const name = () => G(() => document.getElementById('projName').value);
if (SHOTS) { const { mkdir } = await import('node:fs/promises'); await mkdir(SHOTS, { recursive: true }); }

// 1. Creature Evolution is the default game and opens with its starter drawings.
await page.goto(URL0);
ok(await waitFor(() => document.getElementById('projName').value && !/My character/.test(document.getElementById('projName').value)), `opens a Creature Evolution drawing (${await name()})`);
ok(await G(() => document.getElementById('gamePick').options.length === 4), 'the game list has 4 games');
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

// 7. iPad portrait fits.
await page.setViewportSize({ width: 820, height: 1180 });
await page.goto(URL0 + '?game=ce');
await waitFor(() => !/My character/.test(document.getElementById('projName').value));
ok(await G(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'iPad portrait: nothing runs off the side');
if (SHOTS) await page.screenshot({ path: `${SHOTS}/ipad.png` });

ok(errs.length === 0, `no page errors (${errs.join(' | ')})`);
await browser.close(); server.close();
console.log(fails ? `FAILED: ${fails}` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
