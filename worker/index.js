// Worker von Bildpuzzelei (architektur.md, Kapitel 7): nur die Route /api/v1/diag, alles andere sind statische Dateien.
// Die Route kommt aus dem Kern: handleDiag() (truegames-core/server ab 0.6.1, docs/diagnose.md 6.1).
// Sie setzt service.name selbst und leitet per Service Binding DIAG an truegames-diag weiter.
// Für den Hash der IP-Adresse nutzt sie das Secret TG_SALT. Es liegt nur in Cloudflare, nie im Repo.
import { handleDiag } from './vendor/truegames-core/server/worker.js';

export const SERVICE = 'bildpuzzelei';

const json = (data, status) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/v1/diag') return handleDiag(request, env, { service: SERVICE });
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
