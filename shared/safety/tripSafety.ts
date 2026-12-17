// Quick safety items (Jeanell Land's list):
//   1. Rider pickup PIN: the driver can't start a ride until the rider tells them the 4-digit PIN.
//   2. Silent SOS and a personal safe word: texts the rider's emergency contacts with no sound on the phone.
//   3. "SOS HELP" for riders and drivers who are deaf or can't speak: a full-screen card to show people, text-to-911.
//   4. Speed alerts: posted limit + 5 mph grace (OpenStreetMap limit when known, else the driver's own maximum).
//   5. Traffic-stop help for drivers (see TrafficStop.tsx).
//   6. Teen accounts: in a family group, every teen ride waits for a parent's OK.
//   7. Never match again: either person can block the other after a trip.
//   8. A tap-and-reaction safety check for drivers who can't speak (instead of the voice check).
// Kept free of Firebase so it can be tested on its own.

/** 1. A 4-digit PIN with no easy patterns (no 0000, 1234, 1111…). */
export function makePickupPin(rand: () => number = Math.random): string {
  for (;;) {
    const pin = String(Math.floor(rand() * 10_000)).padStart(4, '0');
    if (!easyPin(pin)) return pin;
  }
}
export function easyPin(pin: string): boolean {
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = pin.split('').map(Number);
  const up = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const down = d.every((x, i) => i === 0 || x === d[i - 1] - 1);
  return up || down;
}
/** Ride types where the passenger is at the pickup (so a PIN makes sense). */
export const PIN_JOB_TYPES = ['ride', 'escort'];

/** 2/3. The text a silent SOS sends. */
export function silentSosText(name: string, kind: 'silent' | 'safe_word' | 'deaf_help', mapUrl: string | null): string {
  const why =
    kind === 'deaf_help'
      ? 'pressed SOS HELP and may not be able to hear or speak. Text them, or call 911 for them.'
      : 'sent a SILENT SOS and may not be able to talk. Do not call them. Text them, or call 911.';
  return `STEARSafe EMERGENCY: ${name} ${why}${mapUrl ? ` Location: ${mapUrl}` : ''}`;
}

/** Text a deaf or mute person can send to 911 where text-to-911 is available. */
export function textTo911Body(lat: number | null, lng: number | null): string {
  const where = lat !== null && lng !== null ? ` My location: ${lat.toFixed(5)}, ${lng.toFixed(5)}.` : '';
  return `EMERGENCY. I am deaf or cannot speak.${where} Please send help.`;
}

/** 4. Speed alert: over the limit by more than 5 mph. */
export const SPEED = { graceMph: 5, defaultMaxMph: 70, sustainMs: 5000 } as const;
export function overSpeed(mph: number, limitMph: number | null, ownMaxMph: number = SPEED.defaultMaxMph): { over: boolean; limit: number; byMph: number } {
  const limit = limitMph ?? ownMaxMph;
  const by = Math.round(mph - limit);
  return { over: mph > limit + SPEED.graceMph, limit, byMph: by };
}
/** OpenStreetMap "maxspeed" → mph ("35 mph", "50", "none" …). */
export function parseMaxspeed(tag: string | undefined | null): number | null {
  if (!tag) return null;
  const m = /^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh)?$/i.exec(tag.trim());
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] && m[2].toLowerCase() === 'mph' ? Math.round(n) : Math.round(n / 1.609);
}

/** 7. Either person blocked the other? */
export function blockedPair(a: { uid: string; blockedUids?: string[] } | null | undefined, b: { uid: string; blockedUids?: string[] } | null | undefined): boolean {
  if (!a || !b) return false;
  return (a.blockedUids ?? []).includes(b.uid) || (b.blockedUids ?? []).includes(a.uid);
}
export const MAX_BLOCKS = 200;

/** 8. Tap-and-reaction safety check for drivers who can't speak. */
export interface TapFeatures {
  medianMs: number; // median reaction time to the lit target
  spreadMs: number; // how much reaction times varied (interquartile range)
  misses: number; // wrong taps or missed targets out of 20
  trials: number;
}
export interface TapBaseline { medianMs: number; spreadMs: number; misses: number }

export function validateTap(f: unknown): string | null {
  const t = f as TapFeatures;
  if (!t || typeof t !== 'object') return 'Missing tap results.';
  if (t.trials !== 20) return 'The tap check has 20 targets.';
  for (const k of ['medianMs', 'spreadMs', 'misses'] as const) if (!Number.isFinite(t[k]) || t[k] < 0) return 'Tap results are not valid.';
  if (t.medianMs < 120) return 'Tap results are not valid.'; // faster than humanly possible
  if (t.medianMs > 5000 || t.misses > 20) return 'Tap results are not valid.';
  return null;
}

export function tapBaselineFrom(samples: TapFeatures[]): TapBaseline {
  const avg = (k: keyof TapBaseline) => samples.reduce((s, x) => s + x[k], 0) / samples.length;
  return { medianMs: Math.round(avg('medianMs')), spreadMs: Math.round(avg('spreadMs')), misses: Math.round(avg('misses') * 10) / 10 };
}

/** Same verdicts and points as the voice check, so tiers and holds work the same. */
export function scoreTap(b: TapBaseline, f: TapFeatures): { verdict: 'pass' | 'recheck' | 'fail'; points: number; deviation: number; reasons: string[] } {
  const reasons: string[] = [];
  const slower = (f.medianMs - b.medianMs) / Math.max(b.medianMs, 1);
  const shakier = (f.spreadMs - b.spreadMs) / Math.max(b.spreadMs, 40);
  const extraMisses = f.misses - b.misses;
  if (slower > 0.15) reasons.push(`reactions ${Math.round(slower * 100)}% slower than your rested baseline`);
  if (shakier > 0.6) reasons.push('reaction times less steady than usual');
  if (extraMisses >= 2) reasons.push(`${Math.round(extraMisses)} more missed or wrong taps than usual`);
  const deviation = Math.max(0, slower) * 4 + Math.max(0, shakier) + Math.max(0, extraMisses) * 0.5;
  const verdict = slower > 0.35 || extraMisses >= 4 || deviation >= 2.2 ? 'fail' : deviation >= 0.6 ? 'recheck' : 'pass';
  return { verdict, points: Math.max(0, Math.min(100, Math.round(100 - deviation * 25))), deviation: Math.round(deviation * 100) / 100, reasons };
}
