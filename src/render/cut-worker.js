// Worker: erzeugt Netz und Teile (spiel.md, 4.1 und architektur.md 6.1).
import { cut } from '../cut/index.js';
import { cutRange } from './cutter.js';

const BATCH = 40;

self.onmessage = (e) => {
  const { id, img, params, scale } = e.data;
  try {
    const net = cut(params);
    self.postMessage({ id, type: 'net', net });
    const make = (w, h) => new OffscreenCanvas(w, h);
    const bmp = (c) => c.transferToImageBitmap();
    for (let i = 0; i < net.n; i += BATCH) {
      const pieces = cutRange(net, img, scale, make, bmp, i, Math.min(net.n, i + BATCH));
      self.postMessage({ id, type: 'pieces', pieces }, pieces.flatMap((p) => [p.bmp, p.mask.buffer]));
    }
    img.close?.();
    self.postMessage({ id, type: 'done' });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: String(err?.message || err) });
  }
};
