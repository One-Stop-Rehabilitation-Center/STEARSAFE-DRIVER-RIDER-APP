import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, Plus, Loader2 } from 'lucide-react';
import { call, authFetch } from './api';
import { apiUrl } from '../lib/api';
import { money, type Job } from './types';
import type { ScheduleCSummary, ExpenseCategory } from '../../shared/safety/scheduleC';

/**
 * Schedule C summary (patent claim 3), built on the server from completed jobs:
 * the acceptance starts business miles, the phone's GPS measures each leg, and earnings, fees, tolls,
 * parking and the driver's own expenses are sorted into IRS Schedule C lines.
 * A record-keeping aid, not tax advice.
 */

const CATS: { id: ExpenseCategory; label: string }[] = [
  { id: 'phone', label: 'Phone bill' },
  { id: 'fuel', label: 'Fuel' },
  { id: 'repairs', label: 'Repairs' },
  { id: 'insurance', label: 'Car insurance' },
  { id: 'car_wash', label: 'Car wash' },
  { id: 'supplies', label: 'Supplies (water, chargers)' },
  { id: 'other', label: 'Other' },
];

export const TaxSummary: React.FC<{ jobs: Job[] }> = ({ jobs }) => {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [method, setMethod] = useState<'standard' | 'actual'>('standard');
  const [mpg, setMpg] = useState(25);
  const [summary, setSummary] = useState<ScheduleCSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [cat, setCat] = useState<ExpenseCategory>('phone');
  const [amount, setAmount] = useState('');
  const [share, setShare] = useState('50');
  const [busy, setBusy] = useState(false);
  const completed = jobs.filter((j) => j.status === 'completed').length;

  const query = `year=${year}&method=${method}&mpg=${mpg}`;
  const load = useCallback(async () => {
    try {
      const r = await call<{ summary: ScheduleCSummary }>(`/api/v1/tax/schedule-c?${query}`, undefined, 'GET');
      setSummary(r.summary);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [query]);
  useEffect(() => {
    void load();
  }, [load, completed]);

  const addExpense = async () => {
    const cents = Math.round(parseFloat(amount) * 100);
    if (!(cents > 0)) return setError('Enter an amount.');
    setBusy(true);
    try {
      await call('/api/v1/tax/expenses', { category: cat, amountCents: cents, ...(cat === 'phone' ? { businessShare: Math.min(100, Math.max(0, Number(share))) / 100 } : {}) });
      setAmount('');
      setAdding(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const res = await authFetch(apiUrl(`/api/v1/tax/schedule-c?${query}&format=csv`));
      if (!res.ok) throw new Error('Could not build the file.');
      const name = `STEARSafe-ScheduleC-${year}.csv`;
      const file = new File([await res.text()], name, { type: 'text/csv' });
      const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: name }).catch(() => {});
        return;
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const field = 'min-h-[40px] px-2 rounded-lg bg-neutral-950 border border-white/15 text-sm';
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold">Schedule C tax summary</h3>
        <select value={year} onChange={(e) => setYear(Number(e.target.value))} className={field} aria-label="Tax year">
          {[thisYear, thisYear - 1].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
      <div className="flex gap-2 text-sm">
        <select value={method} onChange={(e) => setMethod(e.target.value as 'standard' | 'actual')} className={`${field} flex-1`} aria-label="Car expense method">
          <option value="standard">Standard mileage rate</option>
          <option value="actual">Actual car expenses</option>
        </select>
        <label className="flex items-center gap-1 text-xs text-neutral-400">MPG
          <input type="number" min={5} max={150} value={mpg} onChange={(e) => setMpg(Number(e.target.value) || 25)} className={`${field} w-16`} />
        </label>
      </div>

      {summary ? (
        <>
          <table className="w-full text-sm">
            <tbody>
              {summary.lines.map((l) => (
                <tr key={l.line} className="border-t border-white/5">
                  <td className="py-1 pr-2 text-neutral-400 whitespace-nowrap">Line {l.line}</td>
                  <td className="py-1 pr-2">{l.label}</td>
                  <td className="py-1 text-right tabular-nums">{money(l.cents)}</td>
                </tr>
              ))}
              <tr className="border-t border-white/20 font-bold">
                <td className="py-1" colSpan={2}>Net profit (line 31)</td>
                <td className="py-1 text-right tabular-nums text-emerald-300">{money(summary.netProfitCents)}</td>
              </tr>
            </tbody>
          </table>
          <p className="text-xs text-neutral-400">
            {summary.businessMiles} business miles ({summary.measuredMiles} measured by GPS) · about {summary.fuelGallons} gallons of fuel
          </p>
        </>
      ) : (
        !error && <Loader2 className="w-4 h-4 animate-spin" />
      )}

      {adding ? (
        <div className="space-y-2">
          <select value={cat} onChange={(e) => setCat(e.target.value as ExpenseCategory)} className={`${field} w-full`} aria-label="Expense type">
            {CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <div className="flex gap-2">
            <input inputMode="decimal" placeholder="Amount ($)" value={amount} onChange={(e) => setAmount(e.target.value)} className={`${field} flex-1`} />
            {cat === 'phone' && (
              <label className="flex items-center gap-1 text-xs text-neutral-400">% for driving
                <input type="number" min={0} max={100} value={share} onChange={(e) => setShare(e.target.value)} className={`${field} w-16`} />
              </label>
            )}
          </div>
          <button onClick={addExpense} disabled={busy} className="w-full min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold text-sm">Save expense</button>
        </div>
      ) : (
        <button onClick={() => setAdding(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
          <Plus className="w-4 h-4" /> Add an expense
        </button>
      )}
      <button onClick={exportCsv} className="w-full min-h-[44px] rounded-xl bg-neutral-800 hover:bg-neutral-700 text-sm font-semibold flex items-center justify-center gap-2">
        <FileDown className="w-4 h-4" /> Export {year} Schedule C for my tax preparer (CSV)
      </button>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {summary?.notes.map((n) => <p key={n} className="text-[11px] text-neutral-500">{n}</p>)}
      <p className="text-[11px] text-neutral-500">A record-keeping aid, not tax advice.</p>
    </div>
  );
};
