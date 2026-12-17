import test from 'node:test';
import assert from 'node:assert/strict';
import { bmi, bpCategory, dotCardStatus, HEALTHY_PICKS, streak, stretchDue, FOOD_HABITS } from '../shared/wellness/driverHealth.ts';

test('stretch reminder every 90 minutes', () => {
  assert.deepEqual(stretchDue(60), { due: false, inMin: 30 });
  assert.equal(stretchDue(95).due, true);
});
test('BMI and blood pressure categories; very high BP says when to call 911', () => {
  assert.deepEqual(bmi(180, 70), { value: 25.8, category: 'Overweight' });
  assert.equal(bmi(20, 70), null);
  assert.equal(bpCategory(118, 76)!.category, 'Normal');
  assert.match(bpCategory(135, 85)!.category, /stage 1/);
  assert.equal(bpCategory(190, 100)!.urgent, true);
});
test('DOT card reminder 45 days ahead; expired is flagged', () => {
  const now = Date.UTC(2026, 11, 13);
  assert.equal(dotCardStatus(now + 30 * 86_400_000, now).remind, true);
  assert.equal(dotCardStatus(now + 90 * 86_400_000, now).remind, false);
  assert.equal(dotCardStatus(now - 86_400_000, now).expired, true);
});
test('private streak counts days in a row', () => {
  assert.equal(streak(['2026-12-11', '2026-12-12', '2026-12-13'], '2026-12-13'), 3);
  assert.equal(streak(['2026-12-11', '2026-12-13'], '2026-12-13'), 1);
});
test('food tips never set calorie targets or strict diets, and point to a doctor for personal plans', () => {
  const all = JSON.stringify(HEALTHY_PICKS) + FOOD_HABITS.join(' ');
  assert.doesNotMatch(all, /\d+\s*(k?cal|calories)|strict|crash diet|fast(ing)? for/i);
  assert.match(all, /doctor or a registered dietitian/);
});
