// Driver window sign (QR): signed, short-lived codes, and the public check a rider's camera opens.
import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import { getAuth } from 'firebase-admin/auth';
import { firebase, send, requireUser } from './v1.ts';
import { SIGN_TTL_MS, type SignCheck } from '../shared/safety/driverSign.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
let fallbackSecret: string | null = null;
function secret(): string {
  const s = process.env.DRIVER_SIGN_SECRET?.trim();
  if (s) return s;
  if (!fallbackSecret) {
    fallbackSecret = crypto.randomBytes(32).toString('hex');
    console.warn('[driverSign] DRIVER_SIGN_SECRET is not set: signs stop working when the server restarts.');
  }
  return fallbackSecret;
}
const mac = (body: string) => crypto.createHmac('sha256', secret()).update(body).digest('base64url').slice(0, 22);

export function makeSignToken(uid: string, nowMs = Date.now()): string {
  const body = `${Buffer.from(uid).toString('base64url')}.${(nowMs + SIGN_TTL_MS).toString(36)}`;
  return `${body}.${mac(body)}`;
}

export function readSignToken(token: string, nowMs = Date.now()): { uid: string } | { error: string } {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return { error: 'This code isn’t from STEARSafe.' };
  const body = `${parts[0]}.${parts[1]}`;
  const want = mac(body);
  if (parts[2].length !== want.length || !crypto.timingSafeEqual(Buffer.from(parts[2]), Buffer.from(want))) return { error: 'This code isn’t from STEARSafe.' };
  if (parseInt(parts[1], 36) < nowMs) return { error: 'This code has expired (it may be a photo of an old sign).' };
  return { uid: Buffer.from(parts[0], 'base64url').toString() };
}

const ACTIVE = ['accepted', 'arrived', 'in_progress'];

export function registerDriverSignRoutes(app: Express) {
  // Driver: a fresh code for the window sign.
  app.get('/api/v1/driver-sign', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const d = (await db.collection('users').doc(user.uid).get()).data();
    if (!(d?.approvedDriverTypes || []).length) return send(res, 403, { error: 'Your window sign is ready once you’re an approved driver.' });
    const token = makeSignToken(user.uid);
    send(res, 200, { url: `${appUrl()}/?verifyDriver=${encodeURIComponent(token)}`, token, expiresInMs: SIGN_TTL_MS });
  });

  // Anyone who scans the sign. Signed-in riders also learn whether this is the driver on their trip.
  app.get('/api/v1/verify-driver/:token', async (req: Request, res: Response) => {
    const fb = firebase();
    if (!fb) return send(res, 503, { error: 'Server sign-in is not set up yet.' });
    const t = readSignToken(String(req.params.token));
    if ('error' in t) return send(res, 200, { valid: false, why: t.error } satisfies SignCheck);
    const d = (await fb.db.collection('users').doc(t.uid).get()).data();
    if (!d || !(d.approvedDriverTypes || []).length) return send(res, 200, { valid: false, why: 'This person is not an approved STEARSafe driver.' } satisfies SignCheck);
    const v = d.vehicle || {};
    const out: SignCheck = {
      valid: true,
      firstName: String(d.name || 'Driver').split(' ')[0],
      vehicle: [v.color, v.make, v.model].filter(Boolean).join(' ') || 'Vehicle not listed',
    };
    // Optional sign-in: never required to check a sign.
    const header = req.headers.authorization || '';
    if (header.startsWith('Bearer ')) {
      try {
        const rider = await getAuth(fb.app).verifyIdToken(header.slice(7));
        const trips = await fb.db.collection('jobs').where('riderId', '==', rider.uid).where('status', 'in', ACTIVE).get();
        if (!trips.empty) {
          const mine = trips.docs.find((j) => j.data().driverId === t.uid);
          if (mine) {
            const j = mine.data();
            Object.assign(out, { yourTrip: 'yes', plate: j.driverPlate || v.plate || '', photo: j.driverPhoto ?? null });
          } else Object.assign(out, { yourTrip: 'no' });
        }
      } catch { /* not signed in: generic answer */ }
    }
    send(res, 200, out);
  });
}
