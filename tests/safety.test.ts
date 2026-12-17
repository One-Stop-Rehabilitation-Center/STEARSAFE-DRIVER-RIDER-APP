// Run: node --test --experimental-strip-types tests/safety.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractVoiceFeatures, fft } from '../shared/safety/voiceFeatures.ts';
import { buildBaseline, scoreCheck, validateFeatures } from '../shared/safety/voiceScore.ts';
import { applyCheck, checkDue, settle, countdownLeftMs, COUNTDOWN_MS, CHECK_EVERY_MS, MIN_REST_BEFORE_CLEAR_MS } from '../shared/safety/restartHold.ts';
import { safetyScore, tierFor, orderQueue, allocateSlots, canSeeJob, isPriorityJob, atAirport } from '../shared/safety/dispatchPriority.ts';
import { buildScheduleC, mileageRateCents, scheduleCCsv, type TaxTrip } from '../shared/safety/scheduleC.ts';

// Seeded random so tests are repeatable.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * Synthetic voiced speech: a glottal-like harmonic source at F0 shaped by a formant at f1Hz,
 * spoken in "syllables" separated by gaps. Fatigue raises jitter, shimmer and F1 wobble and lengthens pauses.
 */
function speech(opts: { sr?: number; f0: number; f0Drift: number; jitter: number; shimmer: number; f1: number; f1Wobble: number; gapSec: number; seed: number }) {
  const sr = opts.sr ?? 16000;
  const r = rng(opts.seed);
  const syllables = 8;
  const sylSec = 0.32;
  const out: number[] = [];
  for (let i = 0; i < Math.round(0.3 * sr); i++) out.push((r() - 0.5) * 0.002);
  for (let s = 0; s < syllables; s++) {
    const baseF0 = opts.f0 + Math.sin(s * 1.3) * opts.f0Drift;
    const f1 = opts.f1 * (1 + (r() - 0.5) * 2 * opts.f1Wobble);
    let t = 0;
    const n = Math.round(sylSec * sr);
    let phase = 0;
    let period = 1 / baseF0;
    let amp = 0.3;
    let nextCycle = 0;
    for (let i = 0; i < n; i++) {
      t = i / sr;
      if (t >= nextCycle) {
        period = (1 / baseF0) * (1 + (r() - 0.5) * 2 * opts.jitter);
        amp = 0.3 * (1 + (r() - 0.5) * 2 * opts.shimmer);
        nextCycle = t + period;
      }
      phase += (2 * Math.PI) / (period * sr);
      let v = 0;
      for (let h = 1; h <= 12; h++) {
        const fh = h / period;
        const gain = 1 / (1 + ((fh - f1) / 120) ** 2) + 0.15 / h;
        v += gain * Math.sin(h * phase);
      }
      const env = Math.min(1, i / (0.03 * sr), (n - i) / (0.03 * sr));
      out.push(amp * env * v * 0.25 + (r() - 0.5) * 0.002);
    }
    for (let i = 0; i < Math.round(opts.gapSec * sr); i++) out.push((r() - 0.5) * 0.002);
  }
  return { samples: Float32Array.from(out), sr };
}

const rested = (seed: number) => speech({ f0: 160, f0Drift: 18, jitter: 0.004, shimmer: 0.03, f1: 600, f1Wobble: 0.02, gapSec: 0.08, seed });
const tired = (seed: number) => speech({ f0: 150, f0Drift: 4, jitter: 0.03, shimmer: 0.25, f1: 600, f1Wobble: 0.15, gapSec: 0.45, seed });

test('FFT round-trips a signal', () => {
  const re = Float64Array.from({ length: 64 }, (_, i) => Math.sin(i / 3));
  const im = new Float64Array(64);
  const copy = Float64Array.from(re);
  fft(re, im);
  fft(re, im, true);
  for (let i = 0; i < 64; i++) assert.ok(Math.abs(re[i] - copy[i]) < 1e-9);
});

test('F0 is found from the FFT autocorrelation (pure 160 Hz voice)', () => {
  const { samples, sr } = speech({ f0: 160, f0Drift: 0, jitter: 0, shimmer: 0, f1: 600, f1Wobble: 0, gapSec: 0.05, seed: 1 });
  const f = extractVoiceFeatures(samples, sr);
  assert.ok(Math.abs(f.f0MeanHz - 160) < 4, `F0 ${f.f0MeanHz}`);
  assert.ok(f.jitterPct < 1, `jitter ${f.jitterPct}`);
});

test('works at a 48 kHz phone sample rate', () => {
  const { samples, sr } = speech({ sr: 48000, f0: 210, f0Drift: 0, jitter: 0, shimmer: 0, f1: 700, f1Wobble: 0, gapSec: 0.05, seed: 2 });
  const f = extractVoiceFeatures(samples, sr);
  assert.ok(Math.abs(f.f0MeanHz - 210) < 5, `F0 ${f.f0MeanHz}`);
});

test('silence or too-short speech is refused with a message', () => {
  assert.throws(() => extractVoiceFeatures(new Float32Array(16000 * 3), 16000), /clear speech|too short/);
});

test('tired voice shows more jitter, shimmer, tremor and pauses than rested voice', () => {
  const a = extractVoiceFeatures(rested(3).samples, 16000);
  const b = extractVoiceFeatures(tired(4).samples, 16000);
  assert.ok(b.jitterPct > a.jitterPct, `jitter ${a.jitterPct} -> ${b.jitterPct}`);
  assert.ok(b.shimmerPct > a.shimmerPct, `shimmer ${a.shimmerPct} -> ${b.shimmerPct}`);
  assert.ok(b.pauseRatio > a.pauseRatio, `pause ${a.pauseRatio} -> ${b.pauseRatio}`);
  assert.ok(b.f0SdHz < a.f0SdHz, `f0 spread ${a.f0SdHz} -> ${b.f0SdHz}`);
  assert.equal(validateFeatures(a), null);
});

test('baseline + check: rested passes, tired fails', () => {
  const base = buildBaseline([10, 11, 12].map((s) => extractVoiceFeatures(rested(s).samples, 16000)));
  const ok = scoreCheck(base, extractVoiceFeatures(rested(13).samples, 16000));
  const bad = scoreCheck(base, extractVoiceFeatures(tired(14).samples, 16000));
  assert.equal(ok.verdict, 'pass', JSON.stringify(ok));
  assert.equal(bad.verdict, 'fail', JSON.stringify(bad));
  assert.ok(bad.reasons.length > 0);
  assert.ok(ok.points > bad.points);
});

test('baseline needs 3 samples; bad numbers from a phone are refused', () => {
  assert.throws(() => buildBaseline([]), /3 times/);
  assert.match(validateFeatures({ f0MeanHz: 9999 }) ?? '', /not valid/);
});

test('5-minute countdown, retake once, then restart hold commits', () => {
  const t0 = 1_000_000;
  let r = applyCheck(undefined, 'fail', t0);
  assert.equal(r.hold.status, 'countdown');
  assert.equal(countdownLeftMs(r.hold, t0 + 60_000), COUNTDOWN_MS - 60_000);
  const retake = applyCheck(r.hold, 'recheck', t0 + 120_000);
  assert.equal(retake.hold.status, 'countdown');
  assert.match(applyCheck(retake.hold, 'pass', t0 + 130_000).error ?? '', /already retook/);
  const s = settle(retake.hold, t0 + COUNTDOWN_MS);
  assert.equal(s.committed, true);
  assert.equal(s.hold.status, 'active');
});

test('a pass during the countdown cancels it', () => {
  const r = applyCheck(undefined, 'fail', 0);
  const c = applyCheck(r.hold, 'pass', 60_000);
  assert.equal(c.cancelled, true);
  assert.equal(c.hold.status, 'none');
});

test('an active hold clears only after 15 minutes of rest and a pass', () => {
  const active = settle(applyCheck(undefined, 'fail', 0).hold, COUNTDOWN_MS).hold;
  assert.match(applyCheck(active, 'pass', COUNTDOWN_MS + 60_000).error ?? '', /rest/);
  assert.equal(applyCheck(active, 'pass', COUNTDOWN_MS + MIN_REST_BEFORE_CLEAR_MS).cleared, true);
});

test('check due at start of duty and every 2 hours', () => {
  assert.equal(checkDue(null, undefined, 0).due, true);
  assert.equal(checkDue(0, undefined, CHECK_EVERY_MS - 1).due, false);
  assert.equal(checkDue(0, undefined, CHECK_EVERY_MS).due, true);
});

test('safety tiers and priority dispatch', () => {
  const now = 100 * 86_400_000;
  const good = Array.from({ length: 6 }, (_, i) => ({ atMs: now - i * 3_600_000, verdict: 'pass' as const, points: 95 }));
  const score = safetyScore(good, now);
  assert.ok(score >= 90);
  assert.equal(tierFor(score, good, true, now), 'A');
  assert.equal(tierFor(score, good, false, now), 'none');
  const withFail = [...good, { atMs: now - 3_600_000, verdict: 'fail' as const, points: 20 }];
  assert.ok(safetyScore(withFail, now) < 70);
  assert.equal(canSeeJob('C', true, now, now + 30_000), false);
  assert.equal(canSeeJob('A', true, now, now), true);
  assert.equal(canSeeJob('C', false, now, now), true);
  assert.equal(isPriorityJob({ type: 'medical_courier' }), true);
  assert.equal(atAirport({ lat: 42.2124, lng: -83.3534 }), true);
  assert.equal(atAirport({ lat: 42.3314, lng: -83.0458 }), false); // downtown Detroit
  const q = orderQueue([
    { uid: 'c', tier: 'C', joinedAtMs: 1 },
    { uid: 'a2', tier: 'A', joinedAtMs: 5 },
    { uid: 'a1', tier: 'A', joinedAtMs: 2 },
    { uid: 'b', tier: 'B', joinedAtMs: 0 },
  ]);
  assert.deepEqual(q.map((e) => e.uid), ['a1', 'a2', 'b', 'c']);
  assert.deepEqual(allocateSlots(3, q), ['a1', 'a2', 'b']);
});

test('Schedule C uses the IRS rate for the date driven', () => {
  assert.equal(mileageRateCents(Date.UTC(2026, 2, 1)), 72.5);
  assert.equal(mileageRateCents(Date.UTC(2026, 7, 1)), 76);
  const trips: TaxTrip[] = [
    { id: 'j1', completedAtMs: Date.UTC(2026, 2, 1), fareCents: 2000, platformFeeCents: 400, tipsCents: 300, tollsCents: 0, parkingCents: 200, pickupMiles: 2, tripMiles: 8, milesMeasured: true },
    { id: 'j2', completedAtMs: Date.UTC(2026, 7, 1), fareCents: 3000, platformFeeCents: 600, tipsCents: 0, tollsCents: 150, parkingCents: 0, pickupMiles: 0, tripMiles: 10, milesMeasured: false },
  ];
  const s = buildScheduleC(2026, trips, [{ atMs: Date.UTC(2026, 3, 1), category: 'phone', amountCents: 10000, businessShare: 0.5 }], { method: 'standard', mpg: 25 });
  const line = (l: string) => s.lines.find((x) => x.line === l)!.cents;
  assert.equal(line('1'), 5300);
  assert.equal(line('10'), 1000);
  assert.equal(line('9'), 10 * 72.5 + 10 * 76 + 200 + 150); // 1835
  assert.equal(line('25'), 5000);
  assert.equal(s.netProfitCents, 5300 - 1000 - 1835 - 5000);
  assert.equal(s.businessMiles, 20);
  assert.equal(s.measuredMiles, 10);
  assert.equal(s.fuelGallons, 0.8);
  assert.match(scheduleCCsv(s, trips), /Line 9/);
});

// ── Guard module protocol ───────────────────────────────────────────────────
import { encodeCommand, parseStatus, parseResult, eventForTransition } from '../shared/guard/protocol.ts';
import { signCommand, signResult, canLock } from '../server/vehicleRules.ts';

test('Guard protocol: signed command, status transitions, signed result', () => {
  const secret = 'x'.repeat(40);
  const sig = signCommand(secret, 'c1', 'lock', 123);
  assert.match(sig, /^[0-9a-f]{64}$/);
  assert.equal(JSON.parse(encodeCommand({ commandId: 'c1', action: 'lock', expiresAtMs: 123, signature: sig })).sig, sig);
  const off = parseStatus('{"v":1,"id":"G1","ign":0,"mph":0,"lock":0}')!;
  const on = parseStatus('{"v":1,"id":"G1","ign":1,"mph":null,"lock":0}')!;
  assert.equal(eventForTransition(null, on), 'start');
  assert.equal(eventForTransition(off, on), 'start');
  assert.equal(eventForTransition(on, off), 'park');
  assert.equal(eventForTransition(on, { ...off, speedMph: 5 }), null); // never "park" while moving
  assert.equal(parseStatus('garbage'), null);
  const r = parseResult(`{"v":1,"cid":"c1","r":"locked","sig":"${signResult(secret, 'c1', 'locked')}"}`)!;
  assert.equal(r.signature, signResult(secret, 'c1', 'locked'));
});

test('restart hold lock only when parked with engine off', () => {
  const guard = { paired: true, tier: 'bt' as const };
  const park = { type: 'park' as const, atMs: 0, lat: 42.3, lng: -83, accuracyM: 5, speedMph: 0 };
  assert.equal(canLock(guard, park, false).ok, true);
  assert.equal(canLock(guard, { ...park, type: 'start' }, false).ok, false);
  assert.equal(canLock(guard, { ...park, speedMph: 12 }, false).ok, false);
});

// ── Michigan TNC rules and franchise math ─────────────────────────────────────
import { checkDriverEligibility, statusFromCheckr, vehicleNeedsInspection } from '../shared/compliance/michiganTnc.ts';
import { territoryFor, splitPlatformFee, validateTerritory } from '../shared/franchise/territory.ts';

test('Michigan TNC driver eligibility', () => {
  const now = Date.UTC(2026, 11, 10);
  const ok = { ageYears: 30, licenseValid: true, background: { status: 'clear' as const, completedAtMs: now - 86_400_000 }, drivingRecord: { pulledAtMs: now, movingViolations3y: 4, majorViolations3y: 0 }, vehicleYear: 2023 };
  assert.equal(checkDriverEligibility(ok, now).eligible, true);
  assert.match(checkDriverEligibility({ ...ok, ageYears: 18 }, now).reasons.join(), /19/);
  assert.match(checkDriverEligibility({ ...ok, drivingRecord: { ...ok.drivingRecord, movingViolations3y: 5 } }, now).reasons.join(), /4 moving/);
  assert.match(checkDriverEligibility({ ...ok, drivingRecord: { ...ok.drivingRecord, majorViolations3y: 1 } }, now).reasons.join(), /major/);
  assert.match(checkDriverEligibility({ ...ok, background: { status: 'clear', completedAtMs: now - 400 * 86_400_000 } }, now).reasons.join(), /over 1 year/);
  assert.match(checkDriverEligibility({ ...ok, vehicleYear: 2020 }, now).reasons.join(), /inspection/);
  assert.equal(checkDriverEligibility({ ...ok, vehicleYear: 2020, inspectionAtMs: now - 1000 }, now).eligible, true);
  assert.equal(vehicleNeedsInspection(2021, now), true);
  assert.equal(vehicleNeedsInspection(2022, now), false);
  assert.equal(statusFromCheckr('consider', 'complete'), 'review');
  assert.equal(statusFromCheckr('clear', 'complete'), 'clear');
});

test('franchise territory and fee split', () => {
  const ts = [
    { id: 'a', name: 'A', centre: { lat: 42.33, lng: -83.05 }, radiusMiles: 5, sharePct: 40, active: true },
    { id: 'b', name: 'B', centre: { lat: 42.36, lng: -83.1 }, radiusMiles: 10, sharePct: 30, active: true },
  ];
  assert.equal(territoryFor({ lat: 42.331, lng: -83.051 }, ts)?.id, 'a'); // nearest centre wins on overlap
  assert.equal(territoryFor({ lat: 43.0, lng: -84.0 }, ts), null);
  assert.deepEqual(splitPlatformFee(601, 40), { franchiseCents: 240, stearsafeCents: 361 });
  assert.equal(validateTerritory({ name: 'x', centre: { lat: 0, lng: 0 }, radiusMiles: 200, sharePct: 10 }), 'Radius must be 1–100 miles.');
});
