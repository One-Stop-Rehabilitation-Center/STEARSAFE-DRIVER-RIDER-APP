// In-browser demo database for the preview (stands in for Firestore). Nothing leaves the page.
type Doc = Record<string, any>;
const listeners = new Set<() => void>();
export const store: { users: Record<string, Doc>; jobs: Record<string, Doc>; vehicles: Record<string, Doc> } = { users: {}, jobs: {}, vehicles: {} };
export const ts = (ms: number) => ({ toMillis: () => ms });
export function changed() {
  for (const l of [...listeners]) l();
}
export function listen(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
