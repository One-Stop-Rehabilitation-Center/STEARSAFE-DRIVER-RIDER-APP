// Voice commands: "Hey STEARSafe", "OK STEARSafe", "Help STEARSafe".
//
// Speech-to-text comes from the phone's own speech service (Apple on iPhone, Google on Android/Chrome). STEARSafe
// receives only the words, never the audio, and keeps nothing (zero honeypot). This file turns the words into an action.
// Speech engines rarely spell "STEARSafe" right, so the wake word accepts how it is usually heard.

export type VoiceAction =
  | { kind: 'sos' }
  | { kind: 'medical' }
  | { kind: 'book'; service: 'ride' | 'medical_courier' | 'freight' | 'escort'; to: string | null }
  | { kind: 'travel'; what: 'flight' | 'stay'; to: string | null }
  | { kind: 'not_yet'; what: 'food' | 'package' }
  | { kind: 'media' }
  | { kind: 'stop' }
  | { kind: 'unknown'; heard: string };

export type VoiceResult = { wake: 'hey' | 'ok' | 'help'; action: VoiceAction } | null;

const NAME = String.raw`(?:st(?:e|ee|ea|ai|a|i)r+s?\s*-?\s*safe|st\.?\s*safe|s\.?\s*t\.?\s*e\.?\s*a\.?\s*r\.?\s*safe)`;
const WAKE = new RegExp(String.raw`\b(hey|hi|ok|okay|help)[\s,!.]+${NAME}\b[\s,!.]*`, 'i');

/** Cleans a destination: "to the airport please" -> "the airport". */
function destination(text: string): string | null {
  const m = text.match(/\b(?:to|for|in|at)\s+(.+)$/i);
  if (!m) return null;
  const d = m[1].replace(/\b(please|now|right now|thanks|thank you)\b/gi, '').replace(/[.!?,]+$/g, '').replace(/\s+/g, ' ').trim();
  return d ? d.slice(0, 120) : null;
}

/** Reads the words after the wake word. */
export function parseCommand(rest: string): VoiceAction {
  const t = rest.toLowerCase().trim();
  if (!t) return { kind: 'unknown', heard: '' };
  if (/\b(don'?t feel (well|good|right)|feel (sick|dizzy|faint)|chest pain|can'?t breathe|having a (seizure|stroke|heart attack))\b/.test(t)) return { kind: 'medical' };
  if (/\b(help|emergency|sos|911|danger|in trouble|call the police)\b/.test(t)) return { kind: 'sos' };
  if (/\b(stop listening|stop|cancel|never ?mind)\b/.test(t)) return { kind: 'stop' };
  if (/\b(flight|flights|fly|plane|airline)\b/.test(t)) return { kind: 'travel', what: 'flight', to: destination(t) };
  if (/\b(air ?bnb|hotel|motel|place to stay|somewhere to stay|lodging|vacation rental)\b/.test(t)) return { kind: 'travel', what: 'stay', to: destination(t) };
  if (/\b(medical courier|prescription|pharmacy|lab sample|medicine)\b/.test(t)) return { kind: 'book', service: 'medical_courier', to: destination(t) };
  if (/\b(freight|truck ?load|haul|semi)\b/.test(t)) return { kind: 'book', service: 'freight', to: destination(t) };
  if (/\b(escort|pilot car)\b/.test(t)) return { kind: 'book', service: 'escort', to: destination(t) };
  if (/\b(food|hungry|pizza|dinner|lunch|breakfast|restaurant|takeout|take out)\b/.test(t)) return { kind: 'not_yet', what: 'food' };
  if (/\b(package|parcel|ship|mail|deliver)\b/.test(t)) return { kind: 'not_yet', what: 'package' };
  if (/\b(ride|take me|pick me up|car|drive me|get me|go to|going to|book)\b/.test(t)) return { kind: 'book', service: 'ride', to: destination(t) };
  if (/\b(tv|channel|radio|watch|listen|music)\b/.test(t)) return { kind: 'media' };
  return { kind: 'unknown', heard: rest.trim().slice(0, 120) };
}

/** Finds the wake word in what was heard. Returns null when it was not said, so ordinary talk is ignored. */
export function parseUtterance(heard: string): VoiceResult {
  const m = heard.match(WAKE);
  if (!m) return null;
  const w = m[1].toLowerCase();
  const wake = w === 'help' ? 'help' : w === 'ok' || w === 'okay' ? 'ok' : 'hey';
  const rest = heard.slice((m.index ?? 0) + m[0].length);
  // "Help STEARSafe" on its own (or followed by anything) always means SOS.
  if (wake === 'help') return { wake, action: { kind: 'sos' } };
  return { wake, action: parseCommand(rest) };
}

/** Where a travel request goes: a booking page you set (VITE_TRAVEL_BOOKING_URL), or a public search. */
export function travelLink(what: 'flight' | 'stay', to: string | null, bookingUrl?: string): string {
  if (bookingUrl) {
    const u = new URL(bookingUrl);
    if (to) u.searchParams.set('destination', to);
    u.searchParams.set('type', what);
    return u.toString();
  }
  if (what === 'flight') return `https://www.google.com/travel/flights?q=${encodeURIComponent(to ? `Flights from Detroit to ${to}` : 'Flights from Detroit')}`;
  return to ? `https://www.airbnb.com/s/${encodeURIComponent(to)}/homes` : 'https://www.airbnb.com/';
}

/** What the app says back. */
export function reply(a: VoiceAction): string {
  switch (a.kind) {
    case 'sos': return 'Opening SOS.';
    case 'medical': return 'Starting a medical check.';
    case 'book': return a.to ? `Starting your booking to ${a.to}. Check the pickup, then get your price.` : 'Starting your booking. Where are you going?';
    case 'travel': return a.what === 'flight' ? `Here are flights${a.to ? ` to ${a.to}` : ''}. Tap to open.` : `Here are places to stay${a.to ? ` in ${a.to}` : ''}. Tap to open.`;
    case 'not_yet': return a.what === 'food' ? 'Food delivery isn’t in STEARSafe yet.' : 'Package delivery isn’t in STEARSafe yet. Medical courier and freight are.';
    case 'media': return 'Opening T.E.A.R.S. Channel and TEA Radio.';
    case 'stop': return 'Voice is off.';
    default: return 'Sorry, I didn’t catch that. Try: Hey STEARSafe, take me to the airport.';
  }
}
