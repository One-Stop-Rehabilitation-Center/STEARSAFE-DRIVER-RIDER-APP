// Automatic cleanup: STEARSafe keeps only what the law and payments need, then deletes it.
// Rules: shared/privacy/retention.ts. Runs on its own at most every 6 hours, on the back of normal
// traffic (no paid scheduler needed); staff can also run it from Settings → Partner licensing.
import type { Express, Request, Response } from 'express';
import { FieldValue, type Firestore, type CollectionReference } from 'firebase-admin/firestore';
import { firebase, send, requireUser } from './v1.ts';
import { isAdminUid } from './partners.ts';
import { usageToday } from './usage.ts';
import { retryInsuranceRefunds } from './insuranceShare.ts';
import { RETENTION, TRIP_DETAIL_FIELDS, daysAgo } from '../shared/privacy/retention.ts';

const BATCH = 400;
const sevenYearsAgo = (nowMs: number) => daysAgo(nowMs, RETENTION.financialRecordYears * 365);
const EVERY_MS = 6 * 3_600_000;

async function deleteWhere(db: Firestore, coll: string, field: string, before: number): Promise<number> {
  const snap = await db.collection(coll).where(field, '<', before).limit(BATCH).get();
  for (const d of snap.docs) await d.ref.delete();
  return snap.docs.length;
}

export async function runCleanup(db: Firestore, nowMs = Date.now()): Promise<Record<string, number>> {
  const n: Record<string, number> = {};
  // 1. Finished trips: wipe messages, live location, check-in answers etc. 24 hours after the trip.
  const scrub = await db.collection('jobs').where('scrubAfterMs', '<', nowMs).limit(BATCH).get();
  for (const d of scrub.docs) {
    const wipe: Record<string, unknown> = { scrubAfterMs: FieldValue.delete(), scrubbedAtMs: nowMs };
    for (const f of TRIP_DETAIL_FIELDS) wipe[f] = FieldValue.delete();
    await d.ref.update(wipe);
  }
  n.tripDetailsWiped = scrub.docs.length;
  // 2. Trip records past the 13 months Michigan requires.
  n.tripRecordsDeleted = await deleteWhere(db, 'jobs', 'purgeAfterMs', nowMs);
  // 3. Bookings never paid for (or never approved by a group) after 24 hours.
  const unpaid = await db.collection('jobs').where('unpaidPurgeAfterMs', '<', nowMs).limit(BATCH).get();
  let unpaidDeleted = 0;
  for (const d of unpaid.docs) {
    const s = d.data().status;
    if (s === 'awaiting_payment' || s === 'awaiting_approval') { await d.ref.delete(); unpaidDeleted++; }
    else await d.ref.update({ unpaidPurgeAfterMs: FieldValue.delete() });
  }
  n.unpaidBookingsDeleted = unpaidDeleted;
  // 4. Short-lived records.
  n.quotes = await deleteWhere(db, 'quotes', 'expiresAtMs', daysAgo(nowMs, RETENTION.quoteDays));
  n.groupInvites = await deleteWhere(db, 'groupInvites', 'expiresAtMs', daysAgo(nowMs, RETENTION.inviteDaysAfterExpiry));
  n.partnerInvites = await deleteWhere(db, 'partnerInvites', 'expiresAtMs', daysAgo(nowMs, RETENTION.inviteDaysAfterExpiry));
  n.airportQueue = await deleteWhere(db, 'airportQueue', 'joinedAtMs', nowMs - 4 * 3_600_000);
  n.insuranceLeads = await deleteWhere(db, 'insuranceQuoteRequests', 'createdAtMs', daysAgo(nowMs, RETENTION.insuranceLeadDays));
  // Alert-list invites nobody accepted; people who left or were removed (their number/email is already gone).
  n.alertInvites = await deleteWhere(db, 'alertContacts', 'inviteExpiresAtMs', daysAgo(nowMs, RETENTION.inviteDaysAfterExpiry));
  n.alertContactsRemoved = (await deleteWhere(db, 'alertContacts', 'removedAtMs', daysAgo(nowMs, 30))) + (await deleteWhere(db, 'alertContacts', 'stoppedAtMs', daysAgo(nowMs, 30)));
  // Safe-way-home handoffs: 30 days after they end or expire.
  n.handoffs = (await deleteWhere(db, 'handoffs', 'endedAtMs', daysAgo(nowMs, 30))) + (await deleteWhere(db, 'handoffs', 'expiresAtMs', daysAgo(nowMs, 30)));
  n.jobSecrets = await deleteWhere(db, 'jobSecrets', 'createdAtMs', daysAgo(nowMs, 7)); // unused pickup PINs
  // Split-fare links: 30 days after they expire (only an amount and a ride id).
  n.fareSplits = await deleteWhere(db, 'fareSplits', 'expiresAtMs', daysAgo(nowMs, 30));
  // Retry trip-insurance refunds that failed when a driver chose to pay the whole fee (same idempotency key).
  n.insuranceRefunds = await retryInsuranceRefunds(db);
  n.carDriverInvites = await deleteWhere(db, 'carDriverInvites', 'expiresAtMs', nowMs); // unused family-driver invites
  // Food Safety Hub orders: unpaid after 24 h deleted; customer name and address wiped 24 h after the order ends.
  n.foodOrdersUnpaid = 0;
  for (const d of (await db.collection('foodOrders').where('unpaidPurgeAfterMs', '<', nowMs).limit(BATCH).get()).docs) {
    if (d.data().status === 'awaiting_payment') { await d.ref.delete(); n.foodOrdersUnpaid++; } else await d.ref.update({ unpaidPurgeAfterMs: FieldValue.delete() });
  }
  const foodScrub = await db.collection('foodOrders').where('scrubAfterMs', '<', nowMs).limit(BATCH).get();
  for (const d of foodScrub.docs) await d.ref.update({ pickupName: FieldValue.delete(), dropoff: FieldValue.delete(), customerUid: FieldValue.delete(), tokenHash: FieldValue.delete(), scrubAfterMs: FieldValue.delete() });
  n.foodOrdersScrubbed = foodScrub.docs.length;
  n.foodOrdersOld = await deleteWhere(db, 'foodOrders', 'createdAtMs', sevenYearsAgo(nowMs));
  n.usageCounters = await deleteWhere(db, 'usage', 'atMs', daysAgo(nowMs, 7));
  // 5. Safety records kept for insurance claims, then deleted.
  for (const c of ['sos', 'safetyReports', 'incidents']) n[c] = await deleteWhere(db, c, 'atMs', daysAgo(nowMs, RETENTION.safetyRecordDays));
  // 6. Money records (no personal data) after 7 years.
  const sevenYears = daysAgo(nowMs, RETENTION.financialRecordYears * 365);
  for (const c of ['insurancePool', 'partnerUsage', 'franchiseLedger']) n[c] = await deleteWhere(db, c, 'atMs', sevenYears);
  return n;
}

/** Keeps only recent entries in a per-user or per-vehicle history (called when a new entry is written). */
export async function pruneSub(ref: CollectionReference, field: string, keepDays: number, nowMs = Date.now()) {
  const old = await ref.where(field, '<', daysAgo(nowMs, keepDays)).limit(100).get();
  for (const d of old.docs) await d.ref.delete();
}

let lastLocalRunMs = 0;
async function maybeRun() {
  const fb = firebase();
  if (!fb || Date.now() - lastLocalRunMs < EVERY_MS) return;
  lastLocalRunMs = Date.now();
  const lock = fb.db.collection('meta').doc('cleanup');
  const go = await fb.db.runTransaction(async (tx) => {
    const last = (await tx.get(lock)).data()?.lastRunMs ?? 0;
    if (Date.now() - last < EVERY_MS) return false;
    tx.set(lock, { lastRunMs: Date.now() });
    return true;
  }).catch(() => false);
  if (!go) return;
  const result = await runCleanup(fb.db).catch((e) => ({ error: String(e) }));
  await lock.set({ lastRunMs: Date.now(), lastResult: result }).catch(() => {});
}

export function registerCleanup(app: Express) {
  // Piggy-back on normal requests: no scheduler bill.
  app.use((_req, _res, next) => { void maybeRun().catch(() => {}); next(); });

  app.post('/api/v1/admin/cleanup', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!isAdminUid(user.uid)) return send(res, 403, { error: 'Staff only.' });
    const { db } = firebase()!;
    const result = await runCleanup(db);
    await db.collection('meta').doc('cleanup').set({ lastRunMs: Date.now(), lastResult: result });
    send(res, 200, result);
  });

  app.get('/api/v1/admin/usage', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!isAdminUid(user.uid)) return send(res, 403, { error: 'Staff only.' });
    const meta = (await firebase()!.db.collection('meta').doc('cleanup').get()).data() ?? null;
    send(res, 200, { today: await usageToday(), lastCleanup: meta });
  });
}
