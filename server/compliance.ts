// Michigan TNC compliance and franchise revenue:
//   - Checkr background checks (invitation flow + signed webhook). A "consider" result goes to manual review,
//     never an automatic rejection (Fair Credit Reporting Act adverse-action rules).
//   - Driver eligibility under 2016 PA 345 (age 19+, valid license, yearly background + driving record,
//     annual inspection for 5+ year-old vehicles, zero-tolerance holds). Enforced in the accept route.
//   - Zero-tolerance reports: a rider can report a driver they believe is impaired. The driver is held
//     off jobs at once until STEARSafe reviews it.
//   - Franchise territories: jobs that start inside a territory credit the operator's share of the platform fee.
//
// Env: CHECKR_API_KEY, CHECKR_WEBHOOK_KEY (optional), CHECKR_PACKAGE (your package slug, e.g. "driver_pro"), CHECKR_INCLUDES_MVR=true when the
//      package includes a motor vehicle record screened against Michigan's rules in your Checkr dashboard,
//      ENFORCE_MI_TNC_RULES (default "true").
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import { firebase, send, requireUser } from './v1.ts';
import { checkDriverEligibility, statusFromCheckr, type BackgroundCheck, type DrivingRecord } from '../shared/compliance/michiganTnc.ts';
import { territoryFor, splitPlatformFee, type Territory } from '../shared/franchise/territory.ts';

type RawBodyRequest = Request & { rawBody?: Buffer };

export const enforceTncRules = () => process.env.ENFORCE_MI_TNC_RULES?.trim() !== 'false';

/** The driver's eligibility from their stored record. */
export function eligibilityFromUser(u: Record<string, any>, nowMs = Date.now()) {
  return checkDriverEligibility(
    {
      ageYears: u.ageAtLeast19 === true ? 19 : u.ageAtLeast19 === false ? 18 : null,
      licenseValid: u.licenseType === 'driving_license' && typeof u.licenseExpiresAtMs === 'number' && u.licenseExpiresAtMs > nowMs,
      background: (u.background ?? null) as BackgroundCheck | null,
      drivingRecord: (u.drivingRecord ?? null) as DrivingRecord | null,
      vehicleYear: typeof u.vehicle?.year === 'number' ? u.vehicle.year : null,
      inspectionAtMs: u.vehicle?.inspectionAtMs ?? null,
      zeroToleranceHold: !!u.zeroToleranceHold,
    },
    nowMs
  );
}

async function checkr(path: string, body: Record<string, unknown>): Promise<Record<string, any>> {
  const key = process.env.CHECKR_API_KEY?.trim();
  if (!key) throw new Error('not_configured');
  const r = await fetch(`https://api.checkr.com/v1/${path}`, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`${key}:`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = (await r.json().catch(() => ({}))) as Record<string, any>;
  if (!r.ok) throw new Error(data?.error || `Checkr error ${r.status}`);
  return data;
}

/**
 * Checkr signs webhooks with a lowercase-hex HMAC-SHA256 of the raw body (header X-Checkr-Signature), keyed with the
 * account's OLDEST secret API key. Set CHECKR_WEBHOOK_KEY if that differs from CHECKR_API_KEY. A "sha256=" prefix is accepted.
 */
export function verifyCheckrSignature(rawBody: Buffer, header: string, apiKey: string): boolean {
  const expected = crypto.createHmac('sha256', apiKey).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(header || '').trim().toLowerCase().replace(/^sha256=/, ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

let territoryCache: { atMs: number; list: Territory[] } | null = null;
export async function activeTerritories(): Promise<Territory[]> {
  if (territoryCache && Date.now() - territoryCache.atMs < 60_000) return territoryCache.list;
  const snap = await firebase()!.db.collection('franchises').where('active', '==', true).get();
  const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Territory, 'id'>) }));
  territoryCache = { atMs: Date.now(), list };
  return list;
}

/** For job creation: which franchise (if any) this pickup belongs to. */
export async function franchiseForPickup(pickup: { lat: number; lng: number }): Promise<{ franchiseId: string; franchiseSharePct: number } | null> {
  const t = territoryFor(pickup, await activeTerritories());
  return t ? { franchiseId: t.id, franchiseSharePct: t.sharePct } : null;
}

/** For job completion: write the franchise's share to the ledger (idempotent per job). */
export async function recordFranchiseShare(jobId: string, job: Record<string, any>) {
  if (!job.franchiseId) return;
  // Insurance money is not platform revenue: leave out both the rider's and the driver's insurance.
  const ins = job.insurance ?? {};
  const platformFeeCents = (job.fareCents ?? 0) - (ins.riderCents ?? 0) - ((job.driverEarningsCents ?? 0) + (ins.driverCents ?? 0));
  const { franchiseCents, stearsafeCents } = splitPlatformFee(platformFeeCents, job.franchiseSharePct ?? 0);
  await firebase()!.db.collection('franchiseLedger').doc(jobId).set({
    franchiseId: job.franchiseId,
    jobId,
    type: job.type,
    completedAtMs: Date.now(),
    atMs: Date.now(),
    fareCents: job.fareCents ?? 0,
    platformFeeCents,
    franchiseCents,
    stearsafeCents,
  });
}

export function registerComplianceRoutes(app: Express) {
  // Driver: where do I stand against Michigan's rules?
  app.get('/api/v1/driver/eligibility', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const u = (await firebase()!.db.collection('users').doc(user.uid).get()).data() ?? {};
    send(res, 200, { enforced: enforceTncRules(), background: u.background ?? { status: 'none' }, ...eligibilityFromUser(u) });
  });

  // Driver: start (or renew) a background check. Checkr emails/links the driver to its own consent form.
  app.post('/api/v1/driver/background-check', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('users').doc(user.uid);
    const u = (await ref.get()).data() ?? {};
    if (!u.roles?.driver) return send(res, 403, { error: 'Only drivers need a background check.' });
    if (!process.env.CHECKR_API_KEY?.trim()) {
      return send(res, 503, { status: 'not_configured', message: 'Background checks open soon. STEARSafe will email you a link.' });
    }
    const email = String(u.email || user.email || '').trim();
    if (!email) return send(res, 400, { error: 'Add your email address to your profile first.' });
    try {
      const workLocations = [{ country: 'US', state: 'MI', city: 'Detroit' }];
      const candidateId = u.background?.candidateId || (await checkr('candidates', { email, work_locations: workLocations })).id;
      const inv = await checkr('invitations', { candidate_id: candidateId, package: process.env.CHECKR_PACKAGE?.trim() || 'driver_pro', work_locations: workLocations });
      await ref.set({ background: { status: 'invited', provider: 'checkr', candidateId, invitationId: inv.id, invitedAtMs: Date.now(), completedAtMs: u.background?.completedAtMs ?? null } }, { merge: true });
      send(res, 201, { status: 'invited', url: inv.invitation_url });
    } catch {
      send(res, 502, { error: 'Could not start the background check. Please try again.' });
    }
  });

  // Checkr → STEARSafe: report results.
  app.post('/api/webhooks/checkr', async (req: Request, res: Response) => {
    const key = process.env.CHECKR_WEBHOOK_KEY?.trim() || process.env.CHECKR_API_KEY?.trim();
    const raw = (req as RawBodyRequest).rawBody;
    if (!key || !raw || !verifyCheckrSignature(raw, String(req.headers['x-checkr-signature'] || ''), key)) return send(res, 401, { error: 'bad signature' });
    const type = String(req.body?.type || '');
    const obj = req.body?.data?.object ?? {};
    const candidateId = String(obj.candidate_id || '');
    if (!candidateId) return send(res, 200, { ignored: true });
    const { db } = firebase()!;
    const snap = await db.collection('users').where('background.candidateId', '==', candidateId).limit(1).get();
    if (snap.empty) return send(res, 200, { ignored: true });
    const ref = snap.docs[0].ref;
    if (type === 'invitation.expired' || type === 'invitation.canceled') {
      await ref.set({ background: { status: 'none' } }, { merge: true });
    } else if (type.startsWith('report.')) {
      const status = statusFromCheckr(obj.result ?? null, obj.status ?? null);
      const update: Record<string, unknown> = { background: { status, reportId: obj.id ?? null, ...(status === 'clear' ? { completedAtMs: Date.now() } : {}) } };
      if (status === 'clear' && process.env.CHECKR_INCLUDES_MVR?.trim() === 'true') update.drivingRecord = { pulledAtMs: Date.now(), meetsRules: true, source: 'checkr' };
      await ref.set(update, { merge: true });
    }
    send(res, 200, { ok: true });
  });

  // Rider: report a driver they believe is impaired (zero-tolerance policy). Held off jobs at once.
  app.post('/api/v1/jobs/:id/report-impaired', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const job = (await db.collection('jobs').doc(String(req.params.id)).get()).data();
    if (!job || job.riderId !== user.uid) return send(res, 404, { error: 'Trip not found.' });
    if (!job.driverId) return send(res, 409, { error: 'No driver is assigned to this trip.' });
    const recent = job.status !== 'completed' || Date.now() - (job.completedAtMs ?? 0) < 24 * 3_600_000;
    if (!recent) return send(res, 409, { error: 'Reports must be made within 24 hours of the trip. Email support@stearsafe.com.' });
    await db.collection('users').doc(job.driverId).set({ zeroToleranceHold: { sinceMs: Date.now(), jobId: String(req.params.id) } }, { merge: true });
    await db.collection('incidents').add({ kind: 'zero_tolerance', jobId: String(req.params.id), driverId: job.driverId, riderId: user.uid, note: String(req.body?.note || '').slice(0, 500), atMs: Date.now(), status: 'open' });
    await db.collection('airportQueue').doc(job.driverId).delete().catch(() => {});
    send(res, 200, { ok: true, message: 'Thank you. The driver is off STEARSafe until we review this. If you are in danger, call 911.' });
  });

  // Franchise operator: territory totals for a month.
  app.get('/api/v1/franchise/dashboard', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const u = (await db.collection('users').doc(user.uid).get()).data() ?? {};
    if (!u.franchiseId) return send(res, 403, { error: 'This account is not a franchise operator.' });
    const t = (await db.collection('franchises').doc(u.franchiseId).get()).data();
    if (!t) return send(res, 404, { error: 'Territory not found.' });
    const month = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : new Date().toISOString().slice(0, 7);
    const from = Date.parse(`${month}-01T00:00:00Z`);
    const to = new Date(from);
    to.setUTCMonth(to.getUTCMonth() + 1);
    const snap = await db.collection('franchiseLedger').where('franchiseId', '==', u.franchiseId).get();
    const rows = snap.docs.map((d) => d.data()).filter((r) => r.completedAtMs >= from && r.completedAtMs < to.getTime());
    const sum = (k: string) => rows.reduce((s, r) => s + (r[k] ?? 0), 0);
    const byType: Record<string, number> = {};
    for (const r of rows) byType[r.type] = (byType[r.type] ?? 0) + 1;
    send(res, 200, {
      territory: { name: t.name, radiusMiles: t.radiusMiles, sharePct: t.sharePct },
      month,
      jobs: rows.length,
      byType,
      grossCents: sum('fareCents'),
      platformFeeCents: sum('platformFeeCents'),
      franchiseCents: sum('franchiseCents'),
      recent: rows.sort((a, b) => b.completedAtMs - a.completedAtMs).slice(0, 25).map((r) => ({ jobId: r.jobId, type: r.type, completedAtMs: r.completedAtMs, fareCents: r.fareCents, franchiseCents: r.franchiseCents })),
    });
  });
}
