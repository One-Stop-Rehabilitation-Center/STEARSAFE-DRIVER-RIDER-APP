// Road Watch: a mounted phone's cameras watch the road (back camera) and the driver (front camera) and warn out loud.
// A driver aid only: it never steers, brakes or controls the vehicle, and it can miss things. Everything runs on the
// phone; camera frames are never saved or uploaded (zero honeypot). This file is the decision logic, kept separate from
// the vision model so it can be tested.

export type Box = { x: number; y: number; w: number; h: number }; // 0–1, x/y = top-left
export type Detection = { label: string; score: number; box: Box };
export type AlertKind = 'pedestrian_ahead' | 'cyclist_ahead' | 'closing_fast' | 'animal_ahead' | 'drowsy' | 'distracted' | 'mount_loose';

export const ROAD_WATCH = {
  minScore: 0.5,
  /** The driving path: the middle of the picture, lower two-thirds. */
  pathLeft: 0.3,
  pathRight: 0.7,
  /** A person or cyclist this tall in the picture is close (roughly within 15–20 m on a phone camera). */
  nearHeight: 0.22,
  /** Warn when a vehicle ahead would be reached in under this many seconds at the current closing rate. */
  ttcWarnSec: 2.5,
  /** Below this speed (mph) road warnings stay quiet (parked, crawling in traffic). */
  minSpeedMph: 5,
  /** Driver eyes closed this long → drowsy. */
  eyesClosedSec: 1.5,
  /** Share of the last 30 s with eyes closed (PERCLOS) that counts as drowsy. */
  perclos: 0.3,
  /** Looking away this long while moving → distracted. */
  lookAwaySec: 2,
  lookAwayYawDeg: 30,
  /** The same warning is not repeated within this time. */
  cooldownMs: 8000,
} as const;

const VEHICLES = ['car', 'truck', 'bus', 'motorcycle'];
const ANIMALS = ['dog', 'cat', 'horse', 'cow', 'deer', 'bear', 'sheep'];

const center = (b: Box) => b.x + b.w / 2;
const inPath = (b: Box) => center(b) >= ROAD_WATCH.pathLeft && center(b) <= ROAD_WATCH.pathRight && b.y + b.h > 0.35;

/** The vehicle straight ahead (largest in the driving path), used to measure how fast we're closing on it. */
export function leadVehicle(dets: Detection[]): Detection | null {
  const v = dets.filter((d) => d.score >= ROAD_WATCH.minScore && VEHICLES.includes(d.label) && inPath(d.box));
  return v.sort((a, b) => b.box.h - a.box.h)[0] ?? null;
}

/**
 * Time to collision from how fast the lead vehicle grows in the picture: TTC ≈ h / (dh/dt).
 * Returns Infinity if it isn't getting closer.
 */
export function timeToCollisionSec(prevHeight: number, height: number, dtMs: number): number {
  if (dtMs <= 0 || prevHeight <= 0 || height <= prevHeight) return Infinity;
  const rate = (height - prevHeight) / (dtMs / 1000);
  return height / rate;
}

export type RoadState = { leadHeight: number | null; atMs: number | null };

/** Road (back camera) warnings for one frame. */
export function assessRoad(dets: Detection[], prev: RoadState, nowMs: number, speedMph: number | null): { alerts: AlertKind[]; state: RoadState } {
  const lead = leadVehicle(dets);
  const state: RoadState = { leadHeight: lead ? lead.box.h : null, atMs: nowMs };
  const moving = speedMph === null || speedMph >= ROAD_WATCH.minSpeedMph;
  if (!moving) return { alerts: [], state };
  const alerts: AlertKind[] = [];
  const near = (labels: string[]) => dets.some((d) => d.score >= ROAD_WATCH.minScore && labels.includes(d.label) && inPath(d.box) && d.box.h >= ROAD_WATCH.nearHeight);
  if (near(['person'])) alerts.push('pedestrian_ahead');
  if (near(['bicycle'])) alerts.push('cyclist_ahead');
  if (near(ANIMALS)) alerts.push('animal_ahead');
  if (lead && prev.leadHeight && prev.atMs !== null && timeToCollisionSec(prev.leadHeight, lead.box.h, nowMs - prev.atMs) < ROAD_WATCH.ttcWarnSec) alerts.push('closing_fast');
  return { alerts, state };
}

export type FaceSample = { atMs: number; eyesClosed: boolean | null; yawDeg: number | null };

/** Driver (front camera) warnings from the last 30 seconds of face samples. */
export function assessDriver(samples: FaceSample[], nowMs: number, speedMph: number | null): AlertKind[] {
  const recent = samples.filter((s) => nowMs - s.atMs <= 30_000);
  if (recent.length < 5) return [];
  const alerts: AlertKind[] = [];
  // Continuous eyes-closed run ending now.
  let closedSince: number | null = null;
  for (const s of recent) {
    if (s.eyesClosed === true) closedSince = closedSince ?? s.atMs;
    else if (s.eyesClosed === false) closedSince = null;
  }
  const known = recent.filter((s) => s.eyesClosed !== null);
  const perclos = known.length ? known.filter((s) => s.eyesClosed).length / known.length : 0;
  const span = recent[recent.length - 1].atMs - recent[0].atMs;
  if ((closedSince !== null && nowMs - closedSince >= ROAD_WATCH.eyesClosedSec * 1000) || (span >= 20_000 && perclos >= ROAD_WATCH.perclos)) alerts.push('drowsy');
  const moving = speedMph === null || speedMph >= 10;
  if (moving) {
    let awaySince: number | null = null;
    for (const s of recent) {
      if (s.yawDeg !== null && Math.abs(s.yawDeg) >= ROAD_WATCH.lookAwayYawDeg) awaySince = awaySince ?? s.atMs;
      else awaySince = null;
    }
    if (awaySince !== null && nowMs - awaySince >= ROAD_WATCH.lookAwaySec * 1000) alerts.push('distracted');
  }
  return alerts;
}

/** Eyes closed from MediaPipe blendshape scores (eyeBlinkLeft / eyeBlinkRight, 0–1). */
export function eyesClosedFromBlendshapes(left: number | undefined, right: number | undefined): boolean | null {
  if (typeof left !== 'number' || typeof right !== 'number') return null;
  return (left + right) / 2 >= 0.55;
}

/** Head turn (yaw, degrees) from three face landmarks: nose tip and the two outer eye corners (normalized x). */
export function yawFromLandmarks(noseX: number, leftEyeX: number, rightEyeX: number): number {
  const mid = (leftEyeX + rightEyeX) / 2;
  const half = Math.abs(rightEyeX - leftEyeX) / 2;
  if (half < 1e-4) return 0;
  const r = Math.max(-1, Math.min(1, (noseX - mid) / half));
  return Math.round((Math.asin(r) * 180) / Math.PI);
}

/** Mount check: the phone is upright (not lying flat) and steady over a few seconds of accelerometer readings. */
export function mountStatus(samples: { x: number; y: number; z: number }[]): 'ok' | 'flat' | 'loose' | 'unknown' {
  if (samples.length < 10) return 'unknown';
  const avg = (k: 'x' | 'y' | 'z') => samples.reduce((n, s) => n + s[k], 0) / samples.length;
  const ax = avg('x'), ay = avg('y'), az = avg('z');
  const g = Math.hypot(ax, ay, az) || 9.81;
  if (Math.abs(az) / g > 0.8) return 'flat';
  const jitter = Math.sqrt(samples.reduce((n, s) => n + (s.x - ax) ** 2 + (s.y - ay) ** 2 + (s.z - az) ** 2, 0) / samples.length);
  return jitter > 1.5 ? 'loose' : 'ok';
}

/** Keeps the same warning from repeating within the cooldown. */
export class AlertGate {
  private last = new Map<AlertKind, number>();
  pass(kinds: AlertKind[], nowMs: number): AlertKind[] {
    return kinds.filter((k) => {
      const t = this.last.get(k);
      if (t !== undefined && nowMs - t < ROAD_WATCH.cooldownMs) return false;
      this.last.set(k, nowMs);
      return true;
    });
  }
}

export const ALERT_TEXT: Record<AlertKind, string> = {
  pedestrian_ahead: 'Person ahead',
  cyclist_ahead: 'Cyclist ahead',
  animal_ahead: 'Animal ahead',
  closing_fast: 'Slow down, car ahead',
  drowsy: 'You look tired. Please pull over when it’s safe',
  distracted: 'Eyes on the road',
  mount_loose: 'Phone mount is loose',
};
