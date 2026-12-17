// Accessibility settings kept on this phone only (old builds: Large Text / TV mode, voice reader speed,
// noise-tolerant voice commands). Nothing here is sent to STEARSafe.
const KEY = 'stearsafe.access.v1';

export type AccessPrefs = {
  /** Bigger text and buttons everywhere. */
  largeText: boolean;
  /** How fast the app speaks (0.8 slow – 1.4 fast). Old build's "highway" voice was 1.4. */
  speechRate: number;
  /** Noisy car: look at more of what the phone heard before deciding it wasn't a command. */
  noisyCar: boolean;
  /** Brighter text and stronger outlines (old build's High Contrast theme). */
  highContrast: boolean;
  /** No animations or moving effects (old build's Reduce Motion / Seniors mode). */
  reduceMotion: boolean;
};

const DEFAULTS: AccessPrefs = { largeText: false, speechRate: 1, noisyCar: false, highContrast: false, reduceMotion: false };

export function getAccessPrefs(): AccessPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AccessPrefs>;
    const rate = Number(raw.speechRate);
    return {
      largeText: raw.largeText === true,
      speechRate: Number.isFinite(rate) ? Math.min(1.4, Math.max(0.8, rate)) : 1,
      noisyCar: raw.noisyCar === true,
      highContrast: raw.highContrast === true,
      reduceMotion: raw.reduceMotion === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setAccessPrefs(p: Partial<AccessPrefs>): AccessPrefs {
  const next = { ...getAccessPrefs(), ...p };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
  applyAccessPrefs(next);
  return next;
}

/** Large text: raise the root font size so every rem-based size grows (Tailwind uses rem). */
export function applyAccessPrefs(p: AccessPrefs = getAccessPrefs()): void {
  try {
    document.documentElement.style.fontSize = p.largeText ? '118.75%' : '';
    document.documentElement.classList.toggle('large-text', p.largeText);
    document.documentElement.classList.toggle('high-contrast', p.highContrast);
    document.documentElement.classList.toggle('reduce-motion', p.reduceMotion);
  } catch { /* not in a browser */ }
}

/** Says something out loud on this phone at the person's chosen speed. Nothing is recorded or sent. */
export function sayAloud(text: string, lang?: string): boolean {
  try {
    if (!('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = getAccessPrefs().speechRate;
    if (lang) u.lang = lang;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
