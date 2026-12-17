// Measures the miles actually driven for a job leg with the phone's GPS (patent claim 3, step b).
// Leg 1 = accept → arrive at pickup; leg 2 = start trip → drop-off. Only the total distance is sent.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { milesBetween } from '../../shared/safety/dispatchPriority';

const KEY = 'stearsafe.tripMeter';

interface MeterState {
  jobId: string;
  leg: 'pickup' | 'trip';
  miles: number;
  last: { lat: number; lng: number; t: number } | null;
  fixes: number;
}

let watchId: string | number | null = null;
let state: MeterState | null = load();

function load(): MeterState | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
function save() {
  try {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

function onFix(lat: number, lng: number, accuracyM: number | null) {
  if (!state) return;
  if (accuracyM !== null && accuracyM > 50) return; // too fuzzy to count
  const t = Date.now();
  if (state.last) {
    const d = milesBetween(state.last, { lat, lng });
    const hours = (t - state.last.t) / 3_600_000;
    // Ignore GPS jumps faster than 100 mph and jitter under ~15 m while parked.
    if (d < 0.01 || (hours > 0 && d / hours > 100)) return;
    state.miles += d;
  }
  state.last = { lat, lng, t };
  state.fixes++;
  save();
}

async function startWatch() {
  await stopWatch();
  if (Capacitor.isNativePlatform()) {
    watchId = await Geolocation.watchPosition({ enableHighAccuracy: true }, (p) => {
      if (p) onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? null);
    });
  } else if ('geolocation' in navigator) {
    watchId = navigator.geolocation.watchPosition((p) => onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? null), () => {}, { enableHighAccuracy: true });
  }
}

async function stopWatch() {
  if (watchId === null) return;
  if (typeof watchId === 'string') await Geolocation.clearWatch({ id: watchId });
  else navigator.geolocation.clearWatch(watchId);
  watchId = null;
}

/** Starts (or resumes after an app restart) measuring a leg. */
export async function startLeg(jobId: string, leg: 'pickup' | 'trip') {
  if (!state || state.jobId !== jobId || state.leg !== leg) {
    state = { jobId, leg, miles: 0, last: null, fixes: 0 };
    save();
  }
  await startWatch();
}

/** The leg's miles so far, without stopping it (sent with the status change; ended only once that succeeds). */
export function peekLeg(jobId: string): { miles: number; measured: boolean } {
  const s = state && state.jobId === jobId ? state : null;
  if (!s) return { miles: 0, measured: false };
  return { miles: Math.round(s.miles * 10) / 10, measured: s.fixes >= 3 };
}

/** Ends the leg and returns what to send to the server with the status change. */
export async function endLeg(jobId: string): Promise<{ miles: number; measured: boolean }> {
  await stopWatch();
  const s = state && state.jobId === jobId ? state : null;
  state = null;
  save();
  if (!s) return { miles: 0, measured: false };
  return { miles: Math.round(s.miles * 10) / 10, measured: s.fixes >= 3 };
}

export function activeLeg(): { jobId: string; leg: string } | null {
  return state ? { jobId: state.jobId, leg: state.leg } : null;
}
