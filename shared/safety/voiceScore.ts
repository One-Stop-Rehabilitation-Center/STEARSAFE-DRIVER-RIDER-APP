// STEARSafe voice check, step 2 of patent claim 1: compare the extracted features with the driver's own
// rested baseline and decide whether the deviation passes the threshold for fatigue or impairment.
// The server runs this same code on the numbers the phone sends, so the phone cannot grade itself.
import type { VoiceFeatures } from './voiceFeatures.ts';

export type FeatureKey = keyof VoiceFeatures;

/** Which way a change points toward fatigue/impairment, how much it counts, and the smallest spread we trust. */
const RULES: Record<Exclude<FeatureKey, 'voicedSec'>, { dir: 1 | -1 | 0; weight: number; minSd: number; range: [number, number] }> = {
  // dir 1 = higher is worse, -1 = lower is worse, 0 = any big shift is worse
  f0MeanHz: { dir: 0, weight: 0.6, minSd: 6, range: [60, 450] },
  f0SdHz: { dir: -1, weight: 0.8, minSd: 3, range: [0, 150] },
  jitterPct: { dir: 1, weight: 1.5, minSd: 0.4, range: [0, 30] },
  shimmerPct: { dir: 1, weight: 1.2, minSd: 1.5, range: [0, 80] },
  formantTremorPct: { dir: 1, weight: 1.2, minSd: 1.0, range: [0, 60] },
  voicedRatio: { dir: -1, weight: 0.8, minSd: 0.05, range: [0, 1] },
  pauseRatio: { dir: 1, weight: 1.0, minSd: 0.04, range: [0, 1] },
};
export const SCORED_KEYS = Object.keys(RULES) as (keyof typeof RULES)[];

export const BASELINE_SAMPLES = 3;
/** Below this deviation the check passes. */
export const PASS_BELOW = 1.5;
/** At or above this deviation the check fails. Between the two the driver is asked to rest and recheck. */
export const FAIL_AT = 2.5;

export interface Baseline {
  mean: Record<string, number>;
  sd: Record<string, number>;
  samples: number;
  createdAtMs: number;
}

export type Verdict = 'pass' | 'recheck' | 'fail';

export interface CheckResult {
  verdict: Verdict;
  /** Weighted deviation from the baseline (0 = identical to rested voice). */
  deviation: number;
  /** 0–100 for the driver's safety score (100 = matches rested voice). */
  points: number;
  /** The features that moved most, in plain words, for the driver. */
  reasons: string[];
  z: Record<string, number>;
}

const LABEL: Record<string, string> = {
  f0MeanHz: 'voice pitch shifted',
  f0SdHz: 'voice is flatter than usual',
  jitterPct: 'pitch is less steady',
  shimmerPct: 'loudness is less steady',
  formantTremorPct: 'vowel sounds are shakier',
  voicedRatio: 'less continuous speech',
  pauseRatio: 'longer pauses',
};

/** Checks numbers sent by a phone. Returns an error message, or null when they are plausible. */
export function validateFeatures(f: unknown): string | null {
  if (!f || typeof f !== 'object') return 'Voice check data is missing.';
  const o = f as Record<string, unknown>;
  for (const k of SCORED_KEYS) {
    const v = o[k];
    const [lo, hi] = RULES[k].range;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) return `Voice check value "${k}" is not valid.`;
  }
  if (typeof o.voicedSec !== 'number' || !(o.voicedSec >= 1.5 && o.voicedSec <= 60)) return 'Voice check is too short.';
  return null;
}

/** Builds the rested baseline from at least three samples. */
export function buildBaseline(samples: VoiceFeatures[], nowMs = Date.now()): Baseline {
  if (samples.length < BASELINE_SAMPLES) throw new Error(`Record the phrase ${BASELINE_SAMPLES} times to set your baseline.`);
  const m: Record<string, number> = {};
  const s: Record<string, number> = {};
  for (const k of SCORED_KEYS) {
    const vals = samples.map((x) => x[k]);
    const mu = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sdev = Math.sqrt(vals.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, vals.length - 1));
    m[k] = Math.round(mu * 1000) / 1000;
    s[k] = Math.round(Math.max(sdev, RULES[k].minSd) * 1000) / 1000;
  }
  return { mean: m, sd: s, samples: samples.length, createdAtMs: nowMs };
}

/** Compares one check with the baseline. */
export function scoreCheck(baseline: Baseline, f: VoiceFeatures): CheckResult {
  const z: Record<string, number> = {};
  let sum = 0;
  let wsum = 0;
  let bigShifts = 0;
  const moved: { k: string; v: number }[] = [];
  for (const k of SCORED_KEYS) {
    const rule = RULES[k];
    const raw = (f[k] - baseline.mean[k]) / Math.max(baseline.sd[k], rule.minSd);
    const toward = rule.dir === 0 ? Math.abs(raw) : Math.max(0, raw * rule.dir);
    z[k] = Math.round(raw * 100) / 100;
    sum += rule.weight * toward;
    wsum += rule.weight;
    if (toward >= 2) bigShifts++;
    if (toward >= 1.5) moved.push({ k, v: toward });
  }
  const deviation = Math.round((sum / wsum) * 100) / 100;
  let verdict: Verdict = deviation >= FAIL_AT || bigShifts >= 3 ? 'fail' : deviation >= PASS_BELOW || bigShifts >= 2 ? 'recheck' : 'pass';
  const points = Math.max(0, Math.min(100, Math.round(100 - deviation * 25)));
  const reasons = moved.sort((a, b) => b.v - a.v).slice(0, 3).map((x) => LABEL[x.k]);
  return { verdict, deviation, points, reasons, z };
}
