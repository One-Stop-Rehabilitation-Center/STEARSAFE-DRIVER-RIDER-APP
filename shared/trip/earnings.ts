// Driver earnings summary (old build's "tips vs base fare" chart), from the driver's own completed jobs.
export type EarnJob = { status: string; completedAtMs?: number | null; driverEarningsCents?: number | null; tip?: { cents: number; status: string } | null };
export type EarnDay = { day: string; baseCents: number; tipCents: number; trips: number };
export type EarnSummary = { days: EarnDay[]; trips: number; baseCents: number; tipCents: number; totalCents: number; tipPct: number; bestDay: EarnDay | null };

const key = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function earningsSummary(jobs: EarnJob[], daysBack: number, nowMs = Date.now()): EarnSummary {
  const start = new Date(nowMs); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (daysBack - 1));
  const days: EarnDay[] = [];
  for (let i = 0; i < daysBack; i++) { const d = new Date(start); d.setDate(start.getDate() + i); days.push({ day: key(d.getTime()), baseCents: 0, tipCents: 0, trips: 0 }); }
  const byDay = new Map(days.map((d) => [d.day, d]));
  for (const j of jobs) {
    if (j.status !== 'completed' || !j.completedAtMs || j.completedAtMs < start.getTime() || j.completedAtMs > nowMs) continue;
    const d = byDay.get(key(j.completedAtMs));
    if (!d) continue;
    d.trips += 1;
    d.baseCents += Math.max(0, Math.round(j.driverEarningsCents ?? 0));
    if (j.tip?.status === 'paid') d.tipCents += Math.max(0, Math.round(j.tip.cents));
  }
  const baseCents = days.reduce((a, d) => a + d.baseCents, 0);
  const tipCents = days.reduce((a, d) => a + d.tipCents, 0);
  const trips = days.reduce((a, d) => a + d.trips, 0);
  const bestDay = days.reduce<EarnDay | null>((b, d) => (d.trips && (!b || d.baseCents + d.tipCents > b.baseCents + b.tipCents) ? d : b), null);
  return { days, trips, baseCents, tipCents, totalCents: baseCents + tipCents, tipPct: baseCents ? Math.round((tipCents / baseCents) * 100) : 0, bestDay };
}
