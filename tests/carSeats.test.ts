import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanChildren, seatCharge, driverHasSeats, cleanDriverSeats, seatNote } from '../shared/trip/carSeats.ts';

test('children and seat charges: $10 per driver-supplied seat, $5 of it to the driver', () => {
  const kids = cleanChildren([{ seat: 'booster', source: 'driver' }, { seat: 'infant', source: 'own' }, { seat: 'bogus', source: 'driver' }, { seat: 'convertible', source: 'driver' }, { seat: 'booster', source: 'driver' }]);
  assert.equal(kids.length, 3);
  assert.deepEqual(seatCharge(kids), { feeCents: 2000, driverCents: 1000, count: 2 });
  assert.match(seatNote(kids)!, /YOU supply/);
  assert.equal(seatNote([]), null);
});

test('driver must carry the seats the trip needs', () => {
  const kids = cleanChildren([{ seat: 'booster', source: 'driver' }, { seat: 'booster', source: 'driver' }]);
  assert.equal(driverHasSeats(cleanDriverSeats({ booster: 1 }), kids), false);
  assert.equal(driverHasSeats(cleanDriverSeats({ booster: 2, infant: 1 }), kids), true);
  assert.equal(driverHasSeats({}, cleanChildren([{ seat: 'infant', source: 'own' }])), true);
  assert.deepEqual(cleanDriverSeats({ booster: 9, infant: -1, junk: 2 }), { booster: 3 });
});
