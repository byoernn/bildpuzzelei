// Stellt die Dateien für GitHub Pages in _site zusammen: nur was das Spiel braucht (architektur.md, 7).
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { swSource } from './sw-build.mjs';

const out = new URL('../_site/', import.meta.url);
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const p of ['index.html', 'manifest.webmanifest', 'src', 'public', 'lab']) cpSync(new URL(`../${p}`, import.meta.url), new URL(p, out), { recursive: true });
writeFileSync(new URL('sw.js', out), swSource());
writeFileSync(new URL('.nojekyll', out), ''); // GitHub Pages: Dateien unverändert ausliefern
// Cloudflare Workers Static Assets: echte HTTP-Header (architektur.md, 8.1)
const CSP = "default-src 'self'; img-src 'self' blob: data:; worker-src 'self' blob:; style-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
writeFileSync(new URL('_headers', out), `/*
  Content-Security-Policy: ${CSP}
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  X-Content-Type-Options: nosniff
/sw.js
  Cache-Control: no-cache
/lab/*
  Content-Security-Policy: ${CSP.replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")}
`);
console.log('_site fertig');
