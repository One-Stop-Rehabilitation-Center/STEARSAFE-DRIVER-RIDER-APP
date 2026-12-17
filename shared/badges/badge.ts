// STEARSafe Workforce Badges — STEARSafe keeps NOTHING. The company's own device is the badge office.
//
// • The company device makes a signing key that never leaves it, and signs each badge (ECDSA P-256).
// • A phone badge also carries the worker phone's own public key; the phone signs the current 30-second
//   time slot, so a screenshot or photo of the code stops working within a minute.
// • A printed card carries the company-signed badge only (no changing code), so scanners treat it as lower trust.
// • Any scanner checks everything on the spot, offline. Turned-off badges: the company may publish a small
//   signed "turned off" list (badge numbers only) on its own website or cloud storage; scanners check it if online.
// Works in browsers and Node 22 (Web Crypto).

const subtle = globalThis.crypto.subtle;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const SIGN = { name: 'ECDSA', hash: 'SHA-256' } as const;

export const BADGE = {
  stepMs: 30_000, // phone code changes every 30 s
  stepSlack: 2, // accept up to 2 slots either side (phone clocks drift)
  listMaxAgeMs: 7 * 86_400_000, // a turned-off list older than this is treated as stale
  prefix: 'SSB1', // badge
  listPrefix: 'SSR1', // turned-off list
  holderPrefix: 'SSK1', // a worker phone's public key, for enrolling
};

export type BadgeKind = 'permanent' | 'temporary';
export type Window = { days: number[]; from: string; to: string }; // days 0=Sun..6=Sat, "HH:MM" local time

export type Credential = {
  v: 1;
  ck: string; // company public key (raw, base64url)
  cn: string; // company name
  id: string; // badge number (random)
  n: string; // worker name
  r: string; // role, e.g. "Housekeeper"
  k: BadgeKind;
  iat: number; // issued (ms)
  exp: number; // expires (ms)
  win?: Window; // temporary badges: only valid these days/hours
  hk?: string; // worker phone public key (raw, base64url) — phone badges only
  ph?: string; // SHA-256 of the photo (the photo itself stays on the company device and the worker's phone)
  rl?: string; // where the company publishes its turned-off list (https only)
};

// ---------- encoding ----------
export function b64u(bytes: ArrayBuffer | Uint8Array): string {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s: string): Uint8Array<ArrayBuffer> {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const utf8 = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
const fromUtf8 = (b: Uint8Array) => new TextDecoder().decode(b);

// ---------- keys ----------
export type KeyPairJwk = { publicRaw: string; privateJwk: JsonWebKey };

export async function newKeyPair(): Promise<KeyPairJwk> {
  const kp = (await subtle.generateKey(ALG, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { publicRaw: b64u(await subtle.exportKey('raw', kp.publicKey)), privateJwk: await subtle.exportKey('jwk', kp.privateKey) };
}
const importPriv = (jwk: JsonWebKey) => subtle.importKey('jwk', jwk, ALG, false, ['sign']);
const importPub = (raw: string) => subtle.importKey('raw', unb64u(raw), ALG, false, ['verify']);

async function sign(jwk: JsonWebKey, text: string): Promise<string> {
  return b64u(await subtle.sign(SIGN, await importPriv(jwk), utf8(text)));
}
async function verify(pubRaw: string, text: string, sig: string): Promise<boolean> {
  try { return await subtle.verify(SIGN, await importPub(pubRaw), unb64u(sig), utf8(text)); } catch { return false; }
}

/** Short company fingerprint people can read to each other over the phone, e.g. "7K3Q-M9PA". */
export async function fingerprint(pubRaw: string): Promise<string> {
  const h = new Uint8Array(await subtle.digest('SHA-256', unb64u(pubRaw)));
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) out += A[h[i] % 32];
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export async function sha256b64u(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  return b64u(await subtle.digest('SHA-256', bytes));
}

export function randomId(): string {
  const b = new Uint8Array(9);
  globalThis.crypto.getRandomValues(b);
  return b64u(b);
}

// ---------- making badges (company device) ----------
export function cleanCredential(c: Credential): Credential {
  const s = (v: unknown, max: number) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);
  const out: Credential = {
    v: 1, ck: c.ck, cn: s(c.cn, 80), id: c.id, n: s(c.n, 80), r: s(c.r, 60), k: c.k === 'temporary' ? 'temporary' : 'permanent',
    iat: Math.round(c.iat), exp: Math.round(c.exp),
  };
  if (c.win) out.win = { days: [...new Set(c.win.days.filter((d) => d >= 0 && d <= 6))].sort(), from: c.win.from, to: c.win.to };
  if (c.hk) out.hk = c.hk;
  if (c.ph) out.ph = c.ph;
  if (c.rl && /^https:\/\//i.test(c.rl)) out.rl = c.rl.slice(0, 300);
  return out;
}

/** Signed badge text (what a printed card's QR holds). */
export async function issueBadge(companyKey: KeyPairJwk, c: Omit<Credential, 'v' | 'ck'>): Promise<string> {
  const cred = cleanCredential({ ...c, v: 1, ck: companyKey.publicRaw });
  if (!cred.n || !cred.cn) throw new Error('Name and company are required.');
  if (cred.exp <= cred.iat) throw new Error('The badge must end after it starts.');
  const body = b64u(utf8(JSON.stringify(cred)));
  return `${BADGE.prefix}.${body}.${await sign(companyKey.privateJwk, `${BADGE.prefix}.${body}`)}`;
}

// ---------- showing a phone badge (worker phone) ----------
export function timeStep(nowMs = Date.now()): number {
  return Math.floor(nowMs / BADGE.stepMs);
}
/** What the worker's phone shows as a QR: the badge plus its own signature over the current 30-second slot. */
export async function liveCode(badge: string, holderPrivateJwk: JsonWebKey, nowMs = Date.now()): Promise<string> {
  const step = timeStep(nowMs);
  return `${badge}.${step}.${await sign(holderPrivateJwk, `${badge}|${step}`)}`;
}

// ---------- checking (any scanner) ----------
export type TurnedOffList = { ck: string; at: number; off: string[] };

export type Check = {
  ok: boolean; // safe to treat as a valid badge (still compare the face!)
  level: 'phone' | 'card' | null; // phone = live code checked; card = printed/copied, lower trust
  cred: Credential | null;
  company: { name: string; fingerprint: string; trusted: boolean } | null;
  problems: string[]; // plain-language reasons it failed
  warnings: string[]; // things the checker should know
};

function inWindow(win: Window, nowMs: number): boolean {
  const d = new Date(nowMs);
  if (!win.days.includes(d.getDay())) return false;
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return win.from <= win.to ? hm >= win.from && hm <= win.to : hm >= win.from || hm <= win.to; // overnight shifts
}

export async function checkCode(text: string, opts: { trustedCompanyKeys: string[]; turnedOff?: TurnedOffList | null; nowMs?: number }): Promise<Check> {
  const now = opts.nowMs ?? Date.now();
  const res: Check = { ok: false, level: null, cred: null, company: null, problems: [], warnings: [] };
  const parts = text.trim().split('.');
  if (parts[0] !== BADGE.prefix || (parts.length !== 3 && parts.length !== 5)) {
    res.problems.push('This is not a STEARSafe badge.');
    return res;
  }
  const [pfx, body, csig, stepText, hsig] = parts;
  let cred: Credential;
  try { cred = JSON.parse(fromUtf8(unb64u(body))) as Credential; } catch { res.problems.push('The badge code is damaged. Ask them to show it again.'); return res; }
  if (cred?.v !== 1 || typeof cred.ck !== 'string') { res.problems.push('This badge version is not supported. Update the app.'); return res; }
  res.cred = cred;
  const trusted = opts.trustedCompanyKeys.includes(cred.ck);
  res.company = { name: cred.cn, fingerprint: await fingerprint(cred.ck), trusted };

  if (!(await verify(cred.ck, `${pfx}.${body}`, csig))) {
    res.problems.push('The badge was changed or forged: the company signature does not match.');
    return res;
  }
  if (now < cred.iat - 5 * 60_000) res.problems.push('This badge is not valid yet.');
  if (now > cred.exp) res.problems.push(`This badge expired on ${new Date(cred.exp).toLocaleString()}.`);
  if (cred.win && !inWindow(cred.win, now)) res.problems.push('This temporary badge is not valid at this day or time.');

  if (parts.length === 5) {
    const step = Number(stepText);
    if (!cred.hk) res.problems.push('This badge was made for a printed card, not a phone.');
    else if (!Number.isInteger(step) || Math.abs(step - timeStep(now)) > BADGE.stepSlack) res.problems.push('The changing code is old — this may be a screenshot. Ask them to show the live badge.');
    else if (!(await verify(cred.hk, `${pfx}.${body}.${csig}|${step}`, hsig))) res.problems.push('The changing code is not from the phone this badge was given to.');
    else res.level = 'phone';
  } else {
    res.level = 'card';
    res.warnings.push(cred.hk
      ? 'This is a copy of a phone badge without its live code. Ask them to open their badge on their phone.'
      : 'Printed card: it can be copied. Compare their face with the photo carefully.');
    if (cred.hk) res.problems.push('Phone badges must be shown live on the phone.');
  }

  if (opts.turnedOff && opts.turnedOff.ck === cred.ck) {
    if (opts.turnedOff.off.includes(cred.id)) res.problems.push('The company has TURNED OFF this badge.');
    else if (now - opts.turnedOff.at > BADGE.listMaxAgeMs) res.warnings.push('The company’s turned-off list is more than a week old.');
  } else if (cred.rl) {
    res.warnings.push('Could not check the company’s turned-off list (offline?). The badge may have been turned off recently.');
  }
  if (!trusted) res.warnings.push(`You have not added ${cred.cn} as a trusted company on this phone. Confirm the code ${res.company.fingerprint} with the company before relying on it.`);

  res.ok = res.problems.length === 0;
  return res;
}

// ---------- turned-off list (company device signs; published on the company's own site) ----------
export async function signTurnedOffList(companyKey: KeyPairJwk, off: string[], nowMs = Date.now()): Promise<string> {
  const list: TurnedOffList = { ck: companyKey.publicRaw, at: nowMs, off: [...new Set(off)].sort() };
  const body = b64u(utf8(JSON.stringify(list)));
  return `${BADGE.listPrefix}.${body}.${await sign(companyKey.privateJwk, `${BADGE.listPrefix}.${body}`)}`;
}
export async function readTurnedOffList(text: string, expectedCompanyKey: string): Promise<TurnedOffList | null> {
  const [pfx, body, sig] = text.trim().split('.');
  if (pfx !== BADGE.listPrefix || !body || !sig) return null;
  try {
    const list = JSON.parse(fromUtf8(unb64u(body))) as TurnedOffList;
    if (list.ck !== expectedCompanyKey) return null;
    if (!(await verify(list.ck, `${pfx}.${body}`, sig))) return null;
    return list;
  } catch { return null; }
}

// ---------- enrolling a worker phone ----------
export const holderCode = (publicRaw: string) => `${BADGE.holderPrefix}.${publicRaw}`;
export function readHolderCode(text: string): string | null {
  const [p, k] = text.trim().split('.');
  return p === BADGE.holderPrefix && k && k.length >= 80 && k.length <= 100 ? k : null;
}
