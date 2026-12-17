// Valet mode (Jeanell, Dec 17): the owner gives the valet a set time (25 minutes by default) to park the car.
// When the time is up and the car is parked with the engine off, the starter locks so nobody can drive it until the
// owner unlocks it (when they're ready for the car). While valet mode is on, the owner can see where the car is,
// and is told if it's still being driven after the time is up or goes far from where it was handed over (joyride).
// A moving or running car is NEVER locked: the lock only stops the next start.
import { milesBetween } from './care.ts';

export const VALET = { defaultMinutes: 25, minMinutes: 5, maxMinutes: 120, farMiles: 2, checkInSecActive: 30, checkInSecIdle: 300 } as const;

export type Valet = {
  startedAtMs: number;
  endsAtMs: number;
  minutes: number;
  /** Where the car was handed over (for the joyride alert). */
  startLoc: { lat: number; lng: number } | null;
  status: 'active' | 'overtime' | 'locked';
  /** Alerts already sent this session, so each goes out once. */
  told?: { overtime?: boolean; far?: boolean; locked?: boolean };
};

export function cleanMinutes(raw: unknown): number | null {
  const m = Math.round(Number(raw ?? VALET.defaultMinutes));
  return Number.isFinite(m) && m >= VALET.minMinutes && m <= VALET.maxMinutes ? m : null;
}

/** The command the Guard module understands: "valet25" = lock yourself 25 minutes from now, once parked. */
export const valetAction = (minutes: number) => `valet${minutes}`;

/** What to do with a check-in from the car while valet mode is on. */
export function valetStep(
  v: Valet,
  now: number,
  car: { ignitionOn: boolean; moving: boolean; here: { lat: number; lng: number } | null }
): { lock: boolean; tell: ('overtime' | 'far' | 'locked')[]; status: Valet['status']; farMiles: number | null } {
  const tell: ('overtime' | 'far' | 'locked')[] = [];
  const far = v.startLoc && car.here ? Math.round(milesBetween(v.startLoc, car.here) * 10) / 10 : null;
  if (far !== null && far > VALET.farMiles && !v.told?.far) tell.push('far');
  if (v.status === 'locked') return { lock: false, tell, status: 'locked', farMiles: far };
  if (now < v.endsAtMs) return { lock: false, tell, status: 'active', farMiles: far };
  // Time is up. Parked with the engine off: lock. Still running or moving: never lock; tell the owner once.
  if (!car.ignitionOn && !car.moving) {
    if (!v.told?.locked) tell.push('locked');
    return { lock: true, tell, status: 'locked', farMiles: far };
  }
  if (!v.told?.overtime) tell.push('overtime');
  return { lock: false, tell, status: 'overtime', farMiles: far };
}

export function valetText(kind: 'overtime' | 'far' | 'locked', carName: string, farMiles: number | null): { title: string; body: string } {
  if (kind === 'locked') return { title: `${carName} is parked and locked`, body: 'Valet time is up and the car is parked. Nobody can start it until you unlock it in STEARSafe.' };
  if (kind === 'overtime') return { title: `${carName}: valet time is up`, body: 'The car is still running or moving. It will lock as soon as it’s parked with the engine off. Open STEARSafe to see where it is.' };
  return { title: `${carName} is ${farMiles ?? 'more than 2'} miles from where you left it`, body: 'Your car has gone farther than a valet would usually take it. Open STEARSafe to see where it is. Call 911 if you think it’s being stolen.' };
}
