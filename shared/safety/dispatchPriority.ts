// Priority dispatch from verified safety scores (patent claim 4).
// The server ranks drivers by a safety score built from their voice checks, then uses that rank to:
//   - give high-priority jobs (airport pickups, medical couriers, escorts) a first look to the safest drivers,
//   - order the airport pickup queue,
//   - share out limited priority slots (for example autonomous-vehicle or fleet units) between drivers.
// The data travels over whatever network the phone has (5G where the carrier offers it).

export type Tier = 'A' | 'B' | 'C' | 'none';

export interface CheckRecord {
  atMs: number;
  verdict: 'pass' | 'recheck' | 'fail';
  points: number;
}

const DAY = 24 * 60 * 60 * 1000;

/** 0–100. Recent checks count most; a fail in the last 7 days costs 25 points. */
export function safetyScore(history: CheckRecord[], nowMs = Date.now()): number {
  const recent = history.filter((c) => nowMs - c.atMs <= 30 * DAY).sort((a, b) => b.atMs - a.atMs).slice(0, 20);
  if (recent.length === 0) return 0;
  let wsum = 0;
  let sum = 0;
  for (const c of recent) {
    const w = Math.exp(-(nowMs - c.atMs) / (7 * DAY));
    sum += w * c.points;
    wsum += w;
  }
  let score = sum / wsum;
  if (recent.some((c) => c.verdict === 'fail' && nowMs - c.atMs <= 7 * DAY)) score -= 25;
  return Math.max(0, Math.min(100, Math.round(score)));
}

/** A: 85+ with at least 5 passes in 30 days. B: 70+. C: anyone else who is cleared to drive. */
export function tierFor(score: number, history: CheckRecord[], cleared: boolean, nowMs = Date.now()): Tier {
  if (!cleared) return 'none';
  const passes = history.filter((c) => c.verdict === 'pass' && nowMs - c.atMs <= 30 * DAY).length;
  if (score >= 85 && passes >= 5) return 'A';
  if (score >= 70) return 'B';
  return 'C';
}

export const PRIORITY_JOB_TYPES = ['medical_courier', 'escort'];

/** Is this a priority job? Medical and escort work always; rides to or from the airport too. */
export function isPriorityJob(job: { type: string; pickup?: { lat: number; lng: number }; dropoff?: { lat: number; lng: number }; safeWayHome?: boolean }): boolean {
  if (job.safeWayHome) return true; // an impaired driver's ride home goes to the safest drivers first
  if (PRIORITY_JOB_TYPES.includes(job.type)) return true;
  return (!!job.pickup && atAirport(job.pickup)) || (!!job.dropoff && atAirport(job.dropoff));
}

const FIRST_LOOK_MS: Record<Tier, number> = { A: 0, B: 30_000, C: 90_000, none: Infinity };

/** How long after a priority job opens before a driver of this tier may see and take it. */
export function firstLookDelayMs(tier: Tier, priority: boolean): number {
  if (tier === 'none') return Infinity;
  return priority ? FIRST_LOOK_MS[tier] : 0;
}

export function canSeeJob(tier: Tier, priority: boolean, openedAtMs: number, nowMs = Date.now()): boolean {
  return nowMs - openedAtMs >= firstLookDelayMs(tier, priority);
}

// ── Airport queue (Detroit Metropolitan Wayne County Airport, DTW) ────────────
export const AIRPORT = { code: 'DTW', lat: 42.2124, lng: -83.3534, radiusMiles: 3 };

export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function atAirport(p: { lat: number; lng: number }): boolean {
  return milesBetween(p, AIRPORT) <= AIRPORT.radiusMiles;
}

export interface QueueEntry {
  uid: string;
  tier: Tier;
  joinedAtMs: number;
}

const TIER_ORDER: Record<Tier, number> = { A: 0, B: 1, C: 2, none: 9 };

/** Safest tier first; within a tier, first come first served. */
export function orderQueue(entries: QueueEntry[]): QueueEntry[] {
  return entries.filter((e) => e.tier !== 'none').sort((a, b) => TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || a.joinedAtMs - b.joinedAtMs);
}

/**
 * Shares out `slots` priority units (for example autonomous-vehicle or fleet vehicles) between drivers,
 * 3 : 2 : 1 by tier, earliest in the queue first within each tier. Returns the uids that get a slot.
 */
export function allocateSlots(slots: number, entries: QueueEntry[]): string[] {
  const byTier: Record<string, QueueEntry[]> = { A: [], B: [], C: [] };
  for (const e of orderQueue(entries)) byTier[e.tier].push(e);
  const weights: [Tier, number][] = [['A', 3], ['B', 2], ['C', 1]];
  const out: string[] = [];
  while (out.length < slots && (byTier.A.length || byTier.B.length || byTier.C.length)) {
    for (const [t, w] of weights) {
      for (let i = 0; i < w && out.length < slots && byTier[t].length; i++) out.push(byTier[t].shift()!.uid);
    }
  }
  return out;
}
