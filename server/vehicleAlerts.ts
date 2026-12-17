// Vehicle Guard urgent alerts: the alert list, module check-ins, tamper and tow detection, and the fan-out.
// Rules and message wording: shared/guard/alerts.ts. Sending: server/notify.ts.
//
// Data (server-only; Firestore rules deny client reads and writes):
//   alertContacts/{id}         one person on one vehicle's alert list (invited → active → stopped)
//   vehicles/{id}.ownerAlert   the owner's own phone/email for alerts
//   vehicles/{id}.alertState   when each kind of alert was last sent (no repeats within 30 minutes)
//   vehicles/{id}.liveLoc      location while the car is reported stolen or moving with the engine off; cleared after
//   vehicles/{id}/alerts/{id}  what was sent and to how many people (no location), kept 90 days
//
// Consent: nobody gets a text or email until they open their invite link and say yes to each channel.
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser, clean } from './v1.ts';
import { pruneSub } from './cleanup.ts';
import { isAdminUid } from './partners.ts';
import { RETENTION } from '../shared/privacy/retention.ts';
import { sendAlert, type Recipient } from './notify.ts';
import { VALET, valetStep, valetText, type Valet } from '../shared/vehicle/valet.ts';
import { queueVehicleCommand } from './vehicles.ts';
import { signCommand } from './vehicleRules.ts';
import {
  ALERT_RULES,
  URGENT,
  alertText,
  alertsFromFlags,
  cleanContact,
  heartbeatOverdue,
  heartbeatPayload,
  lenderGetsAlert,
  lenderSeesLocation,
  maskEmail,
  maskPhone,
  movedWhileParked,
  normalizeUsPhone,
  quietRepeat,
  type AlertKind,
  type LoanStatus,
  type ModuleFlags,
} from '../shared/guard/alerts.ts';

type DocRef = FirebaseFirestore.DocumentReference;
type Data = FirebaseFirestore.DocumentData;

const now = () => Date.now();
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const token = () => crypto.randomBytes(24).toString('base64url');
const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const mapUrl = (p: { lat: number; lng: number } | null | undefined) => (p ? `https://maps.google.com/?q=${p.lat},${p.lng}` : null);
const vehicleName = (v: Data) => clean(v.nickname, 40) || [v.year, v.make, v.model].filter(Boolean).join(' ') || 'your vehicle';
/** Repeats are always sent for these: they are deliberate human actions. */
const NEVER_QUIET: AlertKind[] = ['stolen_reported', 'recovered', 'loan_status'];

async function accessLog(vehicleId: string, action: string, detail?: string) {
  const fb = firebase();
  if (!fb) return;
  const log = fb.db.collection('vehicles').doc(vehicleId).collection('access');
  await log.add({ who: 'alerts', whoName: 'STEARSafe alerts', action, ...(detail ? { detail } : {}), atMs: now() });
  await pruneSub(log, 'atMs', RETENTION.vehicleAccessLogDays).catch(() => {});
}

/** The best location we have: live (theft / tow), else the last start or park record. */
function bestLocation(v: Data): { lat: number; lng: number } | null {
  const p = v.liveLoc ?? v.lastEvent;
  return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat, lng: p.lng } : null;
}

/**
 * Sends one alert to the vehicle's people. Owner + alert list always (except lender-only cases); the lender
 * only for a confirmed theft and recovery, with a map link only if lenderSeesLocation allows it.
 */
export async function raiseAlert(
  ref: DocRef,
  kind: AlertKind,
  ctx: { policeReport?: string | null; loanStatus?: LoanStatus; nowMs?: number } = {}
): Promise<{ sent: boolean; reason?: string; people?: number }> {
  const fb = firebase();
  if (!fb) return { sent: false, reason: 'not set up' };
  const t = ctx.nowMs ?? now();
  const v = (await ref.get()).data();
  if (!v) return { sent: false, reason: 'no vehicle' };
  if (!NEVER_QUIET.includes(kind) && quietRepeat(v.alertState?.[kind]?.lastAtMs, t)) return { sent: false, reason: 'repeat' };
  await ref.update({ [`alertState.${kind}`]: { lastAtMs: t } });

  const name = vehicleName(v);
  const loc = bestLocation(v);
  const family: Recipient[] = [];
  const stopBase = appUrl() ? `${appUrl()}/?alertStop=` : null;

  // Owner: app notification always; text/email if they set them.
  const owner = (await fb.db.collection('users').doc(v.ownerId).get()).data() ?? {};
  family.push({ uid: v.ownerId, phone: v.ownerAlert?.phone ?? null, email: v.ownerAlert?.email ?? owner.email ?? null });

  if (kind !== 'loan_status') {
    const contacts = await fb.db.collection('alertContacts').where('vehicleId', '==', ref.id).where('status', '==', 'active').get();
    for (const c of contacts.docs) {
      const d = c.data();
      // A fresh stop link each time, so an old email can always stop future ones.
      const stop = token();
      await c.ref.update({ stopHash: sha(stop) });
      family.push({ uid: d.uid ?? null, phone: d.smsOk ? d.phone : null, email: d.emailOk ? d.email : null, stopUrl: stopBase ? stopBase + stop : null });
    }
  }
  const groups = [{ msg: alertText(kind, name, { mapUrl: mapUrl(loc), policeReport: ctx.policeReport, loanStatus: ctx.loanStatus }), to: family }];

  let lenders = 0;
  if (lenderGetsAlert(kind)) {
    const grants = await fb.db.collection('vehicleGrants').where('vehicleId', '==', ref.id).where('partyType', '==', 'lender').where('active', '==', true).get();
    for (const g of grants.docs) {
      const gd = g.data();
      const org = (await fb.db.collection('partnerOrgs').doc(gd.partnerOrgId).get()).data();
      if (!org) continue;
      const sees = kind === 'stolen_reported' && lenderSeesLocation(gd, { stolen: true }).ok;
      groups.push({
        msg: alertText(kind, name, { mapUrl: sees ? mapUrl(loc) : null, policeReport: ctx.policeReport, forLender: true }),
        to: [{ phone: normalizeUsPhone(org.alertPhone), email: typeof org.alertEmail === 'string' ? org.alertEmail : null }],
      });
      lenders++;
    }
  }

  const result = await sendAlert(groups, { urgent: URGENT[kind], vehicleId: ref.id, kind });
  const people = family.length + lenders;
  const alerts = ref.collection('alerts');
  await alerts.add({ kind, atMs: t, people, lenders, push: result.push, email: result.email, sms: result.sms });
  await pruneSub(alerts, 'atMs', RETENTION.vehicleAlertDays).catch(() => {});
  await accessLog(ref.id, `alert: ${kind.replace(/_/g, ' ')}`, `${people} ${people === 1 ? 'person' : 'people'}${lenders ? `, incl. ${lenders} lender` : ''}`);
  return { sent: true, people };
}

/** Raises "module silent" for cellular modules that stopped checking in. Safe to run often. */
export async function runGuardWatchdog(nowMs = now()): Promise<{ checked: number; silent: number }> {
  const fb = firebase();
  if (!fb) return { checked: 0, silent: 0 };
  const snap = await fb.db.collection('vehicles').where('heartbeatWatch', '==', true).get();
  let silent = 0;
  for (const d of snap.docs) {
    const v = d.data();
    if (v.heartbeatSilent || !heartbeatOverdue(v.lastHeartbeatMs, nowMs)) continue;
    await d.ref.update({ heartbeatSilent: true });
    await raiseAlert(d.ref, 'module_silent', { nowMs });
    silent++;
  }
  return { checked: snap.docs.length, silent };
}

let lastWatchdogMs = 0;
async function maybeWatchdog() {
  if (now() - lastWatchdogMs < 2 * 60_000) return;
  lastWatchdogMs = now();
  await runGuardWatchdog();
}

/** Signed-in user if a token is present; never sends an error (for pages that work signed out too). */
async function optionalUser(req: Request): Promise<string | null> {
  const fb = firebase();
  const h = req.headers.authorization || '';
  if (!fb || !h.startsWith('Bearer ')) return null;
  try {
    return (await getAuth(fb.app).verifyIdToken(h.slice(7))).uid;
  } catch {
    return null;
  }
}

async function ownedVehicle(req: Request, res: Response) {
  const user = await requireUser(req, res);
  if (!user) return null;
  const ref = firebase()!.db.collection('vehicles').doc(String(req.params.id));
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.ownerId !== user.uid) {
    send(res, 404, { error: 'Vehicle not found.' });
    return null;
  }
  return { user, ref, data: snap.data()! };
}

async function inviteByToken(tok: string) {
  const q = await firebase()!.db.collection('alertContacts').where('inviteHash', '==', sha(tok)).limit(1).get();
  return q.empty ? null : q.docs[0];
}

export function registerVehicleAlertRoutes(app: Express) {
  // Piggy-back the watchdog on normal requests. For alerts within minutes at night, also point a
  // Cloud Scheduler job (free for up to 3 jobs) at POST /api/v1/guard/watchdog every 5 minutes.
  app.use((_req, _res, next) => {
    void maybeWatchdog().catch(() => {});
    next();
  });

  app.post('/api/v1/guard/watchdog', async (req, res) => {
    const key = process.env.GUARD_WATCHDOG_KEY?.trim();
    const given = String(req.headers['x-watchdog-key'] || '');
    let ok = !!key && given.length === key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(key));
    if (!ok) {
      const uid = await optionalUser(req);
      ok = !!uid && isAdminUid(uid);
    }
    if (!ok) return send(res, 403, { error: 'Not allowed.' });
    send(res, 200, await runGuardWatchdog());
  });

  // ── Owner: the alert list ────────────────────────────────────────────────
  app.get('/api/v1/vehicles/:id/alerts', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const fb = firebase()!;
    const contacts = await fb.db.collection('alertContacts').where('vehicleId', '==', v.ref.id).get();
    const recent = await v.ref.collection('alerts').get();
    send(res, 200, {
      ownerAlert: { phone: maskPhone(v.data.ownerAlert?.phone ?? null), email: maskEmail(v.data.ownerAlert?.email ?? null) },
      contacts: contacts.docs
        .map((d) => d.data().status !== 'removed' && {
          id: d.id,
          name: d.data().name,
          role: d.data().role,
          status: d.data().status,
          phone: maskPhone(d.data().phone),
          email: maskEmail(d.data().email),
          sms: !!d.data().smsOk,
          emailOn: !!d.data().emailOk,
        })
        .filter(Boolean),
      recent: recent.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a: any, b: any) => b.atMs - a.atMs).slice(0, 20),
      heartbeat: v.data.heartbeatWatch ? { lastMs: v.data.lastHeartbeatMs ?? null, silent: !!v.data.heartbeatSilent } : null,
    });
  });

  app.post('/api/v1/vehicles/:id/alert-me', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const phone = req.body?.phone ? normalizeUsPhone(req.body.phone) : null;
    if (req.body?.phone && !phone) return send(res, 400, { error: 'Enter a 10-digit US mobile number.' });
    const e = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
    if (e && !email) return send(res, 400, { error: 'Enter a valid email address.' });
    if (phone && req.body?.smsConsent !== true) return send(res, 400, { error: 'Agree to receive alert texts first.' });
    await v.ref.update({ ownerAlert: { phone, email, consentAtMs: now() } });
    send(res, 200, { phone: maskPhone(phone), email: maskEmail(email) });
  });

  app.post('/api/v1/vehicles/:id/alert-contacts', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const c = cleanContact(req.body);
    if ('error' in c) return send(res, 400, c);
    const fb = firebase()!;
    const existing = await fb.db.collection('alertContacts').where('vehicleId', '==', v.ref.id).get();
    if (existing.docs.filter((d) => ['invited', 'active'].includes(d.data().status)).length >= ALERT_RULES.maxContacts) {
      return send(res, 409, { error: `Up to ${ALERT_RULES.maxContacts} people per vehicle.` });
    }
    const tok = token();
    const doc = await fb.db.collection('alertContacts').add({
      vehicleId: v.ref.id,
      ownerId: v.user.uid,
      ...c,
      status: 'invited',
      inviteHash: sha(tok),
      inviteExpiresAtMs: now() + ALERT_RULES.inviteDays * 86_400_000,
      smsOk: false,
      emailOk: false,
      uid: null,
      createdAtMs: now(),
    });
    await accessLog(v.ref.id, `added ${c.name} to the alert list`, 'waiting for them to accept');
    // The owner sends this link themselves: STEARSafe never texts someone who hasn't agreed.
    send(res, 200, { id: doc.id, inviteLink: `${appUrl()}/?alertInvite=${tok}`, expiresInDays: ALERT_RULES.inviteDays });
  });

  app.delete('/api/v1/vehicles/:id/alert-contacts/:cid', async (req, res) => {
    const v = await ownedVehicle(req, res);
    if (!v) return;
    const ref = firebase()!.db.collection('alertContacts').doc(String(req.params.cid));
    const c = (await ref.get()).data();
    if (!c || c.vehicleId !== v.ref.id) return send(res, 404, { error: 'Not found.' });
    // Their number and email are deleted, not just switched off.
    await ref.update({ status: 'removed', phone: null, email: null, inviteHash: null, inviteExpiresAtMs: FieldValue.delete(), stopHash: null, uid: null, removedAtMs: now() });
    await accessLog(v.ref.id, `removed ${c.name} from the alert list`);
    send(res, 200, { removed: true });
  });

  // ── The invited person (works signed out; signing in adds app notifications) ──
  app.get('/api/v1/alert-invites/:token', async (req, res) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not set up.' });
    const d = await inviteByToken(String(req.params.token));
    const c = d?.data();
    if (!c || c.status !== 'invited' || c.inviteExpiresAtMs < now()) return send(res, 404, { error: 'This invite link has expired or was already used. Ask the owner for a new one.' });
    const v = (await fb.db.collection('vehicles').doc(c.vehicleId).get()).data() ?? {};
    const owner = (await fb.db.collection('users').doc(c.ownerId).get()).data() ?? {};
    send(res, 200, {
      name: c.name,
      role: c.role,
      vehicle: vehicleName(v),
      ownerFirstName: String(owner.name || '').split(' ')[0] || 'The owner',
      phone: maskPhone(c.phone),
      email: maskEmail(c.email),
    });
  });

  app.post('/api/v1/alert-invites/:token/accept', async (req, res) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not set up.' });
    const d = await inviteByToken(String(req.params.token));
    const c = d?.data();
    if (!d || !c || c.status !== 'invited' || c.inviteExpiresAtMs < now()) return send(res, 404, { error: 'This invite link has expired or was already used.' });
    const smsOk = req.body?.sms === true && !!c.phone;
    const emailOk = req.body?.email === true && !!c.email;
    const uid = await optionalUser(req);
    if (!smsOk && !emailOk && !uid) return send(res, 400, { error: 'Choose texts, email, or sign in for app alerts.' });
    await d.ref.update({
      status: 'active',
      inviteHash: null,
      inviteExpiresAtMs: FieldValue.delete(),
      smsOk,
      emailOk,
      uid,
      phone: smsOk ? c.phone : null, // keep only what they said yes to
      email: emailOk ? c.email : null,
      consentAtMs: now(),
    });
    await accessLog(c.vehicleId, `${c.name} joined the alert list`, [smsOk && 'texts', emailOk && 'email', uid && 'app'].filter(Boolean).join(', '));
    send(res, 200, { active: true });
  });

  app.post('/api/v1/alert-stop/:token', async (req, res) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not set up.' });
    const q = await fb.db.collection('alertContacts').where('stopHash', '==', sha(String(req.params.token))).limit(1).get();
    if (q.empty) return send(res, 404, { error: 'Link not recognized. You may already be off this list.' });
    const c = q.docs[0].data();
    await q.docs[0].ref.update({ status: 'stopped', phone: null, email: null, stopHash: null, uid: null, smsOk: false, emailOk: false, stoppedAtMs: now() });
    await accessLog(c.vehicleId, `${c.name} left the alert list`);
    send(res, 200, { stopped: true });
  });

  // ── App notifications: the phone registers its token ─────────────────────
  app.post('/api/v1/push-token', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const tok = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (tok.length < 20 || tok.length > 4096) return send(res, 400, { error: 'Bad token.' });
    const ref = firebase()!.db.collection('users').doc(user.uid);
    const cur: string[] = (await ref.get()).data()?.pushTokens ?? [];
    await ref.set({ pushTokens: [...cur.filter((x) => x !== tok), tok].slice(-5) }, { merge: true });
    send(res, 200, { ok: true });
  });

  // ── The Guard module's signed check-in (LTE module directly, or a Bluetooth module via the phone) ──
  app.post('/api/v1/guard/heartbeat', async (req, res) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Not set up.' });
    const b = req.body ?? {};
    const ref = fb.db.collection('vehicles').doc(clean(b.vehicleId, 64) || '_');
    const v = (await ref.get()).data();
    const atMs = Number(b.atMs);
    const flags: ModuleFlags = { ignitionOn: b.ign === 1, onBackupPower: b.bat === 1, caseOpen: b.case === 1, movingEngineOff: b.mov === 1 };
    if (!v?.guardSecret || v.guard?.moduleId !== b.moduleId || !Number.isFinite(atMs)) return send(res, 400, { error: 'Unknown module.' });
    const expected = crypto.createHmac('sha256', v.guardSecret).update(heartbeatPayload(b.moduleId, atMs, flags)).digest('hex');
    const sig = typeof b.sig === 'string' ? b.sig : '';
    if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return send(res, 401, { error: 'Signature does not match this module.' });
    // Old or replayed messages are ignored (a stored tamper flag is re-sent with a fresh time on reconnect).
    if (Math.abs(atMs - now()) > 10 * 60_000 || atMs <= (v.lastHeartbeatMs ?? 0)) return send(res, 409, { error: 'Stale check-in.' });

    const lat = Number(b.lat), lng = Number(b.lng);
    const here = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0) ? { lat, lng } : null;
    const kinds = alertsFromFlags(v.guardFlags, flags);
    // LTE modules report the engine turning on and off: record a new start or parked spot from their GPS, so a car
    // parked somewhere new (by its owner or a valet) isn't mistaken for one moving with the engine off.
    const wasOn = v.guardFlags?.ignitionOn === true;
    const ignEvent = here && wasOn !== flags.ignitionOn && !v.guardFlags?.movingEngineOff
      ? { type: flags.ignitionOn ? 'start' : 'park', atMs, lat: here.lat, lng: here.lng, accuracyM: null, speedMph: 0, source: 'guard-lte' }
      : null;
    const parked = ignEvent?.type === 'park' ? ignEvent : ignEvent ? null : v.lastEvent?.type === 'park' ? v.parkEvent ?? v.lastEvent : null;
    if (!kinds.includes('moved_engine_off') && movedWhileParked(parked, here, flags.ignitionOn) && !v.guardFlags?.movingEngineOff) kinds.push('moved_engine_off');
    const moving = kinds.includes('moved_engine_off') || (!!v.guardFlags?.movingEngineOff && !flags.ignitionOn);

    const update: Record<string, unknown> = {
      ...(ignEvent ? { lastEvent: ignEvent, [ignEvent.type === 'park' ? 'parkEvent' : 'startEvent']: ignEvent } : {}),
      lastHeartbeatMs: atMs,
      guardFlags: { ...flags, movingEngineOff: moving },
      heartbeatSilent: false,
      ...(v.guard?.tier === 'lte' ? { heartbeatWatch: true } : {}),
    };
    // Live location only while stolen, moving with the engine off, or in valet mode; cleared once back to normal.
    const valet = v.valet as Valet | undefined;
    if (here && (v.stolen || moving || valet)) update.liveLoc = { ...here, atMs };
    else if (!v.stolen && !moving && !valet) update.liveLoc = null;
    // Valet mode: lock once time is up AND the car is parked with the engine off. Never while running or moving.
    let valetTell: ('overtime' | 'far' | 'locked')[] = [];
    let valetFar: number | null = null;
    if (valet) {
      const step = valetStep(valet, now(), { ignitionOn: flags.ignitionOn, moving, here });
      valetTell = step.tell;
      valetFar = step.farMiles;
      update.valet = { ...valet, status: step.status, told: { ...(valet.told ?? {}), ...Object.fromEntries(step.tell.map((k) => [k, true])) } };
      if (step.lock && !v.locked && !v.pendingCommandId) await queueVehicleCommand(ref, 'lock', 'valet-timer', 'valet');
    }
    await ref.update(update);
    if (valetTell.length) {
      const owner = (await fb.db.collection('users').doc(v.ownerId).get()).data() ?? {};
      const name = String(v.nickname || 'Your car');
      for (const k of valetTell) {
        const t = valetText(k, name, valetFar);
        await sendAlert([{ msg: { ...t, sms: `STEARSafe: ${t.title}. ${t.body}`.slice(0, 300) }, to: [{ uid: v.ownerId, phone: v.ownerAlert?.phone ?? null, email: v.ownerAlert?.email ?? owner.email ?? null }] }], { urgent: k === 'far', vehicleId: ref.id, kind: `valet_${k}` }).catch(() => {});
      }
    }
    // LTE modules pick up a waiting command (signed, so only this car's module accepts it) and check in
    // every 30 seconds during valet mode, otherwise every 5 minutes.
    const fresh = (await ref.get()).data() ?? {};
    let command: { commandId: string; action: string; expiresAtMs: number; signature: string } | null = null;
    if (fresh.pendingCommandId) {
      const cmd = (await ref.collection('commands').doc(fresh.pendingCommandId).get()).data();
      if (cmd && cmd.status === 'pending' && (cmd.expiresAtMs ?? 0) > now()) command = { commandId: fresh.pendingCommandId, action: cmd.action, expiresAtMs: cmd.expiresAtMs, signature: signCommand(v.guardSecret, fresh.pendingCommandId, cmd.action, cmd.expiresAtMs) };
    }
    const checkInSec = fresh.valet ? VALET.checkInSecActive : VALET.checkInSecIdle;

    if (v.heartbeatSilent) kinds.push('module_back');
    const sent: { kind: AlertKind; sent: boolean; reason?: string; people?: number }[] = [];
    for (const k of kinds) sent.push({ kind: k, ...(await raiseAlert(ref, k)) });
    send(res, 200, { ok: true, alerts: sent, command, checkInSec });
  });

  // ── Driver's phone: car is being driven, but no Guard module answers ──────
  app.post('/api/v1/vehicles/:id/guard/missing', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const fb = firebase()!;
    const ref = fb.db.collection('vehicles').doc(String(req.params.id));
    const v = (await ref.get()).data();
    let allowed = !!v && (v.ownerId === user.uid || v.renterId === user.uid);
    if (v && !allowed) {
      const q = await fb.db.collection('alertContacts').where('vehicleId', '==', ref.id).where('uid', '==', user.uid).where('status', '==', 'active').limit(1).get();
      allowed = !q.empty && ['driver', 'co_owner'].includes(q.docs[0].data().role);
    }
    if (!v || !allowed) return send(res, 404, { error: 'Vehicle not found.' });
    if (!v.guard?.paired) return send(res, 409, { error: 'No Guard module is paired with this vehicle.' });
    const speed = Number(req.body?.speedMph);
    if (!Number.isFinite(speed) || speed < 10) return send(res, 400, { error: 'Only reported while the vehicle is being driven.' });
    const lat = Number(req.body?.lat), lng = Number(req.body?.lng);
    if (Number.isFinite(lat) && Number.isFinite(lng)) await ref.update({ liveLoc: { lat, lng, atMs: now() } });
    send(res, 200, await raiseAlert(ref, 'module_missing'));
  });
}
