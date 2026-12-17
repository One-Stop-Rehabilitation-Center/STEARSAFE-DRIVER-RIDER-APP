// Franchise operator dashboard: jobs in the territory this month and the operator's share of the platform fee.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { call } from './api';
import { money } from './types';

interface Dashboard {
  territory: { name: string; radiusMiles: number; sharePct: number };
  month: string;
  jobs: number;
  byType: Record<string, number>;
  grossCents: number;
  platformFeeCents: number;
  franchiseCents: number;
  recent: { jobId: string; type: string; completedAtMs: number; fareCents: number; franchiseCents: number }[];
}

export const FranchiseScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [d, setD] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setD(null);
    call<Dashboard>(`/api/v1/franchise/dashboard?month=${month}`, undefined, 'GET')
      .then(setD)
      .catch((e) => setError((e as Error).message));
  }, [month]);

  const tile = (label: string, value: string) => (
    <div className="p-3 rounded-xl bg-neutral-950 border border-white/10">
      <div className="text-xs text-neutral-400">{label}</div>
      <div className="text-xl font-black tabular-nums">{value}</div>
    </div>
  );

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>
      <h2 className="text-xl font-black">Franchise territory</h2>
      <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15" aria-label="Month" />
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {!d && !error && <Loader2 className="w-5 h-5 animate-spin" />}
      {d && (
        <>
          <p className="text-sm text-neutral-400">
            {d.territory.name} · {d.territory.radiusMiles}-mile radius · you earn {d.territory.sharePct}% of STEARSafe’s fee
          </p>
          <div className="grid grid-cols-2 gap-2">
            {tile('Your earnings', money(d.franchiseCents))}
            {tile('Completed jobs', String(d.jobs))}
            {tile('Rider payments', money(d.grossCents))}
            {tile('STEARSafe fee', money(d.platformFeeCents))}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-neutral-400"><th className="py-1">Date</th><th>Type</th><th className="text-right">Fare</th><th className="text-right">Yours</th></tr>
            </thead>
            <tbody>
              {d.recent.map((r) => (
                <tr key={r.jobId} className="border-t border-white/5">
                  <td className="py-1">{new Date(r.completedAtMs).toLocaleDateString()}</td>
                  <td>{r.type.replace('_', ' ')}</td>
                  <td className="text-right tabular-nums">{money(r.fareCents)}</td>
                  <td className="text-right tabular-nums">{money(r.franchiseCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.jobs === 0 && <p className="text-sm text-neutral-400">No completed jobs in this territory this month yet.</p>}
        </>
      )}
    </div>
  );
};
