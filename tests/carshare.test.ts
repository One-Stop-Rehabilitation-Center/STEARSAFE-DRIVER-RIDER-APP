import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingMoney, carShareDisclosures, validateListing, validateBooking, recallGate, parseRecalls } from '../shared/carshare/rules.ts';

test('booking money: 15% fee from the owner side', () => {
  assert.deepEqual(bookingMoney(35000, 1), { totalCents: 35000, feeCents: 5250, ownerCents: 29750 });
});

test('all nine MCL 257.2251 disclosures are shown, with the support number', () => {
  const d = carShareDisclosures({ supportPhone: '(313) 510-3610' });
  assert.equal(d.length, 9);
  assert.ok(d.some((x) => x.includes('(313) 510-3610')));
  assert.ok(d.some((x) => /30 days/.test(x)));
  assert.ok(d.some((x) => /indemnification/.test(x)));
});

test('listing and booking validation', () => {
  assert.ok('error' in (validateListing({ vehicleId: 'v', weeklyCents: 5000, area: 'Detroit', insurer: 'X Co', policyAllowsSharing: true }) as any));
  assert.ok(!('error' in (validateListing({ vehicleId: 'v', weeklyCents: 35000, area: 'Detroit', insurer: 'X Co', policyAllowsSharing: true }) as any)));
  const ok = { listingId: 'l', weeks: 2, startMs: Date.now() + 1000, licenseNumber: 'L123456', licenseState: 'mi', address: '1 Main St, Detroit', personalPolicy: '' };
  assert.ok('error' in (validateBooking(ok, true) as any));
  assert.equal((validateBooking(ok, false) as any).licenseState, 'MI');
  assert.ok('error' in (validateBooking({ ...ok, weeks: 9 }, false) as any));
});

test('recall gate and NHTSA parsing', () => {
  assert.match(recallGate(null, false)!, /recall check/);
  assert.match(recallGate({ atMs: Date.now(), count: 2 }, false)!, /repaired/);
  assert.equal(recallGate({ atMs: Date.now(), count: 2 }, true), null);
  assert.equal(recallGate({ atMs: Date.now() - 8 * 86_400_000, count: 0 }, false), 'Run the safety recall check first.');
  assert.deepEqual(parseRecalls({ results: [{ NHTSACampaignNumber: '24V1', Component: 'BRAKES', Summary: 's' }, {}] }), [{ campaign: '24V1', component: 'BRAKES', summary: 's' }]);
});
