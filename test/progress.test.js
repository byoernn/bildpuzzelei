import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, emptyState, record, progressFile } from '../src/store/progress.js';

const T = '2026-12-22T15:00:00Z';
const none = { drehen: false, randVerborgen: false, gleichfoermig: false };
const all = { drehen: true, randVerborgen: true, gleichfoermig: true };

test('Erfolge: Schwellen und nur einmal freischalten', () => {
  let r = record(emptyState(), { n: 24, eigen: false, extras: none }, T);
  assert.deepEqual(r.neu, ['erstes']);
  r = record(r.state, { n: 96, eigen: true, extras: { ...none, drehen: true }, tipps: 2 }, T);
  assert.deepEqual(r.neu, ['teile_100', 'eigenes_bild', 'gedreht']);
  r = record(r.state, { n: 94, eigen: false, extras: all, tipps: 0 }, T);
  assert.deepEqual(r.neu, [], '94 Teile zählen nicht als 100');
  r = record(r.state, { n: 500, eigen: false, extras: all, tipps: 0 }, T);
  assert.deepEqual(r.neu, ['teile_300', 'teile_500', 'knifflig', 'ohne_tipp']);
  assert.deepEqual({ ...r.state, unlocked: undefined }, { geloest: 4, groesstes: 500, teile: 714, eigene: 1, unlocked: undefined });
});

test('truegames.progress v1: Regeln aus truegames-catalog/docs/progress.md', () => {
  const f = progressFile(record(emptyState(), { n: 12, eigen: false, extras: none }, T).state, T);
  assert.equal(f.v, 1);
  assert.match(f.updatedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/);
  assert.equal(f.achievements.length, ACHIEVEMENTS.length);
  assert.ok(f.achievements.length <= 200);
  const ids = new Set();
  for (const a of f.achievements) {
    assert.match(a.id, /^[a-z0-9_]{1,40}$/);
    assert.ok(!ids.has(a.id)); ids.add(a.id);
    assert.ok(a.title.de.length > 0 && a.title.de.length <= 60 && a.title.en.length <= 60);
    assert.ok(a.unlockedAt === null || a.unlockedAt === T);
  }
  assert.equal(f.achievements.filter((a) => a.unlockedAt).length, 1);
  const keys = Object.keys(f.stats);
  assert.ok(keys.length <= 10);
  for (const k of keys) {
    assert.match(k, /^[A-Za-z0-9_]{1,40}$/);
    assert.ok(Number.isInteger(f.stats[k].value));
    assert.ok(f.stats[k].label.de.length <= 60);
  }
  assert.ok(new TextEncoder().encode(JSON.stringify(f)).length <= 65536);
});
