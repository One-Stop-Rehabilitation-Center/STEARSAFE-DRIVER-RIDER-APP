/**
 * STEARSafe v1 server API (real data, Firebase + Stripe).
 *
 * Every write goes through this server. The app only READS from Firestore,
 * and firestore.rules limits what each signed-in user can read.
 *
 * Environment variables (see .env.example):
 *   FIREBASE_SERVICE_ACCOUNT   JSON of a Firebase service-account key (or use GOOGLE_APPLICATION_CREDENTIALS)
 *   FIREBASE_DATABASE_ID       Firestore database id (blank = "(default)")
 *   GOOGLE_MAPS_API_KEY        server key with Geocoding API + Routes API enabled
 *   STRIPE_SECRET_KEY          sk_test_... while testing, sk_live_... at launch
 *   STRIPE_WEBHOOK_SECRET      whsec_... from the Stripe webhook you create
 *   PUBLIC_APP_URL             e.g. https://stearsafe.com
 *   IDENTITY_PROVIDER          "stripe_identity" to turn on ID + selfie checks
 *   REQUIRE_DRIVER_ID_VERIFICATION  "false" to let approved drivers accept jobs before ID check (not recommended)
 */
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { initializeApp, cert, applicationDefault, getApps, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, type Firestore } from 'firebase-admin/firestore';
import { JOB_TYPES, BOOKABLE_JOB_TYPES, RATES, quoteCents, driverEarningsCents, type JobType } from './pricing.ts';
import { driverSafetyGate } from './safety.ts';
import { enforceTncRules, eligibilityFromUser, franchiseForPickup, recordFranchiseShare } from './compliance.ts';
import { payDriverForJob } from './payouts.ts';
import { isPriorityJob, canSeeJob, firstLookDelayMs } from '../shared/safety/dispatchPriority.ts';
import { cleanPurpose, businessTripsCsv } from '../shared/trip/purpose.ts';
import { makePickupPin, PIN_JOB_TYPES, blockedPair, MAX_BLOCKS, silentSosText } from '../shared/safety/tripSafety.ts';
import { sendAlert } from './notify.ts';
import { normalizeUsPhone } from '../shared/guard/alerts.ts';
import { validateDelivery } from '../shared/trip/extras.ts';
import { recordPaidTip, payCancelFeeForJob } from './trip.ts';
import { riderCancelQuote, noShowQuote, CANCEL_REASONS, cancelFeeCents, drivenMiles, CANCEL_POLICY } from '../shared/trip/cancellation.ts';
import { tripInsuranceQuote, pickupLegInsuranceCents } from '../shared/trip/tripInsurance.ts';
import { tripDeadlines } from '../shared/privacy/retention.ts';
import { consume } from './usage.ts';
import { gradeInspection, inspectionCurrent } from '../shared/vehicle/inspection.ts';
import { tierFor } from '../shared/rewards/tiers.ts';
import { cleanAgeGroup, teenBlocked, TEEN_RULES } from '../shared/groups/age.ts';
import { riderRides } from './rewards.ts';
import { cleanChildren, cleanDriverSeats, seatCharge, driverHasSeats, seatLabel, CAR_SEAT, SEAT_TYPES, type SeatType } from '../shared/trip/carSeats.ts';
import { recordPaidRental } from './carshare.ts';
import { recordTranslatorPass } from './language.ts';
import { cleanRidePrefs } from '../shared/language/languages.ts';
import { billJobToGroup, recordGroupCard, addGroupSpend } from './groups.ts';
import { cleanPet, PET_FEE, poolProblem, driverTakesPet, cleanFlightNumber } from '../shared/trip/rideOptions.ts';
import { tryPool, handleSplitPayment } from './rideOptions.ts';
import { communityDiscountCents, discountLeftCents } from '../shared/trip/communityDiscount.ts';
import { FAVORITES, favoriteMayAccept, addFavorite, cleanCourtesy, courtesyOffered, type Favorite } from '../shared/trip/favorites.ts';
import { monthKey } from '../shared/rewards/tiers.ts';
import { BOOKING_FEE_CENTS, insuranceShares, payerForBooking } from '../shared/trip/fees.ts';
import { groupKindFor, driverTakesInsurance } from './insuranceShare.ts';

type RawBodyRequest = Request & { rawBody?: Buffer };

// ─── Setup ───────────────────────────────────────────────────────────────────

let adminApp: App | null = null;
let db: Firestore | null = null;

export function firebase(): { app: App; db: Firestore } | null {
  if (adminApp && db) return { app: adminApp, db };
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
    adminApp =
      getApps()[0] ??
      initializeApp(raw ? { credential: cert(JSON.parse(raw)) } : { credential: applicationDefault() });
    const dbId = process.env.FIREBASE_DATABASE_ID?.trim();
    db = dbId ? getFirestore(adminApp, dbId) : getFirestore(adminApp);
    return { app: adminApp, db };
  } catch (err) {
    console.error('[v1] Firebase Admin not configured:', err instanceof Error ? err.message : err);
    return null;
  }
}

export function clean(value: unknown, max = 140): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, max);
}

export function num(value: unknown): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

export function send(res: Response, status: number, body: unknown) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

/** Returns the signed-in user's uid, or sends 401 and returns null. */
export async function requireUser(req: Request, res: Response): Promise<{ uid: string; email?: string } | null> {
  const fb = firebase();
  if (!fb) {
    send(res, 503, { error: 'Server sign-in is not set up yet.' });
    return null;
  }
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) {
    send(res, 401, { error: 'Please sign in.' });
    return null;
  }
  try {
    const decoded = await getAuth(fb.app).verifyIdToken(token);
    return { uid: decoded.uid, email: decoded.email };
  } catch {
    send(res, 401, { error: 'Your session expired. Please sign in again.' });
    return null;
  }
}

// ─── Maps: places, distance and time ────────────────────────────────────────

interface Place {
  label: string;
  lat: number;
  lng: number;
}

async function resolvePlace(input: unknown): Promise<Place | null> {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  const lat = num(o.lat);
  const lng = num(o.lng);
  const label = clean(o.label ?? o.address, 200);
  if (lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
    return { label: label || `${lat.toFixed(5)}, ${lng.toFixed(5)}`, lat, lng };
  }
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!label || !key) return null;
  if (!(await consume('maps', 1))) return null;
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(label)}&key=${key}`;
  const r = await fetch(url);
  const data = (await r.json()) as {
    status?: string;
    results?: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[];
  };
  const first = data.results?.[0];
  if (data.status !== 'OK' || !first) return null;
  return { label: first.formatted_address, lat: first.geometry.location.lat, lng: first.geometry.location.lng };
}

async function routeMilesMinutes(a: Place, b: Place): Promise<{ miles: number; minutes: number } | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return null;
  if (!(await consume('maps', 1))) return null;
  const r = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: a.lat, longitude: a.lng } } },
      destination: { location: { latLng: { latitude: b.lat, longitude: b.lng } } },
      travelMode: 'DRIVE',
    }),
  });
  const data = (await r.json()) as { routes?: { distanceMeters?: number; duration?: string }[] };
  const route = data.routes?.[0];
  if (!r.ok || !route || typeof route.distanceMeters !== 'number') return null;
  const seconds = Number(String(route.duration || '0s').replace('s', '')) || 0;
  return { miles: route.distanceMeters / 1609.344, minutes: seconds / 60 };
}

async function buildQuote(body: Record<string, unknown>) {
  const type = body.type as JobType;
  if (!BOOKABLE_JOB_TYPES.includes(type)) return { error: type === 'food_delivery' ? 'Order food deliveries from a Verified Vendor in the STEARSafe Food Safety Hub.' : 'Unknown service type.' } as const;
  const pickup = await resolvePlace(body.pickup);
  const dropoff = await resolvePlace(body.dropoff);
  if (!pickup) return { error: 'We could not find the pickup address.' } as const;
  if (!dropoff) return { error: 'We could not find the drop-off address.' } as const;
  const route = await routeMilesMinutes(pickup, dropoff);
  if (!route) return { error: 'We could not calculate a route. Check both addresses.' } as const;
  const fareCents = quoteCents(type, route.miles, route.minutes);
  // Per-trip insurance (Period 3), shown as its own line before paying.
  const ins = tripInsuranceQuote(route.miles, route.minutes, Date.now());
  // The trip's insurance is split between rider and driver by default (see shared/trip/fees.ts).
  const shares = insuranceShares(ins.riderCents + ins.driverP3Cents, 'split');
  return {
    type,
    pickup,
    dropoff,
    miles: Math.round(route.miles * 10) / 10,
    minutes: Math.round(route.minutes),
    fareCents,
    insuranceCents: shares.riderCents,
    driverInsuranceCents: shares.driverCents,
    insuranceTotalCents: shares.riderCents + shares.driverCents,
    bookingFeeCents: BOOKING_FEE_CENTS,
    night: ins.night,
    label: RATES[type].label,
  } as const;
}

const MIN_SCHEDULE_LEAD_MS = 30 * 60 * 1000; // book at least 30 minutes ahead
const MAX_SCHEDULE_AHEAD_MS = 30 * 24 * 60 * 60 * 1000; // and at most 30 days ahead

/** Returns null for "now", a timestamp for a valid scheduled time, or an error message. */
export function parseScheduledFor(raw: unknown, now = Date.now()): number | null | { error: string } {
  if (raw === undefined || raw === null || raw === '') return null;
  const t = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(t)) return { error: 'That pickup time is not valid.' };
  if (t < now + MIN_SCHEDULE_LEAD_MS) return { error: 'Scheduled pickups must be at least 30 minutes from now.' };
  if (t > now + MAX_SCHEDULE_AHEAD_MS) return { error: 'You can schedule up to 30 days ahead.' };
  return Math.round(t);
}

function cleanDetails(type: JobType, raw: unknown): Record<string, unknown> {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = { notes: clean(d.notes, 500) };
  if (type === 'ride') {
    out.passengers = Math.min(6, Math.max(1, num(d.passengers) ?? 1));
    out.wheelchair = d.wheelchair === true;
    out.serviceAnimal = d.serviceAnimal === true;
    out.deafOrHoH = d.deafOrHoH === true;
    out.needsHelp = d.needsHelp === true;
    out.walker = d.walker === true;
    // Children and their car seats (no child rides without one).
    out.children = cleanChildren(d.children);
    // Rider's ride preferences: talk level (silent / low / moderate / chatty), music, text-only, language.
    out.prefs = cleanRidePrefs(d.prefs && typeof d.prefs === 'object' ? (d.prefs as Record<string, unknown>) : {});
    // A pet (not a service animal: those are always free). Shared rides: matched with one more rider going the same way.
    out.pet = out.serviceAnimal ? null : cleanPet(d.pet);
    out.shared = d.shared === true;
    // Airport pickups: the flight number, so the pickup can follow the flight.
    out.flight = cleanFlightNumber(d.flight);
  }
  if (type === 'freight') {
    out.loadDescription = clean(d.loadDescription, 200);
    out.weightLbs = Math.min(80000, Math.max(0, num(d.weightLbs) ?? 0));
    out.trailerType = clean(d.trailerType, 40);
    out.pickupWindow = clean(d.pickupWindow, 80);
  }
  if (type === 'escort') {
    out.position = d.position === 'chase' ? 'chase' : 'lead';
    out.loadDimensions = clean(d.loadDimensions, 120);
    out.permitNumber = clean(d.permitNumber, 60);
    out.travelDate = clean(d.travelDate, 40);
  }
  if (type === 'medical_courier') {
    out.itemType = clean(d.itemType, 80);
    out.temperatureControlled = d.temperatureControlled === true;
    out.signatureRequired = d.signatureRequired !== false;
  }
  return out;
}

// ─── Stripe (no SDK; plain HTTPS) ───────────────────────────────────────────

export async function stripe(path: string, form: Record<string, string>, idempotencyKey?: string): Promise<Record<string, any>> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('Stripe is not configured.');
  const r = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: new URLSearchParams(form).toString(),
  });
  const data = (await r.json()) as Record<string, any>;
  if (!r.ok) throw new Error(data?.error?.message || `Stripe error ${r.status}`);
  return data;
}

export async function stripeGet(path: string): Promise<Record<string, any>> {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error('Stripe is not configured.');
  const r = await fetch(`https://api.stripe.com/v1/${path}`, { headers: { Authorization: `Bearer ${key}` } });
  const data = (await r.json()) as Record<string, any>;
  if (!r.ok) throw new Error(data?.error?.message || `Stripe error ${r.status}`);
  return data;
}

/** From a verified Stripe Identity session: is the person 19+, and is the document an unexpired driver's license? */
export function identityFactsFrom(session: Record<string, any>, nowMs = Date.now()): { ageAtLeast19?: boolean; licenseType?: string; licenseExpiresAtMs?: number | null } {
  const out: { ageAtLeast19?: boolean; licenseType?: string; licenseExpiresAtMs?: number | null } = {};
  const dob = session.verified_outputs?.dob;
  if (dob?.year && dob?.month && dob?.day) {
    const now = new Date(nowMs);
    let age = now.getUTCFullYear() - dob.year;
    if (now.getUTCMonth() + 1 < dob.month || (now.getUTCMonth() + 1 === dob.month && now.getUTCDate() < dob.day)) age--;
    out.ageAtLeast19 = age >= 19;
  }
  const doc = session.last_verification_report?.document;
  if (doc?.type) {
    out.licenseType = String(doc.type);
    const e = doc.expiration_date;
    out.licenseExpiresAtMs = e?.year && e?.month && e?.day ? Date.UTC(e.year, e.month - 1, e.day, 23, 59, 59) : null;
  }
  return out;
}

async function identityFacts(sessionId: string) {
  const session = await stripeGet(
    `identity/verification_sessions/${encodeURIComponent(sessionId)}?expand%5B%5D=verified_outputs.dob&expand%5B%5D=last_verification_report.document.expiration_date`
  );
  return identityFactsFrom(session);
}

/** Verifies a Stripe webhook signature (Stripe-Signature: t=...,v1=...). */
export function verifyStripeSignature(rawBody: Buffer, header: string, secret: string, toleranceSec = 300, nowSec = Math.floor(Date.now() / 1000)): boolean {
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()];
    })
  );
  const t = Number(parts.t);
  const sigs = header
    .split(',')
    .filter((p) => p.trim().startsWith('v1='))
    .map((p) => p.trim().slice(3));
  if (!Number.isFinite(t) || sigs.length === 0) return false;
  if (Math.abs(nowSec - t) > toleranceSec) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${rawBody.toString('utf8')}`).digest('hex');
  return sigs.some((s) => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

// ─── Job status rules ───────────────────────────────────────────────────────

export const DRIVER_NEXT: Record<string, string> = {
  accepted: 'arrived',
  arrived: 'in_progress',
  in_progress: 'completed',
};
/** Checks the GPS miles a driver's phone reports for one leg. Wildly long legs are capped at the route estimate. */
export function taxLeg(raw: any, job: { miles?: number }): { miles: number; measured: boolean; tollsCents: number; parkingCents: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const miles = Number(raw.miles);
  if (!Number.isFinite(miles) || miles < 0) return null;
  const cap = Math.max(25, (job.miles ?? 0) * 3 + 10);
  const cents = (v: unknown) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n > 0 && n < 50_000 ? n : 0;
  };
  const measured = raw.measured === true && miles <= cap;
  return { miles: Math.round(Math.min(miles, cap) * 10) / 10, measured, tollsCents: cents(raw.tollsCents), parkingCents: cents(raw.parkingCents) };
}

export const RIDER_CAN_CANCEL = ['awaiting_payment', 'awaiting_approval', 'requested', 'accepted', 'arrived'];

// ─── Saved quotes (one Maps lookup per trip) ────────────────────────────────

export const QUOTE_TTL_MS = 15 * 60 * 1000;

type Quote = Exclude<Awaited<ReturnType<typeof buildQuote>>, { error: string }>;

/** Uses the rider's saved quote (no new Maps calls). Falls back to a fresh quote if none was given. */
async function quoteForJob(db: Firestore, uid: string, body: Record<string, unknown>): Promise<Quote | { error: string }> {
  const quoteId = clean(body.quoteId, 60);
  if (!quoteId) return buildQuote(body);
  const ref = db.collection('quotes').doc(quoteId);
  const snap = await ref.get();
  const saved = snap.data();
  if (!saved || saved.uid !== uid) return { error: 'This price has expired. Please tap See price again.' };
  if (typeof saved.expiresAtMs !== 'number' || saved.expiresAtMs < Date.now()) {
    await ref.delete().catch(() => undefined);
    return { error: 'This price has expired. Please tap See price again.' };
  }
  await ref.delete().catch(() => undefined); // one quote = one job
  return {
    type: saved.type,
    pickup: saved.pickup,
    dropoff: saved.dropoff,
    miles: saved.miles,
    minutes: saved.minutes,
    fareCents: saved.fareCents,
    insuranceCents: saved.insuranceCents,
    driverInsuranceCents: saved.driverInsuranceCents,
    night: saved.night,
    label: saved.label,
  } as Quote;
}

// ─── Routes ─────────────────────────────────────────────────────────────────

export function registerV1Routes(app: Express) {
  const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');

  // Profile (create / update your own). Drivers start as "pending" until STEARSafe approves them.
  app.post('/api/v1/profile', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const b = req.body ?? {};
    const name = clean(b.name, 80);
    const phone = clean(b.phone, 30).replace(/[^\d+]/g, '');
    if (!name) return send(res, 400, { error: 'Please enter your name.' });
    const wantsDriver = b.wantsDriver === true;
    // Age group (no birth date stored). Asked once; can't change from adult to teen to dodge rules.
    const ageIn = cleanAgeGroup(b.ageGroup);
    if (ageIn === 'under13') return send(res, 403, { error: TEEN_RULES.under13Message });
    const requestedDriverTypes = Array.isArray(b.driverTypes)
      ? (b.driverTypes as unknown[]).filter((t): t is JobType => JOB_TYPES.includes(t as JobType))
      : [];
    const v = (b.vehicle && typeof b.vehicle === 'object' ? b.vehicle : {}) as Record<string, unknown>;
    const ref = db.collection('users').doc(user.uid);
    const snap = await ref.get();
    const existing = snap.exists ? snap.data()! : {};
    const ageGroup = existing.ageGroup ?? (ageIn === 'teen' || ageIn === 'adult' ? ageIn : null);
    if (!ageGroup) return send(res, 400, { error: 'Please tell us your age group.' });
    if (ageGroup === 'teen' && wantsDriver) return send(res, 403, { error: teenBlocked('drive') });
    const update: Record<string, unknown> = {
      name,
      phone,
      ageGroup,
      email: user.email || existing.email || '',
      roles: { rider: true, driver: wantsDriver || existing.roles?.driver === true },
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (!snap.exists) {
      update.createdAt = FieldValue.serverTimestamp();
      update.identityVerified = false;
      update.approvedDriverTypes = [];
    }
    if (wantsDriver) {
      update.requestedDriverTypes = requestedDriverTypes;
      update.vehicle = {
        make: clean(v.make, 40),
        model: clean(v.model, 40),
        color: clean(v.color, 30),
        plate: clean(v.plate, 15).toUpperCase(),
        year: Number.isInteger(Number(v.year)) && Number(v.year) >= 1980 && Number(v.year) <= new Date().getFullYear() + 1 ? Number(v.year) : null,
        // Set only by STEARSafe after a licensed mechanic's annual inspection (vehicles 5+ years old).
        inspectionAtMs: existing.vehicle?.inspectionAtMs ?? null,
      };
      update.cdlNumberLast4 = clean(b.cdlLast4, 4).replace(/\D/g, '');
      if (!existing.driverStatus) update.driverStatus = 'pending';
    }
    await ref.set(update, { merge: true });
    send(res, 200, { ok: true });
  });

  // Price quote (no job created).
  app.post('/api/v1/quote', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!(await consume('quotes_per_user', 1, user.uid))) return send(res, 429, { error: 'You’ve checked a lot of prices today. Please try again tomorrow, or contact support.' });
    try {
      const q = await buildQuote(req.body ?? {});
      if ('error' in q) return send(res, 400, q);
      // Save the quote so "Request & pay" reuses it instead of calling Google Maps again.
      const ref = await firebase()!.db.collection('quotes').add({
        ...q,
        uid: user.uid,
        expiresAtMs: Date.now() + QUOTE_TTL_MS,
        createdAt: FieldValue.serverTimestamp(),
      });
      send(res, 200, { ...q, quoteId: ref.id });
    } catch {
      send(res, 502, { error: 'Pricing is unavailable right now.' });
    }
  });

  // Create a job and a Stripe Checkout page. Drivers only see it after payment succeeds.
  app.post('/api/v1/jobs', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) {
      return send(res, 503, { error: 'Payments are not set up yet.' });
    }
    const profile = (await db.collection('users').doc(user.uid).get()).data();
    if (!profile) return send(res, 400, { error: 'Please finish your profile first.' });
    if (profile.ageGroup === 'teen' && req.body?.billTo !== 'group') return send(res, 403, { error: teenBlocked('own_booking') });
    const scheduled = parseScheduledFor(req.body?.scheduledForMs);
    if (scheduled && typeof scheduled === 'object') return send(res, 400, scheduled);
    try {
      const q = await quoteForJob(db, user.uid, req.body ?? {});
      if ('error' in q) return send(res, 400, q);
      const ref = db.collection('jobs').doc();
      const firstName = String(profile.name || '').split(' ')[0] || 'Rider';
      const details = cleanDetails(q.type, req.body?.details);
      // Car seats the driver supplies: $10 each on the fare, $5 of it to the driver.
      const seats = seatCharge((details.children as never[]) ?? []);
      // Shared rides: adults only, small parties, no car seats, wheelchair or pets.
      if (details.shared) {
        const no = poolProblem({ passengers: Number(details.passengers) || 1, children: details.children as unknown[], wheelchair: details.wheelchair === true, pet: details.pet, teen: profile.ageGroup === 'teen' });
        if (no) return send(res, 400, { error: no });
      }
      // Pet fee: added to the price, most of it to the driver.
      const pet = details.pet ? PET_FEE : { feeCents: 0, driverCents: 0 };
      // Per-trip insurance: split between rider and driver, or all of it paid by a company that is billed for the ride.
      const quoted = typeof q.insuranceCents === 'number' && typeof q.driverInsuranceCents === 'number'
        ? { riderCents: q.insuranceCents, driverP3Cents: q.driverInsuranceCents, night: q.night === true }
        : tripInsuranceQuote(q.miles, q.minutes, Date.now());
      const billedToCompany = req.body?.billTo === 'group' && (await groupKindFor(db, user.uid)) === 'company';
      const payer = payerForBooking(billedToCompany);
      const shares = insuranceShares(quoted.riderCents + quoted.driverP3Cents, payer);
      const ins = { riderCents: shares.riderCents, driverP3Cents: shares.driverCents, night: quoted.night };
      // Community discount: 5% off the fare (up to $20 a ride, $100 a month), paid from STEARSafe's share, not the driver's.
      const discountCents = communityDiscountCents(q.fareCents, discountLeftCents(profile, req.body?.billTo === 'group'));
      if (discountCents > 0) await db.collection('users').doc(user.uid).update({ [`discountCentsUsed.${monthKey()}`]: FieldValue.increment(discountCents) });
      // Booking fee: $2.99 on every booking, kept by STEARSafe.
      const total = q.fareCents - discountCents + seats.feeCents + pet.feeCents + ins.riderCents + BOOKING_FEE_CENTS;
      // "Safe way home": only for someone whose safety hold is on (they can't drive their own car).
      const holdStatus = profile.safety?.hold?.status;
      const safeWayHome = req.body?.safeWayHome === true && (holdStatus === 'active' || holdStatus === 'countdown');
      // Rider rewards: Silver and up get priority matching (drivers see the request first).
      const priorityRider = tierFor(await riderRides(user.uid)).priority;
      // Favorite driver first: the rider picks one of their saved drivers (by position in their own list).
      const favs: Favorite[] = Array.isArray(profile.favoriteDrivers) ? profile.favoriteDrivers : [];
      const favIdx = Number(req.body?.favorite);
      const preferredDriverId = Number.isInteger(favIdx) && favs[favIdx] && !(profile.blockedUids ?? []).includes(favs[favIdx].driverId) ? favs[favIdx].driverId : null;
      await ref.set({
        type: q.type,
        safeWayHome,
        priorityRider,
        preferredDriverId,
        // Business or personal (the rider confirmed the app's suggestion); company-group rides are business.
        purpose: req.body?.billTo === 'group' && req.body?.purpose === undefined ? 'business' : cleanPurpose(req.body?.purpose),
        purposeNote: clean(req.body?.purposeNote, 80) || null,
        status: 'awaiting_payment',
        riderId: user.uid,
        riderName: firstName,
        pickup: q.pickup,
        dropoff: q.dropoff,
        miles: q.miles,
        minutes: q.minutes,
        fareCents: total,
        seatFeeCents: seats.feeCents,
        petFeeCents: pet.feeCents,
        bookingFeeCents: BOOKING_FEE_CENTS,
        discountCents,
        baseFareCents: q.fareCents,
        insurance: { payer, riderCents: ins.riderCents, driverCents: ins.driverP3Cents, driverP3Cents: ins.driverP3Cents, driverP2Cents: 0, coveredByDriverCents: 0, night: ins.night },
        driverEarningsCents: Math.max(0, driverEarningsCents(q.fareCents) + seats.driverCents + pet.driverCents - ins.driverP3Cents),
        details,
        scheduledForMs: scheduled ?? null,
        paymentStatus: 'unpaid',
        driverId: null,
        // Franchise territory the pickup is in (its operator earns a share of the platform fee).
        ...((await franchiseForPickup(q.pickup)) ?? { franchiseId: null, franchiseSharePct: 0 }),
        createdAt: FieldValue.serverTimestamp(),
        createdAtMs: Date.now(),
        // Deleted after 24 hours if never paid (see server/cleanup.ts).
        unpaidPurgeAfterMs: Date.now() + 24 * 3_600_000,
        updatedAt: FieldValue.serverTimestamp(),
      });
      // Rider pickup PIN: kept where only the server can read it; the rider fetches it, the driver must ask for it.
      if (PIN_JOB_TYPES.includes(q.type)) await db.collection('jobSecrets').doc(ref.id).set({ pin: makePickupPin(), riderId: user.uid, createdAtMs: Date.now() });
      // Family or company group pays: charge the group card now, or hold the ride for an admin's OK.
      if (req.body?.billTo === 'group') {
        const g = await billJobToGroup(db, user.uid, ref.id, total, req.body?.purpose === undefined ? 'business' : cleanPurpose(req.body?.purpose));
        if ('error' in g) {
          await ref.delete();
          return send(res, 400, g);
        }
        return send(res, 201, { jobId: ref.id, fareCents: total, billedTo: 'group', status: g.status === 'paid' ? 'requested' : 'awaiting_approval', why: g.why });
      }
      const session = await stripe('checkout/sessions', {
        mode: 'payment',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(total),
        'line_items[0][price_data][product_data][name]': `STEARSafe ${q.label}${seats.count ? ` + ${seats.count} car seat${seats.count > 1 ? 's' : ''}` : ''}`,
        'line_items[0][price_data][product_data][description]': `${q.pickup.label} → ${q.dropoff.label}`.slice(0, 300),
        client_reference_id: ref.id,
        'metadata[jobId]': ref.id,
        'payment_intent_data[metadata][jobId]': ref.id,
        success_url: `${appUrl()}/?paid=${ref.id}`,
        cancel_url: `${appUrl()}/?cancelled=${ref.id}`,
      });
      await ref.update({ checkoutSessionId: session.id, checkoutUrl: session.url });
      send(res, 201, { jobId: ref.id, checkoutUrl: session.url, fareCents: total });
    } catch (err) {
      console.error('[v1] create job failed:', err instanceof Error ? err.message : err);
      send(res, 502, { error: 'Could not start payment. Please try again.' });
    }
  });

  // Stripe webhook: marks jobs paid so drivers can see them.
  app.post('/api/v1/stripe/webhook', async (req: Request, res: Response) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    const raw = (req as RawBodyRequest).rawBody;
    const sig = String(req.headers['stripe-signature'] || '');
    if (!secret || !raw || !verifyStripeSignature(raw, sig, secret)) {
      return send(res, 400, { error: 'Invalid signature' });
    }
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not configured' });
    const event = req.body as { type?: string; data?: { object?: Record<string, any> } };
    const obj = event.data?.object || {};
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && String(obj.metadata?.kind || '').startsWith('foodhub_')) {
      const { handleFoodhubPayment } = await import('./foodhub.ts');
      await handleFoodhubPayment(obj).catch((e) => console.error('[foodhub] payment record failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && obj.metadata?.kind === 'fare_split') {
      await handleSplitPayment(obj).catch((e) => console.error('[split] payment record failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && obj.metadata?.kind === 'carshare') {
      const bookingId = String(obj.metadata?.bookingId || '');
      if (bookingId) await recordPaidRental(bookingId, String(obj.payment_intent || '')).catch((e) => console.error('[v1] rental record failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && obj.metadata?.kind === 'car_seat') {
      const jobId = String(obj.metadata?.jobId || '');
      const seat = String(obj.metadata?.seat || '');
      if (jobId) {
        const jref = fb.db.collection('jobs').doc(jobId);
        await fb.db.runTransaction(async (tx) => {
          const j = (await tx.get(jref)).data();
          if (!j || (j.seatExtras || []).some((x: { sessionId: string }) => x.sessionId === obj.id)) return;
          const children = [...cleanChildren(j.details?.children), ...cleanChildren([{ seat, source: 'driver' }])];
          tx.update(jref, {
            'details.children': children,
            fareCents: (j.fareCents ?? 0) + CAR_SEAT.feeCents,
            seatFeeCents: (j.seatFeeCents ?? 0) + CAR_SEAT.feeCents,
            driverEarningsCents: (j.driverEarningsCents ?? 0) + CAR_SEAT.driverCents,
            seatExtras: [...(j.seatExtras || []), { sessionId: String(obj.id), paymentIntentId: String(obj.payment_intent || ''), cents: CAR_SEAT.feeCents, seat }],
            seatRequest: FieldValue.delete(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        }).catch((e) => console.error('[v1] car seat record failed:', e));
      }
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.mode === 'setup' && obj.metadata?.kind === 'group_card') {
      const groupId = String(obj.metadata?.groupId || '');
      if (groupId) await recordGroupCard(groupId, String(obj.setup_intent || '')).catch((e) => console.error('[v1] group card failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && obj.metadata?.kind === 'translator_pass') {
      const uid = String(obj.metadata?.uid || '');
      const days = Math.floor(Number(obj.metadata?.days));
      if (uid && days >= 1) await recordTranslatorPass(uid, days).catch((e) => console.error('[v1] translator pass failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid' && obj.metadata?.kind === 'tip') {
      const jobId = String(obj.metadata?.jobId || '');
      const cents = Math.round(Number(obj.amount_total ?? obj.metadata?.tipCents));
      if (jobId && cents > 0) await recordPaidTip(jobId, cents, String(obj.payment_intent || '')).catch((e) => console.error('[v1] tip record failed:', e));
      return send(res, 200, { received: true });
    }
    if (event.type === 'checkout.session.completed' && obj.payment_status === 'paid') {
      const jobId = String(obj.metadata?.jobId || obj.client_reference_id || '');
      if (jobId) {
        const ref = fb.db.collection('jobs').doc(jobId);
        await fb.db.runTransaction(async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists || snap.data()!.status !== 'awaiting_payment') return;
          const j = snap.data()!;
          tx.update(ref, {
            status: 'requested',
            requestedAtMs: Date.now(),
            priority: isPriorityJob({ type: j.type, pickup: j.pickup, dropoff: j.dropoff, safeWayHome: j.safeWayHome === true }),
            paymentStatus: 'paid',
            paymentIntentId: String(obj.payment_intent || ''),
            paidAt: FieldValue.serverTimestamp(),
            updatedAt: FieldValue.serverTimestamp(),
          });
        });
      }
    }
    send(res, 200, { received: true });
  });

  // Daily pre-trip vehicle check. Saves only the time and pass/fail (photos never leave the phone).
  app.post('/api/v1/driver/vehicle-check', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('users').doc(user.uid);
    const driver = (await ref.get()).data();
    if (!driver?.driverStatus) return send(res, 403, { error: 'Only drivers do the vehicle check.' });
    const offersSeats = Object.values(cleanDriverSeats(driver.carSeats)).some((n) => Number(n) > 0);
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const r = gradeInspection(answers, offersSeats);
    if ('error' in r) return send(res, 400, { error: r.error });
    await ref.update({ vehicleCheck: { atMs: r.atMs, passed: r.passed, problems: r.problems } });
    send(res, 200, r);
  });

  // Driver accepts an open job.
  app.post('/api/v1/jobs/:id/accept', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const driver = (await db.collection('users').doc(user.uid).get()).data();
    const requireId = process.env.REQUIRE_DRIVER_ID_VERIFICATION !== 'false';
    if (!driver || driver.driverStatus !== 'approved') {
      return send(res, 403, { error: 'Your driver account is not approved yet.' });
    }
    if (requireId && driver.identityVerified !== true) {
      return send(res, 403, { error: 'Please complete ID verification before accepting jobs.' });
    }
    // Michigan TNC rules (2016 PA 345): age 19+, valid license, yearly background check and driving record,
    // annual inspection for 5+ year-old vehicles, no open zero-tolerance report.
    if (enforceTncRules()) {
      const elig = eligibilityFromUser(driver);
      if (!elig.eligible) return send(res, 403, { error: elig.reasons[0], reasons: elig.reasons, code: 'tnc_rules' });
    }
    // Patent claims 1 and 4: a passed voice check (at start of duty and every 2 hours) and no safety hold.
    const gate = await driverSafetyGate(user.uid);
    if (!gate.ok) return send(res, 403, { error: gate.error, code: 'safety_check' });
    // Daily pre-trip vehicle check (every 24 hours). Set REQUIRE_DAILY_VEHICLE_CHECK=false to switch off.
    if (process.env.REQUIRE_DAILY_VEHICLE_CHECK !== 'false' && !inspectionCurrent(driver.vehicleCheck)) {
      return send(res, 403, { error: 'Please do your daily vehicle check first (Driver screen → Daily vehicle check).', code: 'vehicle_check' });
    }
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const acceptFix = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0) ? { lat, lng } : null;
    const ref = db.collection('jobs').doc(String(req.params.id));
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const job = snap.data();
        if (!job) throw new Error('This job no longer exists.');
        if (job.status !== 'requested' || job.driverId) throw new Error('Another driver already took this job.');
        if (!(driver.approvedDriverTypes || []).includes(job.type)) throw new Error('You are not approved for this job type.');
        if (job.riderId === user.uid) throw new Error('You cannot accept your own request.');
        // Never match again: either person blocked the other after an earlier trip.
        const rider = (await db.collection('users').doc(job.riderId).get()).data();
        if (blockedPair({ uid: user.uid, blockedUids: driver.blockedUids }, { uid: job.riderId, blockedUids: rider?.blockedUids })) throw new Error('This job isn’t available to you.');
        if (!favoriteMayAccept({ preferredDriverId: job.preferredDriverId, requestedAtMs: job.requestedAtMs }, user.uid, Date.now())) throw new Error('The rider asked for their favorite driver first. If they don’t take it, it opens to you within 2 minutes.');
        if (!driverTakesPet(driver.acceptsPets, cleanPet(job.details?.pet))) throw new Error('This ride has a pet. Turn on “I accept pets” in Settings to take pet rides.');
        if (!driverHasSeats(cleanDriverSeats(driver.carSeats), cleanChildren(job.details?.children))) throw new Error('This ride needs car seats you haven’t listed. Add them under Settings → Car seats I carry.');
        // Michigan law (MCL 257.2133): the rider must see the driver's picture before getting in.
        if (job.type === 'ride' && enforceTncRules() && !driver.photo) throw new Error('Add your profile photo in Settings before accepting rides. Michigan law requires riders to see it.');
        // Patent claim 4: priority jobs (airport, medical, escort) open first to the safest drivers.
        const opened = job.requestedAtMs ?? job.createdAt?.toMillis?.() ?? 0;
        if (job.priority && !canSeeJob(gate.tier, true, opened)) {
          const wait = Math.ceil((opened + firstLookDelayMs(gate.tier, true) - Date.now()) / 1000);
          throw new Error(`This priority job opens to your safety tier in ${wait} seconds.`);
        }
        const v = driver.vehicle || {};
        tx.update(ref, {
          status: 'accepted',
          driverId: user.uid,
          driverName: String(driver.name || '').split(' ')[0] || 'Driver',
          driverVehicle: [v.color, v.make, v.model].filter(Boolean).join(' '),
          driverPhoto: typeof driver.photo === 'string' ? driver.photo : null,
          driverRating: driver.ratingCount ? Math.round((driver.ratingSum / driver.ratingCount) * 10) / 10 : null,
          driverPlate: v.plate || '',
          // Complimentary items: only on rides over $10, and only if the driver accepted "with complimentary items".
          driverCourtesy: job.type === 'ride' && courtesyOffered(job.baseFareCents ?? job.fareCents ?? 0, req.body?.courtesy === true, cleanCourtesy(driver.courtesyItems)) ? cleanCourtesy(driver.courtesyItems) : [],
          acceptedAt: FieldValue.serverTimestamp(),
          acceptedAtMs: Date.now(),
          driverTier: gate.tier,
          // Patent claim 3: the acceptance is the start of business miles (the drive to the pickup counts).
          tax: { acceptFix, pickupMiles: 0, tripMiles: 0, milesMeasured: false, tollsCents: 0, parkingCents: 0, tipsCents: 0 },
          updatedAt: FieldValue.serverTimestamp(),
        });
      });
      // A driver who takes a job leaves the airport queue.
      await db.collection('airportQueue').doc(user.uid).delete().catch(() => {});
      // The driver pays the whole trip insurance: refund the rider's half to their card.
      if (driver.payAllInsurance === true) {
        await driverTakesInsurance(db, String(req.params.id)).catch((e) => console.error('[insurance] driver-pays refund failed:', e instanceof Error ? e.message : e));
      }
      // Shared ride: add one more rider going the same way, if there is one.
      const poolWith = await tryPool(db, String(req.params.id), user.uid).catch((e) => {
        console.error('[pool] match failed:', e instanceof Error ? e.message : e);
        return null;
      });
      send(res, 200, { ok: true, poolWith });
    } catch (err) {
      send(res, 409, { error: err instanceof Error ? err.message : 'Could not accept the job.' });
    }
  });

  // Rider: what cancelling now would cost, shown before they confirm.
  app.get('/api/v1/jobs/:id/cancel-quote', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const job = (await db.collection('jobs').doc(String(req.params.id)).get()).data();
    if (!job || job.riderId !== user.uid) return send(res, 404, { error: 'Job not found.' });
    const q = riderCancelQuote(job, Date.now(), String(req.query?.reason || '') || undefined);
    send(res, 200, { feeCents: job.paymentStatus === 'paid' ? q.feeCents : 0, why: q.why });
  });

  // Driver moves the job forward; rider can cancel (fee rules in shared/trip/cancellation.ts); driver can mark a no-show.
  app.post('/api/v1/jobs/:id/status', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const next = String(req.body?.status || '');
    const snap = await ref.get();
    const job = snap.data();
    if (!job) return send(res, 404, { error: 'Job not found.' });

    if (next === 'cancelled' || next === 'no_show') {
      const byRider = next === 'cancelled';
      if (byRider && job.riderId !== user.uid) return send(res, 403, { error: 'Only the rider can cancel.' });
      if (!byRider && job.driverId !== user.uid) return send(res, 403, { error: 'This is not your job.' });
      if (byRider && !RIDER_CAN_CANCEL.includes(job.status)) return send(res, 409, { error: 'This job can no longer be cancelled.' });
      const reasonKey = String(req.body?.reason || '');
      const reason = CANCEL_REASONS.some((x) => x.key === reasonKey) ? reasonKey : null;
      let feeCents = 0;
      let why = '';
      if (byRider) {
        const q = riderCancelQuote(job, Date.now(), reason ?? undefined);
        feeCents = q.feeCents;
        why = q.why;
      } else if (reasonKey === 'no_car_seat') {
        // A child is at the pickup without a car seat and none is available: the ride can't start.
        if (job.status !== 'arrived') return send(res, 409, { error: 'You can do this only after arriving at the pickup.' });
        feeCents = Math.min(job.fareCents ?? 0, cancelFeeCents(job.miles ?? 0, drivenMiles(job, Date.now()), CANCEL_POLICY.noShowMinCents));
        why = 'A child was riding without a car seat and none was available. For the child’s safety, the ride couldn’t start.';
      } else {
        const q = noShowQuote(job, Date.now());
        if (!q.allowed) return send(res, 409, { error: q.waitLeftMs > 0 ? `Please wait ${Math.ceil(q.waitLeftMs / 60000)} more minute(s) before marking a no-show.` : 'You can mark a no-show only after arriving at the pickup.' });
        feeCents = q.feeCents;
        why = 'The rider didn’t come out after the driver waited 10 minutes.';
      }
      let paymentStatus = job.paymentStatus;
      if (job.paymentStatus !== 'paid') feeCents = 0;
      if (job.paymentStatus === 'paid' && job.paymentIntentId) {
        // Shares already refunded (split fare, shared-ride discount) are not refunded twice.
        const refundCents = Math.max(0, (job.fareCents ?? 0) - feeCents - (Number(job.refundedCents) || 0));
        try {
          if (refundCents > 0) {
            await stripe('refunds', { payment_intent: job.paymentIntentId, amount: String(refundCents) }, `refund-cancel-${ref.id}`);
          }
          paymentStatus = feeCents > 0 ? 'partially_refunded' : 'refunded';
          // A refunded group ride no longer counts toward the group's monthly limits.
          if (job.billing?.groupId && refundCents > 0) await addGroupSpend(db, job.billing.groupId, job.riderId, -refundCents).catch(() => {});
        } catch (err) {
          console.error('[v1] refund failed:', err instanceof Error ? err.message : err);
          return send(res, 502, { error: 'Cancel failed because the refund could not be issued. Please contact support.' });
        }
      }
      const cancellation = { by: byRider ? 'rider' : 'driver_no_show', reason: !byRider && reasonKey === 'no_car_seat' ? 'no_car_seat' : reason, feeCents, why, atMs: Date.now() };
      await db.collection('jobSecrets').doc(ref.id).delete().catch(() => {});
      await ref.update({ status: 'cancelled', paymentStatus, cancellation, cancelledAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(), driverLoc: FieldValue.delete(), ...tripDeadlines(Date.now()) });
      if (reason === 'safety') {
        await db.collection('safetyReports').add({ jobId: ref.id, uid: user.uid, kind: 'cancel_for_safety', createdAt: FieldValue.serverTimestamp(), atMs: Date.now() }).catch(() => {});
      }
      // The whole cancellation or no-show fee goes to the driver.
      if (feeCents > 0 && job.driverId) await payCancelFeeForJob(ref.id).catch(() => {});
      return send(res, 200, { ok: true, paymentStatus, feeCents, why });
    }

    if (job.driverId !== user.uid) return send(res, 403, { error: 'This is not your job.' });
    if (DRIVER_NEXT[job.status] !== next) return send(res, 409, { error: `Cannot change from ${job.status} to ${next}.` });
    if (next === 'in_progress') {
      const secret = (await db.collection('jobSecrets').doc(ref.id).get()).data();
      if (secret && String(req.body?.pin ?? '').trim() !== secret.pin) {
        return send(res, 400, { error: 'Ask the rider for their 4-digit pickup PIN. If it doesn’t match, don’t start the trip: this may not be your rider.', code: 'pin' });
      }
    }
    if (next === 'in_progress' && cleanChildren(job.details?.children).length && req.body?.seatsBuckled !== true) {
      return send(res, 400, { error: 'Confirm every child is buckled into the right car seat before starting the trip.' });
    }
    let delivery: { receivedBy: string } | null = null;
    if (next === 'completed') {
      const d = validateDelivery(job.type, req.body?.delivery);
      if (d && 'error' in d) return send(res, 400, d);
      delivery = d;
    }
    const stamp: Record<string, unknown> = { status: next, updatedAt: FieldValue.serverTimestamp() };
    if (delivery) stamp.delivery = { ...delivery, atMs: Date.now() };
    stamp[`${next}At`] = FieldValue.serverTimestamp();
    stamp[`${next}AtMs`] = Date.now();
    // Privacy: details wiped 24 h after the trip; the legally required record deleted after 13 months.
    if (next === 'completed') Object.assign(stamp, tripDeadlines(Date.now()));
    if (next === 'in_progress') await db.collection('jobSecrets').doc(ref.id).delete().catch(() => {}); // PIN used: delete it
    // Food Safety Hub delivery: the driver picked it up / delivered it.
    if (job.foodOrderId && next === 'in_progress') await db.collection('foodOrders').doc(job.foodOrderId).update({ status: 'out_for_delivery' }).catch(() => {});
    if (job.foodOrderId && next === 'completed') { const { foodDeliveryCompleted } = await import('./foodhub.ts'); await foodDeliveryCompleted(job.foodOrderId).catch(() => {}); }
    // Privacy: the driver's live position is shared only on the way to pickup.
    if (next === 'in_progress' || next === 'completed') stamp.driverLoc = FieldValue.delete();
    // Patent claim 3: miles measured by the phone's GPS for this leg, plus tolls/parking the driver paid.
    const leg = taxLeg(req.body?.trip, job);
    if (leg) {
      const t = { ...(job.tax || {}) };
      if (next === 'arrived') t.pickupMiles = leg.miles;
      if (next === 'completed') {
        t.tripMiles = leg.miles;
        t.tollsCents = leg.tollsCents;
        t.parkingCents = leg.parkingCents;
      }
      t.milesMeasured = leg.measured && (next === 'arrived' || t.milesMeasured !== false);
      stamp.tax = t;
      // Driver's Period 2 insurance for the drive to the pickup.
      if (next === 'arrived' && job.insurance && !job.insurance.driverP2Cents) {
        const mins = job.acceptedAtMs ? Math.max(0, (Date.now() - job.acceptedAtMs) / 60_000) : 0;
        const p2 = pickupLegInsuranceCents(leg.miles, mins, job.insurance.night === true);
        stamp.insurance = { ...job.insurance, driverP2Cents: p2, driverCents: (job.insurance.driverP3Cents ?? 0) + p2 };
        stamp.driverEarningsCents = Math.max(0, (job.driverEarningsCents ?? 0) - p2);
      }
    } else if (next === 'completed') {
      stamp.tax = { ...(job.tax || {}), tripMiles: job.miles ?? 0, milesMeasured: false };
    }
    await ref.update(stamp);
    if (next === 'completed') {
      const done = (await ref.get()).data() ?? job;
      await recordFranchiseShare(ref.id, done).catch(() => {});
      // Insurance pool ledger: what this trip paid toward coverage.
      if (done.insurance) {
        await db.collection('insurancePool').doc(ref.id).set({
          jobId: ref.id, type: done.type, riderCents: done.insurance.riderCents ?? 0, driverCents: done.insurance.driverCents ?? 0,
          totalCents: (done.insurance.riderCents ?? 0) + (done.insurance.driverCents ?? 0), night: done.insurance.night === true,
          month: new Date().toISOString().slice(0, 7), atMs: Date.now(),
        }).catch(() => {});
      }
      // Pay the driver their share through Stripe Connect (held until they finish payout setup).
      await payDriverForJob(ref.id).catch(() => {});
    }
    send(res, 200, { ok: true });
  });

  // SOS log (the rider/driver calls 911 and texts contacts from the app itself).
  // Rider's private "How's your ride?" answer. "help" files a safety report for the safety team; the driver isn't told.
  // Driver: which car seats they carry (they earn $5 for each one a family uses).
  app.post('/api/v1/driver/car-seats', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const carSeats = cleanDriverSeats(req.body?.carSeats);
    await db.collection('users').doc(user.uid).set({ carSeats }, { merge: true });
    send(res, 200, { carSeats });
  });

  // Driver at pickup: a child is here without a car seat, and I have one. The rider gets a $10 payment request.
  app.post('/api/v1/jobs/:id/add-car-seat', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job || job.driverId !== user.uid) return send(res, 404, { error: 'Job not found.' });
    if (job.status !== 'arrived') return send(res, 409, { error: 'You can add a car seat only at the pickup.' });
    const seat = String(req.body?.seat || '') as SeatType;
    if (!SEAT_TYPES.some((t) => t.key === seat)) return send(res, 400, { error: 'Choose the kind of seat.' });
    const driver = (await db.collection('users').doc(user.uid).get()).data() ?? {};
    const children = cleanChildren(job.details?.children);
    const wanted = [...children, { seat, source: 'driver' as const }];
    if (!driverHasSeats(cleanDriverSeats(driver.carSeats), wanted)) return send(res, 409, { error: `You don’t have a spare ${seatLabel(seat).toLowerCase()} listed. If no seat is available, end the trip with “No car seat”.` });
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
    try {
      const session = await stripe('checkout/sessions', {
        mode: 'payment',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(CAR_SEAT.feeCents),
        'line_items[0][price_data][product_data][name]': `Car seat from your driver: ${seatLabel(seat)}`,
        client_reference_id: ref.id,
        'metadata[kind]': 'car_seat',
        'metadata[jobId]': ref.id,
        'metadata[seat]': seat,
        'payment_intent_data[metadata][jobId]': ref.id,
        success_url: `${appUrl()}/?seatPaid=${ref.id}`,
        cancel_url: `${appUrl()}/`,
      });
      await ref.update({ seatRequest: { seat, checkoutUrl: session.url, sessionId: session.id, atMs: Date.now() }, updatedAt: FieldValue.serverTimestamp() });
      send(res, 200, { ok: true });
    } catch (err) {
      console.error('[v1] car seat request failed:', err instanceof Error ? err.message : err);
      send(res, 502, { error: 'Could not send the car seat request. Please try again.' });
    }
  });

  app.post('/api/v1/jobs/:id/checkin', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job || job.riderId !== user.uid) return send(res, 404, { error: 'Trip not found.' });
    const answer = req.body?.answer === 'help' ? 'help' : 'ok';
    await ref.update({ lastCheckInAtMs: Date.now(), ...(answer === 'help' ? { riderAskedForHelpAtMs: Date.now() } : {}) });
    if (answer === 'help') {
      const lat = num(req.body?.lat), lng = num(req.body?.lng);
      await db.collection('safetyReports').add({ jobId: ref.id, uid: user.uid, driverId: job.driverId ?? null, kind: 'ride_check_in_help', lat: lat ?? null, lng: lng ?? null, createdAt: FieldValue.serverTimestamp(), atMs: Date.now() });
      console.warn(`[SAFETY] rider asked for help during trip ${ref.id}`);
    }
    send(res, 200, { ok: true, answer });
  });

  app.post('/api/v1/sos', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const b = req.body ?? {};
    const lat = num(b.lat);
    const lng = num(b.lng);
    const okLat = lat !== null && Math.abs(lat) <= 90 ? lat : null;
    const okLng = lng !== null && Math.abs(lng) <= 180 ? lng : null;
    const kind = ['silent', 'safe_word', 'deaf_help'].includes(b.kind) ? (b.kind as 'silent' | 'safe_word' | 'deaf_help') : 'button';
    const jobId = clean(b.jobId, 60) || null;
    const ref = await db.collection('sos').add({ uid: user.uid, jobId, kind, lat: okLat, lng: okLng, createdAt: FieldValue.serverTimestamp(), atMs: Date.now() });
    console.warn(`[SOS] ${ref.id} uid=${user.uid} kind=${kind} job=${jobId || '-'} ${okLat},${okLng}`);
    // Silent SOS / safe word / SOS HELP: STEARSafe texts the person's emergency contacts for them (numbers come from
    // their phone for this one message and are never stored).
    let contactsTexted = 0;
    if (kind !== 'button' && Array.isArray(b.contacts) && b.contacts.length) {
      if (!(await consume('crash_per_user', 1, `sos-${user.uid}`))) return send(res, 429, { error: 'Emergency texts are limited per day. Call or text 911.' });
      const phones = [...new Set((b.contacts as { phone?: unknown }[]).slice(0, 5).map((c) => normalizeUsPhone(c?.phone)).filter(Boolean) as string[])];
      const name = String((await db.collection('users').doc(user.uid).get()).data()?.name || 'Your contact').split(' ')[0];
      const text = silentSosText(name, kind, okLat !== null && okLng !== null ? `https://maps.google.com/?q=${okLat},${okLng}` : null);
      const r = await sendAlert([{ msg: { title: 'STEARSafe emergency', body: text, sms: text }, to: phones.map((phone) => ({ phone })) }], { urgent: true, vehicleId: `sos-${user.uid}`, kind: `sos_${kind}` });
      contactsTexted = r.sms;
      if (jobId) await db.collection('safetyReports').add({ jobId, uid: user.uid, kind: `sos_${kind}`, lat: okLat, lng: okLng, atMs: Date.now() });
    }
    send(res, 201, { logged: true, id: ref.id, contactsTexted, emergencyServicesContacted: false });
  });

  // Rider's business trips for taxes (CSV). Only trips still on record (STEARSafe keeps trip records 13 months).
  app.get('/api/v1/rider/business-trips.csv', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const snap = await firebase()!.db.collection('jobs').where('riderId', '==', user.uid).where('status', '==', 'completed').get();
    const year = Number(req.query.year) || new Date().getFullYear();
    const trips = snap.docs.map((d) => d.data()).filter((j) => new Date(j.completedAtMs ?? 0).getFullYear() === year)
      .map((j) => ({ completedAtMs: j.completedAtMs, service: RATES[j.type as JobType]?.label ?? 'Ride', from: j.pickup?.label ?? '', to: j.dropoff?.label ?? '', miles: Number(j.miles) || 0, fareCents: (j.fareCents ?? 0) + (j.tipCents ?? 0), refundedCents: j.paymentStatus === 'refunded' ? (j.fareCents ?? 0) : Number(j.refundedCents) || 0, purpose: j.purpose, note: j.purposeNote ?? '' }));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    const purpose = req.query.purpose === 'medical' ? 'medical' : 'business';
    res.setHeader('Content-Disposition', `attachment; filename="STEARSafe-${purpose}-trips-${year}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(businessTripsCsv(trips, purpose));
  });

  // Rider pickup PIN (rider only). The driver must hear it from the rider to start the trip.
  app.get('/api/v1/jobs/:id/pin', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const secret = (await firebase()!.db.collection('jobSecrets').doc(String(req.params.id)).get()).data();
    if (!secret || secret.riderId !== user.uid) return send(res, 404, { error: 'No PIN for this trip.' });
    send(res, 200, { pin: secret.pin });
  });

  // Favorite drivers: saved on the rider's own account from a finished trip. Drivers never see who saved them.
  app.post('/api/v1/jobs/:id/favorite', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const job = (await db.collection('jobs').doc(String(req.params.id)).get()).data();
    if (!job || job.riderId !== user.uid || !job.driverId) return send(res, 404, { error: 'Trip not found.' });
    if (job.status !== 'completed') return send(res, 409, { error: 'You can save a driver after the trip ends.' });
    const me = db.collection('users').doc(user.uid);
    const u = (await me.get()).data() ?? {};
    if ((u.blockedUids ?? []).includes(job.driverId)) return send(res, 409, { error: 'You chose never to match with this driver.' });
    const list: Favorite[] = Array.isArray(u.favoriteDrivers) ? u.favoriteDrivers : [];
    const next = req.body?.on === false
      ? list.filter((f) => f.driverId !== job.driverId)
      : addFavorite(list, { driverId: job.driverId, firstName: String(job.driverName || 'Driver').split(' ')[0], vehicle: String(job.driverVehicle || ''), addedAtMs: Date.now() });
    await me.set({ favoriteDrivers: next }, { merge: true });
    send(res, 200, { favorites: next.map((f) => ({ firstName: f.firstName, vehicle: f.vehicle })), max: FAVORITES.max });
  });

  app.get('/api/v1/favorites', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const list: Favorite[] = (await firebase()!.db.collection('users').doc(user.uid).get()).data()?.favoriteDrivers ?? [];
    // The driver's account id stays on the server: the app refers to a favorite by its place in the list.
    send(res, 200, { favorites: list.map((f) => ({ firstName: f.firstName, vehicle: f.vehicle })) });
  });

  app.post('/api/v1/favorites/remove', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const me = firebase()!.db.collection('users').doc(user.uid);
    const list: Favorite[] = (await me.get()).data()?.favoriteDrivers ?? [];
    const i = Number(req.body?.index);
    await me.set({ favoriteDrivers: list.filter((_, k) => k !== i) }, { merge: true });
    send(res, 200, { ok: true });
  });

  // Driver: free courtesy items they carry (shown to riders on the trip; never sold through STEARSafe).
  app.post('/api/v1/driver/courtesy', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const items = cleanCourtesy(req.body?.items);
    await firebase()!.db.collection('users').doc(user.uid).set({ courtesyItems: items }, { merge: true });
    send(res, 200, { items });
  });

  // Never match again: either person on a finished trip can block the other. Private: the other person isn't told.
  app.post('/api/v1/jobs/:id/never-match', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const job = (await db.collection('jobs').doc(String(req.params.id)).get()).data();
    if (!job || (job.riderId !== user.uid && job.driverId !== user.uid)) return send(res, 404, { error: 'Trip not found.' });
    if (!['completed', 'cancelled'].includes(job.status)) return send(res, 409, { error: 'You can do this after the trip ends.' });
    const other = job.riderId === user.uid ? job.driverId : job.riderId;
    if (!other) return send(res, 409, { error: 'Nobody to block on this trip.' });
    const me = db.collection('users').doc(user.uid);
    const list: string[] = (await me.get()).data()?.blockedUids ?? [];
    if (!list.includes(other)) await me.set({ blockedUids: [...list, other].slice(-MAX_BLOCKS) }, { merge: true });
    if (req.body?.reportSafety === true) await db.collection('safetyReports').add({ jobId: String(req.params.id), uid: user.uid, kind: 'never_match', atMs: Date.now() });
    send(res, 200, { blocked: true });
  });

  // ID + selfie verification (Stripe Identity). The result is saved to the user's profile by the server.
  app.post('/api/v1/verification/start', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    for (const value of Object.values(req.body ?? {})) {
      if (typeof value === 'string' && value.length > 200) {
        return send(res, 400, { error: 'STEARSafe does not accept biometric data on its servers.' });
      }
    }
    if (req.body?.kind === 'voice') {
      return send(res, 503, { status: 'not_configured', message: 'Voice verification is not available yet.' });
    }
    if (process.env.IDENTITY_PROVIDER?.trim() !== 'stripe_identity' || !process.env.STRIPE_SECRET_KEY) {
      return send(res, 503, { status: 'not_configured', message: 'Face and ID verification is not switched on yet.' });
    }
    try {
      const form: Record<string, string> = {
        type: 'document',
        'options[document][require_matching_selfie]': 'true',
        'options[document][require_live_capture]': 'true',
        'metadata[uid]': user.uid,
      };
      if (appUrl().startsWith('https://')) form.return_url = `${appUrl()}/?verified=1`;
      const session = await stripe('identity/verification_sessions', form);
      send(res, 201, { status: 'started', sessionId: session.id, url: session.url });
    } catch {
      send(res, 502, { status: 'error', message: 'Could not start verification. Please try again.' });
    }
  });

  app.get('/api/v1/verification/status/:sessionId', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const sessionId = String(req.params.sessionId || '');
    if (!/^vs_[A-Za-z0-9]+$/.test(sessionId)) return send(res, 400, { error: 'Invalid session id.' });
    try {
      const session = await stripeGet(`identity/verification_sessions/${encodeURIComponent(sessionId)}`);
      if (session.metadata?.uid !== user.uid) return send(res, 403, { error: 'Not your verification.' });
      const status = session.status === 'verified' ? 'verified' : String(session.status || 'unknown');
      if (status === 'verified') {
        // Keep only what Michigan's rules need: 19+ and the license type/expiry. The birth date itself is not stored.
        const facts = await identityFacts(sessionId).catch(() => ({}));
        await firebase()!.db.collection('users').doc(user.uid).set(
          { identityVerified: true, identityVerifiedAt: FieldValue.serverTimestamp(), ...facts },
          { merge: true }
        );
      }
      send(res, 200, { sessionId, status });
    } catch {
      send(res, 502, { status: 'error' });
    }
  });

  // Download my data (privacy policy: you can get a copy). Everything STEARSafe keeps about this account, as JSON.
  // Other people's personal details in shared trips are left out (only their first name, as shown in the app).
  // Community discount on/off (on the rider's word; which group is never asked or stored).
  app.post('/api/v1/account/community-discount', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const on = req.body?.on === true;
    await firebase()!.db.collection('users').doc(user.uid).set({ communityDiscount: { on, changedAtMs: Date.now() } }, { merge: true });
    send(res, 200, { ok: true, on });
  });

  app.get('/api/v1/account/my-data', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!(await consume('export_per_user', 1, user.uid))) return send(res, 429, { error: 'You can download your data 5 times a day.' });
    const fb = firebase()!;
    const db = fb.db;
    const plain = (d: { id: string; data: () => unknown }) => ({ id: d.id, ...JSON.parse(JSON.stringify(d.data() ?? {})) });
    const firstName = (n: unknown) => (typeof n === 'string' ? n.split(' ')[0] : null);
    const [me, rider, driver, checks, expenses, owned, rented, listings, bookOwn, bookRent, vendors] = await Promise.all([
      db.collection('users').doc(user.uid).get(),
      db.collection('jobs').where('riderId', '==', user.uid).get(),
      db.collection('jobs').where('driverId', '==', user.uid).get(),
      db.collection('users').doc(user.uid).collection('safetyChecks').get(),
      db.collection('users').doc(user.uid).collection('taxExpenses').get(),
      db.collection('vehicles').where('ownerId', '==', user.uid).get(),
      db.collection('vehicles').where('renterId', '==', user.uid).get(),
      db.collection('carShareListings').where('ownerId', '==', user.uid).get(),
      db.collection('carShareBookings').where('ownerId', '==', user.uid).get(),
      db.collection('carShareBookings').where('renterId', '==', user.uid).get(),
      db.collection('foodVendors').where('ownerUid', '==', user.uid).get(),
    ]);
    const profile = plain(me) as Record<string, unknown>;
    // Never export server-side secrets or keys.
    for (const k of ['stripeAccountId', 'stripeCustomerId', 'pushTokens', 'apiKeyHash']) delete profile[k];
    const trip = (d: { id: string; data: () => unknown }, as: 'rider' | 'driver') => {
      const j = plain(d) as Record<string, unknown>;
      if (as === 'rider') { j.driverName = firstName(j.driverName); delete j.driverPhoto; delete j.driverLoc; }
      else { j.riderName = firstName(j.riderName); delete j.riderPhone; }
      return j;
    };
    res.setHeader('Content-Disposition', `attachment; filename="STEARSafe-my-data-${new Date().toISOString().slice(0, 10)}.json"`);
    send(res, 200, {
      exportedAt: new Date().toISOString(),
      note: 'This is everything STEARSafe keeps for your account. Voice and face recordings are never stored, so they are not here. Health and wellness notes stay on your phone only.',
      profile,
      tripsAsRider: rider.docs.map((d) => trip(d, 'rider')),
      tripsAsDriver: driver.docs.map((d) => trip(d, 'driver')),
      safetyCheckResults: checks.docs.map(plain),
      taxExpenses: expenses.docs.map(plain),
      vehiclesOwned: owned.docs.map(plain),
      vehiclesRented: rented.docs.map(plain),
      carShareListings: listings.docs.map(plain),
      carShareBookings: [...bookOwn.docs, ...bookRent.docs].map(plain),
      foodHubVendors: vendors.docs.map(plain),
    });
  });

  // Delete account (required by Apple). Trip records keep no name after deletion.
  app.post('/api/v1/account/delete', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const fb = firebase()!;
    const riderJobs = await fb.db.collection('jobs').where('riderId', '==', user.uid).get();
    const driverJobs = await fb.db.collection('jobs').where('driverId', '==', user.uid).get();
    const busy = ['requested', 'accepted', 'arrived', 'in_progress'];
    if ([...riderJobs.docs, ...driverJobs.docs].some((d) => busy.includes(d.data().status))) {
      return send(res, 409, { error: 'Please finish or cancel your active trip first.' });
    }
    const batch = fb.db.batch();
    riderJobs.forEach((d) => batch.update(d.ref, { riderName: 'Deleted user' }));
    driverJobs.forEach((d) => batch.update(d.ref, { driverName: 'Deleted user', driverPlate: '', driverPhoto: null }));
    batch.delete(fb.db.collection('users').doc(user.uid));
    batch.delete(fb.db.collection('airportQueue').doc(user.uid));
    await batch.commit();
    // Voice-check results and tax expenses live under the user and are removed too.
    for (const sub of ['safetyChecks', 'taxExpenses']) {
      const snap = await fb.db.collection('users').doc(user.uid).collection(sub).get();
      await Promise.all(snap.docs.map((d) => d.ref.delete()));
    }
    // No longer a family driver on anyone's car.
    const famCars = await fb.db.collection('vehicles').where(`familyDrivers.${user.uid}.addedAtMs`, '>', 0).get();
    await Promise.all(famCars.docs.map((d) => d.ref.update({ [`familyDrivers.${user.uid}`]: FieldValue.delete() })));
    await getAuth(fb.app).deleteUser(user.uid);
    send(res, 200, { deleted: true });
  });
}
