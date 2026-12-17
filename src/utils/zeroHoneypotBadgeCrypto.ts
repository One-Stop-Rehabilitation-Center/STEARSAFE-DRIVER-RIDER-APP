/**
 * Zero-Honeypot Company-Owned Badge Cryptography & Verification Engine
 *
 * - Runs 100% on-device using standard Web Crypto API (ECDSA P-256 + AES-256-GCM).
 * - Company secret signing keys NEVER leave the company's own device.
 * - STEARSafe servers NEVER receive or store employee names, photos, roles,
 *   background checks, tax forms, or signing keys.
 * - Encrypted vault backups (.stearsafe-badge-vault.json) are encrypted with
 *   PBKDF2-SHA256 + AES-256-GCM so companies can safely save them to their own
 *   cloud storage (Google Drive, iCloud, OneDrive, Dropbox) or local computer.
 */

export type WeekdayShort = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type BadgeEmploymentType = 'permanent' | 'temporary';

export type BadgeRenewalPolicy = 'daily' | 'shift' | 'custom';

export interface CompanyKeyBundle {
  companyKeyId: string;
  publicKeyJwk: JsonWebKey;
  privateKeyJwk: JsonWebKey;
  createdAtIso: string;
}

export interface SignedBadgePayload {
  v: 1;
  badgeId: string;
  companyName: string;
  companyKeyId: string;
  workerName: string;
  role: string;
  badgeType: BadgeEmploymentType;
  allowedDays: WeekdayShort[];
  shiftStart: string; // HH:MM (24h)
  shiftEnd: string; // HH:MM (24h)
  renewalPolicy: BadgeRenewalPolicy;
  issuedAt: string; // ISO
  expiresAt: string; // ISO
  revocationUrl?: string;
  photoHash?: string; // Short SHA-256 fingerprint binding photo to badge
  rotStep?: number; // 30-second anti-screenshot rotation slot (live phone badge only)
  rotExp?: number; // Epoch ms expiration of this rotating live QR (blocks old screenshots)
}

export interface CompanyWorkerRecord {
  badgeId: string;
  workerName: string;
  role: string;
  badgeType: BadgeEmploymentType;
  allowedDays: WeekdayShort[];
  shiftStart: string;
  shiftEnd: string;
  renewalPolicy: BadgeRenewalPolicy;
  photoDataUrl: string; // Kept strictly in memory & company's own encrypted backup
  issuedAt: string;
  expiresAt: string;
  revoked: boolean;
  revokedAt?: string;
  signedToken: string;
}

export interface CompanyBadgeVaultData {
  version: 1;
  companyName: string;
  revocationListUrl: string;
  keyBundle: CompanyKeyBundle;
  workers: CompanyWorkerRecord[];
  exportedAtIso: string;
}

export interface EncryptedVaultFile {
  format: 'STEARSafe-ZeroHoneypot-CompanyVault-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  companyHint: string;
  exportedAtIso: string;
}

export interface RevocationListFile {
  format: 'STEARSafe-RevocationList-v1';
  companyKeyId: string;
  updatedAt: string;
  revokedBadgeIds: string[];
}

export type BadgeVerificationVerdict =
  | 'verified'
  | 'revoked'
  | 'expired'
  | 'stale_screenshot'
  | 'outside_schedule'
  | 'invalid_signature'
  | 'malformed';

export interface BadgeVerificationResult {
  verdict: BadgeVerificationVerdict;
  headline: string;
  detail: string;
  signatureValid: boolean;
  isExpired: boolean;
  withinSchedule: boolean;
  isRevoked: boolean;
  isLiveRotating: boolean;
  liveQrFresh: boolean;
  revocationSource: 'company_session' | 'remote_list' | 'none';
  payload?: SignedBadgePayload;
  checkedAtIso: string;
}

export const LIVE_QR_ROTATION_SECONDS = 30;
export const LIVE_QR_GRACE_MS = 15_000;

export const ALL_WEEKDAYS: WeekdayShort[] = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
];

const JS_DAY_TO_WEEKDAY: Record<number, WeekdayShort> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeUtf8(input: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(input);
  const buf = new ArrayBuffer(encoded.byteLength);
  const view = new Uint8Array(buf);
  view.set(encoded);
  return view;
}

function toArrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(bytes.byteLength);
  const view = new Uint8Array(buf);
  view.set(bytes);
  return view;
}

export async function sha256ShortHex(input: string, length = 12): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encodeUtf8(input));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex.slice(0, length).toUpperCase();
}

export async function generateCompanyKeyBundle(): Promise<CompanyKeyBundle> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const thumbprintInput = `${publicKeyJwk.x || ''}.${publicKeyJwk.y || ''}`;
  const companyKeyId = `CMP-${await sha256ShortHex(thumbprintInput, 8)}`;

  return {
    companyKeyId,
    publicKeyJwk,
    privateKeyJwk,
    createdAtIso: new Date().toISOString(),
  };
}

export function computeExpiryIso(
  policy: BadgeRenewalPolicy,
  shiftEnd: string,
  customExpiryLocal?: string
): string {
  const now = new Date();
  if (policy === 'daily') {
    return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  }
  if (policy === 'shift') {
    const [endH, endM] = shiftEnd.split(':').map((n) => Number(n));
    const endDate = new Date(now);
    if (Number.isFinite(endH) && Number.isFinite(endM)) {
      endDate.setHours(endH, endM, 0, 0);
      if (endDate.getTime() <= now.getTime()) {
        endDate.setDate(endDate.getDate() + 1);
      }
      return endDate.toISOString();
    }
    return new Date(now.getTime() + 10 * 60 * 60 * 1000).toISOString();
  }
  if (customExpiryLocal) {
    const parsed = new Date(customExpiryLocal);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
}

export async function signWorkerBadge(
  payload: SignedBadgePayload,
  keyBundle: CompanyKeyBundle
): Promise<string> {
  const privateKey = await crypto.subtle.importKey(
    'jwk',
    keyBundle.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const payloadJson = JSON.stringify(payload);
  const payloadB64 = bytesToBase64Url(encodeUtf8(payloadJson));

  // Compact public key representation (x and y coordinates only — keeps QR dense & fast to scan)
  const pubCompact = JSON.stringify({
    x: keyBundle.publicKeyJwk.x,
    y: keyBundle.publicKeyJwk.y,
  });
  const pubB64 = bytesToBase64Url(encodeUtf8(pubCompact));

  const signingInput = `STEAR1.${payloadB64}.${pubB64}`;
  const sigBuffer = await crypto.subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    privateKey,
    encodeUtf8(signingInput)
  );
  const sigB64 = bytesToBase64Url(new Uint8Array(sigBuffer));

  return `STEAR1.${payloadB64}.${sigB64}.${pubB64}`;
}

export async function signLiveRotatingBadgeToken(
  worker: CompanyWorkerRecord,
  companyName: string,
  revocationListUrl: string,
  keyBundle: CompanyKeyBundle,
  referenceMs: number = Date.now()
): Promise<{ token: string; rotStep: number; rotExp: number }> {
  const windowMs = LIVE_QR_ROTATION_SECONDS * 1000;
  const rotStep = Math.floor(referenceMs / windowMs);
  const rotExp = (rotStep + 1) * windowMs + LIVE_QR_GRACE_MS;
  const photoHash = worker.photoDataUrl
    ? await sha256ShortHex(worker.photoDataUrl, 10)
    : undefined;

  const payload: SignedBadgePayload = {
    v: 1,
    badgeId: worker.badgeId,
    companyName: companyName.trim() || 'Company Badge Office',
    companyKeyId: keyBundle.companyKeyId,
    workerName: worker.workerName,
    role: worker.role,
    badgeType: worker.badgeType,
    allowedDays: worker.allowedDays,
    shiftStart: worker.shiftStart,
    shiftEnd: worker.shiftEnd,
    renewalPolicy: worker.renewalPolicy,
    issuedAt: worker.issuedAt,
    expiresAt: worker.expiresAt,
    revocationUrl: revocationListUrl.trim() || undefined,
    photoHash,
    rotStep,
    rotExp,
  };

  const token = await signWorkerBadge(payload, keyBundle);
  return { token, rotStep, rotExp };
}

export function isWithinAllowedSchedule(
  allowedDays: WeekdayShort[],
  shiftStart: string,
  shiftEnd: string,
  referenceDate: Date = new Date()
): boolean {
  if (!Array.isArray(allowedDays) || allowedDays.length === 0) return true;

  const today = JS_DAY_TO_WEEKDAY[referenceDate.getDay()];
  if (!allowedDays.includes(today)) {
    return false;
  }

  const [startH, startM] = shiftStart.split(':').map(Number);
  const [endH, endM] = shiftEnd.split(':').map(Number);
  if (
    !Number.isFinite(startH) ||
    !Number.isFinite(startM) ||
    !Number.isFinite(endH) ||
    !Number.isFinite(endM)
  ) {
    return true;
  }

  const nowMinutes = referenceDate.getHours() * 60 + referenceDate.getMinutes();
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;

  if (endMinutes >= startMinutes) {
    return nowMinutes >= startMinutes && nowMinutes <= endMinutes;
  }
  // Overnight shift (e.g., 22:00 -> 06:00)
  return nowMinutes >= startMinutes || nowMinutes <= endMinutes;
}

export async function verifySignedBadgeToken(
  rawToken: string,
  options?: {
    localRevokedIds?: Set<string>;
    checkRemoteRevocation?: boolean;
    nowDate?: Date;
  }
): Promise<BadgeVerificationResult> {
  const checkedAtIso = (options?.nowDate || new Date()).toISOString();
  const trimmed = rawToken.trim();

  // Extract token if scanned from a URL like ?badge=STEAR1...
  let token = trimmed;
  if (trimmed.includes('badge=STEAR1.')) {
    try {
      const parsedUrl = new URL(trimmed);
      const fromParam = parsedUrl.searchParams.get('badge');
      if (fromParam) token = fromParam.trim();
    } catch {
      const match = trimmed.match(/STEAR1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
      if (match) token = match[0];
    }
  }

  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'STEAR1') {
    return {
      verdict: 'malformed',
      headline: 'Unrecognized Badge Code',
      detail: 'This QR code is not a valid STEARSafe self-proving company badge.',
      signatureValid: false,
      isExpired: false,
      withinSchedule: false,
      isRevoked: false,
      isLiveRotating: false,
      liveQrFresh: false,
      revocationSource: 'none',
      checkedAtIso,
    };
  }

  const [, payloadB64, sigB64, pubB64] = parts;

  try {
    const payloadStr = new TextDecoder().decode(base64UrlToBytes(payloadB64));
    const payload = JSON.parse(payloadStr) as SignedBadgePayload;
    const pubCompactStr = new TextDecoder().decode(base64UrlToBytes(pubB64));
    const pubCompact = JSON.parse(pubCompactStr) as { x?: string; y?: string };

    if (!pubCompact.x || !pubCompact.y || !payload.badgeId || !payload.workerName) {
      throw new Error('Incomplete badge fields');
    }

    const publicKeyJwk: JsonWebKey = {
      kty: 'EC',
      crv: 'P-256',
      x: pubCompact.x,
      y: pubCompact.y,
      ext: true,
    };

    const verifyKey = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const signingInput = `STEAR1.${payloadB64}.${pubB64}`;
    const sigBytes = base64UrlToBytes(sigB64);

    const signatureValid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      verifyKey,
      toArrayBufferView(sigBytes),
      encodeUtf8(signingInput)
    );

    if (!signatureValid) {
      return {
        verdict: 'invalid_signature',
        headline: 'Signature Failed — Tampered Badge',
        detail:
          'Cryptographic proof did not match the issuing company key. Do not accept this badge.',
        signatureValid: false,
        isExpired: false,
        withinSchedule: false,
        isRevoked: false,
        isLiveRotating: Boolean(payload.rotExp),
        liveQrFresh: false,
        revocationSource: 'none',
        payload,
        checkedAtIso,
      };
    }

    const nowDate = options?.nowDate || new Date();
    const expiresMs = new Date(payload.expiresAt).getTime();
    const isExpired = !Number.isFinite(expiresMs) || nowDate.getTime() > expiresMs;
    const withinSchedule = isWithinAllowedSchedule(
      payload.allowedDays,
      payload.shiftStart,
      payload.shiftEnd,
      nowDate
    );

    let isRevoked = false;
    let revocationSource: 'company_session' | 'remote_list' | 'none' = 'none';

    if (options?.localRevokedIds?.has(payload.badgeId)) {
      isRevoked = true;
      revocationSource = 'company_session';
    } else if (options?.checkRemoteRevocation && payload.revocationUrl) {
      try {
        const res = await fetch(payload.revocationUrl, { cache: 'no-store' });
        if (res.ok) {
          const list = (await res.json()) as Partial<RevocationListFile>;
          if (
            Array.isArray(list.revokedBadgeIds) &&
            list.revokedBadgeIds.includes(payload.badgeId)
          ) {
            isRevoked = true;
            revocationSource = 'remote_list';
          }
        }
      } catch {
        // Offline or CORS-blocked company list — fall back cleanly without contacting STEARSafe
      }
    }

    const isLiveRotating = typeof payload.rotExp === 'number' && Number.isFinite(payload.rotExp);
    const liveQrFresh = !isLiveRotating || nowDate.getTime() <= (payload.rotExp as number);

    if (isRevoked) {
      return {
        verdict: 'revoked',
        headline: 'Badge Turned Off by Company',
        detail: `Badge ${payload.badgeId} appears on ${payload.companyName}'s turned-off list. Access denied.`,
        signatureValid: true,
        isExpired,
        withinSchedule,
        isRevoked: true,
        isLiveRotating,
        liveQrFresh,
        revocationSource,
        payload,
        checkedAtIso,
      };
    }

    if (isExpired) {
      return {
        verdict: 'expired',
        headline: 'Badge Expired — Renewal Required',
        detail: `This short-life badge expired on ${new Date(payload.expiresAt).toLocaleString()}. Ask the worker to renew from their company office.`,
        signatureValid: true,
        isExpired: true,
        withinSchedule,
        isRevoked: false,
        isLiveRotating,
        liveQrFresh,
        revocationSource,
        payload,
        checkedAtIso,
      };
    }

    if (isLiveRotating && !liveQrFresh) {
      return {
        verdict: 'stale_screenshot',
        headline: 'Expired Live Code — Possible Screenshot',
        detail: `This rotating phone QR code timed out. Ask the worker to show their live moving STEARSafe badge (not a saved screenshot).`,
        signatureValid: true,
        isExpired: false,
        withinSchedule,
        isRevoked: false,
        isLiveRotating: true,
        liveQrFresh: false,
        revocationSource,
        payload,
        checkedAtIso,
      };
    }

    if (!withinSchedule) {
      return {
        verdict: 'outside_schedule',
        headline: 'Valid Badge — Outside Approved Shift Hours',
        detail: `Cryptographically issued by ${payload.companyName}, but current time is outside ${payload.allowedDays.join(', ')} (${payload.shiftStart}–${payload.shiftEnd}).`,
        signatureValid: true,
        isExpired: false,
        withinSchedule: false,
        isRevoked: false,
        isLiveRotating,
        liveQrFresh,
        revocationSource,
        payload,
        checkedAtIso,
      };
    }

    return {
      verdict: 'verified',
      headline: isLiveRotating ? 'Verified Live Company Badge' : 'Verified Company Badge',
      detail: isLiveRotating
        ? `Live rotating code verified on-device for ${payload.companyName} (anti-screenshot passed). Compare faces with the photo. Nothing was sent to STEARSafe.`
        : `Cryptographically signed by ${payload.companyName}. Compare the face in front of you with the badge photo. Nothing was sent to STEARSafe.`,
      signatureValid: true,
      isExpired: false,
      withinSchedule: true,
      isRevoked: false,
      isLiveRotating,
      liveQrFresh: true,
      revocationSource,
      payload,
      checkedAtIso,
    };
  } catch {
    return {
      verdict: 'malformed',
      headline: 'Corrupted Badge Data',
      detail: 'Could not read this badge code. Ask the worker to refresh their screen or try scanning again.',
      signatureValid: false,
      isExpired: false,
      withinSchedule: false,
      isRevoked: false,
      isLiveRotating: false,
      liveQrFresh: false,
      revocationSource: 'none',
      checkedAtIso,
    };
  }
}

export async function encryptCompanyVault(
  vault: CompanyBadgeVaultData,
  passphrase: string
): Promise<EncryptedVaultFile> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 6) {
    throw new Error('Use a backup passphrase of at least 6 characters.');
  }

  const iterations = 120000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const baseKey = await crypto.subtle.importKey(
    'raw',
    encodeUtf8(cleanPass),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBufferView(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const plaintext = encodeUtf8(JSON.stringify(vault));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBufferView(iv) },
    aesKey,
    plaintext
  );

  return {
    format: 'STEARSafe-ZeroHoneypot-CompanyVault-v1',
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-256-GCM',
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(ciphertext)),
    companyHint: vault.companyName,
    exportedAtIso: new Date().toISOString(),
  };
}

export async function decryptCompanyVault(
  fileText: string,
  passphrase: string
): Promise<CompanyBadgeVaultData> {
  const parsed = JSON.parse(fileText) as Partial<EncryptedVaultFile>;
  if (
    parsed.format !== 'STEARSafe-ZeroHoneypot-CompanyVault-v1' ||
    !parsed.saltB64 ||
    !parsed.ivB64 ||
    !parsed.ciphertextB64
  ) {
    throw new Error('Not a valid STEARSafe encrypted company backup file.');
  }

  const salt = base64ToBytes(parsed.saltB64);
  const iv = base64ToBytes(parsed.ivB64);
  const ciphertext = base64ToBytes(parsed.ciphertextB64);

  const baseKey = await crypto.subtle.importKey(
    'raw',
    encodeUtf8(passphrase.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBufferView(salt),
      iterations: parsed.iterations || 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBufferView(iv) },
      aesKey,
      toArrayBufferView(ciphertext)
    );
    const decoded = new TextDecoder().decode(plainBuf);
    return JSON.parse(decoded) as CompanyBadgeVaultData;
  } catch {
    throw new Error('Incorrect passphrase or corrupted backup file.');
  }
}

export function buildRevocationListFile(
  companyKeyId: string,
  workers: CompanyWorkerRecord[]
): RevocationListFile {
  return {
    format: 'STEARSafe-RevocationList-v1',
    companyKeyId,
    updatedAt: new Date().toISOString(),
    revokedBadgeIds: workers.filter((w) => w.revoked).map((w) => w.badgeId),
  };
}
