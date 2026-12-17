import { test } from 'node:test';
import assert from 'node:assert/strict';
import { upfrontTier, royaltyCents, driverClearance } from '../shared/partners/licensing.ts';

test('old fee schedule', () => {
  assert.equal(upfrontTier(8).upfrontCents, 2_000_000);
  assert.equal(upfrontTier(40).upfrontCents, 5_000_000);
  assert.equal(upfrontTier(100).upfrontCents, 10_000_000);
  assert.equal(upfrontTier(1000).upfrontCents, 50_000_000);
  assert.equal(upfrontTier(5000).upfrontCents, 300_000_000);
  assert.equal(upfrontTier(50000).upfrontCents, 500_000_000);
  assert.equal(royaltyCents(2500), 200);
});

test('driver clearance only checks the modules the partner licensed', () => {
  const ok = { hasBaseline: true, holdActive: false, checkDue: false, lastPassAtMs: 1, vehicleGuard: false };
  assert.equal(driverClearance(ok, ['driver_safety_check']).cleared, true);
  assert.equal(driverClearance(ok, ['driver_safety_check', 'vehicle_guard']).cleared, false);
  const hold = driverClearance({ ...ok, holdActive: true, checkDue: true }, ['driver_safety_check']);
  assert.equal(hold.cleared, false); assert.match(hold.reasons[0], /rest hold/);
});
