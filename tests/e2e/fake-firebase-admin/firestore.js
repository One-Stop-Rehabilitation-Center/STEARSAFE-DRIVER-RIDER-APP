// Minimal in-memory Firestore for route tests.
const store = new Map(); // path -> data
let auto = 0;
const clone = (o) => (o === undefined ? undefined : structuredClone(o));
const TS = (ms) => ({ __ts: ms });
function revive(v) {
  if (v && typeof v === 'object') {
    if ('__ts' in v) return { toMillis: () => v.__ts };
    if (Array.isArray(v)) return v.map(revive);
    const o = {}; for (const k in v) o[k] = revive(v[k]); return o;
  }
  return v;
}
function resolve(v) {
  if (v && v.__serverTs) return TS(Date.now());
  if (v && v.__inc !== undefined) return v;
  if (v && typeof v === 'object' && !Array.isArray(v)) { const o = {}; for (const k in v) o[k] = resolve(v[k]); return o; }
  return v;
}
function merge(a, b) { const o = { ...(a || {}) }; for (const k in b) { const bv = b[k]; if (bv && bv.__inc !== undefined) { o[k] = (Number(o[k]) || 0) + bv.__inc; continue; } o[k] = bv && typeof bv === 'object' && !Array.isArray(bv) && !('__ts' in bv) && o[k] && typeof o[k] === 'object' ? merge(o[k], bv) : bv; } return o; }
// update() with "a.b" field paths sets nested fields, like Firestore.
function applyPaths(doc, data) {
  const o = structuredClone(doc || {});
  for (const k in data) {
    const parts = k.split('.'); let cur = o;
    for (let i = 0; i < parts.length - 1; i++) { cur[parts[i]] = cur[parts[i]] && typeof cur[parts[i]] === 'object' ? cur[parts[i]] : {}; cur = cur[parts[i]]; }
    const last = parts[parts.length - 1]; const v = data[k];
    if (v && v.__inc !== undefined) cur[last] = (Number(cur[last]) || 0) + v.__inc; else if (v === undefined) delete cur[last]; else cur[last] = v;
  }
  return o;
}
class Doc {
  constructor(path) { this.path = path; this.id = path.split('/').pop(); }
  collection(n) { return new Coll(this.path + '/' + n); }
  async get() { const d = store.get(this.path); return { exists: d !== undefined, id: this.id, ref: this, data: () => revive(clone(d)) }; }
  async set(data, opts) { const r = resolve(data); store.set(this.path, opts?.merge ? merge(store.get(this.path), r) : r); }
  async update(data) { if (!store.has(this.path)) throw new Error('no doc ' + this.path); store.set(this.path, applyPaths(store.get(this.path), resolve(data))); }
  async delete() { store.delete(this.path); }
}
class Query {
  constructor(path, filters = [], lim, order) { this.path = path; this.filters = filters; this.lim = lim; this.order = order; }
  where(f, op, v) { return new Query(this.path, [...this.filters, [f, op, v]], this.lim, this.order); }
  limit(n) { return new Query(this.path, this.filters, n, this.order); }
  orderBy(f, dir = 'asc') { return new Query(this.path, this.filters, this.lim, [f, dir]); }
  async get() {
    const docs = [];
    for (const [p, d] of store) {
      const rest = p.slice(this.path.length + 1);
      if (!p.startsWith(this.path + '/') || rest.includes('/')) continue;
      const ok = this.filters.every(([f, op, v]) => { const x = f.split('.').reduce((o, k) => (o == null ? undefined : o[k]), d); return op === '==' ? x === v : op === '>=' ? x >= v : op === '>' ? x > v : op === '<' ? x < v : op === 'in' ? Array.isArray(v) && v.includes(x) : false; });
      if (ok) { const ref = new Doc(p); docs.push({ id: ref.id, ref, data: () => revive(clone(d)) }); }
    }
    if (this.order) { const [f, dir] = this.order; docs.sort((a, b) => { const x = a.data()[f], y = b.data()[f]; return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'desc' ? -1 : 1); }); }
    const out = this.lim ? docs.slice(0, this.lim) : docs;
    return { empty: out.length === 0, docs: out };
  }
}
class Coll extends Query {
  doc(id) { return new Doc(this.path + '/' + (id ?? 'auto' + ++auto)); }
  async add(data) { const d = this.doc(); await d.set(data); return d; }
}
export const FieldValue = { serverTimestamp: () => ({ __serverTs: true }), delete: () => undefined, increment: (n) => ({ __inc: n }) };
const db = {
  collection: (n) => new Coll(n),
  runTransaction: async (fn) => fn({ get: (r) => r.get(), update: (r, d) => r.update(d), set: (r, d, o) => r.set(d, o) }),
  _store: store,
};
export const getFirestore = () => db;
