// Rider rewards routes. Rules: shared/rewards/tiers.ts.
import type { Express, Request, Response } from 'express';
import { firebase, send, requireUser } from './v1.ts';
import { recordTranslatorPass } from './language.ts';
import { tierFor, nextTier, translatorDaysLeft, countRides, monthKey } from '../shared/rewards/tiers.ts';

export async function riderRides(uid: string): Promise<number> {
  const snap = await firebase()!.db.collection('jobs').where('riderId', '==', uid).where('status', '==', 'completed').get();
  return countRides(snap.docs.map((d) => d.data() as { status?: string; completedAtMs?: number }));
}

export function registerRewardRoutes(app: Express) {
  app.get('/api/v1/rewards', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const rides = await riderRides(user.uid);
    const tier = tierFor(rides);
    const u = (await firebase()!.db.collection('users').doc(user.uid).get()).data() ?? {};
    send(res, 200, { rides, tier, next: nextTier(rides), translatorDaysLeft: translatorDaysLeft(tier, u.rewardsUsed) });
  });

  // Free translator day pass from the monthly allowance (Gold and up).
  app.post('/api/v1/rewards/translator-day', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const tier = tierFor(await riderRides(user.uid));
    const ref = db.collection('users').doc(user.uid);
    const ok = await db.runTransaction(async (tx) => {
      const u = (await tx.get(ref)).data() ?? {};
      if (translatorDaysLeft(tier, u.rewardsUsed) <= 0) return false;
      const m = monthKey();
      const used = u.rewardsUsed?.month === m ? Number(u.rewardsUsed.translatorDays) || 0 : 0;
      tx.set(ref, { rewardsUsed: { month: m, translatorDays: used + 1 } }, { merge: true });
      return true;
    });
    if (!ok) return send(res, 403, { error: tier.translatorDaysPerMonth ? 'You have used this month’s free passes.' : 'Free translator passes start at Gold (15 rides in 12 months).' });
    await recordTranslatorPass(user.uid, 1);
    send(res, 200, { ok: true });
  });
}
