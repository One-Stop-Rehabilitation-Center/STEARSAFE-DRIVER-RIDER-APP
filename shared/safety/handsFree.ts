// Automatic hands-free mode for drivers.
// On whenever a driver has an active ride (accepted, arrived, in progress) or the vehicle is moving
// while the app is in driver mode. Turns off only when the ride is over AND the car has been
// stopped for a while, so a red light does not flip the screen back and forth.

export const MOVING_MPS = 2.2; // about 5 mph
export const STAY_ON_AFTER_STOP_MS = 45_000;
const MAX_FIX_GAP_MS = 30_000;

export type Fix = { lat: number; lng: number; atMs: number; speedMps?: number | null; accuracyM?: number | null };

export type HandsFreeReason = 'active_ride' | 'moving' | 'recently_moving';
export type HandsFreeState = { on: boolean; reason: HandsFreeReason | null; lastMovingAtMs: number | null };

export const ACTIVE_RIDE_STATUSES = ['accepted', 'arrived', 'in_progress'];

/** Metres between two points (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Speed in m/s from the newest fix: the phone's own reading when it has one, otherwise
 * distance over time from the previous fix. Ignores jumps that GPS error could explain.
 */
export function speedFrom(prev: Fix | null, cur: Fix): number | null {
  if (typeof cur.speedMps === 'number' && Number.isFinite(cur.speedMps) && cur.speedMps >= 0) return cur.speedMps;
  if (!prev) return null;
  const dt = (cur.atMs - prev.atMs) / 1000;
  if (dt <= 0 || dt * 1000 > MAX_FIX_GAP_MS) return null;
  const d = distanceM(prev, cur);
  const noise = (prev.accuracyM ?? 10) + (cur.accuracyM ?? 10);
  if (d < noise) return 0; // within GPS error: treat as stopped
  return d / dt;
}

/** Decides whether hands-free mode is on. Pure, so it is easy to test. */
export function decideHandsFree(input: {
  isDriver: boolean; // has a driver profile
  driverMode: boolean; // app currently in driver mode
  hasActiveRide: boolean; // as the driver
  speedMps: number | null;
  nowMs: number;
  lastMovingAtMs: number | null;
}): HandsFreeState {
  const { isDriver, driverMode, hasActiveRide, speedMps, nowMs } = input;
  let lastMovingAtMs = input.lastMovingAtMs;
  if (!isDriver) return { on: false, reason: null, lastMovingAtMs: null };
  if (driverMode && speedMps !== null && speedMps >= MOVING_MPS) lastMovingAtMs = nowMs;
  if (hasActiveRide) return { on: true, reason: 'active_ride', lastMovingAtMs };
  if (!driverMode) return { on: false, reason: null, lastMovingAtMs }; // riding as a passenger in someone else's car
  if (speedMps !== null && speedMps >= MOVING_MPS) return { on: true, reason: 'moving', lastMovingAtMs };
  if (lastMovingAtMs !== null && nowMs - lastMovingAtMs < STAY_ON_AFTER_STOP_MS) return { on: true, reason: 'recently_moving', lastMovingAtMs };
  return { on: false, reason: null, lastMovingAtMs };
}

export function handsFreeLabel(reason: HandsFreeReason | null): string {
  if (reason === 'active_ride') return 'Active ride';
  if (reason === 'moving' || reason === 'recently_moving') return 'Vehicle moving';
  return '';
}
