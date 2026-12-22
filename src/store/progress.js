// Erfolge und Zahlen (spiel.md, 7.5). Eigener Speicher: localStorage 'bp.v1.erfolge'.
// Kopie für die TrueGames-App: localStorage 'truegames.progress' im Format v1.
const KEY = 'bp.v1.erfolge';
const EXTRAS = ['drehen', 'randVerborgen', 'gleichfoermig'];

// „100 Teile“ gilt ab 95 echten Teilen: Die Rasterabbildung weicht leicht ab (spiel.md, 3.3).
const atLeast = (n, k) => n >= Math.round(k * 0.95);

/** Reihenfolge und ids nie ändern: Die App zählt eine neue id als neuen Erfolg. */
export const ACHIEVEMENTS = [
  { id: 'erstes', de: 'Löse dein erstes Puzzle', en: 'Solve your first puzzle', test: () => true },
  { id: 'teile_100', de: 'Löse ein Puzzle mit 100 Teilen', en: 'Solve a 100-piece puzzle', test: (p) => atLeast(p.n, 100) },
  { id: 'teile_300', de: 'Löse ein Puzzle mit 300 Teilen', en: 'Solve a 300-piece puzzle', test: (p) => atLeast(p.n, 300) },
  { id: 'teile_500', de: 'Löse ein Puzzle mit 500 Teilen', en: 'Solve a 500-piece puzzle', test: (p) => atLeast(p.n, 500) },
  { id: 'eigenes_bild', de: 'Löse ein Puzzle aus eigenem Bild', en: 'Solve a puzzle from your own picture', test: (p) => p.eigen },
  { id: 'gedreht', de: 'Löse 100 Teile mit Drehen', en: 'Solve 100 pieces with rotation', test: (p) => p.extras.drehen && atLeast(p.n, 100) },
  { id: 'knifflig', de: 'Löse ein kniffliges Puzzle mit 100 Teilen', en: 'Solve a tricky 100-piece puzzle', test: (p) => EXTRAS.every((k) => p.extras[k]) && atLeast(p.n, 100) },
  { id: 'ohne_tipp', de: 'Löse 100 Teile ohne Tipp', en: 'Solve 100 pieces without a hint', test: (p) => !p.tipps && atLeast(p.n, 100) },
];

const STATS = [
  ['geloest', 'Gelöste Puzzle', 'Puzzles solved'],
  ['groesstes', 'Größtes Puzzle', 'Largest puzzle'],
  ['teile', 'Teile gesamt', 'Pieces total'],
  ['eigene', 'Eigene Bilder gelöst', 'Own pictures solved'],
];

export function emptyState() {
  return { geloest: 0, groesstes: 0, teile: 0, eigene: 0, unlocked: {} };
}

/**
 * Trägt ein gelöstes Puzzle ein. Reine Funktion.
 * @param p { n, eigen, extras, tipps }
 * @returns { state, neu } neu = ids der neu freigeschalteten Erfolge
 */
export function record(state, p, now) {
  const s = { ...state, unlocked: { ...state.unlocked } };
  s.geloest += 1;
  s.groesstes = Math.max(s.groesstes, p.n);
  s.teile += p.n;
  if (p.eigen) s.eigene += 1;
  const neu = [];
  for (const a of ACHIEVEMENTS) if (!s.unlocked[a.id] && a.test(p)) { s.unlocked[a.id] = now; neu.push(a.id); }
  return { state: s, neu };
}

/** Datei für die App: alle Erfolge von Anfang an, gesperrte mit unlockedAt null. */
export function progressFile(state, now) {
  return {
    v: 1,
    updatedAt: now,
    achievements: ACHIEVEMENTS.map((a) => ({ id: a.id, title: { de: a.de, en: a.en }, unlockedAt: state.unlocked[a.id] ?? null })),
    stats: Object.fromEntries(STATS.map(([k, de, en]) => [k, { label: { de, en }, value: state[k] }])),
  };
}

export function loadState() {
  try { return { ...emptyState(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return emptyState(); }
}

function write(state) {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    localStorage.setItem('truegames.progress', JSON.stringify(progressFile(state, now)));
  } catch { /* privates Fenster: kein Fortschritt */ }
}

/** Beim Start: Datei für die App schreiben, falls sie fehlt (damit die App „0 von 7“ zeigt). */
export function ensureProgress() {
  try { if (localStorage.getItem('truegames.progress')) return; } catch { return; }
  write(loadState());
}

/** Ein Puzzle ist gelöst. Gibt die neuen Erfolge zurück. */
export function solved(p) {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const r = record(loadState(), p, now);
  write(r.state);
  return r.neu.map((id) => ACHIEVEMENTS.find((a) => a.id === id));
}

export function clearProgress() {
  try { localStorage.removeItem(KEY); localStorage.removeItem('truegames.progress'); } catch { /* egal */ }
}
