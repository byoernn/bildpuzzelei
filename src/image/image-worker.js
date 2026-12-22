// Worker: bereitet ein eigenes Bild vor (spiel.md, 2.2).
import { prepareImage } from './encode.js';

self.onmessage = async (e) => {
  const { id, file, maxSide } = e.data;
  try {
    const r = await prepareImage(file, {
      maxSide,
      makeCanvas: (w, h) => new OffscreenCanvas(w, h),
      toBlob: (c, type, quality) => c.convertToBlob({ type, quality }),
    });
    self.postMessage({ id, ok: true, ...r });
  } catch (err) {
    self.postMessage({ id, ok: false, code: err.code || 'decode', message: String(err.message || err) });
  }
};
