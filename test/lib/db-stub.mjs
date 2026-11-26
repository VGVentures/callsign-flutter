// A stand-in for the claude.ai Artifact runtime the review pages use: window.claude.use('db' | 'user'). Exactly the db
// calls the pages make (doc, collection, orderBy, onSnapshot, get, update, set); every write is recorded in
// window.__writes. Passed to Playwright's page.addInitScript, so it must be self-contained.
export function stub({ seed, mode }) {
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const store = new Map(Object.entries(seed ?? {}).map(([k, v]) => [k, clone(v)]));
  const writes = (window.__writes = []);
  const listeners = new Set();
  const docSnap = (path) => { const d = store.get(path); return { id: path.split('/').pop(), exists: !!d, data: () => (d ? clone(d) : undefined), metadata: { fromCache: false, hasPendingWrites: false } }; };
  const qSnap = (coll, field) => {
    const docs = [...store.keys()].filter((p) => p.split('/').length === 2 && p.startsWith(coll + '/')).map(docSnap);
    if (field) docs.sort((a, b) => (a.data()[field] ?? Infinity) - (b.data()[field] ?? Infinity));
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  };
  const notify = (path) => setTimeout(() => { for (const l of listeners) if (l.coll === path.split('/')[0]) l.next(qSnap(l.coll, l.field)); }, 0);
  const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b)) o[k] = v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], v) : v; return o; };
  const doc = (path) => ({
    id: path.split('/').pop(), path,
    get: async () => docSnap(path),
    set: async (data) => { writes.push({ op: 'set', path, data: clone(data) }); store.set(path, clone(data)); notify(path); },
    update: async (data) => {
      if (!store.has(path)) throw { code: 'invalid_argument', message: 'no such document' };
      writes.push({ op: 'update', path, data: clone(data) }); store.set(path, merge(store.get(path), clone(data))); notify(path);
    },
  });
  const query = (coll, field) => ({
    path: coll,
    orderBy: (f) => query(coll, f),
    get: async () => qSnap(coll, field),
    doc: (id) => doc(`${coll}/${id}`),
    onSnapshot(next) { const l = { coll, field, next }; listeners.add(l); setTimeout(() => next(qSnap(coll, field)), 0); return () => listeners.delete(l); },
  });
  const db = { doc, collection: (c) => query(c) };
  window.claude = { use: async (name) => (mode === 'null' ? null : name === 'db' ? db : name === 'user' ? { can: async () => true } : null) };
}
