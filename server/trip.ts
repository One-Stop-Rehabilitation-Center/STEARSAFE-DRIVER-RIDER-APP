// Trip extras: messages, rating, tipping, driver photo. See shared/trip/extras.ts.
import type { Express, Request, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe, stripeGet } from './v1.ts';
import { translateText, userLanguage } from './language.ts';
import { sendAlert } from './notify.ts';
import {
  MESSAGE_STATUSES,
  messagesOpen,
  cleanReport,
  REPORT_WINDOW_MS,
  LOST_ITEM_MESSAGES_MS,
  appendMessage,
  cleanMessage,
  validateRating,
  needsSafetyReview,
  validateTip,
  validatePhoto,
  TIP_WINDOW_MS,
  RATE_WINDOW_MS,
} from '../shared/trip/extras.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const lastMessageAt = new Map<string, number>();

/** Sends the driver their tip (100% of it). Safe to call more than once. */
export async function payTipForJob(jobId: string): Promise<'paid' | 'waiting_for_setup' | 'failed' | 'not_due'> {
  const { db } = firebase()!;
  const ref = db.collection('jobs').doc(jobId);
  const job = (await ref.get()).data();
  const tip = job?.tip;
  if (!job || !tip || tip.status !== 'paid' || !job.driverId) return 'not_due';
  if (tip.payout?.status === 'paid') return 'paid';
  const driver = (await db.collection('users').doc(job.driverId).get()).data() ?? {};
  if (!driver.stripeAccountId || driver.payoutsEnabled !== true) {
    await ref.update({ 'tip.payout': { status: 'waiting_for_setup' } });
    return 'waiting_for_setup';
  }
  try {
    const form: Record<string, string> = {
      amount: String(tip.cents),
      currency: 'usd',
      destination: String(driver.stripeAccountId),
      transfer_group: `job_${jobId}`,
      'metadata[jobId]': jobId,
      'metadata[kind]': 'tip',
    };
    if (tip.paymentIntentId) {
      const pi = await stripeGet(`payment_intents/${encodeURIComponent(tip.paymentIntentId)}`);
      if (pi.latest_charge) form.source_transaction = String(pi.latest_charge);
    }
    const t = await stripe('transfers', form, `transfer-tip-${jobId}`);
    await ref.update({ 'tip.payout': { status: 'paid', transferId: t.id, paidAtMs: Date.now() } });
    return 'paid';
  } catch (e) {
    await ref.update({ 'tip.payout': { status: 'failed', error: String((e as Error).message).slice(0, 200) } });
    return 'failed';
  }
}

/** Pays a cancellation or no-show fee to the driver (all of it). */
export async function payCancelFeeForJob(jobId: string): Promise<'paid' | 'waiting_for_setup' | 'failed' | 'not_due'> {
  const { db } = firebase()!;
  const ref = db.collection('jobs').doc(jobId);
  const job = (await ref.get()).data();
  const c = job?.cancellation;
  if (!job || !c || !(c.feeCents > 0) || !job.driverId || job.status !== 'cancelled') return 'not_due';
  if (c.payout?.status === 'paid') return 'paid';
  const driver = (await db.collection('users').doc(job.driverId).get()).data() ?? {};
  if (!driver.stripeAccountId || driver.payoutsEnabled !== true) {
    await ref.update({ 'cancellation.payout': { status: 'waiting_for_setup' } });
    return 'waiting_for_setup';
  }
  try {
    const form: Record<string, string> = {
      amount: String(c.feeCents),
      currency: 'usd',
      destination: String(driver.stripeAccountId),
      transfer_group: `job_${jobId}`,
      'metadata[jobId]': jobId,
      'metadata[kind]': 'cancellation_fee',
    };
    if (job.paymentIntentId) {
      const pi = await stripeGet(`payment_intents/${encodeURIComponent(job.paymentIntentId)}`);
      if (pi.latest_charge) form.source_transaction = String(pi.latest_charge);
    }
    const t = await stripe('transfers', form, `transfer-cancel-${jobId}`);
    await ref.update({ 'cancellation.payout': { status: 'paid', transferId: t.id, paidAtMs: Date.now() } });
    return 'paid';
  } catch (e) {
    await ref.update({ 'cancellation.payout': { status: 'failed', error: String((e as Error).message).slice(0, 200) } });
    return 'failed';
  }
}

/** Called by the Stripe webhook when a tip checkout is paid. */
export async function recordPaidTip(jobId: string, cents: number, paymentIntentId: string): Promise<void> {
  const { db } = firebase()!;
  const ref = db.collection('jobs').doc(jobId);
  const done = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const j = snap.data();
    if (!j || j.tip?.status === 'paid') return false;
    tx.update(ref, {
      tip: { cents, status: 'paid', paymentIntentId, paidAtMs: Date.now() },
      // Patent claim 3: tips are gross receipts on Schedule C line 1.
      'tax.tipsCents': cents,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return true;
  });
  if (done) await payTipForJob(jobId).catch(() => {});
}

export function registerTripRoutes(app: Express) {
  // Report a problem after a trip (rider or driver, within 30 days). Lost items reopen messages for 72 hours
  // and tell the other person; safety and driving reports go to the STEARSafe safety team.
  app.post('/api/v1/jobs/:id/report', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job) return send(res, 404, { error: 'Trip not found.' });
    const from = job.riderId === user.uid ? 'rider' : job.driverId === user.uid ? 'driver' : null;
    if (!from) return send(res, 403, { error: 'This is not your trip.' });
    const ended = Number(job.completedAtMs ?? job.cancelledAtMs ?? job.updatedAtMs ?? 0);
    if (!['completed', 'cancelled'].includes(job.status) || Date.now() - ended > REPORT_WINDOW_MS) return send(res, 409, { error: 'You can report a problem up to 30 days after a trip ends.' });
    const r = cleanReport(req.body);
    if ('error' in r) return send(res, 400, r);
    const other = from === 'rider' ? job.driverId : job.riderId;
    await db.collection('safetyReports').add({ jobId: ref.id, uid: user.uid, from, otherUid: other ?? null, kind: `report_${r.kind}`, note: r.note, atMs: Date.now() });
    if (r.kind === 'lost_item' && other) {
      await ref.update({ lostItemUntilMs: Date.now() + LOST_ITEM_MESSAGES_MS });
      await sendAlert([{ msg: { title: 'Lost item on a STEARSafe trip', body: `Your ${from === 'rider' ? 'rider' : 'driver'} may have left something: "${r.note.slice(0, 120)}". Open the trip to message them (72 hours).`, sms: '' }, to: [{ uid: other }] }], { urgent: false, vehicleId: `job-${ref.id}`, kind: 'lost_item' });
    }
    send(res, 201, { ok: true, messagesOpenHours: r.kind === 'lost_item' ? 72 : 0 });
  });

  // Rider ⇄ driver trip messages (no phone numbers are ever shared).
  app.post('/api/v1/jobs/:id/message', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job) return send(res, 404, { error: 'Job not found.' });
    const from = job.riderId === user.uid ? 'rider' : job.driverId === user.uid ? 'driver' : null;
    if (!from) return send(res, 403, { error: 'This is not your trip.' });
    if (!messagesOpen(job as { status: string; lostItemUntilMs?: number })) return send(res, 409, { error: 'Messages are open from pickup until drop-off (or 72 hours after a lost-item report).' });
    const text = cleanMessage(req.body?.text);
    if (!text) return send(res, 400, { error: 'Type a message.' });
    const key = `${ref.id}:${user.uid}`;
    if (Date.now() - (lastMessageAt.get(key) ?? 0) < 1500) return send(res, 429, { error: 'One moment, please.' });
    lastMessageAt.set(key, Date.now());
    // Free automatic translation so rider and driver can each read in their own language.
    const [mine, theirs] = await Promise.all([userLanguage(user.uid), userLanguage(from === 'rider' ? job.driverId : job.riderId)]);
    const msg: Record<string, unknown> = { from, text, atMs: Date.now(), lang: mine };
    if (theirs !== mine) {
      const t = await translateText(text, theirs, mine);
      if (t) msg.translated = { lang: theirs, text: t.slice(0, 600) };
    }
    await ref.update({ messages: appendMessage(job.messages, msg as any), updatedAt: FieldValue.serverTimestamp() });
    send(res, 201, { ok: true, text, translated: msg.translated ?? null });
  });

  // Rider rates the driver once, within 30 days.
  app.post('/api/v1/jobs/:id/rate', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const r = validateRating(req.body);
    if ('error' in r) return send(res, 400, r);
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const job = snap.data();
        if (!job) throw Object.assign(new Error('Job not found.'), { code: 404 });
        if (job.riderId !== user.uid) throw Object.assign(new Error('Only the rider can rate this trip.'), { code: 403 });
        if (job.status !== 'completed' || !job.driverId) throw Object.assign(new Error('You can rate after the trip is complete.'), { code: 409 });
        if (job.rating) throw Object.assign(new Error('You already rated this trip.'), { code: 409 });
        if (Date.now() - (job.completedAtMs ?? 0) > RATE_WINDOW_MS) throw Object.assign(new Error('Ratings close 30 days after the trip.'), { code: 409 });
        tx.update(ref, { rating: { ...r, atMs: Date.now() }, updatedAt: FieldValue.serverTimestamp() });
        tx.set(
          db.collection('users').doc(job.driverId),
          { ratingSum: FieldValue.increment(r.stars), ratingCount: FieldValue.increment(1) },
          { merge: true }
        );
        if (needsSafetyReview(r)) {
          tx.set(db.collection('safetyReports').doc(), {
            jobId: ref.id,
            riderId: user.uid,
            driverId: job.driverId,
            stars: r.stars,
            safetyIssue: r.safetyIssue,
            comment: r.comment,
            status: 'open',
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      });
      send(res, 200, { ok: true, review: needsSafetyReview(r) });
    } catch (e) {
      send(res, (e as { code?: number }).code ?? 500, { error: (e as Error).message });
    }
  });

  // Rider tips the driver (Stripe Checkout). 100% goes to the driver.
  app.post('/api/v1/jobs/:id/tip', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job) return send(res, 404, { error: 'Job not found.' });
    if (job.riderId !== user.uid) return send(res, 403, { error: 'Only the rider can tip.' });
    if (job.status !== 'completed' || !job.driverId || job.paymentStatus !== 'paid') return send(res, 409, { error: 'You can tip after a paid trip is complete.' });
    if (job.tip?.status === 'paid') return send(res, 409, { error: 'You already tipped for this trip. Thank you!' });
    if (Date.now() - (job.completedAtMs ?? 0) > TIP_WINDOW_MS) return send(res, 409, { error: 'Tips close 30 days after the trip.' });
    const cents = validateTip(req.body?.cents);
    if (typeof cents !== 'number') return send(res, 400, cents);
    try {
      const session = await stripe('checkout/sessions', {
        mode: 'payment',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(cents),
        'line_items[0][price_data][product_data][name]': `Tip for ${job.driverName || 'your driver'}`,
        'line_items[0][price_data][product_data][description]': '100% of your tip goes to your driver.',
        client_reference_id: ref.id,
        'metadata[jobId]': ref.id,
        'metadata[kind]': 'tip',
        'metadata[tipCents]': String(cents),
        'payment_intent_data[metadata][jobId]': ref.id,
        'payment_intent_data[metadata][kind]': 'tip',
        success_url: `${appUrl()}/?tipped=${ref.id}`,
        cancel_url: `${appUrl()}/`,
      });
      await ref.update({ tip: { cents, status: 'pending', checkoutSessionId: session.id } });
      send(res, 201, { checkoutUrl: session.url });
    } catch {
      send(res, 502, { error: 'Could not start the tip payment. Please try again.' });
    }
  });

  // Driver profile photo, shown to the rider before pickup (Michigan law, MCL 257.2133).
  // It is a picture for people to recognize the driver; STEARSafe never runs face matching on it.
  app.post('/api/v1/profile/photo', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const photo = validatePhoto(req.body?.photo);
    if (typeof photo !== 'string') return send(res, 400, photo);
    const { db } = firebase()!;
    const uref = db.collection('users').doc(user.uid);
    const u = (await uref.get()).data();
    if (!u?.roles?.driver) return send(res, 403, { error: 'Only drivers add a profile photo.' });
    await uref.set({ photo, photoUpdatedAtMs: Date.now() }, { merge: true });
    send(res, 200, { ok: true });
  });
}
