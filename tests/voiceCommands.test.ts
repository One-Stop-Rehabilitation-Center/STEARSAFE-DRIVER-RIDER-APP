import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseUtterance, travelLink } from '../shared/voice/commands.ts';

test('wake words, as speech engines usually spell them', () => {
  for (const s of ['Hey STEARSafe take me home', 'hey steer safe take me home', 'OK stair safe, take me home', 'okay stearsafe take me home', 'hey st safe take me home']) {
    const r = parseUtterance(s);
    assert.ok(r, s);
    assert.equal(r!.action.kind, 'book', s);
  }
  assert.equal(parseUtterance('take me home'), null);
  assert.equal(parseUtterance('we should stay safe tonight'), null);
});

test('help STEARSafe is always SOS', () => {
  assert.deepEqual(parseUtterance('help steer safe')!.action, { kind: 'sos' });
  assert.deepEqual(parseUtterance('Hey STEARSafe I need help')!.action, { kind: 'sos' });
});

test('bookings, travel and not-yet services', () => {
  assert.deepEqual(parseUtterance('hey steer safe take me to Detroit Metro Airport please')!.action, { kind: 'book', service: 'ride', to: 'detroit metro airport' });
  assert.equal((parseUtterance('ok steer safe medical courier to Henry Ford Hospital')!.action as { service: string }).service, 'medical_courier');
  assert.deepEqual(parseUtterance('hey steer safe book a flight to Atlanta')!.action, { kind: 'travel', what: 'flight', to: 'atlanta' });
  assert.deepEqual(parseUtterance('hey steer safe find an airbnb in Chicago')!.action, { kind: 'travel', what: 'stay', to: 'chicago' });
  assert.deepEqual(parseUtterance('hey steer safe order food')!.action, { kind: 'not_yet', what: 'food' });
  assert.deepEqual(parseUtterance('hey steer safe stop listening')!.action, { kind: 'stop' });
});

test('travel links', () => {
  assert.ok(travelLink('flight', 'atlanta').startsWith('https://www.google.com/travel/flights?q='));
  assert.equal(travelLink('stay', 'chicago'), 'https://www.airbnb.com/s/chicago/homes');
  const own = new URL(travelLink('flight', 'atlanta', 'https://example.com/book'));
  assert.equal(own.searchParams.get('destination'), 'atlanta');
});

test('"Hey STEARSafe, I don\'t feel well" starts a medical check, not SOS', async () => {
  const { parseUtterance } = await import('../shared/voice/commands.ts');
  assert.equal(parseUtterance("hey stearsafe I don't feel well")?.action.kind, 'medical');
  assert.equal(parseUtterance('hey stearsafe I have chest pain')?.action.kind, 'medical');
  assert.equal(parseUtterance('hey stearsafe help me')?.action.kind, 'sos');
});
