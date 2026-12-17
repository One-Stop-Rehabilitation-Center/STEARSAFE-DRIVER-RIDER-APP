// Daily vehicle check before driving (old builds' pre-trip inspection). Rules: shared/vehicle/inspection.ts.
import React, { useState } from 'react';
import { call } from './api';
import type { Profile } from './types';
import { itemsFor, inspectionCurrent, inspectionReport, type InspectionResult } from '../../shared/vehicle/inspection';
import { loadCare } from './VehicleCare';

const ANGLES = ['Dashboard (after starting)', 'Front', 'Rear', 'Driver side', 'Passenger side'];

export const VehicleCheck: React.FC<{ profile: Profile; speak: (t: string) => void }> = ({ profile, speak }) => {
  const seats = Object.values(profile.carSeats ?? {}).some((n) => Number(n) > 0);
  const items = itemsFor(seats);
  const [last, setLast] = useState<InspectionResult | null>(profile.vehicleCheck ?? null);
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, 'ok' | 'problem'>>({});
  const [photos, setPhotos] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const current = inspectionCurrent(last);
  const done = items.filter((i) => answers[i.key]).length;

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await call<InspectionResult>('/api/v1/driver/vehicle-check', { answers });
      setLast(r);
      if (r.passed) { setOpen(false); speak('Vehicle check done. Drive safe.'); }
      else speak('Please fix the problems before driving for STEARSafe, then check again.');
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const report = () => {
    if (!last) return;
    const v = profile.vehicle;
    const text = inspectionReport({ driverName: profile.name, vehicle: v ? `${v.year ?? ''} ${v.make} ${v.model} (${v.plate})`.trim() : 'Not listed', odometer: loadCare().odometer, result: last, offersCarSeats: seats });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = `STEARSafe-vehicle-check-${new Date(last.atMs).toISOString().slice(0, 10)}.txt`; a.click();
  };

  if (!open) {
    return (
      <section aria-label="Daily vehicle check" className={`rounded-2xl p-4 space-y-2 ${current ? 'bg-neutral-900 border border-white/10' : 'bg-amber-950 border border-amber-500'}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-bold">Daily vehicle check</h3>
            <p className="text-sm text-neutral-300">
              {current ? `Done ${new Date(last!.atMs).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })} — good for 24 hours.`
                : last && !last.passed ? 'Problems found last time. Fix them, then check again.'
                : 'Needed once every 24 hours before you accept jobs. About 3 minutes.'}
            </p>
          </div>
          <button onClick={() => { setAnswers({}); setOpen(true); }} className={`min-h-[48px] px-4 rounded-xl font-bold ${current ? 'bg-neutral-800' : 'bg-amber-400 text-neutral-950'}`}>{current ? 'Check again' : 'Start'}</button>
        </div>
        {last && <button onClick={report} className="text-xs text-cyan-300 underline">Download last check report</button>}
      </section>
    );
  }
  return (
    <section aria-label="Daily vehicle check" className="rounded-2xl bg-neutral-900 border border-cyan-500/40 p-4 space-y-3">
      <div className="flex items-center justify-between"><h3 className="font-bold">Daily vehicle check</h3><span className="text-sm text-neutral-400">{done}/{items.length}</span></div>
      <div className="h-2 rounded-full bg-neutral-800 overflow-hidden"><div className="h-full bg-cyan-500" style={{ width: `${(done / items.length) * 100}%` }} /></div>
      <p className="text-xs text-neutral-400">Walk around the car. Answer honestly — any problem means fix it before driving for STEARSafe.</p>
      {items.map((i) => (
        <div key={i.key} className="rounded-xl bg-neutral-950 p-3 space-y-2">
          <p className="font-semibold">{i.label}</p>
          <p className="text-xs text-neutral-400">{i.help}</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setAnswers({ ...answers, [i.key]: 'ok' })} aria-pressed={answers[i.key] === 'ok'} className={`min-h-[44px] rounded-lg font-bold ${answers[i.key] === 'ok' ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-800'}`}>OK</button>
            <button onClick={() => setAnswers({ ...answers, [i.key]: 'problem' })} aria-pressed={answers[i.key] === 'problem'} className={`min-h-[44px] rounded-lg font-bold ${answers[i.key] === 'problem' ? 'bg-red-600' : 'bg-neutral-800'}`}>Problem</button>
          </div>
        </div>
      ))}
      <details className="rounded-xl bg-neutral-950 p-3">
        <summary className="cursor-pointer font-semibold">Photos (optional, stay on your phone)</summary>
        <p className="text-xs text-neutral-400 mt-1">Useful if there’s ever a damage question. They are not sent to STEARSafe. To keep them, also take them with your camera app.</p>
        <div className="grid grid-cols-2 gap-2 mt-2">
          {ANGLES.map((a, n) => (
            <label key={a} className="rounded-lg bg-neutral-900 p-2 text-xs text-center cursor-pointer">
              {photos[n] ? <img src={photos[n]} alt={a} className="w-full h-20 object-cover rounded" /> : <div className="h-20 flex items-center justify-center text-neutral-500">Tap to add</div>}
              <span className="block mt-1">{a}</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhotos({ ...photos, [n]: URL.createObjectURL(f) }); }} />
            </label>
          ))}
        </div>
      </details>
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      {last && !last.passed && <p role="alert" className="text-sm text-amber-300">Problems: {last.problems.map((k) => items.find((i) => i.key === k)?.label ?? k).join(', ')}. Fix them, then check again.</p>}
      <div className="flex gap-2">
        <button disabled={done < items.length || busy} onClick={() => void submit()} className="flex-1 min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold disabled:opacity-40">{busy ? 'Saving…' : 'Finish check'}</button>
        <button onClick={() => setOpen(false)} className="min-h-[48px] px-4 rounded-xl bg-neutral-800">Close</button>
      </div>
    </section>
  );
};
