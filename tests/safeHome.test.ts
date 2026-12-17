import test from 'node:test';
import assert from 'node:assert/strict';
import { canClaimHandoff, metersApart } from '../shared/safety/safeWayHome.ts';
import { CRASH, CRASH_START, crashPhone, crashText, impactG, onMotion, onSpeed } from '../shared/safety/crash.ts';
import { isPriorityJob } from '../shared/safety/dispatchPriority.ts';
import { alertText } from '../shared/guard/alerts.ts';

const car = { lat: 42.3314, lng: -83.0458 };
const base = { status: 'waiting' as const, expiresAtMs: 2e12, nowMs: 1e12, car, contact: { lat: 42.33141, lng: -83.04581, accuracyM: 8 }, signedInMinutesAgo: 2, soberAndLicensed: true, contactHasOwnHold: false };

test('a trusted contact unlocks only at the car, sober, licensed and freshly signed in', () => {
  assert.equal(canClaimHandoff(base).ok, true);
  const far = canClaimHandoff({ ...base, contact: { lat: 42.3320, lng: -83.0458, accuracyM: 8 } });
  assert.equal(far.ok, false); assert.equal((far as any).code, 'too_far');
  assert.equal((canClaimHandoff({ ...base, soberAndLicensed: false }) as any).code, 'confirm');
  assert.equal((canClaimHandoff({ ...base, signedInMinutesAgo: 30 }) as any).code, 'reauth');
  assert.equal((canClaimHandoff({ ...base, contactHasOwnHold: true }) as any).code, 'own_hold');
  assert.equal((canClaimHandoff({ ...base, nowMs: 3e12 }) as any).code, 'expired');
  assert.equal((canClaimHandoff({ ...base, contact: { ...base.contact, accuracyM: 120 } }) as any).code, 'weak_gps');
  assert.equal((canClaimHandoff({ ...base, status: 'driving' }) as any).code, 'not_waiting');
  assert.ok(metersApart(car, base.contact) < 15);
});

test('the safe ride home is a priority job; family alert text is clear', () => {
  assert.equal(isPriorityJob({ type: 'ride', safeWayHome: true }), true);
  assert.equal(isPriorityJob({ type: 'ride' }), false);
  const t = alertText('safety_hold', 'My Escape');
  assert.match(t.body, /won't restart|will not restart/);
  assert.doesNotMatch(t.body, /shut|stop the car|turn off the engine/i);
});

test('crash: hard impact at speed, then stillness → countdown; potholes and dropped phones do not', () => {
  let s = onSpeed(CRASH_START, 35, 0);
  s = onMotion(s, 6, false, 1000);
  assert.equal(s.stage, 'impact');
  s = onMotion(s, 0.1, true, 5000);
  assert.equal(s.stage, 'impact');
  s = onMotion(s, 0.1, true, 11_500);
  assert.equal(s.stage, 'countdown');
  assert.equal(s.speedBeforeMph, 35);
  // Dropped phone while parked: no speed → nothing.
  assert.equal(onMotion(CRASH_START, 8, false, 1000).stage, 'watching');
  // Pothole: jolt at speed, but the car keeps going.
  let p = onSpeed(CRASH_START, 40, 0);
  p = onMotion(p, 5, false, 500);
  p = onSpeed(p, 38, 3000);
  assert.equal(p.stage, 'watching');
  // Old speed reading (more than 15 s ago) doesn't count.
  assert.equal(onMotion(onSpeed(CRASH_START, 40, 0), 6, false, CRASH.speedWindowMs + 1).stage, 'watching');
});

test('impact math and crash text', () => {
  assert.ok(Math.abs(impactG({ x: 39.24, y: 0, z: 0 }, null) - 4) < 0.01);
  assert.ok(Math.abs(impactG(null, { x: 0, y: 0, z: 9.81 })) < 0.01);
  const t = crashText('Ann', 'https://maps.google.com/?q=1,2', 42);
  assert.match(t, /about 42 mph/); assert.match(t, /call 911/); assert.ok(t.length < 320);
  assert.equal(crashPhone('(313) 555-0123'), '+13135550123');
  assert.equal(crashPhone('911'), null);
});
