// STEARSafe Vehicle Sharing (peer-to-peer, Michigan 2024 PA 223). See shared/carshare/rules.ts.
//
// Owners list a vehicle they registered in "My vehicles". Before it goes live, STEARSafe checks NHTSA for safety
// recalls (MCL 257.2254) and the owner confirms insurance that allows sharing. Verified STEARSafe drivers who have
// passed their voice safety check request a rental; the owner approves; the driver pays through Stripe Checkout;
// the owner is paid through Stripe Connect when the vehicle is returned.
//
// Renting stays closed until CARSHARE_ENABLED=true, which you set only once the car sharing insurance required by
// MCL 257.2241 is in place (CARSHARE_PROGRAM_POLICY describes a program policy, if STEARSafe buys one).
// The driver's license number, state and address are kept in a server-only collection for 3 years (MCL 257.2252, 2243).
import type { Express, Request, Response } from 'express';
import { teenBlocked } from '../shared/groups/age.ts';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe, stripeGet } from './v1.ts';
import { driverSafetyGate } from './safety.ts';
import { queueVehicleCommand } from './vehicles.ts';
import {
  CARSHARE_CONSENT_VERSION,
  CARSHARE_FEE_PERCENT,
  bookingMoney,
  carShareDisclosures,
  LIEN_NOTICE,
  RECALL_RULES,
  validateListing,
  validateBooking,
  recallGate,
  parseRecalls,
} from '../shared/carshare/rules.ts';

const SUPPORT_PHONE = '(313) 510-3610';
const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const enabled = () => process.env.CARSHARE_ENABLED === 'true';
const programPolicy = () => (process.env.CARSHARE_PROGRAM_POLICY || '').trim() || null;
const NHTSA = 'https://api.nhtsa.gov/recalls/recallsByVehicle';

function publicListing(id: string, l: Record<string, any>) {
  return {
    id,
    title: l.title,
    weeklyCents: l.weeklyCents,
    area: l.area,
    notes: l.notes,
    status: l.status,
    hasGuard: l.hasGuard === true,
    ownerFirstName: l.ownerFirstName,
  };
}

/** Pays the owner their share when a rental ends. Safe to call more than once. */
export async function payOwnerForBooking(bookingId: string): Promise<'paid' | 'waiting_for_setup' | 'failed' | 'not_due'> {
  const { db } = firebase()!;
  const ref = db.collection('carShareBookings').doc(bookingId);
  const b = (await ref.get()).data();
  if (!b || b.status !== 'returned' || !b.paymentIntentId) return 'not_due';
  if (b.payout?.status === 'paid') return 'paid';
  const owner = (await db.collection('users').doc(b.ownerId).get()).data() ?? {};
  if (!owner.stripeAccountId || owner.payoutsEnabled !== true) {
    await ref.update({ payout: { status: 'waiting_for_setup', amountCents: b.ownerCents } });
    return 'waiting_for_setup';
  }
  try {
    const form: Record<string, string> = {
      amount: String(b.ownerCents),
      currency: 'usd',
      destination: String(owner.stripeAccountId),
      transfer_group: `carshare_${bookingId}`,
      'metadata[bookingId]': bookingId,
      'metadata[kind]': 'carshare',
    };
    const pi = await stripeGet(`payment_intents/${encodeURIComponent(b.paymentIntentId)}`);
    if (pi.latest_charge) form.source_transaction = String(pi.latest_charge);
    const t = await stripe('transfers', form, `transfer-carshare-${bookingId}`);
    await ref.update({ payout: { status: 'paid', amountCents: b.ownerCents, transferId: t.id, paidAtMs: Date.now() } });
    return 'paid';
  } catch (e) {
    await ref.update({ payout: { status: 'failed', amountCents: b.ownerCents, error: String((e as Error).message).slice(0, 200) } });
    return 'failed';
  }
}

/** Called by the Stripe webhook when a rental is paid: the rental starts and the vehicle shows as rented. */
export async function recordPaidRental(bookingId: string, paymentIntentId: string): Promise<void> {
  const { db } = firebase()!;
  const ref = db.collection('carShareBookings').doc(bookingId);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const b = snap.data();
    if (!b || b.status !== 'awaiting_payment') return;
    tx.update(ref, { status: 'active', paymentIntentId, paidAtMs: Date.now(), updatedAt: FieldValue.serverTimestamp() });
    tx.update(db.collection('carShareListings').doc(b.listingId), { status: 'rented', updatedAtMs: Date.now() });
    // During the rental, the renter's safety hold (patent claim 1) applies to this vehicle's Guard module.
    tx.update(db.collection('vehicles').doc(b.vehicleId), { renterId: b.renterId, rentalBookingId: bookingId, updatedAtMs: Date.now() });
  });
}

export function registerCarShareRoutes(app: Express) {
  app.get('/api/v1/carshare/config', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    send(res, 200, {
      enabled: enabled(),
      feePercent: CARSHARE_FEE_PERCENT,
      consentVersion: CARSHARE_CONSENT_VERSION,
      disclosures: carShareDisclosures({ supportPhone: SUPPORT_PHONE, programPolicy: programPolicy() }),
      needsPersonalPolicy: !programPolicy(),
      lienNotice: LIEN_NOTICE,
      recallRules: RECALL_RULES,
      supportPhone: SUPPORT_PHONE,
    });
  });

  // Owner: check NHTSA for safety recalls on one of their vehicles (MCL 257.2254).
  app.post('/api/v1/carshare/recalls', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const vref = db.collection('vehicles').doc(String(req.body?.vehicleId || ''));
    const v = (await vref.get()).data();
    if (!v || v.ownerId !== user.uid) return send(res, 404, { error: 'Vehicle not found.' });
    if (!v.make || !v.model || !v.year) return send(res, 400, { error: 'Add the make, model and year in My vehicles first.' });
    try {
      const u = `${NHTSA}?make=${encodeURIComponent(v.make)}&model=${encodeURIComponent(v.model)}&modelYear=${encodeURIComponent(String(v.year))}`;
      const r = await fetch(u, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(String(r.status));
      const recalls = parseRecalls(await r.json());
      await vref.update({ recallCheck: { atMs: Date.now(), count: recalls.length, campaigns: recalls.map((x) => x.campaign).slice(0, 30) } });
      send(res, 200, { recalls });
    } catch {
      send(res, 502, { error: 'The federal recall service did not answer. Please try again.' });
    }
  });

  // Owner: list (or update) a vehicle.
  app.post('/api/v1/carshare/listings', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if ((await firebase()!.db.collection('users').doc(user.uid).get()).data()?.ageGroup === 'teen') return send(res, 403, { error: teenBlocked('carshare') });
    const input = validateListing(req.body);
    if ('error' in input) return send(res, 400, input);
    if (req.body?.consentVersion !== CARSHARE_CONSENT_VERSION) return send(res, 400, { error: 'Please read and accept the car sharing terms.' });
    const { db } = firebase()!;
    const v = (await db.collection('vehicles').doc(input.vehicleId).get()).data();
    if (!v || v.ownerId !== user.uid) return send(res, 404, { error: 'Vehicle not found.' });
    if (v.stolen) return send(res, 409, { error: 'This vehicle is reported stolen.' });
    const gate = recallGate(v.recallCheck, input.recallsRepaired);
    if (gate) return send(res, 409, { error: gate });
    const owner = (await db.collection('users').doc(user.uid).get()).data() ?? {};
    const existing = await db.collection('carShareListings').where('vehicleId', '==', input.vehicleId).get();
    const ref = existing.docs[0]?.ref ?? db.collection('carShareListings').doc();
    const current = existing.docs[0]?.data();
    if (current?.status === 'rented') return send(res, 409, { error: 'You can change the listing after the current rental ends.' });
    await ref.set(
      {
        ownerId: user.uid,
        ownerFirstName: String(owner.name || '').split(' ')[0] || 'Owner',
        vehicleId: input.vehicleId,
        title: [v.year, v.make, v.model].filter(Boolean).join(' '),
        weeklyCents: input.weeklyCents,
        area: input.area,
        notes: input.notes,
        hasGuard: v.guard?.paired === true,
        insurance: { insurer: input.insurer, policyAllowsSharing: true },
        hasLien: input.hasLien,
        recallsRepairedConfirmed: input.recallsRepaired,
        recallCheckAtMs: v.recallCheck?.atMs ?? null,
        consentVersion: CARSHARE_CONSENT_VERSION,
        status: 'listed',
        updatedAtMs: Date.now(),
        ...(current ? {} : { createdAtMs: Date.now() }),
      },
      { merge: true }
    );
    await db.collection('users').doc(user.uid).set({ vehicleOwner: true }, { merge: true });
    send(res, 200, { id: ref.id });
  });

  // Owner: pause or relist.
  app.post('/api/v1/carshare/listings/:id/:action', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const action = String(req.params.action);
    if (action !== 'pause' && action !== 'resume') return send(res, 404, { error: 'Not found.' });
    const { db } = firebase()!;
    const ref = db.collection('carShareListings').doc(String(req.params.id));
    const l = (await ref.get()).data();
    if (!l || l.ownerId !== user.uid) return send(res, 404, { error: 'Listing not found.' });
    if (l.status === 'rented') return send(res, 409, { error: 'This vehicle is out on a rental.' });
    if (action === 'resume') {
      const v = (await db.collection('vehicles').doc(l.vehicleId).get()).data();
      const gate = recallGate(v?.recallCheck, l.recallsRepairedConfirmed === true);
      if (gate) return send(res, 409, { error: gate });
    }
    await ref.update({ status: action === 'pause' ? 'paused' : 'listed', updatedAtMs: Date.now() });
    send(res, 200, { ok: true });
  });

  // Drivers: vehicles available to rent.
  app.get('/api/v1/carshare/listings', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const snap = await db.collection('carShareListings').where('status', '==', 'listed').get();
    const listings = snap.docs.filter((d) => d.data().ownerId !== user.uid).map((d) => publicListing(d.id, d.data()));
    send(res, 200, { enabled: enabled(), listings });
  });

  // Everything the signed-in user has: their listings, requests for them, and their own rentals.
  app.get('/api/v1/carshare/mine', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const [listings, asOwner, asRenter] = await Promise.all([
      db.collection('carShareListings').where('ownerId', '==', user.uid).get(),
      db.collection('carShareBookings').where('ownerId', '==', user.uid).get(),
      db.collection('carShareBookings').where('renterId', '==', user.uid).get(),
    ]);
    const booking = (d: { id: string; data: () => Record<string, any> }) => {
      const b = d.data();
      return {
        id: d.id,
        listingId: b.listingId,
        title: b.title,
        area: b.area,
        weeks: b.weeks,
        startMs: b.startMs,
        endMs: b.endMs,
        totalCents: b.totalCents,
        feeCents: b.feeCents,
        ownerCents: b.ownerCents,
        status: b.status,
        renterFirstName: b.renterFirstName,
        ownerFirstName: b.ownerFirstName,
        checkoutUrl: b.status === 'awaiting_payment' ? b.checkoutUrl : undefined,
        payout: b.payout?.status ?? null,
      };
    };
    send(res, 200, {
      listings: listings.docs.map((d) => ({ ...publicListing(d.id, d.data()), vehicleId: d.data().vehicleId })),
      asOwner: asOwner.docs.map(booking),
      asRenter: asRenter.docs.map(booking),
    });
  });

  // Driver: request a rental.
  app.post('/api/v1/carshare/bookings', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if ((await firebase()!.db.collection('users').doc(user.uid).get()).data()?.ageGroup === 'teen') return send(res, 403, { error: teenBlocked('carshare') });
    if (!enabled()) return send(res, 503, { error: 'Vehicle rentals open once STEARSafe’s car sharing insurance is in place.' });
    const input = validateBooking(req.body, !programPolicy());
    if ('error' in input) return send(res, 400, input);
    if (req.body?.consentVersion !== CARSHARE_CONSENT_VERSION) return send(res, 400, { error: 'Please read and accept the car sharing terms.' });
    const { db } = firebase()!;
    const renter = (await db.collection('users').doc(user.uid).get()).data();
    if (!renter || renter.driverStatus !== 'approved' || renter.identityVerified !== true) {
      return send(res, 403, { error: 'Only approved STEARSafe drivers with a verified license can rent.' });
    }
    const gate = await driverSafetyGate(user.uid);
    if (!gate.ok) return send(res, 403, { error: gate.error, code: 'safety_check' });
    const lref = db.collection('carShareListings').doc(input.listingId);
    const l = (await lref.get()).data();
    if (!l || l.status !== 'listed') return send(res, 409, { error: 'This vehicle is no longer available.' });
    if (l.ownerId === user.uid) return send(res, 409, { error: 'You can’t rent your own vehicle.' });
    const money = bookingMoney(l.weeklyCents, input.weeks);
    const bref = db.collection('carShareBookings').doc();
    await bref.set({
      listingId: input.listingId,
      vehicleId: l.vehicleId,
      title: l.title,
      area: l.area,
      ownerId: l.ownerId,
      ownerFirstName: l.ownerFirstName,
      renterId: user.uid,
      renterFirstName: String(renter.name || '').split(' ')[0] || 'Driver',
      weeks: input.weeks,
      startMs: input.startMs,
      endMs: input.startMs + input.weeks * 7 * 24 * 3600_000,
      weeklyCents: l.weeklyCents,
      ...money,
      personalPolicy: input.personalPolicy || null,
      programPolicy: programPolicy(),
      consentVersion: CARSHARE_CONSENT_VERSION,
      status: 'requested',
      createdAtMs: Date.now(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    // MCL 257.2252 records, server-only (never readable from the app), kept 3 years (MCL 257.2243).
    await db.collection('carShareDriverRecords').doc(bref.id).set({
      renterId: user.uid,
      name: String(renter.name || ''),
      address: input.address,
      licenseNumber: input.licenseNumber,
      licenseState: input.licenseState,
      keepUntilMs: input.startMs + (input.weeks * 7 + 3 * 365) * 24 * 3600_000,
      createdAtMs: Date.now(),
    });
    send(res, 201, { id: bref.id, ...money });
  });

  // Owner approves (opens payment for the driver) or declines; driver can cancel before paying.
  app.post('/api/v1/carshare/bookings/:id/:action', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const action = String(req.params.action);
    const { db } = firebase()!;
    const ref = db.collection('carShareBookings').doc(String(req.params.id));
    const b = (await ref.get()).data();
    if (!b) return send(res, 404, { error: 'Rental not found.' });
    const isOwner = b.ownerId === user.uid;
    const isRenter = b.renterId === user.uid;

    if (action === 'approve' || action === 'decline') {
      if (!isOwner) return send(res, 403, { error: 'Only the owner can do that.' });
      if (b.status !== 'requested') return send(res, 409, { error: 'This request was already answered.' });
      if (action === 'decline') {
        await ref.update({ status: 'declined', updatedAt: FieldValue.serverTimestamp() });
        return send(res, 200, { ok: true });
      }
      if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
      const l = (await db.collection('carShareListings').doc(b.listingId).get()).data();
      if (!l || l.status !== 'listed') return send(res, 409, { error: 'The listing is paused or already rented.' });
      try {
        const session = await stripe('checkout/sessions', {
          mode: 'payment',
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': 'usd',
          'line_items[0][price_data][unit_amount]': String(b.totalCents),
          'line_items[0][price_data][product_data][name]': `STEARSafe rental: ${b.title}`,
          'line_items[0][price_data][product_data][description]': `${b.weeks} week(s), pickup ${b.area}`.slice(0, 300),
          client_reference_id: ref.id,
          'metadata[bookingId]': ref.id,
          'metadata[kind]': 'carshare',
          'payment_intent_data[metadata][bookingId]': ref.id,
          'payment_intent_data[metadata][kind]': 'carshare',
          success_url: `${appUrl()}/?rented=${ref.id}`,
          cancel_url: `${appUrl()}/`,
        });
        await ref.update({ status: 'awaiting_payment', checkoutSessionId: session.id, checkoutUrl: session.url, approvedAtMs: Date.now() });
        return send(res, 200, { ok: true });
      } catch {
        return send(res, 502, { error: 'Could not open payment. Please try again.' });
      }
    }

    if (action === 'cancel') {
      if (!isRenter && !isOwner) return send(res, 403, { error: 'This is not your rental.' });
      if (!['requested', 'awaiting_payment'].includes(b.status)) return send(res, 409, { error: 'A paid rental can’t be cancelled here. Call support.' });
      await ref.update({ status: 'cancelled', cancelledBy: isOwner ? 'owner' : 'renter', updatedAt: FieldValue.serverTimestamp() });
      return send(res, 200, { ok: true });
    }

    if (action === 'return') {
      if (!isOwner) return send(res, 403, { error: 'The owner confirms the vehicle is back.' });
      if (b.status !== 'active') return send(res, 409, { error: 'This rental is not active.' });
      const vref = db.collection('vehicles').doc(b.vehicleId);
      await db.runTransaction(async (tx) => {
        tx.update(ref, { status: 'returned', returnedAtMs: Date.now(), updatedAt: FieldValue.serverTimestamp() });
        tx.update(db.collection('carShareListings').doc(b.listingId), { status: 'paused', updatedAtMs: Date.now() });
        tx.update(vref, { renterId: null, rentalBookingId: null, updatedAtMs: Date.now() });
      });
      // A renter's safety hold ends with the rental.
      const v = (await vref.get()).data();
      if (v?.restartHold?.holderId === b.renterId) {
        await vref.update({ restartHold: null });
        if (v.locked && v.lockReason === 'safety_hold' && !v.pendingCommandId) await queueVehicleCommand(vref, 'unlock', 'rental-ended', null);
      }
      const paid = await payOwnerForBooking(ref.id).catch(() => 'failed');
      return send(res, 200, { ok: true, payout: paid });
    }
    send(res, 404, { error: 'Not found.' });
  });
}
