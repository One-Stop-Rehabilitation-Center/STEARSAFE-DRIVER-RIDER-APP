import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ringNonce, matchNonce, nonceFresh, sealToken, openToken, codeFrom } from '../shared/ring/link.ts';

test('nonce matches Ring formula and finds the right account', () => {
  const key = 'test-signing-key';
  const t = String(Date.now());
  const n = ringNonce(key, t, 'ava1.ring.account.B');
  assert.doesNotMatch(n, /[+/=]/);
  assert.equal(matchNonce(key, n, t, ['ava1.ring.account.A', 'ava1.ring.account.B']), 'ava1.ring.account.B');
  assert.equal(matchNonce(key, n, t, ['ava1.ring.account.A']), null);
  assert.equal(matchNonce('other-key', n, t, ['ava1.ring.account.B']), null);
});

test('nonce older than 10 minutes is rejected', () => {
  const now = Date.now();
  assert.equal(nonceFresh(String(now - 60_000), now), true);
  assert.equal(nonceFresh(String(now - 601_000), now), false);
  assert.equal(nonceFresh('abc', now), false);
});

test('tokens are sealed and only open with the server secret', () => {
  const sealed = sealToken('secret-1', 'access-token-xyz');
  assert.doesNotMatch(sealed, /access-token/);
  assert.equal(openToken('secret-1', sealed), 'access-token-xyz');
  assert.throws(() => openToken('secret-2', sealed));
});

test('authorization code read from JSON, form or query', () => {
  assert.equal(codeFrom({ code: ' abc ' }, {}), 'abc');
  assert.equal(codeFrom({ authorization_code: 'def' }, {}), 'def');
  assert.equal(codeFrom({}, { code: 'ghi' }), 'ghi');
  assert.equal(codeFrom(undefined, {}), '');
});
