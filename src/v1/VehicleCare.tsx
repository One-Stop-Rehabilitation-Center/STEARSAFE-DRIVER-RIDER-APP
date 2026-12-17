// Driver's vehicle care: service reminders, fuel/charge range, and quick links to gas or charging.
// Everything is kept on this phone; logging a service can also add the cost to tax expenses (driver's choice).
import React, { useEffect, useState } from 'react';
import { call } from './api';
import { serviceStatus, minutesToCharge, FUEL_WARNING_PCT, FUEL_CRITICAL_PCT, type FuelKind, type ServiceKey } from '../../shared/vehicle/care';

const KEY = 'stearsafe.vehicleCare.v1';
export type CareState = {
  fuel: FuelKind;
  odometer: number | null;
  lastDoneAt: Partial<Record<ServiceKey, number>>;
  lastDoneAtMs?: Partial<Record<ServiceKey, number>>;
  rangeMiles: number | null;
  levelPct: number | null;
  readAtMs: number | null;
  batteryKwh: number | null;
};
const EMPTY: CareState = { fuel: 'gas', odometer: null, lastDoneAt: {}, rangeMiles: null, levelPct: null, readAtMs: null, batteryKwh: null };

export function loadCare(): CareState {
  try { return { ...EMPTY, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<CareState>) }; } catch { return { ...EMPTY }; }
}
function saveCare(s: CareState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[^0-9.]/g, '')));

export const VehicleCare: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [s, setS] = useState<CareState>(loadCare);
  const [note, setNote] = useState<string | null>(null);
  const update = (p: Partial<CareState>) => setS((prev) => { const next = { ...prev, ...p }; saveCare(next); return next; });
  const statuses = s.odometer != null ? serviceStatus(s.fuel, s.odometer, s.lastDoneAt, s.lastDoneAtMs ?? {}) : [];
  const low = s.levelPct != null && s.levelPct <= FUEL_WARNING_PCT;
  const critical = s.levelPct != null && s.levelPct <= FUEL_CRITICAL_PCT;
  const findUrl = `https://www.google.com/maps/search/${s.fuel === 'ev' ? 'EV+charging+station' : s.fuel === 'diesel' ? 'diesel+fuel' : 'gas+station'}/`;

  const logService = async (key: ServiceKey, label: string) => {
    if (s.odometer == null) { setNote('Enter your odometer first.'); return; }
    update({ lastDoneAt: { ...s.lastDoneAt, [key]: s.odometer }, lastDoneAtMs: { ...(s.lastDoneAtMs ?? {}), [key]: Date.now() } });
    const cost = window.prompt(`${label} logged at ${s.odometer.toLocaleString()} miles. What did it cost? (Leave blank to skip adding it to your tax expenses.)`, '');
    const dollars = cost ? Number(cost.replace(/[^0-9.]/g, '')) : 0;
    if (dollars > 0) {
      try {
        await call('/api/v1/tax/expenses', { category: 'repairs', amountCents: Math.round(dollars * 100), note: label });
        setNote(`Saved. $${dollars.toFixed(2)} added to your tax expenses (repairs).`);
      } catch (e) { setNote((e as Error).message); }
    } else setNote('Saved. Next reminder updated.');
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-cyan-300 underline">Back</button>
      <h2 className="text-xl font-black">My car: service, fuel and range</h2>
      <p className="text-sm text-neutral-400">Kept on this phone. General reminders only; your owner’s manual comes first.</p>

      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">Fuel
          <select value={s.fuel} onChange={(e) => update({ fuel: e.target.value as FuelKind })} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-900 px-2">
            <option value="gas">Gas</option><option value="hybrid">Hybrid</option><option value="diesel">Diesel</option><option value="ev">Electric</option>
          </select>
        </label>
        <label className="text-sm">Odometer (miles)
          <input inputMode="numeric" value={s.odometer ?? ''} onChange={(e) => update({ odometer: num(e.target.value) })} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-900 px-3" />
        </label>
        <label className="text-sm">{s.fuel === 'ev' ? 'Battery %' : 'Fuel %'} now
          <input inputMode="numeric" value={s.levelPct ?? ''} onChange={(e) => update({ levelPct: num(e.target.value), readAtMs: Date.now() })} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-900 px-3" />
        </label>
        <label className="text-sm">Miles of range left
          <input inputMode="numeric" value={s.rangeMiles ?? ''} onChange={(e) => update({ rangeMiles: num(e.target.value), readAtMs: Date.now() })} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-900 px-3" />
        </label>
      </div>
      <p className="text-xs text-neutral-400">Update range when you start a shift. Before you accept a job, STEARSafe checks it fits with a 10% reserve (readings older than 12 hours are ignored).</p>

      {low && (
        <div role="alert" className={`rounded-xl p-3 text-sm ${critical ? 'bg-red-950 text-red-200' : 'bg-amber-950 text-amber-200'}`}>
          {critical ? 'Very low. ' : 'Getting low. '}
          <a href={findUrl} target="_blank" rel="noopener noreferrer" className="underline font-bold">{s.fuel === 'ev' ? 'Find charging near me' : 'Find fuel near me'}</a>
        </div>
      )}

      {s.fuel === 'ev' && (
        <div className="rounded-xl bg-neutral-900 p-3 text-sm space-y-2">
          <label className="block">Battery size (kWh, from your manual)
            <input inputMode="numeric" value={s.batteryKwh ?? ''} onChange={(e) => update({ batteryKwh: num(e.target.value) })} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3" />
          </label>
          {s.batteryKwh && s.levelPct != null && s.levelPct < 80 && (
            <p>To reach 80%: about {minutesToCharge(s.batteryKwh, s.levelPct, 80, 'dc')} min on a fast charger, {minutesToCharge(s.batteryKwh, s.levelPct, 80, 'l2')} min on Level 2.</p>
          )}
          <p className="text-neutral-400">Tips: charging to 80% for daily driving is easier on the battery. In cold weather, turn on battery preconditioning in your car’s navigation before a fast charger. Off-peak home charging usually costs less.</p>
        </div>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-bold text-neutral-300">Service reminders</h3>
        {s.odometer == null && <p className="text-sm text-neutral-400">Enter your odometer to see what’s due.</p>}
        {statuses.map((x) => (
          <div key={x.key} className={`rounded-xl p-3 text-sm ${x.state === 'overdue' ? 'bg-red-950' : x.state === 'soon' ? 'bg-amber-950' : 'bg-neutral-900'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">{x.label}</span>
              <span>
                {x.state === 'unknown' ? 'Last done: not logged' : x.state === 'overdue' ? `${Math.abs(x.milesLeft).toLocaleString()} mi overdue` : `${x.milesLeft.toLocaleString()} mi left`}
              </span>
            </div>
            <p className="text-xs text-neutral-400 mt-1">{x.tip}</p>
            <button onClick={() => void logService(x.key, x.label)} className="mt-2 min-h-[44px] px-3 rounded-xl bg-neutral-800 text-cyan-300 font-semibold">I just had this done</button>
          </div>
        ))}
      </div>
      {note && <p role="status" className="text-sm text-cyan-200">{note}</p>}
    </div>
  );
};

/** Small banner on the driver screen when a service is due soon or overdue (old build's chime + voice reminder). */
export const CareReminder: React.FC<{ onOpen: () => void; speak: (t: string) => void }> = ({ onOpen, speak }) => {
  const s = loadCare();
  const due = s.odometer != null ? serviceStatus(s.fuel, s.odometer, s.lastDoneAt, s.lastDoneAtMs ?? {}).filter((x) => x.state === 'overdue' || x.state === 'soon') : [];
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (due.length && !shown) { setShown(true); speak(`Vehicle reminder: ${due[0].label} is ${due[0].state === 'overdue' ? 'overdue' : 'due soon'}.`); }
  }, [due.length, shown, speak]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!due.length) return null;
  const overdue = due.some((x) => x.state === 'overdue');
  return (
    <button onClick={onOpen} className={`w-full text-left rounded-2xl p-3 text-sm ${overdue ? 'bg-red-950 border border-red-500' : 'bg-amber-950 border border-amber-500'}`}>
      <b>{overdue ? 'Service overdue: ' : 'Service due soon: '}</b>{due.map((x) => x.label).join(', ')}. Tap to log it.
    </button>
  );
};
