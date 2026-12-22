import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';

const diagRoute = (req, env) => worker.fetch(req, env);

const post = (body, headers = { 'content-type': 'application/json' }) =>
  new Request('https://bildpuzzelei.byoernn.workers.dev/api/v1/diag', { method: 'POST', headers, body });

test('Diagnose: leitet an DIAG weiter und setzt service selbst', async () => {
  const calls = [];
  const env = { DIAG: { ingest: async (p, o) => { calls.push([p, o]); return { status: 200, body: { run: 'ABCDEFGHJK', accepted: 1, rejected: 0 } }; } } };
  const r = await diagRoute(post(JSON.stringify({ resourceLogs: [] }), { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' }), env);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { run: 'ABCDEFGHJK', accepted: 1, rejected: 0 });
  assert.equal(calls[0][1].service, 'bildpuzzelei');
  assert.match(calls[0][1].ipKey, /^[0-9a-f]{32}$/);
  assert.ok(!JSON.stringify(calls).includes('203.0.113.7'), 'IP-Adresse geht nicht weiter');
  // Mit Secret TG_SALT ändert sich der Hash
  await diagRoute(post('{}', { 'content-type': 'application/json', 'CF-Connecting-IP': '203.0.113.7' }), { ...env, TG_SALT: 'geheim' });
  assert.notEqual(calls[1][1].ipKey, calls[0][1].ipKey);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('Diagnose: Fehlerfälle', async () => {
  const env = { DIAG: { ingest: async () => assert.fail('nicht aufrufen') } };
  assert.equal((await diagRoute(post('{}'), {})).status, 404);
  assert.equal((await diagRoute(new Request('https://x/api/v1/diag'), env)).status, 405);
  assert.equal((await diagRoute(post('{}', { 'content-type': 'text/plain' }), env)).status, 415);
  assert.equal((await diagRoute(post('x'.repeat(70000)), env)).status, 413);
  assert.equal((await diagRoute(post('{kaputt'), env)).status, 400);
});

test('Worker: andere /api-Pfade 404, Rest an ASSETS', async () => {
  const env = { ASSETS: { fetch: async () => new Response('datei') } };
  assert.equal((await worker.fetch(new Request('https://x/api/v1/games'), env)).status, 404);
  assert.equal(await (await worker.fetch(new Request('https://x/index.html'), env)).text(), 'datei');
});
