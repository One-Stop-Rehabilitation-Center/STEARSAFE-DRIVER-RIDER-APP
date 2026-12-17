// Quick safety items on the phone (rules: shared/safety/tripSafety.ts).
import React, { useEffect, useRef, useState } from 'react';
import { EyeOff, Hand, KeyRound, Loader2, MessageSquare, ShieldAlert, UserX } from 'lucide-react';
import { call } from './api';
import { currentFix } from './location';
import { loadContacts, buildSmsHref } from '../components/SOSEmergencyAlert';
import { overSpeed, parseMaxspeed, textTo911Body, SPEED, type TapFeatures } from '../../shared/safety/tripSafety';

const btn = 'w-full min-h-[48px] rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50';

/** Rider: the 4-digit PIN to tell the driver. */
export const PickupPin: React.FC<{ jobId: string }> = ({ jobId }) => {
  const [pin, setPin] = useState<string | null>(null);
  useEffect(() => {
    call<{ pin: string }>(`/api/v1/jobs/${jobId}/pin`, undefined, 'GET').then((r) => setPin(r.pin)).catch(() => setPin(null));
  }, [jobId]);
  if (!pin) return null;
  return (
    <div className="p-3 rounded-xl bg-cyan-950/60 border border-cyan-400/40 flex items-center gap-3">
      <KeyRound className="w-6 h-6 text-cyan-300" />
      <div>
        <div className="text-xs text-neutral-300">Your pickup PIN: tell it to your driver. Only get in if they ask for it.</div>
        <div className="text-3xl font-black tracking-[0.4em] tabular-nums" aria-label={`PIN ${pin.split('').join(' ')}`}>{pin}</div>
      </div>
    </div>
  );
};

/** Driver: PIN box shown at pickup. */
export const PinEntry: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <label className="block text-sm">
    <span className="font-semibold">Rider's 4-digit pickup PIN</span>
    <input value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="Ask the rider" className="mt-1 w-full min-h-[48px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-2xl tracking-[0.4em] font-black" aria-label="Rider's pickup PIN" />
    <span className="text-xs text-neutral-400">Ask the rider for it. If it doesn't match, don't start the trip.</span>
  </label>
);

/** After a trip: never be matched with this person again. */
export const NeverMatch: React.FC<{ jobId: string; other: 'driver' | 'rider' }> = ({ jobId, other }) => {
  const [state, setState] = useState<'idle' | 'ask' | 'done'>('idle');
  const [safety, setSafety] = useState(false);
  if (state === 'done') return <p className="text-xs text-neutral-400">You won't be matched with this {other} again.</p>;
  if (state === 'idle') return <button onClick={() => setState('ask')} className="text-xs text-neutral-400 underline flex items-center gap-1"><UserX className="w-3 h-3" /> Never match me with this {other} again</button>;
  return (
    <div className="space-y-2 text-xs">
      <label className="flex items-start gap-2"><input type="checkbox" checked={safety} onChange={(e) => setSafety(e.target.checked)} className="mt-0.5" /> This was a safety problem (our safety team will review it).</label>
      <button onClick={() => call(`/api/v1/jobs/${jobId}/never-match`, { reportSafety: safety }).then(() => setState('done')).catch(() => setState('idle'))} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 font-bold">Confirm (they won't be told)</button>
    </div>
  );
};

/** Sends a silent SOS / safe-word / SOS HELP alert to the person's emergency contacts (numbers from this phone). */
export async function sendSilentSos(kind: 'silent' | 'safe_word' | 'deaf_help', jobId: string | null): Promise<number> {
  const fix = await currentFix().catch(() => null);
  const r = await call<{ contactsTexted: number }>('/api/v1/sos', { kind, jobId, lat: fix?.lat ?? null, lng: fix?.lng ?? null, contacts: loadContacts().map((c) => ({ phone: c.phone })) });
  return r.contactsTexted;
}

/** On an active trip: silent SOS (no sound) and SOS HELP for people who can't speak or hear. */
export const TripEmergency: React.FC<{ jobId: string | null }> = ({ jobId }) => {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState<{ lat: number | null; lng: number | null } | null>(null);
  const silent = async () => {
    setBusy(true);
    try {
      const n = await sendSilentSos('silent', jobId);
      setMsg(n > 0 ? `Sent quietly to ${n} emergency contact${n === 1 ? '' : 's'}.` : 'Add emergency contacts with the SOS button so silent alerts can reach them.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const sosHelp = async () => {
    const fix = await currentFix().catch(() => null);
    setHelp({ lat: fix?.lat ?? null, lng: fix?.lng ?? null });
    sendSilentSos('deaf_help', jobId).catch(() => undefined);
  };
  return (
    <div className="grid grid-cols-2 gap-2">
      <button onClick={silent} disabled={busy} className={`${btn} bg-neutral-800 text-sm`}>{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <EyeOff className="w-4 h-4" />} Silent SOS</button>
      <button onClick={sosHelp} className={`${btn} bg-red-700 text-sm`}><Hand className="w-4 h-4" /> SOS HELP (can't speak)</button>
      <button onClick={() => window.dispatchEvent(new Event('stearsafe:medical'))} className={`${btn} bg-rose-800 text-sm`}><Hand className="w-4 h-4" /> I don't feel well</button>
      {msg && <p className="col-span-2 text-xs text-amber-200" role="status">{msg}</p>}
      {help && (
        <div role="alertdialog" aria-label="SOS HELP" className="fixed inset-0 z-[60] bg-red-700 text-white flex flex-col p-5 gap-4">
          <div className="text-5xl font-black">SOS HELP</div>
          <div className="text-3xl font-bold">I am deaf or cannot speak. Please call 911 for me.</div>
          {help.lat !== null && <div className="text-xl">My location: {help.lat.toFixed(5)}, {help.lng!.toFixed(5)}</div>}
          <p className="text-base">Your emergency contacts are being texted your location.</p>
          <a href={buildSmsHref(['911'], textTo911Body(help.lat, help.lng))} className="w-full min-h-[64px] rounded-2xl bg-white text-red-700 text-2xl font-black flex items-center justify-center gap-3"><MessageSquare className="w-7 h-7" /> Text 911</a>
          <p className="text-sm">Text-to-911 works in many but not all areas. If it doesn't go through, show this screen to someone nearby.</p>
          <button onClick={() => setHelp(null)} className="mt-auto w-full min-h-[56px] rounded-2xl bg-black/40 text-xl font-black">Close</button>
        </div>
      )}
    </div>
  );
};

/** Safe word: a word you say during a trip (with voice listening on) that silently alerts your contacts. Kept on this phone only. */
const SAFE_KEY = 'stearsafe.safeWord.v1';
export const getSafeWord = () => { try { return localStorage.getItem(SAFE_KEY) || ''; } catch { return ''; } };
export function heardSafeWord(text: string): boolean {
  const w = getSafeWord().trim().toLowerCase();
  return w.length >= 3 && text.toLowerCase().split(/[^\p{L}\p{N}']+/u).join(' ').includes(w);
}
export const SafeWordSetting: React.FC = () => {
  const [w, setW] = useState(getSafeWord);
  const [saved, setSaved] = useState(false);
  return (
    <div className="w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm space-y-2">
      <div className="font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Safe word</div>
      <p className="text-xs text-neutral-400">Pick an unusual word or phrase. If you say it during a trip while voice listening is on, STEARSafe quietly texts your emergency contacts your location. It's kept only on this phone.</p>
      <input value={w} onChange={(e) => { setW(e.target.value); setSaved(false); }} placeholder="e.g. pineapple umbrella" className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15" aria-label="Safe word" />
      <button onClick={() => { try { localStorage.setItem(SAFE_KEY, w.trim()); setSaved(true); } catch { /* ignore */ } }} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 font-bold">{saved ? 'Saved' : 'Save safe word'}</button>
    </div>
  );
};

/** Speed alerts for drivers on duty: speaks a warning at the posted limit + 5 mph. */
const MAX_KEY = 'stearsafe.speedMax.v1';
export function useSpeedAlert(active: boolean, speak: (t: string) => void) {
  const limit = useRef<{ at: { lat: number; lng: number } | null; mph: number | null; atMs: number }>({ at: null, mph: null, atMs: 0 });
  const overSince = useRef<number | null>(null);
  const lastWarn = useRef(0);
  useEffect(() => {
    if (!active || !navigator.geolocation) return;
    const own: number = Number((() => { try { return localStorage.getItem(MAX_KEY); } catch { return null; } })()) || SPEED.defaultMaxMph;
    const lookup = async (lat: number, lng: number) => {
      // OpenStreetMap posted limit for the nearest road (free; looked up at most every 30 s / 200 m).
      const q = `[out:json][timeout:5];way(around:25,${lat},${lng})[highway][maxspeed];out tags 1;`;
      try {
        const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q) });
        const j = await r.json();
        limit.current = { at: { lat, lng }, mph: parseMaxspeed(j?.elements?.[0]?.tags?.maxspeed), atMs: Date.now() };
      } catch {
        limit.current = { at: { lat, lng }, mph: null, atMs: Date.now() };
      }
    };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const mph = Math.max(0, (p.coords.speed ?? 0) * 2.237);
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        const L = limit.current;
        const moved = !L.at || Math.hypot(L.at.lat - here.lat, (L.at.lng - here.lng) * 0.74) > 0.0018;
        if (mph > 10 && moved && Date.now() - L.atMs > 30_000) void lookup(here.lat, here.lng);
        const o = overSpeed(mph, limit.current.mph, own);
        if (!o.over) { overSince.current = null; return; }
        overSince.current ??= Date.now();
        if (Date.now() - overSince.current >= SPEED.sustainMs && Date.now() - lastWarn.current > 60_000) {
          lastWarn.current = Date.now();
          speak(`Please slow down. You are about ${o.byMph} miles per hour over the ${o.limit} mile per hour limit.`);
        }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [active, speak]);
}
export const SpeedSetting: React.FC = () => {
  const [v, setV] = useState(() => { try { return localStorage.getItem(MAX_KEY) || String(SPEED.defaultMaxMph); } catch { return String(SPEED.defaultMaxMph); } });
  return (
    <label className="w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm flex items-center justify-between gap-3">
      <span>Speed alerts <span className="block text-xs text-neutral-400">Spoken warning at the posted limit + 5 mph. Where the limit isn't known, your maximum is used.</span></span>
      <input value={v} onChange={(e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 3); setV(n); try { localStorage.setItem(MAX_KEY, n); } catch { /* ignore */ } }} inputMode="numeric" className="w-20 min-h-[44px] px-2 rounded-xl bg-neutral-950 border border-white/15 text-center" aria-label="Your maximum speed in mph" />
    </label>
  );
};

/** Tap-and-reaction safety check for drivers who can't speak: 20 targets, measures reaction and accuracy on the phone. */
export const TapCheck: React.FC<{ onDone: (f: TapFeatures) => void }> = ({ onDone }) => {
  const [n, setN] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const times = useRef<number[]>([]);
  const misses = useRef(0);
  const shownAt = useRef(0);
  const timer = useRef<number | null>(null);
  const next = (count: number) => {
    setLit(null);
    if (count >= 20) {
      const t = [...times.current].sort((a, b) => a - b);
      const q = (p: number) => t[Math.min(t.length - 1, Math.floor(p * (t.length - 1)))] ?? 0;
      onDone({ medianMs: Math.round(q(0.5)), spreadMs: Math.round(q(0.75) - q(0.25)), misses: misses.current, trials: 20 });
      return;
    }
    timer.current = window.setTimeout(() => {
      shownAt.current = performance.now();
      setLit(Math.floor(Math.random() * 9));
      timer.current = window.setTimeout(() => { misses.current++; setN(count + 1); next(count + 1); }, 1500);
    }, 600 + Math.random() * 1400);
  };
  useEffect(() => { next(0); return () => { if (timer.current) window.clearTimeout(timer.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (i: number) => {
    if (lit === null) { misses.current++; return; }
    if (timer.current) window.clearTimeout(timer.current);
    if (i === lit) times.current.push(performance.now() - shownAt.current);
    else misses.current++;
    setN(n + 1);
    next(n + 1);
  };
  return (
    <div className="space-y-2">
      <p className="text-sm">Tap the square that lights up, as fast as you can. {n} of 20</p>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: 9 }, (_, i) => (
          <button key={i} onClick={() => tap(i)} aria-label={lit === i ? 'Lit square: tap now' : 'Square'} className={`aspect-square rounded-xl ${lit === i ? 'bg-cyan-400' : 'bg-neutral-800'}`} />
        ))}
      </div>
    </div>
  );
};
