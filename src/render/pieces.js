// Seite: lässt Netz und Teile im Worker erzeugen; ohne OffscreenCanvas im Worker auf der Seite (spiel.md, 4.1).
import { cut } from '../cut/index.js';
import { cutRange } from './cutter.js';

/** Arbeitsauflösung (spiel.md, 4.2). */
export function workScale(w, h) {
  const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
  const screen = Math.max(globalThis.innerWidth || 1024, globalThis.innerHeight || 768);
  const long = Math.max(w, h);
  let s = Math.min(1, (2.5 * screen * dpr) / long);
  if ((navigator.deviceMemory || 4) <= 2) s = Math.min(s, 1600 / long);
  return s;
}

let worker = null, seq = 0;
function canUseWorker() {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
    && typeof OffscreenCanvas.prototype.transferToImageBitmap === 'function';
}

/**
 * Erzeugt Netz und Teile.
 * @param blob Bilddatei
 * @param crop Ausschnitt { x, y, w, h } in Bildpixeln oder null
 * @param params Parameter für cut()
 * @param onProgress (fertig, gesamt) → void
 * @returns { net, pieces: Array, image: ImageBitmap (für Vorschau und Rahmen) }
 */
export async function buildPuzzle(blob, params, onProgress = () => {}, crop = null) {
  // Ausschnitt (spiel.md, 2.3): Der Schneider bekommt nur den Ausschnitt als Bild.
  const load = () => (crop ? createImageBitmap(blob, crop.x, crop.y, crop.w, crop.h) : createImageBitmap(blob));
  const image = await load();
  const scale = workScale(params.w, params.h);
  if (canUseWorker()) {
    try { return { ...(await viaWorker(load, params, scale, onProgress)), image, scale }; }
    catch (err) { console.warn('Worker fehlgeschlagen, schneide auf der Seite', err); }
  }
  return { ...(await onPage(image, params, scale, onProgress)), image, scale };
}

async function viaWorker(load, params, scale, onProgress) {
  worker ??= new Worker(new URL('./cut-worker.js', import.meta.url), { type: 'module' });
  const img = await load();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    let net = null;
    const pieces = [];
    const onMsg = (e) => {
      const m = e.data;
      if (m.id !== id) return;
      if (m.type === 'net') { net = m.net; pieces.length = net.n; onProgress(0, net.n); }
      else if (m.type === 'pieces') { let k = 0; for (const p of m.pieces) { pieces[p.i] = p; k++; } onProgress(pieces.filter(Boolean).length, net.n); }
      else if (m.type === 'done') { worker.removeEventListener('message', onMsg); resolve({ net, pieces }); }
      else if (m.type === 'error') { worker.removeEventListener('message', onMsg); reject(new Error(m.message)); }
    };
    worker.addEventListener('message', onMsg);
    worker.onerror = (e) => { worker.removeEventListener('message', onMsg); worker = null; reject(e); };
    worker.postMessage({ id, img, params, scale }, [img]);
  });
}

async function onPage(image, params, scale, onProgress) {
  const net = cut(params);
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const pieces = [];
  for (let i = 0; i < net.n; i += 20) {
    pieces.push(...cutRange(net, image, scale, make, (c) => c, i, Math.min(net.n, i + 20)));
    onProgress(pieces.length, net.n);
    await new Promise((r) => requestAnimationFrame(r));
  }
  return { net, pieces };
}

export function releasePieces(pieces) {
  for (const p of pieces || []) p?.bmp?.close?.();
}
