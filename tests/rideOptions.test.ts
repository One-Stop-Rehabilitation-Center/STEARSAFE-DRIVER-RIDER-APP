import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanPet, petText, driverTakesPet, splitShares, splitAllowed, poolMatch, poolProblem, poolRefundCents, nextStop,
  cleanFlightNumber, newPickupTime, pickupFromLanding, flightText, type PoolJob,
} from '../shared/trip/rideOptions.ts';

test('pets: cleaned, two only when small and in carriers, cats always in a carrier', () => {
  assert.equal(cleanPet(null), null);
  assert.equal(cleanPet({ kind: 'lion' }), null);
  assert.deepEqual(cleanPet({ kind: 'dog', size: 'large', count: 2 }), { kind: 'dog', size: 'large', count: 1, carrier: false });
  assert.deepEqual(cleanPet({ kind: 'dog', size: 'small', count: 2, carrier: true }), { kind: 'dog', size: 'small', count: 2, carrier: true });
  assert.equal(cleanPet({ kind: 'cat' })!.carrier, true);
  assert.equal(petText(cleanPet({ kind: 'dog', size: 'small' })!), 'small dog, on a leash');
  assert.equal(driverTakesPet(false, null), true, 'no pet: every driver');
  assert.equal(driverTakesPet(undefined, cleanPet({ kind: 'cat' })), false);
  assert.equal(driverTakesPet(true, cleanPet({ kind: 'cat' })), true);
});

test('split fare: friends pay equal shares, the booker covers the odd cent', () => {
  assert.deepEqual(splitShares(2501, 2), { eachCents: 1250, bookerCents: 1251, friends: 1 });
  assert.deepEqual(splitShares(3000, 3), { eachCents: 1000, bookerCents: 1000, friends: 2 });
  assert.equal(splitShares(3000, 5), null);
  assert.equal(splitShares(3000, 1), null);
  const now = Date.now();
  assert.equal(splitAllowed({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi' }, now), null);
  assert.ok(splitAllowed({ status: 'requested', paymentStatus: 'unpaid' }, now));
  assert.ok(splitAllowed({ status: 'completed', paymentStatus: 'paid', paymentIntentId: 'pi', completedAtMs: now - 8 * 86_400_000 }, now));
  assert.ok(splitAllowed({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi', billedTo: 'group' }, now));
});

// Downtown Detroit → Midtown, and a second rider a few blocks away going nearly the same way.
const job = (id: string, rider: string, p: [number, number], d: [number, number], o: Partial<PoolJob> = {}): PoolJob =>
  ({ id, riderId: rider, pickup: { lat: p[0], lng: p[1] }, dropoff: { lat: d[0], lng: d[1] }, passengers: 1, requestedAtMs: 1_000_000, ...o });

test('shared rides: same way matches, the wrong way or a blocked rider never does', () => {
  const a = job('a', 'r1', [42.3314, -83.0458], [42.3594, -83.0665]);
  const b = job('b', 'r2', [42.3335, -83.0470], [42.3570, -83.0650]);
  const m = poolMatch(a, b);
  assert.ok(m);
  assert.equal(m!.stops.length, 4);
  assert.equal(m!.stops[0].kind, 'pickup');
  assert.equal(m!.stops[3].kind, 'dropoff');
  assert.equal(poolMatch(a, job('c', 'r3', [42.3335, -83.0470], [42.2124, -83.3534])), null, 'airport is the other way');
  assert.equal(poolMatch(a, { ...b, blockedUids: ['r1'] }), null);
  assert.equal(poolMatch(a, { ...b, riderId: 'r1' }), null, 'never with yourself');
  assert.equal(poolMatch(a, { ...b, requestedAtMs: 1_000_000 + 30 * 60_000 }), null, '30 minutes apart');
  assert.equal(poolMatch(a, { ...b, children: [{ seat: 'booster' }] }), null);
});

test('shared rides: who can share, the discount, and the next stop', () => {
  assert.equal(poolProblem({ passengers: 2 }), null);
  assert.ok(poolProblem({ passengers: 3 }));
  assert.ok(poolProblem({ passengers: 1, teen: true }));
  assert.ok(poolProblem({ passengers: 1, pet: { kind: 'dog' } }));
  assert.ok(poolProblem({ passengers: 1, wheelchair: true }));
  assert.equal(poolRefundCents(2000), 400);
  const stops = [
    { jobId: 'a', kind: 'pickup' as const, at: { lat: 0, lng: 0 } },
    { jobId: 'b', kind: 'pickup' as const, at: { lat: 0, lng: 0 } },
    { jobId: 'a', kind: 'dropoff' as const, at: { lat: 0, lng: 0 } },
    { jobId: 'b', kind: 'dropoff' as const, at: { lat: 0, lng: 0 } },
  ];
  const st = (m: Record<string, string>) => (id: string) => m[id];
  assert.deepEqual(nextStop(stops, st({ a: 'accepted', b: 'accepted' })), stops[0]);
  assert.deepEqual(nextStop(stops, st({ a: 'in_progress', b: 'accepted' })), stops[1]);
  assert.deepEqual(nextStop(stops, st({ a: 'in_progress', b: 'in_progress' })), stops[2]);
  assert.deepEqual(nextStop(stops, st({ a: 'completed', b: 'in_progress' })), stops[3]);
  assert.equal(nextStop(stops, st({ a: 'completed', b: 'completed' })), null);
  assert.deepEqual(nextStop(stops, st({ a: 'cancelled', b: 'accepted' })), stops[1], 'a cancelled rider’s stops are skipped');
});

test('flights: numbers cleaned, pickup follows the landing time', () => {
  assert.equal(cleanFlightNumber('dl 1234'), 'DL1234');
  assert.equal(cleanFlightNumber('NK-0412'), 'NK412');
  assert.equal(cleanFlightNumber('DAL1234'), 'DAL1234');
  assert.equal(cleanFlightNumber('12 345'), null);
  assert.equal(cleanFlightNumber('hello'), null);
  const lands = Date.UTC(2026, 11, 20, 18, 0);
  assert.equal(pickupFromLanding(lands, false), lands + 20 * 60_000);
  assert.equal(pickupFromLanding(lands, true), lands + 45 * 60_000);
  assert.equal(newPickupTime(lands + 22 * 60_000, lands, false, lands - 3_600_000), null, 'under 5 minutes: unchanged');
  assert.equal(newPickupTime(lands + 20 * 60_000, lands + 3_600_000, false, lands - 3_600_000), lands + 80 * 60_000, 'an hour late: moved');
  assert.ok(flightText({ number: 'DL1234', status: 'delayed', landsAtMs: lands, terminal: 'McNamara', gate: 'A12', baggage: '7', international: false, checkedAtMs: 0 }).startsWith('DL1234 is delayed'));
});
