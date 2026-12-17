// Driver health & wellness (rules and tips: shared/wellness/driverHealth.ts).
// Everything here is saved ONLY on this phone. STEARSafe never sends it to the server, employers or partners.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Droplets, Footprints, HeartPulse, Salad, Timer } from 'lucide-react';
import { loadDriveTime } from '../lib/driveTime';
import {
  BMI_NOTE, FOOD_HABITS, FOOD_PLACE_LABEL, HEALTHY_PICKS, SEATED_CIRCULATION, STRETCH_ROUTINE, WELLNESS,
  bmi, bpCategory, dotCardStatus, streak, stretchDue, type FoodPlace,
} from '../../shared/wellness/driverHealth';

const KEY = 'stearsafe.wellness.v1';
interface Store {
  lastStretchMs: number | null;
  water: Record<string, number>; // day → glasses
  activeDays: string[];
  log: { atMs: number; weightLb?: number; sys?: number; dia?: number }[];
  heightIn: number | null;
  dotCardExpiresMs: number | null;
}
const EMPTY: Store = { lastStretchMs: null, water: {}, activeDays: [], log: [], heightIn: null, dotCardExpiresMs: null };
export function loadWellness(): Store {
  try { return { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return EMPTY; }
}
function save(s: Store) { try { localStorage.setItem(KEY, JSON.stringify({ ...s, log: s.log.slice(-90), activeDays: s.activeDays.slice(-120) })); } catch { /* ignore */ } }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' });
const box = 'p-4 rounded-2xl bg-neutral-900 space-y-3';
const btn = 'min-h-[48px] px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2';
const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm';

/** On duty: a spoken reminder to plan a stretch stop every 90 minutes (circulation), parked only. */
export function useStretchReminder(active: boolean, speak: (t: string) => void) {
  const last = useRef(0);
  useEffect(() => {
    if (!active) return;
    const t = window.setInterval(() => {
      const w = loadWellness();
      const since = Math.max(w.lastStretchMs ?? 0, loadDriveTime().onlineSinceMs ?? Date.now());
      if (stretchDue((Date.now() - since) / 60000).due && Date.now() - last.current > 30 * 60_000) {
        last.current = Date.now();
        speak('Time for a stretch stop. At your next safe place to park, take three minutes to walk and stretch. It helps your circulation and keeps you alert.');
      }
    }, 60_000);
    return () => window.clearInterval(t);
  }, [active, speak]);
}

export const WellnessScreen: React.FC<{ onBack: () => void; isDriver: boolean }> = ({ onBack, isDriver }) => {
  const [s, setS] = useState<Store>(loadWellness);
  const [place, setPlace] = useState<FoodPlace>('gas_station');
  const [step, setStep] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [entry, setEntry] = useState({ weight: '', height: s.heightIn ? String(s.heightIn) : '', sys: '', dia: '' });
  const update = (patch: Partial<Store>, active = false) => {
    const next = { ...s, ...patch, ...(active && !s.activeDays.includes(today()) ? { activeDays: [...s.activeDays, today()] } : {}) };
    setS(next);
    save(next);
  };
  // Guided stretch routine timer.
  useEffect(() => {
    if (step === null) return;
    if (step >= STRETCH_ROUTINE.length) { update({ lastStretchMs: Date.now() }, true); setStep(null); return; }
    setLeft(STRETCH_ROUTINE[step].seconds);
    const t = window.setInterval(() => setLeft((x) => { if (x <= 1) { window.clearInterval(t); setStep((n) => (n === null ? null : n + 1)); return 0; } return x - 1; }), 1000);
    return () => window.clearInterval(t);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const water = s.water[today()] ?? 0;
  const mins = s.lastStretchMs ? Math.round((Date.now() - s.lastStretchMs) / 60000) : null;
  const latest = [...s.log].reverse();
  const lastWeight = latest.find((l) => l.weightLb)?.weightLb;
  const lastBp = latest.find((l) => l.sys && l.dia);
  const b = lastWeight && s.heightIn ? bmi(lastWeight, s.heightIn) : null;
  const bp = lastBp ? bpCategory(lastBp.sys!, lastBp.dia!) : null;
  const dot = dotCardStatus(s.dotCardExpiresMs, Date.now());
  const days = streak(s.activeDays, today());

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <div>
        <h2 className="text-xl font-black">Health & wellness</h2>
        <p className="text-sm text-neutral-400">Saved only on this phone. STEARSafe never shares it with employers, fleets or anyone else. General tips, not medical advice.</p>
        {days > 0 && <p className="text-sm text-emerald-300 mt-1">🔥 {days}-day healthy streak</p>}
      </div>

      <div className={box}>
        <div className="font-black flex items-center gap-2"><Footprints className="w-5 h-5" /> Stretch & circulation</div>
        <p className="text-sm text-neutral-300">Sitting for hours slows blood flow in your legs. Park and move at least every {WELLNESS.stretchEveryMin / 60 === 1.5 ? '90 minutes' : `${WELLNESS.stretchEveryMin} minutes`}{isDriver ? '; STEARSafe reminds you while you’re on duty' : ''}.</p>
        <p className="text-xs text-neutral-400">{mins === null ? 'No stretch logged yet.' : `Last stretch ${mins < 60 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago.`} {SEATED_CIRCULATION}</p>
        {step === null ? (
          <button onClick={() => setStep(0)} className={`${btn} w-full bg-cyan-500 text-neutral-950`}><Timer className="w-4 h-4" /> Start the 3-minute stretch (parked)</button>
        ) : (
          <div className="p-3 rounded-xl bg-neutral-950 text-center space-y-1" role="status">
            <div className="text-lg font-black">{STRETCH_ROUTINE[step]?.name}</div>
            <div className="text-sm">{STRETCH_ROUTINE[step]?.how}</div>
            <div className="text-4xl font-black tabular-nums">{left}</div>
            <button onClick={() => setStep(null)} className="text-xs underline text-neutral-400">Stop</button>
          </div>
        )}
        <p className="text-xs text-neutral-400">Leg swelling, pain, warmth or redness in one leg, or sudden shortness of breath can mean a blood clot: get medical care right away (call 911 for trouble breathing).</p>
      </div>

      <div className={box}>
        <div className="font-black flex items-center gap-2"><Droplets className="w-5 h-5" /> Water</div>
        <div className="text-sm">{water} glass{water === 1 ? '' : 'es'} today</div>
        <button onClick={() => update({ water: { ...s.water, [today()]: water + 1 } }, true)} className={`${btn} bg-neutral-800`}>+ I drank a glass of water</button>
      </div>

      <div className={box}>
        <div className="font-black flex items-center gap-2"><Salad className="w-5 h-5" /> Eating well on the road</div>
        <select className={input} value={place} onChange={(e) => setPlace(e.target.value as FoodPlace)} aria-label="Where are you eating?">
          {(Object.keys(FOOD_PLACE_LABEL) as FoodPlace[]).map((p) => <option key={p} value={p}>{FOOD_PLACE_LABEL[p]}</option>)}
        </select>
        <ul className="space-y-2 text-sm">
          {HEALTHY_PICKS[place].map((x) => <li key={x.pick}><strong>{x.pick}</strong> <span className="text-neutral-400">instead of {x.instead}</span></li>)}
        </ul>
        <button onClick={() => update({}, true)} className={`${btn} bg-neutral-800`}>I made a healthy pick today</button>
        <ul className="list-disc pl-5 text-xs text-neutral-300 space-y-1">{FOOD_HABITS.map((h) => <li key={h}>{h}</li>)}</ul>
      </div>

      <div className={box}>
        <div className="font-black flex items-center gap-2"><HeartPulse className="w-5 h-5" /> My numbers (optional, private)</div>
        <div className="grid grid-cols-2 gap-2">
          <input className={input} inputMode="decimal" placeholder="Weight (lb)" value={entry.weight} onChange={(e) => setEntry({ ...entry, weight: e.target.value })} />
          <input className={input} inputMode="numeric" placeholder="Height (inches)" value={entry.height} onChange={(e) => setEntry({ ...entry, height: e.target.value })} />
          <input className={input} inputMode="numeric" placeholder="Blood pressure top (systolic)" value={entry.sys} onChange={(e) => setEntry({ ...entry, sys: e.target.value })} />
          <input className={input} inputMode="numeric" placeholder="Bottom (diastolic)" value={entry.dia} onChange={(e) => setEntry({ ...entry, dia: e.target.value })} />
        </div>
        <button
          onClick={() => {
            const w = Number(entry.weight), h = Number(entry.height), sy = Number(entry.sys), di = Number(entry.dia);
            const row = { atMs: Date.now(), ...(w > 50 ? { weightLb: w } : {}), ...(sy > 60 && di > 30 ? { sys: sy, dia: di } : {}) };
            update({ log: [...s.log, row], heightIn: h > 48 ? h : s.heightIn }, true);
            setEntry({ ...entry, weight: '', sys: '', dia: '' });
          }}
          className={`${btn} bg-neutral-800`}
        >
          Save to this phone
        </button>
        {b && <p className="text-sm">BMI {b.value} ({b.category}). <span className="text-xs text-neutral-400">{BMI_NOTE}</span></p>}
        {bp && <p className={`text-sm ${bp.urgent ? 'text-red-300 font-bold' : ''}`}>Last blood pressure {lastBp!.sys}/{lastBp!.dia}: {bp.category}</p>}
        <button onClick={() => { if (window.confirm('Delete all your saved weight and blood pressure readings from this phone?')) update({ log: [] }); }} className="text-xs underline text-neutral-400">Delete my readings</button>
      </div>

      {isDriver && (
        <div className={box}>
          <div className="font-black">DOT medical card (CDL drivers)</div>
          <label className="text-sm block">Expires on <input type="date" className={input} value={s.dotCardExpiresMs ? new Date(s.dotCardExpiresMs).toISOString().slice(0, 10) : ''} onChange={(e) => update({ dotCardExpiresMs: e.target.value ? Date.parse(e.target.value + 'T12:00:00') : null })} /></label>
          {dot.daysLeft !== null && <p className={`text-sm ${dot.remind ? 'text-amber-300' : 'text-neutral-300'}`}>{dot.expired ? 'Expired: you can’t drive a commercial vehicle until you pass a new DOT physical.' : `${dot.daysLeft} days left${dot.remind ? ': book your DOT physical now.' : '.'}`}</p>}
        </div>
      )}
    </div>
  );
};
