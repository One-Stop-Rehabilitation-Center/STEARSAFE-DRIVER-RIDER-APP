// Ride options: pets, split fares, shared rides and airport flight tracking.
// Prices here are placeholders like the rest of server/pricing.ts: set your own before launch.
import { milesBetween } from '../vehicle/care.ts';

type Pt = { lat: number; lng: number };

// ─── Pets ────────────────────────────────────────────────────────────────────
// Service animals are never pets: no fee, and a driver may never refuse one (ADA and Michigan law).

export const PET_FEE = { feeCents: 500, driverCents: 400 } as const;
export const PET_KINDS = ['dog', 'cat', 'other'] as const;
export const PET_SIZES = ['small', 'medium', 'large'] as const;
export type Pet = { kind: (typeof PET_KINDS)[number]; size: (typeof PET_SIZES)[number]; count: 1 | 2; carrier: boolean };

export const PET_RULES = [
  'One pet, or two small pets in carriers.',
  'Cats and small animals ride in a carrier. Dogs on a leash or in a carrier.',
  'Bring a towel or blanket for the seat. A cleaning fee may apply for a mess.',
  'Only drivers who accept pets will see your ride.',
  'Service animals are not pets: they always ride free, and every driver must take them.',
];

/** The pet on a ride, or null. Two pets only when both are small and in carriers. */
export function cleanPet(raw: unknown): Pet | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const kind = PET_KINDS.includes(r.kind as never) ? (r.kind as Pet['kind']) : null;
  if (!kind) return null;
  const size = PET_SIZES.includes(r.size as never) ? (r.size as Pet['size']) : 'medium';
  const carrier = r.carrier === true || kind === 'cat' || kind === 'other';
  const count: 1 | 2 = r.count === 2 && size === 'small' && carrier ? 2 : 1;
  return { kind, size, count, carrier };
}

export function petText(p: Pet): string {
  const what = p.count === 2 ? `2 small ${p.kind === 'other' ? 'pets' : `${p.kind}s`}` : `${p.size} ${p.kind === 'other' ? 'pet' : p.kind}`;
  return `${what}${p.carrier ? ', in a carrier' : ', on a leash'}`;
}

/** A driver sees a pet ride only if they said they accept pets. Service animals go to every driver. */
export function driverTakesPet(driverAcceptsPets: boolean | undefined, pet: Pet | null): boolean {
  return !pet || driverAcceptsPets === true;
}

// ─── Split fare ──────────────────────────────────────────────────────────────
// The rider who books pays the whole fare (so the driver is always covered). Friends then pay their share by
// link, and each share paid comes back to the booker as a refund. STEARSafe never learns who the friends are.

export const SPLIT = { minPeople: 2, maxPeople: 4, windowMs: 7 * 24 * 3_600_000 } as const;

/** Each friend's share and what the booker keeps paying. The booker absorbs any leftover cent. */
export function splitShares(totalCents: number, people: number): { eachCents: number; bookerCents: number; friends: number } | null {
  const n = Math.floor(people);
  if (!Number.isFinite(totalCents) || totalCents < 100 || n < SPLIT.minPeople || n > SPLIT.maxPeople) return null;
  const eachCents = Math.floor(totalCents / n);
  return { eachCents, bookerCents: totalCents - eachCents * (n - 1), friends: n - 1 };
}

/** A split can be started on a paid ride that isn't cancelled, until 7 days after it ends. */
export function splitAllowed(job: { status: string; paymentStatus?: string; completedAtMs?: number; billedTo?: string | null; paymentIntentId?: string }, now: number): string | null {
  if (job.billedTo === 'group') return 'This ride was paid by your group, so it can’t be split.';
  if (job.paymentStatus !== 'paid' || !job.paymentIntentId) return 'You can split a ride once it’s paid.';
  if (job.status === 'cancelled') return 'This ride was cancelled.';
  if (job.status === 'completed' && job.completedAtMs && now - job.completedAtMs > SPLIT.windowMs) return 'Rides can be split up to 7 days after they end.';
  return null;
}

// ─── Shared rides ────────────────────────────────────────────────────────────
// Two riders going the same way share one car. Each pays 20% less when a match is found (a refund on their card);
// with no match it is a normal ride at the normal price. Adults only, up to 2 people per booking, no car seats,
// no wheelchair, no pets, and never with someone either person has blocked.

/** maxDetour and maxExtraMiles: how much longer (straight-line) a rider's own trip may get by sharing. */
export const POOL = { discountPct: 20, maxPartySize: 2, pickupMiles: 1.5, maxDetour: 1.35, maxExtraMiles: 2, minutesApart: 10 } as const;

export type PoolJob = {
  id: string;
  riderId: string;
  pickup: Pt;
  dropoff: Pt;
  passengers: number;
  scheduledForMs?: number | null;
  requestedAtMs?: number;
  children?: unknown[];
  wheelchair?: boolean;
  pet?: unknown;
  blockedUids?: string[];
};

export type Stop = { jobId: string; kind: 'pickup' | 'dropoff'; at: Pt };

/** Why a booking can't be shared, or null. */
export function poolProblem(o: { passengers: number; children?: unknown[]; wheelchair?: boolean; pet?: unknown; teen?: boolean }): string | null {
  if (o.teen) return 'Shared rides are for riders 18 and older.';
  if (o.passengers > POOL.maxPartySize) return `Shared rides are for up to ${POOL.maxPartySize} people.`;
  if ((o.children ?? []).length > 0) return 'Rides with children in car seats can’t be shared.';
  if (o.wheelchair) return 'Wheelchair rides can’t be shared.';
  if (o.pet) return 'Rides with pets can’t be shared.';
  return null;
}

const legLen = (pts: Pt[]) => pts.slice(1).reduce((s, p, i) => s + milesBetween(pts[i], p), 0);

/** The best stop order for two shared rides, or null when they don't fit together. */
export function poolMatch(a: PoolJob, b: PoolJob): { stops: Stop[]; extraMiles: number } | null {
  if (a.id === b.id || a.riderId === b.riderId) return null;
  if ((a.blockedUids ?? []).includes(b.riderId) || (b.blockedUids ?? []).includes(a.riderId)) return null;
  if (a.passengers + b.passengers > 4) return null;
  if (poolProblem(a) || poolProblem(b)) return null;
  const when = (j: PoolJob) => j.scheduledForMs ?? j.requestedAtMs ?? 0;
  if (Math.abs(when(a) - when(b)) > POOL.minutesApart * 60_000) return null;
  if (milesBetween(a.pickup, b.pickup) > POOL.pickupMiles) return null;
  const P = (j: PoolJob): Stop => ({ jobId: j.id, kind: 'pickup', at: j.pickup });
  const D = (j: PoolJob): Stop => ({ jobId: j.id, kind: 'dropoff', at: j.dropoff });
  const orders: Stop[][] = [
    [P(a), P(b), D(a), D(b)],
    [P(a), P(b), D(b), D(a)],
    [P(b), P(a), D(a), D(b)],
    [P(b), P(a), D(b), D(a)],
  ];
  let best: { stops: Stop[]; total: number } | null = null;
  for (const stops of orders) {
    const ok = [a, b].every((j) => {
      const from = stops.findIndex((s) => s.jobId === j.id && s.kind === 'pickup');
      const to = stops.findIndex((s) => s.jobId === j.id && s.kind === 'dropoff');
      const solo = Math.max(0.5, milesBetween(j.pickup, j.dropoff));
      const shared = legLen(stops.slice(from, to + 1).map((s) => s.at));
      return shared <= solo * POOL.maxDetour && shared - solo <= POOL.maxExtraMiles;
    });
    if (!ok) continue;
    const total = legLen(stops.map((s) => s.at));
    if (!best || total < best.total) best = { stops, total };
  }
  if (!best) return null;
  const separate = milesBetween(a.pickup, a.dropoff) + milesBetween(b.pickup, b.dropoff);
  return { stops: best.stops, extraMiles: Math.max(0, Math.round((best.total - separate) * 10) / 10) };
}

/** The shared-ride discount on one rider's fare (refunded once matched). */
export function poolRefundCents(baseFareCents: number): number {
  return Math.round((baseFareCents * POOL.discountPct) / 100);
}

/** The next stop in a shared ride, from each job's status. Null when every stop is done. */
export function nextStop(stops: Stop[], statusOf: (jobId: string) => string | undefined): Stop | null {
  for (const s of stops) {
    const st = statusOf(s.jobId);
    if (st === 'cancelled') continue;
    if (s.kind === 'pickup' && (st === 'accepted' || st === 'arrived')) return s;
    if (s.kind === 'dropoff' && st !== 'completed') return s;
  }
  return null;
}

// ─── Flights ─────────────────────────────────────────────────────────────────
// For airport pickups: the rider adds a flight number and the pickup time follows the flight.

/** "dl 1234", "DL1234", "DAL1234" → "DL1234". Null if it isn't a flight number. */
export function cleanFlightNumber(raw: unknown): string | null {
  const s = String(raw ?? '').toUpperCase().replace(/[\s-]/g, '');
  const m = /^([A-Z]{3}|[A-Z0-9]{2})(\d{1,4}[A-Z]?)$/.exec(s);
  if (!m || /^\d{2}$/.test(m[1])) return null;
  return m[1] + m[2].replace(/^0+(?=\d)/, '');
}

/** Minutes from landing to the curb: more for international flights (customs). */
export const CURB_MINUTES = { domestic: 20, international: 45 } as const;

export function pickupFromLanding(landsAtMs: number, international: boolean): number {
  return landsAtMs + (international ? CURB_MINUTES.international : CURB_MINUTES.domestic) * 60_000;
}

/** Move the pickup only when it changes by 5 minutes or more, and never into the past. */
export function newPickupTime(currentMs: number | null | undefined, landsAtMs: number, international: boolean, now: number): number | null {
  const want = Math.max(now, pickupFromLanding(landsAtMs, international));
  if (currentMs && Math.abs(want - currentMs) < 5 * 60_000) return null;
  return want;
}

export type FlightStatus = {
  number: string;
  status: 'scheduled' | 'delayed' | 'landed' | 'cancelled' | 'diverted' | 'unknown';
  landsAtMs: number | null;
  terminal: string | null;
  gate: string | null;
  baggage: string | null;
  international: boolean;
  checkedAtMs: number;
};

export function flightText(f: FlightStatus): string {
  const t = f.landsAtMs ? new Date(f.landsAtMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  const where = [f.terminal && `Terminal ${f.terminal}`, f.baggage && `bags at ${f.baggage}`].filter(Boolean).join(', ');
  const head =
    f.status === 'landed' ? `${f.number} landed${t ? ` at ${t}` : ''}` :
    f.status === 'cancelled' ? `${f.number} is cancelled` :
    f.status === 'diverted' ? `${f.number} was diverted` :
    f.status === 'delayed' ? `${f.number} is delayed, now landing ${t}` :
    t ? `${f.number} lands at ${t}` : `${f.number}: no landing time yet`;
  return where ? `${head} (${where})` : head;
}
