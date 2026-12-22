// Einstellungen pro Gerät in localStorage (spiel.md, 7.3). Jeder Zugriff in try/catch.
const KEY = 'bp.v1.settings';
let cache = null;

export const settings = {
  get() {
    if (cache) return cache;
    try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { cache = {}; }
    return cache;
  },
  set(patch) {
    cache = { ...this.get(), ...patch };
    try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* privates Fenster: nur im Speicher */ }
  },
  clear() { cache = {}; try { localStorage.removeItem(KEY); } catch { /* egal */ } },
};
