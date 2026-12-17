// Vehicle Guard API: vehicle registration, start / last-known locations, the stationary-only starter lock,
// owner-controlled sharing with insurers, lenders and city agencies, and an access log the owner can see.
//
// Data (all server-only; Firestore rules deny every client read and write):
//   vehicles/{id}                    owner, VIN, guard module, lock state, last start/park records
//   vehicles/{id}/events/{id}        every start/park record
//   vehicles/{id}/commands/{id}      lock/unlock commands waiting for the Guard module
//   vehicles/{id}/access/{id}        who looked at or acted on the vehicle (shown to the owner)
//   vehicleGrants/{id}               the owner's sharing choices, one per partner organization
//   vins/{vin}                       one registration per VIN
//   partnerOrgs/{id}                 approved insurers, lenders and agencies (added by scripts/approve-partner.ts)
import { pruneSub } from './cleanup.ts';
import { RETENTION } from '../shared/privacy/retention.ts';
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser, clean } from './v1.ts';
import { loadSafety } from './safety.ts';
import { raiseAlert } from './vehicleAlerts.ts';
import { LOAN_STATUSES, type LoanStatus } from '../shared/guard/alerts.ts';
import { FAMILY_DRIVERS, canDrive, cleanUntil, currentDrivers } from '../shared/vehicle/familyDrivers.ts';
import { VALET, cleanMinutes, valetAction } from '../shared/vehicle/valet.ts';
import {
  PARTY_TYPES,
  canLock,
  lenderMayLock,
  normalizeVin,
  parseLocationEvent,
  partnerView,
  signCommand,
  type GuardState,
  type LocationEvent,
  type PartyType,
} from './vehicleRules.ts';

const UNLOCK_REAUTH_MINUTES = 10;

function now() {
  return Date.now();
}

async function logAccess(vehicleId: string, entry: { who: string; whoName: string; action: string; detail?: string }) {
  const fb = firebase();
  if (!fb) return;
  const log = fb.db.collection('vehicles').doc(vehicleId).collection('access');
  await log.add({ ...entry, atMs: now() });
  await pruneSub(log, 'atMs', RETENTION.vehicleAccessLogDays).catch(() => {});
}

/** Loads a vehicle the signed-in user owns, or sends 404. */
async function ownedVehicle(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return null;
  const fb = firebase()!;
  const ref = fb.db.collection('vehicles').doc(String(req.params.id));
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerId !== user.uid) {
    send(res, 404, { error: 'Vehicle not found.' });
    return null;
  }
  return { user, ref, data: snap.data()! };
}

/** A vehicle the signed-in user owns, or one they're a family/guest driver of right now. Else 404. */
async function controlledVehicle(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return null;
  const ref = firebase()!.db.collection('vehicles').doc(String(req.params.id));
  const snap = await ref.get();
  const data = snap.data();
  const isOwner = data?.ownerId === user.uid;
  if (!data || (!isOwner && !canDrive(data.familyDrivers, user.uid, now()))) {
    send(res, 404, { error: 'Vehicle not found.' });
    return null;
  }
  const whoName = isOwner ? 'You' : String(data.familyDrivers[user.uid].firstName || 'Family driver');
  return { user, ref, data, isOwner, whoName };
}

/** The signed-in user's approved partner organization, or sends 403. */
async function partnerOrg(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return null;
  const fb = firebase()!;
  const profile = (await fb.db.collection('users').doc(user.uid).get()).data();
  const orgId = profile?.partnerOrgId;
  const org = orgId ? (await fb.db.collection('partnerOrgs').doc(orgId).get()).data() : null;
  if (!org || org.approved !== true || !PARTY_TYPES.includes(org.type)) {
    send(res, 403, { error: 'This account is not an approved STEARSafe partner.' });
    return null;
  }
  return { user, orgId: orgId as string, org: org as { name: string; type: PartyType } };
}

async function activeGrant(vehicleId: string, orgId: string) {
  const fb = firebase()!;
  const q = await fb.db.collection('vehicleGrants').where('vehicleId', '==', vehicleId).where('partnerOrgId', '==', orgId).where('active', '==', true).limit(1).get();
  return q.empty ? null : { ref: q.docs[0].ref, data: q.docs[0].data() };
}

/** Seconds a signed command stays valid for the Guard module. */
const COMMAND_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Queues a lock or unlock command for the Guard module (it is not "locked" until the module confirms).
 * The server signs every command with the module's pairing secret, so the module can tell a real command
 * from one a phone made up: HMAC-SHA256(secret, "commandId:action:expiresAtMs").
 */
export async function queueVehicleCommand(
  vehicleRef: FirebaseFirestore.DocumentReference,
  action: 'lock' | 'unlock' | `valet${number}`,
  requestedBy: string,
  lockReason: 'owner' | 'lender' | 'safety_hold' | 'valet' | null = 'owner'
) {
  const cmd = await vehicleRef.collection('commands').add({ action, status: 'pending', requestedBy, lockReason, createdAtMs: now(), expiresAtMs: now() + COMMAND_TTL_MS });
  await pruneSub(vehicleRef.collection('commands'), 'createdAtMs', RETENTION.vehicleCommandDays).catch(() => {});
  await vehicleRef.update({ pendingCommandId: cmd.id, updatedAtMs: now() });
  return cmd.id;
}


async function queueLock(vehicleRef: FirebaseFirestore.DocumentReference, requestedBy: string, lockReason: 'owner' | 'lender' = 'owner') {
  return queueVehicleCommand(vehicleRef, 'lock', requestedBy, lockReason);
}

function publicVehicle(id: string, v: FirebaseFirestore.DocumentData) {
  return {
    id,
    nickname: v.nickname,
    make: v.make,
    model: v.model,
    year: v.year,
    plate: v.plate,
    vinLast6: String(v.vin || '').slice(-6),
    guard: { paired: !!v.guard?.paired, tier: v.guard?.tier ?? null, moduleId: v.guard?.moduleId ?? null },
    locked: !!v.locked,
    lockReason: v.lockReason ?? null,
    restartHold: v.restartHold?.active ? { reason: v.restartHold.reason, sinceMs: v.restartHold.sinceMs } : null,
    pendingCommandId: v.pendingCommandId ?? null,
    valet: v.valet ? { endsAtMs: v.valet.endsAtMs, minutes: v.valet.minutes, status: v.valet.status, armed: !!v.valet.armed } : null,
    stolen: !!v.stolen,
    policeReportNumber: v.policeReportNumber ?? null,
    liveLoc: v.liveLoc ?? null,
    guardFlags: v.guardFlags ?? null,
    lastEvent: v.lastEvent ?? null,
    startEvent: v.startEvent ?? null,
    parkEvent: v.parkEvent ?? null,
  };
}

export function registerVehicleRoutes(app: Express) {
  // ── Owner: list and add vehicles ──────────────────────────────────────────
  app.get('/api/v1/vehicles', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const fb = firebase()!;
    const snap = await fb.db.collection('vehicles').where('ownerId', '==', user.uid).get();
    const vehicles = await Promise.all(
      snap.docs.map(async (d) => {
        const [grants, access] = await Promise.all([
          fb.db.collection('vehicleGrants').where('vehicleId', '==', d.id).where('active', '==', true).get(),
          d.ref.collection('access').orderBy('atMs', 'desc').limit(20).get(),
        ]);
        return {
          ...publicVehicle(d.id, d.data()),
          grants: grants.docs.map((g) => ({ id: g.id, ...g.data() })),
          access: access.docs.map((a) => ({ id: a.id, ...a.data() })),
        };
      })
    );
    // Cars someone shared with me as a family or guest driver: only what I need to lock and unlock it.
    const shared = await fb.db.collection('vehicles').where(`familyDrivers.${user.uid}.addedAtMs`, '>', 0).get();
    const familyCars = shared.docs
      .filter((d) => canDrive(d.data().familyDrivers, user.uid, now()))
      .map((d) => {
        const v = d.data();
        return { id: d.id, nickname: v.nickname, make: v.make, model: v.model, plate: v.plate, locked: !!v.locked, pendingCommandId: v.pendingCommandId ?? null, guard: { paired: !!v.guard?.paired, tier: v.guard?.tier ?? null }, untilMs: v.familyDrivers[user.uid].untilMs ?? null, role: 'family' };
      });
    send(res, 200, { vehicles: vehicles.map((v, i) => ({ ...v, familyDrivers: currentDrivers(snap.docs[i].data().familyDrivers, now()) })), familyCars });
  });

  // ── Owner: valet mode. The valet gets N minutes (25 by default); then the car locks once it's parked. ──
  app.post('/api/v1/vehicles/:id/valet/start', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    if (!v.data.guard?.paired) return send(res, 409, { error: 'Valet mode needs a Guard module installed in this car.' });
    if (v.data.stolen) return send(res, 409, { error: 'This car is reported stolen.' });
    if (v.data.pendingCommandId) return send(res, 409, { error: 'Another command is still waiting for the Guard module. Try again in a minute.' });
    const minutes = cleanMinutes(req.body?.minutes);
    if (!minutes) return send(res, 400, { error: `Pick ${VALET.minMinutes} to ${VALET.maxMinutes} minutes.` });
    // Starting valet mode also unlocks the car for the valet, so it needs a fresh sign-in like Unlock.
    if (v.data.locked) {
      const decoded = await getAuth(firebase()!.app).verifyIdToken(String(req.headers.authorization || '').replace(/^Bearer /, ''));
      if (now() / 1000 - decoded.auth_time > UNLOCK_REAUTH_MINUTES * 60) return send(res, 401, { error: 'For your safety, sign in again to unlock for the valet.', code: 'reauth' });
    }
    const last = v.data.liveLoc ?? v.data.lastEvent ?? null;
    const startLoc = last && Number.isFinite(last.lat) && Number.isFinite(last.lng) ? { lat: last.lat, lng: last.lng } : null;
    const commandId = await queueVehicleCommand(v.ref, valetAction(minutes) as `valet${number}`, v.user.uid, null);
    await v.ref.update({ valet: { startedAtMs: now(), endsAtMs: now() + minutes * 60_000, minutes, startLoc, status: 'active', armed: false, told: {} } });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: `valet mode on (${minutes} minutes)` });
    const lte = v.data.guard?.tier === 'lte';
    send(res, 200, {
      commandId,
      minutes,
      message: lte
        ? `Valet mode is on. The valet has ${minutes} minutes to park. Then the car locks once it's parked, until you unlock it. You can see where it is until then.`
        : `Valet mode is on. Keep STEARSafe open near the car for a moment so your phone can pass it to the Guard module. With a Bluetooth-only module you won't see the car's location, and you'll need to be at the car to unlock it.`,
    });
  });

  // ── Owner: cancel valet mode without unlocking (for example the valet never took the car) ──
  app.post('/api/v1/vehicles/:id/valet/end', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    if (!v.data.valet) return send(res, 200, { ok: true });
    await v.ref.update({ valet: FieldValue.delete(), liveLoc: v.data.stolen ? v.data.liveLoc ?? null : null });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: 'valet mode ended' });
    send(res, 200, { ok: true, locked: !!v.data.locked });
  });

  // ── Owner: invite a family or guest driver by link (adults with their own STEARSafe account) ──
  app.post('/api/v1/vehicles/:id/family/invite', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    if (currentDrivers(v.data.familyDrivers, now()).length >= FAMILY_DRIVERS.max) return send(res, 409, { error: `Up to ${FAMILY_DRIVERS.max} family or guest drivers per car.` });
    const untilMs = cleanUntil(req.body?.untilMs, now());
    if (untilMs === 'bad') return send(res, 400, { error: 'Pick an end date between 1 hour and 1 year from now, or no end date.' });
    const token = crypto.randomBytes(16).toString('hex');
    const inv = await firebase()!.db.collection('carDriverInvites').add({ vehicleId: v.ref.id, ownerId: v.user.uid, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), untilMs, expiresAtMs: now() + FAMILY_DRIVERS.inviteHours * 3_600_000 });
    const base = (process.env.PUBLIC_APP_URL || process.env.APP_URL || '').replace(/\/+$/, '');
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: 'family driver invited' });
    send(res, 201, { link: `${base}/?carInvite=${inv.id}.${token}`, expiresInHours: FAMILY_DRIVERS.inviteHours });
  });

  // ── The invited person accepts (signed in; adults only; not the owner) ──
  app.post('/api/v1/car-invites/:key/accept', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const [id, token] = String(req.params.key || '').split('.');
    if (!id || !token || !/^[\w-]{1,64}$/.test(id)) return send(res, 404, { error: 'This invite isn’t valid.' });
    const iref = db.collection('carDriverInvites').doc(id);
    const inv = (await iref.get()).data();
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    if (!inv || inv.tokenHash.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(inv.tokenHash), Buffer.from(hash))) return send(res, 404, { error: 'This invite isn’t valid.' });
    if (now() > inv.expiresAtMs) { await iref.delete(); return send(res, 410, { error: 'This invite has expired. Ask the owner for a new one.' }); }
    if (inv.ownerId === user.uid) return send(res, 409, { error: 'This is your own car.' });
    const me = (await db.collection('users').doc(user.uid).get()).data();
    if (!me) return send(res, 400, { error: 'Please finish your profile first.' });
    if (me.ageGroup === 'teen') return send(res, 403, { error: 'Family drivers must be 18 or older.' });
    const vref = db.collection('vehicles').doc(inv.vehicleId);
    const v = (await vref.get()).data();
    if (!v) { await iref.delete(); return send(res, 404, { error: 'This car is no longer in STEARSafe.' }); }
    const firstName = String(me.name || '').split(' ')[0] || 'Family driver';
    await vref.update({ [`familyDrivers.${user.uid}`]: { firstName, addedAtMs: now(), untilMs: inv.untilMs ?? null } });
    await iref.delete();
    await logAccess(vref.id, { who: user.uid, whoName: firstName, action: 'became a family driver' });
    send(res, 200, { ok: true, vehicle: { id: vref.id, nickname: v.nickname, make: v.make, model: v.model } });
  });

  // ── Owner removes a family driver, or a family driver leaves ──
  app.post('/api/v1/vehicles/:id/family/:uid/remove', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const vref = firebase()!.db.collection('vehicles').doc(String(req.params.id));
    const v = (await vref.get()).data();
    const target = String(req.params.uid);
    if (!v || (v.ownerId !== user.uid && target !== user.uid) || !v.familyDrivers?.[target]) return send(res, 404, { error: 'Not found.' });
    await vref.update({ [`familyDrivers.${target}`]: FieldValue.delete() });
    await logAccess(vref.id, { who: user.uid, whoName: v.ownerId === user.uid ? 'You' : String(v.familyDrivers[target].firstName), action: v.ownerId === user.uid ? 'family driver removed' : 'family driver left' });
    send(res, 200, { ok: true });
  });

  app.post('/api/v1/vehicles', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const fb = firebase()!;
    const vin = normalizeVin(req.body?.vin);
    if (!vin) return send(res, 400, { error: 'Enter the 17-character VIN (it never contains I, O or Q).' });
    if (req.body?.ownershipConfirmed !== true) {
      return send(res, 400, { error: 'Confirm that you own or lease this vehicle. Tracking a vehicle without the owner’s consent is a crime in Michigan.' });
    }
    const year = Number(req.body?.year);
    const vinRef = fb.db.collection('vins').doc(vin);
    const vehicleRef = fb.db.collection('vehicles').doc();
    try {
      await fb.db.runTransaction(async (tx) => {
        if ((await tx.get(vinRef)).exists) throw new Error('VIN_TAKEN');
        tx.set(vinRef, { vehicleId: vehicleRef.id, ownerId: user.uid, createdAtMs: now() });
        tx.set(vehicleRef, {
          ownerId: user.uid,
          vin,
          nickname: clean(req.body?.nickname, 40) || 'My vehicle',
          make: clean(req.body?.make, 30),
          model: clean(req.body?.model, 30),
          year: Number.isInteger(year) && year > 1950 && year < 2100 ? year : null,
          plate: clean(req.body?.plate, 12).toUpperCase(),
          ownershipConfirmedAtMs: now(),
          guard: { paired: false, tier: null, moduleId: null },
          locked: false,
          stolen: false,
          createdAtMs: now(),
          updatedAtMs: now(),
        });
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'VIN_TAKEN') {
        return send(res, 409, { error: 'This VIN is already registered. If you own it, contact support with your title or registration.' });
      }
      throw err;
    }
    await logAccess(vehicleRef.id, { who: user.uid, whoName: 'You', action: 'registered' });
    send(res, 200, { id: vehicleRef.id });
  });

  app.delete('/api/v1/vehicles/:id', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const fb = firebase()!;
    const grants = await fb.db.collection('vehicleGrants').where('vehicleId', '==', v.ref.id).get();
    const batch = fb.db.batch();
    grants.docs.forEach((g) => batch.update(g.ref, { active: false, revokedAtMs: now() }));
    batch.delete(fb.db.collection('vins').doc(v.data.vin));
    batch.delete(v.ref);
    await batch.commit();
    send(res, 200, { deleted: true });
  });

  // ── Owner: start / park records (GPS from the phone, or from an LTE module) ──
  app.post('/api/v1/vehicles/:id/events', async (req, res) => {
    // The owner's phone, or the trusted contact driving it home (safe way home). The hold stays the holder's.
    const user = await requireUser(req, res);
    if (!user) return;
    const ref = firebase()!.db.collection('vehicles').doc(String(req.params.id));
    const data = (await ref.get()).data();
    if (!data || (data.ownerId !== user.uid && data.handoff?.contactUid !== user.uid && !canDrive(data.familyDrivers, user.uid, now()))) return send(res, 404, { error: 'Vehicle not found.' });
    const v = { user: { uid: data.ownerId as string }, ref, data };
    const ev = parseLocationEvent(req.body);
    if ('error' in ev) return send(res, 400, ev);
    // Commit a safety countdown that ended while the phone was offline, then use the fresh vehicle record.
    if (ev.type === 'park') {
      await loadSafety(v.user.uid);
      v.data = (await v.ref.get()).data()!;
    }
    const update: Record<string, unknown> = { lastEvent: ev, updatedAtMs: now() };
    if (!v.data.stolen) update.liveLoc = null; // a normal start/park ends any tow or missing-module tracking
    update[ev.type === 'start' ? 'startEvent' : 'parkEvent'] = ev;
    // Location history: kept 7 days only (the latest start/park stays on the vehicle record).
    await v.ref.collection('events').add({ ...ev, savedAtMs: now(), source: clean(req.body?.source, 20) || 'phone' });
    await pruneSub(v.ref.collection('events'), 'savedAtMs', 7).catch(() => {});
    await v.ref.update(update);
    // Patent claim 1: "restrict engine restart upon vehicle halt". When a safety hold is on, the lock is
    // queued the moment the vehicle reports it is parked with the engine off. Never while it is moving.
    let restartHoldLock = false;
    if (ev.type === 'park' && v.data.restartHold?.active && !v.data.locked && !v.data.pendingCommandId) {
      const check = canLock(v.data.guard as GuardState, ev, false);
      if (check.ok) {
        await queueVehicleCommand(v.ref, 'lock', 'safety-hold', 'safety_hold');
        await logAccess(v.ref.id, { who: 'safety', whoName: 'STEARSafe safety check', action: 'restart lock queued at park' });
        restartHoldLock = true;
      }
    }
    send(res, 200, { recorded: ev, restartHoldLock });
  });

  // ── Owner: pair the Guard module (done with the installer) ────────────────
  app.post('/api/v1/vehicles/:id/guard/pair', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const moduleId = clean(req.body?.moduleId, 64);
    const tier = req.body?.tier === 'lte' ? 'lte' : req.body?.tier === 'bt' ? 'bt' : null;
    const secret = typeof req.body?.pairingSecret === 'string' ? req.body.pairingSecret.trim() : '';
    if (!moduleId || !tier || secret.length < 32) {
      return send(res, 400, { error: 'Enter the module ID, its type, and the pairing code from your installer.' });
    }
    await v.ref.update({ guard: { paired: true, tier, moduleId }, guardSecret: secret, updatedAtMs: now() });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: 'paired Guard module', detail: moduleId });
    send(res, 200, { paired: true });
  });

  // ── Owner: lock (stationary only) ──────────────────────────────────────────
  app.post('/api/v1/vehicles/:id/lock', async (req, res) => {
    const v = await controlledVehicle(req, res);
    if (!v) return;
    const check = canLock(v.data.guard as GuardState, v.data.lastEvent as LocationEvent | null, !!v.data.locked);
    if (!check.ok) {
      await logAccess(v.ref.id, { who: v.user.uid, whoName: v.whoName, action: 'lock refused', detail: check.reason });
      return send(res, 409, { error: check.reason, code: check.code });
    }
    const commandId = await queueLock(v.ref, v.user.uid);
    await logAccess(v.ref.id, { who: v.user.uid, whoName: v.whoName, action: 'lock requested' });
    send(res, 200, {
      status: 'pending',
      commandId,
      message:
        v.data.guard?.tier === 'lte'
          ? 'Lock sent to the Guard module. It takes effect when the module confirms.'
          : 'Lock is waiting. Open STEARSafe near the vehicle so your phone can pass it to the Guard module.',
    });
  });

  // ── Owner: unlock (needs a fresh sign-in, on top of the phone's Face ID / fingerprint) ──
  app.post('/api/v1/vehicles/:id/unlock', async (req, res) => {
    const v = await controlledVehicle(req, res);
    if (!v) return;
    // A family driver under a safety hold (failed voice check) can't unlock someone else's car either.
    const myHold = v.isOwner ? 'none' : ((await loadSafety(v.user.uid)).hold?.status ?? 'none');
    if (myHold !== 'none') {
      await logAccess(v.ref.id, { who: v.user.uid, whoName: v.whoName, action: 'unlock refused', detail: 'safety hold' });
      return send(res, 403, { error: 'Your safety hold is on, so you can’t unlock this car right now. Take a STEARSafe ride instead.', code: 'safety_hold' });
    }
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const decoded = await getAuth(firebase()!.app).verifyIdToken(token);
    if (now() / 1000 - decoded.auth_time > UNLOCK_REAUTH_MINUTES * 60) {
      return send(res, 401, { error: 'For your safety, sign in again to unlock.', code: 'reauth' });
    }
    if (!v.data.locked && !v.data.pendingCommandId) return send(res, 409, { error: 'This vehicle is not locked.' });
    const commandId = await queueVehicleCommand(v.ref, 'unlock', v.user.uid, null);
    // Unlocking when you're ready for the car ends valet mode (and stops sharing its location).
    if (v.data.valet) await v.ref.update({ valet: FieldValue.delete(), liveLoc: v.data.stolen ? v.data.liveLoc ?? null : null });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: v.whoName, action: v.data.valet ? 'unlock requested (valet mode ended)' : 'unlock requested' });
    send(res, 200, { status: 'pending', commandId });
  });

  // ── Owner's phone: fetch the signed pending command to pass to the Guard module over Bluetooth ──
  app.get('/api/v1/vehicles/:id/guard/pending', async (req, res) => {
    // The owner's phone, or the trusted contact driving it home for an impaired driver (safe way home).
    const user = await requireUser(req, res);
    if (!user) return;
    const ref = firebase()!.db.collection('vehicles').doc(String(req.params.id));
    const data = (await ref.get()).data();
    if (!data || (data.ownerId !== user.uid && data.handoff?.contactUid !== user.uid && !canDrive(data.familyDrivers, user.uid, now()))) return send(res, 404, { error: 'Vehicle not found.' });
    const v = { ref, data };
    if (!v.data.pendingCommandId || !v.data.guardSecret) return send(res, 200, { command: null });
    const cmd = (await v.ref.collection('commands').doc(v.data.pendingCommandId).get()).data();
    if (!cmd || cmd.status !== 'pending') return send(res, 200, { command: null });
    const expiresAtMs = cmd.expiresAtMs ?? now() + COMMAND_TTL_MS;
    send(res, 200, {
      command: {
        commandId: v.data.pendingCommandId,
        action: cmd.action,
        expiresAtMs,
        signature: signCommand(v.data.guardSecret, v.data.pendingCommandId, cmd.action, expiresAtMs),
      },
    });
  });

  // ── The Guard module's signed confirmation (relayed by the phone, or sent by an LTE module) ──
  app.post('/api/v1/vehicles/:id/guard/confirm', async (req, res) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not set up.' });
    const ref = fb.db.collection('vehicles').doc(String(req.params.id));
    const v = (await ref.get()).data();
    const commandId = clean(req.body?.commandId, 64);
    const result = req.body?.result;
    const signature = typeof req.body?.signature === 'string' ? req.body.signature : '';
    if (!v?.guardSecret || !commandId || !['locked', 'unlocked', 'failed', 'valet'].includes(result)) return send(res, 400, { error: 'Bad confirmation.' });
    // The module signs "commandId:result" with the secret shared at pairing. A phone can't fake this.
    const expected = crypto.createHmac('sha256', v.guardSecret).update(`${commandId}:${result}`).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return send(res, 401, { error: 'Signature does not match this module.' });
    const cmdRef = ref.collection('commands').doc(commandId);
    const cmd = (await cmdRef.get()).data();
    if (!cmd || cmd.status !== 'pending') return send(res, 409, { error: 'No such pending command.' });
    await cmdRef.update({ status: result, confirmedAtMs: now() });
    const update: Record<string, unknown> = { pendingCommandId: null, updatedAtMs: now() };
    if (result === 'locked') {
      update.locked = true;
      update.lockReason = cmd.lockReason ?? 'owner';
    }
    if (result === 'unlocked') {
      update.locked = false;
      update.lockReason = null;
    }
    if (result === 'valet') {
      update.locked = false;
      update.lockReason = null;
      if (v.valet) update['valet.armed'] = true;
    }
    await ref.update(update);
    await logAccess(ref.id, { who: 'guard', whoName: 'Guard module', action: `confirmed: ${result}` });
    send(res, 200, { ok: true });
  });

  // ── Owner: stolen report (opens location to agencies the owner has added; tells the alert list and lender) ──
  app.post('/api/v1/vehicles/:id/stolen', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const stolen = req.body?.stolen === true;
    if (stolen === !!v.data.stolen) return send(res, 200, { stolen, alerts: null });
    const policeReportNumber = stolen ? clean(req.body?.policeReportNumber, 40) || null : null;
    await v.ref.update({ stolen, policeReportNumber, ...(stolen ? { stolenAtMs: now() } : { liveLoc: null, recoveredAtMs: now() }), updatedAtMs: now() });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: stolen ? 'reported stolen' : 'stolen report closed' });
    const alerts = await raiseAlert(v.ref, stolen ? 'stolen_reported' : 'recovered', { policeReport: policeReportNumber ?? v.data.policeReportNumber ?? null });
    send(res, 200, { stolen, alerts });
  });

  // ── Owner: sharing ─────────────────────────────────────────────────────────
  app.get('/api/v1/partners', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const type = String(req.query.type || '');
    if (!PARTY_TYPES.includes(type as PartyType)) return send(res, 400, { error: 'Unknown partner type.' });
    const snap = await firebase()!.db.collection('partnerOrgs').where('type', '==', type).where('approved', '==', true).get();
    send(res, 200, { partners: snap.docs.map((d) => ({ id: d.id, name: d.data().name, type })) });
  });

  app.post('/api/v1/vehicles/:id/grants', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const fb = firebase()!;
    const orgId = clean(req.body?.partnerOrgId, 64);
    const org = orgId ? (await fb.db.collection('partnerOrgs').doc(orgId).get()).data() : null;
    if (!org?.approved) return send(res, 400, { error: 'Choose an approved partner.' });
    const type = org.type as PartyType;
    const allowLock = type === 'lender' && req.body?.allowLock === true;
    // Lenders never see location while the loan is current; during a confirmed theft only if the owner agreed.
    const theftLocationConsent = type === 'lender' && req.body?.theftLocationConsent === true;
    if (allowLock && req.body?.disclosureConfirmed !== true) {
      return send(res, 400, { error: 'A lender can lock the starter only under a signed loan disclosure. Confirm you signed one.' });
    }
    if (await activeGrant(v.ref.id, orgId)) return send(res, 409, { error: 'You already share with this partner.' });
    const grant = await fb.db.collection('vehicleGrants').add({
      vehicleId: v.ref.id,
      ownerId: v.user.uid,
      partnerOrgId: orgId,
      partnerName: org.name,
      partyType: type,
      scope: type === 'lender' ? [] : ['location'],
      allowLock,
      theftLocationConsent,
      loanStatus: type === 'lender' ? 'current' : null,
      disclosureOnFile: allowLock,
      lockNoticeAtMs: null,
      active: true,
      createdAtMs: now(),
    });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: `shared with ${org.name}`, detail: type === 'lender' ? ['theft alerts', theftLocationConsent && 'location during a theft', allowLock && 'lock (loan disclosure)'].filter(Boolean).join(' + ') : 'location' });
    send(res, 200, { id: grant.id });
  });

  app.delete('/api/v1/vehicles/:id/grants/:grantId', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const ref = firebase()!.db.collection('vehicleGrants').doc(String(req.params.grantId));
    const g = (await ref.get()).data();
    if (!g || g.vehicleId !== v.ref.id) return send(res, 404, { error: 'Not found.' });
    if (g.allowLock) {
      // A loan disclosure is a contract term; the owner can't cancel it alone from the app.
      return send(res, 409, { error: 'Lock access under your loan agreement can only end when the loan is paid off or the lender releases it.' });
    }
    await ref.update({ active: false, revokedAtMs: now() });
    await logAccess(v.ref.id, { who: v.user.uid, whoName: 'You', action: `stopped sharing with ${g.partnerName}` });
    send(res, 200, { revoked: true });
  });

  // ── Partners (insurers, lenders, agencies) ────────────────────────────────
  app.get('/api/v1/partner/vehicles', async (req, res) => {
    const p = await partnerOrg(req, res);
    if (!p) return;
    const fb = firebase()!;
    const grants = await fb.db.collection('vehicleGrants').where('partnerOrgId', '==', p.orgId).where('active', '==', true).get();
    const vehicles = await Promise.all(
      grants.docs.map(async (g) => {
        const v = (await fb.db.collection('vehicles').doc(g.data().vehicleId).get()).data();
        if (!v) return null;
        return { id: g.data().vehicleId, nickname: v.nickname, make: v.make, model: v.model, year: v.year, plate: v.plate, stolen: !!v.stolen, policeReportNumber: v.stolen ? v.policeReportNumber ?? null : null, locked: !!v.locked, allowLock: !!g.data().allowLock, lockNoticeAtMs: g.data().lockNoticeAtMs ?? null, loanStatus: g.data().loanStatus ?? null, theftLocationConsent: !!g.data().theftLocationConsent };
      })
    );
    send(res, 200, { org: p.org, vehicles: vehicles.filter(Boolean) });
  });

  app.get('/api/v1/partner/vehicles/:id', async (req, res) => {
    const p = await partnerOrg(req, res);
    if (!p) return;
    const id = String(req.params.id);
    const grant = await activeGrant(id, p.orgId);
    if (!grant) return send(res, 404, { error: 'This vehicle is not shared with you.' });
    const v = (await firebase()!.db.collection('vehicles').doc(id).get()).data();
    if (!v) return send(res, 404, { error: 'Not found.' });
    const view = partnerView(p.org.type, v, grant.data);
    if (view.location) await logAccess(id, { who: p.user.uid, whoName: p.org.name, action: 'viewed location' });
    send(res, 200, { id, plate: v.plate, stolen: !!v.stolen, locked: !!v.locked, ...view });
  });

  // Lender: loan status. "current" closes location; 60+ days late or a repossession order opens it. The owner is told.
  app.post('/api/v1/partner/vehicles/:id/loan-status', async (req, res) => {
    const p = await partnerOrg(req, res);
    if (!p) return;
    const id = String(req.params.id);
    const grant = await activeGrant(id, p.orgId);
    if (p.org.type !== 'lender' || !grant) return send(res, 403, { error: 'Only the vehicle’s lender can do this.' });
    const status = req.body?.status as LoanStatus;
    if (!LOAN_STATUSES.includes(status)) return send(res, 400, { error: 'Choose current, 60+ days late, or repossession order.' });
    const reference = clean(req.body?.reference, 60);
    if (status === 'repo_order' && !reference) return send(res, 400, { error: 'Enter the repossession order or case number.' });
    if (status === grant.data.loanStatus) return send(res, 200, { loanStatus: status });
    await grant.ref.update({ loanStatus: status, loanStatusAtMs: now(), loanStatusRef: reference || null });
    await logAccess(id, { who: p.user.uid, whoName: p.org.name, action: `set loan status: ${status === 'current' ? 'current' : status === 'late_60' ? '60+ days late' : 'repossession order'}`, detail: reference || undefined });
    await raiseAlert(firebase()!.db.collection('vehicles').doc(id), 'loan_status', { loanStatus: status });
    send(res, 200, { loanStatus: status });
  });

  app.post('/api/v1/partner/vehicles/:id/lock-notice', async (req, res) => {
    const p = await partnerOrg(req, res);
    if (!p) return;
    const id = String(req.params.id);
    const grant = await activeGrant(id, p.orgId);
    if (p.org.type !== 'lender' || !grant?.data.allowLock) return send(res, 403, { error: 'Only a lender with a signed loan disclosure can send a lock notice.' });
    await grant.ref.update({ lockNoticeAtMs: now() });
    await logAccess(id, { who: p.user.uid, whoName: p.org.name, action: 'sent starter-lock notice', detail: `Lock allowed after ${48} hours if unresolved` });
    send(res, 200, { noticeSent: true });
  });

  app.post('/api/v1/partner/vehicles/:id/lock', async (req, res) => {
    const p = await partnerOrg(req, res);
    if (!p) return;
    const fb = firebase()!;
    const id = String(req.params.id);
    const grant = await activeGrant(id, p.orgId);
    if (p.org.type !== 'lender' || !grant) return send(res, 403, { error: 'Not allowed.' });
    const allowed = lenderMayLock(grant.data);
    if (!allowed.ok) return send(res, 409, { error: allowed.reason });
    const ref = fb.db.collection('vehicles').doc(id);
    const v = (await ref.get()).data()!;
    const check = canLock(v.guard as GuardState, v.lastEvent as LocationEvent | null, !!v.locked);
    if (!check.ok) {
      await logAccess(id, { who: p.user.uid, whoName: p.org.name, action: 'lock refused', detail: check.reason });
      return send(res, 409, { error: check.reason, code: check.code });
    }
    const commandId = await queueLock(ref, p.user.uid, 'lender');
    await logAccess(id, { who: p.user.uid, whoName: p.org.name, action: 'lock requested', detail: 'Owner may use the emergency override' });
    send(res, 200, { status: 'pending', commandId });
  });
}
