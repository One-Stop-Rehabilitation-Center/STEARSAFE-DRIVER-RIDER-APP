// Who pays the per-trip insurance (rules: shared/trip/fees.ts).
//   POST /api/v1/driver/insurance { payAll }  the driver's choice: pay the whole trip insurance on rides they accept.
import type { Express, Request, Response } from 'express';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe } from './v1.ts';

/** The kind of ride group the rider belongs to ('family' | 'company'), or null. */
export async function groupKindFor(db: Firestore, uid: string): Promise<string | null> {
  const gid = (await db.collection('users').doc(uid).get()).data()?.groupId;
  if (!gid) return null;
  const g = (await db.collection('groups').doc(String(gid)).get()).data();
  if (!g || !Array.isArray(g.members) || !g.members.some((m: { uid?: string }) => m.uid === uid)) return null;
  return typeof g.kind === 'string' ? g.kind : null;
}

/**
 * The accepting driver pays the whole trip insurance: their pay goes down by the rider's half, and that half is
 * refunded to the rider's card. Only for rides paid by card on a split (not company- or family-group billing).
 * Returns the cents moved to the driver (0 if nothing changed). Safe to call twice: the payer flips once.
 */
export async function driverTakesInsurance(db: Firestore, jobId: string): Promise<number> {
  const ref = db.collection('jobs').doc(jobId);
  const moved = await db.runTransaction(async (tx) => {
    const job = (await tx.get(ref)).data();
    const ins = job?.insurance;
    if (!job || !ins || ins.payer !== 'split' || job.billing || !job.paymentIntentId) return 0;
    const share = Math.max(0, Math.round(Number(ins.riderCents) || 0));
    if (!share) return 0;
    tx.update(ref, {
      'insurance.payer': 'driver',
      'insurance.riderCents': 0,
      'insurance.driverCents': (Number(ins.driverCents) || 0) + share,
      'insurance.driverP3Cents': (Number(ins.driverP3Cents) || 0) + share,
      'insurance.coveredByDriverCents': share,
      driverEarningsCents: Math.max(0, (Number(job.driverEarningsCents) || 0) - share),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return share;
  });
  if (!moved) return 0;
  const job = (await ref.get()).data()!;
  try {
    await stripe('refunds', { payment_intent: job.paymentIntentId, amount: String(moved) }, `refund-insurance-${jobId}`);
    await ref.update({ refundedCents: FieldValue.increment(moved), paymentStatus: 'partially_refunded' });
  } catch (err) {
    // Retried by the same idempotency key from the cleanup job.
    await ref.update({ insuranceRefundPending: true });
    throw err;
  }
  return moved;
}

/** Cleanup job: retry refunds that failed (the idempotency key makes a repeat safe). */
export async function retryInsuranceRefunds(db: Firestore): Promise<number> {
  const snap = await db.collection('jobs').where('insuranceRefundPending', '==', true).limit(50).get();
  let done = 0;
  for (const d of snap.docs) {
    const job = d.data();
    const cents = Number(job.insurance?.coveredByDriverCents) || 0;
    if (!cents || !job.paymentIntentId) continue;
    try {
      await stripe('refunds', { payment_intent: job.paymentIntentId, amount: String(cents) }, `refund-insurance-${d.id}`);
      await d.ref.update({ insuranceRefundPending: FieldValue.delete(), refundedCents: FieldValue.increment(cents), paymentStatus: 'partially_refunded' });
      done++;
    } catch {
      // Still failing: tried again on the next cleanup run.
    }
  }
  return done;
}

export function registerInsuranceShareRoutes(app: Express) {
  app.post('/api/v1/driver/insurance', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const payAll = req.body?.payAll === true;
    await firebase()!.db.collection('users').doc(user.uid).set({ payAllInsurance: payAll }, { merge: true });
    send(res, 200, { ok: true, payAll });
  });
}
