// Update nur mit passenden Dateien (truegames-core/docs/versionen.md): Der Service Worker übernimmt eine Version nur,
// wenn jede Datei zu ihrem Fingerabdruck passt. Läuft ohne Browser in einer nachgebauten Umgebung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { stamp } from '../tools/sw-hashes.mjs';

const NEW = { 'index.html': '<p>neu</p>', 'app.js': 'neu' };
const source = readFileSync(new URL('../sw.js', import.meta.url), 'utf8')
  .replace(/const FILES = (\[[\s\S]*?\]|__FILES__);/, "const FILES = ['./', 'app.js'];");
const sw = stamp(source, (f) => NEW[f]);

/** Installiert sw.js. serve(datei, abruf) liefert den Text, den der Server gerade ausgibt. */
async function install(serve) {
  const on = {}, stored = {}, asked = {};
  let skipped = false, done;
  const self = { addEventListener: (n, f) => { on[n] = f; }, skipWaiting: () => { skipped = true; }, location: new URL('https://spiel.test/sw.js'), registration: { scope: 'https://spiel.test/' } };
  vm.runInNewContext(sw, {
    self, location: self.location, crypto, Uint8Array, URL, setTimeout: (f) => setImmediate(f),
    caches: { open: async () => ({ put: async (k, r) => { stored[k] = await r.text(); } }) },
    Request: class { constructor(url, o) { this.url = String(url); this.cache = o?.cache; } },
    fetch: async (q) => {
      assert.equal(q.cache, 'reload', 'am Browser-Cache vorbei');
      asked[q.url] = (asked[q.url] ?? 0) + 1;
      return new Response(serve(q.url === './' ? 'index.html' : q.url, asked[q.url]));
    },
  });
  on.install({ waitUntil: (p) => { done = p; } });
  const error = await done.then(() => null, (e) => e);
  return { error, stored, asked, skipped };
}

test('Update: Alle Dateien passen, die Version wird gespeichert', async () => {
  const r = await install((f) => NEW[f]);
  assert.equal(r.error, null);
  assert.deepEqual(r.stored, { './': NEW['index.html'], 'app.js': 'neu' });
  assert.equal(r.skipped, false);
});

test('Update: Bei gemischten Dateien bleibt die bisherige Version', async () => {
  const r = await install((f) => (f === 'app.js' ? 'alt' : NEW[f]));
  assert.match(String(r.error), /app\.js/);
  assert.equal(r.asked['app.js'], 3);
  assert.deepEqual(r.stored, {});
  assert.equal(r.skipped, false);
});

test('Update: Die neue Fassung kommt beim zweiten Versuch an', async () => {
  const r = await install((f, n) => (f === 'app.js' && n === 1 ? 'alt' : NEW[f]));
  assert.equal(r.error, null);
  assert.equal(r.stored['app.js'], 'neu');
});
