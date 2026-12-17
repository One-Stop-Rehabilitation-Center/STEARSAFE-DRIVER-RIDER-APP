import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanMessage, appendMessage, validateRating, needsSafetyReview, validateTip, buildReceipt, receiptText, validatePhoto, validateDelivery, MAX_MESSAGES_KEPT } from '../shared/trip/extras.ts';
import { RATES } from '../server/pricing.ts';

test('trip messages strip phone numbers and links, keep the last 40', () => {
  assert.equal(cleanMessage('call me 313-555-0199 or https://x.co/a'), 'call me [number removed] or [link removed]');
  assert.equal(cleanMessage('   '), null);
  let list: any[] = [];
  for (let i = 0; i < 50; i++) list = appendMessage(list, { from: 'rider', text: String(i), atMs: i });
  assert.equal(list.length, MAX_MESSAGES_KEPT);
  assert.equal(list[0].text, '10');
});

test('rating: 1-5 stars, known compliments only; low or flagged goes to safety review', () => {
  assert.ok('error' in (validateRating({ stars: 6 }) as any));
  const r = validateRating({ stars: 5, compliments: ['Safe driving', 'hack', 'Safe driving'] }) as any;
  assert.deepEqual(r.compliments, ['Safe driving']);
  assert.equal(needsSafetyReview(r), false);
  assert.equal(needsSafetyReview(validateRating({ stars: 2 }) as any), true);
  assert.equal(needsSafetyReview(validateRating({ stars: 5, safetyIssue: true }) as any), true);
});

test('tips: $1 to $200', () => {
  assert.equal(validateTip(500), 500);
  assert.ok(typeof validateTip(50) !== 'number');
  assert.ok(typeof validateTip(30000) !== 'number');
});

test('Michigan receipt lists origin, destination, time, distance and an itemized fee that adds up', () => {
  const job = { id: 'abc12345xyz', type: 'ride', pickup: { label: 'Campus Martius' }, dropoff: { label: 'Eastern Market' }, miles: 2.1, minutes: 9, fareCents: 800, paymentStatus: 'paid', in_progressAtMs: 1_000_000, completedAtMs: 1_000_000 + 11 * 60000, tripMiles: 2.3, milesMeasured: true, tipCents: 300 };
  const r = buildReceipt(job, RATES.ride);
  assert.equal(r.minutes, 11);
  assert.equal(r.miles, 2.3);
  assert.equal(r.totalCents, 1100);
  const fare = r.lines.filter((l) => !l.label.startsWith('Tip')).reduce((s, l) => s + l.cents, 0);
  assert.equal(fare, 800);
  const t = receiptText(r);
  for (const want of ['From: Campus Martius', 'To: Eastern Market', 'Time: 11 min', 'Distance: 2.3 mi', 'Total: $11.00']) assert.ok(t.includes(want), want);
});

test('driver photo must be a small JPEG; delivery proof needs a name for courier and freight', () => {
  assert.equal(typeof validatePhoto('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), 'string');
  assert.ok(typeof validatePhoto('data:image/png;base64,iVBOR') !== 'string');
  assert.ok(typeof validatePhoto('data:image/jpeg;base64,' + '/9j/' + 'A'.repeat(200_000)) !== 'string');
  assert.equal(validateDelivery('ride', {}), null);
  assert.ok('error' in (validateDelivery('medical_courier', { receivedBy: ' ' }) as any));
  assert.deepEqual(validateDelivery('freight', { receivedBy: 'J. Smith, dock 4' }), { receivedBy: 'J. Smith, dock 4' });
});

test('report: kinds, note required; lost item keeps messages open 72 hours', async () => {
  const { cleanReport, messagesOpen, LOST_ITEM_MESSAGES_MS } = await import('../shared/trip/extras.ts');
  assert.ok('error' in cleanReport({ kind: 'nope', note: 'hello' }));
  assert.ok('error' in cleanReport({ kind: 'lost_item', note: '' }));
  assert.deepEqual(cleanReport({ kind: 'lost_item', note: 'Black umbrella, back seat' }), { kind: 'lost_item', note: 'Black umbrella, back seat' });
  const now = Date.now();
  assert.equal(messagesOpen({ status: 'completed' }, now), false);
  assert.equal(messagesOpen({ status: 'completed', lostItemUntilMs: now + LOST_ITEM_MESSAGES_MS }, now), true);
  assert.equal(messagesOpen({ status: 'in_progress' }, now), true);
});
