import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceStatus, jobFitsRange, minutesToCharge, isHighCost, milesBetween } from '../shared/vehicle/care.ts';

test('service reminders: soon within 500 miles, overdue past due, EV has no oil change', () => {
  const s = serviceStatus('gas', 10_000, { oil: 5_400, tires: 2_000 });
  assert.equal(s.find((x) => x.key === 'oil')?.state, 'soon');
  assert.equal(s.find((x) => x.key === 'tires')?.state, 'overdue');
  assert.equal(s.find((x) => x.key === 'brakes')?.state, 'unknown');
  assert.equal(serviceStatus('ev', 1000, {}).some((x) => x.key === 'oil'), false);
});

test('range check warns only with a fresh reading', () => {
  const now = Date.now();
  assert.equal(jobFitsRange({ rangeMiles: 30, readAtMs: now, toPickupMiles: 5, tripMiles: 20, fuel: 'gas', nowMs: now }).fits, true);
  const v = jobFitsRange({ rangeMiles: 30, readAtMs: now, toPickupMiles: 10, tripMiles: 25, fuel: 'ev', nowMs: now });
  assert.equal(v.fits, false);
  if (!v.fits) assert.match(v.message, /charge first/);
  assert.equal(jobFitsRange({ rangeMiles: 5, readAtMs: now - 13 * 3_600_000, toPickupMiles: 10, tripMiles: 25, fuel: 'gas', nowMs: now }).fits, true);
});

test('charge time and high cost', () => {
  assert.equal(minutesToCharge(66, 20, 80, 'l2'), 207);
  assert.equal(isHighCost(60, [40, 42, 38]), true);
  assert.equal(isHighCost(45, [40, 42, 38]), false);
  assert.ok(Math.abs(milesBetween({ lat: 42.3314, lng: -83.0458 }, { lat: 42.2162, lng: -83.3554 }) - 17.5) < 1.5);
});

test('service is due by time even if miles are low', () => {
  const now = Date.now();
  const s = serviceStatus('gas', 1000, { tires: 900 }, { tires: now - 200 * 86_400_000 }, now);
  assert.equal(s.find((x) => x.key === 'tires')?.state, 'overdue');
  const t = serviceStatus('gas', 1000, { tires: 900 }, { tires: now - 170 * 86_400_000 }, now);
  assert.equal(t.find((x) => x.key === 'tires')?.state, 'soon');
});
