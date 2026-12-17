// Meet-up check routes. The driver's phone shares its position with the rider's app only while heading to
// pickup (accepted / arrived); it is deleted when the trip starts. The rider confirms "ready to ride".
import type { Express, Request, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser } from './v1.ts';
import { SHARE_DRIVER_LOCATION, READY_CHECK_TYPES } from '../shared/safety/meetup.ts';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function registerMeetupRoutes(app: Express) {
  app.post('/api/v1/jobs/:id/driver-location', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const lat = num(req.body?.lat);
    const lng = num(req.body?.lng);
    const accM = num(req.body?.accuracy);
    if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) return send(res, 400, { error: 'Bad location.' });
    const ref = firebase()!.db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job) return send(res, 404, { error: 'Job not found.' });
    if (job.driverId !== user.uid) return send(res, 403, { error: 'This is not your job.' });
    if (!SHARE_DRIVER_LOCATION.includes(job.status)) return send(res, 409, { error: 'Location is shared only on the way to pickup.' });
    const now = Date.now();
    if (job.driverLoc?.atMs && now - job.driverLoc.atMs < 4000) return send(res, 200, { ok: true, skipped: true });
    const loc = { lat, lng, accM: accM !== null && accM >= 0 ? Math.min(accM, 500) : null, atMs: now };
    // The first position after accepting is where the driver started toward the pickup (used for cancellation fees).
    await ref.update(job.driverStartLoc ? { driverLoc: loc } : { driverLoc: loc, driverStartLoc: { lat, lng, atMs: now } });
    send(res, 200, { ok: true });
  });

  app.post('/api/v1/jobs/:id/rider-ready', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const ref = firebase()!.db.collection('jobs').doc(String(req.params.id));
    const job = (await ref.get()).data();
    if (!job) return send(res, 404, { error: 'Job not found.' });
    if (job.riderId !== user.uid) return send(res, 403, { error: 'Only the rider can confirm.' });
    if (!READY_CHECK_TYPES.includes(job.type)) return send(res, 409, { error: 'This check is for rides only.' });
    if (!SHARE_DRIVER_LOCATION.includes(job.status)) return send(res, 409, { error: 'Your driver is not at pickup yet.' });
    if (!job.riderReadyAtMs) await ref.update({ riderReadyAtMs: Date.now(), updatedAt: FieldValue.serverTimestamp() });
    send(res, 200, { ok: true });
  });
}
