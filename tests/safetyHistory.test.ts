import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historyTip, bodyClockTip } from '../shared/safety/safetyHistory.ts';

const at = (h: number, d = 1) => new Date(2026, 11, d, h, 0).getTime();
test('late-night pattern tip', () => {
  const rows = [
    { atMs: at(2, 1), verdict: 'recheck', points: 50 },
    { atMs: at(3, 2), verdict: 'fail', points: 10 },
    { atMs: at(14, 3), verdict: 'pass', points: 90 },
  ];
  assert.match(historyTip(rows) ?? '', /midnight and 5 AM/);
});
test('no tip when all pass or too few', () => {
  assert.equal(historyTip([{ atMs: at(9), verdict: 'pass', points: 90 }]), null);
  assert.equal(historyTip([1, 2, 3].map((d) => ({ atMs: at(9, d), verdict: 'pass', points: 90 }))), null);
});

test('body clock tip at 3 AM and 2 PM, none at 10 AM', () => {
  assert.match(bodyClockTip(3) ?? '', /2–6 AM/); assert.match(bodyClockTip(14) ?? '', /afternoon/); assert.equal(bodyClockTip(10), null);
});
