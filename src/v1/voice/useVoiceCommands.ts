// Listens for "Hey / OK / Help STEARSafe" while the app is open and Voice is turned on.
// Uses the phone's built-in speech recognition. STEARSafe gets words only, never audio, and stores nothing.
// A web app can't listen while closed or locked; that needs Siri / Google Assistant shortcuts in the store apps.
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseUtterance, type VoiceResult } from '../../../shared/voice/commands';
import { currentLanguage, speechCode, translateShort } from '../language';
import { heardSafeWord } from '../TripSafety';
import { getAccessPrefs } from '../accessibility';

type Rec = {
  continuous: boolean; interimResults: boolean; lang: string; maxAlternatives?: number;
  start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};

function makeRecognizer(): Rec | null {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  const C = w.SpeechRecognition || w.webkitSpeechRecognition;
  return C ? new C() : null;
}

export const voiceSupported = (): boolean => {
  try { return !!((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition); } catch { return false; }
};

export function useVoiceCommands(onCommand: (r: NonNullable<VoiceResult>) => void) {
  const [on, setOn] = useState(false);
  const [heard, setHeard] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Rec | null>(null);
  const wanted = useRef(false);
  const cb = useRef(onCommand);
  cb.current = onCommand;

  const stop = useCallback(() => {
    wanted.current = false;
    setOn(false);
    try { rec.current?.abort(); } catch { /* ignore */ }
    rec.current = null;
  }, []);

  const start = useCallback(() => {
    const r = makeRecognizer();
    if (!r) { setError('Voice commands need Chrome, Safari or the STEARSafe app on this device.'); return; }
    setError(null);
    r.continuous = true;
    r.interimResults = false;
    // Noisy car mode: ask for the phone's top 3 guesses and act on the first one that is a command.
    const noisy = getAccessPrefs().noisyCar;
    r.maxAlternatives = noisy ? 3 : 1;
    const lang = currentLanguage();
    r.lang = speechCode(lang);
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (!res.isFinal) continue;
        const guesses = Array.from({ length: noisy ? Math.min(3, res.length) : 1 }, (_, k) => res[k]?.transcript ?? '').filter(Boolean);
        const text = guesses[0] ?? '';
        // Personal safe word: silently alerts emergency contacts (handled in V1App; nothing is spoken or shown).
        if (guesses.some((g) => heardSafeWord(g))) { window.dispatchEvent(new Event('stearsafe:safe-word')); continue; }
        // Any language: the words are translated to English to be understood ("Hey STEARSafe" stays a name).
        void (async () => {
          for (const g of guesses) {
            const english = lang === 'en' ? g : await translateShort(g, 'en', lang);
            const parsed = parseUtterance(english) ?? parseUtterance(g);
            if (parsed) { setHeard(g.trim()); cb.current(parsed); return; }
          }
        })();
      }
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setError('Microphone permission is off. Turn it on for STEARSafe in your phone’s Settings.');
        stop();
      }
    };
    // Browsers stop listening after a while; start again while Voice is on and the app is showing.
    r.onend = () => { if (wanted.current && document.visibilityState === 'visible') { try { r.start(); } catch { /* ignore */ } } };
    rec.current = r;
    wanted.current = true;
    setOn(true);
    try { r.start(); } catch { /* already started */ }
  }, [stop]);

  useEffect(() => {
    const vis = () => {
      if (document.visibilityState === 'visible' && wanted.current && rec.current) { try { rec.current.start(); } catch { /* ignore */ } }
    };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); stop(); };
  }, [stop]);

  return { on, heard, error, start, stop };
}
