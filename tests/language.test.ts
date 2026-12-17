import { test } from 'node:test';
import assert from 'node:assert/strict';
import { topLocalLanguages, cleanRidePrefs, passPriceCents, passUntil, langByCode } from '../shared/language/languages.ts';

test('top 5 local languages: device first, then where you are', () => {
  assert.deepEqual(topLocalLanguages({ country: 'US', state: 'MI', county: 'Wayne County' }), ['en', 'ar', 'es', 'bn', 'zh']);
  assert.deepEqual(topLocalLanguages({ country: 'US', state: 'MI', county: 'Wayne County' }, ['fr-CA']), ['fr', 'en', 'ar', 'es', 'bn']);
  assert.equal(topLocalLanguages({ country: 'MX' }).length, 5);
  assert.equal(topLocalLanguages({ country: 'MX' })[0], 'es');
  assert.equal(topLocalLanguages({}).length, 5);
});

test('ride preferences are cleaned', () => {
  assert.deepEqual(cleanRidePrefs({}), { talk: 'moderate', music: 'any', genres: [], textOnly: false, temp: 'normal', language: null });
  assert.equal(cleanRidePrefs({ temp: 'warm' }).temp, 'warm'); assert.equal(cleanRidePrefs({ temp: 'hot!' }).temp, 'normal');
  const p = cleanRidePrefs({ talk: 'silent', music: 'genres', genres: ['Jazz', 'Gospel', 'Nope', 'Pop', 'Rock', 'R&B', 'Latin'], textOnly: true, language: 'ar-SA' });
  assert.equal(p.talk, 'silent'); assert.equal(p.genres.length, 5); assert.ok(!p.genres.includes('Nope'));
  assert.equal(p.textOnly, true); assert.equal(p.language, 'ar');
  assert.equal(cleanRidePrefs({ music: 'genres', genres: [] }).music, 'any');
});

test('translator pass: $25 a day, extends instead of overlapping', () => {
  assert.equal(passPriceCents(1), 2500);
  assert.equal(passPriceCents(3), 7500);
  assert.equal(passPriceCents(99), 14 * 2500);
  const now = 1_000_000;
  assert.equal(passUntil(null, 1, now), now + 86_400_000);
  assert.equal(passUntil(now + 3_600_000, 1, now), now + 3_600_000 + 86_400_000);
  assert.equal(langByCode('es-MX')?.name, 'Spanish');
});
