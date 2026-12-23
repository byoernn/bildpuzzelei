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
  delete: (store, id) => run(store, 'readwrite', (s, m) => (s ? s.delete(id) : (m.delete(id), null))),
  all: (store) => run(store, 'readonly', (s, m) => (s ? s.getAll() : { result: [...m.values()] })).then((r) => r?.result ?? r ?? []),
  async clear() {
    const d = await open();
    memory.bilder.clear(); memory.puzzle.clear();
    if (d) { d.close(); dbp = null; await new Promise((r) => { const q = indexedDB.deleteDatabase(NAME); q.onsuccess = q.onerror = q.onblocked = () => r(); }); }
  },
};

export function newId() {
  const a = new Uint8Array(9);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}
