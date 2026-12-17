// STEARSafe licensing for partner companies (Uber, Lyft, fleets, medical and school transport, delivery).
//
// - STEARSafe admins (account IDs in STEARSAFE_ADMIN_UIDS) add a partner, pick the modules it licenses,
//   and get its API key once. Only a hash of the key is stored.
// - The partner's servers call /api/partner/v1/* with header "x-stearsafe-key".
// - A partner sees a driver's safety status only after that driver says yes in the STEARSafe app
//   (invite link → consent). The driver can take it back at any time.
// - Partners report each trip; STEARSafe records the 8% royalty and, with the insurance module,
//   returns the per-trip insurance amounts.
//
// Firestore: partners/{id}, partnerInvites/{token}, partnerDrivers/{partnerId__uid}, partnerUsage/{partnerId__tripId}
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { firebase, send, requireUser, clean, num } from './v1.ts';
import { loadSafety } from './safety.ts';
import { settle, checkDue } from '../shared/safety/restartHold.ts';
import { MODULES, isModule, upfrontTier, royaltyCents, driverClearance, type ModuleKey } from '../shared/partners/licensing.ts';
import { tripInsuranceQuote, pickupLegInsuranceCents } from '../shared/trip/tripInsurance.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const INVITE_DAYS = 14;
const month = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 7);
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const newKey = () => `ssk_live_${crypto.randomBytes(24).toString('base64url')}`;

export function isAdminUid(uid: string): boolean {
  return (process.env.STEARSAFE_ADMIN_UIDS || '').split(',').map((s) => s.trim()).filter(Boolean).includes(uid);
}

async function requireAdmin(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return null;
  if (!isAdminUid(user.uid)) {
    send(res, 403, { error: 'Only STEARSafe staff can manage partner companies.' });
    return null;
  }
  return user;
}

/** Partner API: find the partner by its key. */
async function requirePartner(req: Request, res: Response): Promise<{ id: string; data: Record<string, any> } | null> {
  const fb = firebase();
  if (!fb) {
    send(res, 503, { error: 'Not configured.' });
    return null;
  }
  const key = String(req.headers['x-stearsafe-key'] || '');
  if (!key.startsWith('ssk_')) {
    send(res, 401, { error: 'Missing or invalid x-stearsafe-key header.' });
    return null;
  }
  const snap = await fb.db.collection('partners').where('keyHash', '==', sha(key)).get();
  const doc = snap.docs[0];
  if (!doc || doc.data().status !== 'active') {
    send(res, 401, { error: 'This key is not active.' });
    return null;
  }
  return { id: doc.id, data: doc.data() };
}

async function monthSummary(db: Firestore, partnerId: string, m = month()) {
  const snap = await db.collection('partnerUsage').where('partnerId', '==', partnerId).where('month', '==', m).get();
  let trips = 0, grossCents = 0, royalty = 0;
  for (const d of snap.docs) {
    const u = d.data();
    trips++;
    grossCents += u.grossCents ?? 0;
    royalty += u.royaltyCents ?? 0;
  }
  return { month: m, trips, grossCents, royaltyCents: royalty };
}

function publicPartner(id: string, p: Record<string, any>) {
  return {
    id,
    name: p.name,
    kind: p.kind,
    status: p.status,
    modules: p.modules,
    driverCount: p.driverCount,
    tier: p.tier,
    upfrontCents: p.upfrontCents,
    unitsIncluded: p.unitsIncluded,
    unitsUsed: p.unitsUsed ?? 0,
    royaltyPct: p.royaltyPct,
  };
}

async function hasVehicleGuard(db: Firestore, uid: string): Promise<boolean> {
  const [owned, rented] = await Promise.all([
    db.collection('vehicles').where('ownerId', '==', uid).get(),
    db.collection('vehicles').where('renterId', '==', uid).get(),
  ]);
  return [...owned.docs, ...rented.docs].some((d) => d.data().guard?.paired === true);
}

async function safetyFor(db: Firestore, uid: string, modules: ModuleKey[]) {
  const s = await loadSafety(uid);
  const hold = settle(s.hold).hold;
  return driverClearance(
    {
      hasBaseline: !!s.baseline,
      holdActive: hold.status !== 'none',
      checkDue: checkDue(s.lastPassAtMs ?? null, hold).due,
      lastPassAtMs: s.lastPassAtMs ?? null,
      vehicleGuard: modules.includes('vehicle_guard') ? await hasVehicleGuard(db, uid) : false,
    },
    modules,
  );
}

const KINDS = ['tnc', 'fleet', 'medical', 'school', 'delivery', 'taxi', 'other'];

export function registerPartnerRoutes(app: Express) {
  // ── STEARSafe staff ──────────────────────────────────────────────────────────
  app.get('/api/v1/admin/partners', async (req: Request, res: Response) => {
    if (!(await requireAdmin(req, res))) return;
    const { db } = firebase()!;
    const snap = await db.collection('partners').get();
    const partners = await Promise.all(snap.docs.map(async (d) => ({ ...publicPartner(d.id, d.data()), thisMonth: await monthSummary(db, d.id) })));
    send(res, 200, { partners, modules: MODULES });
  });

  app.post('/api/v1/admin/partners', async (req: Request, res: Response) => {
    const user = await requireAdmin(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const name = clean(req.body?.name, 80);
    if (!name) return send(res, 400, { error: 'Enter the company name.' });
    const modules = (Array.isArray(req.body?.modules) ? req.body.modules : []).filter(isModule);
    if (!modules.length) return send(res, 400, { error: 'Choose at least one module.' });
    const driverCount = Math.max(1, Math.min(10_000_000, Math.round(num(req.body?.driverCount) ?? 1)));
    const t = upfrontTier(driverCount);
    const key = newKey();
    const ref = db.collection('partners').doc();
    const doc = {
      name,
      kind: KINDS.includes(req.body?.kind) ? req.body.kind : 'other',
      modules: [...new Set(modules)],
      driverCount,
      tier: t.tier,
      upfrontCents: t.upfrontCents,
      unitsIncluded: t.units,
      unitsUsed: 0,
      royaltyPct: 8,
      status: 'active',
      keyHash: sha(key),
      createdBy: user.uid,
      createdAtMs: Date.now(),
    };
    await ref.set(doc);
    send(res, 201, { partner: publicPartner(ref.id, doc), apiKey: key, note: 'Copy this key now. It will not be shown again.' });
  });

  app.post('/api/v1/admin/partners/:id/key', async (req: Request, res: Response) => {
    if (!(await requireAdmin(req, res))) return;
    const { db } = firebase()!;
    const ref = db.collection('partners').doc(String(req.params.id));
    if (!(await ref.get()).exists) return send(res, 404, { error: 'Partner not found.' });
    const key = newKey();
    await ref.update({ keyHash: sha(key), keyRotatedAtMs: Date.now() });
    send(res, 200, { apiKey: key, note: 'The old key stopped working.' });
  });

  app.post('/api/v1/admin/partners/:id/status', async (req: Request, res: Response) => {
    if (!(await requireAdmin(req, res))) return;
    const { db } = firebase()!;
    const status = req.body?.status === 'paused' ? 'paused' : 'active';
    await db.collection('partners').doc(String(req.params.id)).update({ status });
    send(res, 200, { ok: true, status });
  });

  // ── Partner companies (API key) ──────────────────────────────────────────────
  app.get('/api/partner/v1/me', async (req: Request, res: Response) => {
    const p = await requirePartner(req, res);
    if (!p) return;
    send(res, 200, { partner: publicPartner(p.id, p.data), thisMonth: await monthSummary(firebase()!.db, p.id) });
  });

  // A link the partner sends its driver; the driver says yes in STEARSafe before anything is shared.
  app.post('/api/partner/v1/driver-invites', async (req: Request, res: Response) => {
    const p = await requirePartner(req, res);
    if (!p) return;
    const externalDriverId = clean(req.body?.externalDriverId, 100);
    if (!externalDriverId) return send(res, 400, { error: 'externalDriverId is required.' });
    const token = crypto.randomBytes(18).toString('base64url');
    await firebase()!.db.collection('partnerInvites').doc(token).set({ partnerId: p.id, partnerName: p.data.name, externalDriverId, expiresAtMs: Date.now() + INVITE_DAYS * 86_400_000, usedBy: null });
    send(res, 201, { link: `${appUrl()}/?joinPartner=${token}`, expiresInDays: INVITE_DAYS });
  });

  app.get('/api/partner/v1/drivers/:externalDriverId/safety', async (req: Request, res: Response) => {
    const p = await requirePartner(req, res);
    if (!p) return;
    const { db } = firebase()!;
    const link = (await db.collection('partnerDrivers').where('partnerId', '==', p.id).where('externalDriverId', '==', String(req.params.externalDriverId)).get()).docs[0];
    if (!link) return send(res, 404, { error: 'This driver hasn’t linked their STEARSafe account to your company, or took it back.' });
    send(res, 200, await safetyFor(db, link.data().uid, p.data.modules));
  });

  // Report a trip: records the royalty; with trip_insurance, returns the per-trip insurance; with a driver, returns clearance.
  app.post('/api/partner/v1/trips', async (req: Request, res: Response) => {
    const p = await requirePartner(req, res);
    if (!p) return;
    const { db } = firebase()!;
    const tripId = clean(req.body?.externalTripId, 100);
    if (!tripId) return send(res, 400, { error: 'externalTripId is required.' });
    const grossCents = Math.max(0, Math.round(num(req.body?.grossCents) ?? 0));
    const miles = Math.max(0, num(req.body?.miles) ?? 0);
    const minutes = Math.max(0, num(req.body?.minutes) ?? 0);
    const usageRef = db.collection('partnerUsage').doc(`${p.id}__${tripId}`.slice(0, 900));
    const out: Record<string, unknown> = {};
    if (p.data.modules.includes('trip_insurance')) {
      const ins = tripInsuranceQuote(miles, minutes, Date.now());
      const p2 = pickupLegInsuranceCents(Math.max(0, num(req.body?.pickupMiles) ?? 0), Math.max(0, num(req.body?.pickupMinutes) ?? 0), ins.night);
      out.insurance = { riderCents: ins.riderCents, driverCents: ins.driverP3Cents + p2, night: ins.night };
    }
    const externalDriverId = clean(req.body?.externalDriverId, 100);
    if (externalDriverId) {
      const link = (await db.collection('partnerDrivers').where('partnerId', '==', p.id).where('externalDriverId', '==', externalDriverId).get()).docs[0];
      out.driver = link ? await safetyFor(db, link.data().uid, p.data.modules) : { cleared: false, reasons: ['Driver not linked to STEARSafe.'] };
    }
    const result = await db.runTransaction(async (tx) => {
      const existing = (await tx.get(usageRef)).data();
      if (existing) return { duplicate: true, royaltyCents: existing.royaltyCents };
      const pref = db.collection('partners').doc(p.id);
      const cur = (await tx.get(pref)).data() ?? {};
      const royalty = royaltyCents(grossCents);
      tx.set(usageRef, { partnerId: p.id, tripId, grossCents, royaltyCents: royalty, miles, minutes, month: month(), atMs: Date.now(), ...(out.insurance ? { insurance: out.insurance } : {}) });
      tx.update(pref, { unitsUsed: (cur.unitsUsed ?? 0) + 1 });
      return { duplicate: false, royaltyCents: royalty, unitsLeft: Math.max(0, (cur.unitsIncluded ?? 0) - (cur.unitsUsed ?? 0) - 1) };
    });
    send(res, result.duplicate ? 200 : 201, { ...result, ...out });
  });

  // ── Drivers (STEARSafe app) ──────────────────────────────────────────────────
  app.get('/api/v1/partner-invites/:token', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const inv = (await firebase()!.db.collection('partnerInvites').doc(String(req.params.token)).get()).data();
    if (!inv || inv.usedBy || inv.expiresAtMs < Date.now()) return send(res, 404, { error: 'This link has expired or was already used. Ask the company for a new one.' });
    const partner = (await firebase()!.db.collection('partners').doc(inv.partnerId).get()).data();
    send(res, 200, { partnerName: inv.partnerName, modules: MODULES.filter((m) => partner?.modules?.includes(m.key)) });
  });

  app.post('/api/v1/partner-links', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const token = clean(req.body?.token, 64);
    const ref = db.collection('partnerInvites').doc(token);
    const result = await db.runTransaction(async (tx) => {
      const inv = (await tx.get(ref)).data();
      if (!inv || inv.usedBy || inv.expiresAtMs < Date.now()) return { error: 'This link has expired or was already used.' };
      tx.set(db.collection('partnerDrivers').doc(`${inv.partnerId}__${user.uid}`), { partnerId: inv.partnerId, partnerName: inv.partnerName, uid: user.uid, externalDriverId: inv.externalDriverId, consentAtMs: Date.now() });
      tx.update(ref, { usedBy: user.uid });
      return { ok: true, partnerName: inv.partnerName };
    });
    send(res, 'error' in result ? 409 : 200, result);
  });

  app.get('/api/v1/partner-links', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const snap = await firebase()!.db.collection('partnerDrivers').where('uid', '==', user.uid).get();
    send(res, 200, { links: snap.docs.map((d) => ({ partnerId: d.data().partnerId, partnerName: d.data().partnerName, sinceMs: d.data().consentAtMs })) });
  });

  app.post('/api/v1/partner-links/:partnerId/remove', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    await firebase()!.db.collection('partnerDrivers').doc(`${String(req.params.partnerId)}__${user.uid}`).delete();
    send(res, 200, { ok: true });
  });
}

