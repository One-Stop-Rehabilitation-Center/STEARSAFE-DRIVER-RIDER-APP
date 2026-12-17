import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextPickups, dueNow, daysText, type Routine } from '../shared/trip/recurring.ts';

const r: Routine = { id: 'a', label: 'Work', type: 'ride', pickup: 'Home', dropoff: 'Office', time: '07:30', days: [1, 2, 3, 4, 5], leadMin: 15, on: true };

test('weekday routine skips weekends', () => {
  const fri = new Date(2026, 11, 18, 8, 0).getTime(); // Friday after 7:30
  const next = nextPickups(r, fri, 4).map((ms) => new Date(ms).getDay());
  assert.deepEqual(next, [1, 2]); // Mon, Tue (Sat, Sun skipped)
});
test('"book it now" shows from 15 minutes before pickup until pickup', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 17, h, m).getTime(); // Thursday
  assert.equal(dueNow([r], at(7, 10)), null);
  assert.equal(dueNow([r], at(7, 20))?.routine.id, 'a');
  assert.equal(dueNow([r], at(7, 31)), null);
  assert.equal(dueNow([{ ...r, on: false }], at(7, 20)), null);
});
test('days text', () => {
  assert.equal(daysText([1, 2, 3, 4, 5]), 'Weekdays'); assert.equal(daysText([6, 0]), 'Weekends'); assert.equal(daysText([2, 4]), 'Tue Thu');
});
