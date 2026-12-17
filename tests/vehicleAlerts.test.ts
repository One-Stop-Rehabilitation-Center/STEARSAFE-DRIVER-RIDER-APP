import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alertText,
  alertsFromFlags,
  cleanContact,
  heartbeatOverdue,
  lenderGetsAlert,
  lenderSeesLocation,
  movedWhileParked,
  normalizeUsPhone,
  quietRepeat,
  maskPhone,
} from '../shared/guard/alerts.ts';
import { partnerView } from '../server/vehicleRules.ts';

const off = { ignitionOn: false, onBackupPower: false, caseOpen: false, movingEngineOff: false };

test('unplug, cover open and engine-off movement each raise one alert, once', () => {
  assert.deepEqual(alertsFromFlags(off, { ...off, onBackupPower: true }), ['module_unplugged']);
  assert.deepEqual(alertsFromFlags({ ...off, onBackupPower: true }, { ...off, onBackupPower: true }), []);
  assert.deepEqual(alertsFromFlags(off, { ...off, caseOpen: true }), ['case_opened']);
  assert.deepEqual(alertsFromFlags(off, { ...off, movingEngineOff: true }), ['moved_engine_off']);
  // Motion while the engine runs is just driving.
  assert.deepEqual(alertsFromFlags(off, { ...off, ignitionOn: true, movingEngineOff: true }), []);
});

test('tow detection: engine off and 150 m+ from where it was parked', () => {
  const parked = { lat: 42.3314, lng: -83.0458 };
  assert.equal(movedWhileParked(parked, { lat: 42.3315, lng: -83.0458 }, false), false); // ~11 m: GPS drift
  assert.equal(movedWhileParked(parked, { lat: 42.334, lng: -83.0458 }, false), true); // ~290 m
  assert.equal(movedWhileParked(parked, { lat: 42.334, lng: -83.0458 }, true), false); // engine on: driving
});

test('cellular module silent after 15 minutes; repeats held for 30', () => {
  const t = 1_000_000_000;
  assert.equal(heartbeatOverdue(t - 14 * 60_000, t), false);
  assert.equal(heartbeatOverdue(t - 15 * 60_000, t), true);
  assert.equal(heartbeatOverdue(null, t), false);
  assert.equal(quietRepeat(t - 10 * 60_000, t), true);
  assert.equal(quietRepeat(t - 31 * 60_000, t), false);
});

test('lender: told only of confirmed theft and recovery', () => {
  for (const k of ['module_unplugged', 'case_opened', 'module_silent', 'module_missing', 'moved_engine_off', 'module_back', 'loan_status'] as const) {
    assert.equal(lenderGetsAlert(k), false, k);
  }
  assert.equal(lenderGetsAlert('stolen_reported'), true);
  assert.equal(lenderGetsAlert('recovered'), true);
});

test('lender privacy: no location while current; theft only with consent; 60+ days or repo order opens it', () => {
  assert.equal(lenderSeesLocation({ loanStatus: 'current' }, { stolen: false }).ok, false);
  assert.equal(lenderSeesLocation({ loanStatus: 'current' }, { stolen: true }).ok, false);
  assert.equal(lenderSeesLocation({ loanStatus: 'current', theftLocationConsent: true }, { stolen: true }).ok, true);
  assert.equal(lenderSeesLocation({ loanStatus: 'current', theftLocationConsent: true }, { stolen: false }).ok, false);
  assert.equal(lenderSeesLocation({ loanStatus: 'late_60' }, { stolen: false }).ok, true);
  assert.equal(lenderSeesLocation({ loanStatus: 'repo_order' }, { stolen: false }).ok, true);
  // The partner screen follows the same rule, even for an old lender grant that had "location" in scope.
  const v = { stolen: false, lastEvent: { type: 'park' as const, atMs: 1, lat: 42.3, lng: -83, accuracyM: 5, speedMph: 0 } };
  assert.equal(partnerView('lender', v, { scope: ['location'], loanStatus: 'current' }).location, null);
  assert.ok(partnerView('lender', v, { scope: [], loanStatus: 'late_60' }).location);
  assert.ok(partnerView('insurer', v, { scope: ['location'] }).location);
  assert.equal(partnerView('city', v, { scope: ['location'] }).location, null);
});

test('messages: tow alert never says "illegal"; lender theft text has no map without consent', () => {
  const tow = alertText('moved_engine_off', 'My truck', { mapUrl: 'https://maps.google.com/?q=1,2' });
  assert.doesNotMatch(tow.body + tow.sms, /illegal/i);
  assert.match(tow.sms, /tow, repo or theft/);
  assert.match(tow.sms, /maps\.google/);
  assert.ok(tow.sms.length <= 320);
  const lender = alertText('stolen_reported', 'My truck', { forLender: true, policeReport: 'DPD-1' });
  assert.doesNotMatch(lender.body, /maps\.google/);
  assert.match(lender.body, /DPD-1/);
  for (const k of ['module_unplugged', 'case_opened', 'module_silent', 'module_missing', 'stolen_reported'] as const) {
    assert.ok(alertText(k, 'A 20-character name', { mapUrl: 'https://maps.google.com/?q=42.331400,-83.045800', policeReport: 'R' }).sms.length <= 300, k);
  }
});

test('alert-list contacts: US mobile or email required, numbers stored as +1', () => {
  assert.equal(normalizeUsPhone('(313) 555-0123'), '+13135550123');
  assert.equal(normalizeUsPhone('1-313-555-0123'), '+13135550123');
  assert.equal(normalizeUsPhone('555-0123'), null);
  assert.equal(maskPhone('+13135550123'), '(313) •••-0123');
  assert.deepEqual(cleanContact({ name: 'Aunt Pat', role: 'proxy', phone: '313 555 0123' }), { name: 'Aunt Pat', role: 'proxy', phone: '+13135550123', email: null });
  assert.ok('error' in cleanContact({ name: 'X', role: 'proxy' }));
  assert.ok('error' in cleanContact({ name: 'X', role: 'boss', email: 'a@b.co' }));
  assert.ok('error' in cleanContact({ name: 'X', role: 'admin', email: 'nope' }));
});
