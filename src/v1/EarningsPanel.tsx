// "My earnings": base pay and tips per day for the last 7 or 30 days (old build's tips vs base fare chart).
import React, { useMemo, useState } from 'react';
import type { Job } from './types';
import { earningsSummary } from '../../shared/trip/earnings';

const $ = (c: number) => `$${(c / 100).toFixed(2)}`;

export const EarningsPanel: React.FC<{ jobs: Job[] }> = ({ jobs }) => {
  const [range, setRange] = useState<7 | 30>(7);
  const s = useMemo(() => earningsSummary(jobs as never, range), [jobs, range]);
  if (!jobs.some((j) => j.status === 'completed')) return null;
  const max = Math.max(1, ...s.days.map((d) => d.baseCents + d.tipCents));
  return (
    <section aria-label="My earnings" className="rounded-2xl bg-neutral-900 border border-white/10 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">My earnings</h3>
        <div className="flex gap-1">
          {([7, 30] as const).map((r) => (
            <button key={r} onClick={() => setRange(r)} aria-pressed={range === r} className={`min-h-[40px] px-3 rounded-lg text-sm ${range === r ? 'bg-cyan-500 text-neutral-950 font-bold' : 'bg-neutral-800'}`}>{r} days</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div><p className="text-xl font-black">{$(s.totalCents)}</p><p className="text-xs text-neutral-400">total</p></div>
        <div><p className="text-xl font-black text-emerald-300">{$(s.tipCents)}</p><p className="text-xs text-neutral-400">tips ({s.tipPct}% of pay)</p></div>
        <div><p className="text-xl font-black">{s.trips}</p><p className="text-xs text-neutral-400">trips</p></div>
      </div>
      <div className="flex items-end gap-0.5 h-24" role="img" aria-label={`Earnings per day for the last ${range} days`}>
        {s.days.map((d) => (
          <div key={d.day} className="flex-1 flex flex-col justify-end" title={`${d.day}: pay ${$(d.baseCents)}, tips ${$(d.tipCents)}, ${d.trips} trips`}>
            <div className="bg-emerald-400 rounded-t" style={{ height: `${(d.tipCents / max) * 100}%` }} />
            <div className="bg-cyan-500" style={{ height: `${(d.baseCents / max) * 100}%` }} />
          </div>
        ))}
      </div>
      <p className="text-xs text-neutral-400"><span className="text-cyan-300">■</span> pay after fees and insurance · <span className="text-emerald-300">■</span> tips{s.bestDay ? ` · best day ${s.bestDay.day}` : ''}</p>
    </section>
  );
};
