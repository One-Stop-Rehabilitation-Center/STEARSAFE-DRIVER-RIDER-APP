// Impaired driver's safe way home + automatic crash alerts. Rules: shared/safety/safeWayHome.ts, shared/safety/crash.ts.
//
// Data (server-only):
//   handoffs/{id}   a one-time "trusted contact drives the car" (vehicle, holder, contact, status, times). Deleted
//                   30 days after it ends. The vehicle's access log shows every step to the owner.
//   incidents/{id}  kind 'crash': time, location, speed, impact, how many contacts were texted. Never their numbers.
import type { Express, Request, Response } from 'express';
import { getAuth } from 'firebase-admin/auth';
import { firebase, send, requireUser, clean, num } from './v1.ts';
import { raiseAlert } from './vehicleAlerts.ts';
import { queueVehicleCommand } from './vehicles.ts';
import { sendAlert } from './notify.ts';
import { consume } from './usage.ts';
import { canClaimHandoff, SAFE_HOME, type HandoffStatus } from '../shared/safety/safeWayHome.ts';
import { CRASH, crashPhone, crashText, medicalText } from '../shared/safety/crash.ts';
import { settle } from '../shared/safety/restartHold.ts';

const now = () => Date.now();
const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
const mapUrl = (p: { lat: number; lng: number } | null | undefined) => (p ? `https://maps.google.com/?q=${p.lat},${p.lng}` : null);
const carSpot = (v: FirebaseFirestore.DocumentData) => {
  const p = v.parkEvent ?? (v.lastEvent?.type === 'park' ? v.lastEvent : null) ?? v.liveLoc;
  return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) ? { lat: p.lat as number, lng: p.lng as number } : null;
};
const firstName = (n: unknown) => String(n || '').split(' ')[0] || 'Your contact';

/** Vehicles currently held for this person (their own, or one they rent). */
async function heldVehicles(uid: string) {
  const { db } = firebase()!;
  const [owned, rented] = await Promise.all([
    db.collection('vehicles').where('ownerId', '==', uid).get(),
    db.collection('vehicles').where('renterId', '==', uid).get(),
  ]);
  return [...owned.docs, ...rented.docs].filter((d) => d.data().restartHold?.active && d.data().restartHold?.holderId === uid);
}

async function signedInMinutesAgo(req: Request): Promise<number> {
  try {
    const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const d = await getAuth(firebase()!.app).verifyIdToken(t);
    return (now() / 1000 - d.auth_time) / 60;
  } catch {
    return Infinity;
  }
}

export function registerSafeHomeRoutes(app: Express) {
  // ── The held driver: what's held, who can drive it, open handoffs ────────
  app.get('/api/v1/safe-home', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const hold = settle(((await db.collection('users').doc(user.uid).get()).data()?.safety?.hold) ?? undefined).hold;
    const held = await heldVehicles(user.uid);
    const vehicles = await Promise.all(
      held.map(async (d) => {
        const v = d.data();
        const contacts = await db.collection('alertContacts').where('vehicleId', '==', d.id).where('status', '==', 'active').get();
        const handoffs = await db.collection('handoffs').where('vehicleId', '==', d.id).get();
        return {
          id: d.id,
          name: v.nickname || [v.year, v.make, v.model].filter(Boolean).join(' '),
          parkedAt: carSpot(v),
          locked: !!v.locked,
          drivers: contacts.docs
            .filter((c) => c.data().uid && (SAFE_HOME.contactRoles as readonly string[]).includes(c.data().role))
            .map((c) => ({ id: c.id, name: c.data().name, role: c.data().role })),
          handoffs: handoffs.docs
            .map((h) => ({ id: h.id, contactName: h.data().contactName, status: (h.data().status === 'waiting' && h.data().expiresAtMs < now() ? 'expired' : h.data().status) as HandoffStatus, createdAtMs: h.data().createdAtMs }))
            .sort((a, b) => b.createdAtMs - a.createdAtMs)
            .slice(0, 5),
        };
      })
    );
    send(res, 200, { hold, vehicles });
  });

  // ── The held driver (or owner): ask a trusted contact to drive the car ───
  app.post('/api/v1/safe-home/handoff', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const vRef = db.collection('vehicles').doc(clean(req.body?.vehicleId, 64) || '_');
    const v = (await vRef.get()).data();
    if (!v || (v.ownerId !== user.uid && v.restartHold?.holderId !== user.uid)) return send(res, 404, { error: 'Vehicle not found.' });
    if (!v.restartHold?.active) return send(res, 409, { error: 'There is no safety hold on this vehicle.' });
    const cRef = db.collection('alertContacts').doc(clean(req.body?.contactId, 64) || '_');
    const c = (await cRef.get()).data();
    if (!c || c.vehicleId !== vRef.id || c.status !== 'active' || !c.uid || !(SAFE_HOME.contactRoles as readonly string[]).includes(c.role)) {
      return send(res, 400, { error: 'Choose someone on this vehicle’s alert list who has a STEARSafe account.' });
    }
    if (c.uid === v.restartHold.holderId) return send(res, 400, { error: 'The person with the safety hold can’t drive.' });
    const open = await db.collection('handoffs').where('vehicleId', '==', vRef.id).where('status', 'in', ['waiting', 'driving']).get();
    for (const h of open.docs) if (h.data().status === 'waiting') await h.ref.update({ status: 'cancelled', endedAtMs: now() });
    if (open.docs.some((h) => h.data().status === 'driving')) return send(res, 409, { error: 'Someone is already driving this car home.' });
    const holder = (await db.collection('users').doc(v.restartHold.holderId).get()).data() ?? {};
    const h = await db.collection('handoffs').add({
      vehicleId: vRef.id,
      holderUid: v.restartHold.holderId,
      holderName: firstName(holder.name),
      contactId: cRef.id,
      contactUid: c.uid,
      contactName: c.name,
      status: 'waiting',
      createdAtMs: now(),
      expiresAtMs: now() + SAFE_HOME.handoffHours * 3_600_000,
    });
    const spot = carSpot(v);
    const carName = v.nickname || 'their car';
    // Tell only that contact, by every channel they agreed to.
    await sendAlert(
      [{
        msg: {
          title: `URGENT: ${firstName(holder.name)} needs you to drive ${carName} home`,
          body: `${firstName(holder.name)} can't drive safely right now and chose you to drive ${carName}. Open STEARSafe at the car to unlock it (you must be there, sober and licensed). ${appUrl() ? appUrl() + '/?handoff=' + h.id : ''}${spot ? ` Car: ${mapUrl(spot)}` : ''}`,
          sms: `URGENT STEARSafe: ${firstName(holder.name)} needs you to drive ${carName} home. Open STEARSafe at the car to unlock it.${spot ? ` Car: ${mapUrl(spot)}` : ''}`,
        },
        to: [{ uid: c.uid, phone: c.smsOk ? c.phone : null, email: c.emailOk ? c.email : null }],
      }],
      { urgent: true, vehicleId: vRef.id, kind: 'handoff_request' }
    );
    await vRef.collection('access').add({ who: user.uid, whoName: 'Safe way home', action: `asked ${c.name} to drive it home`, atMs: now() });
    send(res, 200, { id: h.id, expiresInHours: SAFE_HOME.handoffHours });
  });

  // ── The contact: their open requests ─────────────────────────────────────
  app.get('/api/v1/handoffs/mine', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const snap = await db.collection('handoffs').where('contactUid', '==', user.uid).get();
    const list: Record<string, unknown>[] = [];
    for (const h of snap.docs) {
      const d = h.data();
      if (!['waiting', 'driving'].includes(d.status) || (d.status === 'waiting' && d.expiresAtMs < now())) continue;
      const v = (await db.collection('vehicles').doc(d.vehicleId).get()).data() ?? {};
      list.push({ id: h.id, status: d.status, holderName: d.holderName, vehicleId: d.vehicleId, vehicle: v.nickname || [v.year, v.make, v.model].filter(Boolean).join(' '), plate: v.plate ?? '', carAt: carSpot(v), expiresAtMs: d.expiresAtMs });
    }
    send(res, 200, { handoffs: list });
  });

  app.post('/api/v1/handoffs/:id/claim', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const hRef = db.collection('handoffs').doc(String(req.params.id));
    const h = (await hRef.get()).data();
    if (!h || h.contactUid !== user.uid) return send(res, 404, { error: 'Not found.' });
    const vRef = db.collection('vehicles').doc(h.vehicleId);
    const v = (await vRef.get()).data();
    if (!v) return send(res, 404, { error: 'Vehicle not found.' });
    const myHold = settle(((await db.collection('users').doc(user.uid).get()).data()?.safety?.hold) ?? undefined).hold;
    const lat = num(req.body?.lat), lng = num(req.body?.lng), acc = num(req.body?.accuracyM);
    const check = canClaimHandoff({
      status: h.status,
      expiresAtMs: h.expiresAtMs,
      nowMs: now(),
      car: carSpot(v),
      contact: lat !== null && lng !== null ? { lat, lng, accuracyM: acc } : null,
      signedInMinutesAgo: await signedInMinutesAgo(req),
      soberAndLicensed: req.body?.soberAndLicensed === true,
      contactHasOwnHold: myHold.status !== 'none',
    });
    if (!check.ok) return send(res, check.code === 'reauth' ? 401 : 409, { error: check.reason, code: check.code });
    await hRef.update({ status: 'driving', claimedAtMs: now() });
    await vRef.update({ handoff: { id: hRef.id, contactUid: user.uid, contactName: h.contactName, sinceMs: now() } });
    const commandId = v.locked || v.pendingCommandId ? await queueVehicleCommand(vRef, 'unlock', user.uid, null) : null;
    await vRef.collection('access').add({ who: user.uid, whoName: h.contactName, action: 'at the car: one-time unlock to drive it home', detail: 'confirmed sober and licensed', atMs: now() });
    await raiseAlert(vRef, 'contact_driving', {}).catch(() => undefined);
    send(res, 200, { status: 'driving', commandId, note: 'Hold your phone near the car so it can pass the unlock to the Guard module. When you park, tap “I’ve parked it”.' });
  });

  app.post('/api/v1/handoffs/:id/parked', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const hRef = db.collection('handoffs').doc(String(req.params.id));
    const h = (await hRef.get()).data();
    if (!h || h.contactUid !== user.uid || h.status !== 'driving') return send(res, 404, { error: 'Not found.' });
    const vRef = db.collection('vehicles').doc(h.vehicleId);
    const lat = num(req.body?.lat), lng = num(req.body?.lng);
    const park = lat !== null && lng !== null ? { type: 'park', atMs: now(), lat, lng, accuracyM: num(req.body?.accuracyM), speedMph: 0 } : null;
    await vRef.update({ handoff: null, liveLoc: null, ...(park ? { parkEvent: park, lastEvent: park } : {}) });
    const v = (await vRef.get()).data()!;
    // The hold is still on for the impaired driver: lock the starter again now that it's parked.
    const commandId = v.restartHold?.active ? await queueVehicleCommand(vRef, 'lock', 'safety-hold', 'safety_hold') : null;
    await hRef.update({ status: 'parked', endedAtMs: now() });
    await vRef.collection('access').add({ who: user.uid, whoName: h.contactName, action: 'parked it; starter lock queued again', atMs: now() });
    await raiseAlert(vRef, 'parked_safe', {}).catch(() => undefined);
    send(res, 200, { status: 'parked', commandId });
  });

  // ── Automatic crash alert (sent by the phone when nobody answered the 30-second countdown) ──
  app.post('/api/v1/crash', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!(await consume('crash_per_user', 1, user.uid))) return send(res, 429, { error: 'Crash alerts are limited per day. Call 911 if you need help.' });
    const { db } = firebase()!;
    const lat = num(req.body?.lat), lng = num(req.body?.lng);
    const where = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
    const speed = num(req.body?.speedBeforeMph);
    // kind "medical": the driver used "I don't feel well" and then didn't answer, or asked for help.
    const medical = req.body?.kind === 'medical';
    const reason: 'no_answer' | 'asked_for_help' = req.body?.reason === 'asked_for_help' ? 'asked_for_help' : 'no_answer';
    const contacts = (Array.isArray(req.body?.contacts) ? req.body.contacts : []).slice(0, CRASH.maxContacts);
    const phones = [...new Set(contacts.map((c: { phone?: unknown }) => crashPhone(c?.phone)).filter(Boolean) as string[])];
    const name = firstName((await db.collection('users').doc(user.uid).get()).data()?.name);
    const text = medical ? medicalText(name, mapUrl(where), reason) : crashText(name, mapUrl(where), speed !== null ? Math.round(speed) : null);
    const result = await sendAlert(
      [{ msg: { title: `STEARSafe ${medical ? 'medical' : 'crash'} alert: ${name}`, body: text, sms: text }, to: phones.map((phone) => ({ phone })) }],
      { urgent: true, vehicleId: `crash-${user.uid}`, kind: 'crash' }
    );
    const jobId = clean(req.body?.jobId, 60) || null;
    const inc = await db.collection('incidents').add({ kind: 'crash', medical: medical ? reason : null, uid: user.uid, jobId, lat: where?.lat ?? null, lng: where?.lng ?? null, speedBeforeMph: speed, peakG: num(req.body?.peakG), contactsTexted: result.sms, atMs: now() });
    if (jobId) await db.collection('safetyReports').add({ jobId, uid: user.uid, kind: medical ? 'medical_alert' : 'crash_detected', lat: where?.lat ?? null, lng: where?.lng ?? null, atMs: now() });
    console.warn(`[CRASH] ${inc.id} uid=${user.uid} job=${jobId ?? '-'} ${where?.lat},${where?.lng}`);
    send(res, 201, { id: inc.id, contactsTexted: result.sms, contactsGiven: phones.length, emergencyServicesContacted: false });
  });

  // "I'm OK" after the alert went out: tells the same contacts (the phone sends their numbers again).
  app.post('/api/v1/crash/:id/ok', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const ref = db.collection('incidents').doc(String(req.params.id));
    const inc = (await ref.get()).data();
    if (!inc || inc.uid !== user.uid || inc.kind !== 'crash') return send(res, 404, { error: 'Not found.' });
    if (inc.okAtMs) return send(res, 200, { ok: true });
    const phones = [...new Set((Array.isArray(req.body?.contacts) ? req.body.contacts : []).slice(0, CRASH.maxContacts).map((c: { phone?: unknown }) => crashPhone(c?.phone)).filter(Boolean) as string[])];
    const name = firstName((await db.collection('users').doc(user.uid).get()).data()?.name);
    const t = `STEARSafe update: ${name} says they are OK after the crash alert.`;
    await sendAlert([{ msg: { title: t, body: t, sms: t }, to: phones.map((phone) => ({ phone })) }], { urgent: true, vehicleId: `crash-${user.uid}`, kind: 'crash_ok' });
    await ref.update({ okAtMs: now() });
    send(res, 200, { ok: true });
  });
}
