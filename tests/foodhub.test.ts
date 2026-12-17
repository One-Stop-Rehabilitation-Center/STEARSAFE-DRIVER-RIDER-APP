import test from 'node:test';
import assert from 'node:assert/strict';
import { annualFeeCents, badgeFor, cleanMenuItem, etaMinutes, FEES, itemsFor, nextPaidThrough, priceOrder, slugify } from '../shared/foodhub/rules.ts';

const now = Date.UTC(2026, 11, 13);
const day = 86_400_000;
const full = (kind: any, exp = now + 200 * day) => Object.fromEntries(itemsFor(kind).map((i) => [i.key, { number: 'N1', expiresAtMs: exp, verifiedAtMs: now - day }]));

test('badge: verified only when every item is confirmed, unexpired, and the year is paid', () => {
  assert.equal(badgeFor({ kind: 'food_truck', compliance: full('food_truck'), paidThroughMs: now + 100 * day }, now).state, 'verified');
  assert.equal(badgeFor({ kind: 'food_truck', compliance: full('food_truck'), paidThroughMs: null }, now).state, 'unpaid');
  assert.equal(badgeFor({ kind: 'food_truck', compliance: full('food_truck', now + 10 * day), paidThroughMs: now + 100 * day }, now).state, 'expiring_soon');
  assert.equal(badgeFor({ kind: 'food_truck', compliance: full('food_truck', now - day), paidThroughMs: now + 100 * day }, now).state, 'lapsed');
  const c: any = full('food_truck'); c.food_license = { ...c.food_license, verifiedAtMs: null };
  const b = badgeFor({ kind: 'food_truck', compliance: c, paidThroughMs: now + 100 * day }, now);
  assert.equal(b.state, 'pending'); assert.deepEqual(b.missing, ['Food establishment license']);
  // Restaurants don't need a commissary or commercial auto insurance.
  assert.ok(!itemsFor('restaurant').some((i) => i.key === 'commissary' || i.key === 'auto_insurance'));
});

test('fees: founding $99 then $199; $75 per extra driver; renewing early keeps the time', () => {
  assert.equal(annualFeeCents(now, 10, 0, true), 9900);
  assert.equal(annualFeeCents(now, 100, 0, true), 19900);
  assert.equal(annualFeeCents(FEES.foundingUntilMs + 1, 0, 2, true), 19900 + 15000);
  assert.equal(annualFeeCents(now, 0, 0, false), 19900);
  const early = nextPaidThrough(now + 30 * day, now);
  assert.equal(new Date(early).getUTCFullYear(), 2028);
});

test('orders priced from the menu; 5% pickup, 15% delivery; stock respected', () => {
  const menu = [{ id: 'a', name: 'Taco', priceCents: 350, inStock: 5 }, { id: 'b', name: 'Horchata', priceCents: 400, inStock: null }];
  const p = priceOrder(menu, [{ itemId: 'a', qty: 2 }, { itemId: 'b', qty: 1 }], 'pickup') as any;
  assert.equal(p.subtotalCents, 1100); assert.equal(p.platformFeeCents, 55); assert.equal(p.totalCents, 1149);
  const d = priceOrder(menu, [{ itemId: 'a', qty: 2 }], 'delivery', 650) as any;
  assert.equal(d.platformFeeCents, 105); assert.equal(d.totalCents, 700 + 49 + 650);
  assert.match((priceOrder(menu, [{ itemId: 'a', qty: 6 }], 'pickup') as any).error, /Only 5/);
  assert.match((priceOrder(menu, [], 'pickup') as any).error, /empty/);
});

test('menu: alcohol, tobacco, vapes, cannabis blocked', () => {
  for (const n of ['Craft Beer', 'Cigars', 'Vape pen', 'THC gummies', 'Hard Seltzer']) assert.ok('error' in cleanMenuItem({ name: n, priceCents: 500 }, 'x'), n);
  assert.ok(!('error' in cleanMenuItem({ name: 'Root beer float', priceCents: 500 }, 'x')), 'root beer is not alcohol');
  assert.ok('error' in cleanMenuItem({ name: 'Root beer and a beer', priceCents: 500 }, 'x'));
  assert.equal(slugify('Mae’s Ice Cream!'), 'mae-s-ice-cream');
  assert.ok(etaMinutes({ lat: 42.33, lng: -83.05 }, { lat: 42.36, lng: -83.05 }) >= 5);
});

test('the Food Hub app uses the exact same rules as the server', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const a = fs.readFileSync(path.join(import.meta.dirname, '..', 'shared', 'foodhub', 'rules.ts'), 'utf8');
  const b = fs.readFileSync(path.join(import.meta.dirname, '..', '..', 'stearsafe-food-safety-hub', 'shared', 'rules.ts'), 'utf8');
  assert.equal(a, b, 'copy shared/foodhub/rules.ts to stearsafe-food-safety-hub/shared/rules.ts');
});
