// Patent claim 2: a 5-minute countdown warning before the restart restriction is committed.
// "HUD mode" mirrors the screen so the phone can lie on the dashboard and reflect in the windshield
// like a head-up display. The screen is kept awake while the countdown runs.
import React, { useEffect, useRef, useState } from 'react';
import { MonitorUp, Mic } from 'lucide-react';

interface Props {
  /** Milliseconds left, from the server (the server's clock decides when the hold commits). */
  leftMs: number;
  reason: string;
  retakeUsed: boolean;
  onRetake: () => void;
  speak: (t: string) => void;
}

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const RestartHoldCountdown: React.FC<Props> = ({ leftMs, reason, retakeUsed, onRetake, speak }) => {
  const [endsAt] = useState(() => Date.now() + leftMs);
  const [left, setLeft] = useState(leftMs);
  const [hud, setHud] = useState(false);
  const spoken = useRef(new Set<number>());

  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, endsAt - Date.now())), 250);
    return () => clearInterval(id);
  }, [endsAt]);

  // Spoken warnings at 5, 3 and 1 minutes, and at the end.
  useEffect(() => {
    const mins = Math.ceil(left / 60000);
    for (const m of [5, 3, 1]) {
      if (mins === m && !spoken.current.has(m)) {
        spoken.current.add(m);
        speak(`Safety warning. ${m} minute${m === 1 ? '' : 's'} left. Please find a safe place to stop. Your vehicle will not restart after you park.`);
      }
    }
    if (left === 0 && !spoken.current.has(0)) {
      spoken.current.add(0);
      speak('Safety hold is on. Finish your trip safely. After you park and turn off the engine, the vehicle will not restart until you rest and pass a voice check.');
    }
  }, [left, speak]);

  // Keep the screen awake during the countdown.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    return () => {
      void lock?.release();
    };
  }, []);

  return (
    <div role="alertdialog" aria-label="Safety countdown" className="fixed inset-0 z-50 bg-black text-white flex flex-col">
      <div className="flex justify-between items-center p-4">
        <span className="text-sm text-neutral-400">Safety countdown</span>
        <button onClick={() => setHud((h) => !h)} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 text-sm font-semibold flex items-center gap-2" aria-pressed={hud}>
          <MonitorUp className="w-4 h-4" /> {hud ? 'Normal view' : 'HUD mode'}
        </button>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-6" style={hud ? { transform: 'scaleX(-1)' } : undefined}>
        <div className="font-black tabular-nums text-amber-300" style={{ fontSize: 'min(32vw, 220px)', lineHeight: 1 }}>{fmt(left)}</div>
        <div className="mt-4 text-2xl font-black">{left > 0 ? 'Find a safe place to stop' : 'Restart hold is on'}</div>
        <p className="mt-2 text-base text-neutral-300 max-w-md">
          {left > 0
            ? 'Your vehicle keeps running normally. When the countdown ends, it will not restart after you park, until you rest and pass a voice check.'
            : 'Drive on safely. The vehicle is never stopped while moving. After you park and turn it off, it will not restart until you pass a voice check.'}
        </p>
        <p className="mt-1 text-sm text-neutral-500">{reason}</p>
      </div>
      {!hud && left > 0 && !retakeUsed && (
        <div className="p-4">
          <button onClick={onRetake} className="w-full min-h-[52px] rounded-2xl bg-neutral-800 font-bold flex items-center justify-center gap-2">
            <Mic className="w-5 h-5" /> Retake the voice check once (only when safely stopped)
          </button>
        </div>
      )}
    </div>
  );
};
