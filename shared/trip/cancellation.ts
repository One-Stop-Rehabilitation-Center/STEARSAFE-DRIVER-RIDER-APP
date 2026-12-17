// STEARSafe cancellation policy: MORE LENIENT than Uber and Lyft (longer free windows, longer wait before a no-show,
// no per-minute wait fees, safety cancels always free). When a fee applies it is $5 to $10, depending on how long the
// ride was and how far the driver already drove toward the pickup.
// The whole fee goes to the driver for their time. The fee is never more than the fare.
//
// For comparison (Dec 2026): Lyft charges ~$5 if you cancel more than 30 seconds after matching and lets drivers mark
// a no-show after ~5 minutes; Uber charges if you cancel more than 2 minutes after matching (waived if the driver is
// 5+ minutes late), UberX drivers can cancel as a no-show after 7 minutes, and both charge per-minute wait fees after 2.

export const CANCEL_POLICY = {
  /** Free to cancel for this long after a driver accepts. */
  freeAfterAcceptMin: 5,
  /** Free to cancel if the driver still hasn't arrived this long after accepting. */
  driverLateMin: 20,
  /** A driver may mark a no-show only after waiting this long at the pickup. */
  noShowWaitMin: 10,
  /** Scheduled rides: free to cancel until this long before pickup. */
  scheduledFreeUntilMin: 60,
  /** Fee range and how it grows. */
  minFeeCents: 500,
  maxFeeCents: 1000,
  perTripMileCents: 20,
  perDrivenMileCents: 50,
  /** A no-show is never less than this (the driver drove all the way and waited 10 minutes). */
  noShowMinCents: 700,
  /** If the driver's start point is unknown, assume this many miles per minute since accepting (about 24 mph). */
  assumedMilesPerMin: 0.4,
} as const;

const toMiles = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 3958.8, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/** How far the driver has driven toward the pickup: measured on arrival, else start→now, else estimated from time. */
export function drivenMiles(job: CancelJob, nowMs: number): number {
  // Measured by the driver's phone when they arrived (0 until then).
  if (typeof job.tax?.pickupMiles === 'number' && job.tax.pickupMiles > 0) return job.tax.pickupMiles;
  const start = job.driverStartLoc ?? job.tax?.acceptFix ?? null;
  if (start && job.driverLoc) return toMiles(start, job.driverLoc);
  if (job.acceptedAtMs) return Math.min(15, Math.max(0, (nowMs - job.acceptedAtMs) / MIN) * CANCEL_POLICY.assumedMilesPerMin);
  return 0;
}

/** $5 + 20¢ per mile of the ride + 50¢ per mile the driver drove to get to you, rounded to 50¢, from $5 to $10. */
export function cancelFeeCents(tripMiles: number, driven: number, minCents: number = CANCEL_POLICY.minFeeCents): number {
  const P = CANCEL_POLICY;
  const raw = P.minFeeCents + Math.max(0, tripMiles) * P.perTripMileCents + Math.max(0, driven) * P.perDrivenMileCents;
  return Math.min(P.maxFeeCents, Math.max(minCents, Math.round(raw / 50) * 50));
}

export const CANCEL_REASONS = [
  { key: 'changed_plans', label: 'My plans changed' },
  { key: 'driver_late', label: 'The driver is taking too long' },
  { key: 'wrong_pickup', label: 'Wrong pickup spot' },
  { key: 'safety', label: 'I don’t feel safe (driver or car doesn’t match, or something is wrong)' },
  { key: 'other', label: 'Something else' },
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number]['key'];

export type CancelJob = {
  status: string;
  fareCents?: number;
  miles?: number;
  driverLoc?: { lat: number; lng: number } | null;
  driverStartLoc?: { lat: number; lng: number } | null;
  tax?: { pickupMiles?: number; acceptFix?: { lat: number; lng: number } | null } | null;
  acceptedAtMs?: number | null;
  arrivedAtMs?: number | null;
  scheduledForMs?: number | null;
};

export type CancelQuote = { feeCents: number; why: string };

const MIN = 60_000;
const cap = (fee: number, job: CancelJob) => Math.max(0, Math.min(fee, Math.round(job.fareCents ?? 0)));

/** What the rider pays to cancel right now, and why. */
export function riderCancelQuote(job: CancelJob, nowMs: number, reason?: string): CancelQuote {
  if (reason === 'safety') return { feeCents: 0, why: 'Cancelling for safety is always free.' };
  if (job.status === 'awaiting_payment' || job.status === 'requested') return { feeCents: 0, why: 'Free: no driver has accepted yet.' };
  const P = CANCEL_POLICY;
  if (job.scheduledForMs && nowMs <= job.scheduledForMs - P.scheduledFreeUntilMin * MIN) {
    return { feeCents: 0, why: `Free: more than ${P.scheduledFreeUntilMin} minutes before your scheduled pickup.` };
  }
  if (job.status === 'accepted') {
    const accepted = job.acceptedAtMs ?? nowMs;
    if (!job.scheduledForMs && nowMs - accepted <= P.freeAfterAcceptMin * MIN) return { feeCents: 0, why: `Free: within ${P.freeAfterAcceptMin} minutes of the driver accepting.` };
    const lateFrom = Math.max(accepted, job.scheduledForMs ?? 0);
    if (nowMs - lateFrom >= P.driverLateMin * MIN) return { feeCents: 0, why: `Free: your driver hasn’t arrived after ${P.driverLateMin} minutes.` };
  }
  if (job.status !== 'accepted' && job.status !== 'arrived') return { feeCents: 0, why: 'This trip can no longer be cancelled.' };
  const fee = cancelFeeCents(job.miles ?? 0, drivenMiles(job, nowMs));
  return { feeCents: cap(fee, job), why: job.scheduledForMs ? 'Late cancellation of a scheduled ride. The fee ($5–$10, based on trip length and how far your driver drove) goes to your driver.' : 'Your driver is on the way. The fee ($5–$10, based on trip length and how far your driver drove) goes to your driver.' };
}

/** Whether the driver may mark the rider a no-show now, and what the rider pays. */
export function noShowQuote(job: CancelJob, nowMs: number): { allowed: boolean; feeCents: number; waitLeftMs: number } {
  if (job.status !== 'arrived' || !job.arrivedAtMs) return { allowed: false, feeCents: 0, waitLeftMs: 0 };
  const left = job.arrivedAtMs + CANCEL_POLICY.noShowWaitMin * MIN - nowMs;
  if (left > 0) return { allowed: false, feeCents: 0, waitLeftMs: left };
  const fee = cancelFeeCents(job.miles ?? 0, drivenMiles(job, nowMs), CANCEL_POLICY.noShowMinCents);
  return { allowed: true, feeCents: cap(fee, job), waitLeftMs: 0 };
}
