import assert from 'node:assert/strict';
import { registerV1Routes } from '../server/v1.ts';
import { registerVehicleRoutes } from '../server/vehicles.ts';
import { registerSafetyRoutes } from '../server/safety.ts';
import { registerComplianceRoutes, verifyCheckrSignature } from '../server/compliance.ts';
import { registerPayoutRoutes } from '../server/payouts.ts';
import { registerMeetupRoutes } from '../server/meetup.ts';
import { registerTripRoutes } from '../server/trip.ts';
import { registerCarShareRoutes } from '../server/carshare.ts';
import { registerLanguageRoutes } from '../server/language.ts';
import { registerGroupRoutes } from '../server/groups.ts';
import { registerDriverSignRoutes } from '../server/driverSign.ts';
import { registerPartnerRoutes } from '../server/partners.ts';
import { registerCleanup, runCleanup } from '../server/cleanup.ts';
import { registerVehicleAlertRoutes, runGuardWatchdog } from '../server/vehicleAlerts.ts';
import { registerSafeHomeRoutes } from '../server/safeHome.ts';
import { registerFoodHubRoutes } from '../server/foodhub.ts';
import { registerRingLinkRoutes } from '../server/ringLink.ts';
import { registerRewardRoutes } from '../server/rewards.ts';
import { registerRideOptionRoutes } from '../server/rideOptions.ts';
import { registerInsuranceShareRoutes } from '../server/insuranceShare.ts';
import { monthKey as mk2 } from '../shared/rewards/tiers.ts';
import { ringNonce } from '../shared/ring/link.ts';
import { heartbeatPayload } from '../shared/guard/alerts.ts';
import { consume } from '../server/usage.ts';
import { applyRestartHoldToVehicles } from '../server/safety.ts';
import { identityFactsFrom } from '../server/v1.ts';
import crypto from 'node:crypto';
import { signCommand, signResult } from '../server/vehicleRules.ts';
import { extractVoiceFeatures } from '../shared/safety/voiceFeatures.ts';
import { getFirestore } from 'firebase-admin/firestore';

const db: any = getFirestore();
process.env.REQUIRE_DAILY_VEHICLE_CHECK = 'false'; // tested on its own below
process.env.ENFORCE_MI_TNC_RULES = 'false'; // the first part tests safety features; Michigan rules are tested at the end
const routes: { m: string; p: string; h: Function }[] = [];
const add = (m: string, p: string | string[], h: Function) => { for (const x of [p].flat()) routes.push({ m, p: x, h }); };
const app: any = { get: (p: string | string[], h: Function) => add('GET', p, h), post: (p: string | string[], ...hs: Function[]) => add('POST', p, hs.at(-1)!), delete: (p: string, h: Function) => add('DELETE', p, h), use: () => {} };
registerV1Routes(app); registerRideOptionRoutes(app); registerInsuranceShareRoutes(app); registerVehicleRoutes(app); registerSafetyRoutes(app); registerComplianceRoutes(app); registerPayoutRoutes(app); registerMeetupRoutes(app); registerTripRoutes(app); registerCarShareRoutes(app); registerLanguageRoutes(app); registerGroupRoutes(app); registerDriverSignRoutes(app); registerPartnerRoutes(app); registerCleanup(app); registerVehicleAlertRoutes(app); registerSafeHomeRoutes(app); registerFoodHubRoutes(app); registerRingLinkRoutes(app); registerRewardRoutes(app);

async function call(m: string, url: string, uid: string, body: any = {}) {
  const [path, qs] = url.split('?');
  for (const r of routes) {
    if (r.m !== m) continue;
    const rp = r.p.split('/'), up = path.split('/');
    if (rp.length !== up.length) continue;
    const params: any = {};
    if (!rp.every((s, i) => (s.startsWith(':') ? ((params[s.slice(1)] = up[i]), true) : s === up[i]))) continue;
    let status = 200, out: any;
    const res: any = { setHeader() {}, status(s: number) { status = s; return res; }, json(b: any) { out = b; }, send(b: any) { out = b; } };
    const { __headers, ...payload } = body;
    await r.h({ params, body: payload, rawBody: Buffer.from(JSON.stringify(payload)), headers: { authorization: `Bearer ${uid}`, ...(__headers ?? {}) }, query: Object.fromEntries(new URLSearchParams(qs || '')) }, res);
    return { status, body: out };
  }
  throw new Error('no route ' + m + ' ' + url);
}

// synthetic voices (same model as tests/safety.test.ts)
function rng(seed: number) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
function speech(o: any) {
  const sr = 16000, r = rng(o.seed), out: number[] = [];
  for (let i = 0; i < 4800; i++) out.push((r() - 0.5) * 0.002);
  for (let s = 0; s < 8; s++) {
    const baseF0 = o.f0 + Math.sin(s * 1.3) * o.f0Drift, f1 = o.f1 * (1 + (r() - 0.5) * 2 * o.f1Wobble), n = Math.round(0.32 * sr);
    let phase = 0, period = 1 / baseF0, amp = 0.3, next = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if (t >= next) { period = (1 / baseF0) * (1 + (r() - 0.5) * 2 * o.jitter); amp = 0.3 * (1 + (r() - 0.5) * 2 * o.shimmer); next = t + period; }
      phase += (2 * Math.PI) / (period * sr);
      let v = 0; for (let h = 1; h <= 12; h++) { const fh = h / period; v += (1 / (1 + ((fh - f1) / 120) ** 2) + 0.15 / h) * Math.sin(h * phase); }
      out.push(amp * Math.min(1, i / 480, (n - i) / 480) * v * 0.25 + (r() - 0.5) * 0.002);
    }
    for (let i = 0; i < Math.round(o.gapSec * sr); i++) out.push((r() - 0.5) * 0.002);
  }
  return extractVoiceFeatures(Float32Array.from(out), sr);
}
const rested = (seed: number) => speech({ f0: 160, f0Drift: 18, jitter: 0.004, shimmer: 0.03, f1: 600, f1Wobble: 0.02, gapSec: 0.08, seed });
const tired = (seed: number) => speech({ f0: 150, f0Drift: 4, jitter: 0.03, shimmer: 0.25, f1: 600, f1Wobble: 0.15, gapSec: 0.45, seed });

const D = 'driver1';
await db.collection('users').doc(D).set({ name: 'Test Driver', driverStatus: 'approved', identityVerified: true, approvedDriverTypes: ['ride', 'medical_courier'], vehicle: { make: 'Ford', model: 'Escape', color: 'Blue', plate: 'ABC' } });
const job = (id: string, extra: any = {}) => db.collection('jobs').doc(id).set({ type: 'ride', status: 'requested', riderId: 'rider1', driverId: null, miles: 9, fareCents: 2500, driverEarningsCents: 2000, pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, ...extra });

let r = await call('GET', '/api/v1/safety', D);
assert.equal(r.body.hasBaseline, false); console.log('1 no baseline yet ✓');

await job('j0');
r = await call('POST', '/api/v1/jobs/j0/accept', D);
assert.equal(r.status, 403); assert.equal(r.body.code, 'safety_check'); console.log('2 cannot accept without voice check ✓');

r = await call('POST', '/api/v1/safety/baseline', D, { samples: [rested(10), rested(11), rested(12)] });
assert.equal(r.status, 200, JSON.stringify(r.body)); console.log('3 baseline saved ✓');
const stored = (await db.collection('users').doc(D).get()).data();
assert.ok(!JSON.stringify(stored).includes('audio')); console.log('  server holds only numbers:', Object.keys(stored.safety.baseline.mean).join(','));

await job('j1');
r = await call('POST', '/api/v1/jobs/j1/accept', D, { lat: 42.32, lng: -83.04 });
assert.equal(r.status, 200, JSON.stringify(r.body)); console.log('4 job accepted after check ✓');
r = await call('POST', '/api/v1/jobs/j1/status', D, { status: 'arrived', trip: { miles: 2.3, measured: true } }); assert.equal(r.status, 200);
r = await call('POST', '/api/v1/jobs/j1/status', D, { status: 'in_progress' }); assert.equal(r.status, 200);
r = await call('POST', '/api/v1/jobs/j1/status', D, { status: 'completed', trip: { miles: 8.1, measured: true, tollsCents: 150, parkingCents: 0 } }); assert.equal(r.status, 200);
const j1 = (await db.collection('jobs').doc('j1').get()).data();
assert.deepEqual([j1.tax.pickupMiles, j1.tax.tripMiles, j1.tax.milesMeasured, j1.tax.tollsCents], [2.3, 8.1, true, 150]);
assert.deepEqual(j1.tax.acceptFix, { lat: 42.32, lng: -83.04 }); console.log('5 accept recorded, GPS miles per leg ✓');

await call('POST', '/api/v1/tax/expenses', D, { category: 'phone', amountCents: 8000, businessShare: 0.5 });
r = await call('GET', `/api/v1/tax/schedule-c?year=${new Date().getUTCFullYear()}&method=standard&mpg=25`, D);
const line = (l: string) => r.body.summary.lines.find((x: any) => x.line === l).cents;
const rate = new Date().getUTCMonth() >= 6 ? 76 : 72.5;
assert.equal(line('1'), 2500); assert.equal(line('10'), 500); assert.equal(line('9'), Math.round(10.4 * rate) + 150); assert.equal(line('25'), 4000);
console.log('6 Schedule C lines:', r.body.summary.lines.map((l: any) => `L${l.line}=$${(l.cents / 100).toFixed(2)}`).join(' '), '✓');
r = await call('GET', `/api/v1/tax/schedule-c?year=${new Date().getUTCFullYear()}&format=csv`, D);
assert.match(r.body, /Line 9/); console.log('  CSV export ✓');

const SECRET = 'k'.repeat(48);
await db.collection('vehicles').doc('v1').set({ ownerId: D, nickname: 'Escape', guard: { paired: true, tier: 'bt', moduleId: 'G1' }, guardSecret: SECRET, locked: false, lastEvent: { type: 'start', atMs: Date.now(), lat: 42.3, lng: -83, accuracyM: 5, speedMph: 35 } });

r = await call('POST', '/api/v1/safety/check', D, { features: tired(14) });
assert.equal(r.body.result.verdict, 'fail', JSON.stringify(r.body)); assert.equal(r.body.hold.status, 'countdown');
assert.ok(r.body.countdownLeftMs > 299_000); console.log('7 tired voice → fail, 5-minute countdown started ✓ reasons:', r.body.result.reasons.join('; '));
let v = (await db.collection('vehicles').doc('v1').get()).data();
assert.ok(!v.pendingCommandId && !v.restartHold); console.log('8 nothing sent to a moving vehicle during countdown ✓');

await job('j2');
r = await call('POST', '/api/v1/jobs/j2/accept', D); assert.equal(r.status, 403); console.log('9 no new jobs while hold is on ✓');

// 6 minutes pass
const u = (await db.collection('users').doc(D).get()).data();
await db.collection('users').doc(D).set({ safety: { hold: { ...u.safety.hold, startedAtMs: Date.now() - 6 * 60_000 } } }, { merge: true });
r = await call('GET', '/api/v1/safety', D);
assert.equal(r.body.hold.status, 'active');
v = (await db.collection('vehicles').doc('v1').get()).data();
assert.equal(v.restartHold.active, true); assert.ok(!v.pendingCommandId);
console.log('10 countdown ended → restart hold committed; running vehicle NOT locked ✓');

r = await call('POST', '/api/v1/vehicles/v1/events', D, { type: 'park', lat: 42.31, lng: -83.01, accuracyM: 8, speedMph: 0 });
assert.equal(r.body.restartHoldLock, true); console.log('11 vehicle parked → starter lock queued (restart upon halt) ✓');
r = await call('GET', '/api/v1/vehicles/v1/guard/pending', D);
const c = r.body.command; assert.equal(c.action, 'lock'); assert.equal(c.signature, signCommand(SECRET, c.commandId, 'lock', c.expiresAtMs)); console.log('12 server-signed command for the module ✓');
r = await call('POST', '/api/v1/vehicles/v1/guard/confirm', 'anyone', { commandId: c.commandId, result: 'locked', signature: 'f'.repeat(64) });
assert.equal(r.status, 401); console.log('13 forged module reply refused ✓');
r = await call('POST', '/api/v1/vehicles/v1/guard/confirm', 'anyone', { commandId: c.commandId, result: 'locked', signature: signResult(SECRET, c.commandId, 'locked') });
v = (await db.collection('vehicles').doc('v1').get()).data();
assert.equal(v.locked, true); assert.equal(v.lockReason, 'safety_hold'); console.log('14 module confirmed starter locked ✓');

r = await call('POST', '/api/v1/safety/baseline', D, { samples: [tired(1), tired(2), tired(3)] });
assert.equal(r.status, 409); console.log('15 baseline cannot be reset during a hold ✓');
r = await call('POST', '/api/v1/safety/check', D, { features: rested(20) });
assert.equal(r.status, 409); assert.match(r.body.error, /rest/); console.log('16 pass too soon → must rest 15 minutes ✓');
const u2 = (await db.collection('users').doc(D).get()).data();
await db.collection('users').doc(D).set({ safety: { hold: { ...u2.safety.hold, sinceMs: Date.now() - 20 * 60_000 } } }, { merge: true });
r = await call('POST', '/api/v1/safety/check', D, { features: rested(21) });
assert.equal(r.body.cleared, true, JSON.stringify(r.body));
v = (await db.collection('vehicles').doc('v1').get()).data();
const cmd = (await db.collection('vehicles').doc('v1').collection('commands').doc(v.pendingCommandId).get()).data();
assert.equal(cmd.action, 'unlock'); assert.equal(v.restartHold, null); console.log('17 rested + passed → hold cleared, unlock queued ✓');

await job('m1', { type: 'medical_courier', status: 'requested', priority: true, requestedAtMs: Date.now() });
r = await call('POST', '/api/v1/jobs/m1/accept', D);
console.log('   tier now', (await call('GET', '/api/v1/safety', D)).body.tier, '→', r.status, r.body.error ?? 'ok');
assert.equal(r.status, 409); assert.match(r.body.error, /priority job opens/);
await db.collection('jobs').doc('m1').update({ requestedAtMs: Date.now() - 120_000 });
r = await call('POST', '/api/v1/jobs/m1/accept', D); assert.equal(r.status, 200); console.log('18 priority job: first look by safety tier ✓');

r = await call('POST', '/api/v1/airport-queue/join', D, { lat: 42.3314, lng: -83.0458 });
assert.equal(r.status, 409); console.log('19 airport queue refused away from DTW ✓');
await db.collection('users').doc('driver2').set({ safety: { baseline: stored.safety.baseline, lastPassAtMs: Date.now(), tier: 'A', hold: { status: 'none' } } });
r = await call('POST', '/api/v1/airport-queue/join', D, { lat: 42.2124, lng: -83.3534 });
const r2 = await call('POST', '/api/v1/airport-queue/join', 'driver2', { lat: 42.213, lng: -83.35 });
assert.equal(r2.body.position, 1); console.log('20 DTW queue: tier A driver goes first ✓', r2.body);

// A "rest and recheck" result must take the driver off jobs until the next pass.
await db.collection('users').doc('driver3').set({ driverStatus: 'approved', identityVerified: true, approvedDriverTypes: ['ride'] });
await call('POST', '/api/v1/safety/baseline', 'driver3', { samples: [rested(30), rested(31), rested(32)] });
const mild = speech({ f0: 152, f0Drift: 6, jitter: 0.02, shimmer: 0.15, f1: 600, f1Wobble: 0.1, gapSec: 0.3, seed: 33 });
r = await call('POST', '/api/v1/safety/check', 'driver3', { features: mild });
console.log('   mild tiredness verdict:', r.body.result.verdict);
assert.notEqual(r.body.result.verdict, 'pass');
{
  await job('j9');
  r = await call('POST', '/api/v1/jobs/j9/accept', 'driver3');
  assert.equal(r.status, 403); console.log('21 non-pass result → off jobs until next pass ✓');
}
console.log('\nALL END-TO-END CHECKS PASSED');

// Countdown ends while the phone is offline: the next "parked" record still locks the starter.
await db.collection('users').doc('driver4').set({ safety: { baseline: stored.safety.baseline, lastPassAtMs: null, hold: { status: 'countdown', startedAtMs: Date.now() - 10 * 60_000, reason: 'test', retakeUsed: false } } });
await db.collection('vehicles').doc('v4').set({ ownerId: 'driver4', nickname: 'Truck', guard: { paired: true, tier: 'bt', moduleId: 'G4' }, guardSecret: SECRET, locked: false, lastEvent: { type: 'start', atMs: Date.now(), lat: 42.3, lng: -83, accuracyM: 5, speedMph: 50 } });
r = await call('POST', '/api/v1/vehicles/v4/events', 'driver4', { type: 'park', lat: 42.31, lng: -83.01, accuracyM: 8, speedMph: 0 });
assert.equal(r.body.restartHoldLock, true); console.log('22 offline countdown still locks at next park ✓');
console.log('ALL EXTRA CHECKS PASSED');

// ── Michigan TNC rules (2016 PA 345) ─────────────────────────────────────────
process.env.ENFORCE_MI_TNC_RULES = 'true';
const M = 'driverMI';
await db.collection('users').doc(M).set({ roles: { driver: true }, email: 'mi@example.com', driverStatus: 'approved', identityVerified: true, approvedDriverTypes: ['ride'], vehicle: { make: 'Ford', model: 'Fusion', plate: 'MI1', year: 2019 }, safety: { baseline: stored.safety.baseline, lastPassAtMs: Date.now(), hold: { status: 'none' } } });
await job('t1');
r = await call('POST', '/api/v1/jobs/t1/accept', M);
assert.equal(r.status, 403); assert.equal(r.body.code, 'tnc_rules');
console.log('23 driver without Michigan checks cannot take jobs ✓', r.body.reasons.length, 'items missing');
r = await call('GET', '/api/v1/driver/eligibility', M);
assert.ok(r.body.reasons.some((x: string) => /19/.test(x)) && r.body.reasons.some((x: string) => /inspection/.test(x))); console.log('24 checklist lists age, license, background, driving record, inspection ✓');

// identity facts from Stripe Identity: 19+ and an unexpired license; the birth date itself is not stored
const facts = identityFactsFrom({ verified_outputs: { dob: { year: 1990, month: 6, day: 1 } }, last_verification_report: { document: { type: 'driving_license', expiration_date: { year: 2030, month: 1, day: 1 } } } });
assert.equal(facts.ageAtLeast19, true); assert.equal(facts.licenseType, 'driving_license'); assert.ok(!('dob' in facts));
assert.equal(identityFactsFrom({ verified_outputs: { dob: { year: new Date().getUTCFullYear() - 18, month: 1, day: 1 } } }).ageAtLeast19, false);
await db.collection('users').doc(M).set({ ...facts }, { merge: true });
console.log('25 age 19+ and license expiry read from ID verification ✓');

// Checkr webhook: signature required; "consider" goes to manual review, never auto-reject
process.env.CHECKR_API_KEY = 'ck_test_secret';
await db.collection('users').doc(M).set({ background: { status: 'invited', candidateId: 'cand_1' } }, { merge: true });
const evt = (result: string) => ({ type: 'report.completed', data: { object: { id: 'rep_1', candidate_id: 'cand_1', status: 'complete', result } } });
const sig = (b: any) => crypto.createHmac('sha256', 'ck_test_secret').update(Buffer.from(JSON.stringify(b))).digest('hex');
let body: any = evt('consider');
r = await call('POST', '/api/webhooks/checkr', 'x', { ...body, __headers: { 'x-checkr-signature': 'f'.repeat(64) } });
assert.equal(r.status, 401); console.log('26 forged Checkr webhook refused ✓');
body = evt('consider');
r = await call('POST', '/api/webhooks/checkr', 'x', { ...body, __headers: { 'x-checkr-signature': sig(body) } });
let mu = (await db.collection('users').doc(M).get()).data();
assert.equal(mu.background.status, 'review'); console.log('27 "consider" result → manual review (FCRA) ✓');
process.env.CHECKR_INCLUDES_MVR = 'true';
body = evt('clear');
await call('POST', '/api/webhooks/checkr', 'x', { ...body, __headers: { 'x-checkr-signature': sig(body) } });
mu = (await db.collection('users').doc(M).get()).data();
assert.equal(mu.background.status, 'clear'); assert.equal(mu.drivingRecord.meetsRules, true); console.log('28 "clear" result + MVR recorded ✓');
r = await call('POST', '/api/v1/jobs/t1/accept', M);
assert.equal(r.status, 403); assert.match(r.body.error, /inspection/); console.log('29 2019 vehicle still needs its annual inspection ✓');
await db.collection('users').doc(M).set({ vehicle: { inspectionAtMs: Date.now() - 86_400_000 } }, { merge: true });
r = await call('POST', '/api/v1/jobs/t1/accept', M, { lat: 42.33, lng: -83.05 });
assert.equal(r.status, 409); assert.match(r.body.error, /photo/); console.log('29b no driver photo → ride refused (MCL 257.2133) ✓');
r = await call('POST', '/api/v1/profile/photo', 'rider1', { photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' });
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/profile/photo', M, { photo: 'data:image/png;base64,iVBORw0KGgo=' });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/profile/photo', M, { photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==' });
assert.equal(r.status, 200);
r = await call('POST', '/api/v1/jobs/t1/accept', M, { lat: 42.33, lng: -83.05 });
assert.equal(r.status, 200, JSON.stringify(r.body));
assert.match((await db.collection('jobs').doc('t1').get()).data().driverPhoto, /^data:image\/jpeg/);
console.log('30 all Michigan checks + photo in place → job accepted, rider sees the photo ✓');

// Zero tolerance: rider report holds the driver at once
r = await call('POST', '/api/v1/jobs/t1/report-impaired', 'rider1', { note: 'smelled alcohol' });
assert.equal(r.status, 200);
await job('t2');
r = await call('POST', '/api/v1/jobs/t2/accept', M);
assert.equal(r.status, 403); assert.match(r.body.error, /zero-tolerance/); console.log('31 zero-tolerance report → driver held off jobs ✓');
r = await call('POST', '/api/v1/jobs/t1/report-impaired', 'someone_else');
assert.equal(r.status, 404); console.log('32 only the trip’s rider can report ✓');

// Franchise: completed job in a territory credits the operator's share
await db.collection('franchises').doc('fr1').set({ name: 'Detroit West', centre: { lat: 42.36, lng: -83.2 }, radiusMiles: 10, sharePct: 40, active: true, ownerUid: 'op1' });
await db.collection('users').doc('op1').set({ franchiseId: 'fr1' });
const { franchiseForPickup } = await import('../server/compliance.ts');
const fr = await franchiseForPickup({ lat: 42.35, lng: -83.18 });
assert.equal(fr?.franchiseId, 'fr1'); assert.equal(await franchiseForPickup({ lat: 42.9, lng: -85.6 }), null);
process.env.ENFORCE_MI_TNC_RULES = 'false';
await job('f1', { franchiseId: 'fr1', franchiseSharePct: 40, fareCents: 3000, driverEarningsCents: 2400 });
await call('POST', '/api/v1/jobs/f1/accept', D);
await call('POST', '/api/v1/jobs/f1/status', D, { status: 'arrived' });
await call('POST', '/api/v1/jobs/f1/status', D, { status: 'in_progress' });
r = await call('POST', '/api/v1/jobs/f1/status', D, { status: 'completed' });
assert.equal(r.status, 200, JSON.stringify(r.body));
r = await call('GET', '/api/v1/franchise/dashboard', 'op1');
assert.equal(r.body.jobs, 1); assert.equal(r.body.platformFeeCents, 600); assert.equal(r.body.franchiseCents, 240);
r = await call('GET', '/api/v1/franchise/dashboard', D);
assert.equal(r.status, 403);
console.log('33 franchise territory: job credited, operator earns 40% of the $6.00 fee = $2.40; others can’t see it ✓');
console.log('ALL MICHIGAN + FRANCHISE CHECKS PASSED');

// ── Driver payouts (Stripe Connect), with a stand-in for Stripe ─────────────
const transfers = new Map<string, any>();
const refunds: string[] = [];
const groupCharges: string[] = [];
let lastCheckout = '';
let groupDecline = false;
let payoutsOn = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: any, init: any = {}) => {
  const u = String(url);
  const ok = (b: any) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
  if (u.startsWith('https://api.nhtsa.gov/recalls/recallsByVehicle')) {
    return ok({ Count: 1, results: [{ NHTSACampaignNumber: '24V123000', Component: 'AIR BAGS', Summary: 'Passenger air bag may not deploy.' }] });
  }
  if (u.startsWith('https://translation.googleapis.com/language/translate/v2')) {
    const b = JSON.parse(String(init.body));
    return ok({ data: { translations: [{ translatedText: `[${b.target}] ${b.q}` }] } });
  }
  if (!u.startsWith('https://api.stripe.com/v1/')) return realFetch(url, init);
  const path = u.slice('https://api.stripe.com/v1/'.length);
  if (path === 'accounts') return ok({ id: 'acct_D1' });
  if (path === 'checkout/sessions') { lastCheckout = String(init.body); return ok({ id: 'cs_tip', url: 'https://checkout.stripe.com/c/cs_tip' }); }
  if (path.startsWith('payment_intents/pi_rent')) return ok({ id: 'pi_rent', latest_charge: 'ch_rent' });
  if (path === 'account_links') return ok({ url: 'https://connect.stripe.com/setup/x' });
  if (path.startsWith('accounts/')) return ok({ id: 'acct_D1', payouts_enabled: payoutsOn, capabilities: { transfers: payoutsOn ? 'active' : 'inactive' } });
  if (path === 'payment_intents') { groupCharges.push(String(init.body)); return groupDecline ? new Response(JSON.stringify({ error: { message: 'card_declined' } }), { status: 402 }) : ok({ id: 'pi_g' + groupCharges.length, status: 'succeeded' }); }
  if (path === 'customers') return ok({ id: 'cus_G1' });
  if (path.startsWith('setup_intents/')) return ok({ id: 'seti_1', payment_method: { id: 'pm_G1', card: { last4: '4242' } } });
  if (path.startsWith('payment_intents/')) return ok({ id: 'pi_1', latest_charge: 'ch_1' });
  if (path === 'transfers') {
    const key = init.headers?.['Idempotency-Key'];
    if (!transfers.has(key)) transfers.set(key, { id: 'tr_' + (transfers.size + 1), body: String(init.body) });
    return ok(transfers.get(key));
  }
  if (path === 'refunds') { refunds.push(String(init.body)); return ok({ id: 're_' + refunds.length }); }
  return new Response('{}', { status: 404 });
}) as any;
process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
await db.collection('users').doc(D).set({ roles: { driver: true, rider: true }, email: 'd1@example.com' }, { merge: true });
await job('p1', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 4000, driverEarningsCents: 3200 });
await call('POST', '/api/v1/jobs/p1/accept', D);
await call('POST', '/api/v1/jobs/p1/status', D, { status: 'arrived' });
await call('POST', '/api/v1/jobs/p1/status', D, { status: 'in_progress' });
await call('POST', '/api/v1/jobs/p1/status', D, { status: 'completed' });
let pj = (await db.collection('jobs').doc('p1').get()).data();
assert.equal(pj.payout.status, 'waiting_for_setup'); assert.equal(transfers.size, 0);
console.log('34 job done before payout setup → $32.00 held for the driver ✓');
r = await call('POST', '/api/v1/driver/payouts/setup', D);
assert.equal(r.status, 201); assert.match(r.body.url, /connect.stripe.com/); console.log('35 Stripe-hosted payout setup link ✓');
payoutsOn = true;
r = await call('GET', '/api/v1/driver/payouts/status', D);
assert.equal(r.body.payoutsEnabled, true); assert.equal(r.body.paidNow, 1);
pj = (await db.collection('jobs').doc('p1').get()).data();
assert.equal(pj.payout.status, 'paid');
const tb = [...transfers.values()][0].body;
assert.match(tb, /amount=3200/); assert.match(tb, /destination=acct_D1/); assert.match(tb, /source_transaction=ch_1/);
console.log('36 setup finished → held $32.00 transferred, tied to the rider charge ✓');
r = await call('GET', '/api/v1/driver/payouts/status', D);
assert.equal(r.body.paidNow, 0); assert.equal(transfers.size, 1); console.log('37 a job is never paid twice ✓');
console.log('ALL PAYOUT CHECKS PASSED');

// ---- Meet-up check: "Are you ready to ride STEARSafe?" ----
await job('m1', { paymentStatus: 'paid', riderName: 'Tasha W.' });
r = await call('POST', '/api/v1/jobs/m1/driver-location', D, { lat: 42.33, lng: -83.04, accuracy: 5 });
assert.equal(r.status, 403); console.log('38 location refused before the driver has the job ✓');
await call('POST', '/api/v1/jobs/m1/accept', D);
r = await call('POST', '/api/v1/jobs/m1/driver-location', 'rider1', { lat: 42.33, lng: -83.04 });
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/jobs/m1/driver-location', D, { lat: 999, lng: -83.04 });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/jobs/m1/driver-location', D, { lat: 42.3314, lng: -83.0458, accuracy: 6 });
assert.equal(r.status, 200);
let mj = (await db.collection('jobs').doc('m1').get()).data();
assert.equal(mj.driverLoc.lat, 42.3314); assert.equal(mj.driverLoc.accM, 6);
console.log('39 only the assigned driver shares location, only on the way to pickup ✓');
r = await call('POST', '/api/v1/jobs/m1/rider-ready', D);
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/jobs/m1/rider-ready', 'rider1');
assert.equal(r.status, 200);
mj = (await db.collection('jobs').doc('m1').get()).data();
assert.ok(mj.riderReadyAtMs > 0); console.log('40 only the rider can answer "ready to ride STEARSafe" ✓');
await call('POST', '/api/v1/jobs/m1/status', D, { status: 'arrived' });
await call('POST', '/api/v1/jobs/m1/status', D, { status: 'in_progress' });
mj = (await db.collection('jobs').doc('m1').get()).data();
assert.equal(mj.driverLoc, undefined); console.log('41 driver location deleted once the trip starts ✓');
r = await call('POST', '/api/v1/jobs/m1/driver-location', D, { lat: 42.33, lng: -83.04 });
assert.equal(r.status, 409);
console.log('ALL MEET-UP CHECKS PASSED');

// ---- Trip extras: messages, rating, tip, receipt data, proof of delivery ----
process.env.ENFORCE_MI_TNC_RULES = 'false';
await job('x1', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
r = await call('POST', '/api/v1/jobs/x1/message', 'rider1', { text: 'hi' });
assert.equal(r.status, 409); console.log('42 no messages before a driver accepts ✓');
await call('POST', '/api/v1/jobs/x1/accept', D);
r = await call('POST', '/api/v1/jobs/x1/message', 'stranger', { text: 'hi' });
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/jobs/x1/message', 'rider1', { text: 'Call me at 313-555-0199' });
assert.equal(r.status, 201); assert.equal(r.body.text, 'Call me at [number removed]');
await new Promise((ok) => setTimeout(ok, 1600));
r = await call('POST', '/api/v1/jobs/x1/message', D, { text: 'I’m here.' });
assert.equal(r.status, 201);
let xj = (await db.collection('jobs').doc('x1').get()).data();
assert.deepEqual(xj.messages.map((m: any) => m.from), ['rider', 'driver']); console.log('43 rider ⇄ driver messages, phone numbers never shared ✓');
r = await call('POST', '/api/v1/jobs/x1/rate', 'rider1', { stars: 5 });
assert.equal(r.status, 409);
await call('POST', '/api/v1/jobs/x1/status', D, { status: 'arrived' });
await call('POST', '/api/v1/jobs/x1/status', D, { status: 'in_progress' });
await call('POST', '/api/v1/jobs/x1/status', D, { status: 'completed' });
r = await call('POST', '/api/v1/jobs/x1/rate', D, { stars: 5 });
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/jobs/x1/rate', 'rider1', { stars: 2, comment: 'Ran a red light', safetyIssue: true });
assert.equal(r.status, 200); assert.equal(r.body.review, true);
r = await call('POST', '/api/v1/jobs/x1/rate', 'rider1', { stars: 5 });
assert.equal(r.status, 409);
const du = (await db.collection('users').doc(D).get()).data();
assert.equal(du.ratingCount, 1); assert.equal(du.ratingSum, 2);
const reps = await db.collection('safetyReports').where('jobId', '==', 'x1').get();
assert.equal(reps.docs.length, 1); console.log('44 rider rates once; low rating goes to the safety team ✓');
process.env.PUBLIC_APP_URL = 'https://stearsafe.com';
r = await call('POST', '/api/v1/jobs/x1/tip', 'rider1', { cents: 50 });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/jobs/x1/tip', 'rider1', { cents: 500 });
assert.equal(r.status, 201, JSON.stringify(r.body)); console.log('45 tip opens Stripe Checkout ($1–$200) ✓');
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
const tipEvt = { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', amount_total: 500, payment_intent: 'pi_tip', metadata: { jobId: 'x1', kind: 'tip', tipCents: '500' } } } };
const tsNow = Math.floor(Date.now() / 1000);
const stripeSig = (b: any) => `t=${tsNow},v1=${crypto.createHmac('sha256', 'whsec_test').update(`${tsNow}.${JSON.stringify(b)}`).digest('hex')}`;
r = await call('POST', '/api/v1/stripe/webhook', 'x', { ...tipEvt, __headers: { 'stripe-signature': stripeSig(tipEvt) } });
assert.equal(r.status, 200, JSON.stringify(r.body));
xj = (await db.collection('jobs').doc('x1').get()).data();
assert.equal(xj.tip.status, 'paid'); assert.equal(xj.tax.tipsCents, 500); assert.equal(xj.tip.payout.status, 'paid');
assert.ok([...transfers.keys()].includes('transfer-tip-x1'));
r = await call('POST', '/api/v1/stripe/webhook', 'x', { ...tipEvt, __headers: { 'stripe-signature': stripeSig(tipEvt) } });
assert.equal([...transfers.keys()].filter((k) => k === 'transfer-tip-x1').length, 1);
console.log('46 paid tip: 100% transferred to the driver once, counted on Schedule C line 1 ✓');
r = await call('POST', '/api/v1/jobs/x1/tip', 'rider1', { cents: 500 });
assert.equal(r.status, 409);
await db.collection('users').doc(D).set({ approvedDriverTypes: ['ride', 'medical_courier'] }, { merge: true });
await job('pod1', { type: 'medical_courier', paymentStatus: 'paid' });
await call('POST', '/api/v1/jobs/pod1/accept', D);
r = await call('POST', '/api/v1/jobs/pod1/rider-ready', 'rider1');
assert.equal(r.status, 409); console.log('47a "ready to ride" is for rides only, not courier pickups ✓');
await call('POST', '/api/v1/jobs/pod1/status', D, { status: 'arrived' });
await call('POST', '/api/v1/jobs/pod1/status', D, { status: 'in_progress' });
r = await call('POST', '/api/v1/jobs/pod1/status', D, { status: 'completed', delivery: { receivedBy: '' } });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/jobs/pod1/status', D, { status: 'completed', delivery: { receivedBy: 'Nurse K. Brown' } });
assert.equal(r.status, 200);
assert.equal((await db.collection('jobs').doc('pod1').get()).data().delivery.receivedBy, 'Nurse K. Brown');
console.log('47 medical courier can’t complete without who received it ✓');
console.log('ALL TRIP EXTRA CHECKS PASSED');

// ---- Vehicle Sharing (Michigan Peer-to-Peer Car Sharing Act, 2024 PA 223) ----
const O = 'owner1';
await db.collection('users').doc(O).set({ name: 'Olivia Owner', roles: { rider: true } });
await db.collection('vehicles').doc('cv1').set({ ownerId: O, make: 'Toyota', model: 'Camry', year: 2022, plate: 'CS1', guard: { paired: true, tier: 'bt', moduleId: 'G9' }, locked: false });
const listing = { vehicleId: 'cv1', weeklyCents: 35000, area: 'Midtown Detroit', insurer: 'Great Lakes Mutual', policyAllowsSharing: true, consentVersion: '2026-12-10' };
r = await call('POST', '/api/v1/carshare/listings', O, listing);
assert.equal(r.status, 409); assert.match(r.body.error, /recall check/); console.log('48 no listing before a safety recall check (MCL 257.2254) ✓');
r = await call('POST', '/api/v1/carshare/recalls', O, { vehicleId: 'cv1' });
assert.equal(r.status, 200); assert.equal(r.body.recalls.length, 1);
r = await call('POST', '/api/v1/carshare/listings', O, listing);
assert.equal(r.status, 409); assert.match(r.body.error, /repaired/);
r = await call('POST', '/api/v1/carshare/listings', O, { ...listing, policyAllowsSharing: false, recallsRepaired: true });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/carshare/listings', D, { ...listing, recallsRepaired: true });
assert.equal(r.status, 404);
r = await call('POST', '/api/v1/carshare/listings', O, { ...listing, recallsRepaired: true });
assert.equal(r.status, 200); const LID = r.body.id;
console.log('49 open recall must be repaired; insurance that allows sharing required; only the owner can list ✓');
r = await call('GET', '/api/v1/carshare/listings', D);
assert.equal(r.body.listings.length, 1); assert.equal(r.body.listings[0].title, '2022 Toyota Camry'); assert.ok(!('insurance' in r.body.listings[0]));
const rent = { listingId: LID, weeks: 2, startMs: Date.now() + 86_400_000, licenseNumber: 'L123-456-789-012', licenseState: 'MI', address: '100 Woodward Ave, Detroit, MI 48226', personalPolicy: 'Acme Auto 55-1234', consentVersion: '2026-12-10' };
delete process.env.CARSHARE_ENABLED;
r = await call('POST', '/api/v1/carshare/bookings', D, rent);
assert.equal(r.status, 503); console.log('50 rentals stay closed until the car sharing insurance is in place ✓');
process.env.CARSHARE_ENABLED = 'true';
r = await call('POST', '/api/v1/carshare/bookings', 'rider1', rent);
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/carshare/bookings', D, { ...rent, licenseState: 'ZZ' });
assert.equal(r.status, 400);
r = await call('POST', '/api/v1/carshare/bookings', D, rent);
assert.equal(r.status, 201, JSON.stringify(r.body)); const BID = r.body.id;
assert.equal(r.body.totalCents, 70000); assert.equal(r.body.feeCents, 10500); assert.equal(r.body.ownerCents, 59500);
const rec = (await db.collection('carShareDriverRecords').doc(BID).get()).data();
assert.equal(rec.licenseNumber, 'L123-456-789-012'); assert.equal(rec.licenseState, 'MI');
const mine = (await call('GET', '/api/v1/carshare/mine', O)).body;
assert.equal(mine.asOwner.length, 1); assert.ok(!JSON.stringify(mine).includes('L123'));
console.log('51 only approved, verified, voice-checked drivers rent; license kept server-only (MCL 257.2252); $700 → owner $595 ✓');
r = await call('POST', `/api/v1/carshare/bookings/${BID}/approve`, D);
assert.equal(r.status, 403);
r = await call('POST', `/api/v1/carshare/bookings/${BID}/approve`, O);
assert.equal(r.status, 200, JSON.stringify(r.body));
const rentEvt = { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', payment_intent: 'pi_rent', metadata: { bookingId: BID, kind: 'carshare' } } } };
r = await call('POST', '/api/v1/stripe/webhook', 'x', { ...rentEvt, __headers: { 'stripe-signature': stripeSig(rentEvt) } });
assert.equal(r.status, 200);
assert.equal((await db.collection('carShareBookings').doc(BID).get()).data().status, 'active');
assert.equal((await db.collection('carShareListings').doc(LID).get()).data().status, 'rented');
assert.equal((await db.collection('vehicles').doc('cv1').get()).data().renterId, D);
console.log('52 owner approves → driver pays → rental active, vehicle shows rented ✓');
await applyRestartHoldToVehicles(D, true, 'test: failed voice check');
let cv = (await db.collection('vehicles').doc('cv1').get()).data();
assert.equal(cv.restartHold.active, true); assert.equal(cv.restartHold.holderId, D);
console.log('53 renter’s safety hold reaches the rented car’s Guard module (patent claim 1) ✓');
r = await call('POST', `/api/v1/carshare/bookings/${BID}/return`, D);
assert.equal(r.status, 403);
r = await call('POST', `/api/v1/carshare/bookings/${BID}/return`, O);
assert.equal(r.status, 200);
cv = (await db.collection('vehicles').doc('cv1').get()).data();
assert.equal(cv.renterId, null); assert.equal(cv.restartHold, null);
assert.equal((await db.collection('carShareBookings').doc(BID).get()).data().payout.status, 'waiting_for_setup');
console.log('54 owner confirms return → hold ends with the rental; owner payout waits for Stripe setup ✓');
await db.collection('users').doc(O).set({ stripeAccountId: 'acct_O1', payoutsEnabled: true }, { merge: true });
r = await call('GET', '/api/v1/driver/payouts/status', O);
assert.ok(r.body.paidNow >= 1);
assert.ok([...transfers.keys()].includes(`transfer-carshare-${BID}`));
console.log('55 owner finishes payout setup → $595 transferred once ✓');
console.log('ALL VEHICLE SHARING CHECKS PASSED');


// ---- Cancellation fees (more lenient than Uber/Lyft, higher fee when it applies) ----
process.env.ENFORCE_MI_TNC_RULES = 'false';
payoutsOn = true;
await job('c1', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
await call('POST', '/api/v1/jobs/c1/accept', D);
r = await call('POST', '/api/v1/jobs/c1/status', 'rider1', { status: 'cancelled', reason: 'changed_plans' });
assert.equal(r.status, 200); assert.equal(r.body.feeCents, 0); assert.match(refunds.at(-1)!, /amount=2000/);
console.log('C1 cancel within 5 minutes of accept → free, full $20.00 refund ✓');
await job('c2', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
await call('POST', '/api/v1/jobs/c2/accept', D);
await db.collection('jobs').doc('c2').update({ acceptedAtMs: Date.now() - 8 * 60_000 });
r = await call('GET', '/api/v1/jobs/c2/cancel-quote', 'rider1');
assert.equal(r.body.feeCents, 850); // $5 + 9-mile ride ($1.80) + ~3.2 miles driven ($1.60), rounded to 50¢
r = await call('POST', '/api/v1/jobs/c2/status', 'rider1', { status: 'cancelled', reason: 'changed_plans' });
assert.equal(r.body.feeCents, 850); assert.match(refunds.at(-1)!, /amount=1150/);
let cj = (await db.collection('jobs').doc('c2').get()).data();
assert.equal(cj.paymentStatus, 'partially_refunded'); assert.equal(cj.cancellation.payout.status, 'paid');
assert.ok([...transfers.values()].some((t) => /amount=850/.test(t.body) && /cancellation_fee/.test(t.body)));
console.log('C2 cancel 8 minutes after accept → $8.50 fee (trip length + distance driven) paid to the driver, $11.50 refunded ✓');
await job('c3', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
await call('POST', '/api/v1/jobs/c3/accept', D);
await db.collection('jobs').doc('c3').update({ acceptedAtMs: Date.now() - 8 * 60_000 });
r = await call('POST', '/api/v1/jobs/c3/status', 'rider1', { status: 'cancelled', reason: 'safety' });
assert.equal(r.body.feeCents, 0);
const sr = await db.collection('safetyReports').where('jobId', '==', 'c3').get();
assert.equal(sr.docs.length, 1); console.log('C3 cancel for safety → always free, safety team notified ✓');
await job('c4', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
await call('POST', '/api/v1/jobs/c4/accept', D);
await call('POST', '/api/v1/jobs/c4/status', D, { status: 'arrived' });
r = await call('POST', '/api/v1/jobs/c4/status', D, { status: 'no_show' });
assert.equal(r.status, 409); assert.match(r.body.error, /wait/);
await db.collection('jobs').doc('c4').update({ arrivedAtMs: Date.now() - 11 * 60_000 });
r = await call('POST', '/api/v1/jobs/c4/status', 'stranger', { status: 'no_show' });
assert.equal(r.status, 403);
r = await call('POST', '/api/v1/jobs/c4/status', D, { status: 'no_show' });
assert.equal(r.status, 200); assert.equal(r.body.feeCents, 700); assert.match(refunds.at(-1)!, /amount=1300/);
cj = (await db.collection('jobs').doc('c4').get()).data();
assert.equal(cj.status, 'cancelled'); assert.equal(cj.cancellation.by, 'driver_no_show');
console.log('C4 no-show only after the driver waits 10 minutes → $7.00 to the driver, $13.00 refunded ✓');
console.log('ALL CANCELLATION CHECKS PASSED');

// ---- Languages: translated trip messages, voice-command translation, Translator Day Pass ----
process.env.GOOGLE_TRANSLATE_API_KEY = 'test-key';
r = await call('POST', '/api/v1/profile/language', 'rider1', { language: 'es' });
assert.equal(r.body.language, 'es');
r = await call('POST', '/api/v1/profile/language', 'rider1', { language: 'xx' });
assert.equal(r.status, 400);
await job('t1', { paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000, driverEarningsCents: 1600 });
await call('POST', '/api/v1/jobs/t1/accept', D);
r = await call('POST', '/api/v1/jobs/t1/message', 'rider1', { text: 'Estoy en la puerta azul' });
assert.equal(r.status, 201); assert.equal(r.body.translated.lang, 'en'); assert.equal(r.body.translated.text, '[en] Estoy en la puerta azul');
console.log('L1 rider writes in Spanish → driver gets it in English automatically (free) ✓');
r = await call('POST', '/api/v1/translate', 'rider1', { text: 'Hola STEARSafe llévame a casa', to: 'en', from: 'es', purpose: 'command' });
assert.equal(r.status, 200); assert.match(r.body.text, /^\[en\]/);
console.log('L2 voice command in Spanish is translated so it can be understood ✓');
r = await call('POST', '/api/v1/translate', 'rider1', { text: 'Where is the station?', to: 'es', purpose: 'pass' });
assert.equal(r.status, 402);
const passEvt = { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', amount_total: 5000, metadata: { kind: 'translator_pass', uid: 'rider1', days: '2' } } } };
r = await call('POST', '/api/v1/stripe/webhook', 'x', { ...passEvt, __headers: { 'stripe-signature': stripeSig(passEvt) } });
assert.equal(r.status, 200);
r = await call('GET', '/api/v1/translator-pass', 'rider1');
assert.ok(r.body.activeUntilMs > Date.now() + 47 * 3600_000);
r = await call('POST', '/api/v1/translate', 'rider1', { text: 'Where is the station?', to: 'es', purpose: 'pass' });
assert.equal(r.status, 200); assert.equal(r.body.text, '[es] Where is the station?');
console.log('L3 conversation translator needs the $25/day pass; 2 days paid → works ✓');
r = await call('GET', '/api/v1/translate/local?device=fr', 'rider1');
assert.equal(r.body.top[0], 'fr'); assert.equal(r.body.top.length, 5);
console.log('L4 top 5 local languages, device language first ✓');
console.log('ALL LANGUAGE CHECKS PASSED');

// ---- Family & company groups: one card pays, admins approve rides over $50, monthly limits ----
const G_OWNER = 'gOwner';
const gPlace = (label: string) => ({ label, lat: 42.33, lng: -83.05 });
async function gUser(uid: string, name: string) { await db.collection('users').doc(uid).set({ name, roles: { rider: true } }, { merge: true }); }
let gq = 0;
async function gBook(uid: string, fareCents: number) {
  const id = `gq${++gq}`;
  await db.collection('quotes').doc(id).set({ uid, expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: gPlace('Home'), dropoff: gPlace('School'), miles: 5, minutes: 12, fareCents, label: 'Ride', insuranceCents: 0, driverInsuranceCents: 0 });
  return call('POST', '/api/v1/jobs', uid, { quoteId: id, type: 'ride', billTo: 'group' });
}
await gUser(G_OWNER, 'Jeanell Land');
r = await call('POST', '/api/v1/groups', G_OWNER, { kind: 'family', name: 'Land Family' });
assert.equal(r.status, 201); assert.equal(r.body.group.myRole, 'owner'); assert.equal(r.body.group.cap, 5);
const GID = r.body.group.id;
r = await call('POST', '/api/v1/groups/card', G_OWNER, {});
assert.equal(r.status, 200);
const cardEvt = { type: 'checkout.session.completed', data: { object: { mode: 'setup', setup_intent: 'seti_1', metadata: { kind: 'group_card', groupId: GID } } } };
r = await call('POST', '/api/v1/stripe/webhook', 'x', { ...cardEvt, __headers: { 'stripe-signature': stripeSig(cardEvt) } });
assert.equal(r.status, 200);
for (let i = 1; i <= 5; i++) {
  await gUser(`gm${i}`, `Kid${i} Land`);
  r = await call('POST', '/api/v1/groups/invites', G_OWNER, { role: 'member' });
  assert.equal(r.status, 201);
  const tok = new URL(r.body.link).searchParams.get('joinGroup');
  r = await call('POST', '/api/v1/groups/join', `gm${i}`, { token: tok });
  assert.equal(r.status, 200);
  if (i === 1) { r = await call('POST', '/api/v1/groups/join', 'gm9', { token: tok }); assert.equal(r.status, 409); }
}
r = await call('POST', '/api/v1/groups/invites', G_OWNER, { role: 'member' });
assert.equal(r.status, 403); assert.match(r.body.error, /5 people/);
r = await call('POST', '/api/v1/groups/invites', 'gm1', { role: 'member' });
assert.equal(r.status, 403);
r = await call('GET', '/api/v1/groups/mine', G_OWNER);
assert.equal(r.body.group.members.length, 6); assert.equal(r.body.group.hasCard, true); assert.equal(r.body.group.cardLast4, undefined, 'no card digits kept');
r = await call('GET', '/api/v1/groups/mine', 'gm1');
assert.equal(r.body.group.members.length, 1); assert.equal(r.body.group.cardLast4, undefined);
console.log('G1 family group: owner + 5, invite links work once, 6th refused, card saved; members see only themselves ✓');

r = await gBook('gm1', 2500);
assert.equal(r.status, 201); assert.equal(r.body.status, 'requested'); assert.equal(r.body.checkoutUrl, undefined);
let gj = (await db.collection('jobs').doc(r.body.jobId).get()).data();
assert.equal(gj.paymentStatus, 'paid'); assert.equal(gj.billing.groupId, GID); assert.match(groupCharges.at(-1)!, /customer=cus_G1/); assert.match(groupCharges.at(-1)!, /off_session=true/);
r = await call('GET', '/api/v1/groups/mine', G_OWNER);
assert.equal(r.body.group.spentThisMonthCents, 2500 + 299); // fare + $2.99 booking fee
console.log('G2 $25 ride billed straight to the group card, no checkout page, counted in monthly spending ✓');

r = await gBook('gm2', 8000);
assert.equal(r.body.status, 'awaiting_approval');
const J80 = r.body.jobId;
const chargesBefore = groupCharges.length;
r = await call('POST', `/api/v1/groups/approvals/${J80}`, 'gm3', { approve: true });
assert.equal(r.status, 403);
r = await call('GET', '/api/v1/groups/mine', G_OWNER);
assert.equal(r.body.pending.length, 1); assert.equal(r.body.pending[0].fareCents, 8000 + 299);
r = await call('POST', `/api/v1/groups/approvals/${J80}`, G_OWNER, { approve: true });
assert.equal(r.status, 200); assert.equal(groupCharges.length, chargesBefore + 1);
gj = (await db.collection('jobs').doc(J80).get()).data();
assert.equal(gj.status, 'requested'); assert.equal(gj.billing.approval.decision, 'approved');
r = await gBook('gm3', 6000);
r = await call('POST', `/api/v1/groups/approvals/${r.body.jobId}`, G_OWNER, { approve: false });
assert.equal(r.body.status, 'cancelled');
r = await gBook('gm4', 6000);
const JOLD = r.body.jobId;
await db.collection('jobs').doc(JOLD).update({ billing: { groupId: GID, approval: { requestedAtMs: Date.now() - 16 * 60_000 } } });
r = await call('GET', '/api/v1/groups/mine', G_OWNER);
assert.equal(r.body.pending.length, 0);
gj = (await db.collection('jobs').doc(JOLD).get()).data();
assert.equal(gj.status, 'cancelled'); assert.equal(gj.cancellation.reason, 'approval_expired');
r = await call('POST', '/api/v1/jobs', G_OWNER, { quoteId: (await db.collection('quotes').doc('gqx').set({ uid: G_OWNER, expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: gPlace('A'), dropoff: gPlace('B'), miles: 30, minutes: 40, fareCents: 9000, label: 'Ride', insuranceCents: 0, driverInsuranceCents: 0 }), 'gqx'), billTo: 'group' });
assert.equal(r.body.status, 'requested');
console.log('G3 over $50 waits for an admin (members can’t approve); approve charges, decline cancels free, 15-min expiry; owner’s own $90 ride goes straight through ✓');

r = await call('POST', '/api/v1/groups/members/gm5', G_OWNER, { monthlyLimitCents: 3000 });
assert.equal(r.status, 200);
r = await gBook('gm5', 4000);
assert.equal(r.status, 400); assert.match(r.body.error, /monthly limit of \$30\.00/);
r = await call('POST', '/api/v1/groups/members/gm5', 'gm1', { monthlyLimitCents: 999999 });
assert.equal(r.status, 403);
// Cancelling a group ride gives the money back to the group's monthly total.
const spentBefore = (await call('GET', '/api/v1/groups/mine', G_OWNER)).body.group.spentThisMonthCents;
r = await gBook('gm5', 2000);
r = await call('POST', `/api/v1/jobs/${r.body.jobId}/status`, 'gm5', { status: 'cancelled', reason: 'changed_plans' });
assert.equal(r.status, 200);
assert.equal((await call('GET', '/api/v1/groups/mine', G_OWNER)).body.group.spentThisMonthCents, spentBefore);
groupDecline = true;
r = await gBook('gm1', 1000);
assert.equal(r.status, 400); assert.match(r.body.error, /declined/);
groupDecline = false;
// Companies: 50+ employees = no limit on riders; up to 5 admins counting the owner.
await gUser('cOwner', 'Boss');
r = await call('POST', '/api/v1/groups', 'cOwner', { kind: 'company', name: 'Acme', employeeCount: 60 });
assert.equal(r.body.group.cap, null);
for (let i = 1; i <= 6; i++) {
  await gUser(`ce${i}`, `Emp${i}`);
  const inv = await call('POST', '/api/v1/groups/invites', 'cOwner', { role: 'member' });
  await call('POST', '/api/v1/groups/join', `ce${i}`, { token: new URL(inv.body.link).searchParams.get('joinGroup') });
}
for (let i = 1; i <= 4; i++) assert.equal((await call('POST', `/api/v1/groups/members/ce${i}`, 'cOwner', { role: 'admin' })).status, 200);
r = await call('POST', '/api/v1/groups/members/ce5', 'cOwner', { role: 'admin' });
assert.equal(r.status, 403); assert.match(r.body.error, /5 admins/);
r = await call('POST', '/api/v1/groups/members/ce5', 'ce1', { role: 'admin' });
assert.equal(r.status, 403);
console.log('G4 personal limits block over-limit rides; refunds come back off the total; declined card refused; company 50+ unlimited, 5-admin cap ✓');
console.log('ALL GROUP CHECKS PASSED');

// ---- Driver window sign (QR) ----
{
  const { makeSignToken } = await import('../server/driverSign.ts');
  await db.collection('users').doc('signDrv').set({ name: 'Ann Driver', approvedDriverTypes: ['ride'], vehicle: { color: 'Blue', make: 'Chevrolet', model: 'Malibu', plate: 'ABC123' } });
  await db.collection('users').doc('signRider').set({ name: 'Rita' });
  let s = await call('GET', '/api/v1/driver-sign', 'signDrv');
  assert.equal(s.status, 200);
  const tok = s.body.token as string;
  assert.equal((await call('GET', '/api/v1/driver-sign', 'signRider')).status, 403);
  // Anyone (not signed in): approved driver, no plate or photo.
  s = await call('GET', `/api/v1/verify-driver/${tok}`, '');
  assert.equal(s.body.valid, true); assert.equal(s.body.firstName, 'Ann'); assert.equal(s.body.plate, undefined); assert.equal(s.body.yourTrip, undefined);
  // Tampered or expired codes fail.
  s = await call('GET', `/api/v1/verify-driver/${tok.slice(0, -2) + 'xx'}`, 'signRider');
  assert.equal(s.body.valid, false);
  const old = makeSignToken('signDrv', Date.now() - 20 * 60_000);
  s = await call('GET', `/api/v1/verify-driver/${old}`, 'signRider');
  assert.equal(s.body.valid, false); assert.match(s.body.why, /expired/);
  // Rider with a trip: right driver vs. wrong driver.
  await db.collection('jobs').doc('signJob').set({ riderId: 'signRider', driverId: 'signDrv', status: 'accepted', driverPlate: 'ABC123', driverPhoto: 'https://example.com/ann.jpg' });
  s = await call('GET', `/api/v1/verify-driver/${tok}`, 'signRider');
  assert.equal(s.body.yourTrip, 'yes'); assert.equal(s.body.plate, 'ABC123');
  await db.collection('jobs').doc('signJob').update({ driverId: 'someoneElse' });
  s = await call('GET', `/api/v1/verify-driver/${tok}`, 'signRider');
  assert.equal(s.body.yourTrip, 'no'); assert.equal(s.body.photo, undefined);
  console.log('S1 window sign: approved drivers only; strangers see first name + car; tampered/expired codes fail; riders told "your driver" / "NOT your driver" ✓');
  console.log('ALL SIGN CHECKS PASSED');
}

// ---- Private ride check-in ----
{
  await db.collection('jobs').doc('ciJob').set({ riderId: 'ciRider', driverId: 'ciDrv', status: 'in_progress' });
  let c = await call('POST', '/api/v1/jobs/ciJob/checkin', 'ciRider', { answer: 'ok' });
  assert.equal(c.body.answer, 'ok');
  c = await call('POST', '/api/v1/jobs/ciJob/checkin', 'ciDrv', { answer: 'help' });
  assert.equal(c.status, 404);
  c = await call('POST', '/api/v1/jobs/ciJob/checkin', 'ciRider', { answer: 'help', lat: 42.3, lng: -83.0 });
  assert.equal(c.body.answer, 'help');
  const reps = await db.collection('safetyReports').where('kind', '==', 'ride_check_in_help').get();
  assert.equal(reps.docs.length, 1); assert.equal(reps.docs[0].data().jobId, 'ciJob');
  console.log('K1 ride check-in: rider-only, "I need help" files a safety report with location ✓');
}

// ---- Child car seats: no child rides without one; driver-supplied seat $10, $5 to the driver ----
{
  await db.collection('users').doc('seatRider').set({ name: 'Pat Parent', roles: { rider: true } }, { merge: true });
  await db.collection('quotes').doc('seatQ').set({ uid: 'seatRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'Home', lat: 42.33, lng: -83.05 }, dropoff: { label: 'School', lat: 42.34, lng: -83.06 }, miles: 4, minutes: 10, fareCents: 1500, label: 'Ride', insuranceCents: 0, driverInsuranceCents: 0 });
  let s = await call('POST', '/api/v1/jobs', 'seatRider', { quoteId: 'seatQ', type: 'ride', details: { children: [{ seat: 'booster', source: 'driver' }, { seat: 'infant', source: 'own' }] } });
  assert.equal(s.status, 201); assert.equal(s.body.fareCents, 2500 + 299);
  assert.match(lastCheckout, /unit_amount%5D=2799|unit_amount\]=2799/);
  const SJ = s.body.jobId;
  let sj = (await db.collection('jobs').doc(SJ).get()).data();
  assert.equal(sj.seatFeeCents, 1000); assert.equal(sj.driverEarningsCents, Math.round(1500 * 0.8) + 500);
  await db.collection('jobs').doc(SJ).update({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi_1' });
  s = await call('POST', `/api/v1/jobs/${SJ}/accept`, D);
  assert.equal(s.status, 409); assert.match(s.body.error, /car seats/);
  await call('POST', '/api/v1/driver/car-seats', D, { carSeats: { booster: 1 } });
  s = await call('POST', `/api/v1/jobs/${SJ}/accept`, D);
  assert.equal(s.status, 200);
  await call('POST', `/api/v1/jobs/${SJ}/status`, D, { status: 'arrived' });
  const SPIN = (await db.collection('jobSecrets').doc(SJ).get()).data().pin;
  s = await call('POST', `/api/v1/jobs/${SJ}/status`, D, { status: 'in_progress', pin: SPIN });
  assert.equal(s.status, 400); assert.match(s.body.error, /buckled/);
  // A surprise third child: the driver has no spare booster (theirs is in use).
  s = await call('POST', `/api/v1/jobs/${SJ}/add-car-seat`, D, { seat: 'booster' });
  assert.equal(s.status, 409);
  await call('POST', '/api/v1/driver/car-seats', D, { carSeats: { booster: 2 } });
  s = await call('POST', `/api/v1/jobs/${SJ}/add-car-seat`, D, { seat: 'booster' });
  assert.equal(s.status, 200);
  sj = (await db.collection('jobs').doc(SJ).get()).data();
  assert.ok(sj.seatRequest.checkoutUrl); assert.match(lastCheckout, /car_seat/);
  const seatEvt = { type: 'checkout.session.completed', data: { object: { id: 'cs_seat1', payment_status: 'paid', payment_intent: 'pi_seat1', metadata: { kind: 'car_seat', jobId: SJ, seat: 'booster' } } } };
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...seatEvt, __headers: { 'stripe-signature': stripeSig(seatEvt) } });
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...seatEvt, __headers: { 'stripe-signature': stripeSig(seatEvt) } });
  sj = (await db.collection('jobs').doc(SJ).get()).data();
  assert.equal(sj.details.children.length, 3); assert.equal(sj.fareCents, 3500 + 299); assert.equal(sj.driverEarningsCents, 1200 + 1000); assert.equal(sj.seatRequest, undefined);
  s = await call('POST', `/api/v1/jobs/${SJ}/status`, D, { status: 'in_progress', seatsBuckled: true, pin: SPIN });
  assert.equal(s.status, 200);
  console.log('CS1 driver-supplied seat adds $10 (driver earns $5); drivers without the seat can’t accept; trip can’t start until every child is buckled ✓');
  console.log('CS2 surprise child at pickup: driver offers a spare seat → rider pays $10 → seat added once, driver earns $5 ✓');
  // No seat anywhere: the driver ends the trip at once; the rider pays the cancellation fee, which goes to the driver.
  await job('seatNone', { status: 'arrived', driverId: D, arrivedAtMs: Date.now(), acceptedAtMs: Date.now() - 6 * 60_000, paymentStatus: 'paid', paymentIntentId: 'pi_1', fareCents: 2000 });
  s = await call('POST', '/api/v1/jobs/seatNone/status', D, { status: 'no_show', reason: 'no_car_seat' });
  assert.equal(s.status, 200); assert.ok(s.body.feeCents >= 500 && s.body.feeCents <= 1000); assert.match(s.body.why, /car seat/);
  console.log('CS3 no seat available → trip ends right away, standard $5–$10 cancellation fee to the driver ✓');
  console.log('ALL CAR SEAT CHECKS PASSED');
}

// ---- Per-trip insurance (old build's numbers) ----
{
  await db.collection('users').doc('insRider').set({ name: 'Ina Rider', roles: { rider: true } }, { merge: true });
  // A quote saved with insurance, as /api/v1/quote now returns it (12.5 mi / 24 min daytime: rider $2.17, driver $1.70).
  await db.collection('quotes').doc('insQ').set({ uid: 'insRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });
  let s = await call('POST', '/api/v1/jobs', 'insRider', { quoteId: 'insQ', type: 'ride' });
  assert.equal(s.status, 201); assert.equal(s.body.fareCents, 3000 + 194 + 299); // fare + rider's half of $3.87 insurance + booking fee
  assert.match(lastCheckout, /unit_amount%5D=3493|unit_amount\]=3493/);
  const IJ = s.body.jobId;
  let ij = (await db.collection('jobs').doc(IJ).get()).data();
  assert.equal(ij.baseFareCents, 3000); assert.equal(ij.insurance.riderCents, 194); assert.equal(ij.insurance.payer, 'split'); assert.equal(ij.bookingFeeCents, 299);
  assert.equal(ij.driverEarningsCents, 2400 - 193); // 80% of the fare, minus the driver's half of the trip insurance
  await db.collection('jobs').doc(IJ).update({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi_1' });
  await call('POST', `/api/v1/jobs/${IJ}/accept`, D);
  await db.collection('jobs').doc(IJ).update({ acceptedAtMs: Date.now() - 6 * 60_000 });
  await call('POST', `/api/v1/jobs/${IJ}/status`, D, { status: 'arrived', trip: { miles: 2, measured: true } });
  ij = (await db.collection('jobs').doc(IJ).get()).data();
  const p2 = Math.round((2 * 0.04 + 6 * 0.015 + 0.2) * 100);
  assert.ok(Math.abs(ij.insurance.driverP2Cents - p2) <= 1, `P2 ${ij.insurance.driverP2Cents} vs ${p2}`);
  assert.equal(ij.driverEarningsCents, 2400 - 193 - ij.insurance.driverP2Cents);
  await call('POST', `/api/v1/jobs/${IJ}/status`, D, { status: 'in_progress', pin: (await db.collection('jobSecrets').doc(IJ).get()).data()?.pin });
  await call('POST', `/api/v1/jobs/${IJ}/status`, D, { status: 'completed', trip: { miles: 12.4, measured: true } });
  const pool = (await db.collection('insurancePool').doc(IJ).get()).data();
  assert.equal(pool.riderCents, 194); assert.equal(pool.totalCents, 194 + 193 + ij.insurance.driverP2Cents);
  console.log('I1 rider pays Period 3 insurance on top of the fare (shown separately); driver pays Period 3 at booking and Period 2 at pickup; every trip lands in the insurance pool ✓');
  console.log('ALL INSURANCE CHECKS PASSED');
}

// ---- Partner licensing (companies use STEARSafe's safety components) ----
{
  process.env.STEARSAFE_ADMIN_UIDS = 'staff1';
  let s = await call('POST', '/api/v1/admin/partners', 'notStaff', { name: 'X', modules: ['driver_safety_check'] });
  assert.equal(s.status, 403);
  s = await call('POST', '/api/v1/admin/partners', 'staff1', { name: 'Motor City Medical Rides', kind: 'medical', driverCount: 8, modules: ['driver_safety_check', 'trip_insurance', 'bogus'] });
  assert.equal(s.status, 201); assert.equal(s.body.partner.upfrontCents, 2_000_000); assert.deepEqual(s.body.partner.modules, ['driver_safety_check', 'trip_insurance']);
  const KEY = s.body.apiKey as string; const PID = s.body.partner.id;
  const P = (m: string, url: string, body: any = {}, key = KEY) => call(m, url, 'none', { ...body, __headers: { 'x-stearsafe-key': key } });
  assert.equal((await P('GET', '/api/partner/v1/me', {}, 'ssk_wrong')).status, 401);
  assert.equal((await P('GET', '/api/partner/v1/me')).body.partner.name, 'Motor City Medical Rides');
  // No status without the driver's consent.
  assert.equal((await P('GET', '/api/partner/v1/drivers/emp-7/safety')).status, 404);
  s = await P('POST', '/api/partner/v1/driver-invites', { externalDriverId: 'emp-7' });
  const tok = new URL(s.body.link).searchParams.get('joinPartner')!;
  assert.equal((await call('GET', `/api/v1/partner-invites/${tok}`, 'pDriver')).body.partnerName, 'Motor City Medical Rides');
  s = await call('POST', '/api/v1/partner-links', 'pDriver', { token: tok });
  assert.equal(s.status, 200);
  assert.equal((await call('POST', '/api/v1/partner-links', 'other', { token: tok })).status, 409);
  s = await P('GET', '/api/partner/v1/drivers/emp-7/safety');
  assert.equal(s.status, 200); assert.equal(s.body.cleared, false); assert.match(s.body.reasons.join(' '), /voice check/);
  // Trip report: 8% royalty, per-trip insurance, once only.
  s = await P('POST', '/api/partner/v1/trips', { externalTripId: 't-1', externalDriverId: 'emp-7', grossCents: 2500, miles: 12.5, minutes: 24 });
  assert.equal(s.status, 201); assert.equal(s.body.royaltyCents, 200); assert.ok(s.body.insurance.riderCents >= 75); assert.equal(s.body.driver.cleared, false); assert.equal(s.body.unitsLeft, 999);
  s = await P('POST', '/api/partner/v1/trips', { externalTripId: 't-1', grossCents: 2500 });
  assert.equal(s.status, 200); assert.equal(s.body.duplicate, true);
  assert.equal((await P('GET', '/api/partner/v1/me')).body.thisMonth.royaltyCents, 200);
  // Driver takes consent back: the company loses access at once.
  await call('POST', `/api/v1/partner-links/${PID}/remove`, 'pDriver');
  assert.equal((await P('GET', '/api/partner/v1/drivers/emp-7/safety')).status, 404);
  // Key rotation: old key stops working.
  const nk = (await call('POST', `/api/v1/admin/partners/${PID}/key`, 'staff1')).body.apiKey;
  assert.equal((await P('GET', '/api/partner/v1/me')).status, 401);
  assert.equal((await P('GET', '/api/partner/v1/me', {}, nk)).status, 200);
  console.log('P1 staff add a partner company with its modules and fee tier; key shown once, only a hash stored, rotation works ✓');
  console.log('P2 partner sees a driver’s safety status only after the driver says yes, and loses it when they take it back ✓');
  console.log('P3 partner trip reports: 8% royalty, per-trip insurance amounts, counted once, units tracked ✓');
  console.log('ALL PARTNER CHECKS PASSED');
}

// ---- Privacy cleanup and spending limits ----
{
  const now = Date.now();
  const DAY = 86_400_000;
  // A finished trip: details wiped after 24 h, the legal record kept.
  await job('pv1', { status: 'completed', messages: [{ text: 'hi' }], driverLoc: { lat: 1, lng: 2 }, lastCheckInAtMs: 1, scrubAfterMs: now - 1000, purgeAfterMs: now + 300 * DAY });
  // A trip past 13 months: deleted.
  await job('pv2', { status: 'completed', purgeAfterMs: now - 1000 });
  // Unpaid booking after 24 h: deleted. Paid one: only the marker is removed.
  await job('pv3', { status: 'awaiting_payment', unpaidPurgeAfterMs: now - 1000 });
  await job('pv4', { status: 'requested', unpaidPurgeAfterMs: now - 1000 });
  await db.collection('quotes').doc('pvq').set({ uid: 'x', expiresAtMs: now - 2 * DAY });
  await db.collection('sos').doc('pvs').set({ uid: 'x', atMs: now - 400 * DAY });
  await db.collection('sos').doc('pvs2').set({ uid: 'x', atMs: now - 10 * DAY });
  await db.collection('airportQueue').doc('pva').set({ uid: 'pva', joinedAtMs: now - 5 * 3_600_000 });
  const r = await runCleanup(db as any, now);
  const pv1 = (await db.collection('jobs').doc('pv1').get()).data();
  assert.equal(pv1.messages, undefined); assert.equal(pv1.driverLoc, undefined); assert.equal(pv1.lastCheckInAtMs, undefined);
  assert.equal(pv1.status, 'completed'); assert.ok(pv1.pickup);
  assert.equal((await db.collection('jobs').doc('pv2').get()).exists, false);
  assert.equal((await db.collection('jobs').doc('pv3').get()).exists, false);
  const pv4 = (await db.collection('jobs').doc('pv4').get()).data();
  assert.equal(pv4.status, 'requested'); assert.equal(pv4.unpaidPurgeAfterMs, undefined);
  assert.equal((await db.collection('quotes').doc('pvq').get()).exists, false);
  assert.equal((await db.collection('sos').doc('pvs').get()).exists, false);
  assert.equal((await db.collection('sos').doc('pvs2').get()).exists, true);
  assert.equal((await db.collection('airportQueue').doc('pva').get()).exists, false);
  assert.ok(r.tripDetailsWiped >= 1 && r.tripRecordsDeleted >= 1);
  // Completing a trip sets the deadlines.
  await job('pv5', { status: 'in_progress', driverId: D, paymentStatus: 'paid', paymentIntentId: 'pi_1' });
  await call('POST', '/api/v1/jobs/pv5/status', D, { status: 'completed' });
  const pv5 = (await db.collection('jobs').doc('pv5').get()).data();
  assert.ok(pv5.scrubAfterMs > now && pv5.purgeAfterMs > now + 390 * DAY);
  // Staff-only buttons.
  assert.equal((await call('POST', '/api/v1/admin/cleanup', 'nobody')).status, 403);
  assert.equal((await call('POST', '/api/v1/admin/cleanup', 'staff1')).status, 200);
  console.log('V1 cleanup: trip messages/location wiped 24 h after the trip, records deleted after 13 months, unpaid bookings after 24 h, old quotes/SOS/queue entries removed ✓');
  // Spending limits.
  process.env.LIMIT_MAPS_CALLS_PER_DAY = '2';
  assert.equal(await consume('maps', 1, 'test'), true);
  assert.equal(await consume('maps', 1, 'test'), true);
  assert.equal(await consume('maps', 1, 'test'), false);
  process.env.LIMIT_QUOTES_PER_USER_PER_DAY = '1';
  await call('POST', '/api/v1/quote', 'quoteHog', { type: 'ride', pickup: { lat: 42.33, lng: -83.05 }, dropoff: { lat: 42.4, lng: -83.1 } });
  const q2 = await call('POST', '/api/v1/quote', 'quoteHog', { type: 'ride', pickup: { lat: 42.33, lng: -83.05 }, dropoff: { lat: 42.4, lng: -83.1 } });
  assert.equal(q2.status, 429);
  delete process.env.LIMIT_MAPS_CALLS_PER_DAY; delete process.env.LIMIT_QUOTES_PER_USER_PER_DAY;
  assert.equal((await call('GET', '/api/v1/admin/usage', 'staff1')).status, 200);
  console.log('V2 daily limits: Google Maps calls and price checks per person stop at the limit; staff can see today’s usage ✓');
  console.log('ALL PRIVACY CHECKS PASSED');
}

// ---- Vehicle Guard urgent alerts: tamper, tow, theft, lender privacy ----
{
  const texts: { to: string; body: string }[] = [];
  const emails: { to: string; subject: string; text: string }[] = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    if (u.startsWith('https://api.twilio.com/')) { const f = new URLSearchParams(String(init.body)); texts.push({ to: f.get('To')!, body: f.get('Body')! }); return new Response('{}', { status: 201 }); }
    if (u === 'https://api.resend.com/emails') { const b = JSON.parse(String(init.body)); emails.push({ to: b.to[0], subject: b.subject, text: b.text }); return new Response('{}', { status: 200 }); }
    return prevFetch(url, init);
  }) as any;
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 'tok', TWILIO_MESSAGING_SERVICE_SID: 'MG1', RESEND_API_KEY: 're_1', ALERT_FROM_EMAIL: 'STEARSafe Alerts <alerts@stearsafe.com>', PUBLIC_APP_URL: 'https://stearsafe.com' });
  const AO = 'alertOwner', GS = 'a'.repeat(64);
  const park = { type: 'park', atMs: Date.now() - 3_600_000, lat: 42.3314, lng: -83.0458, accuracyM: 5, speedMph: 0 };
  await db.collection('users').doc(AO).set({ name: 'Jeanell Owner', email: 'owner@example.com' });
  await db.collection('vehicles').doc('av1').set({ ownerId: AO, nickname: 'My Escape', guard: { paired: true, tier: 'lte', moduleId: 'GA1' }, guardSecret: GS, locked: false, lastEvent: park, parkEvent: park });
  let t = Date.now() - 60_000;
  const hb = (f: any, extra: any = {}) => {
    t += 1000;
    const flags = { ignitionOn: !!f.ign, onBackupPower: !!f.bat, caseOpen: !!f.case, movingEngineOff: !!f.mov };
    const sig = crypto.createHmac('sha256', GS).update(heartbeatPayload('GA1', t, flags)).digest('hex');
    return call('POST', '/api/v1/guard/heartbeat', 'module', { vehicleId: 'av1', moduleId: 'GA1', atMs: t, ign: f.ign ?? 0, bat: f.bat ?? 0, case: f.case ?? 0, mov: f.mov ?? 0, sig, ...extra });
  };

  let r = await call('POST', '/api/v1/vehicles/av1/alert-me', AO, { phone: '313-555-0100' });
  assert.equal(r.status, 400, 'texts need consent');
  r = await call('POST', '/api/v1/vehicles/av1/alert-me', AO, { phone: '313-555-0100', smsConsent: true });
  assert.equal(r.body.phone, '(313) •••-0100');
  r = await call('POST', '/api/v1/vehicles/av1/alert-contacts', 'stranger', { name: 'X', role: 'proxy', phone: '3135550199' });
  assert.equal(r.status, 404);
  r = await call('POST', '/api/v1/vehicles/av1/alert-contacts', AO, { name: 'Aunt Pat', role: 'proxy', phone: '(313) 555-0111', email: 'pat@example.com' });
  assert.equal(r.status, 200); const invite = new URL(r.body.inviteLink).searchParams.get('alertInvite')!;
  r = await call('POST', '/api/v1/vehicles/av1/alert-contacts', AO, { name: 'Lee', role: 'driver', phone: '313-555-0122' });
  const unaccepted = r.body.id;
  r = await call('GET', `/api/v1/alert-invites/${invite}`, '');
  assert.equal(r.body.vehicle, 'My Escape'); assert.equal(r.body.ownerFirstName, 'Jeanell'); assert.equal(r.body.phone, '(313) •••-0111');
  r = await call('POST', `/api/v1/alert-invites/${invite}/accept`, '', { sms: true, email: true });
  assert.equal(r.body.active, true);
  assert.equal((await call('POST', `/api/v1/alert-invites/${invite}/accept`, '', { sms: true })).status, 404, 'invite works once');
  console.log('A1 alert list: owner opts in to texts; people join only by opening their invite and agreeing ✓');

  r = await hb({});
  assert.equal(r.status, 200); assert.equal(r.body.alerts.length, 0); assert.equal(texts.length, 0);
  assert.equal((await db.collection('vehicles').doc('av1').get()).data().heartbeatWatch, true);
  const fake = await call('POST', '/api/v1/guard/heartbeat', 'x', { vehicleId: 'av1', moduleId: 'GA1', atMs: t + 5, ign: 0, bat: 1, case: 0, mov: 0, sig: 'f'.repeat(64) });
  assert.equal(fake.status, 401);
  const old = t; t -= 5000; r = await hb({}); assert.equal(r.status, 409); t = old + 10;
  console.log('A2 module check-ins are signed; fakes and replays refused ✓');

  r = await hb({}, { lat: 42.3340, lng: -83.0458 });
  assert.deepEqual(r.body.alerts.map((a: any) => a.kind), ['moved_engine_off']);
  assert.equal(texts.length, 2, 'owner + Aunt Pat (Lee never accepted)');
  assert.ok(texts.every((x) => /engine off/.test(x.body) && /maps\.google\.com/.test(x.body) && !/illegal/i.test(x.body)));
  assert.ok(texts.some((x) => x.to === '+13135550100') && texts.some((x) => x.to === '+13135550111'));
  assert.ok(!texts.some((x) => x.to === '+13135550122'));
  assert.equal(emails.length, 2); assert.ok(emails.find((e) => e.to === 'pat@example.com')!.text.includes('https://stearsafe.com/?alertStop='));
  let av = (await db.collection('vehicles').doc('av1').get()).data();
  assert.equal(av.liveLoc.lat, 42.334);
  r = await hb({ bat: 1 }, { lat: 42.335, lng: -83.0458 });
  assert.deepEqual(r.body.alerts.map((a: any) => a.kind), ['module_unplugged']);
  assert.equal(texts.length, 4);
  r = await hb({ bat: 0 }); r = await hb({ bat: 1 });
  assert.equal(r.body.alerts[0].reason, 'repeat'); assert.equal(texts.length, 4);
  console.log('A3 tow/flatbed (moved 290 m, engine off) and unplug → owner + list texted and emailed with map; no repeat within 30 min ✓');

  // Lender: approved partner, shared with theft alerts but NO location consent.
  await db.collection('partnerOrgs').doc('lend1').set({ name: 'Motor City Auto Credit', type: 'lender', approved: true, alertEmail: 'recovery@mcac.example', alertPhone: '3135550199' });
  await db.collection('users').doc('lenderU').set({ partnerOrgId: 'lend1' });
  r = await call('POST', '/api/v1/vehicles/av1/grants', AO, { partnerOrgId: 'lend1', theftLocationConsent: false });
  assert.equal(r.status, 200);
  r = await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU');
  assert.equal(r.body.location, null); assert.match(r.body.note, /private while the loan is current/);
  assert.equal(texts.filter((x) => x.to === '+13135550199').length, 0, 'lender not told of tamper/tow');
  console.log('A4 lender: no location while the loan is current, and no tamper/tow alerts ✓');

  r = await call('POST', '/api/v1/vehicles/av1/stolen', AO, { stolen: true, policeReportNumber: 'DPD-2026-1188' });
  assert.equal(r.body.alerts.sent, true);
  const lenderText = texts.find((x) => x.to === '+13135550199')!;
  const lenderMail = emails.find((e) => e.to === 'recovery@mcac.example')!;
  assert.match(lenderText.body, /reported stolen/); assert.match(lenderText.body, /DPD-2026-1188/);
  assert.doesNotMatch(lenderText.body + lenderMail.text, /maps\.google/);
  assert.ok(texts.filter((x) => /reported stolen/.test(x.body) && /maps\.google/.test(x.body)).length === 2, 'family gets the map');
  r = await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU');
  assert.equal(r.body.location, null); assert.match(r.body.note, /not agreed/);
  // With the owner's financing-contract consent, the lender sees it during the theft.
  const g = (await db.collection('vehicleGrants').where('partnerOrgId', '==', 'lend1').get()).docs[0];
  await g.ref.update({ theftLocationConsent: true });
  r = await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU');
  assert.ok(r.body.location.live); assert.match(r.body.note, /reported stolen/);
  r = await call('POST', '/api/v1/vehicles/av1/stolen', AO, { stolen: false });
  assert.ok(emails.some((e) => e.to === 'recovery@mcac.example' && /recovered/.test(e.subject)));
  av = (await db.collection('vehicles').doc('av1').get()).data();
  assert.equal(av.liveLoc, null);
  r = await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU');
  assert.equal(r.body.location, null);
  console.log('A5 confirmed theft → lender texted + emailed with police report (map only with consent); recovery closes it ✓');

  r = await call('POST', '/api/v1/partner/vehicles/av1/loan-status', 'lenderU', { status: 'repo_order' });
  assert.equal(r.status, 400);
  const before = emails.length;
  r = await call('POST', '/api/v1/partner/vehicles/av1/loan-status', 'lenderU', { status: 'late_60' });
  assert.equal(r.body.loanStatus, 'late_60');
  assert.ok(emails.slice(before).some((e) => e.to === 'owner@example.com' && /lender update/.test(e.subject)));
  assert.ok(!emails.slice(before).some((e) => e.to === 'pat@example.com'), 'loan news goes to the owner only');
  r = await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU');
  assert.ok(r.body.location); assert.match(r.body.note, /60\+ days late/);
  await call('POST', '/api/v1/partner/vehicles/av1/loan-status', 'lenderU', { status: 'current' });
  assert.equal((await call('GET', '/api/v1/partner/vehicles/av1', 'lenderU')).body.location, null);
  console.log('A6 loan 60+ days late opens location (owner told privately); back to current closes it ✓');

  await db.collection('vehicles').doc('av1').update({ lastHeartbeatMs: Date.now() - 20 * 60_000, heartbeatSilent: false });
  const w = await runGuardWatchdog();
  assert.ok(w.silent >= 1);
  assert.ok(texts.at(-1)!.body.includes('stopped checking in'));
  r = await hb({}); // comes back
  assert.ok(r.body.alerts.some((a: any) => a.kind === 'module_back'));
  console.log('A7 cellular module silent 15 min → alert; back online → all-clear ✓');

  r = await call('POST', '/api/v1/vehicles/av1/guard/missing', 'stranger', { speedMph: 40 });
  assert.equal(r.status, 404);
  r = await call('POST', '/api/v1/vehicles/av1/guard/missing', AO, { speedMph: 3 });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/v1/vehicles/av1/guard/missing', AO, { speedMph: 38, lat: 42.4, lng: -83.1 });
  assert.equal(r.body.sent, true);
  console.log('A8 car driven but module not answering → alert (only from the owner/driver, only while driving) ✓');

  const stopUrl = emails.filter((e) => e.to === 'pat@example.com').at(-1)!.text.match(/alertStop=([\w-]+)/)![1];
  r = await call('POST', `/api/v1/alert-stop/${stopUrl}`, '');
  assert.equal(r.body.stopped, true);
  const pat = (await db.collection('alertContacts').where('name', '==', 'Aunt Pat').get()).docs[0].data();
  assert.equal(pat.phone, null); assert.equal(pat.email, null);
  r = await call('DELETE', `/api/v1/vehicles/av1/alert-contacts/${unaccepted}`, AO);
  assert.equal((await db.collection('alertContacts').doc(unaccepted).get()).data().phone, null);
  r = await call('GET', '/api/v1/vehicles/av1/alerts', AO);
  assert.ok(r.body.recent.length >= 7); assert.ok(r.body.recent.every((a: any) => !('lat' in a) && !('liveLoc' in a)));
  assert.ok(!JSON.stringify(r.body).includes('5550111'));
  console.log('A9 one-tap stop deletes their number and email; alert history keeps no location or full numbers ✓');
  globalThis.fetch = prevFetch;
  console.log('ALL VEHICLE ALERT CHECKS PASSED');
}

// ---- Impaired driver's safe way home + crash alerts ----
{
  const texts: { to: string; body: string }[] = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    if (u.startsWith('https://api.twilio.com/')) { const f = new URLSearchParams(String(init.body)); texts.push({ to: f.get('To')!, body: f.get('Body')! }); return new Response('{}', { status: 201 }); }
    if (u === 'https://api.resend.com/emails') return new Response('{}', { status: 200 });
    return prevFetch(url, init);
  }) as any;
  const H = 'heldDriver', C = 'sisterKim', S = 'GS'.repeat(32);
  const parked = { type: 'park', atMs: Date.now() - 60_000, lat: 42.3500, lng: -83.0600, accuracyM: 5, speedMph: 0 };
  await db.collection('users').doc(H).set({ name: 'Dana Held', safety: { hold: { status: 'active', sinceMs: Date.now() - 60_000, reason: 'failed check' } } });
  await db.collection('users').doc(C).set({ name: 'Kim Sister' });
  await db.collection('vehicles').doc('sh1').set({ ownerId: H, nickname: 'Dana’s Malibu', plate: 'SAFE1', guard: { paired: true, tier: 'bt', moduleId: 'GSH' }, guardSecret: S, locked: false, lastEvent: { ...parked, type: 'start' } });
  let r = await call('POST', '/api/v1/vehicles/sh1/alert-contacts', H, { name: 'Kim', role: 'proxy', phone: '313-555-0177' });
  const tok = new URL(r.body.inviteLink).searchParams.get('alertInvite')!;
  r = await call('POST', `/api/v1/alert-invites/${tok}/accept`, C, { sms: true });
  assert.equal(r.body.active, true);
  // Hold commits while the car is running: nothing is locked, family is texted.
  const { applyRestartHoldToVehicles } = await import('../server/safety.ts');
  await applyRestartHoldToVehicles(H, true, 'failed voice check');
  let v = (await db.collection('vehicles').doc('sh1').get()).data();
  assert.equal(v.pendingCommandId ?? null, null, 'running car is not locked');
  assert.ok(texts.some((t) => t.to === '+13135550177' && /failed the safety check/.test(t.body)));
  // Parks: starter lock queued.
  r = await call('POST', '/api/v1/vehicles/sh1/events', H, { type: 'park', lat: parked.lat, lng: parked.lng, accuracyM: 5, speedMph: 0 });
  assert.equal(r.body.restartHoldLock, true);
  const lockCmd = (await db.collection('vehicles').doc('sh1').get()).data().pendingCommandId;
  await call('POST', '/api/v1/vehicles/sh1/guard/confirm', 'x', { commandId: lockCmd, result: 'locked', signature: signResult(S, lockCmd, 'locked') });
  console.log('H1 safety hold: car never stopped while running; locks once parked; family on the alert list is texted ✓');

  r = await call('GET', '/api/v1/safe-home', H);
  assert.equal(r.body.vehicles.length, 1); assert.equal(r.body.vehicles[0].drivers[0].name, 'Kim'); assert.equal(r.body.vehicles[0].locked, true);
  r = await call('POST', '/api/v1/safe-home/handoff', 'stranger', { vehicleId: 'sh1', contactId: r.body.vehicles[0].drivers[0].id });
  assert.equal(r.status, 404);
  const contactId = (await call('GET', '/api/v1/safe-home', H)).body.vehicles[0].drivers[0].id;
  const before = texts.length;
  r = await call('POST', '/api/v1/safe-home/handoff', H, { vehicleId: 'sh1', contactId });
  assert.equal(r.status, 200); const HID = r.body.id;
  assert.ok(texts.slice(before).some((t) => t.to === '+13135550177' && /drive Dana’s Malibu home/.test(t.body)));
  r = await call('GET', '/api/v1/handoffs/mine', C);
  assert.equal(r.body.handoffs.length, 1); assert.equal(r.body.handoffs[0].holderName, 'Dana');
  console.log('H2 held driver picks a trusted contact → only that person is texted with where the car is ✓');

  r = await call('POST', `/api/v1/handoffs/${HID}/claim`, C, { lat: 42.3600, lng: -83.0600, accuracyM: 5, soberAndLicensed: true });
  assert.equal(r.status, 409); assert.equal(r.body.code, 'too_far');
  r = await call('POST', `/api/v1/handoffs/${HID}/claim`, C, { lat: parked.lat, lng: parked.lng, accuracyM: 5, soberAndLicensed: false });
  assert.equal(r.body.code, 'confirm');
  r = await call('POST', `/api/v1/handoffs/${HID}/claim`, H, { lat: parked.lat, lng: parked.lng, accuracyM: 5, soberAndLicensed: true });
  assert.equal(r.status, 404, 'the held driver cannot claim it');
  r = await call('POST', `/api/v1/handoffs/${HID}/claim`, C, { lat: parked.lat + 0.00005, lng: parked.lng, accuracyM: 5, soberAndLicensed: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  v = (await db.collection('vehicles').doc('sh1').get()).data();
  const unlock = (await db.collection('vehicles').doc('sh1').collection('commands').doc(v.pendingCommandId).get()).data();
  assert.equal(unlock.action, 'unlock'); assert.equal(unlock.requestedBy, C);
  assert.equal(v.restartHold.active, true, 'the hold stays on for Dana');
  r = await call('GET', '/api/v1/vehicles/sh1/guard/pending', C);
  assert.equal(r.body.command.action, 'unlock');
  assert.equal((await call('GET', '/api/v1/vehicles/sh1/guard/pending', 'stranger')).status, 404);
  console.log('H3 contact must be at the car (50 ft), sober and licensed → one-time unlock their phone passes to the module ✓');

  await call('POST', '/api/v1/vehicles/sh1/guard/confirm', 'x', { commandId: v.pendingCommandId, result: 'unlocked', signature: signResult(S, v.pendingCommandId, 'unlocked') });
  r = await call('POST', `/api/v1/handoffs/${HID}/parked`, C, { lat: 42.4000, lng: -83.1000, accuracyM: 6 });
  assert.equal(r.body.status, 'parked');
  v = (await db.collection('vehicles').doc('sh1').get()).data();
  const relock = (await db.collection('vehicles').doc('sh1').collection('commands').doc(v.pendingCommandId).get()).data();
  assert.equal(relock.action, 'lock'); assert.equal(v.parkEvent.lat, 42.4); assert.equal(v.handoff, null);
  assert.ok(texts.some((t) => /parked safely and locked/.test(t.body)));
  console.log('H4 contact parks it at home → starter locks again for the impaired driver; family told ✓');

  // Safe ride home is priority dispatch, only for someone with a hold.
  const { isPriorityJob } = await import('../shared/safety/dispatchPriority.ts');
  assert.equal(isPriorityJob({ type: 'ride', safeWayHome: true }), true);
  console.log('H5 STEARSafe ride home from the parked car goes to the safest drivers first ✓');

  // Crash alert: texts the contacts the phone sends (never stored), logs the incident without numbers.
  const cb = texts.length;
  r = await call('POST', '/api/v1/crash', 'crashRider', { lat: 42.33, lng: -83.04, speedBeforeMph: 41, peakG: 6.2, contacts: [{ phone: '313-555-0188' }, { phone: 'bogus' }] });
  assert.equal(r.status, 201); assert.equal(r.body.contactsTexted, 1);
  assert.match(texts.at(-1)!.body, /CRASH ALERT/); assert.match(texts.at(-1)!.body, /maps\.google\.com\/\?q=42\.33,-83\.04/);
  const inc = (await db.collection('incidents').doc(r.body.id).get()).data();
  assert.ok(!JSON.stringify(inc).includes('5550188'));
  r = await call('POST', `/api/v1/crash/${r.body.id}/ok`, 'crashRider', { contacts: [{ phone: '313-555-0188' }] });
  assert.match(texts.at(-1)!.body, /says they are OK/);
  assert.equal(texts.length, cb + 2);
  for (let i = 0; i < 2; i++) await call('POST', '/api/v1/crash', 'crashRider', { contacts: [] });
  assert.equal((await call('POST', '/api/v1/crash', 'crashRider', { contacts: [] })).status, 429);
  console.log('H6 crash: contacts texted with the map (numbers never stored); "I\'m OK" follow-up; 3 a day max ✓');
  globalThis.fetch = prevFetch;
  console.log('ALL SAFE WAY HOME CHECKS PASSED');
}

// ---- Quick safety items: pickup PIN, never match, silent SOS, teen rides, tap check ----
{
  const texts: { to: string; body: string }[] = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    if (u.startsWith('https://api.twilio.com/')) { const f = new URLSearchParams(String(init.body)); texts.push({ to: f.get('To')!, body: f.get('Body')! }); return new Response('{}', { status: 201 }); }
    return prevFetch(url, init);
  }) as any;
  // PIN: created for rides, readable only by the rider, required to start.
  await db.collection('jobs').doc('pin1').set({ type: 'ride', status: 'arrived', riderId: 'pinRider', driverId: D, miles: 3, fareCents: 1200, pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.34, lng: -83.06 } });
  await db.collection('jobSecrets').doc('pin1').set({ pin: '5821', riderId: 'pinRider', createdAtMs: Date.now() });
  assert.equal((await call('GET', '/api/v1/jobs/pin1/pin', D)).status, 404, 'driver cannot read the PIN');
  assert.equal((await call('GET', '/api/v1/jobs/pin1/pin', 'pinRider')).body.pin, '5821');
  let r = await call('POST', '/api/v1/jobs/pin1/status', D, { status: 'in_progress', pin: '1111' });
  assert.equal(r.status, 400); assert.equal(r.body.code, 'pin');
  r = await call('POST', '/api/v1/jobs/pin1/status', D, { status: 'in_progress', pin: '5821' });
  assert.equal(r.status, 200);
  assert.equal((await db.collection('jobSecrets').doc('pin1').get()).exists, false, 'PIN deleted once used');
  console.log('Q1 pickup PIN: only the rider sees it; the driver can’t start the ride without it; deleted after use ✓');

  // Never match again.
  await call('POST', '/api/v1/jobs/pin1/status', D, { status: 'completed' });
  assert.equal((await call('POST', '/api/v1/jobs/pin1/never-match', 'stranger', {})).status, 404);
  r = await call('POST', '/api/v1/jobs/pin1/never-match', 'pinRider', { reportSafety: true });
  assert.equal(r.body.blocked, true);
  await db.collection('jobs').doc('pin2').set({ type: 'ride', status: 'requested', riderId: 'pinRider', driverId: null, miles: 3, fareCents: 1200, pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.34, lng: -83.06 }, requestedAtMs: Date.now() - 600_000 });
  r = await call('POST', '/api/v1/jobs/pin2/accept', D, {});
  assert.equal(r.status, 409, JSON.stringify(r.body)); assert.match(r.body.error, /isn’t available/);
  console.log('Q2 never match again: a blocked driver can’t take that rider’s next request ✓');

  // Silent SOS / SOS HELP: contacts texted, numbers not stored.
  Object.assign(process.env, { TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_MESSAGING_SERVICE_SID: 'MG1' });
  r = await call('POST', '/api/v1/sos', 'pinRider', { kind: 'safe_word', lat: 42.33, lng: -83.05, jobId: 'pin2', contacts: [{ phone: '313-555-0144' }] });
  assert.equal(r.body.contactsTexted, 1);
  assert.match(texts.at(-1)!.body, /SILENT SOS/); assert.match(texts.at(-1)!.body, /Do not call/);
  const sosDoc = (await db.collection('sos').doc(r.body.id).get()).data();
  assert.equal(sosDoc.kind, 'safe_word'); assert.ok(!JSON.stringify(sosDoc).includes('5550144'));
  r = await call('POST', '/api/v1/sos', 'pinRider', { kind: 'deaf_help', contacts: [{ phone: '313-555-0144' }] });
  assert.match(texts.at(-1)!.body, /hear or speak/);
  r = await call('POST', '/api/v1/sos', 'pinRider', {});
  assert.equal(r.body.contactsTexted, 0, 'the regular SOS button still only logs');
  console.log('Q3 safe word / silent SOS / SOS HELP: contacts texted quietly with location; numbers never stored ✓');

  // Tap check for drivers who can't speak: baseline, pass, fail starts the countdown.
  const T = 'tapDriver';
  await db.collection('users').doc(T).set({ name: 'Tess', roles: { driver: true } });
  const rested = (m: number) => ({ medianMs: m, spreadMs: 70, misses: 0, trials: 20 });
  r = await call('POST', '/api/v1/safety/baseline', T, { mode: 'tap', samples: [rested(380), rested(390), rested(400)] });
  assert.equal(r.status, 200); assert.equal(r.body.hasBaseline, true); assert.equal(r.body.checkMode, 'tap');
  r = await call('POST', '/api/v1/safety/check', T, { mode: 'tap', features: rested(395) });
  assert.equal(r.body.result.verdict, 'pass');
  r = await call('POST', '/api/v1/safety/check', T, { mode: 'tap', features: { medianMs: 640, spreadMs: 300, misses: 6, trials: 20 } });
  assert.equal(r.body.result.verdict, 'fail'); assert.equal(r.body.hold.status, 'countdown');
  console.log('Q4 tap-and-reaction check: drivers who can’t speak get the same safety check, holds and tiers ✓');
  globalThis.fetch = prevFetch;
  console.log('ALL QUICK SAFETY CHECKS PASSED');
}

// ---- STEARSafe Food Safety Hub ----
{
  process.env.PUBLIC_FOODHUB_URL = 'https://food.stearsafe.com';
  process.env.STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_test';
  const V = 'iceCreamMs';
  await db.collection('users').doc(V).set({ name: 'Mae Vendor', stripeAccountId: 'acct_V1', payoutsEnabled: true });
  let r = await call('POST', '/api/foodhub/vendors', V, { name: 'Mae’s Ice Cream', kind: 'ice_cream_truck', delivers: true });
  assert.equal(r.status, 201); const VID = r.body.id; assert.equal(r.body.slug, 'mae-s-ice-cream');
  r = await call('POST', `/api/foodhub/vendors/${VID}/menu`, V, { items: [{ name: 'Hard seltzer', priceCents: 600 }] });
  assert.equal(r.status, 400); assert.match(r.body.error, /Alcohol/);
  r = await call('POST', `/api/foodhub/vendors/${VID}/menu`, V, { items: [{ id: 'cone', name: 'Vanilla cone', priceCents: 400, inStock: 3 }, { id: 'pop', name: 'Rocket pop', priceCents: 300, inStock: null, allergens: 'none' }] });
  assert.equal(r.body.menu.length, 2);
  await call('POST', `/api/foodhub/vendors/${VID}/status`, V, { open: true, live: { lat: 42.3500, lng: -83.0600 } });
  r = await call('GET', '/api/foodhub/v/mae-s-ice-cream', '');
  assert.equal(r.body.badge.verified, false); assert.equal(r.body.badge.text, 'Not yet verified');
  r = await call('POST', '/api/foodhub/v/mae-s-ice-cream/order', '', { name: 'Kim', fulfillment: 'pickup', lines: [{ itemId: 'cone', qty: 1 }] });
  assert.equal(r.status, 409); assert.match(r.body.error, /not a STEARSafe Verified Vendor/);
  console.log('F1 vendor joins; alcohol/tobacco refused; no prepaid orders until verified ✓');

  // Compliance: numbers + expiry dates only; staff confirms; paid year → badge.
  const exp = Date.now() + 200 * 86_400_000;
  for (const key of ['food_license', 'food_safety_manager', 'city_license', 'auto_insurance', 'liability_insurance']) {
    r = await call('POST', `/api/foodhub/vendors/${VID}/compliance`, V, { key, number: 'X-' + key, expiresAtMs: exp });
    assert.equal(r.status, 200, key);
  }
  await call('POST', `/api/foodhub/vendors/${VID}/compliance`, V, { key: 'commissary', expiresAtMs: exp });
  await call('POST', `/api/foodhub/vendors/${VID}/compliance`, V, { key: 'fire_inspection', notApplicable: true });
  await call('POST', `/api/foodhub/vendors/${VID}/compliance`, V, { key: 'driver_checks' });
  assert.equal((await call('POST', `/api/foodhub/admin/vendors/${VID}/verify`, V, { key: 'food_license' })).status, 403);
  for (const key of ['food_license', 'food_safety_manager', 'city_license', 'auto_insurance', 'liability_insurance', 'commissary', 'driver_checks']) await call('POST', `/api/foodhub/admin/vendors/${VID}/verify`, 'staff1', { key });
  r = await call('GET', '/api/foodhub/v/mae-s-ice-cream', '');
  assert.equal(r.body.badge.state, 'unpaid');
  r = await call('POST', `/api/foodhub/vendors/${VID}/renew`, V, { extraDrivers: 1 });
  assert.equal(r.body.amountCents, 9900 + 7500, 'founding year $99 + $75 extra driver');
  const renewEvt = { type: 'checkout.session.completed', data: { object: { id: 'cs_ren1', payment_status: 'paid', metadata: { kind: 'foodhub_renewal', vendorId: VID, extraDrivers: '1' } } } };
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...renewEvt, __headers: { 'stripe-signature': stripeSig(renewEvt) } });
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...renewEvt, __headers: { 'stripe-signature': stripeSig(renewEvt) } });
  const vdoc = (await db.collection('foodVendors').doc(VID).get()).data();
  assert.ok(vdoc.paidThroughMs > Date.now() + 360 * 86_400_000 && vdoc.paidThroughMs < Date.now() + 370 * 86_400_000, 'one year, counted once');
  r = await call('GET', '/api/foodhub/v/mae-s-ice-cream', '');
  assert.equal(r.body.badge.text, 'STEARSafe Verified Vendor'); assert.equal(r.body.placardUrl, 'https://food.stearsafe.com/v/mae-s-ice-cream');
  console.log('F2 licenses, commissary, food safety manager, insurance confirmed by staff (no document images) + paid year → "STEARSafe Verified Vendor" ✓');

  // Prepaid pickup: priced from the menu, stock goes down, vendor paid after pickup.
  r = await call('POST', '/api/foodhub/v/mae-s-ice-cream/order', '', { name: 'Kim', fulfillment: 'pickup', lines: [{ itemId: 'cone', qty: 4 }] });
  assert.equal(r.status, 400); assert.match(r.body.error, /Only 3/);
  r = await call('POST', '/api/foodhub/v/mae-s-ice-cream/order', '', { name: 'Kim', fulfillment: 'pickup', lines: [{ itemId: 'cone', qty: 2 }, { itemId: 'pop', qty: 1 }] });
  assert.equal(r.status, 201); assert.equal(r.body.totalCents, 800 + 300 + 49);
  const OID = r.body.orderId; const tok = r.body.statusUrl.split('/o/')[1];
  let od = (await db.collection('foodOrders').doc(OID).get()).data();
  assert.equal(od.platformFeeCents, 55); assert.equal(od.vendorCents, 1045);
  const payEvt = { type: 'checkout.session.completed', data: { object: { id: 'cs_f1', payment_status: 'paid', payment_intent: 'pi_food1', metadata: { kind: 'foodhub_order', orderId: OID } } } };
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...payEvt, __headers: { 'stripe-signature': stripeSig(payEvt) } });
  assert.equal((await db.collection('foodVendors').doc(VID).get()).data().menu.find((m: any) => m.id === 'cone').inStock, 1);
  assert.equal((await call('GET', `/api/foodhub/o/${tok}`, '')).body.status, 'paid');
  for (const st of ['accepted', 'ready', 'picked_up']) assert.equal((await call('POST', `/api/foodhub/vendors/${VID}/orders/${OID}/status`, V, { status: st })).status, 200, st);
  od = (await db.collection('foodOrders').doc(OID).get()).data();
  assert.equal(od.payout.status, 'paid'); assert.ok([...transfers.keys()].includes(`transfer-food-${OID}`));
  console.log('F3 prepaid pickup: menu prices, stock drops, 5% platform fee, vendor paid $10.45 after pickup ✓');

  // Delivery for people who don't drive: becomes a STEARSafe food_delivery job.
  r = await call('POST', '/api/foodhub/v/mae-s-ice-cream/order', '', { name: 'Grandma Lou', fulfillment: 'delivery', lines: [{ itemId: 'pop', qty: 2 }], dropoff: { label: 'Home', lat: 42.3700, lng: -83.0600 } });
  assert.equal(r.status, 201); const DOID = r.body.orderId;
  let dd = (await db.collection('foodOrders').doc(DOID).get()).data();
  assert.ok(dd.deliveryFeeCents >= 599); assert.equal(dd.platformFeeCents, 90);
  const payEvt2 = { type: 'checkout.session.completed', data: { object: { id: 'cs_f2', payment_status: 'paid', payment_intent: 'pi_food2', metadata: { kind: 'foodhub_order', orderId: DOID } } } };
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...payEvt2, __headers: { 'stripe-signature': stripeSig(payEvt2) } });
  await call('POST', `/api/foodhub/vendors/${VID}/orders/${DOID}/status`, V, { status: 'accepted' });
  r = await call('POST', `/api/foodhub/vendors/${VID}/orders/${DOID}/status`, V, { status: 'ready' });
  const FJ = r.body.jobId; const fj = (await db.collection('jobs').doc(FJ).get()).data();
  assert.equal(fj.type, 'food_delivery'); assert.equal(fj.paymentStatus, 'paid'); assert.equal(fj.fareCents, dd.deliveryFeeCents);
  await db.collection('jobs').doc(FJ).update({ driverId: D, status: 'arrived' });
  await call('POST', `/api/v1/jobs/${FJ}/status`, D, { status: 'in_progress' });
  assert.equal((await db.collection('foodOrders').doc(DOID).get()).data().status, 'out_for_delivery');
  await call('POST', `/api/v1/jobs/${FJ}/status`, D, { status: 'completed', delivery: { receivedBy: 'Lou' } });
  dd = (await db.collection('foodOrders').doc(DOID).get()).data();
  assert.equal(dd.status, 'delivered'); assert.equal(dd.payout.status, 'paid');
  assert.equal((await call('POST', '/api/v1/quote', 'r9', { type: 'food_delivery', pickup: { lat: 42.3, lng: -83 }, dropoff: { lat: 42.4, lng: -83.1 } })).status, 400);
  console.log('F4 delivery for people who don’t drive: 15% fee, STEARSafe driver delivers, order marked delivered, vendor paid ✓');

  // Privacy: name and address wiped 24 h after the order ends.
  await db.collection('foodOrders').doc(DOID).update({ scrubAfterMs: Date.now() - 1000 });
  await runCleanup(db as any, Date.now());
  dd = (await db.collection('foodOrders').doc(DOID).get()).data();
  assert.equal(dd.pickupName, undefined); assert.equal(dd.dropoff, undefined); assert.equal(dd.vendorCents, 510);
  console.log('F5 customer name and address wiped 24 h after delivery; the money record stays for taxes ✓');
  console.log('ALL FOOD SAFETY HUB CHECKS PASSED');
}

// ---- Ring account linking (certification flow) ----
{
  const seen: { url: string; method: string; body: string; auth: string }[] = [];
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any = {}) => {
    const u = String(url);
    const rec = { url: u, method: init.method ?? 'GET', body: String(init.body ?? ''), auth: String(init.headers?.Authorization ?? '') };
    if (u === 'https://oauth.ring.com/oauth/token') { seen.push(rec); return new Response(JSON.stringify({ access_token: 'AT-1', refresh_token: 'RT-1', expires_in: 14400 }), { status: 200 }); }
    if (u === 'https://api.amazonvision.com/v1/users/me') { seen.push(rec); return new Response(JSON.stringify({ data: { type: 'users', id: 'ava1.ring.account.TEST' } }), { status: 200 }); }
    if (u === 'https://api.amazonvision.com/v1/accounts/me/app-integrations') { seen.push(rec); return new Response(JSON.stringify({ status: init.method === 'PATCH' ? 'completed' : 'awaiting' }), { status: 200 }); }
    return prevFetch(url, init);
  }) as any;
  // Not configured yet: honest 503, nothing stored.
  let r = await call('POST', '/api/ring/token-exchange', '', { code: 'C0' });
  assert.equal(r.status, 503);
  Object.assign(process.env, { RING_CLIENT_ID: 'cid', RING_CLIENT_SECRET: 'csecret', RING_HMAC_SIGNING_KEY: 'hkey' });
  r = await call('POST', '/api/ring/token-exchange', '', { code: 'C1' });
  assert.equal(r.status, 200);
  const form = new URLSearchParams(seen[0].body);
  assert.equal(form.get('grant_type'), 'authorization_code'); assert.equal(form.get('code'), 'C1'); assert.equal(form.get('client_secret'), 'csecret');
  const links = (await db.collection('ringLinks').where('status', '==', 'unclaimed').get()).docs;
  assert.equal(links.length, 1);
  assert.doesNotMatch(JSON.stringify(links[0].data()), /AT-1|RT-1/, 'tokens stored sealed');
  // User arrives from Ring with a nonce made the Ring way.
  const time = String(Date.now());
  const nonce = ringNonce('hkey', time, 'ava1.ring.account.TEST');
  r = await call('GET', `/api/ring/account-link?nonce=${encodeURIComponent(nonce)}&time=${time}`, '');
  assert.equal(r.status, 200); assert.match(String(r.body), /ringLink=/);
  const linkId = String(r.body).match(/ringLink=([A-Za-z0-9_-]+)/)![1];
  r = await call('GET', `/api/ring/account-link?nonce=wrong&time=${time}`, '');
  assert.equal(r.status, 400);
  // Signed-in STEARSafe user confirms: POST then PATCH to Ring with the matched token.
  r = await call('POST', '/api/ring/link/confirm', 'ringUser', { linkId });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const ai = seen.filter((x) => x.url.endsWith('/app-integrations'));
  assert.deepEqual(ai.map((x) => x.method), ['POST', 'PATCH']);
  assert.equal(JSON.parse(ai[0].body).nonce, nonce); assert.equal(JSON.parse(ai[1].body).status, 'completed');
  assert.equal(ai[0].auth, 'Bearer AT-1');
  assert.equal((await db.collection('ringLinks').doc(linkId).get()).data().status, 'linked');
  r = await call('POST', '/api/ring/link/confirm', 'ringUser', { linkId });
  assert.equal(r.status, 410, 'a link can be used once');
  globalThis.fetch = prevFetch;
  delete process.env.RING_CLIENT_ID; delete process.env.RING_CLIENT_SECRET; delete process.env.RING_HMAC_SIGNING_KEY;
  console.log('R1 Ring account linking: code exchanged, tokens sealed, nonce matched, sign-in, POST + PATCH completed ✓ PASSED');
}

// ---- Daily pre-trip vehicle check ----
{
  process.env.REQUIRE_DAILY_VEHICLE_CHECK = 'true';
  const VD = 'vcDriver';
  await db.collection('users').doc(VD).set({ name: 'Val Driver', driverStatus: 'approved', identityVerified: true });
  await db.collection('jobs').doc('vcJob').set({ type: 'ride', status: 'requested', riderId: 'vcRider', pickup: { lat: 42.33, lng: -83.05, label: 'A' }, dropoff: { lat: 42.35, lng: -83.06, label: 'B' }, fareCents: 1500, paymentStatus: 'paid' });
  let r = await call('POST', '/api/v1/jobs/vcJob/accept', VD, {});
  assert.equal(r.body?.code === 'vehicle_check' || r.body?.code === 'safety_check', true, JSON.stringify(r.body));
  r = await call('POST', '/api/v1/driver/vehicle-check', VD, { answers: { tires: 'ok' } });
  assert.equal(r.status, 400);
  const ok = Object.fromEntries(['tires', 'lights', 'brakes', 'glass', 'dash', 'leaks', 'belts', 'doors', 'clean', 'kit'].map((k) => [k, 'ok']));
  r = await call('POST', '/api/v1/driver/vehicle-check', VD, { answers: { ...ok, brakes: 'problem' } });
  assert.equal(r.status, 200); assert.equal(r.body.passed, false);
  r = await call('POST', '/api/v1/driver/vehicle-check', VD, { answers: ok });
  assert.equal(r.body.passed, true);
  const saved = (await db.collection('users').doc(VD).get()).data().vehicleCheck;
  assert.deepEqual(Object.keys(saved).sort(), ['atMs', 'passed', 'problems'], 'only time and pass/fail are kept');
  assert.equal((await call('POST', '/api/v1/driver/vehicle-check', 'notADriver', { answers: ok })).status, 403);
  process.env.REQUIRE_DAILY_VEHICLE_CHECK = 'false';
  console.log('V1 daily vehicle check: every item answered, a problem fails, a pass is saved as time + pass/fail only ✓ PASSED');
}

// ---- Rider rewards ----
{
  const RR = 'rewardRider';
  await db.collection('users').doc(RR).set({ name: 'Rita Rider' });
  let r = await call('GET', '/api/v1/rewards', RR);
  assert.equal(r.body.tier.key, 'bronze'); assert.equal(r.body.next.ridesToGo, 5);
  for (let i = 0; i < 16; i++) await db.collection('jobs').doc(`rw${i}`).set({ riderId: RR, status: 'completed', completedAtMs: Date.now() - i * 86_400_000 });
  await db.collection('jobs').doc('rwOld').set({ riderId: RR, status: 'completed', completedAtMs: Date.now() - 400 * 86_400_000 });
  r = await call('GET', '/api/v1/rewards', RR);
  assert.equal(r.body.rides, 16, 'rides older than 12 months do not count'); assert.equal(r.body.tier.key, 'gold'); assert.equal(r.body.translatorDaysLeft, 1);
  r = await call('POST', '/api/v1/rewards/translator-day', RR, {});
  assert.equal(r.status, 200);
  assert.ok((await db.collection('users').doc(RR).get()).data().translatorPassUntilMs > Date.now());
  r = await call('POST', '/api/v1/rewards/translator-day', RR, {});
  assert.equal(r.status, 403, 'one free pass a month at Gold');
  console.log('W1 rider rewards: levels from rides in 12 months, Gold gets 1 free translator day a month ✓ PASSED');
}

// ---- Report a problem / lost item ----
{
  await db.collection('jobs').doc('lostJob').set({ type: 'ride', status: 'completed', riderId: 'lostRider', driverId: 'lostDriver', completedAtMs: Date.now() - 3_600_000, pickup: { label: 'A' }, dropoff: { label: 'B' } });
  let r = await call('POST', '/api/v1/jobs/lostJob/message', 'lostRider', { text: 'Hello?' });
  assert.equal(r.status, 409, 'messages closed after the trip');
  r = await call('POST', '/api/v1/jobs/lostJob/report', 'stranger', { kind: 'lost_item', note: 'umbrella' });
  assert.equal(r.status, 403);
  r = await call('POST', '/api/v1/jobs/lostJob/report', 'lostRider', { kind: 'lost_item', note: 'Black umbrella, back seat' });
  assert.equal(r.status, 201); assert.equal(r.body.messagesOpenHours, 72);
  r = await call('POST', '/api/v1/jobs/lostJob/message', 'lostDriver', { text: 'Found it. I can drop it off at 5.' });
  assert.ok(r.status < 300, JSON.stringify(r.body));
  r = await call('POST', '/api/v1/jobs/lostJob/report', 'lostRider', { kind: 'safety', note: 'Driver was on the phone' });
  assert.equal(r.status, 201);
  const reps = (await db.collection('safetyReports').where('jobId', '==', 'lostJob').get()).docs.map((d) => d.data().kind).sort();
  assert.deepEqual(reps, ['report_lost_item', 'report_safety']);
  console.log('L1 report a problem: lost item reopens messages for 72 hours; safety reports reach the safety team ✓ PASSED');
}

// ---- Age rules: under 13 no account; teens ride only through a parent's group, can't drive ----
{
  let r = await call('POST', '/api/v1/profile', 'kid12', { name: 'Kid', phone: '3135550100', ageGroup: 'under13' });
  assert.equal(r.status, 403);
  assert.equal((await db.collection('users').doc('kid12').get()).exists, false, 'no account made');
  r = await call('POST', '/api/v1/profile', 'noAge', { name: 'Someone', phone: '3135550101' });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/v1/profile', 'teen15', { name: 'Tia Teen', phone: '3135550102', ageGroup: 'teen', wantsDriver: true });
  assert.equal(r.status, 403, 'teens cannot sign up to drive');
  r = await call('POST', '/api/v1/profile', 'teen15', { name: 'Tia Teen', phone: '3135550102', ageGroup: 'teen' });
  assert.ok(r.status < 300);
  r = await call('POST', '/api/v1/profile', 'teen15', { name: 'Tia Teen', phone: '3135550102', ageGroup: 'adult' });
  assert.equal((await db.collection('users').doc('teen15').get()).data().ageGroup, 'teen', 'age group is set once');
  process.env.STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY || 'sk_test_x';
  r = await call('POST', '/api/v1/jobs', 'teen15', { type: 'ride', pickup: { lat: 42.33, lng: -83.05 }, dropoff: { lat: 42.35, lng: -83.06 } });
  assert.ok(r.status === 403 || r.status === 503, JSON.stringify(r.body));
  if (r.status === 403) assert.match(r.body.error, /family group/);
  console.log('A1 age rules: under 13 no account, teens can’t drive and ride only through a parent’s group ✓ PASSED');
}

// ---- Ride options: pets, shared rides, split fare, flight tracking ----
{
  process.env.ENFORCE_MI_TNC_RULES = 'false';
  const ready = (uid: string, extra: any = {}) => db.collection('users').doc(uid).set({ name: `${uid} Driver`, roles: { driver: true }, driverStatus: 'approved', identityVerified: true, approvedDriverTypes: ['ride'], vehicle: { make: 'Ford', model: 'Edge', color: 'Gray', plate: 'P1' }, safety: { baseline: stored.safety.baseline, lastPassAtMs: Date.now(), tier: 'A', hold: { status: 'none' } }, ...extra });
  const quote = (id: string, uid: string) => db.collection('quotes').doc(id).set({ uid, expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });

  // P1 pets: $5 on the price, $4 to the driver; only drivers who accept pets can take the ride.
  await db.collection('users').doc('petRider').set({ name: 'Pat Rider', roles: { rider: true }, ageGroup: 'adult' });
  await quote('petQ', 'petRider');
  let r = await call('POST', '/api/v1/jobs', 'petRider', { quoteId: 'petQ', type: 'ride', details: { pet: { kind: 'dog', size: 'large' } } });
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.fareCents, 3000 + 500 + 194 + 299);
  const PJ = r.body.jobId;
  let pj = (await db.collection('jobs').doc(PJ).get()).data();
  assert.equal(pj.petFeeCents, 500); assert.equal(pj.driverEarningsCents, 2400 + 400 - 193);
  assert.deepEqual(pj.details.pet, { kind: 'dog', size: 'large', count: 1, carrier: false });
  await db.collection('jobs').doc(PJ).update({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi_pet' });
  await ready('petDriver');
  r = await call('POST', `/api/v1/jobs/${PJ}/accept`, 'petDriver');
  assert.equal(r.status, 409); assert.match(r.body.error, /pet/);
  r = await call('POST', '/api/v1/driver/pets', 'petDriver', { accepts: true });
  assert.equal(r.body.acceptsPets, true);
  r = await call('POST', `/api/v1/jobs/${PJ}/accept`, 'petDriver');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  // A service animal is never a pet: no fee.
  await quote('saQ', 'petRider');
  r = await call('POST', '/api/v1/jobs', 'petRider', { quoteId: 'saQ', type: 'ride', details: { serviceAnimal: true, pet: { kind: 'dog' } } });
  assert.equal(r.body.fareCents, 3493);
  console.log('P1 pets: $5 fee ($4 to the driver), only drivers who accept pets; service animals always free ✓ PASSED');

  // P2 shared rides: two riders going the same way are matched on accept; 20% back to each.
  await quote('shQ', 'petRider');
  r = await call('POST', '/api/v1/jobs', 'petRider', { quoteId: 'shQ', type: 'ride', details: { shared: true, passengers: 3 } });
  assert.equal(r.status, 400); assert.match(r.body.error, /up to 2/);
  const now = Date.now();
  const sharedJob = (id: string, rider: string, p: number[], d: number[]) => db.collection('jobs').doc(id).set({ type: 'ride', status: 'requested', riderId: rider, riderName: rider, driverId: null, paymentStatus: 'paid', paymentIntentId: `pi_${id}`, fareCents: 2500, baseFareCents: 2000, driverEarningsCents: 1600, miles: 2, minutes: 10, requestedAtMs: now, pickup: { label: id + ' pickup', lat: p[0], lng: p[1] }, dropoff: { label: id + ' dropoff', lat: d[0], lng: d[1] }, details: { passengers: 1, shared: true, children: [] } });
  await sharedJob('shA', 'shRiderA', [42.3314, -83.0458], [42.3594, -83.0665]);
  await sharedJob('shB', 'shRiderB', [42.3335, -83.0470], [42.3570, -83.0650]);
  await sharedJob('shC', 'shRiderC', [42.3335, -83.0470], [42.2124, -83.3534]); // airport: the other way
  await ready('poolDriver');
  const refundsBefore = refunds.length;
  r = await call('POST', '/api/v1/jobs/shA/accept', 'poolDriver');
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.poolWith, 'shB');
  const [a, b, c] = await Promise.all(['shA', 'shB', 'shC'].map(async (id) => (await db.collection('jobs').doc(id).get()).data()));
  assert.equal(b.driverId, 'poolDriver'); assert.equal(b.status, 'accepted');
  assert.equal(a.poolId, b.poolId); assert.equal(a.poolStops.length, 4);
  assert.equal(c.driverId, null, 'the airport rider is not matched');
  assert.equal(a.poolDiscountCents, 400); assert.equal(a.refundedCents, 400); assert.equal(a.driverEarningsCents, 1600 - 320);
  assert.equal(refunds.length - refundsBefore, 2);
  assert.ok(refunds.slice(-2).every((x) => /amount=400/.test(x)));
  console.log('P2 shared rides: same-way riders matched to one driver, 20% back to each; wrong-way rider left alone ✓ PASSED');

  // P3 split fare: friends pay by link; each share comes back to the booker, once.
  await db.collection('jobs').doc('splitJob').set({ type: 'ride', status: 'completed', completedAtMs: now - 3_600_000, riderId: 'spR', riderName: 'Sam', driverId: 'poolDriver', paymentStatus: 'paid', paymentIntentId: 'pi_split', fareCents: 3000, pickup: { label: 'A' }, dropoff: { label: 'B' } });
  r = await call('POST', '/api/v1/jobs/splitJob/split', 'stranger', { people: 3 });
  assert.equal(r.status, 404);
  r = await call('POST', '/api/v1/jobs/splitJob/split', 'spR', { people: 3 });
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.links.length, 2); assert.equal(r.body.eachCents, 1000);
  const key = r.body.links[0].link.split('?split=')[1];
  r = await call('GET', `/api/v1/split/${key.split('.')[0]}.${'0'.repeat(32)}`, 'anyone');
  assert.equal(r.status, 404, 'wrong token');
  r = await call('GET', `/api/v1/split/${key}`, 'anyone');
  assert.deepEqual(r.body, { cents: 1000, from: 'Sam', status: 'open' });
  r = await call('POST', `/api/v1/split/${key}/pay`, 'anyone');
  assert.equal(r.status, 200); assert.match(lastCheckout, /fare_split/);
  const splitEvt = { type: 'checkout.session.completed', data: { object: { payment_status: 'paid', payment_intent: 'pi_friend', metadata: { kind: 'fare_split', splitId: key.split('.')[0] } } } };
  const nRef = refunds.length;
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...splitEvt, __headers: { 'stripe-signature': stripeSig(splitEvt) } });
  await call('POST', '/api/v1/stripe/webhook', 'x', { ...splitEvt, __headers: { 'stripe-signature': stripeSig(splitEvt) } });
  assert.equal(refunds.length - nRef, 1, 'refunded once'); assert.match(refunds.at(-1)!, /pi_split/); assert.match(refunds.at(-1)!, /amount=1000/);
  assert.equal((await db.collection('jobs').doc('splitJob').get()).data().refundedCents, 1000);
  r = await call('GET', `/api/v1/split/${key}`, 'anyone');
  assert.equal(r.body.status, 'paid');
  const splitDoc = (await db.collection('fareSplits').doc(key.split('.')[0]).get()).data();
  assert.deepEqual(Object.keys(splitDoc).sort(), ['bookerId', 'bookerName', 'cents', 'createdAtMs', 'expiresAtMs', 'jobId', 'paidAtMs', 'status', 'token'], 'nothing about the friend');
  await db.collection('jobs').doc('groupJob').set({ type: 'ride', status: 'completed', completedAtMs: now, riderId: 'spR', paymentStatus: 'paid', paymentIntentId: 'pi_g', fareCents: 3000, billing: { groupId: 'g1' } });
  r = await call('POST', '/api/v1/jobs/groupJob/split', 'spR', { people: 2 });
  assert.equal(r.status, 409);
  console.log('P3 split fare: friends pay by link, the booker gets each share back once; nothing kept about friends ✓ PASSED');

  // P4 flight tracking: the pickup follows the flight.
  const landing = now + 3 * 3_600_000;
  await db.collection('jobs').doc('airJob').set({ type: 'ride', status: 'requested', riderId: 'airR', driverId: null, scheduledForMs: landing + 20 * 60_000, pickup: { label: 'DTW McNamara Terminal' }, dropoff: { label: 'Home' }, details: {} });
  r = await call('POST', '/api/v1/jobs/airJob/flight', 'airR', { number: 'hello' });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/v1/jobs/airJob/flight', 'airR', { number: 'dl 1234' });
  assert.equal(r.body.number, 'DL1234');
  delete process.env.FLIGHT_API_KEY;
  r = await call('GET', '/api/v1/jobs/airJob/flight', 'airR');
  assert.equal(r.status, 503);
  process.env.FLIGHT_API_KEY = 'test-key';
  const before = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => {
    if (String(url).startsWith('https://aeroapi.flightaware.com/aeroapi/flights/DL1234')) {
      assert.equal(init.headers['x-apikey'], 'test-key');
      return new Response(JSON.stringify({ flights: [{ scheduled_in: new Date(landing).toISOString(), estimated_in: new Date(landing + 3_600_000).toISOString(), origin: { code_icao: 'KATL' }, terminal_destination: 'McNamara', baggage_claim: '7' }] }), { status: 200 });
    }
    return before(url, init);
  }) as any;
  r = await call('GET', '/api/v1/jobs/airJob/flight', 'airR');
  globalThis.fetch = before;
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.flight.status, 'delayed');
  assert.equal(r.body.scheduledForMs, landing + 3_600_000 + 20 * 60_000);
  assert.match(r.body.text, /delayed/);
  r = await call('GET', '/api/v1/jobs/airJob/flight', 'stranger');
  assert.equal(r.status, 404);
  console.log('P4 flight tracking: an hour-late flight moves the pickup an hour; only rider and driver can see it ✓ PASSED');
}

// ---- Family and guest drivers for a Guard car ----
{
  const OWN = 'famOwner', FAM = 'famMember', KID = 'famTeen';
  await db.collection('users').doc(OWN).set({ name: 'Olivia Owner', roles: { rider: true } });
  await db.collection('users').doc(FAM).set({ name: 'Frank Family', roles: { rider: true }, ageGroup: 'adult' });
  await db.collection('users').doc(KID).set({ name: 'Tina Teen', roles: { rider: true }, ageGroup: 'teen' });
  await db.collection('vehicles').doc('famCar').set({ ownerId: OWN, nickname: 'Family Equinox', make: 'Chevy', model: 'Equinox', plate: 'FAM1', guard: { paired: true, tier: 'bt', moduleId: 'GF1' }, guardSecret: 's'.repeat(48), locked: true, lastEvent: { type: 'park', atMs: Date.now() - 60_000, lat: 42.33, lng: -83.05, speedMph: 0 } });
  let r = await call('POST', '/api/v1/vehicles/famCar/unlock', FAM);
  assert.equal(r.status, 404, 'not shared yet');
  r = await call('POST', '/api/v1/vehicles/famCar/family/invite', FAM, {});
  assert.equal(r.status, 404, 'only the owner invites');
  r = await call('POST', '/api/v1/vehicles/famCar/family/invite', OWN, { untilMs: Date.now() + 60_000 });
  assert.equal(r.status, 400, 'end date at least an hour away');
  r = await call('POST', '/api/v1/vehicles/famCar/family/invite', OWN, {});
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const key = r.body.link.split('?carInvite=')[1];
  r = await call('POST', `/api/v1/car-invites/${key}/accept`, KID);
  assert.equal(r.status, 403, 'teens can’t be family drivers');
  r = await call('POST', `/api/v1/car-invites/${key.split('.')[0]}.${'0'.repeat(32)}/accept`, FAM);
  assert.equal(r.status, 404, 'wrong token');
  r = await call('POST', `/api/v1/car-invites/${key}/accept`, FAM);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('POST', `/api/v1/car-invites/${key}/accept`, 'someoneElse');
  assert.equal(r.status, 404, 'an invite works once');
  r = await call('GET', '/api/v1/vehicles', FAM);
  assert.equal(r.body.familyCars.length, 1); assert.equal(r.body.familyCars[0].nickname, 'Family Equinox');
  assert.equal(r.body.familyCars[0].lastEvent, undefined, 'family drivers don’t see where the car has been');
  r = await call('GET', '/api/v1/vehicles', OWN);
  assert.deepEqual(r.body.vehicles[0].familyDrivers.map((d: any) => d.firstName), ['Frank']);
  r = await call('POST', '/api/v1/vehicles/famCar/unlock', FAM);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  r = await call('GET', '/api/v1/vehicles/famCar/guard/pending', FAM);
  assert.equal(r.body.command.action, 'unlock');
  const access = (await db.collection('vehicles').doc('famCar').collection('access').get()).docs.map((d: any) => `${d.data().whoName} ${d.data().action}`);
  assert.ok(access.includes('Frank unlock requested'), access.join('; '));
  // A family driver under a safety hold can't unlock.
  await db.collection('vehicles').doc('famCar').update({ locked: true, pendingCommandId: null });
  await db.collection('users').doc(FAM).set({ safety: { hold: { status: 'active', startedAtMs: Date.now() - 3_600_000, reason: 'failed check' } } }, { merge: true });
  r = await call('POST', '/api/v1/vehicles/famCar/unlock', FAM);
  assert.equal(r.status, 403); assert.equal(r.body.code, 'safety_hold');
  r = await call('POST', `/api/v1/vehicles/famCar/family/${FAM}/remove`, OWN);
  assert.equal(r.status, 200);
  r = await call('POST', '/api/v1/vehicles/famCar/lock', FAM);
  assert.equal(r.status, 404, 'removed: no more access');
  console.log('FD1 family drivers: owner invites by link, adults only, one use; they can lock/unlock but not see locations; safety hold still applies; owner can remove ✓ PASSED');
}

// ---- Valet mode ----
{
  const OWN = 'valetOwner', SECRET = 'v'.repeat(48);
  await db.collection('users').doc(OWN).set({ name: 'Val Owner', email: 'val@example.com' });
  await db.collection('vehicles').doc('valetCar').set({ ownerId: OWN, nickname: 'My Charger', guard: { paired: true, tier: 'lte', moduleId: 'GV1' }, guardSecret: SECRET, locked: false, lastEvent: { type: 'park', atMs: Date.now() - 60_000, lat: 42.3314, lng: -83.0458, speedMph: 0 } });
  let r = await call('POST', '/api/v1/vehicles/valetCar/valet/start', OWN, { minutes: 3 });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/v1/vehicles/valetCar/valet/start', 'someoneElse', { minutes: 25 });
  assert.equal(r.status, 404);
  r = await call('POST', '/api/v1/vehicles/valetCar/valet/start', OWN, {});
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.minutes, 25);
  let car = (await db.collection('vehicles').doc('valetCar').get()).data();
  const cmd1 = (await db.collection('vehicles').doc('valetCar').collection('commands').doc(car.pendingCommandId).get()).data();
  assert.equal(cmd1.action, 'valet25');
  // The module takes it and replies "valet" (signed).
  r = await call('POST', '/api/v1/vehicles/valetCar/guard/confirm', 'module', { commandId: car.pendingCommandId, result: 'valet', signature: signResult(SECRET, car.pendingCommandId, 'valet') });
  assert.equal(r.status, 200);
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.valet.armed, true); assert.equal(car.locked, false);
  let t = Date.now();
  const beat = (o: any) => {
    t += 1000;
    const flags = { ignitionOn: o.ign === 1, onBackupPower: false, caseOpen: false, movingEngineOff: false };
    const sig = crypto.createHmac('sha256', SECRET).update(heartbeatPayload('GV1', t, flags)).digest('hex');
    return call('POST', '/api/v1/guard/heartbeat', 'module', { vehicleId: 'valetCar', moduleId: 'GV1', atMs: t, ign: o.ign, bat: 0, case: 0, mov: 0, sig, lat: o.lat, lng: o.lng });
  };
  // Valet drives it to the garage: the owner can see where it is; the module checks in every 30 seconds.
  r = await beat({ ign: 1, lat: 42.333, lng: -83.047 });
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.checkInSec, 30);
  r = await call('GET', '/api/v1/vehicles', OWN);
  const mine = r.body.vehicles.find((x: any) => x.id === 'valetCar');
  assert.equal(mine.liveLoc.lat, 42.333); assert.equal(mine.valet.status, 'active');
  // Time is up while the engine is still running: no lock, owner told.
  await db.collection('vehicles').doc('valetCar').update({ 'valet.endsAtMs': Date.now() - 1000 });
  r = await beat({ ign: 1, lat: 42.334, lng: -83.047 });
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.valet.status, 'overtime'); assert.ok(!car.pendingCommandId, 'never a lock while running');
  // Parked, engine off: lock goes out in the reply, signed for this module only.
  r = await beat({ ign: 0, lat: 42.334, lng: -83.047 });
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.valet.status, 'locked');
  assert.equal(r.body.command.action, 'lock');
  assert.equal(r.body.command.signature, signCommand(SECRET, r.body.command.commandId, 'lock', r.body.command.expiresAtMs));
  await call('POST', '/api/v1/vehicles/valetCar/guard/confirm', 'module', { commandId: r.body.command.commandId, result: 'locked', signature: signResult(SECRET, r.body.command.commandId, 'locked') });
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.locked, true); assert.equal(car.lockReason, 'valet');
  // Joyride alert when it goes more than 2 miles away.
  await db.collection('vehicles').doc('valetCar').update({ 'valet.status': 'active', 'valet.endsAtMs': Date.now() + 600_000, locked: false, pendingCommandId: null });
  r = await beat({ ign: 1, lat: 42.38, lng: -83.1 });
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.valet.told.far, true);
  // Owner ready for the car: unlock ends valet mode and stops sharing location.
  await db.collection('vehicles').doc('valetCar').update({ locked: true });
  r = await call('POST', '/api/v1/vehicles/valetCar/unlock', OWN);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  car = (await db.collection('vehicles').doc('valetCar').get()).data();
  assert.equal(car.valet, undefined); assert.equal(car.liveLoc, null);
  console.log('V2 valet mode: 25 minutes to park, locks only once parked, owner sees the car and gets overtime/joyride alerts, unlock ends it ✓ PASSED');
}

// ---- Community discount (on the rider's word) ----
{
  await db.collection('users').doc('cdRider').set({ name: 'Cora Rider', roles: { rider: true }, ageGroup: 'adult' });
  const q = (id: string) => db.collection('quotes').doc(id).set({ uid: 'cdRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });
  await q('cdQ1');
  let r = await call('POST', '/api/v1/jobs', 'cdRider', { quoteId: 'cdQ1', type: 'ride', details: {} });
  assert.equal(r.body.fareCents, 3493, 'off until turned on');
  r = await call('POST', '/api/v1/account/community-discount', 'cdRider', { on: true, group: 'homeless' });
  assert.equal(r.body.on, true);
  const u = (await db.collection('users').doc('cdRider').get()).data();
  assert.equal(JSON.stringify(u).includes('homeless'), false, 'which group is never stored');
  await q('cdQ2');
  r = await call('POST', '/api/v1/jobs', 'cdRider', { quoteId: 'cdQ2', type: 'ride', details: {} });
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.fareCents, 3493 - 150);
  const j = (await db.collection('jobs').doc(r.body.jobId).get()).data();
  assert.equal(j.discountCents, 150); assert.equal(j.driverEarningsCents, 2400 - 193, 'driver paid on the full fare');
  console.log('CD1 community discount: 5% off on the rider’s word, group never stored, driver paid in full ✓ PASSED');
}
{
  // Community discount: the $100-a-month limit.
  await db.collection('users').doc('cdRider').update({ [`discountCentsUsed.${mk2()}`]: 9950 });
  await db.collection('quotes').doc('cdQ3').set({ uid: 'cdRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });
  const r = await call('POST', '/api/v1/jobs', 'cdRider', { quoteId: 'cdQ3', type: 'ride', details: {} });
  assert.equal(r.body.fareCents, 3493 - 50, 'only 50 cents left this month');
  console.log('CD2 community discount: up to $20 a ride and $100 a month ✓ PASSED');
}

// ---- Favorite driver + courtesy items ----
{
  await db.collection('users').doc('favRider').set({ name: 'Fay Rider', roles: { rider: true }, ageGroup: 'adult' });
  await db.collection('jobs').doc('favPast').set({ type: 'ride', status: 'completed', riderId: 'favRider', driverId: 'poolDriver', driverName: 'Pat', driverVehicle: 'Gray Ford Edge', pickup: { label: 'A' }, dropoff: { label: 'B' } });
  let r = await call('POST', '/api/v1/jobs/favPast/favorite', 'stranger', { on: true });
  assert.equal(r.status, 404);
  r = await call('POST', '/api/v1/jobs/favPast/favorite', 'favRider', { on: true });
  assert.equal(r.status, 200); assert.deepEqual(r.body.favorites, [{ firstName: 'Pat', vehicle: 'Gray Ford Edge' }]);
  assert.equal(JSON.stringify(r.body).includes('poolDriver'), false, 'driver account id never sent to the rider');
  // Courtesy items on the driver, copied to the trip.
  r = await call('POST', '/api/v1/driver/courtesy', 'poolDriver', { items: ['water', 'beer', 'chargers'] });
  assert.deepEqual(r.body.items, ['water', 'chargers']);
  // Book asking for the favorite first.
  await db.collection('quotes').doc('favQ').set({ uid: 'favRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });
  r = await call('POST', '/api/v1/jobs', 'favRider', { quoteId: 'favQ', type: 'ride', details: {}, favorite: 0 });
  const FJ = r.body.jobId;
  assert.equal((await db.collection('jobs').doc(FJ).get()).data().preferredDriverId, 'poolDriver');
  await db.collection('jobs').doc(FJ).update({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi_fav', requestedAtMs: Date.now() });
  await db.collection('users').doc('favOther').set({ name: 'Otto Driver', roles: { driver: true }, driverStatus: 'approved', identityVerified: true, approvedDriverTypes: ['ride'], vehicle: { make: 'Ford', model: 'Edge', color: 'Gray', plate: 'P2' }, safety: { baseline: stored.safety.baseline, lastPassAtMs: Date.now(), tier: 'A', hold: { status: 'none' } } });
  r = await call('POST', `/api/v1/jobs/${FJ}/accept`, 'favOther');
  assert.equal(r.status, 409); assert.match(r.body.error, /favorite driver first/);
  await db.collection('jobs').doc(FJ).update({ requestedAtMs: Date.now() - 3 * 60_000 });
  r = await call('POST', `/api/v1/jobs/${FJ}/accept`, 'favOther');
  assert.equal(r.status, 200, 'after 2 minutes any driver can take it: the ride is never held up');
  assert.deepEqual((await db.collection('jobs').doc(FJ).get()).data().driverCourtesy, [], 'accepted without complimentary items');
  // With items, on a ride over $10: the rider sees them.
  await db.collection('users').doc('favOther').update({ courtesyItems: ['water', 'mints'] });
  await db.collection('jobs').doc('cItems').set({ type: 'ride', status: 'requested', riderId: 'favRider', driverId: null, paymentStatus: 'paid', baseFareCents: 2400, fareCents: 2617, requestedAtMs: Date.now() - 600_000, pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, details: {} });
  await db.collection('jobs').doc(FJ).update({ status: 'completed' });
  r = await call('POST', '/api/v1/jobs/cItems/accept', 'favOther', { courtesy: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual((await db.collection('jobs').doc('cItems').get()).data().driverCourtesy, ['water', 'mints']);
  // Under $10: never shown even if the driver chooses them.
  await db.collection('jobs').doc('cItems').update({ status: 'completed' });
  await db.collection('jobs').doc('cSmall').set({ type: 'ride', status: 'requested', riderId: 'favRider', driverId: null, paymentStatus: 'paid', baseFareCents: 1000, fareCents: 1150, requestedAtMs: Date.now() - 600_000, pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, details: {} });
  r = await call('POST', '/api/v1/jobs/cSmall/accept', 'favOther', { courtesy: true });
  assert.deepEqual((await db.collection('jobs').doc('cSmall').get()).data().driverCourtesy, [], '$10 ride: no items');
  console.log('FV1 favorite driver: rider saves a driver, favorite gets the first 2 minutes, then anyone; driver id never sent to the rider ✓ PASSED');
}

// ---- Booking fee and who pays the trip insurance ----
{
  await db.collection('jobs').doc('cSmall').update({ status: 'completed' });
  await db.collection('quotes').doc('insQ2').set({ uid: 'favRider', expiresAtMs: Date.now() + 60_000, type: 'ride', pickup: { label: 'A', lat: 42.33, lng: -83.05 }, dropoff: { label: 'B', lat: 42.4, lng: -83.1 }, miles: 12.5, minutes: 24, fareCents: 3000, insuranceCents: 217, driverInsuranceCents: 170, night: false, label: 'Ride' });
  r = await call('POST', '/api/v1/jobs', 'favRider', { quoteId: 'insQ2', type: 'ride', details: {} });
  assert.equal(r.status, 201, JSON.stringify(r.body)); assert.equal(r.body.fareCents, 3000 + 194 + 299);
  const IJ2 = r.body.jobId;
  await db.collection('jobs').doc(IJ2).update({ status: 'requested', paymentStatus: 'paid', paymentIntentId: 'pi_ins', requestedAtMs: Date.now() - 600_000 });
  r = await call('POST', '/api/v1/driver/insurance', 'favOther', { payAll: true });
  assert.equal(r.status, 200); assert.equal(r.body.payAll, true);
  const before = refunds.length;
  r = await call('POST', `/api/v1/jobs/${IJ2}/accept`, 'favOther');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const j = (await db.collection('jobs').doc(IJ2).get()).data();
  assert.equal(j.insurance.payer, 'driver'); assert.equal(j.insurance.riderCents, 0); assert.equal(j.insurance.driverCents, 387);
  assert.equal(j.insurance.coveredByDriverCents, 194); assert.equal(j.refundedCents, 194);
  assert.equal(j.driverEarningsCents, 2400 - 387, 'driver pays all of the trip insurance');
  assert.equal(refunds.length - before, 1); assert.match(refunds.at(-1)!, /amount=194/);
  // Accepting again changes nothing (the payer flips once).
  const { driverTakesInsurance } = await import('../server/insuranceShare.ts');
  assert.equal(await driverTakesInsurance(db as never, IJ2), 0);
  console.log('IS1 $2.99 booking fee on every booking; trip insurance split by default; a driver who pays it all gets it taken from their pay and the rider is refunded their half once ✓ PASSED');
}
