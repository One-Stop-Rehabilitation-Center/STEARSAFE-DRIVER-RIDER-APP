import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gamepadKeys, setNowPlaying } from '../shared/family/bluetooth.ts';

test('controller: D-pad, A, B and Start become keys, only when first pressed', () => {
  const p = (...on: number[]) => Array.from({ length: 17 }, (_, i) => on.includes(i));
  assert.deepEqual(gamepadKeys(p(13), p(), [0, 0], true).keys, ['ArrowDown']);
  assert.deepEqual(gamepadKeys(p(13), p(13), [0, 0], true).keys, []);
  assert.deepEqual(gamepadKeys(p(0, 1), p(), [0, 0], true).keys.sort(), ['Enter', 'Escape']);
  assert.deepEqual(gamepadKeys(p(9), p(), [0, 0], true).keys, ['MediaPlayPause']);
});

test('controller: left stick moves once per push', () => {
  const none = Array(17).fill(false);
  const a = gamepadKeys(none, none, [0.9, 0.1], true);
  assert.deepEqual(a.keys, ['ArrowRight']);
  assert.deepEqual(gamepadKeys(none, none, [0.9, 0.1], a.stickCentered).keys, []);
  assert.deepEqual(gamepadKeys(none, none, [0, -0.8], true).keys, ['ArrowUp']);
});

test('media session is optional (no crash without it)', () => {
  assert.equal(typeof setNowPlaying({ title: 'TEA Radio' }, { play: () => {} }), 'function');
});
