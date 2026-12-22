// Worker von Bildpuzzelei (architektur.md, Kapitel 7): nur die Route /api/v1/diag, alles andere sind statische Dateien.
// Die Route folgt diagRoute in truegames-core/src/server/worker.js (docs/diagnose.md, 6.1):
// Sie setzt service.name selbst und leitet per Service Binding DIAG an truegames-diag weiter.
export const SERVICE = 'bildpuzzelei';
const LIMIT = 64 * 1024;
const SALT = 'bildpuzzelei';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Schlüssel für die Begrenzung im Collector: Hash aus Salz, Tag und IP-Adresse. Die IP-Adresse selbst verlässt den Worker nie. */
async function who(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const day = new Date().toISOString().slice(0, 10);
  return (await sha256(`${SALT}:${day}:${ip}`)).slice(0, 32);
}

export async function diagRoute(request, env) {
  if (!env.DIAG) return json({ error: 'diag_disabled' }, 404);
  if (request.method !== 'POST') return json({ error: 'method' }, 405);
  const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return json({ error: 'unsupported' }, 415);
  if (Number(request.headers.get('content-length') || 0) > LIMIT) return json({ error: 'too_large' }, 413);
  const text = await request.text();
  if (text.length > LIMIT) return json({ error: 'too_large' }, 413);
  let payload;
  try { payload = JSON.parse(text); } catch { return json({ error: 'invalid' }, 400); }
  const r = await env.DIAG.ingest(payload, { service: SERVICE, ipKey: await who(request) });
  return json(r.body, r.status);
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/v1/diag') return diagRoute(request, env);
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
