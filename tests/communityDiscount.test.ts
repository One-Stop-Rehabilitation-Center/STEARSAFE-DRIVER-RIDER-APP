import { test } from 'node:test';
import assert from 'node:assert/strict';
import { communityDiscountCents, discountLeftCents, DISCOUNT_GROUPS, COMMUNITY_DISCOUNT } from '../shared/trip/communityDiscount.ts';
import { monthKey } from '../shared/rewards/tiers.ts';
import { buildReceipt } from '../shared/trip/extras.ts';
import { RATES } from '../server/pricing.ts';

test('5% off the fare, at most $20 a ride and $100 a month', () => {
  assert.equal(communityDiscountCents(2450), 123);
  assert.equal(communityDiscountCents(60000), 2000, '$20 cap on a $600 freight job');
  assert.equal(communityDiscountCents(10000, 300), 300, 'only $3 left this month');
  assert.equal(communityDiscountCents(10000, 0), 0);
});

test('on the rider’s word; not on company-paid rides; $100 a month', () => {
  assert.equal(discountLeftCents(undefined, false), 0);
  assert.equal(discountLeftCents({ communityDiscount: { on: true } }, false), 10000);
  assert.equal(discountLeftCents({ communityDiscount: { on: true } }, true), 0);
  assert.equal(discountLeftCents({ communityDiscount: { on: true }, discountCentsUsed: { [monthKey()]: 9900 } }, false), 100);
  assert.equal(COMMUNITY_DISCOUNT.maxCentsPerMonth, 10000);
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
