// Run: node --test --experimental-strip-types tests/meetup.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atMeetup, metersBetween, feetApart, firstName, driverReadyMessage, driverArrivedMessage, RIDER_PROMPT, SIX_FEET_M } from '../shared/safety/meetup.ts';

const now = 1_000_000;
const base = { lat: 42.3314, lng: -83.0458, atMs: now };
// about 1 metre north
const north = (m: number, accM = 4) => ({ lat: base.lat + m / 111_195, lng: base.lng, accM, atMs: now });

test('distance math', () => {
  assert.ok(Math.abs(metersBetween(base, north(10)) - 10) < 0.1);
  assert.equal(feetApart(base, north(SIX_FEET_M)), 6);
});

test('fires at the car, allowing for GPS accuracy, never from down the street', () => {
  assert.equal(atMeetup({ ...base, accM: 3 }, north(1.5, 3), now), true); // 5 ft apart
  assert.equal(atMeetup({ ...base, accM: 3 }, north(7, 3), now), true); // within 6 ft + 6 m accuracy
  assert.equal(atMeetup({ ...base, accM: 3 }, north(12, 3), now), false); // too far for those fixes
  assert.equal(atMeetup({ ...base, accM: 80 }, north(30, 80), now), false); // poor GPS is capped
  assert.equal(atMeetup(null, north(1), now), false);
});

test('old readings never fire', () => {
  assert.equal(atMeetup({ ...base, accM: 3, atMs: now - 120_000 }, north(1, 3), now), false);
});

test('what each person hears', () => {
  assert.equal(RIDER_PROMPT, 'Are you ready to ride STEARSafe?');
  assert.equal(firstName('Tasha W.'), 'Tasha');
  assert.equal(firstName('Deleted user'), 'your rider');
  assert.equal(driverReadyMessage('Tasha W.'), 'Tasha is ready to ride STEARSafe. Tasha is depending on you to keep them safe.');
  assert.equal(driverReadyMessage(''), 'Your rider is ready to ride STEARSafe. Your rider is depending on you to keep them safe.');
  assert.equal(driverArrivedMessage('Tasha W.'), 'You have arrived. Your rider is Tasha.');
});

import { pickupArrivedMessage, READY_CHECK_TYPES } from '../shared/safety/meetup.ts';
test('ready-to-ride check is for rides only; courier pickups use the customer name', () => {
  assert.deepEqual(READY_CHECK_TYPES, ['ride']);
  assert.equal(pickupArrivedMessage('Henry Ford Health lab'), 'You have arrived at the pickup for Henry Ford Health lab.');
});
