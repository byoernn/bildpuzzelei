// E2E (spiel.md, 6.1): „Zurück“ schließt zuerst Fenster über dem Tisch, dann den Bildschirm.
// Aufruf: node test/e2e/zurueck.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const port = 8127, base = `http://localhost:${port}/?test`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));
let failed = false;
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true, locale: 'de-DE' });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}#/neu/motiv/wiesenblumen`);
  await page.waitForSelector('[data-n="24"]');
  const cdp = await ctx.newCDPSession(page);
  const at = async () => (await cdp.send('Page.getNavigationHistory')).currentIndex;
  const start = await at() - 1;
  const step = async (name, act, depth, sel) => {
    await act(); if (sel) await page.waitForSelector(sel, { timeout: 30000 }); await page.waitForTimeout(400);
    assert.equal(await at() - start, depth, name);
    console.log('ok', name);
  };
  const gone = (s) => page.waitForSelector(s, { state: 'hidden' });
  await step('Direkter Aufruf: Startseite liegt darunter', () => {}, 1);
  await page.click('[data-n="24"]');
  await step('Tisch', async () => { await page.click('[data-act=go]'); await page.waitForFunction(() => window.__bp, null, { timeout: 30000 }); }, 1);
  await step('Großes Bild', () => page.evaluate(() => window.__bp.view.showBig(true)), 2, '.gross:not([hidden])');
  await step('Zurück schließt es', async () => { await page.goBack(); await gone('.gross'); }, 1);
  await step('Menü', () => page.evaluate(() => window.__bp.view.o.onMenu()), 2, '.ueberlage');
  await step('Zurück schließt das Menü', async () => { await page.goBack(); await gone('.ueberlage'); }, 1);
  assert.equal(await page.evaluate(() => window.__bp.view.paused), false, 'Das Puzzle läuft weiter');
  await step('Aus dem Menü zu Meine Puzzle', async () => { await page.evaluate(() => window.__bp.view.o.onMenu()); await page.click('.ueberlage a[href="#/puzzle"]'); await page.waitForFunction(() => location.hash === '#/puzzle' && !document.querySelector('.ueberlage')); }, 1);
  await step('Zurück zur Startseite', () => page.goBack(), 0, 'main.start');
  assert.deepEqual(errors, []);
} catch (e) { failed = true; console.log('FEHLER', e.message); } finally { await browser.close(); server.kill(); }
process.exit(failed ? 1 : 0);
