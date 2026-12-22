import { test } from 'node:test';
import assert from 'node:assert/strict';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { readFileSync, readdirSync } from 'node:fs';

test('Deutsch und Englisch haben dieselben Schlüssel (spiel.md, 10)', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(de).sort());
  for (const [k, v] of Object.entries(de)) {
    const vars = (s) => (s.match(/\{\w+\}/g) || []).sort();
    assert.deepEqual(vars(en[k]), vars(v), `Platzhalter in ${k}`);
  }
});

test('Jeder im Code genutzte Schlüssel existiert', () => {
  const used = new Set();
  for (const f of readdirSync('src/ui')) {
    if (!f.endsWith('.js')) continue;
    for (const m of readFileSync(`src/ui/${f}`, 'utf8').matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
  }
  for (const k of used) assert.ok(k in de, `Schlüssel fehlt: ${k}`);
});
