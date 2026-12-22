// E2E (spiel.md, 10): eigenes Bild mit EXIF-Drehung, Metadaten entfernt, Verkleinern, Ausschnitt,
// Mindestgröße, kaputte Datei, Ziehen auf das Fenster, Meine Bilder mit Löschen.
// Aufruf: node test/e2e/bild.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const port = 8096, base = `http://localhost:${port}/?test`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

const fx = (n) => new URL(`../fixtures/${n}`, import.meta.url).pathname;
const dbAll = (page, store) => page.evaluate((s) => new Promise((res, rej) => {
  const q = indexedDB.open('bildpuzzelei');
  q.onsuccess = () => { const r = q.result.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result.map((x) => ({ ...x, blob: undefined, thumb: undefined }))); r.onerror = rej; };
  q.onerror = rej;
}), store);

let failed = false;
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ locale: 'de-DE', viewport: { width: 1200, height: 900 } })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(`${base}#/bild`);
  await page.waitForSelector('input[data-pick]', { state: 'attached' });

  // 1. Großes JPEG mit EXIF-Drehung 6 und GPS
  await page.setInputFiles('input[data-pick] >> nth=0', fx('gross-exif.jpg'));
  await page.waitForFunction(() => location.hash.startsWith('#/neu/eigen/'), null, { timeout: 15000 });
  const [img] = await dbAll(page, 'bilder');
  assert.equal(img.w, 1365); assert.equal(img.h, 2048, 'gedreht und verkleinert');
  const check = await page.evaluate(async () => {
    const id = location.hash.split('/').pop();
    const rec = await new Promise((res) => { const q = indexedDB.open('bildpuzzelei'); q.onsuccess = () => { const r = q.result.transaction('bilder').objectStore('bilder').get(id); r.onsuccess = () => res(r.result); }; });
    const bytes = new Uint8Array(await rec.blob.arrayBuffer());
    const text = new TextDecoder('latin1').decode(bytes);
    const bmp = await createImageBitmap(rec.blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height); const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const px = g.getImageData(bmp.width - 30, 30, 1, 1).data;
    return { type: rec.blob.type, exif: text.includes('Exif') || text.includes('TestKamera'), px: [...px], thumb: rec.thumb.size };
  });
  assert.equal(check.type, 'image/webp');
  assert.equal(check.exif, false, 'Metadaten entfernt');
  assert.ok(check.px[0] > 200 && check.px[1] < 60, `rote Ecke oben rechts nach Drehung: ${check.px}`);
  assert.ok(check.thumb < 40000);

  // 2. Ausschnitt: Ecke ziehen ändert die echte Teilezahl sofort; 1:1 ergibt quadratischen Ausschnitt
  await page.waitForSelector('.vorschau-gross canvas');
  await page.click('[data-n="100"]');
  const before = await page.textContent('.echt');
  const box = await page.locator('.vorschau-gross canvas').boundingBox();
  await page.mouse.move(box.x + box.width - 3, box.y + box.height - 3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45, { steps: 8 });
  const during = await page.textContent('.echt');
  await page.mouse.up();
  assert.notEqual(during, before, 'Teilezahl ändert sich beim Ziehen');
  await page.click('[data-aspect="1:1"]');
  await page.click('[data-act=go]');
  await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
  const rec = await page.evaluate(() => window.__bp.rec);
  assert.ok(rec.ausschnitt && rec.w === rec.h && rec.ausschnitt.w === rec.w, `Ausschnitt quadratisch: ${JSON.stringify(rec.ausschnitt)}`);
  assert.deepEqual(rec.bild, { eigen: img.id });

  // 3. Zu kleines Bild und kaputte Datei
  await page.goto(`${base}#/bild`);
  await page.setInputFiles('input[data-pick] >> nth=0', fx('klein.png'));
  await page.waitForSelector('.toast');
  assert.match(await page.textContent('.toast'), /zu klein/);
  await page.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove()));
  await page.setInputFiles('input[data-pick] >> nth=0', fx('kaputt.heic'));
  await page.waitForSelector('.toast');
  assert.match(await page.textContent('.toast'), /nicht öffnen|keine Bilddatei/);

  // 4. Bild auf das Fenster ziehen
  await page.evaluate(async () => {
    const b = await (await fetch('/test/fixtures/gross-exif.jpg')).blob();
    const dt = new DataTransfer();
    dt.items.add(new File([b], 'foto.jpg', { type: 'image/jpeg' }));
    document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  });
  await page.waitForFunction(() => location.hash.startsWith('#/neu/eigen/'), null, { timeout: 15000 });
  assert.equal((await dbAll(page, 'bilder')).length, 2);

  // 5. Meine Bilder: Löschen entfernt Bild und Puzzle
  await page.goto(`${base}#/bilder`);
  await page.waitForSelector('[data-del]');
  assert.equal(await page.locator('[data-del]').count(), 2);
  await page.click(`[data-del="${img.id}"]`);
  await page.waitForFunction(() => document.querySelectorAll('[data-del]').length === 1);
  assert.equal((await dbAll(page, 'puzzle')).filter((p) => p.bild.eigen === img.id).length, 0);
  assert.deepEqual(errors, []);
  console.log('bild: ok');
} catch (e) { console.error(e); failed = true; }
finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
