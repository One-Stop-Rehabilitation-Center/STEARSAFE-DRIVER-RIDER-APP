import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tierFor, nextTier, translatorDaysLeft, countRides, monthKey } from '../shared/rewards/tiers.ts';

test('levels by rides in 12 months', () => {
  assert.equal(tierFor(0).key, 'bronze'); assert.equal(tierFor(5).key, 'silver'); assert.equal(tierFor(14).key, 'silver');
  assert.equal(tierFor(15).key, 'gold'); assert.equal(tierFor(30).key, 'platinum'); assert.equal(tierFor(50).key, 'diamond');
  assert.equal(nextTier(12)?.ridesToGo, 3); assert.equal(nextTier(60), null);
  assert.equal(tierFor(4).priority, false); assert.equal(tierFor(5).priority, true);
});
test('monthly translator allowance resets each month', () => {
  const now = Date.UTC(2026, 11, 17, 15);
  assert.equal(translatorDaysLeft(tierFor(30), { month: monthKey(now), translatorDays: 1 }, now), 1);
  assert.equal(translatorDaysLeft(tierFor(30), { month: '2026-11', translatorDays: 2 }, now), 2);
  assert.equal(translatorDaysLeft(tierFor(5), undefined, now), 0);
});
test('only completed rides in the last 12 months count', () => {
  const now = Date.now();
  assert.equal(countRides([{ status: 'completed', completedAtMs: now }, { status: 'cancelled', completedAtMs: now }, { status: 'completed', completedAtMs: now - 400 * 86_400_000 }], now), 1);
});
