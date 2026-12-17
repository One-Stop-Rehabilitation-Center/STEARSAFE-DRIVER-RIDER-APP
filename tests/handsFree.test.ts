// Run: node --test --experimental-strip-types tests/handsFree.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideHandsFree, speedFrom, distanceM, MOVING_MPS, STAY_ON_AFTER_STOP_MS } from '../shared/safety/handsFree.ts';

const base = { isDriver: true, driverMode: true, hasActiveRide: false, speedMps: 0, nowMs: 1_000_000, lastMovingAtMs: null };

test('riders are never put in hands-free mode', () => {
  assert.equal(decideHandsFree({ ...base, isDriver: false, hasActiveRide: true, speedMps: 20 }).on, false);
});

test('active ride turns it on even when parked, in either mode', () => {
  assert.deepEqual(decideHandsFree({ ...base, hasActiveRide: true, speedMps: 0 }).reason, 'active_ride');
  assert.equal(decideHandsFree({ ...base, driverMode: false, hasActiveRide: true }).on, true);
});

test('moving turns it on in driver mode; a passenger (rider mode) is not locked', () => {
  assert.equal(decideHandsFree({ ...base, speedMps: MOVING_MPS + 0.1 }).reason, 'moving');
  assert.equal(decideHandsFree({ ...base, speedMps: 1.5 }).on, false); // walking pace
  assert.equal(decideHandsFree({ ...base, driverMode: false, speedMps: 25 }).on, false);
});

test('stays on through a short stop (red light), then turns off', () => {
  const moving = decideHandsFree({ ...base, speedMps: 15 });
  const light = decideHandsFree({ ...base, speedMps: 0, nowMs: base.nowMs + 30_000, lastMovingAtMs: moving.lastMovingAtMs });
  assert.equal(light.on, true);
  assert.equal(light.reason, 'recently_moving');
  const parked = decideHandsFree({ ...base, speedMps: 0, nowMs: base.nowMs + STAY_ON_AFTER_STOP_MS + 1, lastMovingAtMs: moving.lastMovingAtMs });
  assert.equal(parked.on, false);
  // no GPS reading yet: keep the last decision window
  assert.equal(decideHandsFree({ ...base, speedMps: null, nowMs: base.nowMs + 10_000, lastMovingAtMs: base.nowMs }).on, true);
});

test('speed from the phone, or from two GPS fixes, ignoring GPS jitter', () => {
  assert.equal(speedFrom(null, { lat: 42.33, lng: -83.04, atMs: 0, speedMps: 13 }), 13);
  // ~111 m north in 10 s = ~11 m/s
  const a = { lat: 42.33, lng: -83.04, atMs: 0, accuracyM: 5 };
  const b = { lat: 42.331, lng: -83.04, atMs: 10_000, accuracyM: 5 };
  assert.ok(Math.abs(distanceM(a, b) - 111.2) < 1);
  assert.ok(Math.abs((speedFrom(a, b) ?? 0) - 11.12) < 0.1);
  // 8 m drift with 10 m accuracy each: stopped, not moving
  assert.equal(speedFrom({ ...a, accuracyM: 10 }, { lat: 42.33007, lng: -83.04, atMs: 5000, accuracyM: 10 }), 0);
  // fixes too far apart in time: unknown
  assert.equal(speedFrom(a, { ...b, atMs: 60_000 }), null);
  // phone says null speed: fall back to fixes
  assert.ok((speedFrom(a, { ...b, speedMps: null }) ?? 0) > 10);
});
