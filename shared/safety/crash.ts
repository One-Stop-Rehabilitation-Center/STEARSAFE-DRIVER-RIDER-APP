// Automatic crash detection on the phone (drivers on duty and riders on a trip).
//   A crash = a hard impact (about 4 g or more) while the phone was moving at 20+ mph, followed by the phone
//   staying nearly still for 10 seconds. Then a 30-second countdown with alarm, vibration and speech.
//   "I'm OK" cancels. If nobody answers: the person's emergency contacts are texted with the exact location
//   (their numbers are sent for this one message and never stored), the STEARSafe safety team is told, and a
//   huge "Call 911" button stays on screen. (Phones can't dial 911 by themselves without a tap; automatic 911
//   data needs the RapidSOS integration.) Works alongside the phone's own crash detection.

export const CRASH = {
  impactG: 4, // peak acceleration, in g, excluding gravity
  minSpeedBeforeMph: 20,
  speedWindowMs: 15_000, // the 20+ mph reading must be this recent
  stillForMs: 10_000,
  stillSpeedMph: 3,
  countdownSec: 30,
  maxContacts: 5,
  maxPerDay: 3, // server-side cap per person (false alarms and abuse)
} as const;

const G = 9.81;

/** Peak impact in g from one motion reading. Prefers acceleration without gravity when the phone gives it. */
export function impactG(m: { x: number | null; y: number | null; z: number | null } | null, withGravity: { x: number | null; y: number | null; z: number | null } | null): number {
  if (m && m.x !== null && m.y !== null && m.z !== null) return Math.hypot(m.x, m.y, m.z) / G;
  if (withGravity && withGravity.x !== null && withGravity.y !== null && withGravity.z !== null) {
    return Math.max(0, Math.hypot(withGravity.x, withGravity.y, withGravity.z) - G) / G;
  }
  return 0;
}

export type CrashStage = 'watching' | 'impact' | 'countdown';

export interface CrashState {
  stage: CrashStage;
  lastFastAtMs: number | null; // last time GPS said 20+ mph
  impactAtMs: number | null;
  peakG: number;
  speedBeforeMph: number | null;
}

export const CRASH_START: CrashState = { stage: 'watching', lastFastAtMs: null, impactAtMs: null, peakG: 0, speedBeforeMph: null };

/** Feed GPS speed readings. */
export function onSpeed(s: CrashState, mph: number, nowMs: number): CrashState {
  if (s.stage === 'countdown') return s;
  if (s.stage === 'impact') {
    // Still moving well after the jolt: it was a pothole or a dropped phone in a moving car.
    if (mph > CRASH.stillSpeedMph * 3) return { ...CRASH_START, lastFastAtMs: mph >= CRASH.minSpeedBeforeMph ? nowMs : s.lastFastAtMs };
    return s;
  }
  return mph >= CRASH.minSpeedBeforeMph ? { ...s, lastFastAtMs: nowMs, speedBeforeMph: Math.round(mph) } : s;
}

/** Feed motion readings. Returns the new state; stage 'countdown' means start the alarm. */
export function onMotion(s: CrashState, g: number, stillNow: boolean, nowMs: number): CrashState {
  if (s.stage === 'countdown') return s;
  if (s.stage === 'watching') {
    const wasFast = s.lastFastAtMs !== null && nowMs - s.lastFastAtMs <= CRASH.speedWindowMs;
    if (g >= CRASH.impactG && wasFast) return { ...s, stage: 'impact', impactAtMs: nowMs, peakG: g };
    return s;
  }
  // impact: wait for the phone to stay still for 10 seconds
  if (!stillNow) return nowMs - (s.impactAtMs ?? nowMs) > CRASH.stillForMs * 3 ? { ...CRASH_START } : s;
  if (nowMs - (s.impactAtMs ?? nowMs) >= CRASH.stillForMs) return { ...s, stage: 'countdown', peakG: Math.max(s.peakG, g) };
  return { ...s, peakG: Math.max(s.peakG, g) };
}

/** The text emergency contacts receive. */
export function crashText(name: string, mapUrl: string | null, speedBeforeMph: number | null): string {
  const where = mapUrl ? ` Location: ${mapUrl}` : ' Location unavailable.';
  return `STEARSafe CRASH ALERT: ${name}'s phone detected a possible crash${speedBeforeMph ? ` at about ${speedBeforeMph} mph` : ''} and they did not answer. Call them now; if no answer, call 911.${where}`;
}

/** US numbers only, as +1XXXXXXXXXX; returns null for anything else. */
export function crashPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? `+1${d}` : null;
}

/** Medical check (old build's voice medical assessment): 3 questions, 15 seconds each to answer. */
export const MEDICAL = {
  answerSec: 15,
  questions: [
    'Can you hear me? Tap I am OK.',
    'Do you have chest pain, numbness, a bad headache, or trouble speaking?',
    'Are you pulled over somewhere safe?',
  ],
};

export function medicalText(name: string, mapUrl: string | null, reason: 'no_answer' | 'asked_for_help'): string {
  const where = mapUrl ? ` Location: ${mapUrl}` : ' Location unavailable.';
  const what = reason === 'asked_for_help' ? 'said they need medical help' : "said they didn't feel well and then stopped answering";
  return `STEARSafe MEDICAL ALERT: ${name} ${what}. Call them now; if no answer, call 911.${where}`;
}
