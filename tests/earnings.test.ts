import { test } from 'node:test';
import assert from 'node:assert/strict';
import { earningsSummary } from '../shared/trip/earnings.ts';

test('earnings: base and paid tips per day, ignores unpaid tips and old or unfinished trips', () => {
  const now = new Date(2026, 11, 17, 18, 0).getTime();
  const day = 86_400_000;
  const s = earningsSummary([
    { status: 'completed', completedAtMs: now - 1000, driverEarningsCents: 2000, tip: { cents: 500, status: 'paid' } },
    { status: 'completed', completedAtMs: now - day, driverEarningsCents: 1500, tip: { cents: 300, status: 'pending' } },
    { status: 'cancelled', completedAtMs: now, driverEarningsCents: 999 },
    { status: 'completed', completedAtMs: now - 10 * day, driverEarningsCents: 5000 },
  ], 7, now);
  assert.equal(s.trips, 2); assert.equal(s.baseCents, 3500); assert.equal(s.tipCents, 500); assert.equal(s.tipPct, 14);
  assert.equal(s.days.length, 7); assert.equal(s.bestDay?.baseCents, 2000);
});
