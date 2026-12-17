// The driver's own safety check history (old build's fatigue trend chart, done with real results).
// Shows the last 30 days: one bar per check, coloured pass / recheck / fail, plus a plain-language tip.
import React, { useEffect, useState } from 'react';
import { call } from './api';
import { historyTip, bodyClockTip, type CheckRow as Row } from '../../shared/safety/safetyHistory';


const COLOR: Record<string, string> = { pass: 'bg-emerald-400', recheck: 'bg-amber-400', fail: 'bg-red-500' };

export const SafetyHistory: React.FC = () => {
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => {
    call<{ checks: Row[] }>('/api/v1/safety/history', undefined, 'GET')
      .then((r) => setRows(r.checks))
      .catch(() => setRows([]));
  }, []);
  if (!rows || rows.length === 0) return null;
  const count = (v: string) => rows.filter((r) => r.verdict === v).length;
  const tip = historyTip(rows);
  return (
    <section aria-label="Your last 30 days of safety checks" className="space-y-2 rounded-2xl bg-neutral-900 border border-white/10 p-3">
      <h3 className="text-sm font-bold text-white">Your last 30 days</h3>
      <div className="flex items-end gap-0.5 h-16" role="img" aria-label={`${count('pass')} passed, ${count('recheck')} asked to rest, ${count('fail')} not cleared`}>
        {rows.slice(-60).map((r) => (
          <div
            key={r.atMs}
            title={`${new Date(r.atMs).toLocaleString()} · ${r.verdict}`}
            className={`flex-1 min-w-[3px] rounded-t ${COLOR[r.verdict] ?? 'bg-neutral-500'}`}
            style={{ height: `${Math.max(15, Math.min(100, r.points))}%` }}
          />
        ))}
      </div>
      <p className="text-xs text-neutral-300">
        {count('pass')} passed · {count('recheck')} asked to rest · {count('fail')} not cleared
      </p>
      {tip && <p className="text-xs text-amber-200">{tip}</p>}
      {bodyClockTip(new Date().getHours()) && <p className="text-xs text-amber-200">{bodyClockTip(new Date().getHours())}</p>}
    </section>
  );
};
