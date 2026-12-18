import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOOKING_FEE_CENTS, insuranceShares, payerForBooking } from '../shared/trip/fees.ts';
import { buildReceipt } from '../shared/trip/extras.ts';

test('booking fee is $2.99', () => {
  assert.equal(BOOKING_FEE_CENTS, 299);
});

test('insurance split: rider gets the odd cent, shares add up', () => {
  assert.deepEqual(insuranceShares(301, 'split'), { riderCents: 151, driverCents: 150 });
  assert.deepEqual(insuranceShares(300, 'split'), { riderCents: 150, driverCents: 150 });
  for (const t of [0, 1, 125, 999]) {
    const s = insuranceShares(t, 'split');
    assert.equal(s.riderCents + s.driverCents, t);
  }
});

test('driver pays all, company pays all', () => {
  assert.deepEqual(insuranceShares(300, 'driver'), { riderCents: 0, driverCents: 300 });
  assert.deepEqual(insuranceShares(300, 'company'), { riderCents: 300, driverCents: 0 });
  assert.equal(payerForBooking(true), 'company');
  assert.equal(payerForBooking(false), 'split');
});

const rate = { label: 'Ride', baseCents: 300, perMileCents: 150, perMinuteCents: 30, minimumCents: 800 };
const base = { id: 'abcdefgh1234', type: 'ride', pickup: { label: 'A' }, dropoff: { label: 'B' }, miles: 10, minutes: 20, paymentStatus: 'paid' };
// Fare 300 + 1500 + 600 = 2400; insurance share 150; booking fee 299.

test('receipt shows the booking fee and the rider insurance share, and totals to what was charged', () => {
  const r = buildReceipt({ ...base, fareCents: 2400 + 150 + 299, insuranceCents: 150, bookingFeeCents: 299 }, rate);
  assert.ok(r.lines.some((l) => l.label.startsWith('Booking fee') && l.cents === 299));
  assert.ok(r.lines.some((l) => l.label.startsWith('Trip insurance, your share') && l.cents === 150));
  assert.ok(!r.lines.some((l) => l.label.startsWith('Minimum fare') || l.label === 'Rounding'));
  assert.equal(r.totalCents, 2849);
});

test('receipt: driver paid the whole insurance, rider half refunded once (not double-counted)', () => {
  const r = buildReceipt({ ...base, fareCents: 2849, insuranceCents: 150, coveredByDriverCents: 150, refundedCents: 150, bookingFeeCents: 299, paymentStatus: 'partially_refunded' }, rate);
  assert.ok(r.lines.some((l) => l.label.startsWith('Trip insurance paid by your driver') && l.cents === -150));
  assert.ok(!r.lines.some((l) => l.label.startsWith('Refunded to your card')));
  assert.equal(r.totalCents, 2699);
});
