import { test } from 'node:test';
import assert from 'node:assert/strict';
import { favoriteMayAccept, addFavorite, cleanCourtesy, courtesyText, courtesyOffered, FAVORITES } from '../shared/trip/favorites.ts';

test('favorite driver gets the first 2 minutes, then everyone', () => {
  const job = { preferredDriverId: 'fav', requestedAtMs: 1_000_000 };
  assert.equal(favoriteMayAccept(job, 'fav', 1_000_001), true);
  assert.equal(favoriteMayAccept(job, 'other', 1_000_000 + 60_000), false);
  assert.equal(favoriteMayAccept(job, 'other', 1_000_000 + FAVORITES.firstLookMs), true);
  assert.equal(favoriteMayAccept({ requestedAtMs: 1 }, 'anyone', 2), true);
});

test('favorites: newest first, no duplicates, at most 10', () => {
  let list = Array.from({ length: 10 }, (_, i) => ({ driverId: `d${i}`, firstName: 'D', vehicle: '', addedAtMs: i }));
  list = addFavorite(list, { driverId: 'd5', firstName: 'D', vehicle: '', addedAtMs: 99 });
  assert.equal(list[0].driverId, 'd5'); assert.equal(list.length, 10);
  list = addFavorite(list, { driverId: 'new', firstName: 'N', vehicle: '', addedAtMs: 100 });
  assert.equal(list.length, 10); assert.equal(list[0].driverId, 'new');
});

test('courtesy items: only known items, plain words', () => {
  assert.deepEqual(cleanCourtesy(['water', 'beer', 'chargers']), ['water', 'chargers']);
  assert.equal(courtesyText(['water', 'chargers']), 'bottled water, phone chargers');
});

test('complimentary items: only rides over $10, only when the driver chooses them', () => {
  assert.equal(courtesyOffered(1000, true, ['water']), false, '$10 exactly: no');
  assert.equal(courtesyOffered(1001, true, ['water']), true);
  assert.equal(courtesyOffered(2500, false, ['water']), false, 'accepted without');
  assert.equal(courtesyOffered(2500, true, []), false, 'nothing listed');
});
