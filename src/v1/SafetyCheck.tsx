// Driver voice safety check (patent claim 1) with the 5-minute countdown (claim 2) and safety tier (claim 4).
// Baseline: read the phrase 3 times while rested. Check: read it once at the start of duty and every 2 hours.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Loader2, ShieldCheck, ShieldAlert, Plane } from 'lucide-react';
import { call } from './api';
import { currentFix } from './location';
import { startRecording, CHECK_PHRASE, type Recording } from './voice/recorder';
import { RestartHoldCountdown } from './RestartHoldCountdown';
import { SafeWayHomePanel } from './SafeWayHome';
import { TapCheck } from './TripSafety';
import { SafetyHistory } from './SafetyHistory';
import type { TapFeatures } from '../../shared/safety/tripSafety';
import type { VoiceFeatures } from '../../shared/safety/voiceFeatures';
import type { RestartHold } from '../../shared/safety/restartHold';

export interface SafetyStatus {
  hasBaseline: boolean;
  baselineSamples: number;
  hold: RestartHold;
  countdownLeftMs: number;
  due: { due: boolean; reason: string };
  lastPassAtMs: number | null;
  score: number;
  tier: 'A' | 'B' | 'C' | 'none';
  baselineLockedUntilMs: number;
}

const TIER_TEXT: Record<string, string> = {
  A: 'Tier A · first look at airport, medical and escort jobs',
  B: 'Tier B · priority jobs after 30 seconds',
  C: 'Tier C · priority jobs after 90 seconds',
  none: 'Not cleared for jobs yet',
};

export function useSafetyStatus(enabled: boolean) {
  const [status, setStatus] = useState<SafetyStatus | null>(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      setStatus(await call<SafetyStatus>('/api/v1/safety', undefined, 'GET'));
    } catch {
      /* keep the last known status */
    }
  }, [enabled]);
  useEffect(() => {
    void refresh();
    const id = setInterval(refresh, 60_000);
    return () => clearInterval(id);
  }, [refresh]);
  return { status, setStatus, refresh };
}

interface Props {
  status: SafetyStatus | null;
  setStatus: (s: SafetyStatus) => void;
  speak: (t: string) => void;
}

export const SafetyCheck: React.FC<Props> = ({ status, setStatus, speak }) => {
  const [recording, setRecording] = useState<Recording | null>(null);
  // Old build: a polite break suggestion with a way to find a rest stop.
  const [showRestStop, setShowRestStop] = useState(false);
  const [level, setLevel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [samples, setSamples] = useState<VoiceFeatures[]>([]);
  const [queue, setQueue] = useState<{ inQueue: boolean; position: number | null; total: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Release the microphone only when the screen closes (not each time a recording ends).
  const live = useRef<Recording | null>(null);
  live.current = recording;
  useEffect(() => () => {
    live.current?.cancel();
    if (timer.current) clearInterval(timer.current);
  }, []);

  const begin = async () => {
    setError(null);
    setMessage(null);
    try {
      const r = await startRecording(12);
      setRecording(r);
      timer.current = setInterval(() => setLevel(r.level()), 100);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const finish = async () => {
    if (!recording) return;
    if (timer.current) clearInterval(timer.current);
    setBusy(true);
    const r = recording;
    setRecording(null);
    try {
      await submit(await r.stop(), 'voice');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Drivers who can't speak use the tap-and-reaction check instead (same holds and safety tiers).
  const [tapMode, setTapMode] = useState(() => { try { return localStorage.getItem('stearsafe.checkMode') === 'tap'; } catch { return false; } });
  const [tapping, setTapping] = useState(false);
  const chooseTap = (on: boolean) => { setTapMode(on); try { localStorage.setItem('stearsafe.checkMode', on ? 'tap' : 'voice'); } catch { /* ignore */ } };
  const doneTapping = async (f: TapFeatures) => {
    setTapping(false);
    setBusy(true);
    try {
      await submit(f, 'tap');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (features: VoiceFeatures | TapFeatures, mode: 'voice' | 'tap') => {
    try {
      if (!status?.hasBaseline) {
        const next = [...samples, features as VoiceFeatures];
        setSamples(next);
        if (next.length < (status?.baselineSamples ?? 3)) {
          setMessage(`Got it. ${(status?.baselineSamples ?? 3) - next.length} more to go.`);
        } else {
          const res = await call<SafetyStatus & { ok: boolean }>('/api/v1/safety/baseline', { samples: next, mode });
          setSamples([]);
          setStatus(res);
          setMessage(mode === 'tap' ? 'Your rested tap baseline is saved.' : 'Your rested voice baseline is saved. Only numbers were sent; no recording left your phone.');
          speak('Your voice baseline is saved.');
        }
      } else {
        const res = await call<SafetyStatus & { result: { verdict: string; points: number; reasons: string[] }; cancelled: boolean; cleared: boolean }>(
          '/api/v1/safety/check',
          { features, mode }
        );
        setStatus(res);
        const v = res.result.verdict;
        if (v === 'pass') {
          setMessage(res.cancelled ? 'Passed. The countdown is cancelled.' : res.cleared ? 'Passed. The safety hold is cleared.' : 'Passed. You are clear to drive for the next 2 hours.');
          speak('Voice check passed. Drive safely.');
        } else if (v === 'recheck') {
          setMessage(`Some signs of tiredness: ${res.result.reasons.join(', ')}. Take a short break, drink some water, then check again.`);
          speak('You sound a little tired. Please pull over somewhere safe for a 15 minute break, then check again.');
          try { navigator.vibrate?.([200, 100, 200]); } catch { /* no vibration */ }
          setShowRestStop(true);
        } else {
          setMessage(`Signs of fatigue or impairment: ${res.result.reasons.join(', ')}.`);
          try { navigator.vibrate?.([300, 100, 300, 100, 500]); } catch { /* no vibration */ }
          setShowRestStop(true);
        }
      }
    } catch (e) {
      const data = (e as { data?: SafetyStatus }).data;
      if (data && 'hold' in data) setStatus(data);
      throw e;
    }
  };

  const joinAirport = async () => {
    setError(null);
    try {
      const fix = await currentFix();
      setQueue(await call('/api/v1/airport-queue/join', { lat: fix.lat, lng: fix.lng }));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const leaveAirport = async () => {
    await call('/api/v1/airport-queue/leave').catch(() => {});
    setQueue(null);
  };

  if (!status) return null;
  const hold = status.hold;
  const enrolling = !status.hasBaseline;
  const cleared = !status.due.due;

  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
      {hold.status === 'countdown' && !recording && !busy && (
        <RestartHoldCountdown leftMs={status.countdownLeftMs} reason={hold.reason} retakeUsed={hold.retakeUsed} onRetake={begin} speak={speak} />
      )}
      <div className="flex items-center gap-3">
        {cleared ? <ShieldCheck className="w-6 h-6 text-emerald-300" /> : <ShieldAlert className="w-6 h-6 text-amber-300" />}
        <div className="flex-1">
          <div className="font-bold">Voice safety check</div>
          <div className="text-xs text-neutral-400">
            {enrolling ? 'Set up once while you are rested.' : cleared ? `Cleared · safety score ${status.score} · ${TIER_TEXT[status.tier]}` : status.due.reason}
          </div>
        </div>
      </div>

      {hold.status === 'active' && (
        <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-sm">
          <div className="font-bold">Restart hold is on</div>
          Your paired vehicle will not restart after it is parked. Rest at least 15 minutes, then pass a voice check to clear it.
          Need help? Call (313) 510-3610. In an emergency call 911.
        </div>
      )}
      {hold.status !== 'none' && (
        <SafeWayHomePanel onRideHome={(from) => window.dispatchEvent(new CustomEvent('stearsafe:safe-ride', { detail: { from } }))} />
      )}

      {(enrolling || status.due.due) && (
        <button onClick={() => chooseTap(!tapMode)} className="text-xs text-cyan-300 underline">{tapMode ? 'Use the voice check instead' : 'Can’t speak? Use the tap-and-reaction check instead'}</button>
      )}
      {(enrolling || status.due.due) && tapMode && (
        tapping ? <TapCheck onDone={doneTapping} /> : (
          <>
            <p className="text-sm text-neutral-300">{enrolling ? `Do the tap check ${status.baselineSamples} times while you're rested (${samples.length} of ${status.baselineSamples} done).` : 'Tap the lit squares as fast as you can. 20 targets, about 40 seconds.'}</p>
            <button onClick={() => { setError(null); setMessage(null); setTapping(true); }} disabled={busy} className="w-full min-h-[52px] rounded-xl bg-cyan-500 text-neutral-950 font-black disabled:opacity-50">{busy ? 'Checking…' : 'Start tap check'}</button>
          </>
        )
      )}
      {(enrolling || status.due.due) && !tapMode && (
        <>
          <p className="text-sm text-neutral-300">
            {enrolling
              ? `Read this sentence aloud ${status.baselineSamples} times in your normal voice (${samples.length} of ${status.baselineSamples} done):`
              : 'Read this sentence aloud in your normal voice:'}
          </p>
          <blockquote className="p-3 rounded-xl bg-neutral-950 text-base font-semibold">“{CHECK_PHRASE}”</blockquote>
          {recording ? (
            <button onClick={finish} className="w-full min-h-[52px] rounded-xl bg-red-500 text-white font-black flex items-center justify-center gap-2">
              <span className="inline-block h-3 rounded bg-white" style={{ width: `${Math.round(10 + level * 90)}px` }} /> Done reading
            </button>
          ) : (
            <button onClick={begin} disabled={busy} className="w-full min-h-[52px] rounded-xl bg-cyan-500 text-neutral-950 font-black flex items-center justify-center gap-2 disabled:opacity-50">
              {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />} {enrolling ? 'Record' : 'Start voice check'}
            </button>
          )}
          <p className="text-[11px] text-neutral-500">
            Your voice is analysed on this phone and the recording is deleted right away. Only 8 numbers (pitch, steadiness, pauses) are sent.
            This check screens for tiredness or impairment against your own rested voice. It is not a medical or sobriety test.
          </p>
        </>
      )}

      {cleared && (
        <div className="flex gap-2">
          {queue?.inQueue ? (
            <button onClick={leaveAirport} className="flex-1 min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
              <Plane className="w-4 h-4" /> DTW queue: #{queue.position} of {queue.total} · leave
            </button>
          ) : (
            <button onClick={joinAirport} className="flex-1 min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
              <Plane className="w-4 h-4" /> Join the DTW airport queue
            </button>
          )}
        </div>
      )}

      {message && <p className="text-sm text-cyan-200">{message}</p>}
      {showRestStop && (
        <a
          href="https://www.google.com/maps/search/rest+area+OR+truck+stop+OR+coffee/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setShowRestStop(false)}
          className="block w-full min-h-[48px] rounded-xl bg-amber-500 text-neutral-950 text-center font-bold py-3"
        >
          Find a rest stop near me
        </a>
      )}
      {status?.hasBaseline && <SafetyHistory />}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
};
