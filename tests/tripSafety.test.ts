import test from 'node:test';
import assert from 'node:assert/strict';
import { blockedPair, easyPin, makePickupPin, overSpeed, parseMaxspeed, scoreTap, silentSosText, tapBaselineFrom, textTo911Body, validateTap } from '../shared/safety/tripSafety.ts';
import { rideDecision } from '../shared/groups/groups.ts';

test('pickup PINs are 4 digits and never easy patterns', () => {
  for (let i = 0; i < 500; i++) { const p = makePickupPin(); assert.match(p, /^\d{4}$/); assert.equal(easyPin(p), false); }
  for (const p of ['0000', '1111', '1234', '4321', '6789']) assert.equal(easyPin(p), true);
  let n = 0; const seq = [0.12345, 0.0, 0.58215];
  assert.equal(makePickupPin(() => seq[n++]), '5821'); // skips 1234 and 0000
});

test('silent SOS and SOS HELP texts', () => {
  const t = silentSosText('Ann', 'safe_word', 'https://maps.google.com/?q=1,2');
  assert.match(t, /Do not call them/); assert.match(t, /maps/); assert.ok(t.length < 320);
  assert.match(silentSosText('Ann', 'deaf_help', null), /may not be able to hear or speak/);
  assert.match(textTo911Body(42.3314, -83.0458), /42\.33140, -83\.04580/);
});

test('speed alerts: limit + 5 mph grace; OSM limits read correctly', () => {
  assert.equal(overSpeed(40, 35).over, false);
  assert.equal(overSpeed(41, 35).over, true);
  assert.equal(overSpeed(74, null).over, false); // driver's max 70 when the limit is unknown
  assert.equal(overSpeed(76, null).over, true);
  assert.equal(parseMaxspeed('35 mph'), 35);
  assert.equal(parseMaxspeed('80'), 50);
  assert.equal(parseMaxspeed('none'), null);
});

test('never match again works both ways', () => {
  assert.equal(blockedPair({ uid: 'a', blockedUids: ['b'] }, { uid: 'b' }), true);
  assert.equal(blockedPair({ uid: 'a' }, { uid: 'b', blockedUids: ['a'] }), true);
  assert.equal(blockedPair({ uid: 'a' }, { uid: 'b' }), false);
});

test('teen rides always need a parent’s OK', () => {
  const g = { id: 'g', kind: 'family' as const, name: 'Land', ownerUid: 'mom', members: [{ uid: 'mom', role: 'owner' as const, name: 'Mom' }, { uid: 'kid', role: 'member' as const, name: 'Kid', teen: true }, { uid: 'aunt', role: 'member' as const, name: 'Aunt' }] };
  assert.equal(rideDecision(g, 'kid', 900).status, 'needs_approval');
  assert.equal(rideDecision(g, 'aunt', 900).status, 'approved');
});

test('tap check for drivers who can’t speak', () => {
  const rested = { medianMs: 380, spreadMs: 70, misses: 0, trials: 20 };
  const b = tapBaselineFrom([rested, { ...rested, medianMs: 400 }, { ...rested, medianMs: 390 }]);
  assert.equal(scoreTap(b, { ...rested, medianMs: 395 }).verdict, 'pass');
  assert.equal(scoreTap(b, { ...rested, medianMs: 470 }).verdict, 'recheck');
  const bad = scoreTap(b, { medianMs: 620, spreadMs: 260, misses: 5, trials: 20 });
  assert.equal(bad.verdict, 'fail'); assert.ok(bad.reasons.length >= 2);
  assert.equal(validateTap({ medianMs: 50, spreadMs: 10, misses: 0, trials: 20 }), 'Tap results are not valid.');
  assert.equal(validateTap({ medianMs: 400, spreadMs: 10, misses: 0, trials: 5 }), 'The tap check has 20 targets.');
});
