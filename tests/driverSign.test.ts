import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signMessage } from '../shared/safety/driverSign.ts';

test('sign check messages', () => {
  assert.equal(signMessage({ valid: false, why: 'Expired.' }).tone, 'bad');
  assert.match(signMessage({ valid: true, firstName: 'Ann', vehicle: 'Blue Malibu', yourTrip: 'no' }).title, /NOT your driver/);
  const yes = signMessage({ valid: true, firstName: 'Ann', vehicle: 'Blue Malibu', yourTrip: 'yes', plate: 'ABC123' });
  assert.equal(yes.tone, 'good'); assert.match(yes.detail, /ABC123/);
  assert.equal(signMessage({ valid: true, firstName: 'Ann', vehicle: 'Blue Malibu' }).tone, 'warn');
});

import { checkInDue } from '../shared/safety/rideCheckIn.ts';
test('ride check-in: 5 minutes in, then every 20 minutes after an answer', () => {
  const m = 60_000;
  assert.equal(checkInDue(undefined, null, 10 * m), false);
  assert.equal(checkInDue(0, null, 4 * m), false);
  assert.equal(checkInDue(0, null, 5 * m), true);
  assert.equal(checkInDue(0, 6 * m, 20 * m), false);
  assert.equal(checkInDue(0, 6 * m, 26 * m), true);
});
