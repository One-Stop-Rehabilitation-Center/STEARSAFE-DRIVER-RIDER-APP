// Preview stand-in for Firestore, reading the in-browser demo store.
import { store, listen } from './store';
export type DocumentData = Record<string, any>;
export type Firestore = { preview: true };
type Ref = { kind: 'doc'; col: string; id: string } | { kind: 'col'; col: string; filters: [string, string, any][] };
export const getFirestore = (): Firestore => ({ preview: true });
export const doc = (_db: unknown, col: string, id: string): Ref => ({ kind: 'doc', col, id });
export const collection = (_db: unknown, col: string): Ref => ({ kind: 'col', col, filters: [] });
export const where = (f: string, op: string, v: any) => [f, op, v] as [string, string, any];
export const query = (c: Ref, ...w: [string, string, any][]): Ref => ({ ...(c as any), filters: [...((c as any).filters ?? []), ...w] });
export function onSnapshot(ref: Ref, next: (snap: any) => void, _err?: (e: Error) => void) {
  const fire = () => {
    const table = (store as any)[ref.col] ?? {};
    if (ref.kind === 'doc') {
      const d = table[ref.id];
      next({ id: ref.id, exists: () => d !== undefined, data: () => (d ? { ...d } : undefined) });
    } else {
      const docs = Object.entries(table)
        .filter(([, d]: any) => ref.filters.every(([f, , v]) => d[f] === v))
        .map(([id, d]: any) => ({ id, data: () => ({ ...d }) }));
      next({ docs, empty: docs.length === 0 });
    }
  };
  setTimeout(fire, 0);
  return listen(fire);
}
