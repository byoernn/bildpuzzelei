import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const DIR = 'public/motive';
const LIZENZEN = ['CC0-1.0', 'PDM-1.0', 'eigen', 'gemeinfrei'];
const THEMEN = ['landschaft', 'tiere', 'stadt', 'kunst'];

test('Startmotive: Quellenliste vollständig, Lizenzen erlaubt (spiel.md, 8.3)', () => {
  const list = JSON.parse(readFileSync(`${DIR}/quellen.json`, 'utf8'));
  const ids = new Set(list.map((e) => e.id));
  assert.equal(ids.size, list.length, 'ids eindeutig');
  for (const e of list) {
    assert.ok(LIZENZEN.includes(e.lizenz), `${e.id}: Lizenz ${e.lizenz}`);
    if (e.lizenz === 'gemeinfrei') assert.ok(e.hinweis, `${e.id}: hinweis fehlt`);
    assert.ok(THEMEN.includes(e.thema), `${e.id}: Thema ${e.thema}`);
    assert.ok(e.titel?.de && e.titel?.en && e.urheber && e.abgerufen, `${e.id}: Felder fehlen`);
    assert.match(e.quelle, /^https:\/\//);
    assert.ok(statSync(`${DIR}/${e.id}.webp`).size <= 400 * 1024, `${e.id}: zu groß`);
    assert.ok(statSync(`${DIR}/${e.id}.thumb.webp`).size <= 30 * 1024, `${e.id}: Vorschau zu groß`);
  }
  for (const f of readdirSync(DIR).filter((f) => f !== 'quellen.json'))
    assert.ok(ids.has(f.replace(/(\.thumb)?\.webp$/, '')), `${f} ohne Eintrag`);
});
