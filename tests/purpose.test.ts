import test from 'node:test';
import assert from 'node:assert/strict';
import { suggestPurpose, cleanPurpose, businessTripsCsv } from '../shared/trip/purpose.ts';
import { buildReceipt, receiptText } from '../shared/trip/extras.ts';

test('suggests business or personal from the destination', () => {
  assert.equal(suggestPurpose('GM Renaissance Center headquarters'), 'business');
  assert.equal(suggestPurpose('Cass Technical High School'), 'school');
  assert.equal(suggestPurpose('Wayne State University'), 'education');
  assert.equal(suggestPurpose('Bright Horizons Daycare'), 'childcare');
  assert.equal(suggestPurpose('Henry Ford Hospital'), 'medical');
  assert.equal(suggestPurpose('1234 Elm St, Detroit'), 'personal');
  assert.equal(suggestPurpose('1234 Elm St', { companyGroup: true }), 'business');
  assert.equal(cleanPurpose('hacker'), 'personal');
});

test('business trip CSV for taxes, and the receipt shows the purpose', () => {
  const csv = businessTripsCsv([
    { completedAtMs: Date.UTC(2026, 2, 3), from: 'Home', to: 'Client "A" office', miles: 7.26, fareCents: 2310, purpose: 'business', note: 'pitch' },
    { completedAtMs: Date.UTC(2026, 2, 4), from: 'Home', to: 'Mall', miles: 3, fareCents: 900, purpose: 'personal' },
  ]);
  const rows = csv.split('\n');
  assert.equal(rows.length, 2);
  assert.equal(rows[0], 'Date,Service,From,To,Miles,Amount (USD),Business purpose note');
  assert.equal(rows[1], '2026-03-03,"Ride","Client ""A"" office",7.3,23.10,"pitch"'.replace('"Ride","Client', '"Ride","Home","Client'));
  const r = buildReceipt({ id: 'job12345678', pickup: { label: 'A' }, dropoff: { label: 'B' }, miles: 5, minutes: 10, fareCents: 1500, purpose: 'business' } as any, { label: 'Safe Ride', baseCents: 300, perMileCents: 150, perMinuteCents: 30, minimumCents: 1000 });
  assert.match(receiptText(r), /Safe Ride · Business trip/);
});

test('medical trips download lists only medical trips', async () => {
  const { businessTripsCsv } = await import('../shared/trip/purpose.ts');
  const csv = businessTripsCsv([
    { completedAtMs: Date.UTC(2026, 0, 5), from: 'Home', to: 'Clinic', miles: 4, fareCents: 1500, purpose: 'medical' },
    { completedAtMs: Date.UTC(2026, 0, 6), from: 'Home', to: 'Office', miles: 9, fareCents: 2200, purpose: 'business' },
  ], 'medical');
  assert.match(csv, /Medical purpose note/); assert.match(csv, /Clinic/); assert.doesNotMatch(csv, /Office/);
});

test('tax download covers deliveries and subtracts refunds', () => {
  const csv = businessTripsCsv([
    { completedAtMs: Date.UTC(2026, 4, 1), service: 'Food delivery', from: 'Mo’s Kitchen', to: 'Office', miles: 3, fareCents: 899, purpose: 'business' },
    { completedAtMs: Date.UTC(2026, 4, 2), service: 'Freight', from: 'Shop', to: 'Client', miles: 10, fareCents: 5000, refundedCents: 600, purpose: 'business' },
  ]);
  const rows = csv.split('\n');
  assert.match(rows[1], /^2026-05-01,"Food delivery",/);
  assert.match(rows[2], /^2026-05-02,"Freight",.*,44\.00,/);
});
