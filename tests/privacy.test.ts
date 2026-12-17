import { test } from 'node:test';
import assert from 'node:assert/strict';
import { limitFor, dayKey, fits, LIMIT_DEFAULTS } from '../shared/privacy/limits.ts';
import { tripDeadlines, RETENTION } from '../shared/privacy/retention.ts';

test('limits: defaults, overrides, Detroit day', () => {
  assert.equal(limitFor('translate_free', {}), LIMIT_DEFAULTS.translate_free);
  assert.equal(limitFor('maps', { LIMIT_MAPS_CALLS_PER_DAY: '50' }), 50);
  assert.equal(limitFor('maps', { LIMIT_MAPS_CALLS_PER_DAY: 'junk' }), LIMIT_DEFAULTS.maps);
  assert.equal(dayKey(Date.UTC(2026, 11, 13, 3, 0)), '2026-12-12'); // 10 pm Dec 12 in Detroit
  assert.equal(fits(15_900, 100, 16_000), true); assert.equal(fits(15_950, 100, 16_000), false);
});

test('trip deadlines: details wiped after 24 h, record kept 13 months', () => {
  const d = tripDeadlines(0);
  assert.equal(d.scrubAfterMs, 24 * 3_600_000);
  assert.equal(d.purgeAfterMs, RETENTION.tripRecordDays * 86_400_000);
  assert.ok(RETENTION.tripRecordDays >= 365);
});
