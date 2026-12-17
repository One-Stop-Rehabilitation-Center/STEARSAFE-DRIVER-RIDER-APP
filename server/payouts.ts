// Driver payouts through Stripe Connect (Express accounts).
// Riders pay STEARSafe at booking (Stripe Checkout). When a job is completed, the driver's share
// (driverEarningsCents) is transferred to their Stripe account, tied to the rider's charge so the
// money is available, with an idempotency key so a job can never be paid twice.
// Drivers set up payouts once in the app (Stripe hosts the bank-account and tax-ID form; STEARSafe never sees them).
// Stripe can also file the drivers' 1099 forms for the platform (Stripe Connect tax reporting).
import type { Express, Request, Response } from 'express';
import { firebase, send, requireUser, stripe, stripeGet } from './v1.ts';
import { payTipForJob, payCancelFeeForJob } from './trip.ts';
import { payOwnerForBooking } from './carshare.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');

export type PayoutStatus = 'paid' | 'waiting_for_setup' | 'failed' | 'not_due';

/** Transfers the driver's share for one completed, paid job. Safe to call more than once. */
export async function payDriverForJob(jobId: string): Promise<PayoutStatus> {
  const { db } = firebase()!;
  const ref = db.collection('jobs').doc(jobId);
  const job = (await ref.get()).data();
  if (!job || job.status !== 'completed' || job.paymentStatus !== 'paid' || !job.driverId) return 'not_due';
  if (job.payout?.status === 'paid') return 'paid';
  const driver = (await db.collection('users').doc(job.driverId).get()).data() ?? {};
  const acct = driver.stripeAccountId;
  if (!acct || driver.payoutsEnabled !== true) {
    await ref.update({ payout: { status: 'waiting_for_setup', amountCents: job.driverEarningsCents ?? 0 } });
    return 'waiting_for_setup';
  }
  try {
    const form: Record<string, string> = {
      amount: String(job.driverEarningsCents ?? 0),
      currency: 'usd',
      destination: acct,
      transfer_group: `job_${jobId}`,
      'metadata[jobId]': jobId,
    };
    if (job.paymentIntentId) {
      const pi = await stripeGet(`payment_intents/${encodeURIComponent(job.paymentIntentId)}`);
      if (pi.latest_charge) form.source_transaction = String(pi.latest_charge);
    }
    const t = await stripe('transfers', form, `transfer-job-${jobId}`);
    await ref.update({ payout: { status: 'paid', amountCents: job.driverEarningsCents ?? 0, transferId: t.id, paidAtMs: Date.now() } });
    return 'paid';
  } catch (e) {
    await ref.update({ payout: { status: 'failed', amountCents: job.driverEarningsCents ?? 0, error: String((e as Error).message).slice(0, 200) } });
    return 'failed';
  }
}

export function registerPayoutRoutes(app: Express) {
  // Driver: open Stripe's hosted payout setup (bank account, tax ID). Creates the account the first time.
  app.post('/api/v1/driver/payouts/setup', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!process.env.STRIPE_SECRET_KEY) return send(res, 503, { error: 'Payouts are not set up yet.' });
    const { db } = firebase()!;
    const uref = db.collection('users').doc(user.uid);
    const u = (await uref.get()).data() ?? {};
    if (!u.roles?.driver && u.vehicleOwner !== true) return send(res, 403, { error: 'Only drivers and vehicle owners get payouts.' });
    try {
      let acct = u.stripeAccountId as string | undefined;
      if (!acct) {
        const a = await stripe(
          'accounts',
          {
            type: 'express',
            country: 'US',
            business_type: 'individual',
            'capabilities[transfers][requested]': 'true',
            ...(u.email ? { email: String(u.email) } : {}),
            'metadata[uid]': user.uid,
          },
          `account-${user.uid}`
        );
        acct = String(a.id);
        await uref.set({ stripeAccountId: acct, payoutsEnabled: false }, { merge: true });
      }
      const base = appUrl() || 'https://stearsafe.com';
      const link = await stripe('account_links', { account: acct, type: 'account_onboarding', refresh_url: `${base}/?payouts=retry`, return_url: `${base}/?payouts=done` });
      send(res, 201, { url: link.url });
    } catch {
      send(res, 502, { error: 'Could not open payout setup. Please try again.' });
    }
  });

  // Driver: is payout setup finished? Pays any jobs that were waiting for it.
  app.get('/api/v1/driver/payouts/status', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const { db } = firebase()!;
    const uref = db.collection('users').doc(user.uid);
    const u = (await uref.get()).data() ?? {};
    if (!u.stripeAccountId) return send(res, 200, { setUp: false, payoutsEnabled: false, paidNow: 0 });
    let enabled = u.payoutsEnabled === true;
    try {
      const a = await stripeGet(`accounts/${encodeURIComponent(u.stripeAccountId)}`);
      enabled = a.payouts_enabled === true && a.capabilities?.transfers === 'active';
      if (enabled !== u.payoutsEnabled) await uref.set({ payoutsEnabled: enabled }, { merge: true });
    } catch {
      /* keep the stored value */
    }
    let paidNow = 0;
    if (enabled) {
      const waiting = await db.collection('jobs').where('driverId', '==', user.uid).where('status', '==', 'completed').get();
      for (const d of waiting.docs) {
        const p = d.data().payout?.status;
        if ((p === 'waiting_for_setup' || p === 'failed') && (await payDriverForJob(d.id)) === 'paid') paidNow++;
        const tp = d.data().tip?.payout?.status;
        if (d.data().tip?.status === 'paid' && tp !== 'paid' && (await payTipForJob(d.id)) === 'paid') paidNow++;
      }
    }
    if (enabled) {
      const cancelled = await db.collection('jobs').where('driverId', '==', user.uid).where('status', '==', 'cancelled').get();
      for (const d of cancelled.docs) {
        const c = d.data().cancellation;
        if (c?.feeCents > 0 && c.payout?.status !== 'paid' && (await payCancelFeeForJob(d.id)) === 'paid') paidNow++;
      }
    }
    if (enabled) {
      const rentals = await db.collection('carShareBookings').where('ownerId', '==', user.uid).where('status', '==', 'returned').get();
      for (const d of rentals.docs) {
        const p = d.data().payout?.status;
        if ((p === 'waiting_for_setup' || p === 'failed') && (await payOwnerForBooking(d.id)) === 'paid') paidNow++;
      }
    }
    send(res, 200, { setUp: true, payoutsEnabled: enabled, paidNow });
  });
}
