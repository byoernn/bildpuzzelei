// E2E (spiel.md, 1): Englisch vollständig. Alle Bildschirme mit Browsersprache Englisch dürfen keine deutschen Texte zeigen,
// auch nicht in aria-label und title. Ausnahmen: Eigennamen (Bildpuzzelei, TrueGames) und Motiv-Urheber.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = 8102, base = `http://localhost:${port}`;
const server = spawn(process.execPath, ['tools/serve.mjs'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 500));

// Typische deutsche Wörter und Zeichen; Urheber-Zeilen der Quellenliste (Eigennamen) prüft der Test nicht.
const GERMAN = /[äöüÄÖÜß]|\b(und|oder|nicht|Teile|Bild|Bilder|Puzzle einstellen|Zurück|Neues|Einstellungen|Diagnose|Tipp|Zeit|Ablage|Rahmen|Rand|Innen|Alle|Aufräumen|Schließen|gemeinfrei|Maler|Lizenz|Erfolg|Geschafft)\b/;
async function check(page, where) {
  const texts = await page.evaluate(() => {
    const out = [];
    const walk = (el) => {
      if (el.closest?.('.quellen li') || el.closest?.('#diag-band')) return;
      for (const a of ['aria-label', 'title', 'placeholder']) if (el.getAttribute?.(a)) out.push(el.getAttribute(a));
      for (const c of el.childNodes) if (c.nodeType === 3 && c.textContent.trim()) out.push(c.textContent.trim()); else if (c.nodeType === 1 && getComputedStyle(c).display !== 'none' && !c.hidden) walk(c);
    };
    walk(document.body);
    // Quellenliste: nur Lizenz und Hinweis; Titel und Urheber sind Daten aus quellen.json (Titel zweisprachig, Urheber Eigenname)
    for (const li of document.querySelectorAll('.quellen li')) { const s = li.textContent; out.push(s.slice(s.search(/Licen[cs]e/))); }
    return out;
  });
  const bad = texts.filter((s) => GERMAN.test(s.replace(/Bildpuzzelei|TrueGames/g, '')));
  assert.deepEqual(bad, [], `${where}: deutsche Texte`);
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', `${where}: lang`);
}

const browser = await chromium.launch();
try {
  for (const dev of ['Pixel 7', 'Desktop Chrome']) {
    const ctx = await browser.newContext({ ...devices[dev], locale: 'en-US' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${base}/?test#/`);
    await page.waitForSelector('main.start');
    await page.waitForTimeout(500);
    await check(page, `${dev} Start`);
    for (const hash of ['#/bild', '#/info', '#/puzzle', '#/messen']) {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForTimeout(800);
      await check(page, `${dev} ${hash}`);
    }
    await page.goto(`${base}/?test#/neu/motiv/wiesenblumen`);
    await page.waitForSelector('[data-n="24"]');
    await check(page, `${dev} Einstellen`);
    await page.click('[data-n="24"]');
    await page.click('[data-act=go]');
    await page.waitForFunction(() => window.__bp, null, { timeout: 30000 });
    await page.waitForTimeout(300);
    await check(page, `${dev} Tisch`);
    await page.click('[data-act=menu]');
    await check(page, `${dev} Menü`);
    await page.click('.ueberlage .knopf.haupt');
    await page.click('[data-act=preview]');
    await page.waitForTimeout(300);
    await check(page, `${dev} Vorschau`);
    await page.click('[data-act=gross-zu]');
    await page.evaluate(() => { const { table: T, view } = window.__bp; T.solveAllBut(0); view.finish(); });
    await page.waitForSelector('.ergebnis');
    await check(page, `${dev} Ergebnis`);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  console.log('sprache: ok');
} finally {
  await browser.close();
  server.kill();
}
