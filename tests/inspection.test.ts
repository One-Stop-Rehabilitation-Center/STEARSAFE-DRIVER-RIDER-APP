import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeInspection, inspectionCurrent, itemsFor, inspectionReport, INSPECTION_VALID_MS } from '../shared/vehicle/inspection.ts';

const all = (v: string, seats = false) => Object.fromEntries(itemsFor(seats).map((i) => [i.key, v]));

test('every item must be answered; any problem fails', () => {
  assert.ok('error' in gradeInspection({ tires: 'ok' }, false));
  const pass = gradeInspection(all('ok'), false, 1000);
  assert.ok(!('error' in pass) && pass.passed);
  const fail = gradeInspection({ ...all('ok'), brakes: 'problem' }, false, 1000);
  assert.ok(!('error' in fail) && !fail.passed && fail.problems[0] === 'brakes');
  assert.ok('error' in gradeInspection(all('ok'), true), 'car seat item required when offering seats');
});

test('a pass lasts 24 hours', () => {
  const now = Date.now();
  assert.equal(inspectionCurrent({ atMs: now - 1000, passed: true }, now), true);
  assert.equal(inspectionCurrent({ atMs: now - INSPECTION_VALID_MS - 1, passed: true }, now), false);
  assert.equal(inspectionCurrent({ atMs: now, passed: false }, now), false);
  assert.equal(inspectionCurrent(null, now), false);
});

test('report lists each item', () => {
  const r = gradeInspection({ ...all('ok'), lights: 'problem' }, false, Date.now());
  assert.ok(!('error' in r));
  const text = inspectionReport({ driverName: 'Test', vehicle: '2019 Ford Escape', result: r, offersCarSeats: false });
  assert.match(text, /PROBLEM  Lights/); assert.match(text, /PROBLEMS FOUND/);
});
