// Meet-up check: when the rider reaches the driver, STEARSafe asks the rider
// "Are you ready to ride STEARSafe?" and tells the driver the rider's name and that the rider depends on them.
//
// Distance comes from the two phones' GPS. Phone GPS is usually accurate to 3–15 metres, so it cannot
// measure 6 feet exactly: the check fires when the readings overlap within 6 feet once each phone's
// stated accuracy is allowed for (capped, so a very poor fix can't fire from down the street).
// The rider can also tap "I'm at the car" at any time once the driver is on the way.

export const SIX_FEET_M = 1.83;
const MAX_UNCERTAINTY_M = 15; // never treat phones more than ~17 m apart as "together"
const MAX_FIX_AGE_MS = 60_000;

export type LocFix = { lat: number; lng: number; accM?: number | null; atMs: number };

export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** True when the rider and driver are at the meet-up point, as far as GPS can tell. */
export function atMeetup(rider: LocFix | null, driver: LocFix | null, nowMs: number): boolean {
  if (!rider || !driver) return false;
  if (nowMs - rider.atMs > MAX_FIX_AGE_MS || nowMs - driver.atMs > MAX_FIX_AGE_MS) return false;
  const uncertainty = Math.min(MAX_UNCERTAINTY_M, Math.max(0, rider.accM ?? 10) + Math.max(0, driver.accM ?? 10));
  return metersBetween(rider, driver) <= SIX_FEET_M + uncertainty;
}

export function feetApart(rider: LocFix, driver: LocFix): number {
  return Math.round(metersBetween(rider, driver) * 3.28084);
}

/** The question the rider sees and hears. */
export const RIDER_PROMPT = 'Are you ready to ride STEARSafe?';

/** First name only, as the app already shows it ("Tasha W." → "Tasha"). */
export function firstName(riderName: string | undefined): string {
  const n = String(riderName ?? '').trim().split(/\s+/)[0] ?? '';
  return n && n !== 'Deleted' ? n : 'your rider';
}

/** What the driver hears when the rider confirms. */
export function driverReadyMessage(riderName: string | undefined): string {
  const n = firstName(riderName);
  const name = n === 'your rider' ? 'Your rider' : n;
  return `${name} is ready to ride STEARSafe. ${name} is depending on you to keep them safe.`;
}

/** What the driver hears on arriving at pickup. */
export function driverArrivedMessage(riderName: string | undefined): string {
  const n = firstName(riderName);
  return n === 'your rider' ? 'You have arrived. Look for your rider.' : `You have arrived. Your rider is ${n}.`;
}

/** Statuses during which the driver's location is shared with the rider's app. */
export const SHARE_DRIVER_LOCATION = ['accepted', 'arrived'];

/** Only people riding get the "ready to ride" check; courier, freight and escort customers are not in the car. */
export const READY_CHECK_TYPES = ['ride'];

export function pickupArrivedMessage(customer: string | null | undefined): string {
  const who = String(customer ?? '').trim();
  return who ? `You have arrived at the pickup for ${who}.` : 'You have arrived at the pickup.';
}
