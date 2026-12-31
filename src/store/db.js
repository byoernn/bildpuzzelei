// IndexedDB `bildpuzzelei` (spiel.md, 7.1). Fällt auf einen Speicher im Arbeitsspeicher zurück.
const NAME = 'bildpuzzelei', VERSION = 1;
let dbp = null;
const memory = { bilder: new Map(), puzzle: new Map() };
export let persistent = true;

function open() {
  dbp ??= new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(NAME, VERSION); } catch { persistent = false; resolve(null); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('bilder')) db.createObjectStore('bilder', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('puzzle')) db.createObjectStore('puzzle', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { persistent = false; resolve(null); };
  });
  return dbp;
}

function run(store, mode, fn) {
  return open().then((db) => {
    if (!db) return fn(null, memory[store]);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(store, mode);
      const r = fn(tx.objectStore(store));
      if (mode === 'readwrite') tx.commit?.(); // Sonst bricht der Browser das Schreiben ab, wenn die Seite gleich danach schließt
      tx.oncomplete = () => resolve(r?.result);
      tx.onerror = () => reject(tx.error);
      // Abbruch ohne Fehler der Anfrage, etwa wenn beim Abschluss der Speicher voll ist: meldet nur `abort`
      tx.onabort = () => reject(tx.error || new DOMException('Transaktion abgebrochen', 'AbortError'));
    });
  });
}

export const db = {
  get: (store, id) => run(store, 'readonly', (s, m) => (s ? s.get(id) : { result: m.get(id) })).then((r) => r?.result ?? r),
  put: (store, value) => run(store, 'readwrite', (s, m) => (s ? s.put(value) : (m.set(value.id, value), null))),
  delete: (store, id) => (marks.clear(id), run(store, 'readwrite', (s, m) => (s ? s.delete(id) : (m.delete(id), null)))),
  all: (store) => run(store, 'readonly', (s, m) => (s ? s.getAll() : { result: [...m.values()] })).then((r) => r?.result ?? r ?? []),
  async clear() {
    const d = await open();
    memory.bilder.clear(); memory.puzzle.clear(); marks.clear();
    if (d) { d.close(); dbp = null; await new Promise((r) => { const q = indexedDB.deleteDatabase(NAME); q.onsuccess = q.onerror = q.onblocked = () => r(); }); }
  },
};

// Zwei Fenster mit demselben Puzzle (Muster aus Seelenriss): Vor jedem Schreiben setzt ein Fenster eine neue Marke in localStorage.
// Steht dort eine fremde, hat ein anderes Fenster gespeichert. Die Marke steht nicht in IndexedDB: Beim Schließen käme die Antwort zu spät.
const MARK = 'bp.v1.marke.';
export const marks = {
  read(id) { try { return localStorage.getItem(MARK + id); } catch { return null; } },
  set(id) { const m = newId(); try { localStorage.setItem(MARK + id, m); return m; } catch { return this.read(id); } },
  /** Ohne id: alle */
  clear(id) { try { for (const k of Object.keys(localStorage)) if (id ? k === MARK + id : k.startsWith(MARK)) localStorage.removeItem(k); } catch { /* egal */ } },
};

export function newId() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}
