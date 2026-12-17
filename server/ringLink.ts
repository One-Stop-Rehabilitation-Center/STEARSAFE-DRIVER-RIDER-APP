// Ring account linking for certification. See shared/ring/link.ts for the flow.
// Firestore: ringLinks/{id} { accountId, access (sealed), refresh (sealed), expiresAtMs, status: unclaimed|matched|linked,
//   createdAtMs, nonce?, matchedAtMs?, uid?, linkedAtMs? }
import type { Express, Request, Response } from 'express';
import { firebase, send, requireUser } from './v1.ts';
import { RING_LINK, codeFrom, matchNonce, nonceFresh, sealToken, openToken } from '../shared/ring/link.ts';
import { maskEmail } from '../shared/guard/alerts.ts';

const env = (k: string) => process.env[k]?.trim() || '';
const ready = () => !!(env('RING_CLIENT_ID') && env('RING_CLIENT_SECRET') && env('RING_HMAC_SIGNING_KEY'));
const appBase = () => (env('APP_URL') || 'https://stearsaferiderdriverapp.com').replace(/\/+$/, '');

const page = (title: string, body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="background:#050811;color:#e2e8f0;font-family:system-ui,sans-serif;margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px">
<main style="max-width:460px;width:100%;background:#0b1120;border:1px solid #334155;border-radius:20px;padding:28px">${body}</main></body></html>`;

async function exchange(code: string) {
  const form = new URLSearchParams({ grant_type: 'authorization_code', client_id: env('RING_CLIENT_ID'), client_secret: env('RING_CLIENT_SECRET'), code });
  const r = await fetch(RING_LINK.oauthUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: form.toString() });
  if (!r.ok) throw new Error(`oauth ${r.status}`);
  const t = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (!t.access_token) throw new Error('no access token');
  const me = await fetch(RING_LINK.usersMeUrl, { headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/json' } });
  if (!me.ok) throw new Error(`users/me ${me.status}`);
  const accountId = ((await me.json()) as { data?: { id?: string } }).data?.id;
  if (!accountId) throw new Error('no account id');
  return { accountId, access: t.access_token, refresh: t.refresh_token ?? '', expiresIn: Number(t.expires_in) || 14_400 };
}

export function registerRingLinkRoutes(app: Express) {
  // 1. Token Exchange URL: Ring delivers the authorization code here.
  const tokenExchange = async (req: Request, res: Response) => {
    const code = codeFrom(req.body, req.query);
    console.info(`[ring] token-exchange ${req.method} type=${req.headers['content-type'] ?? 'none'} hasCode=${!!code}`);
    if (!code || code.length > 2048) return send(res, 400, { error: 'missing_code' });
    if (!ready()) {
      console.error('[ring] RING_CLIENT_ID / RING_CLIENT_SECRET / RING_HMAC_SIGNING_KEY are not set on the server.');
      return send(res, 503, { error: 'not_configured' });
    }
    try {
      const t = await exchange(code);
      const fb = firebase();
      if (!fb) return send(res, 503, { error: 'storage_unavailable' });
      const secret = env('RING_CLIENT_SECRET');
      await fb.db.collection('ringLinks').add({
        accountId: t.accountId,
        access: sealToken(secret, t.access),
        refresh: t.refresh ? sealToken(secret, t.refresh) : '',
        expiresAtMs: Date.now() + t.expiresIn * 1000,
        status: 'unclaimed',
        createdAtMs: Date.now(),
      });
      send(res, 200, { ok: true });
    } catch (e) {
      console.error('[ring] token exchange failed:', (e as Error).message);
      send(res, 502, { error: 'exchange_failed' });
    }
  };
  app.post(['/api/ring/token-exchange', '/api/ring/token-exchange/'], tokenExchange);
  app.get(['/api/ring/token-exchange', '/api/ring/token-exchange/'], tokenExchange);

  // 2. Account Link URL: the user's browser arrives with ?nonce=…&time=…
  app.get(['/api/ring/account-link', '/api/ring/account-link/'], async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    const nonce = typeof req.query.nonce === 'string' ? req.query.nonce.slice(0, 200) : '';
    const time = typeof req.query.time === 'string' ? req.query.time.slice(0, 20) : '';
    const fail = (why: string) => res.status(400).send(page('STEARSafe × Ring', `<h1 style="color:#fff;font-size:22px">We couldn't finish linking</h1><p>${why}</p><p>Please go back to the Ring app and try connecting STEARSafe again.</p>`));
    if (!nonce || !nonceFresh(time) || !ready()) return fail(!ready() ? 'Linking is not switched on yet.' : 'This link has expired or is incomplete.');
    const fb = firebase();
    if (!fb) return fail('Please try again in a minute.');
    const since = Date.now() - RING_LINK.unclaimedMaxAgeMs;
    const snap = await fb.db.collection('ringLinks').where('status', '==', 'unclaimed').where('createdAtMs', '>=', since).get();
    const accountId = matchNonce(env('RING_HMAC_SIGNING_KEY'), nonce, time, snap.docs.map((d) => String(d.data().accountId)));
    const doc = accountId ? snap.docs.find((d) => d.data().accountId === accountId) : undefined;
    if (!doc) return fail('We could not match this request to your Ring account.');
    await doc.ref.update({ status: 'matched', nonce, matchedAtMs: Date.now() });
    const next = `${appBase()}/?ringLink=${encodeURIComponent(doc.id)}`;
    res.status(200).send(page('Sign in to link Ring with STEARSafe', `<h1 style="color:#fff;font-size:22px;margin:0 0 8px">Link Ring with STEARSafe</h1>
<p style="color:#94a3b8;line-height:1.5">Sign in to your STEARSafe account (or create one) to finish. STEARSafe uses Ring only for ride arrival and delivery notices you turn on. We never sell your information.</p>
<a href="${next}" style="display:block;text-align:center;margin-top:16px;padding:14px;border-radius:12px;background:#22d3ee;color:#050811;font-weight:800;text-decoration:none">Sign in to STEARSafe</a>`));
  });

  // 3. After sign-in, the app confirms the link with Ring.
  app.post('/api/ring/link/confirm', async (req: Request, res: Response) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const id = typeof req.body?.linkId === 'string' ? req.body.linkId.slice(0, 64) : '';
    const fb = firebase();
    if (!id || !fb || !ready()) return send(res, 400, { error: 'This Ring link is not valid. Start again from the Ring app.' });
    const ref = fb.db.collection('ringLinks').doc(id);
    const snap = await ref.get();
    const d = snap.data();
    if (!d || d.status !== 'matched' || Date.now() - Number(d.matchedAtMs) > RING_LINK.matchedMaxAgeMs) {
      return send(res, 410, { error: 'This Ring link has expired. Start again from the Ring app.' });
    }
    const token = openToken(env('RING_CLIENT_SECRET'), String(d.access));
    const email = (user as { email?: string }).email ?? null;
    const account_identifier = maskEmail(email) ?? `STEARSafe member ${user.uid.slice(0, 4)}•••`;
    const call = (method: 'POST' | 'PATCH', body: Record<string, string>) =>
      fetch(RING_LINK.appIntegrationsUrl, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    const post = await call('POST', { nonce: String(d.nonce), account_identifier });
    if (!post.ok) {
      console.error('[ring] app-integrations POST', post.status);
      return send(res, 502, { error: 'Ring did not accept the link. Start again from the Ring app.' });
    }
    const patch = await call('PATCH', { status: 'completed', account_identifier });
    if (!patch.ok) {
      console.error('[ring] app-integrations PATCH', patch.status);
      return send(res, 502, { error: 'Ring did not finish the link. Please try again.' });
    }
    await ref.update({ status: 'linked', uid: user.uid, linkedAtMs: Date.now() });
    send(res, 200, { linked: true });
  });
}
