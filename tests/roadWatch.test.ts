import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessRoad, assessDriver, timeToCollisionSec, yawFromLandmarks, eyesClosedFromBlendshapes, mountStatus, AlertGate, type Detection } from '../shared/safety/roadWatch.ts';

const det = (label: string, x: number, y: number, w: number, h: number, score = 0.8): Detection => ({ label, score, box: { x, y, w, h } });

test('pedestrian close in the driving path → warning; off to the side or far away → none', () => {
  assert.deepEqual(assessRoad([det('person', 0.45, 0.4, 0.1, 0.3)], { leadHeight: null, atMs: null }, 0, 25).alerts, ['pedestrian_ahead']);
  assert.deepEqual(assessRoad([det('person', 0.02, 0.4, 0.1, 0.3)], { leadHeight: null, atMs: null }, 0, 25).alerts, []);
  assert.deepEqual(assessRoad([det('person', 0.45, 0.4, 0.04, 0.1)], { leadHeight: null, atMs: null }, 0, 25).alerts, []);
});

test('no road warnings while parked or crawling', () => {
  assert.deepEqual(assessRoad([det('person', 0.45, 0.4, 0.1, 0.3)], { leadHeight: null, atMs: null }, 0, 2).alerts, []);
});

test('closing fast on the car ahead (time to collision under 2.5 s)', () => {
  assert.ok(Math.abs(timeToCollisionSec(0.2, 0.24, 500) - 3) < 1e-9); // 0.24 ÷ (0.04 per 0.5 s)
  assert.ok(timeToCollisionSec(0.2, 0.3, 500) < 2.5);
  assert.equal(timeToCollisionSec(0.3, 0.2, 500), Infinity);
  const r1 = assessRoad([det('car', 0.4, 0.4, 0.2, 0.2)], { leadHeight: null, atMs: null }, 0, 30);
  const r2 = assessRoad([det('car', 0.38, 0.38, 0.24, 0.3)], r1.state, 500, 30);
  assert.ok(r2.alerts.includes('closing_fast'));
  const r3 = assessRoad([det('car', 0.4, 0.4, 0.2, 0.2)], r1.state, 500, 30);
  assert.ok(!r3.alerts.includes('closing_fast'));
});

test('drowsy: eyes closed 1.5 s; distracted: looking away 2 s while moving', () => {
  const s = [0, 300, 600, 900, 1200, 1500, 1800].map((t) => ({ atMs: t, eyesClosed: t >= 200, yawDeg: 0 }));
  assert.ok(assessDriver(s, 1800, 30).includes('drowsy'));
  const open = s.map((x) => ({ ...x, eyesClosed: false }));
  assert.deepEqual(assessDriver(open, 1800, 30), []);
  const away = [0, 500, 1000, 1500, 2000, 2500].map((t) => ({ atMs: t, eyesClosed: false, yawDeg: t >= 300 ? 45 : 0 }));
  assert.ok(assessDriver(away, 2500, 30).includes('distracted'));
  assert.ok(!assessDriver(away, 2500, 3).includes('distracted'));
});

test('helpers: yaw, blinks, mount, cooldown', () => {
  assert.equal(yawFromLandmarks(0.5, 0.4, 0.6), 0);
  assert.ok(yawFromLandmarks(0.58, 0.4, 0.6) > 40);
  assert.equal(eyesClosedFromBlendshapes(0.9, 0.8), true);
  assert.equal(eyesClosedFromBlendshapes(0.1, 0.2), false);
  assert.equal(eyesClosedFromBlendshapes(undefined, 0.2), null);
  const steadyUpright = Array.from({ length: 20 }, () => ({ x: 0.1, y: 9.7, z: 1 }));
  assert.equal(mountStatus(steadyUpright), 'ok');
  assert.equal(mountStatus(Array.from({ length: 20 }, () => ({ x: 0, y: 0.5, z: 9.8 }))), 'flat');
  assert.equal(mountStatus(Array.from({ length: 20 }, (_, i) => ({ x: i % 2 ? 4 : -4, y: 9.7, z: 1 }))), 'loose');
  const g = new AlertGate();
  assert.deepEqual(g.pass(['drowsy'], 0), ['drowsy']);
  assert.deepEqual(g.pass(['drowsy'], 3000), []);
  assert.deepEqual(g.pass(['drowsy'], 9000), ['drowsy']);
});
