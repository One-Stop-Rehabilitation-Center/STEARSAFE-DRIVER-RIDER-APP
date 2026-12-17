import { test } from 'node:test';
import assert from 'node:assert/strict';
import { riderCancelQuote, noShowQuote, cancelFeeCents, drivenMiles, CANCEL_POLICY } from '../shared/trip/cancellation.ts';

const M = 60_000;
const T = 1_800_000_000_000;

test('fee is $5–$10: $5 + 20¢ per ride mile + 50¢ per mile the driver drove, rounded to 50¢', () => {
  assert.equal(cancelFeeCents(0, 0), 500);
  assert.equal(cancelFeeCents(4, 2), 700); // $6.80 → $7.00
  assert.equal(cancelFeeCents(10, 3), 850); // $5 + $2 + $1.50
  assert.equal(cancelFeeCents(25, 8), 1000); // capped at $10
  assert.equal(cancelFeeCents(2, 0, CANCEL_POLICY.noShowMinCents), 700);
});

test('miles driven: measured, then start-to-now, then estimated from time', () => {
  assert.equal(drivenMiles({ status: 'arrived', tax: { pickupMiles: 3.2 } }, T), 3.2);
  const d = drivenMiles({ status: 'accepted', driverStartLoc: { lat: 42.33, lng: -83.05 }, driverLoc: { lat: 42.36, lng: -83.05 } }, T);
  assert.ok(d > 2 && d < 2.2);
  assert.equal(drivenMiles({ status: 'accepted', acceptedAtMs: T - 10 * M }, T), 4);
});

test('free before a driver accepts and within 5 minutes after', () => {
  assert.equal(riderCancelQuote({ status: 'requested', fareCents: 2000 }, T).feeCents, 0);
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 2000, acceptedAtMs: T - 4 * M }, T).feeCents, 0);
});

test('after 5 minutes the fee depends on trip length and distance driven; waived if late or for safety', () => {
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 2000, miles: 3, acceptedAtMs: T - 6 * M }, T).feeCents, 700); // 5+0.6+1.2
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 4000, miles: 20, acceptedAtMs: T - 15 * M }, T).feeCents, 1000);
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 2000, acceptedAtMs: T - 21 * M }, T).feeCents, 0);
  assert.equal(riderCancelQuote({ status: 'arrived', fareCents: 2000, acceptedAtMs: T - 30 * M }, T, 'safety').feeCents, 0);
});

test('fee is never more than the fare', () => {
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 450, acceptedAtMs: T - 10 * M }, T).feeCents, 450);
});

test('scheduled rides: free until 1 hour before, then the same $5–$10 fee', () => {
  assert.equal(riderCancelQuote({ status: 'accepted', fareCents: 4000, miles: 10, acceptedAtMs: T - 60 * M, scheduledForMs: T + 120 * M }, T).feeCents, 0);
  const q = riderCancelQuote({ status: 'accepted', fareCents: 4000, miles: 10, acceptedAtMs: T - 10 * M, scheduledForMs: T + 30 * M }, T);
  assert.ok(q.feeCents >= 500 && q.feeCents <= 1000);
});

test('no-show only after the driver waits 10 minutes; at least $7, at most $10', () => {
  const early = noShowQuote({ status: 'arrived', fareCents: 2000, arrivedAtMs: T - 9 * M }, T);
  assert.equal(early.allowed, false);
  assert.ok(early.waitLeftMs > 0);
  const late = noShowQuote({ status: 'arrived', fareCents: 2000, miles: 2, arrivedAtMs: T - 10 * M, tax: { pickupMiles: 1 } }, T);
  assert.deepEqual([late.allowed, late.feeCents], [true, 700]);
  const far = noShowQuote({ status: 'arrived', fareCents: 5000, miles: 15, arrivedAtMs: T - 12 * M, tax: { pickupMiles: 6 } }, T);
  assert.equal(far.feeCents, 1000);
});
