import { test } from 'node:test';
import assert from 'node:assert/strict';
import { communityDiscountCents, discountApplies, DISCOUNT_GROUPS, COMMUNITY_DISCOUNT } from '../shared/trip/communityDiscount.ts';
import { monthKey } from '../shared/rewards/tiers.ts';
import { buildReceipt } from '../shared/trip/extras.ts';
import { RATES } from '../server/pricing.ts';

test('5% off the fare, at most $3', () => {
  assert.equal(communityDiscountCents(2450), 123);
  assert.equal(communityDiscountCents(10000), 300);
  assert.equal(communityDiscountCents(0), 0);
});

test('on the rider’s word; not on company-paid rides; 30 rides a month', () => {
  assert.equal(discountApplies(undefined, false), false);
  assert.equal(discountApplies({ communityDiscount: { on: true } }, false), true);
  assert.equal(discountApplies({ communityDiscount: { on: true } }, true), false);
  assert.equal(discountApplies({ communityDiscount: { on: true }, discountUses: { [monthKey()]: COMMUNITY_DISCOUNT.maxRidesPerMonth } }, false), false);
});

test('groups include low-income, homeless and returning citizens; no tax or donation words', () => {
  const all = DISCOUNT_GROUPS.join(' ');
  for (const w of ['Low-income', 'homelessness', 'Returning citizens', 'veterans', 'Seniors']) assert.ok(all.includes(w), w);
  assert.ok(!/tax|donat|charit/i.test(all));
});

test('receipt shows the discount, pet fee and insurance correctly', () => {
  const r = buildReceipt({ id: 'job12345678', type: 'ride', pickup: { label: 'A' }, dropoff: { label: 'B' }, miles: 10, minutes: 20, fareCents: 2000 - 100 + 500 + 200, discountCents: 100, petFeeCents: 500, insuranceCents: 200, paymentStatus: 'paid' } as never, RATES.ride);
  assert.equal(r.totalCents, 2600);
  assert.ok(r.lines.some((l) => l.label === 'Community discount' && l.cents === -100));
  assert.ok(!r.lines.some((l) => l.label.startsWith('Minimum')), JSON.stringify(r.lines));
});
