// Jeanell Land's rule: STEARSafe never sells or hands over its customer list.
// This test reads every server route that a partner, lender, insurer, agency or staff member can call,
// and fails if any of them touches a customer's phone number or email, or if a bulk "export" route appears.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join(import.meta.dirname, '..', 'server');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.ts'));

/** Each route: its path and the code up to the next route. */
function routes(src: string) {
  const re = /app\.(get|post|put|patch|delete)\(\s*'([^']+)'/g;
  const hits = [...src.matchAll(re)];
  return hits.map((m, i) => ({ path: m[2], body: src.slice(m.index!, hits[i + 1]?.index ?? src.length) }));
}
const code = (s: string) => s.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

test('partner, lender, agency and staff routes never return phone numbers or emails', () => {
  let checked = 0;
  for (const f of files) {
    for (const r of routes(fs.readFileSync(path.join(dir, f), 'utf8'))) {
      if (!/\/api\/(partner|v1\/partner|v1\/admin)/.test(r.path)) continue;
      checked++;
      assert.doesNotMatch(code(r.body), /\b(phone|email|alertContacts|pushTokens)\b/i, `${f} ${r.path} must not touch customer contact details`);
    }
  }
  assert.ok(checked >= 10, `expected to check the partner and staff routes, found ${checked}`);
});

test('no bulk customer export route exists', () => {
  for (const f of files) {
    for (const r of routes(fs.readFileSync(path.join(dir, f), 'utf8'))) {
      assert.doesNotMatch(r.path, /export|customers|contacts\/all|mailing|leads\/all/i, `${f} ${r.path} looks like a customer export`);
    }
  }
});

test('"download my data" only ever returns the signed-in person\'s own records', () => {
  const src = fs.readFileSync(path.join(dir, 'v1.ts'), 'utf8');
  const i = src.indexOf("app.get('/api/v1/account/my-data'");
  assert.ok(i > 0, 'my-data route exists');
  const body = src.slice(i, src.indexOf('app.post(', i));
  assert.match(body, /requireUser/);
  // Every query is filtered to this user's id; no collection is read without a user filter.
  const reads = body.match(/db\.collection\('[a-zA-Z]+'\)(\.doc\(user\.uid\)|\.where\('[a-zA-Z]+', '==', user\.uid\))?/g) ?? [];
  assert.ok(reads.length >= 8, 'found the reads');
  for (const r of reads) assert.match(r, /user\.uid/, `unfiltered read in my-data: ${r}`);
  // The other person's phone and photo are removed from shared trips.
  assert.match(body, /delete j\.riderPhone/);
  assert.match(body, /delete j\.driverPhoto/);
});

test('STEARSafe keeps no card details or money balances (Stripe holds cards)', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const files = ['server.ts', ...readdirSync('server').map((f) => `server/${f}`)].filter((f) => f.endsWith('.ts'));
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/cardLast4\s*:(?!\s*FieldValue\.delete)/.test(src), `${f} saves card digits`);
    assert.ok(!/\b(walletBalance|balanceCents|storedValue)\b/.test(src), `${f} keeps a money balance`);
    assert.ok(!/card\.(number|cvc|exp_month|exp_year)/.test(src), `${f} reads card details`);
  }
});

test('Jeanell’s NPN is never shown or stored in the app', async () => {
  const { readFileSync, readdirSync, statSync } = await import('node:fs');
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : [p]; });
  for (const f of [...walk('src'), ...walk('shared'), ...walk('server'), 'server.ts', '.env.example'].filter((f) => /\.(ts|tsx|html|example)$/.test(f))) {
    const src = readFileSync(f, 'utf8');
    assert.ok(!/producerNpn|PRODUCER_NPN|7916345/.test(src), `${f} mentions the NPN`);
  }
});
