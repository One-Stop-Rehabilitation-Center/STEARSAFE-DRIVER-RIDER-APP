// Vehicle care for drivers (old builds' service reminders, low-fuel and EV range checks), done honestly:
// the driver enters the odometer and range; nothing is read from the car unless an automaker connection exists.
// General intervals only — the owner's manual always wins.

export type FuelKind = 'gas' | 'diesel' | 'hybrid' | 'ev';
export type ServiceKey = 'oil' | 'tires' | 'brakes' | 'cabin_filter' | 'coolant';

export const SERVICE_RULES: { key: ServiceKey; label: string; everyMiles: number; everyDays: number; notFor?: FuelKind[]; tip: string }[] = [
  { key: 'oil', label: 'Oil and filter change', everyMiles: 5000, everyDays: 180, notFor: ['ev'], tip: 'Many newer cars go longer; check your owner’s manual or oil-life light.' },
  { key: 'tires', label: 'Tire rotation and pressure', everyMiles: 6000, everyDays: 180, tip: 'Set pressure to the number on the driver’s door sticker, tires cold.' },
  { key: 'brakes', label: 'Brake check', everyMiles: 12000, everyDays: 365, tip: 'Have pads measured; replace before they reach about 3–4 mm.' },
  { key: 'cabin_filter', label: 'Cabin air filter', everyMiles: 15000, everyDays: 365, tip: 'Cleaner air for you and riders.' },
  { key: 'coolant', label: 'Coolant check / flush', everyMiles: 45000, everyDays: 730, tip: 'EVs use coolant for the battery too; follow the manual’s schedule.' },
];

/** Reminder starts this many miles before a service is due (old build used 500). */
export const DUE_SOON_MILES = 500;

export type ServiceStatus = { key: ServiceKey; label: string; tip: string; milesLeft: number; state: 'ok' | 'soon' | 'overdue' | 'unknown' };

/** Due by miles or by time, whichever comes first (old build: e.g. tires 180 days, brakes 365, coolant 730). */
export function serviceStatus(fuel: FuelKind, odometer: number, lastDoneAt: Partial<Record<ServiceKey, number>>, lastDoneAtMs: Partial<Record<ServiceKey, number>> = {}, nowMs = Date.now()): ServiceStatus[] {
  return SERVICE_RULES.filter((r) => !r.notFor?.includes(fuel)).map((r) => {
    const last = lastDoneAt[r.key];
    if (last == null || !Number.isFinite(last) || !Number.isFinite(odometer)) return { key: r.key, label: r.label, tip: r.tip, milesLeft: NaN, state: 'unknown' as const };
    const milesLeft = Math.round(last + r.everyMiles - odometer);
    const at = lastDoneAtMs[r.key];
    const daysLeft = typeof at === 'number' ? Math.floor((at + r.everyDays * 86_400_000 - nowMs) / 86_400_000) : Infinity;
    const state = milesLeft <= 0 || daysLeft <= 0 ? 'overdue' : milesLeft <= DUE_SOON_MILES || daysLeft <= 14 ? 'soon' : 'ok';
    return { key: r.key, label: r.label, tip: r.tip, milesLeft, state };
  });
}

/** Low fuel/charge levels (old build: warning 25%, critical 15%; warning always at least 5 points above critical). */
export const FUEL_WARNING_PCT = 25;
export const FUEL_CRITICAL_PCT = 15;

/** Keep this much range spare when deciding whether a job fits (old build: 10% reserve). */
export const RESERVE_SHARE = 0.1;
/** A range reading older than this is too stale to warn on. */
export const RANGE_STALE_MS = 12 * 3_600_000;

export type RangeVerdict = { fits: true } | { fits: false; needMiles: number; haveMiles: number; message: string };

/**
 * Will this job fit the range the driver told us? needMiles = to pickup + trip, plus the reserve.
 * Returns fits:true when we don't know (no reading or stale) — this only warns, it never blocks.
 */
export function jobFitsRange(input: { rangeMiles: number | null; readAtMs: number | null; toPickupMiles: number; tripMiles: number; fuel: FuelKind; nowMs?: number }): RangeVerdict {
  const now = input.nowMs ?? Date.now();
  if (input.rangeMiles == null || input.readAtMs == null || now - input.readAtMs > RANGE_STALE_MS) return { fits: true };
  const legs = Math.max(0, input.toPickupMiles) + Math.max(0, input.tripMiles);
  const needMiles = Math.ceil(legs * (1 + RESERVE_SHARE));
  if (needMiles <= input.rangeMiles) return { fits: true };
  const where = input.fuel === 'ev' ? 'charge' : 'fill up';
  return {
    fits: false,
    needMiles,
    haveMiles: Math.round(input.rangeMiles),
    message: `This job needs about ${needMiles} miles with a safety reserve, and you said you have about ${Math.round(input.rangeMiles)}. Please ${where} first, or pick a shorter job.`,
  };
}

/** Straight-line miles between two points (a low estimate of road miles). */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const toR = (d: number) => (d * Math.PI) / 180;
  const dLat = toR(b.lat - a.lat);
  const dLng = toR(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Time to charge an EV from now% to target% (old build's rates: DC fast ~42 kW average, Level 2 11.5 kW, Level 1 1.4 kW). */
export function minutesToCharge(batteryKwh: number, nowPct: number, targetPct: number, kind: 'dc' | 'l2' | 'l1'): number {
  const kw = kind === 'dc' ? 42 : kind === 'l2' ? 11.5 : 1.4;
  const need = Math.max(0, targetPct - nowPct) / 100 * batteryKwh;
  return Math.round((need / kw) * 60);
}

/** A cost is high if it is 20% or more above the driver's own average (old build's warning). */
export function isHighCost(amount: number, pastAmounts: number[]): boolean {
  const past = pastAmounts.filter((n) => n > 0);
  if (past.length < 3) return false;
  const avg = past.reduce((a, b) => a + b, 0) / past.length;
  return amount >= avg * 1.2;
}
