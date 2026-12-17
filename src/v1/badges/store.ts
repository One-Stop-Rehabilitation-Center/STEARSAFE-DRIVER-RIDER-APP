// Badge data lives ONLY on this device (localStorage). STEARSafe servers never receive any of it.
import type { KeyPairJwk, BadgeKind, Window } from '../../../shared/badges/badge';

export type HeldBadge = { badge: string; photo?: string; addedAtMs: number };
export type Worker = {
  id: string; name: string; role: string; kind: BadgeKind; photo?: string;
  holderKey?: string; issuedAtMs: number; expMs: number; win?: Window; off: boolean; badge: string;
};
export type Company = { name: string; key: KeyPairJwk; listUrl?: string; workers: Worker[] };
export type Trusted = { ck: string; name: string; fingerprint: string };

const K = { holder: 'stearsafe.badge.holder.v1', held: 'stearsafe.badge.held.v1', company: 'stearsafe.badge.company.v1', trusted: 'stearsafe.badge.trusted.v1' };
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or private mode */ } };

export const store = {
  holder: () => read<KeyPairJwk | null>(K.holder, null),
  setHolder: (k: KeyPairJwk) => write(K.holder, k),
  held: () => read<HeldBadge[]>(K.held, []),
  setHeld: (b: HeldBadge[]) => write(K.held, b),
  company: () => read<Company | null>(K.company, null),
  setCompany: (c: Company | null) => (c ? write(K.company, c) : localStorage.removeItem(K.company)),
  trusted: () => read<Trusted[]>(K.trusted, []),
  setTrusted: (t: Trusted[]) => write(K.trusted, t),
};

// ---- Encrypted backup of the company's badge office, to the company's own storage ----
const enc = new TextEncoder();
async function keyFrom(pass: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310_000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const unb64 = (s: string) => { const b = atob(s); const o = new Uint8Array(new ArrayBuffer(b.length)); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };

export async function backupCompany(c: Company, pass: string): Promise<Blob> {
  if (pass.length < 10) throw new Error('Use a backup password of at least 10 characters.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(pass, salt), enc.encode(JSON.stringify(c))));
  return new Blob([JSON.stringify({ stearsafeBadgeBackup: 1, salt: b64(salt), iv: b64(iv), data: b64(data) })], { type: 'application/json' });
}
export async function restoreCompany(text: string, pass: string): Promise<Company> {
  const f = JSON.parse(text) as { stearsafeBadgeBackup?: number; salt: string; iv: string; data: string };
  if (f.stearsafeBadgeBackup !== 1) throw new Error('This is not a STEARSafe badge backup file.');
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, await keyFrom(pass, unb64(f.salt)), unb64(f.data));
    return JSON.parse(new TextDecoder().decode(plain)) as Company;
  } catch { throw new Error('Wrong backup password, or the file is damaged.'); }
}

/** Shrink a photo to a small square JPEG so it fits in a badge link. */
export async function smallPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const side = Math.min(img.width, img.height);
    const c = document.createElement('canvas'); c.width = c.height = 160;
    c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 160, 160);
    return c.toDataURL('image/jpeg', 0.72);
  } finally { URL.revokeObjectURL(url); }
}
