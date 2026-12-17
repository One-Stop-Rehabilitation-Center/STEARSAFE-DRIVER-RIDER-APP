import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripInsuranceQuote, pickupLegInsuranceCents, isNight } from '../shared/trip/tripInsurance.ts';

const noonDetroit = Date.UTC(2026, 11, 12, 17, 0); // 12:00 EST
const elevenPmDetroit = Date.UTC(2026, 11, 13, 4, 0); // 23:00 EST

test('night is 9 pm – 5 am Detroit time', () => {
  assert.equal(isNight(noonDetroit), false);
  assert.equal(isNight(elevenPmDetroit), true);
});

test('old build numbers: 12.5 mi / 24 min trip', () => {
  // rider P3: 12.5×0.08 + 24×0.03 + 0.45 = 2.17; driver P3: 12.5×0.06 + 24×0.025 + 0.35 = 1.70
  assert.deepEqual(tripInsuranceQuote(12.5, 24, noonDetroit), { riderCents: 217, driverP3Cents: 170, night: false });
  const n = tripInsuranceQuote(12.5, 24, elevenPmDetroit);
  assert.equal(n.riderCents, Math.round(2.17 * 1.25 * 100)); assert.equal(n.night, true);
});

test('minimums: rider $0.75, driver $0.50; pickup leg has no minimum', () => {
  const q = tripInsuranceQuote(0.5, 2, noonDetroit);
  assert.equal(q.riderCents, 75); assert.equal(q.driverP3Cents, 50);
  assert.equal(pickupLegInsuranceCents(2, 6, false), Math.round((2 * 0.04 + 6 * 0.015 + 0.2) * 100));
});
