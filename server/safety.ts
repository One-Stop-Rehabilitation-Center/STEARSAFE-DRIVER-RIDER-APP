// Driver safety API: voice baseline and checks (claim 1), the 5-minute countdown and restart hold (claims 1–2),
// safety scores and priority dispatch (claim 4), and Schedule C trip records (claim 3).
//
// Privacy ("zero honeypot"): the phone records and analyses the voice itself and sends only 8 numbers.
// No audio, voiceprint or face image is ever sent to or stored on the server.
//
// Data (server-only):
//   users/{uid}.safety              { baseline, lastPassAtMs, hold, score, tier, baselineLockedUntilMs }
//   users/{uid}/safetyChecks/{id}   { atMs, verdict, points, deviation, reasons }   (no audio)
//   users/{uid}/taxExpenses/{id}    expenses the driver adds for Schedule C
//   airportQueue/{uid}              { tier, joinedAtMs, lat, lng }
import { pruneSub } from './cleanup.ts';
import { RETENTION } from '../shared/privacy/retention.ts';
import type { Express, Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { firebase, send, requireUser, clean } from './v1.ts';
import { queueVehicleCommand } from './vehicles.ts';
import { canLock, type GuardState, type LocationEvent } from './vehicleRules.ts';
import { buildBaseline, scoreCheck, validateFeatures, BASELINE_SAMPLES, type Baseline } from '../shared/safety/voiceScore.ts';
import type { VoiceFeatures } from '../shared/safety/voiceFeatures.ts';
import { applyCheck, checkDue, countdownLeftMs, settle, NO_HOLD, type RestartHold } from '../shared/safety/restartHold.ts';
import { safetyScore, tierFor, orderQueue, atAirport, type CheckRecord, type Tier } from '../shared/safety/dispatchPriority.ts';
import { buildScheduleC, scheduleCCsv, type TaxExpense, type TaxTrip, type ExpenseCategory } from '../shared/safety/scheduleC.ts';
import { raiseAlert } from './vehicleAlerts.ts';
import { scoreTap, tapBaselineFrom, validateTap, type TapBaseline, type TapFeatures } from '../shared/safety/tripSafety.ts';

const DAY = 86_400_000;
/** After a recheck or fail, the baseline can't be re-recorded for 24 hours (so it can't be reset while impaired). */
const BASELINE_LOCK_MS = DAY;
const REAUTH_MINUTES = 10;

export interface SafetyState {
  baseline?: Baseline | null;
  tapBaseline?: TapBaseline | null; // drivers who can't speak use the tap-and-reaction check instead
  lastPassAtMs?: number | null;
  hold?: RestartHold;
  score?: number;
  tier?: Tier;
  baselineLockedUntilMs?: number;
}

/** Reads a driver's safety state and commits a finished countdown (works even if their phone went offline). */
export async function loadSafety(uid: string): Promise<SafetyState> {
  const { db } = firebase()!;
  const ref = db.collection('users').doc(uid);
  const s: SafetyState = ((await ref.get()).data()?.safety ?? {}) as SafetyState;
  const settled = settle(s.hold);
  if (settled.committed) {
    s.hold = settled.hold;
    await ref.set({ safety: { hold: settled.hold } }, { merge: true });
    await applyRestartHoldToVehicles(uid, true, settled.hold.status === 'active' ? settled.hold.reason : '');
  }
  return s;
}

/** For the accept route: may this driver take a job right now? */
export async function driverSafetyGate(uid: string): Promise<{ ok: true; tier: Tier } | { ok: false; error: string }> {
  const s = await loadSafety(uid);
  if (!s.baseline && !s.tapBaseline) return { ok: false, error: 'Set up your safety check first (Settings → Safety check).' };
  const due = checkDue(s.lastPassAtMs ?? null, s.hold);
  if (due.due) return { ok: false, error: due.reason };
  return { ok: true, tier: s.tier ?? 'C' };
}

/**
 * Claim 1, final step: restrict engine restart upon vehicle halt.
 * Marks every paired vehicle the driver owns. A vehicle already parked with the engine off is locked now;
 * a running vehicle is NOT touched — it is locked when its next "park" record arrives (see vehicles.ts).
 */
export async function applyRestartHoldToVehicles(uid: string, active: boolean, reason: string) {
  const { db } = firebase()!;
  // The driver's own vehicles, plus any vehicle they are renting through STEARSafe Vehicle Sharing.
  const [owned, rented] = await Promise.all([
    db.collection('vehicles').where('ownerId', '==', uid).get(),
    db.collection('vehicles').where('renterId', '==', uid).get(),
  ]);
  for (const doc of [...owned.docs, ...rented.docs]) {
    const v = doc.data();
    if (!v.guard?.paired) continue;
    // A rented vehicle only follows its renter's hold, and only the renter's hold is cleared by the renter.
    if (!active && v.restartHold?.holderId && v.restartHold.holderId !== uid) continue;
    await doc.ref.update({ restartHold: active ? { active: true, reason, sinceMs: Date.now(), holderId: uid } : null, updatedAtMs: Date.now() });
    if (active) {
      const check = canLock(v.guard as GuardState, (v.lastEvent ?? null) as LocationEvent | null, !!v.locked);
      if (check.ok && !v.pendingCommandId) await queueVehicleCommand(doc.ref, 'lock', 'safety-hold', 'safety_hold');
    } else if (v.locked && v.lockReason === 'safety_hold' && !v.pendingCommandId) {
      await queueVehicleCommand(doc.ref, 'unlock', 'safety-hold', null);
    }
    // Family and fleet on the vehicle's alert list are told when the hold goes on.
    if (active) await raiseAlert(doc.ref, 'safety_hold').catch(() => undefined);
    await doc.ref.collection('access').add({
      who: 'safety',
      whoName: 'STEARSafe safety check',
      action: active ? 'restart hold on' : 'restart hold cleared',
      detail: reason,
      atMs: Date.now(),
    });
  }
}

async function history(uid: string): Promise<CheckRecord[]> {
  const { db } = firebase()!;
  const snap = await db.collection('users').doc(uid).collection('safetyChecks').where('atMs', '>=', Date.now() - 30 * DAY).get();
  return snap.docs.map((d) => d.data() as CheckRecord);
}

function publicState(s: SafetyState) {
  const hold = settle(s.hold).hold;
  return {
    hasBaseline: !!s.baseline || !!s.tapBaseline,
    checkMode: s.baseline ? 'voice' : s.tapBaseline ? 'tap' : null,
    baselineSamples: BASELINE_SAMPLES,
    hold,
    countdownLeftMs: countdownLeftMs(hold),
    due: checkDue(s.lastPassAtMs ?? null, hold),
    lastPassAtMs: s.lastPassAtMs ?? null,
    score: s.score ?? 0,
    tier: s.tier ?? 'none',
    baselineLockedUntilMs: s.baselineLockedUntilMs ?? 0,
  };
}

export function registerSafetyRoutes(app: Express) {
  app.get('/api/v1/safety', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    send(res, 200, publicState(await loadSafety(user.uid)));
  });

  // The driver's own last 30 days of check results (no audio, just pass/recheck/fail and points) for their chart.
  app.get('/api/v1/safety/history', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const rows = (await history(user.uid))
      .map((r) => ({ atMs: r.atMs, verdict: (r as CheckRecord & { verdict?: string }).verdict ?? 'pass', points: (r as CheckRecord & { points?: number }).points ?? 0 }))
      .sort((a, b) => a.atMs - b.atMs);
    send(res, 200, { checks: rows });
  });

  // Rested baseline: 3 recordings of the phrase, analysed on the phone.
  app.post('/api/v1/safety/baseline', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const s = await loadSafety(user.uid);
    if (settle(s.hold).hold.status !== 'none') return send(res, 409, { error: 'You can’t reset your baseline while a safety hold is on.' });
    if ((s.baselineLockedUntilMs ?? 0) > Date.now()) {
      return send(res, 409, { error: 'Your last check asked you to rest. You can record a new baseline 24 hours after it.' });
    }
    const samples = Array.isArray(req.body?.samples) ? (req.body.samples as unknown[]) : [];
    if (req.body?.mode === 'tap') {
      if (samples.length < BASELINE_SAMPLES || samples.length > 6) return send(res, 400, { error: `Do the tap check ${BASELINE_SAMPLES} times.` });
      for (const f of samples) {
        const bad = validateTap(f);
        if (bad) return send(res, 400, { error: bad });
      }
      const tapBaseline = tapBaselineFrom(samples as TapFeatures[]);
      await firebase()!.db.collection('users').doc(user.uid).set({ safety: { tapBaseline, lastPassAtMs: Date.now() } }, { merge: true });
      return send(res, 200, { ok: true, ...publicState({ ...s, tapBaseline, lastPassAtMs: Date.now() }) });
    }
    if (samples.length < BASELINE_SAMPLES || samples.length > 6) return send(res, 400, { error: `Record the phrase ${BASELINE_SAMPLES} times.` });
    for (const f of samples) {
      const bad = validateFeatures(f);
      if (bad) return send(res, 400, { error: bad });
    }
    const baseline = buildBaseline(samples as VoiceFeatures[]);
    const { db } = firebase()!;
    await db.collection('users').doc(user.uid).set({ safety: { baseline, lastPassAtMs: Date.now() } }, { merge: true });
    send(res, 200, { ok: true, ...publicState({ ...s, baseline, lastPassAtMs: Date.now() }) });
  });

  // A voice check. The server scores it against the stored baseline; the phone's own opinion is ignored.
  app.post('/api/v1/safety/check', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const s = await loadSafety(user.uid);
    const tap = req.body?.mode === 'tap';
    if (tap ? !s.tapBaseline : !s.baseline) return send(res, 409, { error: tap ? 'Set up your tap check baseline first.' : 'Set up your voice baseline first.' });
    const bad = tap ? validateTap(req.body?.features) : validateFeatures(req.body?.features);
    if (bad) return send(res, 400, { error: bad });
    const result = tap ? scoreTap(s.tapBaseline!, req.body.features as TapFeatures) : scoreCheck(s.baseline!, req.body.features as VoiceFeatures);
    const step = applyCheck(s.hold, result.verdict);
    if (step.error) return send(res, 409, { error: step.error, ...publicState(s) });

    const { db } = firebase()!;
    const userRef = db.collection('users').doc(user.uid);
    const atMs = Date.now();
    await userRef.collection('safetyChecks').add({ atMs, verdict: result.verdict, points: result.points, deviation: result.deviation, reasons: result.reasons });
    await pruneSub(userRef.collection('safetyChecks'), 'atMs', RETENTION.voiceCheckScoreDays).catch(() => {});
    const hist = await history(user.uid);
    const cleared = step.hold.status === 'none' && result.verdict === 'pass';
    const score = safetyScore(hist, atMs);
    const tier = tierFor(score, hist, cleared, atMs);
    const next: SafetyState = {
      ...s,
      hold: step.hold,
      score,
      tier,
      lastPassAtMs: cleared ? atMs : result.verdict === 'pass' ? s.lastPassAtMs ?? null : null,
      baselineLockedUntilMs: result.verdict === 'pass' ? s.baselineLockedUntilMs ?? 0 : atMs + BASELINE_LOCK_MS,
    };
    await userRef.set(
      { safety: { hold: next.hold, score, tier, lastPassAtMs: next.lastPassAtMs, baselineLockedUntilMs: next.baselineLockedUntilMs } },
      { merge: true }
    );
    if (step.cleared) await applyRestartHoldToVehicles(user.uid, false, '');
    if (result.verdict !== 'pass') await db.collection('airportQueue').doc(user.uid).delete().catch(() => {});
    send(res, 200, { result: { verdict: result.verdict, points: result.points, reasons: result.reasons }, cancelled: step.cancelled, cleared: step.cleared, ...publicState(next) });
  });

  // Owner override of the VEHICLE hold only (fresh sign-in, logged). The driver stays off duty until a pass.
  app.post('/api/v1/safety/override-vehicle-hold', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const decoded = await getAuth(firebase()!.app).verifyIdToken(token);
    if (Date.now() / 1000 - decoded.auth_time > REAUTH_MINUTES * 60) return send(res, 401, { error: 'Sign in again to override.', code: 'reauth' });
    await applyRestartHoldToVehicles(user.uid, false, 'Owner override');
    send(res, 200, { ok: true, note: 'Your vehicle can start. You stay off duty for STEARSafe jobs until you pass a voice check.' });
  });

  // ── Airport queue (claim 4) ───────────────────────────────────────────────
  app.post('/api/v1/airport-queue/join', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const gate = await driverSafetyGate(user.uid);
    if (!gate.ok) return send(res, 409, { error: gate.error });
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !atAirport({ lat, lng })) {
      return send(res, 409, { error: 'You need to be at the airport (within 3 miles of DTW) to join the queue.' });
    }
    const { db } = firebase()!;
    await db.collection('airportQueue').doc(user.uid).set({ uid: user.uid, tier: gate.tier, joinedAtMs: Date.now() });
    send(res, 200, await queuePosition(user.uid));
  });

  app.post('/api/v1/airport-queue/leave', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    await firebase()!.db.collection('airportQueue').doc(user.uid).delete();
    send(res, 200, { ok: true });
  });

  app.get('/api/v1/airport-queue', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    send(res, 200, await queuePosition(user.uid));
  });

  // ── Schedule C (claim 3) ──────────────────────────────────────────────────
  app.post('/api/v1/tax/expenses', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const cats: ExpenseCategory[] = ['phone', 'fuel', 'repairs', 'insurance', 'supplies', 'car_wash', 'other'];
    const category = req.body?.category as ExpenseCategory;
    const amountCents = Math.round(Number(req.body?.amountCents));
    const atMs = Number(req.body?.atMs) || Date.now();
    const share = req.body?.businessShare === undefined ? undefined : Number(req.body.businessShare);
    if (!cats.includes(category) || !(amountCents > 0 && amountCents < 10_000_000)) return send(res, 400, { error: 'Enter a category and an amount.' });
    if (share !== undefined && !(share >= 0 && share <= 1)) return send(res, 400, { error: 'Business share must be between 0 and 100%.' });
    const doc = await firebase()!.db.collection('users').doc(user.uid).collection('taxExpenses').add({
      category,
      amountCents,
      atMs,
      ...(share !== undefined ? { businessShare: share } : {}),
      note: clean(req.body?.note, 120),
    });
    send(res, 201, { id: doc.id });
  });

  app.get('/api/v1/tax/schedule-c', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const year = Number(req.query.year) || new Date().getFullYear();
    const method = req.query.method === 'actual' ? 'actual' : 'standard';
    const mpg = Math.min(150, Math.max(5, Number(req.query.mpg) || 25));
    const { trips, expenses } = await taxData(user.uid, year);
    const summary = buildScheduleC(year, trips, expenses, { method, mpg });
    if (req.query.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="STEARSafe-ScheduleC-${year}.csv"`);
      return res.send(scheduleCCsv(summary, trips));
    }
    send(res, 200, { summary, trips: trips.length, expenses: expenses.length });
  });
}

async function queuePosition(uid: string) {
  const { db } = firebase()!;
  // Entries older than 4 hours are stale (driver went home without leaving the queue).
  const snap = await db.collection('airportQueue').where('joinedAtMs', '>=', Date.now() - 4 * 3_600_000).get();
  const ordered = orderQueue(snap.docs.map((d) => d.data() as { uid: string; tier: Tier; joinedAtMs: number }));
  const i = ordered.findIndex((e) => e.uid === uid);
  return { inQueue: i >= 0, position: i >= 0 ? i + 1 : null, total: ordered.length };
}

async function taxData(uid: string, year: number): Promise<{ trips: TaxTrip[]; expenses: TaxExpense[] }> {
  const { db } = firebase()!;
  const from = Date.UTC(year, 0, 1);
  const to = Date.UTC(year + 1, 0, 1);
  const jobs = await db.collection('jobs').where('driverId', '==', uid).where('status', '==', 'completed').get();
  const trips: TaxTrip[] = [];
  for (const d of jobs.docs) {
    const j = d.data();
    const completedAtMs = j.completedAt?.toMillis?.() ?? j.completedAtMs ?? 0;
    if (completedAtMs < from || completedAtMs >= to) continue;
    const t = j.tax ?? {};
    trips.push({
      id: d.id,
      completedAtMs,
      fareCents: j.fareCents ?? 0,
      platformFeeCents: (j.fareCents ?? 0) - (j.driverEarningsCents ?? 0),
      tipsCents: t.tipsCents ?? 0,
      tollsCents: t.tollsCents ?? 0,
      parkingCents: t.parkingCents ?? 0,
      pickupMiles: t.pickupMiles ?? 0,
      tripMiles: t.tripMiles ?? j.miles ?? 0,
      milesMeasured: !!t.milesMeasured,
    });
  }
  const ex = await db.collection('users').doc(uid).collection('taxExpenses').where('atMs', '>=', from).where('atMs', '<', to).get();
  return { trips, expenses: ex.docs.map((d) => d.data() as TaxExpense) };
}

export { NO_HOLD };
