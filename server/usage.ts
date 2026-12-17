// Counts paid Google calls per day and refuses once a limit is reached (see shared/privacy/limits.ts).
import { firebase } from './v1.ts';
import { limitFor, dayKey, fits, type LimitKind } from '../shared/privacy/limits.ts';

/** Reserves `amount` of today's allowance. Returns false (and spends nothing) if it would go over. */
export async function consume(kind: LimitKind, amount: number, scope = 'all', nowMs = Date.now()): Promise<boolean> {
  const fb = firebase();
  if (!fb) return true;
  const limit = limitFor(kind);
  const ref = fb.db.collection('usage').doc(`${kind}__${dayKey(nowMs)}__${scope}`.slice(0, 700));
  try {
    return await fb.db.runTransaction(async (tx) => {
      const used = (await tx.get(ref)).data()?.used ?? 0;
      if (!fits(used, amount, limit)) {
        if (used < limit + 1) console.warn(`[usage] daily limit reached: ${kind} (${limit})`);
        return false;
      }
      tx.set(ref, { kind, day: dayKey(nowMs), scope, used: used + amount, limit, atMs: nowMs });
      return true;
    });
  } catch {
    return true; // never block a trip because the counter itself failed
  }
}

export async function usageToday(nowMs = Date.now()) {
  const fb = firebase();
  if (!fb) return {};
  const out: Record<string, { used: number; limit: number }> = {};
  for (const kind of ['translate_free', 'translate_pass', 'maps', 'sms', 'email'] as LimitKind[]) {
    const d = (await fb.db.collection('usage').doc(`${kind}__${dayKey(nowMs)}__all`).get()).data();
    out[kind] = { used: d?.used ?? 0, limit: limitFor(kind) };
  }
  return out;
}
