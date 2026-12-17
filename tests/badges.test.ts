import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newKeyPair, issueBadge, liveCode, checkCode, signTurnedOffList, readTurnedOffList, fingerprint, holderCode, readHolderCode, BADGE } from '../shared/badges/badge.ts';

const now = new Date(2026, 11, 17, 10, 0).getTime(); // Thursday 10:00
const base = (ck = '') => ({ cn: 'Woodward Home Care', id: 'B1', n: 'Maria G.', r: 'Home care aide', k: 'permanent' as const, iat: now - 1000, exp: now + 30 * 86_400_000 });

test('phone badge: valid live code passes, screenshot fails, other phone fails', async () => {
  const co = await newKeyPair(); const phone = await newKeyPair(); const other = await newKeyPair();
  const badge = await issueBadge(co, { ...base(), hk: phone.publicRaw });
  const live = await liveCode(badge, phone.privateJwk, now);
  const ok = await checkCode(live, { trustedCompanyKeys: [co.publicRaw], nowMs: now + 20_000 });
  assert.equal(ok.ok, true, ok.problems.join(';')); assert.equal(ok.level, 'phone');
  const old = await checkCode(live, { trustedCompanyKeys: [co.publicRaw], nowMs: now + 5 * 60_000 });
  assert.equal(old.ok, false); assert.match(old.problems.join(), /screenshot/);
  const forged = await checkCode(await liveCode(badge, other.privateJwk, now), { trustedCompanyKeys: [co.publicRaw], nowMs: now });
  assert.equal(forged.ok, false);
  const bare = await checkCode(badge, { trustedCompanyKeys: [co.publicRaw], nowMs: now });
  assert.equal(bare.ok, false, 'phone badge shown without live code');
});

test('changed name or fake company is caught', async () => {
  const co = await newKeyPair(); const fake = await newKeyPair();
  const card = await issueBadge(co, base());
  const [p, body, sig] = card.split('.');
  const cred = JSON.parse(Buffer.from(body, 'base64url').toString()); cred.n = 'Someone Else';
  const tampered = `${p}.${Buffer.from(JSON.stringify(cred)).toString('base64url')}.${sig}`;
  assert.match((await checkCode(tampered, { trustedCompanyKeys: [co.publicRaw], nowMs: now })).problems.join(), /forged/);
  const lookalike = await issueBadge(fake, base());
  const r = await checkCode(lookalike, { trustedCompanyKeys: [co.publicRaw], nowMs: now });
  assert.equal(r.company?.trusted, false); assert.match(r.warnings.join(), /not added/);
});

test('printed card works with a warning; expiry and time window enforced', async () => {
  const co = await newKeyPair();
  const card = await issueBadge(co, base());
  const r = await checkCode(card, { trustedCompanyKeys: [co.publicRaw], nowMs: now });
  assert.equal(r.ok, true); assert.equal(r.level, 'card'); assert.match(r.warnings.join(), /Printed card/);
  assert.equal((await checkCode(card, { trustedCompanyKeys: [co.publicRaw], nowMs: now + 31 * 86_400_000 })).ok, false);
  const temp = await issueBadge(co, { ...base(), k: 'temporary', win: { days: [1, 2, 3, 4, 5], from: '08:00', to: '12:00' } });
  assert.equal((await checkCode(temp, { trustedCompanyKeys: [co.publicRaw], nowMs: now })).ok, true);
  assert.match((await checkCode(temp, { trustedCompanyKeys: [co.publicRaw], nowMs: now + 4 * 3_600_000 })).problems.join(), /day or time/);
});

test('turned-off list: signed by the company, turns the badge off', async () => {
  const co = await newKeyPair(); const other = await newKeyPair();
  const card = await issueBadge(co, { ...base(), rl: 'https://example.com/badges-off.txt' });
  const listText = await signTurnedOffList(co, ['B1'], now);
  const list = await readTurnedOffList(listText, co.publicRaw);
  assert.ok(list);
  assert.equal(await readTurnedOffList(await signTurnedOffList(other, ['B1'], now), co.publicRaw), null, 'another company cannot turn it off');
  const r = await checkCode(card, { trustedCompanyKeys: [co.publicRaw], turnedOff: list, nowMs: now });
  assert.equal(r.ok, false); assert.match(r.problems.join(), /TURNED OFF/);
  const offline = await checkCode(card, { trustedCompanyKeys: [co.publicRaw], nowMs: now });
  assert.match(offline.warnings.join(), /turned-off list/);
});

test('fingerprint and enrol code', async () => {
  const k = await newKeyPair();
  assert.match(await fingerprint(k.publicRaw), /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal(readHolderCode(holderCode(k.publicRaw)), k.publicRaw);
  assert.equal(readHolderCode('nope'), null);
  assert.ok(BADGE.stepMs === 30_000);
});
