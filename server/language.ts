// Language and translation (patent claim area: hands-free, multilingual rides).
//
// - Every user picks their language. Trip messages between rider and driver are translated automatically, free,
//   so a rider who can't speak can text the driver and the driver reads it in their own language (and the reverse).
// - Voice commands work in the user's language: the words (never audio) are translated to English, understood,
//   and the answer is spoken back in the user's language.
// - Translator Day Pass: $25 a day for the conversation translator anywhere the phone works, with the top 5 local
//   languages offered first.
//
// Zero honeypot: only text is sent for translation; nothing is stored except trip messages, which already were.
// Setup: GOOGLE_TRANSLATE_API_KEY (Google Cloud Translation API, Basic v2). Without it, translation answers 503.
import { consume } from './usage.ts';
import type { Express, Request, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebase, send, requireUser, stripe } from './v1.ts';

const appUrl = () => (process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');
import { isLang, topLocalLanguages, passPriceCents, passUntil, TRANSLATOR_PASS } from '../shared/language/languages.ts';

const MAX_CHARS = 500;
const lastCall = new Map<string, number[]>();

/** Up to `n` calls per minute per user. */
function allow(uid: string, n: number): boolean {
  const now = Date.now();
  const recent = (lastCall.get(uid) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= n) return false;
  recent.push(now);
  lastCall.set(uid, recent);
  return true;
}

/** Google Cloud Translation (Basic v2). Returns null when not set up or on failure. */
export async function translateText(text: string, to: string, from?: string | null, budget: 'free' | 'pass' = 'free'): Promise<string | null> {
  const key = process.env.GOOGLE_TRANSLATE_API_KEY?.trim();
  if (!key || !text.trim() || !isLang(to)) return null;
  // Daily spending limit: past it, the original text is shown instead (never an unexpected bill).
  if (!(await consume(budget === 'pass' ? 'translate_pass' : 'translate_free', Math.min(text.length, MAX_CHARS)))) return null;
  const body: Record<string, string> = { q: text.slice(0, MAX_CHARS), target: to, format: 'text' };
  if (from && isLang(from)) body.source = from;
  try {
    const r = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { data?: { translations?: { translatedText?: string }[] } };
    return j.data?.translations?.[0]?.translatedText ?? null;
  } catch {
    return null;
  }
}

export async function userLanguage(uid: string | null | undefined): Promise<string> {
  if (!uid) return 'en';
  const u = (await firebase()!.db.collection('users').doc(uid).get()).data();
  return isLang(u?.language) ? String(u!.language) : 'en';
}

export async function passActive(uid: string): Promise<boolean> {
  const u = (await firebase()!.db.collection('users').doc(uid).get()).data();
  return typeof u?.translatorPassUntilMs === 'number' && u.translatorPassUntilMs > Date.now();
}

/** Called by the Stripe webhook when a Translator Day Pass is paid. */
export async function recordTranslatorPass(uid: string, days: number): Promise<void> {
  const ref = firebase()!.db.collection('users').doc(uid);
  await firebase()!.db.runTransaction(async (tx) => {
    const u = (await tx.get(ref)).data() ?? {};
    tx.set(ref, { translatorPassUntilMs: passUntil(u.translatorPassUntilMs, days, Date.now()) }, { merge: true });
  });
}

/** Reverse-geocodes a point to country / state / county (Google Geocoding, same key as maps). */
async function whereIs(lat: number, lng: number): Promise<{ country: string | null; state: string | null; county: string | null }> {
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  const none = { country: null, state: null, county: null };
  if (!key) return none;
  if (!(await consume('maps', 1))) return none;
  try {
    const r = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=administrative_area_level_2|administrative_area_level_1|country&key=${key}`);
    const j = (await r.json()) as { results?: { address_components?: { short_name: string; long_name: string; types: string[] }[] }[] };
    const comps = j.results?.[0]?.address_components ?? [];
    const pick = (t: string, long = false) => comps.find((c) => c.types.includes(t))?.[long ? 'long_name' : 'short_name'] ?? null;
    return { country: pick('country'), state: pick('administrative_area_level_1'), county: pick('administrative_area_level_2', true) };
  } catch {
    return none;
  }
}

export function registerLanguageRoutes(app: Express) {
  app.post('/api/v1/profile/language', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const lang = String(req.body?.language || '').split('-')[0];
    if (!isLang(lang)) return send(res, 400, { error: 'Pick a language from the list.' });
    await firebase()!.db.collection('users').doc(user.uid).set({ language: lang, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    send(res, 200, { language: lang });
  });

  // Top 5 local languages for where the user is now (the point is used once and not stored).
  app.get('/api/v1/translate/local', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const device = String(req.query.device || '').split(',').filter(Boolean).slice(0, 5);
    const where = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? await whereIs(lat, lng) : { country: String(req.query.country || '') || null, state: null, county: null };
    send(res, 200, { where, top: topLocalLanguages(where, device) });
  });

  // Translate text. purpose=command: short voice commands, free. purpose=pass: the conversation translator (Day Pass).
  app.post('/api/v1/translate', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const purpose = req.body?.purpose === 'pass' ? 'pass' : 'command';
    const text = String(req.body?.text ?? '').trim();
    const to = String(req.body?.to ?? '').split('-')[0];
    const from = req.body?.from ? String(req.body.from).split('-')[0] : null;
    if (!text) return send(res, 400, { error: 'Nothing to translate.' });
    if (!isLang(to)) return send(res, 400, { error: 'Pick a language from the list.' });
    if (purpose === 'command' && text.length > 200) return send(res, 400, { error: 'Voice commands are short. Try again.' });
    if (purpose === 'pass' && !(await passActive(user.uid))) return send(res, 402, { error: 'The conversation translator needs a Translator Day Pass ($25 a day).' });
    if (!allow(user.uid, purpose === 'pass' ? 60 : 20)) return send(res, 429, { error: 'One moment, please.' });
    if (!process.env.GOOGLE_TRANSLATE_API_KEY) return send(res, 503, { error: 'Translation is not set up yet.' });
    const out = await translateText(text, to, from, purpose === 'pass' ? 'pass' : 'free');
    if (out === null) return send(res, 502, { error: 'Translation isn’t available right now. Please try again later.' });
    send(res, 200, { text: out, to });
  });

  app.get('/api/v1/translator-pass', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const u = (await firebase()!.db.collection('users').doc(user.uid).get()).data() ?? {};
    const until = typeof u.translatorPassUntilMs === 'number' ? u.translatorPassUntilMs : null;
    send(res, 200, { activeUntilMs: until && until > Date.now() ? until : null, centsPerDay: TRANSLATOR_PASS.centsPerDay, language: isLang(u.language) ? u.language : 'en' });
  });

  app.post('/api/v1/translator-pass/checkout', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!process.env.STRIPE_SECRET_KEY || !appUrl()) return send(res, 503, { error: 'Payments are not set up yet.' });
    const days = Math.floor(Number(req.body?.days));
    if (!(days >= 1 && days <= TRANSLATOR_PASS.maxDays)) return send(res, 400, { error: `Choose 1 to ${TRANSLATOR_PASS.maxDays} days.` });
    try {
      const session = await stripe('checkout/sessions', {
        mode: 'payment',
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': 'usd',
        'line_items[0][price_data][unit_amount]': String(passPriceCents(days)),
        'line_items[0][price_data][product_data][name]': `STEARSafe Translator Day Pass (${days} day${days === 1 ? '' : 's'})`,
        'line_items[0][price_data][product_data][description]': 'Live conversation translator anywhere your phone works. $25 per day.',
        client_reference_id: user.uid,
        'metadata[kind]': 'translator_pass',
        'metadata[uid]': user.uid,
        'metadata[days]': String(days),
        success_url: `${appUrl()}/?translator=1`,
        cancel_url: `${appUrl()}/`,
      });
      send(res, 201, { url: session.url });
    } catch {
      send(res, 502, { error: 'Could not start checkout. Please try again.' });
    }
  });
}
