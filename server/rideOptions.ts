// Split fares, shared rides, pet settings and airport flight tracking. Rules: shared/trip/rideOptions.ts.
//
// Settings (Cloud Run): FLIGHT_API_KEY = a FlightAware AeroAPI key (flight tracking stays off without it).
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe } from './v1.ts';
import { PLATFORM_FEE_PERCENT } from './pricing.ts';
import { sendAlert } from './notify.ts';
import { consume } from './usage.ts';
import {
  splitShares, splitAllowed, SPLIT, poolMatch, poolRefundCents, cleanFlightNumber, newPickupTime, flightText,
  type PoolJob, type FlightStatus,
} from '../shared/trip/rideOptions.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || process.env.APP_URL || '').replace(/\/+$/, '');
/** One push to one person (no text messages: these aren't emergencies). */
const tell = (uid: string, title: string, body: string, kind: string, ref: string) =>
  sendAlert([{ msg: { title, body, sms: '' }, to: [{ uid }] }], { urgent: false, vehicleId: ref, kind }).catch(() => {});
const sameToken = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** The driver's part of a refund (they earn their share of the lower fare). */
const driverPart = (cents: number) => Math.round(cents * (1 - PLATFORM_FEE_PERCENT / 100));

// ─── Shared rides ────────────────────────────────────────────────────────────

function asPoolJob(id: string, j: Record<string, any>, blockedUids: string[] = []): PoolJob {
  return {
    id,
    riderId: j.riderId,
    pickup: j.pickup,
    dropoff: j.dropoff,
    passengers: Number(j.details?.passengers) || 1,
    scheduledForMs: j.scheduledForMs ?? null,
    requestedAtMs: j.requestedAtMs,
    children: j.details?.children ?? [],
    wheelchair: j.details?.wheelchair === true,
    pet: j.details?.pet ?? null,
    blockedUids,
  };
}

/**
 * After a driver accepts a shared ride: look for one more shared ride going the same way, give it to the same
 * driver, and take 20% off both fares (refunded to each rider's card). Returns the partner job's id, or null.
 */
export async function tryPool(db: Firestore, jobId: string, driverUid: string): Promise<string | null> {
  const ref = db.collection('jobs').doc(jobId);
  const first = (await ref.get()).data();
  if (!first || first.details?.shared !== true || first.poolId || first.driverId !== driverUid) return null;
  const open = await db.collection('jobs').where('status', '==', 'requested').where('details.shared', '==', true).limit(50).get();
  const driver = (await db.collection('users').doc(driverUid).get()).data() ?? {};
  const firstRider = (await db.collection('users').doc(first.riderId).get()).data() ?? {};
  const a = asPoolJob(jobId, first, firstRider.blockedUids ?? []);
  for (const doc of open.docs) {
    const j = doc.data();
    if (doc.id === jobId || j.driverId || j.type !== 'ride' || !j.paymentIntentId || first.type !== 'ride') continue;
    if ((driver.blockedUids ?? []).includes(j.riderId)) continue;
    const rider = (await db.collection('users').doc(j.riderId).get()).data() ?? {};
    if ((rider.blockedUids ?? []).includes(driverUid)) continue;
    const m = poolMatch(a, asPoolJob(doc.id, j, rider.blockedUids ?? []));
    if (!m) continue;
    const poolId = `pool_${jobId}`;
    const stops = m.stops.map((s) => ({ jobId: s.jobId, kind: s.kind }));
    const matched = await db.runTransaction(async (tx) => {
      const [x, y] = [await tx.get(ref), await tx.get(doc.ref)];
      const fx = x.data();
      const fy = y.data();
      if (!fx || !fy || fx.poolId || fy.poolId || fy.status !== 'requested' || fy.driverId) return false;
      for (const [r, f] of [[ref, fx], [doc.ref, fy]] as const) {
        const off = poolRefundCents(f.baseFareCents ?? f.fareCents ?? 0);
        tx.update(r, {
          poolId,
          poolStops: stops,
          poolDiscountCents: off,
          driverEarningsCents: Math.max(0, (f.driverEarningsCents ?? 0) - driverPart(off)),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
      tx.update(doc.ref, {
        status: 'accepted',
        driverId: driverUid,
        driverName: fx.driverName ?? 'Driver',
        driverVehicle: fx.driverVehicle ?? '',
        driverPhoto: fx.driverPhoto ?? null,
        driverRating: fx.driverRating ?? null,
        driverPlate: fx.driverPlate ?? '',
        driverTier: fx.driverTier ?? null,
        acceptedAtMs: Date.now(),
        acceptedAt: FieldValue.serverTimestamp(),
        tax: { acceptFix: null, pickupMiles: 0, tripMiles: 0, milesMeasured: false, tollsCents: 0, parkingCents: 0, tipsCents: 0 },
      });
      return true;
    });
    if (!matched) continue;
    // Refund each rider's shared-ride discount. A failed refund is retried by the same idempotency key on the next try.
    for (const [r, f] of [[ref, first], [doc.ref, j]] as const) {
      const off = poolRefundCents(f.baseFareCents ?? f.fareCents ?? 0);
      try {
        await stripe('refunds', { payment_intent: f.paymentIntentId, amount: String(off) }, `refund-pool-${r.id}`);
        await r.update({ refundedCents: FieldValue.increment(off), paymentStatus: 'partially_refunded' });
      } catch (err) {
        console.error('[pool] refund failed:', err instanceof Error ? err.message : err);
        await r.update({ poolRefundPending: off });
      }
      await tell(f.riderId, 'Shared ride matched', `Another rider is going your way. You save ${(off / 100).toFixed(2)} dollars, refunded to your card.`, 'pool_match', `job-${r.id}`);
    }
    return doc.id;
  }
  return null;
}

// ─── Flights (FlightAware AeroAPI) ──────────────────────────────────────────

const STATUS_MAP = (f: Record<string, any>): FlightStatus['status'] => {
  if (f.cancelled) return 'cancelled';
  if (f.diverted) return 'diverted';
  if (f.actual_in || f.actual_on) return 'landed';
  const sched = Date.parse(f.scheduled_in || f.scheduled_on || '');
  const est = Date.parse(f.estimated_in || f.estimated_on || '');
  if (Number.isFinite(sched) && Number.isFinite(est) && est - sched >= 15 * 60_000) return 'delayed';
  return f.scheduled_in || f.scheduled_on ? 'scheduled' : 'unknown';
};

/** Looks up a flight landing near `aroundMs`. Null when tracking isn't set up or the flight isn't found. */
export async function lookupFlight(number: string, aroundMs: number): Promise<FlightStatus | null> {
  const key = process.env.FLIGHT_API_KEY?.trim();
  if (!key) return null;
  const r = await fetch(`https://aeroapi.flightaware.com/aeroapi/flights/${encodeURIComponent(number)}`, { headers: { 'x-apikey': key, Accept: 'application/json' } });
  if (!r.ok) throw new Error(`flight lookup ${r.status}`);
  const data = (await r.json()) as { flights?: Record<string, any>[] };
  const when = (f: Record<string, any>) => Date.parse(f.actual_in || f.estimated_in || f.scheduled_in || f.actual_on || f.estimated_on || f.scheduled_on || '');
  const best = (data.flights ?? [])
    .filter((f) => Number.isFinite(when(f)))
    .sort((x, y) => Math.abs(when(x) - aroundMs) - Math.abs(when(y) - aroundMs))[0];
  if (!best || Math.abs(when(best) - aroundMs) > 36 * 3_600_000) return null;
  // US airports' ICAO codes start with K (lower 48) or P (Alaska, Hawaii, territories). Others clear customs.
  const icao = String(best.origin?.code_icao || best.origin?.code || '');
  return {
    number,
    status: STATUS_MAP(best),
    landsAtMs: when(best),
    terminal: best.terminal_destination ? String(best.terminal_destination) : null,
    gate: best.gate_destination ? String(best.gate_destination) : null,
    baggage: best.baggage_claim ? String(best.baggage_claim) : null,
    international: !!icao && !/^[KP]/.test(icao),
    checkedAtMs: Date.now(),
  };
}

export function registerRideOptionRoutes(app: Express) {
  // Driver: "I accept pets" (service animals go to every driver regardless).
  app.post('/api/v1/driver/pets', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    await firebase()!.db.collection('users').doc(user.uid).set({ acceptsPets: req.body?.accepts === true }, { merge: true });
    send(res, 200, { ok: true, acceptsPets: req.body?.accepts === true });
  });

  // ─── Split fare ───
  app.post('/api/v1/jobs/:id/split', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job || job.riderId !== user.uid) return send(res, 404, { error: 'Ride not found.' });
    const no = splitAllowed({ ...job, billedTo: job.billing?.groupId ? 'group' : null }, Date.now());
    if (no) return send(res, 409, { error: no });
    const open = await db.collection('fareSplits').where('jobId', '==', ref.id).get();
    if (!open.empty) {
      const links = open.docs.map((d) => ({ id: d.id, status: d.data().status, link: `${appUrl()}/?split=${d.id}.${d.data().token}`, cents: d.data().cents }));
      return send(res, 200, { links, eachCents: links[0].cents, already: true });
    }
    const left = (job.fareCents ?? 0) - (Number(job.refundedCents) || 0);
    const s = splitShares(left, Number(req.body?.people));
    if (!s) return send(res, 400, { error: `Split between ${SPLIT.minPeople} and ${SPLIT.maxPeople} people.` });
    const links: { id: string; status: string; link: string; cents: number }[] = [];
    for (let i = 0; i < s.friends; i++) {
      const token = crypto.randomBytes(16).toString('hex');
      const d = db.collection('fareSplits').doc();
      // Only the amount and the ride's id: nothing about the friend who pays.
      await d.set({ jobId: ref.id, bookerId: user.uid, bookerName: job.riderName ?? 'A friend', cents: s.eachCents, token, status: 'open', createdAtMs: Date.now(), expiresAtMs: Date.now() + SPLIT.windowMs });
      links.push({ id: d.id, status: 'open', link: `${appUrl()}/?split=${d.id}.${token}`, cents: s.eachCents });
    }
    send(res, 201, { links, eachCents: s.eachCents, bookerCents: s.bookerCents });
  });

  const openSplit = async (req: Request) => {
    const [id, token] = String(req.params.key || '').split('.');
    if (!id || !token || !/^[\w-]{1,64}$/.test(id)) return null;
    const ref = firebase()!.db.collection('fareSplits').doc(id);
    const s = (await ref.get()).data();
    if (!s || !sameToken(String(s.token), token)) return null;
    return { ref, s };
  };

  // Friend opens a split link (no sign-in needed).
  app.get('/api/v1/split/:key', async (req: Request, res: Response) => {
    const o = await openSplit(req);
    if (!o) return send(res, 404, { error: 'This link isn’t valid.' });
    const expired = o.s.status === 'open' && Date.now() > o.s.expiresAtMs;
    send(res, 200, { cents: o.s.cents, from: String(o.s.bookerName).split(' ')[0], status: expired ? 'expired' : o.s.status });
  });

  app.post('/api/v1/split/:key/pay', async (req: Request, res: Response) => {
    if (!(await consume('split_checkouts', 1, req.ip || 'ip'))) return send(res, 429, { error: 'Please try again later.' });
    const o = await openSplit(req);
    if (!o) return send(res, 404, { error: 'This link isn’t valid.' });
    if (o.s.status !== 'open' || Date.now() > o.s.expiresAtMs) return send(res, 409, { error: o.s.status === 'paid' ? 'This share is already paid. Thank you!' : 'This link has expired.' });
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
    const session = await stripe('checkout/sessions', {
      mode: 'payment',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(o.s.cents),
      'line_items[0][price_data][product_data][name]': `Your share of a STEARSafe ride with ${String(o.s.bookerName).split(' ')[0]}`,
      'metadata[kind]': 'fare_split',
      'metadata[splitId]': o.ref.id,
      success_url: `${appUrl()}/?splitPaid=1`,
      cancel_url: `${appUrl()}/?split=${String(req.params.key)}`,
    }, `split-checkout-${o.ref.id}-${Math.floor(Date.now() / 600_000)}`);
    send(res, 200, { checkoutUrl: session.url });
  });

  // ─── Flight tracking ───
  app.post('/api/v1/jobs/:id/flight', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const ref = firebase()!.db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job || job.riderId !== user.uid) return send(res, 404, { error: 'Ride not found.' });
    if (!['awaiting_payment', 'awaiting_approval', 'requested', 'accepted'].includes(job.status)) return send(res, 409, { error: 'The ride has already started.' });
    if (req.body?.number === null || req.body?.number === '') {
      await ref.update({ 'details.flight': FieldValue.delete(), flightStatus: FieldValue.delete() });
      return send(res, 200, { ok: true });
    }
    const number = cleanFlightNumber(req.body?.number);
    if (!number) return send(res, 400, { error: 'That doesn’t look like a flight number. Try something like DL 1234.' });
    await ref.update({ 'details.flight': number, flightStatus: FieldValue.delete() });
    send(res, 200, { ok: true, number });
  });

  // Rider or driver: flight status. Moves the pickup with the flight (and tells both) before the ride starts.
  app.get('/api/v1/jobs/:id/flight', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const ref = firebase()!.db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job || (job.riderId !== user.uid && job.driverId !== user.uid)) return send(res, 404, { error: 'Ride not found.' });
    const number = job.details?.flight;
    if (!number) return send(res, 404, { error: 'No flight on this ride.' });
    const cached = job.flightStatus as FlightStatus | undefined;
    if (cached && Date.now() - cached.checkedAtMs < 5 * 60_000) return send(res, 200, { flight: cached, text: flightText(cached), scheduledForMs: job.scheduledForMs ?? null });
    if (!process.env.FLIGHT_API_KEY) return send(res, 503, { error: 'Flight tracking isn’t set up yet. Your driver can still see your flight number.', number });
    if (!(await consume('flight_lookups', 1))) return send(res, 429, { error: 'Flight status is busy. Please check your airline’s app.', number });
    let f: FlightStatus | null;
    try {
      f = await lookupFlight(number, job.scheduledForMs ?? Date.now());
    } catch {
      return send(res, 502, { error: 'Flight status is unavailable right now.', number });
    }
    if (!f) return send(res, 404, { error: `We couldn’t find ${number} around your pickup time. Check the flight number.`, number });
    const update: Record<string, unknown> = { flightStatus: f };
    let moved: number | null = null;
    if (f.landsAtMs && f.status !== 'cancelled' && f.status !== 'diverted' && ['awaiting_payment', 'awaiting_approval', 'requested', 'accepted'].includes(job.status)) {
      moved = newPickupTime(job.scheduledForMs, f.landsAtMs, f.international, Date.now());
      if (moved) update.scheduledForMs = moved;
    }
    await ref.update(update);
    if (moved || f.status === 'cancelled' || f.status === 'diverted') {
      const body = moved ? `${flightText(f)}. Pickup moved to ${new Date(moved).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Detroit' })}.` : `${flightText(f)}. Please check your ride.`;
      for (const uid of [job.riderId, job.driverId].filter(Boolean)) await tell(uid, 'Flight update', body, 'flight', `job-${ref.id}`);
    }
    send(res, 200, { flight: f, text: flightText(f), scheduledForMs: moved ?? job.scheduledForMs ?? null });
  });
}

/** Stripe webhook: a friend paid their share, so refund that much to the rider who booked. */
export async function handleSplitPayment(obj: Record<string, any>): Promise<void> {
  const id = String(obj.metadata?.splitId || '');
  if (!id) return;
  const { db } = firebase()!;
  const ref = db.collection('fareSplits').doc(id);
  const s = await db.runTransaction(async (tx) => {
    const d = (await tx.get(ref)).data();
    if (!d || d.status === 'paid') return null;
    tx.update(ref, { status: 'paid', paidAtMs: Date.now() });
    return d;
  });
  if (!s) return;
  const jref = db.collection('jobs').doc(s.jobId);
  const job = (await jref.get()).data();
  if (!job?.paymentIntentId) return;
  try {
    await stripe('refunds', { payment_intent: job.paymentIntentId, amount: String(s.cents) }, `refund-split-${id}`);
    await jref.update({ refundedCents: FieldValue.increment(s.cents), paymentStatus: 'partially_refunded' });
    await tell(s.bookerId, 'Fare split paid', `A friend paid their share: ${(s.cents / 100).toFixed(2)} dollars is on its way back to your card.`, 'fare_split', `job-${s.jobId}`);
  } catch (err) {
    console.error('[split] refund failed:', err instanceof Error ? err.message : err);
    await ref.update({ refundPending: true });
  }
}
