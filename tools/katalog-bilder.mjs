// Erzeugt Icon, Cover und Screenshots für den TrueGames-Katalog in docs/katalog/ (spiel.md, 9.2).
// Prüft dabei, dass das Spiel nur den eigenen Host anfragt (Kuratierung: kein Tracking, keine Fremd-Hosts).
// Aufruf: node tools/katalog-bilder.mjs   (braucht Playwright und Python mit Pillow)
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, statSync, rmSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8110, origin = `http://localhost:${port}`;
const out = new URL('../docs/katalog/', import.meta.url).pathname;
const tmp = `${out}.png/`;
mkdirSync(tmp, { recursive: true });
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const hosts = new Set();
const browser = await chromium.launch();

async function open(device, hash) {
  const ctx = await browser.newContext({ ...device, locale: 'de-DE', colorScheme: 'light' });
  ctx.on('request', (r) => hosts.add(new URL(r.url()).origin));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${origin}/?test${hash}`);
  return { ctx, page, errors };
}

/** Neues Puzzle mit Startmotiv anlegen und den Tisch öffnen. */
async function puzzle(page, motiv, n, extras = {}) {
  await page.goto(`${origin}/?test#/neu/motiv/${motiv}`);
  await page.waitForSelector('.vorschau-gross canvas');
  await page.waitForSelector('.neu input[type=number]', { state: 'attached', timeout: 8000 }).catch(async (e) => { console.error(page.url(), await page.evaluate(() => document.querySelector('main')?.outerHTML.slice(0, 300))); throw e; });
  await page.fill('.neu input[type=number]', String(n));
  await page.press('.neu input[type=number]', 'Enter');
  for (const [k, v] of Object.entries(extras)) if (v) await page.check(`[data-x="${k}"]`);
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 60000 });
}

/** Mitten im Spiel: Rand und oberer Teil liegen, einige Teile liegen lose im Rahmen. */
async function midGame(page, part = 0.45, loose = 7, minutes = 14) {
  await page.evaluate(([part, loose, minutes]) => {
    const { table: t, net, view } = window.__bp;
    const H = net.h, W = net.w;
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < t.n; i++) {
      const p = net.pieces[i];
      if (!(p.border || p.cy < H * part)) continue;
      if (t.inTray[i]) t.takeFromTray(i, 0, 0);
      const g = t.group[i]; t.gx[g] = 0; t.gy[g] = 0; t.rot[g] = 0;
    }
    for (let i = 0; i < t.n; i++) if (!t.inTray[i]) t.drop(t.group[i], 1);
    const rest = t.tray.filter((i) => net.pieces[i].cy > H * 0.62).slice(0, loose);
    for (const i of rest) {
      const p = net.pieces[i];
      t.takeFromTray(i, W * (0.15 + 0.7 * rnd()), H * (part + 0.08 + (0.85 - part) * rnd()));
      if (t.drehen) t.rot[t.group[i]] = Math.floor(rnd() * 4);
      void p;
    }
    // Auf den Rahmen zoomen; Zeit wie nach einer Weile Puzzeln
    view.dr.fit(net.frame, 0.04); view.clampView?.();
    view.ms = minutes * 60000 + 23000; view.updateHud(); view.dirty = true;
  }, [part, loose, minutes]);
  await page.waitForTimeout(600);
}

async function shot(page, name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${tmp}${name}.png` });
}

const phone = devices['Pixel 7'];
const tablet = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true };
const wide = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.25, isMobile: true, hasTouch: true };
const all = [];
try {
  // 1 Startseite
  let s = await open(phone, '#/');
  await s.page.waitForSelector('.held-canvas');
  await s.page.waitForTimeout(1500);
  await shot(s.page, '1');
  // 2 Puzzle einstellen
  await s.page.goto(`${origin}/?test#/neu/motiv/flamingos`);
  await s.page.waitForSelector('.vorschau-gross canvas');
  await s.page.click('[data-n="100"]');
  await shot(s.page, '2');
  // 3 Tisch auf dem Handy
  await puzzle(s.page, 'painted-ladies', 100);
  await midGame(s.page, 0.4, 6);
  await shot(s.page, '3');
  // 6 Ablage offen mit Farbsortierung und Schalen
  await puzzle(s.page, 'stillleben-blumen', 200);
  await midGame(s.page, 0.3, 0);
  await s.page.evaluate(() => { const { table: t } = window.__bp; [3, 8, 11, 20, 26].forEach((i, k) => { t.bowl[t.tray[i]] = 1 + (k % 3); }); });
  await s.page.tap('.griff'); await s.page.waitForTimeout(400);
  await s.page.tap('[data-act=color]'); await s.page.waitForTimeout(300);
  await shot(s.page, '6');
  // 7 Linse beim Ziehen
  await puzzle(s.page, 'wapitis', 300);
  await midGame(s.page, 0.6, 0);
  const cdp = await s.ctx.newCDPSession(s.page);
  const drag = await s.page.evaluate(() => {
    const { table: t, view: { dr } } = window.__bp, k = dr.trayItems().slice(0, 4).findIndex((q) => t.cy[q] > 0), q = dr.trayItems()[k];
    return { q, from: dr.cellCenter(k), to: dr.toScreen(t.cx[q], t.cy[q]) };
  });
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', ...drag.from);
  await touch('touchMove', drag.from[0], drag.from[1] - 60); // erst hoch: seitlich blättert die Ablage
  drag.from[1] -= 60;
  for (let i = 1; i <= 12; i++) await touch('touchMove', drag.from[0] + ((drag.to[0] + 8 - drag.from[0]) * i) / 12, drag.from[1] + ((drag.to[1] + 52 - drag.from[1]) * i) / 12);
  await shot(s.page, '7');
  await touch('touchEnd');
  all.push(...s.errors); await s.ctx.close();

  // 4 Tablet quer, 300 Teile mit Drehen
  s = await open(tablet, '#/');
  await puzzle(s.page, 'wapitis', 300, { drehen: true });
  await midGame(s.page, 0.5, 10, 31);
  await shot(s.page, '4');
  // 5 Geschafft
  await puzzle(s.page, 'flamingos', 200);
  await s.page.evaluate(() => { const { table: t, view } = window.__bp; t.solveAllBut(0); view.ms = 26 * 60000 + 41000; view.finish(); });
  await s.page.waitForSelector('.ergebnis', { timeout: 5000 });
  await s.page.waitForTimeout(800);
  await shot(s.page, '5');
  all.push(...s.errors); await s.ctx.close();

  // Cover 16:9: Tisch quer
  s = await open(wide, '#/');
  await puzzle(s.page, 'rainier-herbst', 200);
  await midGame(s.page, 0.55, 9);
  await s.page.evaluate(() => document.querySelectorAll('.leiste, .hud').forEach((x) => x.setAttribute('hidden', '')));
  await shot(s.page, 'cover');
  all.push(...s.errors); await s.ctx.close();
} finally { await browser.close(); server.kill(); }

if (all.length) { console.error('Fehler auf der Seite:', all); process.exit(1); }
const foreign = [...hosts].filter((h) => h !== origin);
if (foreign.length) { console.error('Fremde Hosts:', foreign); process.exit(1); }
console.log('Anfragen nur an', origin);

// Umwandeln in WebP innerhalb der Katalog-Grenzen (CONTRIBUTING.md, Bilder)
const py = `
import sys
from PIL import Image
src, dst, maxkb, w = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
im = Image.open(src)
im = im.convert('RGBA') if (im.mode in ('RGBA', 'LA', 'P') and 'transparency' in im.info) or im.mode == 'RGBA' else im.convert('RGB')
if w and im.width != w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
for q in range(85, 30, -5):
    im.save(dst, 'WEBP', quality=q, method=6)
    import os
    if os.path.getsize(dst) <= maxkb * 1024: break
print(dst, im.size, os.path.getsize(dst) // 1024, 'KB q', q)
`;
const conv = (src, dst, kb, w = 0) => process.stdout.write(execFileSync('python3', ['-I', '-c', py, src, dst, String(kb), String(w)]).toString());
for (const n of ['1', '2', '3', '4', '5', '6', '7']) conv(`${tmp}${n}.png`, `${out}${n}.webp`, 400);
conv(`${tmp}cover.png`, `${out}cover.webp`, 300);
conv(new URL('../public/icons/icon-512.png', import.meta.url).pathname, `${out}icon-512.webp`, 100);
rmSync(tmp, { recursive: true });
for (const f of ['1', '2', '3', '4', '5', '6', '7', 'cover', 'icon-512']) statSync(`${out}${f}.webp`);
