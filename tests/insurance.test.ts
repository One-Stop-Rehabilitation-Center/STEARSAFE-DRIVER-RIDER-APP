// Run: node --test --experimental-strip-types tests/insurance.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agencyConfig, validateQuoteRequest, underDailyLimit, consentText, CONSENT_VERSION } from '../shared/insurance/quote.ts';

const good = () => ({
  lines: ['vehicle_owner', 'renter'],
  name: '  Tasha   Williams ',
  contact: { method: 'phone', value: '1 (313) 555-0142' },
  zip: '48226',
  bestTime: 'evening',
  vehicles: 3,
  consent: { accepted: true, version: CONSENT_VERSION },
});

test('stays off until the agency is licensed and named', () => {
  assert.deepEqual(agencyConfig({}), { enabled: false });
  assert.deepEqual(agencyConfig({ INSURANCE_AGENCY_NAME: 'STEARSafe Insurance Agency LLC', INSURANCE_AGENCY_LICENSE: '' }), { enabled: false });
  const on = agencyConfig({ INSURANCE_AGENCY_NAME: 'STEARSafe Insurance Agency LLC', INSURANCE_AGENCY_LICENSE: '1234567', INSURANCE_PRODUCER_NAME: 'Jeanell Land' });
  assert.equal(on.enabled, true);
  assert.match(consentText('STEARSafe Insurance Agency LLC'), /not a policy/);
});

test('a good request is cleaned', () => {
  const r = validateQuoteRequest(good());
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.name, 'Tasha Williams');
  assert.equal(r.value.contact.value, '(313) 555-0142');
  assert.equal(r.value.vehicles, 3);
});

test('bad requests are refused with a plain reason', () => {
  const cases: [Record<string, unknown>, RegExp][] = [
    [{ lines: [] }, /at least one/],
    [{ lines: ['boat'] }, /Unknown/],
    [{ name: 'A' }, /name/],
    [{ contact: { method: 'phone', value: '555-0142' } }, /10-digit/],
    [{ contact: { method: 'email', value: 'not-an-email' } }, /valid email/],
    [{ zip: '90210' }, /Michigan ZIP/],
    [{ consent: { accepted: false, version: CONSENT_VERSION } }, /agree/],
    [{ consent: { accepted: true, version: 'old' } }, /agree/],
  ];
  for (const [patch, re] of cases) {
    const r = validateQuoteRequest({ ...good(), ...patch });
    assert.equal(r.ok, false, JSON.stringify(patch));
    if (!r.ok) assert.match(r.error, re);
  }
});

test('vehicle count only kept for owners; extra fields dropped', () => {
  const r = validateQuoteRequest({ ...good(), lines: ['renter'], ssn: '123-45-6789', dob: '1980-01-01' });
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.value.vehicles, undefined);
  assert.ok(!JSON.stringify(r.value).includes('123-45'));
});

test('daily limit', () => {
  const now = 10 * 24 * 3600 * 1000;
  assert.equal(underDailyLimit([now - 1000, now - 2000], now), true);
  assert.equal(underDailyLimit([now - 1000, now - 2000, now - 3000], now), false);
  assert.equal(underDailyLimit([now - 25 * 3600 * 1000, now - 26 * 3600 * 1000, now - 27 * 3600 * 1000], now), true);
});
