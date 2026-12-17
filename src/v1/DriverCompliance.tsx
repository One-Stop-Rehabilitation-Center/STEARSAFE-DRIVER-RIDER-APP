// Driver checklist for Michigan's TNC rules (2016 PA 345): what is done, what is missing, and a button to start
// the background check. Shown on the driver home screen until everything is in place.
import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Loader2, ExternalLink } from 'lucide-react';
import { call } from './api';

interface Eligibility {
  enforced: boolean;
  eligible: boolean;
  reasons: string[];
  renewByMs: number | null;
  background: { status: string };
}

export const DriverCompliance: React.FC<{ onChange?: (eligible: boolean) => void }> = ({ onChange }) => {
  const [e, setE] = useState<Eligibility | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await call<Eligibility>('/api/v1/driver/eligibility', undefined, 'GET');
      setE(r);
      onChange?.(r.eligible || !r.enforced);
    } catch {
      /* try again on the next open */
    }
  }, [onChange]);
  useEffect(() => {
    void load();
  }, [load]);

  const start = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call<{ url?: string; message?: string }>('/api/v1/driver/background-check');
      if (r.url) window.open(r.url, '_blank', 'noopener');
      setMsg(r.url ? 'Checkr opened in a new window. Results usually take 1–3 business days.' : r.message ?? 'Started.');
      await load();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!e) return null;
  if (e.eligible) {
    return e.renewByMs && e.renewByMs - Date.now() < 30 * 86_400_000 ? (
      <p className="text-xs text-amber-300">Michigan checks renew by {new Date(e.renewByMs).toLocaleDateString()}.</p>
    ) : null;
  }
  const canStart = ['none', 'not_eligible'].includes(e.background.status) || e.reasons.some((r) => r.includes('over 1 year'));
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-amber-400/40 space-y-2">
      <div className="flex items-center gap-2 font-bold">
        <ClipboardCheck className="w-5 h-5 text-amber-300" /> Michigan driver requirements
      </div>
      <ul className="text-sm text-neutral-300 list-disc pl-5 space-y-1">
        {e.reasons.map((r) => <li key={r}>{r}</li>)}
      </ul>
      {canStart && (
        <button onClick={start} disabled={busy} className="w-full min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold flex items-center justify-center gap-2 disabled:opacity-50">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />} Start my background check
        </button>
      )}
      {msg && <p className="text-sm text-cyan-200">{msg}</p>}
      <p className="text-[11px] text-neutral-500">
        Michigan requires a yearly criminal background check and driving record for rideshare drivers, drivers aged 19+, and a yearly
        mechanic inspection for vehicles 5 years old or older.
      </p>
    </div>
  );
};

/** Driver payouts: one-time Stripe setup (bank account and tax ID on Stripe's own page), then automatic payment per job. */
export const DriverPayouts: React.FC = () => {
  const [s, setS] = useState<{ setUp: boolean; payoutsEnabled: boolean; paidNow: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await call<{ setUp: boolean; payoutsEnabled: boolean; paidNow: number }>('/api/v1/driver/payouts/status', undefined, 'GET');
      setS(r);
      if (r.paidNow > 0) setMsg(`${r.paidNow} held payment${r.paidNow === 1 ? '' : 's'} sent to your bank account.`);
    } catch {
      /* try again later */
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const setup = async () => {
    setBusy(true);
    try {
      const r = await call<{ url: string }>('/api/v1/driver/payouts/setup');
      window.location.href = r.url;
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  };
  if (!s || s.payoutsEnabled) return msg ? <p className="text-sm text-emerald-300">{msg}</p> : null;
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
      <div className="font-bold">Get paid</div>
      <p className="text-sm text-neutral-300">
        {s.setUp ? 'Finish your payout setup so your earnings can be sent.' : 'Add your bank account once. Your share of each job is sent automatically when the job is completed.'}
        {' '}Your earnings are held safely until setup is done.
      </p>
      <button onClick={setup} disabled={busy} className="w-full min-h-[48px] rounded-xl bg-emerald-500 text-neutral-950 font-bold flex items-center justify-center gap-2 disabled:opacity-50">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} {s.setUp ? 'Finish payout setup' : 'Set up payouts'}
      </button>
      <p className="text-[11px] text-neutral-500">Stripe collects your bank and tax details on its own secure page. STEARSafe never sees them.</p>
      {msg && <p className="text-sm text-red-300">{msg}</p>}
    </div>
  );
};
