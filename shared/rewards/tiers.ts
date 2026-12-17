// Rider rewards (her choice: the low-cost reward system). Levels come from completed rides in the last 12 months.
// No points bank, no cash credit yet: perks that cost STEARSafe little. A small ride credit can be added after the pilot.
// Kept at STEARSafe: nothing new except how many free translator passes were used this month.

export type TierKey = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
export type Tier = { key: TierKey; label: string; minRides: number; translatorDaysPerMonth: number; priority: boolean; perks: string[] };

export const TIERS: Tier[] = [
  { key: 'bronze', label: 'Bronze', minRides: 0, translatorDaysPerMonth: 0, priority: false, perks: ['Verified drivers and every STEARSafe safety feature'] },
  { key: 'silver', label: 'Silver', minRides: 5, translatorDaysPerMonth: 0, priority: true, perks: ['Priority matching: drivers see your request first'] },
  { key: 'gold', label: 'Gold', minRides: 15, translatorDaysPerMonth: 1, priority: true, perks: ['Priority matching', '1 free translator day pass every month'] },
  { key: 'platinum', label: 'Platinum', minRides: 30, translatorDaysPerMonth: 2, priority: true, perks: ['Priority matching', '2 free translator day passes every month'] },
  { key: 'diamond', label: 'Diamond', minRides: 50, translatorDaysPerMonth: 3, priority: true, perks: ['Priority matching', '3 free translator day passes every month', 'First to try new STEARSafe features'] },
];

export const REWARD_WINDOW_MS = 365 * 86_400_000;

export function tierFor(ridesLast12Months: number): Tier {
  let t = TIERS[0];
  for (const x of TIERS) if (ridesLast12Months >= x.minRides) t = x;
  return t;
}

export function nextTier(rides: number): { tier: Tier; ridesToGo: number } | null {
  const n = TIERS.find((x) => x.minRides > rides);
  return n ? { tier: n, ridesToGo: n.minRides - rides } : null;
}

/** "2026-12" in US Eastern time, for the monthly allowance. */
export function monthKey(nowMs = Date.now()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit' }).formatToParts(new Date(nowMs));
  return `${p.find((x) => x.type === 'year')!.value}-${p.find((x) => x.type === 'month')!.value}`;
}

export function translatorDaysLeft(tier: Tier, used: { month?: string; translatorDays?: number } | undefined, nowMs = Date.now()): number {
  const usedNow = used?.month === monthKey(nowMs) ? Math.max(0, Number(used.translatorDays) || 0) : 0;
  return Math.max(0, tier.translatorDaysPerMonth - usedNow);
}

/** Rides that count: completed, as the rider, in the last 12 months. */
export function countRides(jobs: { status?: string; completedAtMs?: number }[], nowMs = Date.now()): number {
  return jobs.filter((j) => j.status === 'completed' && typeof j.completedAtMs === 'number' && nowMs - j.completedAtMs <= REWARD_WINDOW_MS).length;
}
