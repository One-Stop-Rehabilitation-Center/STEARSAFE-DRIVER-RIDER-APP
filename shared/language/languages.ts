// Languages, ride talk preferences, and the "top 5 local languages" list used to pick a translation language fast.
//
// Local lists: the device's own languages come first, then the most spoken languages where the user is.
// US data from the Census Bureau's American Community Survey (via USAFacts 2024 for Michigan; LEP.gov county tables for
// Wayne, Oakland and Macomb). Other countries use their official and most widely spoken languages.

export type Lang = { code: string; name: string; native: string; speech: string };

export const LANGUAGES: Lang[] = [
  { code: 'en', name: 'English', native: 'English', speech: 'en-US' },
  { code: 'es', name: 'Spanish', native: 'Español', speech: 'es-US' },
  { code: 'ar', name: 'Arabic', native: 'العربية', speech: 'ar-SA' },
  { code: 'zh', name: 'Chinese (Mandarin)', native: '中文', speech: 'zh-CN' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', speech: 'bn-BD' },
  { code: 'fr', name: 'French', native: 'Français', speech: 'fr-FR' },
  { code: 'tl', name: 'Tagalog', native: 'Tagalog', speech: 'fil-PH' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt', speech: 'vi-VN' },
  { code: 'ko', name: 'Korean', native: '한국어', speech: 'ko-KR' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', speech: 'hi-IN' },
  { code: 'ur', name: 'Urdu', native: 'اردو', speech: 'ur-PK' },
  { code: 'pt', name: 'Portuguese', native: 'Português', speech: 'pt-BR' },
  { code: 'ru', name: 'Russian', native: 'Русский', speech: 'ru-RU' },
  { code: 'de', name: 'German', native: 'Deutsch', speech: 'de-DE' },
  { code: 'it', name: 'Italian', native: 'Italiano', speech: 'it-IT' },
  { code: 'pl', name: 'Polish', native: 'Polski', speech: 'pl-PL' },
  { code: 'sq', name: 'Albanian', native: 'Shqip', speech: 'sq-AL' },
  { code: 'ro', name: 'Romanian', native: 'Română', speech: 'ro-RO' },
  { code: 'ja', name: 'Japanese', native: '日本語', speech: 'ja-JP' },
  { code: 'ht', name: 'Haitian Creole', native: 'Kreyòl ayisyen', speech: 'ht-HT' },
  { code: 'sw', name: 'Swahili', native: 'Kiswahili', speech: 'sw-KE' },
  { code: 'yo', name: 'Yoruba', native: 'Yorùbá', speech: 'yo-NG' },
  { code: 'am', name: 'Amharic', native: 'አማርኛ', speech: 'am-ET' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe', speech: 'tr-TR' },
];

export const langByCode = (code: string | null | undefined): Lang | undefined => LANGUAGES.find((l) => l.code === String(code ?? '').toLowerCase().split('-')[0]);
export const isLang = (code: unknown): code is string => typeof code === 'string' && !!langByCode(code);

// Where → most spoken. Keys: country, country-state, country-state-county (lowercase county name without "County").
const LOCAL: Record<string, string[]> = {
  us: ['en', 'es', 'zh', 'tl', 'vi'],
  'us-mi': ['en', 'es', 'ar', 'zh', 'bn'],
  'us-mi-wayne': ['en', 'ar', 'es', 'bn', 'zh'],
  'us-mi-oakland': ['en', 'es', 'ar', 'zh', 'hi'],
  'us-mi-macomb': ['en', 'ar', 'es', 'sq', 'it'],
  ca: ['en', 'fr', 'zh', 'pa', 'es'],
  mx: ['es', 'en'],
  gb: ['en', 'pl', 'ur', 'bn', 'ar'],
  fr: ['fr', 'en', 'ar', 'pt', 'es'],
  de: ['de', 'en', 'tr', 'ru', 'ar'],
  es: ['es', 'en', 'ca', 'fr', 'ar'],
  it: ['it', 'en', 'ro', 'ar', 'sq'],
  pt: ['pt', 'en', 'es', 'fr'],
  br: ['pt', 'es', 'en'],
  do: ['es', 'en', 'ht'],
  jm: ['en'],
  ht: ['ht', 'fr', 'en'],
  ae: ['ar', 'en', 'hi', 'ur', 'tl'],
  sa: ['ar', 'en', 'ur', 'tl'],
  eg: ['ar', 'en', 'fr'],
  lb: ['ar', 'fr', 'en'],
  ng: ['en', 'yo', 'ha', 'ig'],
  gh: ['en', 'tw'],
  ke: ['sw', 'en'],
  za: ['en', 'zu', 'xh', 'af'],
  et: ['am', 'en'],
  in: ['hi', 'en', 'bn', 'te', 'mr'],
  bd: ['bn', 'en'],
  pk: ['ur', 'en', 'pa'],
  ph: ['tl', 'en'],
  vn: ['vi', 'en'],
  cn: ['zh', 'en'],
  jp: ['ja', 'en'],
  kr: ['ko', 'en'],
  tr: ['tr', 'en', 'ar'],
};

/** The five fastest choices: the device's languages first, then the most spoken languages where the user is. */
export function topLocalLanguages(where: { country?: string | null; state?: string | null; county?: string | null }, deviceLangs: readonly string[] = []): string[] {
  const c = (where.country ?? '').toLowerCase();
  const s = (where.state ?? '').toLowerCase();
  const k = (where.county ?? '').toLowerCase().replace(/\s+county$/, '').trim();
  const local = LOCAL[`${c}-${s}-${k}`] ?? LOCAL[`${c}-${s}`] ?? LOCAL[c] ?? ['en', 'es', 'zh', 'ar', 'fr'];
  const out: string[] = [];
  for (const code of [...deviceLangs.map((d) => d.toLowerCase().split('-')[0]), ...local, 'en', 'es', 'ar', 'zh', 'fr']) {
    if (langByCode(code) && !out.includes(code)) out.push(code);
    if (out.length === 5) break;
  }
  return out;
}

// ---------- Ride preferences (rider chooses; driver sees them on the job) ----------

export const TALK_LEVELS = [
  { key: 'silent', label: 'Silent ride', driverNote: 'Silent ride: please don’t start conversation. Use trip messages for anything needed.' },
  { key: 'low', label: 'Low talk', driverNote: 'Low talk: a greeting and trip questions only.' },
  { key: 'moderate', label: 'Moderate talk', driverNote: 'Moderate talk: friendly conversation is welcome.' },
  { key: 'chatty', label: 'Happy to chat', driverNote: 'Rider enjoys conversation.' },
] as const;
export type TalkLevel = (typeof TALK_LEVELS)[number]['key'];

export const MUSIC_GENRES = ['Gospel', 'R&B', 'Hip-hop', 'Jazz', 'Pop', 'Rock', 'Country', 'Latin', 'Classical', 'Talk radio', 'News'] as const;

/** Cleans the rider's choices from a booking. */
export const CABIN_TEMPS = [
  { key: 'cool', label: 'Cool', driverNote: 'Rider prefers a cool cabin (AC on, around 66–68°F).' },
  { key: 'normal', label: 'Normal', driverNote: '' },
  { key: 'warm', label: 'Warm', driverNote: 'Rider prefers a warm cabin (heat on, around 74–76°F).' },
] as const;
export type CabinTemp = (typeof CABIN_TEMPS)[number]['key'];

export function cleanRidePrefs(raw: Record<string, unknown>): { talk: TalkLevel; music: 'none' | 'any' | 'genres'; genres: string[]; textOnly: boolean; language: string | null; temp: CabinTemp } {
  const talk = (TALK_LEVELS.map((t) => t.key) as string[]).includes(String(raw.talk)) ? (raw.talk as TalkLevel) : 'moderate';
  const music = raw.music === 'none' || raw.music === 'genres' ? raw.music : 'any';
  const genres = Array.isArray(raw.genres) ? (raw.genres as unknown[]).filter((g): g is string => (MUSIC_GENRES as readonly string[]).includes(String(g))).slice(0, 5) : [];
  return { talk, music: music === 'genres' && genres.length === 0 ? 'any' : music, genres, textOnly: raw.textOnly === true, temp: raw.temp === 'cool' || raw.temp === 'warm' ? raw.temp : 'normal', language: isLang(raw.language) ? String(raw.language).split('-')[0] : null };
}

// ---------- Translator Day Pass ----------

export const TRANSLATOR_PASS = { centsPerDay: 2500, maxDays: 14 } as const;
export function passPriceCents(days: number): number {
  const d = Math.max(1, Math.min(TRANSLATOR_PASS.maxDays, Math.floor(days)));
  return d * TRANSLATOR_PASS.centsPerDay;
}
/** Extends an existing pass rather than overlapping it. */
export function passUntil(currentUntilMs: number | null | undefined, days: number, nowMs: number): number {
  const start = Math.max(nowMs, currentUntilMs ?? 0);
  return start + Math.max(1, Math.min(TRANSLATOR_PASS.maxDays, Math.floor(days))) * 24 * 60 * 60 * 1000;
}
