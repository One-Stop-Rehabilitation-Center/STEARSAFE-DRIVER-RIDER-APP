// Ring one-way account linking (Ring Developer docs, "Account Linking"):
//  1. Ring sends an authorization code to our Token Exchange URL. We trade it at oauth.ring.com within 60 s,
//     read the Ring Account ID from GET /v1/users/me, and keep the tokens as an "unclaimed" link.
//  2. Ring sends the user's browser to our Account Link URL with ?nonce=…&time=… .
//     nonce = URL-safe Base64 (no padding) of HMAC-SHA256(signingKey, "<time_ms>:<account_id>"), valid 10 minutes.
//     We find the unclaimed link whose Account ID produces that nonce.
//  3. The user signs in to STEARSafe (mandatory), then we call POST /v1/accounts/me/app-integrations
//     with the nonce and a masked identifier, then PATCH status "completed".
import crypto from 'node:crypto';

export const RING_LINK = {
  nonceMaxAgeMs: 600_000, // Ring: reject nonces older than 10 minutes
  unclaimedMaxAgeMs: 30 * 60_000, // how long a traded token waits for its user to arrive
  matchedMaxAgeMs: 15 * 60_000, // how long the user has to sign in after arriving
  oauthUrl: 'https://oauth.ring.com/oauth/token',
  usersMeUrl: 'https://api.amazonvision.com/v1/users/me',
  appIntegrationsUrl: 'https://api.amazonvision.com/v1/accounts/me/app-integrations',
};

export function ringNonce(signingKey: string, timeMs: string | number, accountId: string): string {
  return crypto.createHmac('sha256', signingKey).update(`${timeMs}:${accountId}`).digest('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** The time Ring sent is a number of milliseconds, not in the future (1 min slack) and not older than 10 minutes. */
export function nonceFresh(timeMs: string, nowMs = Date.now()): boolean {
  if (!/^\d{10,16}$/.test(timeMs)) return false;
  const t = Number(timeMs);
  return t <= nowMs + 60_000 && nowMs - t <= RING_LINK.nonceMaxAgeMs;
}

/** Which unclaimed Ring account (if any) produced this nonce. */
export function matchNonce(signingKey: string, nonce: string, timeMs: string, accountIds: string[]): string | null {
  for (const id of accountIds) if (sameText(ringNonce(signingKey, timeMs, id), nonce)) return id;
  return null;
}

/** Tokens are kept encrypted (AES-256-GCM); the key comes from a server secret, never from the database. */
export function sealToken(secret: string, plain: string): string {
  const key = crypto.createHash('sha256').update(`ring-token:${secret}`).digest();
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
}
export function openToken(secret: string, sealed: string): string {
  const [iv, tag, body] = sealed.split('.').map((s) => Buffer.from(s, 'base64'));
  const key = crypto.createHash('sha256').update(`ring-token:${secret}`).digest();
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString('utf8');
}

/** Ring may send the code as JSON, a form, or in the query string. */
export function codeFrom(body: unknown, query: unknown): string {
  const pick = (o: unknown, k: string) => (o && typeof o === 'object' && typeof (o as Record<string, unknown>)[k] === 'string' ? ((o as Record<string, string>)[k]).trim() : '');
  return pick(body, 'code') || pick(body, 'authorization_code') || pick(query, 'code') || pick(query, 'authorization_code');
}
