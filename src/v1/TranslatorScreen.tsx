// Translator Day Pass ($25 a day): a live conversation translator anywhere the phone works.
// The five fastest language choices are the phone's own languages plus the most spoken where you are.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Mic, Loader2, Languages } from 'lucide-react';
import { call } from './api';
import { LANGUAGES, langByCode, TRANSLATOR_PASS, topLocalLanguages } from '../../shared/language/languages';
import { currentLanguage, deviceLanguages, setLanguage, speechCode, useLanguage } from './language';
import { currentFix } from './location';

type Line = { who: 'me' | 'them'; said: string; translated: string };

function say(text: string, lang: string) {
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = speechCode(lang);
    window.speechSynthesis.speak(u);
  } catch { /* no speech on this device */ }
}

function listenOnce(lang: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const w = window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return reject(new Error('Speaking isn’t supported on this device. Type instead.'));
    const r = new C();
    r.lang = speechCode(lang);
    r.interimResults = false;
    r.onresult = (e: any) => resolve(String(e.results?.[0]?.[0]?.transcript ?? ''));
    r.onerror = (e: any) => reject(new Error(e.error === 'not-allowed' ? 'Turn on the microphone for STEARSafe in Settings.' : 'I didn’t catch that. Try again.'));
    r.onend = () => resolve('');
    r.start();
  });
}

export const TranslatorLauncher: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button onClick={onOpen} className="w-full p-4 rounded-2xl bg-neutral-900 border border-white/10 text-left flex items-center gap-3">
    <Languages className="w-6 h-6 text-cyan-300 shrink-0" />
    <span>
      <span className="block font-bold">Translator</span>
      <span className="block text-xs text-neutral-400">Talk with anyone in their language, anywhere. ${TRANSLATOR_PASS.centsPerDay / 100} a day. Trip messages with your driver are translated free.</span>
    </span>
  </button>
);

export const TranslatorScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const mine = useLanguage();
  const [theirs, setTheirs] = useState<string>(() => (currentLanguage() === 'es' ? 'en' : 'es'));
  const [top, setTop] = useState<string[]>(() => topLocalLanguages({ country: (navigator.language.split('-')[1] ?? 'us').toLowerCase() }, deviceLanguages()));
  const [until, setUntil] = useState<number | null>(null);
  const [days, setDays] = useState(1);
  const [lines, setLines] = useState<Line[]>([]);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    call<{ activeUntilMs: number | null }>('/api/v1/translator-pass', undefined, 'GET').then((r) => setUntil(r.activeUntilMs)).catch(() => {});
    // Where am I? Used once to list the top local languages; the location isn't saved.
    currentFix().then((f) => {
      if (!f) return;
      return call<{ top: string[] }>(`/api/v1/translate/local?lat=${f.lat}&lng=${f.lng}&device=${deviceLanguages().join(',')}`, undefined, 'GET').then((r) => r.top?.length && setTop(r.top));
    }).catch(() => {});
  }, []);
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [lines.length]);

  const active = !!until && until > Date.now();

  const translate = async (who: 'me' | 'them', said: string) => {
    if (!said.trim()) return;
    const from = who === 'me' ? mine : theirs;
    const to = who === 'me' ? theirs : mine;
    setBusy('translate');
    setError(null);
    try {
      const r = await call<{ text: string }>('/api/v1/translate', { text: said, from, to, purpose: 'pass' });
      setLines((l) => [...l, { who, said, translated: r.text }]);
      say(r.text, to);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const speakFrom = async (who: 'me' | 'them') => {
    setBusy(who);
    setError(null);
    try {
      const heard = await listenOnce(who === 'me' ? mine : theirs);
      setBusy(null);
      await translate(who, heard);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const buy = async () => {
    setBusy('buy');
    setError(null);
    try {
      const r = await call<{ url: string }>('/api/v1/translator-pass/checkout', { days });
      window.location.href = r.url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  };

  const picker = (value: string, onPick: (c: string) => void, label: string) => (
    <label className="block text-xs font-semibold text-neutral-400">{label}
      <div className="flex flex-wrap gap-1.5 mt-1">
        {top.map((c) => (
          <button key={c} type="button" aria-pressed={value === c} onClick={() => onPick(c)}
            className={`min-h-[40px] px-3 rounded-lg text-sm ${value === c ? 'bg-cyan-500 text-neutral-950 font-bold' : 'bg-neutral-900 text-neutral-200'}`}>{langByCode(c)?.native}</button>
        ))}
        <select value={value} onChange={(e) => onPick(e.target.value)} className="min-h-[40px] px-2 rounded-lg bg-neutral-900 text-sm" aria-label={`${label}: all languages`}>
          {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native} ({l.name})</option>)}
        </select>
      </div>
    </label>
  );

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black">Translator</h2>
      {picker(mine, (c) => void setLanguage(c), 'My language')}
      {picker(theirs, setTheirs, 'Their language (most spoken here first)')}

      {!active ? (
        <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
          <p className="font-bold">Translator Day Pass: ${TRANSLATOR_PASS.centsPerDay / 100} a day</p>
          <p className="text-sm text-neutral-300">Speak or type and the other person hears and reads it in their language, anywhere your phone works. Messages with your STEARSafe driver are always translated free.</p>
          <div className="flex items-center gap-2">
            <label className="text-sm">Days
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="ml-2 min-h-[40px] px-2 rounded-lg bg-neutral-950">
                {[1, 2, 3, 5, 7, 10, 14].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
            <button onClick={buy} disabled={busy === 'buy'} className="flex-1 min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">
              {busy === 'buy' ? 'Opening checkout…' : `Buy ${days} day${days === 1 ? '' : 's'} · $${(days * TRANSLATOR_PASS.centsPerDay) / 100}`}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-emerald-200">Translator active until {new Date(until!).toLocaleString()}. Engage with the person while I interpret for you.</p>
          <div className="space-y-2 max-h-[40vh] overflow-y-auto" aria-live="polite">
            {lines.map((l, i) => (
              <div key={i} className={`p-3 rounded-xl ${l.who === 'me' ? 'bg-cyan-500/15 ml-6' : 'bg-neutral-800 mr-6'}`}>
                <p className="text-lg font-semibold">{l.translated}</p>
                <p className="text-xs text-neutral-400">{l.who === 'me' ? 'You said' : 'They said'}: {l.said}</p>
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => speakFrom('me')} disabled={!!busy} className="min-h-[56px] rounded-xl bg-cyan-500 text-neutral-950 font-bold flex items-center justify-center gap-2">
              {busy === 'me' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />} I speak ({langByCode(mine)?.native})
            </button>
            <button onClick={() => speakFrom('them')} disabled={!!busy} className="min-h-[56px] rounded-xl bg-neutral-800 font-bold flex items-center justify-center gap-2">
              {busy === 'them' ? <Loader2 className="w-5 h-5 animate-spin" /> : <Mic className="w-5 h-5" />} They speak ({langByCode(theirs)?.native})
            </button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void translate('me', typed); setTyped(''); }} className="flex gap-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={500} placeholder="Or type to translate" className="flex-1 min-h-[48px] px-3 rounded-xl bg-neutral-950 border border-white/15" />
            <button disabled={!typed.trim() || !!busy} className="min-h-[48px] px-4 rounded-xl bg-neutral-800 font-bold">Translate</button>
          </form>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <p className="text-xs text-neutral-500">Only the words are sent for translation. Audio stays on your phone, and nothing is saved.</p>
    </div>
  );
};
