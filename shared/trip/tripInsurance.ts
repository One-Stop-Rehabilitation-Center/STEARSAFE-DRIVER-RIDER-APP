// Per-trip insurance: every ride, delivery and freight job pays for its own coverage while someone is on a call.
// Numbers from Jeanell's earlier build (TripLegalCoverageInsuranceModal), as placeholders until the insurer
// gives real per-trip rates. Change them here only.
//   Period 1 = app on, waiting for a request (not charged per trip)
//   Period 2 = driver on the way to the pickup
//   Period 3 = rider or goods on board
export type Period = 'P1' | 'P2' | 'P3';
type Rate = { perMile: number; perMin: number; base: number };

export const INSURANCE = {
  rider: { P1: { perMile: 0.02, perMin: 0.01, base: 0.15 }, P2: { perMile: 0.05, perMin: 0.02, base: 0.3 }, P3: { perMile: 0.08, perMin: 0.03, base: 0.45 } } as Record<Period, Rate>,
  driver: { P1: { perMile: 0.02, perMin: 0.01, base: 0.1 }, P2: { perMile: 0.04, perMin: 0.015, base: 0.2 }, P3: { perMile: 0.06, perMin: 0.025, base: 0.35 } } as Record<Period, Rate>,
  nightMultiplier: 1.25, // 9 pm – 5 am Detroit time (old build: "weather / night" corridor)
  riderMinCents: 75,
  driverMinCents: 50,
  timeZone: 'America/Detroit',
} as const;

/** Night = 9 pm to 5 am in Detroit. */
export function isNight(nowMs: number, timeZone: string = INSURANCE.timeZone): boolean {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(new Date(nowMs)));
  return h >= 21 || h < 5;
}

function periodCents(who: 'rider' | 'driver', period: Period, miles: number, minutes: number, night: boolean): number {
  const r = INSURANCE[who][period];
  const dollars = (Math.max(0, miles) * r.perMile + Math.max(0, minutes) * r.perMin + r.base) * (night ? INSURANCE.nightMultiplier : 1);
  return Math.round(dollars * 100);
}

/** At booking: the rider's insurance (Period 3, on the trip) and the driver's Period 3 share. */
export function tripInsuranceQuote(miles: number, minutes: number, nowMs: number): { riderCents: number; driverP3Cents: number; night: boolean } {
  const night = isNight(nowMs);
  return {
    riderCents: Math.max(INSURANCE.riderMinCents, periodCents('rider', 'P3', miles, minutes, night)),
    driverP3Cents: Math.max(INSURANCE.driverMinCents, periodCents('driver', 'P3', miles, minutes, night)),
    night,
  };
}

/** At pickup: the driver's Period 2 share for the drive to the pickup (no minimum; the trip already met it). */
export function pickupLegInsuranceCents(pickupMiles: number, pickupMinutes: number, night: boolean): number {
  return periodCents('driver', 'P2', pickupMiles, pickupMinutes, night);
}
