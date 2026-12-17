// The user's language: saved on this phone and in their account (so the other person's messages arrive translated).
import { useEffect, useState } from 'react';
import { call } from './api';
import { isLang, langByCode } from '../../shared/language/languages';

const KEY = 'stearsafe.language';
const EVT = 'stearsafe:language';

export function currentLanguage(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && isLang(saved)) return saved;
  } catch { /* private mode */ }
  const dev = (typeof navigator !== 'undefined' ? navigator.language : 'en').split('-')[0];
  return isLang(dev) ? dev : 'en';
}

export function deviceLanguages(): string[] {
  try { return (navigator.languages ?? [navigator.language]).map((l) => l.split('-')[0]); } catch { return ['en']; }
}

export async function setLanguage(code: string): Promise<void> {
  if (!isLang(code)) return;
  try { localStorage.setItem(KEY, code); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
  await call('/api/v1/profile/language', { language: code }).catch(() => {});
}

export function useLanguage(): string {
  const [lang, setLang] = useState(currentLanguage);
  useEffect(() => {
    const on = () => setLang(currentLanguage());
    window.addEventListener(EVT, on);
    return () => window.removeEventListener(EVT, on);
  }, []);
  return lang;
}

export const speechCode = (code: string) => langByCode(code)?.speech ?? 'en-US';

/** Translates a short line for voice commands and replies (free). Returns the original text if translation fails. */
export async function translateShort(text: string, to: string, from?: string): Promise<string> {
  if (!text || to === (from ?? 'en')) return text;
  try {
    const r = await call<{ text: string }>('/api/v1/translate', { text, to, from, purpose: 'command' });
    return r.text || text;
  } catch {
    return text;
  }
}
