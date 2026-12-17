import { test } from 'node:test';
import assert from 'node:assert/strict';
import { valetStep, cleanMinutes, valetAction, type Valet } from '../shared/vehicle/valet.ts';
import { parseResult } from '../shared/guard/protocol.ts';

const start = { lat: 42.3314, lng: -83.0458 };
const v = (o: Partial<Valet> = {}): Valet => ({ startedAtMs: 0, endsAtMs: 25 * 60_000, minutes: 25, startLoc: start, status: 'active', told: {}, ...o });

test('valet: 25 minutes by default, 5 to 120 allowed', () => {
  assert.equal(cleanMinutes(undefined), 25);
  assert.equal(cleanMinutes(4), null);
  assert.equal(cleanMinutes(121), null);
  assert.equal(valetAction(25), 'valet25');
});

test('valet: never locks a running or moving car; locks once parked after time is up', () => {
  const near = { lat: 42.332, lng: -83.046 };
  assert.deepEqual(valetStep(v(), 10 * 60_000, { ignitionOn: true, moving: false, here: near }).lock, false, 'still in time');
  const over = valetStep(v(), 26 * 60_000, { ignitionOn: true, moving: false, here: near });
  assert.equal(over.lock, false); assert.equal(over.status, 'overtime'); assert.deepEqual(over.tell, ['overtime']);
  assert.equal(valetStep(v({ told: { overtime: true }, status: 'overtime' }), 27 * 60_000, { ignitionOn: false, moving: true, here: near }).lock, false, 'towed / rolling: no lock');
  const parked = valetStep(v({ told: { overtime: true }, status: 'overtime' }), 28 * 60_000, { ignitionOn: false, moving: false, here: near });
  assert.equal(parked.lock, true); assert.equal(parked.status, 'locked'); assert.deepEqual(parked.tell, ['locked']);
});

test('valet: owner told once when the car goes more than 2 miles away (joyride)', () => {
  const far = { lat: 42.38, lng: -83.1 };
  const s1 = valetStep(v(), 5 * 60_000, { ignitionOn: true, moving: false, here: far });
  assert.deepEqual(s1.tell, ['far']); assert.ok(s1.farMiles! > 2);
  assert.deepEqual(valetStep(v({ told: { far: true } }), 6 * 60_000, { ignitionOn: true, moving: false, here: far }).tell, []);
});

test('the module’s "valet" reply is understood', () => {
  assert.deepEqual(parseResult(JSON.stringify({ v: 1, cid: 'c1', r: 'valet', sig: 'ab' })), { commandId: 'c1', result: 'valet', signature: 'ab' });
});
