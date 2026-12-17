// Impaired driver's safe way home (Jeanell Land's design):
//   The car is never stopped while moving. Once it is parked with the engine off and the safety hold is on, it
//   will not restart for the impaired driver. Then the driver (or family) chooses one of:
//     1. A trusted contact drives the car: one-time unlock for that person, only when they are at the car
//        (within 50 ft), freshly signed in, and confirm they are sober and licensed. Re-locked when they park.
//     2. A STEARSafe ride home: priority dispatch from where the car is parked.
//     3. Call 911: one tap, with the exact location on screen to read to the dispatcher.
//   Family on the vehicle's alert list is told at each step. A driver who drives impaired anyway faces police:
//   STEARSafe says so plainly. Kept free of Firebase so it can be tested on its own.

export const SAFE_HOME = {
  nearbyMeters: 15, // 50 ft
  maxGpsAccuracyMeters: 50, // a fix worse than this can't prove they're at the car
  handoffHours: 3, // a contact's one-time unlock expires if unused
  contactReauthMinutes: 10,
  contactRoles: ['co_owner', 'proxy', 'driver', 'admin'] as const,
} as const;

export type HandoffStatus = 'waiting' | 'driving' | 'parked' | 'expired' | 'cancelled';

export function metersApart(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** May this contact take over the car right now? */
export function canClaimHandoff(input: {
  status: HandoffStatus;
  expiresAtMs: number;
  nowMs: number;
  car: { lat: number; lng: number } | null;
  contact: { lat: number; lng: number; accuracyM: number | null } | null;
  signedInMinutesAgo: number;
  soberAndLicensed: boolean;
  contactHasOwnHold: boolean;
}): { ok: true } | { ok: false; code: string; reason: string } {
  if (input.status !== 'waiting') return { ok: false, code: 'not_waiting', reason: 'This handoff is no longer open.' };
  if (input.nowMs > input.expiresAtMs) return { ok: false, code: 'expired', reason: 'This handoff expired. Ask the owner to start a new one.' };
  if (input.contactHasOwnHold) return { ok: false, code: 'own_hold', reason: 'You have your own safety hold on. You can’t drive this car either. Book a STEARSafe ride instead.' };
  if (!input.soberAndLicensed) return { ok: false, code: 'confirm', reason: 'Confirm you are sober and have a valid driver’s license.' };
  if (input.signedInMinutesAgo > SAFE_HOME.contactReauthMinutes) return { ok: false, code: 'reauth', reason: 'For safety, sign in again first.' };
  if (!input.car) return { ok: false, code: 'no_car_location', reason: 'The car’s parked location isn’t known yet.' };
  if (!input.contact) return { ok: false, code: 'no_location', reason: 'Turn on location so STEARSafe can confirm you’re at the car.' };
  if (input.contact.accuracyM !== null && input.contact.accuracyM > SAFE_HOME.maxGpsAccuracyMeters) {
    return { ok: false, code: 'weak_gps', reason: 'Your phone’s location isn’t precise enough. Step outside or wait a moment and try again.' };
  }
  const d = metersApart(input.car, input.contact);
  if (d > SAFE_HOME.nearbyMeters) return { ok: false, code: 'too_far', reason: `You need to be at the car (within 50 ft). You're about ${Math.round(d * 3.281)} ft away.` };
  return { ok: true };
}

/** What the impaired driver sees once the hold is on. */
export const SAFE_HOME_WARNING =
  'Your vehicle will not restart for you. Choose a safe way home: a trusted contact drives your car, a STEARSafe ride, or 911. Driving impaired is a crime: police may be called.';
