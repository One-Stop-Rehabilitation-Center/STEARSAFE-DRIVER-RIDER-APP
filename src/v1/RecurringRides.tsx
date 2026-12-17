// Repeat rides: reminders to book a ride you take often (kept on this phone only).
import React, { useEffect, useState } from 'react';
import { nextPickups, dueNow, daysText, MAX_ROUTINES, LEAD_CHOICES, type Routine } from '../../shared/trip/recurring';

const KEY = 'stearsafe.routines.v1';
export function loadRoutines(): Routine[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? (v as Routine[]) : []; } catch { return []; }
}
function saveRoutines(r: Routine[]) {
  try { localStorage.setItem(KEY, JSON.stringify(r.slice(0, MAX_ROUTINES))); } catch { /* private mode */ }
  window.dispatchEvent(new Event('stearsafe:routines'));
}

/** Reminders for the next 7 days, merged into the phone's ride reminders (see reminders.ts). */
export function routineReminders(nowMs = Date.now()): { id: number; atMs: number; title: string; body: string }[] {
  const out: { id: number; atMs: number; title: string; body: string }[] = [];
  for (const r of loadRoutines()) {
    for (const p of nextPickups(r, nowMs, 7)) {
      const atMs = p - r.leadMin * 60_000;
      if (atMs <= nowMs) continue;
      let h = 11; for (const c of `${r.id}:${p}`) h = (h * 31 + c.charCodeAt(0)) | 0;
      out.push({ id: Math.abs(h) % 2147483000 || 2, atMs, title: `Time to book: ${r.label}`, body: `${r.time} ride to ${r.dropoff}. Open STEARSafe to book it.` });
    }
  }
  return out;
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Repeat this trip" form, opened from a past trip. */
export const RepeatTripForm: React.FC<{ trip: { type: string; pickup: string; dropoff: string }; onDone: () => void }> = ({ trip, onDone }) => {
  const [label, setLabel] = useState(`Ride to ${trip.dropoff.split(',')[0]}`);
  const [time, setTime] = useState('07:30');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [lead, setLead] = useState(15);
  const save = () => {
    const list = loadRoutines();
    if (list.length >= MAX_ROUTINES) { window.alert(`You can save up to ${MAX_ROUTINES} repeat rides.`); return; }
    saveRoutines([...list, { id: `r${Date.now()}`, label: label.trim().slice(0, 40) || 'My ride', type: trip.type, pickup: trip.pickup, dropoff: trip.dropoff, time, days, leadMin: lead, on: true }]);
    onDone();
  };
  return (
    <div className="rounded-xl bg-neutral-950 p-3 space-y-2 text-sm">
      <p className="font-semibold">Remind me to book this ride</p>
      <input value={label} onChange={(e) => setLabel(e.target.value)} aria-label="Name" className="w-full min-h-[44px] rounded-xl bg-neutral-800 px-3" />
      <div className="flex flex-wrap gap-1">{DAY.map((d, i) => (
        <button key={d} onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])} aria-pressed={days.includes(i)} className={`min-h-[40px] px-3 rounded-lg ${days.includes(i) ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-800'}`}>{d}</button>))}</div>
      <div className="grid grid-cols-2 gap-2">
        <label>Pickup time<input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3" /></label>
        <label>Remind me<select value={lead} onChange={(e) => setLead(Number(e.target.value))} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-2">{LEAD_CHOICES.map((m) => <option key={m} value={m}>{m} min before</option>)}</select></label>
      </div>
      <div className="flex gap-2">
        <button disabled={!days.length} onClick={save} className="flex-1 min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold disabled:opacity-40">Save</button>
        <button onClick={onDone} className="min-h-[44px] px-4 rounded-xl bg-neutral-800">Cancel</button>
      </div>
    </div>
  );
};

/** List of saved repeat rides plus a "Book it now" banner when one is due. */
export const RecurringRides: React.FC<{ onBook: (r: Routine) => void }> = ({ onBook }) => {
  const [list, setList] = useState<Routine[]>(loadRoutines);
  useEffect(() => {
    const re = () => setList(loadRoutines());
    window.addEventListener('stearsafe:routines', re);
    const t = setInterval(re, 60_000);
    return () => { window.removeEventListener('stearsafe:routines', re); clearInterval(t); };
  }, []);
  if (!list.length) return null;
  const due = dueNow(list);
  return (
    <section aria-label="Repeat rides" className="space-y-2">
      {due && (
        <button onClick={() => onBook(due.routine)} className="w-full text-left rounded-2xl bg-cyan-950 border border-cyan-500 p-3">
          <b>{due.routine.label}</b> at {due.routine.time} — tap to book it now
        </button>
      )}
      <details className="rounded-2xl bg-neutral-900 border border-white/10 p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Repeat rides ({list.length})</summary>
        {list.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-2 mt-2">
            <span>{r.label} · {daysText(r.days)} {r.time} · reminder {r.leadMin} min before</span>
            <span className="flex gap-2">
              <button onClick={() => { const n = list.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)); saveRoutines(n); setList(n); }} className="text-xs underline">{r.on ? 'Pause' : 'Resume'}</button>
              <button onClick={() => { const n = list.filter((x) => x.id !== r.id); saveRoutines(n); setList(n); }} className="text-xs underline text-red-300">Delete</button>
            </span>
          </div>
        ))}
      </details>
    </section>
  );
};
