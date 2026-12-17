// Automatic crash detection (rules: shared/safety/crash.ts). Runs only while a driver is on duty or a rider is
// on a trip, and only while STEARSafe is open. Nothing is recorded: motion and speed are checked in memory.
import React, { useEffect, useRef, useState } from 'react';
import { Phone, ShieldCheck } from 'lucide-react';
import { call } from './api';
import { loadContacts } from '../components/SOSEmergencyAlert';
import { CRASH, CRASH_START, MEDICAL, impactG, onMotion, onSpeed, type CrashState } from '../../shared/safety/crash';

const PREF = 'stearsafe.crashDetection.v1';
export const crashDetectionOn = () => { try { return localStorage.getItem(PREF) !== 'off'; } catch { return true; } };
export const setCrashDetection = (on: boolean) => { try { localStorage.setItem(PREF, on ? 'on' : 'off'); } catch { /* ignore */ } };

type MotionPerm = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Watches for a crash while `active`. Returns what the screen needs. */
export function useCrashDetection(active: boolean) {
  const [alarm, setAlarm] = useState<{ peakG: number; speedBeforeMph: number | null; at: { lat: number; lng: number } | null } | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [permTick, setPermTick] = useState(0);
  const st = useRef<CrashState>(CRASH_START);
  const lastFix = useRef<{ lat: number; lng: number } | null>(null);
  const lastSpeed = useRef(0);

  useEffect(() => {
    if (!active || !crashDetectionOn() || typeof window === 'undefined') return;
    const DM = (window as unknown as { DeviceMotionEvent?: MotionPerm }).DeviceMotionEvent;
    if (DM?.requestPermission && permTick === 0) {
      setNeedsPermission(true); // iPhone: needs a tap to allow motion sensors
      return;
    }
    st.current = CRASH_START;
    const geo = navigator.geolocation?.watchPosition(
      (p) => {
        lastFix.current = { lat: p.coords.latitude, lng: p.coords.longitude };
        const mph = Math.max(0, (p.coords.speed ?? 0) * 2.237);
        lastSpeed.current = mph;
        st.current = onSpeed(st.current, mph, Date.now());
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
    let quietSince = Date.now();
    const onMove = (e: DeviceMotionEvent) => {
      const g = impactG(e.acceleration, e.accelerationIncludingGravity);
      if (g > 0.3) quietSince = Date.now();
      const still = Date.now() - quietSince > 2000 && lastSpeed.current <= CRASH.stillSpeedMph;
      const next = onMotion(st.current, g, still, Date.now());
      if (next.stage === 'countdown' && st.current.stage !== 'countdown') {
        setAlarm({ peakG: Math.round(next.peakG * 10) / 10, speedBeforeMph: next.speedBeforeMph, at: lastFix.current });
      }
      st.current = next;
    };
    window.addEventListener('devicemotion', onMove);
    return () => {
      window.removeEventListener('devicemotion', onMove);
      if (geo !== undefined) navigator.geolocation.clearWatch(geo);
    };
  }, [active, permTick]);

  const allowMotion = async () => {
    const DM = (window as unknown as { DeviceMotionEvent?: MotionPerm }).DeviceMotionEvent;
    const r = await DM?.requestPermission?.().catch(() => 'denied' as const);
    setNeedsPermission(false);
    if (r === 'granted') setPermTick((n) => n + 1);
  };
  const clear = () => { st.current = CRASH_START; setAlarm(null); };
  return { alarm, clear, needsPermission: needsPermission && active, allowMotion };
}

/** Full-screen 30-second countdown after a likely crash. */
export const CrashCountdown: React.FC<{
  alarm: { peakG: number; speedBeforeMph: number | null; at: { lat: number; lng: number } | null };
  jobId: string | null;
  speak: (t: string) => void;
  onDone: () => void;
}> = ({ alarm, jobId, speak, onDone }) => {
  const [left, setLeft] = useState<number>(CRASH.countdownSec);
  const [sent, setSent] = useState<{ id: string; texted: number } | null>(null);
  const [err, setErr] = useState('');
  const fired = useRef(false);

  useEffect(() => {
    speak('Possible crash detected. Are you OK? Tap I am OK, or STEARSafe will alert your emergency contacts.');
    const t = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    // Siren-like beeps and vibration until answered.
    let ctx: AudioContext | null = null;
    try { ctx = new AudioContext(); } catch { /* no audio */ }
    const beep = window.setInterval(() => {
      navigator.vibrate?.([400, 200, 400]);
      if (!ctx) return;
      const o = ctx.createOscillator();
      const gain = ctx.createGain();
      o.frequency.value = 960;
      gain.gain.value = 0.25;
      o.connect(gain).connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.35);
    }, 1200);
    return () => { window.clearInterval(t); window.clearInterval(beep); void ctx?.close(); };
  }, [speak]);

  useEffect(() => {
    if (left > 0 || fired.current) return;
    fired.current = true;
    call<{ id: string; contactsTexted: number }>('/api/v1/crash', {
      lat: alarm.at?.lat ?? null,
      lng: alarm.at?.lng ?? null,
      speedBeforeMph: alarm.speedBeforeMph,
      peakG: alarm.peakG,
      jobId,
      contacts: loadContacts().map((c) => ({ phone: c.phone })),
    })
      .then((r) => { setSent({ id: r.id, texted: r.contactsTexted }); speak('Your emergency contacts were alerted. If you are hurt, call 911.'); })
      .catch((e) => setErr((e as Error).message));
  }, [left, alarm, jobId, speak]);

  const ok = async () => {
    if (sent) await call(`/api/v1/crash/${sent.id}/ok`, { contacts: loadContacts().map((c) => ({ phone: c.phone })) }).catch(() => undefined);
    onDone();
  };

  return (
    <div role="alertdialog" aria-label="Possible crash" className="fixed inset-0 z-[60] bg-red-700 text-white flex flex-col p-5 gap-4">
      <div className="text-3xl font-black">Possible crash detected</div>
      {!sent ? (
        <>
          <div className="text-[28vw] leading-none font-black tabular-nums text-center">{left}</div>
          <p className="text-lg text-center">If you don't answer, your emergency contacts get a text with your location.</p>
        </>
      ) : (
        <p className="text-lg">{sent.texted > 0 ? `${sent.texted} emergency contact${sent.texted === 1 ? ' was' : 's were'} texted your location.` : 'No emergency contacts could be texted. Add them with the SOS button.'} The STEARSafe safety team was told.</p>
      )}
      {err && <p className="text-base font-bold">{err}</p>}
      <a href="tel:911" className="w-full min-h-[72px] rounded-2xl bg-white text-red-700 text-2xl font-black flex items-center justify-center gap-3"><Phone className="w-7 h-7" /> Call 911</a>
      {alarm.at && <p className="text-base text-center">Your location: {alarm.at.lat.toFixed(5)}, {alarm.at.lng.toFixed(5)}</p>}
      <button onClick={ok} className="w-full min-h-[72px] rounded-2xl bg-black/40 text-2xl font-black flex items-center justify-center gap-3 mt-auto">
        <ShieldCheck className="w-7 h-7" /> I'm OK
      </button>
    </div>
  );
};

/**
 * "I don't feel well" (old build's voice medical assessment). Tells the driver to pull over safely,
 * asks 3 questions with 15 seconds each. "I need help" or no answer → emergency contacts get a text with the location.
 * STEARSafe never stops a moving car and does not call 911 itself: the Call 911 button is always on screen.
 */
export const MedicalCheck: React.FC<{ jobId: string | null; speak: (t: string) => void; onDone: () => void }> = ({ jobId, speak, onDone }) => {
  const [q, setQ] = useState(0);
  const [left, setLeft] = useState<number>(MEDICAL.answerSec);
  const [sent, setSent] = useState<{ id: string; texted: number } | null>(null);
  const [err, setErr] = useState('');
  const fired = useRef(false);

  const alert = async (reason: 'no_answer' | 'asked_for_help') => {
    if (fired.current) return;
    fired.current = true;
    const fix = await new Promise<{ lat: number; lng: number } | null>((ok) => {
      if (!navigator.geolocation) return ok(null);
      navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lng: p.coords.longitude }), () => ok(null), { enableHighAccuracy: true, timeout: 8000 });
    });
    call<{ id: string; contactsTexted: number }>('/api/v1/crash', { kind: 'medical', reason, lat: fix?.lat ?? null, lng: fix?.lng ?? null, jobId, contacts: loadContacts().map((c) => ({ phone: c.phone })) })
      .then((r) => { setSent({ id: r.id, texted: r.contactsTexted }); speak('Your emergency contacts were alerted. If this is serious, call 911 now.'); })
      .catch((e) => setErr((e as Error).message));
  };

  useEffect(() => { speak(`Pull over somewhere safe when you can. ${MEDICAL.questions[0]}`); }, [speak]);
  useEffect(() => {
    if (sent || fired.current || q >= MEDICAL.questions.length) return;
    setLeft(MEDICAL.answerSec);
    const t = window.setInterval(() => setLeft((s) => {
      if (s <= 1) { window.clearInterval(t); void alert('no_answer'); return 0; }
      return s - 1;
    }), 1000);
    return () => window.clearInterval(t);
  }, [q, sent]);

  const answeredOk = () => {
    const next = q + 1;
    if (next >= MEDICAL.questions.length) { speak('Thank you. Rest before you drive again. If you feel worse, call 911.'); setQ(next); return; }
    setQ(next); speak(MEDICAL.questions[next]);
  };
  const ok = async () => {
    if (sent) await call(`/api/v1/crash/${sent.id}/ok`, { contacts: loadContacts().map((c) => ({ phone: c.phone })) }).catch(() => undefined);
    onDone();
  };
  const finished = q >= MEDICAL.questions.length && !sent;

  return (
    <div role="alertdialog" aria-label="Medical check" className="fixed inset-0 z-[60] bg-rose-800 text-white flex flex-col p-5 gap-4 overflow-y-auto">
      <div className="text-3xl font-black">Medical check</div>
      <p className="text-lg">Pull over somewhere safe when you can. STEARSafe never stops a moving car.</p>
      {!sent && !finished && (
        <>
          <p className="text-2xl font-bold">{MEDICAL.questions[q]}</p>
          <div className="text-[18vw] leading-none font-black tabular-nums text-center">{left}</div>
          <p className="text-base text-center">No answer, and your emergency contacts get a text with your location.</p>
          <button onClick={answeredOk} className="w-full min-h-[72px] rounded-2xl bg-white text-rose-800 text-2xl font-black">I'm OK</button>
          <button onClick={() => void alert('asked_for_help')} className="w-full min-h-[64px] rounded-2xl bg-black/40 text-xl font-black">I need help</button>
        </>
      )}
      {finished && <p className="text-xl">Thank you. Please rest before driving again. If you feel worse, call 911.</p>}
      {sent && <p className="text-lg">{sent.texted > 0 ? `${sent.texted} emergency contact${sent.texted === 1 ? ' was' : 's were'} texted your location.` : 'No emergency contacts could be texted. Add them with the SOS button.'}</p>}
      {err && <p className="text-base font-bold">{err}</p>}
      <a href="tel:911" className="w-full min-h-[72px] rounded-2xl bg-white text-rose-800 text-2xl font-black flex items-center justify-center gap-3"><Phone className="w-7 h-7" /> Call 911</a>
      {(finished || sent) && <button onClick={() => void ok()} className="w-full min-h-[64px] rounded-2xl bg-black/40 text-xl font-black mt-auto">{sent ? "I'm OK now" : 'Close'}</button>}
      {!sent && !finished && <button onClick={onDone} className="text-sm underline mt-auto">Cancel — I pressed this by mistake</button>}
    </div>
  );
};
