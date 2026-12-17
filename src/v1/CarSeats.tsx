// Child car seats: rider booking picker, rider's $10 request card, and the driver's pickup checks.
import React, { useState } from 'react';
import { Baby } from 'lucide-react';
import { call } from './api';
import { money, type Job } from './types';
import { SEAT_TYPES, CAR_SEAT, cleanChildren, cleanDriverSeats, seatLabel, type ChildSeat, type DriverSeats, type SeatType } from '../../shared/trip/carSeats';

/** Booking: add each child under 8 and who brings their seat. */
export const ChildrenPicker: React.FC<{ value: unknown; onChange: (v: ChildSeat[]) => void }> = ({ value, onChange }) => {
  const kids = cleanChildren(value);
  const set = (i: number, p: Partial<ChildSeat>) => onChange(kids.map((k, j) => (j === i ? { ...k, ...p } : k)));
  return (
    <div className="col-span-2 space-y-2 p-3 rounded-xl bg-neutral-950 border border-white/10">
      <p className="text-xs font-semibold text-neutral-300 flex items-center gap-2"><Baby className="w-4 h-4 text-cyan-300" /> Children under 8</p>
      <p className="text-[11px] text-neutral-400">No child under 8 (or under 4 ft 9 in) rides without the right car seat. Bring yours, or your driver brings one for {money(CAR_SEAT.feeCents)}.</p>
      {kids.map((k, i) => (
        <div key={i} className="space-y-1.5 p-2 rounded-lg bg-neutral-900">
          <div className="flex justify-between text-xs"><span className="font-semibold">Child {i + 1}</span><button type="button" onClick={() => onChange(kids.filter((_, j) => j !== i))} className="text-red-300">Remove</button></div>
          <select value={k.seat} onChange={(e) => set(i, { seat: e.target.value as SeatType })} className="w-full min-h-[40px] rounded-lg bg-neutral-950 border border-white/15 text-xs px-2" aria-label={`Seat for child ${i + 1}`}>
            {SEAT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}: {t.who}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={`Who brings the seat for child ${i + 1}`}>
            {([['own', 'I’ll bring it'], ['driver', `Driver brings it (+${money(CAR_SEAT.feeCents)})`]] as const).map(([src, label]) => (
              <button key={src} type="button" role="radio" aria-checked={k.source === src} onClick={() => set(i, { source: src })}
                className={`min-h-[40px] rounded-lg text-xs font-semibold ${k.source === src ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-950 text-neutral-300'}`}>{label}</button>
            ))}
          </div>
        </div>
      ))}
      {kids.length < CAR_SEAT.maxChildren && (
        <button type="button" onClick={() => onChange([...kids, { seat: 'booster', source: 'own' }])} className="w-full min-h-[40px] rounded-lg bg-neutral-900 text-xs font-semibold">+ Add a child</button>
      )}
    </div>
  );
};

/** Rider's trip: the driver offered a seat at pickup. */
export const SeatRequestCard: React.FC<{ job: Job }> = ({ job }) => {
  const r = (job as Job & { seatRequest?: { seat: SeatType; checkoutUrl: string } }).seatRequest;
  if (!r?.checkoutUrl) return null;
  return (
    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/50 space-y-2" role="alert">
      <div className="font-bold">Your driver has a {seatLabel(r.seat).toLowerCase()}</div>
      <p className="text-sm text-neutral-300">A child can’t ride without a car seat. Use your driver’s for {money(CAR_SEAT.feeCents)} and the trip can start.</p>
      <a href={r.checkoutUrl} className="block w-full min-h-[48px] leading-[48px] text-center rounded-xl bg-amber-400 text-neutral-950 font-bold">Pay {money(CAR_SEAT.feeCents)} for the seat</a>
    </div>
  );
};

/** Driver at pickup: buckle-in confirmation, plus what to do if a child has no seat. */
export const DriverSeatCheck: React.FC<{ job: Job; buckled: boolean; onBuckled: (v: boolean) => void; mySeats: DriverSeats }> = ({ job, buckled, onBuckled, mySeats }) => {
  const kids = cleanChildren(job.details?.children);
  const [open, setOpen] = useState(false);
  const [seat, setSeat] = useState<SeatType>('booster');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = (job as Job & { seatRequest?: unknown }).seatRequest;
  const go = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg(ok); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      {kids.length > 0 && (
        <label className="flex items-start gap-2 p-3 rounded-xl bg-neutral-950 border border-cyan-400/40 text-sm">
          <input type="checkbox" className="w-5 h-5 mt-0.5 accent-cyan-500" checked={buckled} onChange={(e) => onBuckled(e.target.checked)} />
          <span>Every child ({kids.length}) is buckled into the right car seat. <span className="text-neutral-400">Required to start the trip.</span></span>
        </label>
      )}
      {pending ? <p className="text-xs text-amber-200">Waiting for the rider to pay for the car seat…</p> : (
        <button type="button" onClick={() => setOpen(!open)} className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-sm font-semibold">A child is here without a car seat</button>
      )}
      {open && !pending && (
        <div className="p-3 rounded-xl bg-neutral-900 space-y-2 text-sm">
          <p>The child can’t ride without a seat. If you carry one, offer it: the rider pays {money(CAR_SEAT.feeCents)} and you get {money(CAR_SEAT.driverCents)}.</p>
          <select value={seat} onChange={(e) => setSeat(e.target.value as SeatType)} className="w-full min-h-[44px] rounded-lg bg-neutral-950 border border-white/15 px-2" aria-label="Seat to offer">
            {SEAT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label} (you have {mySeats[t.key] ?? 0})</option>)}
          </select>
          <button disabled={busy} onClick={() => go(() => call(`/api/v1/jobs/${job.id}/add-car-seat`, { seat }), 'Sent. The rider sees a $10 payment request.')} className="w-full min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">Offer my seat</button>
          <button disabled={busy} onClick={() => window.confirm('End this trip because no car seat is available? The rider pays the usual cancellation fee, which goes to you.') && go(() => call(`/api/v1/jobs/${job.id}/status`, { status: 'no_show', reason: 'no_car_seat' }), 'Trip ended. No child rides without a seat.')} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-red-300 font-semibold">No seat available: end the trip</button>
        </div>
      )}
      {msg && <p className="text-xs text-neutral-300">{msg}</p>}
    </div>
  );
};

/** Driver settings: the seats they carry. */
export const DriverSeatsPanel: React.FC<{ initial: unknown }> = ({ initial }) => {
  const [seats, setSeats] = useState<DriverSeats>(cleanDriverSeats(initial));
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 space-y-2">
      <div className="font-bold flex items-center gap-2"><Baby className="w-5 h-5 text-cyan-300" /> Car seats I carry</div>
      <p className="text-xs text-neutral-400">Earn {money(CAR_SEAT.driverCents)} each time a family uses one of your seats. Only list clean seats that aren’t expired or recalled.</p>
      {SEAT_TYPES.map((t) => (
        <label key={t.key} className="flex items-center justify-between gap-2 text-sm">
          <span>{t.label}</span>
          <select value={seats[t.key] ?? 0} onChange={(e) => setSeats({ ...seats, [t.key]: Number(e.target.value) })} className="min-h-[40px] rounded-lg bg-neutral-950 border border-white/15 px-2" aria-label={t.label}>
            {[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
      ))}
      <button onClick={() => call('/api/v1/driver/car-seats', { carSeats: seats }).then(() => setMsg('Saved.')).catch((e) => setMsg((e as Error).message))} className="w-full min-h-[44px] rounded-xl bg-neutral-800 font-bold text-sm">Save</button>
      {msg && <p className="text-xs text-emerald-300">{msg}</p>}
    </div>
  );
};
