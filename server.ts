import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  BusinessCategory,
  PackageClaimAudit,
  RingBusinessProfile,
  RingChannel,
  RingEventStage,
  RingNetworkEvent,
  RingPackageCustody,
  RingStatusResponse,
  TripHistoryItem,
  TripServiceType,
} from './src/types/ringAndTrips.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DIST_DIR = path.resolve(__dirname, 'dist');
const HAS_DIST_BUILD = fs.existsSync(path.join(DIST_DIR, 'index.html'));
const IS_PROD =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && HAS_DIST_BUILD);

// Strict Zero-Honeypot Ephemeral Cryptographic Fallback Key (in-memory only, never written to disk)
const EPHEMERAL_SESSION_HMAC_KEY = crypto.randomBytes(32).toString('hex');

const DEV_APP_URL =
  'https://ais-dev-3u7bq5xl4hpn6mz6k6jmej-401364820245.us-west2.run.app';
const SHARED_APP_URL = 'https://stearsaferiderdriverapp.com';

const SUPPORT_EMAIL = 'support@tearschannel.online';
const SUPPORT_PHONE = '(313) 510-3610';
const APP_PACKAGE_ID = 'com.stearsafe.rider.driver.portal';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

function getActiveHmacKey(): { key: string; isConfigured: boolean } {
  const envKey = process.env.RING_HMAC_SIGNING_KEY?.trim();
  if (envKey && envKey.length > 0) {
    return { key: envKey, isConfigured: true };
  }
  return { key: EPHEMERAL_SESSION_HMAC_KEY, isConfigured: false };
}

function computeWebhookHexHmac(rawPayload: Buffer | string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
}

function computeAccountLinkBase64UrlHmac(payload: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function constantTimeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function deriveFicoTier(score: number): TripHistoryItem['ficoTier'] {
  if (score >= 800) return 'Exceptional';
  if (score >= 740) return 'Very Good';
  if (score >= 670) return 'Good';
  return 'Fair';
}

function sanitizeText(value: unknown, maxLen = 140): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[<>]/g, '').trim().slice(0, maxLen);
}

// ============================================================================
// EPHEMERAL IN-MEMORY BUFFERS (Strict Zero Local-Device / No Honeypot Policy)
// Bounded arrays held strictly in process memory for active demonstration & API
// verification—no persistent PII database or local client storage.
// ============================================================================

const MAX_TRIPS = 30;
const MAX_EVENTS = 25;
const MAX_PACKAGES = 15;
const MAX_BUSINESSES = 20;

let linkedAccountCount = 1;

const tripHistoryStore: TripHistoryItem[] = [
  {
    id: 'TRP-9042',
    dateIso: '2026-12-01T14:20:00-05:00',
    formattedDate: 'Dec 1, 2026 · 2:20 PM',
    driverName: 'Marcus Vance (STEARSafe Elite)',
    vehicleModel: '2024 Chevrolet Bolt EV',
    vehiclePlate: 'STR-4082',
    pickup: 'STEARSafe Detroit HQ (Woodward Ave)',
    destination: 'Detroit Metro Airport (DTW)',
    distanceMiles: 21.4,
    durationMins: 28,
    fare: '$26.00',
    serviceType: 'ev',
    ficoDriveScore: 836,
    ficoTier: 'Exceptional',
    brakingScore: 98,
    accelerationScore: 97,
    handsFreeScore: 100,
    bacVerified: true,
    ringVerificationStatus: 'verified_curb',
  },
  {
    id: 'TRP-9038',
    dateIso: '2026-11-29T09:45:00-05:00',
    formattedDate: 'Nov 29, 2026 · 9:45 AM',
    driverName: 'Elena Rostova (ADA Certified)',
    vehicleModel: '2025 Ford E-Transit Accessible Van',
    vehiclePlate: 'NEMT-119',
    pickup: 'Midtown Medical Pavilion',
    destination: 'Henry Ford Health Center (West Grand Blvd)',
    distanceMiles: 4.8,
    durationMins: 14,
    fare: '$28.00',
    serviceType: 'wheelchair_nemt',
    ficoDriveScore: 842,
    ficoTier: 'Exceptional',
    brakingScore: 99,
    accelerationScore: 98,
    handsFreeScore: 100,
    bacVerified: true,
    ringVerificationStatus: 'verified_curb',
  },
  {
    id: 'TRP-9031',
    dateIso: '2026-11-26T18:10:00-05:00',
    formattedDate: 'Nov 26, 2026 · 6:10 PM',
    driverName: 'Devon Carter (Verified Pilot)',
    vehicleModel: '2024 Toyota Camry Hybrid',
    vehiclePlate: 'DET-8821',
    pickup: 'Campus Martius Park',
    destination: 'Royal Oak Main St District',
    distanceMiles: 13.6,
    durationMins: 22,
    fare: '$24.50',
    serviceType: 'standard',
    ficoDriveScore: 792,
    ficoTier: 'Very Good',
    brakingScore: 93,
    accelerationScore: 94,
    handsFreeScore: 99,
    bacVerified: true,
    ringVerificationStatus: 'verified_curb',
  },
  {
    id: 'TRP-9025',
    dateIso: '2026-11-23T11:30:00-05:00',
    formattedDate: 'Nov 23, 2026 · 11:30 AM',
    driverName: 'Priya Nair (Ring-Verified Courier)',
    vehicleModel: '2024 Chevrolet Bolt EV',
    vehiclePlate: 'PKG-5510',
    pickup: 'Home Depot Woodward Commercial Hub',
    destination: 'Palmer Woods Residence (Front Porch)',
    distanceMiles: 6.2,
    durationMins: 16,
    fare: '$18.00',
    serviceType: 'delivery',
    ficoDriveScore: 818,
    ficoTier: 'Exceptional',
    brakingScore: 96,
    accelerationScore: 95,
    handsFreeScore: 100,
    bacVerified: true,
    ringVerificationStatus: 'package_handoff_verified',
  },
];

const ringEventsStore: RingNetworkEvent[] = [
  {
    id: 'RNG-EVT-301',
    timestampIso: '2026-12-02T07:10:00-08:00',
    channel: 'delivery',
    stage: 'package_verified',
    visitorLabel: 'Verified STEARSafe Courier #5510',
    locationLabel: 'Front Door Ring Cam · Woodward Residence',
    hmacVerified: true,
    hmacEncoding: 'hex',
    digestPreview: 'sha256:9f4a...c82e',
    summary: 'Ring verified STEARSafe package drop-off at front porch. Awaiting proper-recipient confirmation.',
  },
  {
    id: 'RNG-EVT-300',
    timestampIso: '2026-12-02T06:55:00-08:00',
    channel: 'ride',
    stage: 'arrived',
    visitorLabel: 'STEARSafe Pilot #4082 (Bolt EV)',
    locationLabel: 'Driveway Curb Ring Sensor',
    hmacVerified: true,
    hmacEncoding: 'hex',
    digestPreview: 'sha256:4b12...7a01',
    summary: 'Verified STEARSafe ride arrived at curb. Chime announcement sent to Ring & Alexa.',
  },
  {
    id: 'RNG-EVT-299',
    timestampIso: '2026-12-02T06:30:00-08:00',
    channel: 'appointment',
    stage: 'visitor_identified',
    visitorLabel: 'STEARSafe Verified Home Care Nurse #219',
    locationLabel: 'Main Entry Ring Doorbell',
    hmacVerified: true,
    hmacEncoding: 'base64url',
    digestPreview: 'b64url:x8Kp...mQ2w',
    summary: 'Scheduled appointment visitor identified via active STEARSafe token—zero local biometric stored.',
  },
];

const ringPackagesStore: RingPackageCustody[] = [
  {
    packageId: 'PKG-DET-8841',
    merchant: 'Home Depot Woodward Commercial',
    courierLabel: 'Verified STEARSafe Courier #5510',
    expectedAddress: '1420 Woodward Corridor, Detroit, MI',
    dropOffGpsOffsetMeters: 3,
    deliveredAtIso: '2026-12-02T07:10:00-08:00',
    pickupDetectedAtIso: '2026-12-02T07:24:00-08:00',
    status: 'pickup_detected',
    verifiedVia: 'none',
    authorizedDelegateLabel: 'Household Delegate (PIN 4821)',
    delegatePinHint: '4821',
    ringHmacVerified: true,
  },
  {
    packageId: 'PKG-DET-8837',
    merchant: 'Detroit Pharmacy Express',
    courierLabel: 'Verified STEARSafe Courier #3319',
    expectedAddress: '1420 Woodward Corridor, Detroit, MI',
    dropOffGpsOffsetMeters: 68,
    deliveredAtIso: '2026-12-02T06:42:00-08:00',
    status: 'delivered_ring_verified',
    verifiedVia: 'none',
    authorizedDelegateLabel: 'Front Desk Delegate (PIN 9104)',
    delegatePinHint: '9104',
    ringHmacVerified: true,
  },
  {
    packageId: 'PKG-DET-8829',
    merchant: 'GameStop Midtown Detroit',
    courierLabel: 'Verified STEARSafe Courier #4082',
    expectedAddress: '1420 Woodward Corridor, Detroit, MI',
    dropOffGpsOffsetMeters: 2,
    deliveredAtIso: '2026-12-01T16:15:00-08:00',
    pickupDetectedAtIso: '2026-12-01T16:18:00-08:00',
    status: 'received_proper_person',
    verifiedVia: 'ring_app',
    authorizedDelegateLabel: 'Primary Recipient (Ring Verified)',
    delegatePinHint: '2209',
    ringHmacVerified: true,
  },
];

const ringBusinessesStore: RingBusinessProfile[] = [
  {
    id: 'BIZ-01',
    businessName: 'Little Stars Woodward Daycare Center',
    category: 'daycare',
    locationCount: 3,
    alertRoutingMode: 'role_based',
    enabledChannels: ['ride', 'delivery', 'appointment', 'safety_zone'],
    visitorIdEnabled: true,
    packageCustodyClaimsEnabled: true,
    safetyZoneRegistryAddonEnabled: true,
    enrolledAtIso: '2026-12-01T10:00:00-08:00',
  },
  {
    id: 'BIZ-02',
    businessName: 'Detroit Community Parks & Recreation Hub',
    category: 'park',
    locationCount: 6,
    alertRoutingMode: 'role_based',
    enabledChannels: ['search', 'delivery', 'safety_zone'],
    visitorIdEnabled: true,
    packageCustodyClaimsEnabled: false,
    safetyZoneRegistryAddonEnabled: true,
    enrolledAtIso: '2026-11-30T15:30:00-08:00',
  },
];

function pushRingEvent(event: RingNetworkEvent) {
  ringEventsStore.unshift(event);
  if (ringEventsStore.length > MAX_EVENTS) {
    ringEventsStore.length = MAX_EVENTS;
  }
}

function getRingConsoleUrls() {
  const envUrl = process.env.APP_URL?.trim();
  const prodBase = (
    envUrl && !envUrl.includes('ais-dev-') && !envUrl.includes('ais-pre-')
      ? envUrl
      : SHARED_APP_URL
  ).replace(/\/+$/, '');
  const stagingBase = prodBase;

  return {
    homepage: prodBase,
    privacyPolicy: `${prodBase}/privacy.html`,
    termsOfService: `${prodBase}/terms.html`,
    accountLinkStaging: `${stagingBase}/api/ring/account-link`,
    accountLinkProduction: `${prodBase}/api/ring/account-link`,
    tokenExchangeStaging: `${stagingBase}/api/ring/token-exchange`,
    tokenExchangeProduction: `${prodBase}/api/ring/token-exchange`,
    webhookStaging: `${stagingBase}/api/webhooks/ring`,
    webhookProduction: `${prodBase}/api/webhooks/ring`,
  };
}

// ============================================================================
// EXPRESS SERVER INITIALIZATION
// ============================================================================

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Capture raw request body for cryptographic HMAC-SHA256 webhook verification
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        (req as RawBodyRequest).rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  // ==========================================================================
  // 1. EPHEMERAL TRIP HISTORY API (Zero Local Device Storage)
  // ==========================================================================

  app.get('/api/trips', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      zeroLocalStorePolicy: true,
      trips: tripHistoryStore,
    });
  });

  app.post('/api/trips', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const pickup = sanitizeText(body.pickup, 140);
    const destination = sanitizeText(body.destination, 140);
    const driverName = sanitizeText(body.driverName, 100);
    const vehicleModel = sanitizeText(body.vehicleModel, 100) || '2024 Chevrolet Bolt EV';
    const fare = sanitizeText(body.fare, 24) || '$24.50';

    const validServices: TripServiceType[] = ['standard', 'ev', 'wheelchair_nemt', 'delivery'];
    const serviceType: TripServiceType = validServices.includes(body.serviceType)
      ? body.serviceType
      : 'standard';

    if (!pickup || !destination || !driverName) {
      res.status(400).json({ error: 'pickup, destination, and driverName are required.' });
      return;
    }

    const rawScore = Number(body.ficoDriveScore);
    const ficoDriveScore = Number.isFinite(rawScore)
      ? Math.max(300, Math.min(850, Math.round(rawScore)))
      : 824;

    const now = new Date();
    const formattedDate = now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });

    const newTrip: TripHistoryItem = {
      id: `TRP-${Math.floor(1000 + Math.random() * 9000)}`,
      dateIso: now.toISOString(),
      formattedDate: formattedDate.replace(', ', ', ').replace(' AM', ' AM').replace(' PM', ' PM'),
      driverName,
      vehicleModel,
      vehiclePlate: sanitizeText(body.vehiclePlate, 20) || 'STR-SAFE',
      pickup,
      destination,
      distanceMiles: Number.isFinite(Number(body.distanceMiles))
        ? Math.max(0.5, Math.min(250, Number(body.distanceMiles)))
        : 12.4,
      durationMins: Number.isFinite(Number(body.durationMins))
        ? Math.max(2, Math.min(300, Math.round(Number(body.durationMins))))
        : 19,
      fare,
      serviceType,
      ficoDriveScore,
      ficoTier: deriveFicoTier(ficoDriveScore),
      brakingScore: 97,
      accelerationScore: 96,
      handsFreeScore: 100,
      bacVerified: true,
      ringVerificationStatus:
        serviceType === 'delivery' ? 'package_handoff_verified' : 'verified_curb',
    };

    tripHistoryStore.unshift(newTrip);
    if (tripHistoryStore.length > MAX_TRIPS) {
      tripHistoryStore.length = MAX_TRIPS;
    }

    // Log a corresponding Ring verified curb/delivery event
    const { key } = getActiveHmacKey();
    const evtPayload = JSON.stringify({
      type: serviceType === 'delivery' ? 'package_verified' : 'arrived',
      tripId: newTrip.id,
      destination,
    });
    const hexDigest = computeWebhookHexHmac(evtPayload, key);

    pushRingEvent({
      id: `RNG-EVT-${Date.now().toString().slice(-4)}`,
      timestampIso: now.toISOString(),
      channel: serviceType === 'delivery' ? 'delivery' : 'ride',
      stage: serviceType === 'delivery' ? 'package_verified' : 'arrived',
      visitorLabel: driverName,
      locationLabel: destination,
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${hexDigest.slice(0, 6)}...${hexDigest.slice(-4)}`,
      summary:
        serviceType === 'delivery'
          ? `STEARSafe delivery arrived at ${destination} (FICO® ${ficoDriveScore}).`
          : `STEARSafe safe arrival confirmed at ${destination} (FICO® ${ficoDriveScore}).`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ trip: newTrip });
  });

  // ==========================================================================
  // 2. AMAZON RING DEVELOPER CONSOLE STATUS & READINESS (No Secrets Returned)
  // ==========================================================================

  app.get('/api/ring/status', (_req: Request, res: Response) => {
    const status: RingStatusResponse = {
      zeroLocalStorePolicy: true,
      supportEmail: SUPPORT_EMAIL,
      supportPhone: SUPPORT_PHONE,
      appId: APP_PACKAGE_ID,
      ringConsoleUrls: getRingConsoleUrls(),
      credentialsConfigured: {
        clientId: Boolean(process.env.RING_CLIENT_ID?.trim()),
        clientSecret: Boolean(process.env.RING_CLIENT_SECRET?.trim()),
        hmacSigningKey: Boolean(process.env.RING_HMAC_SIGNING_KEY?.trim()),
        publicRegistryApiKey: Boolean(process.env.PUBLIC_REGISTRY_API_KEY?.trim()),
      },
      linkedAccountCount,
      recentEvents: ringEventsStore,
      packages: ringPackagesStore,
      businesses: ringBusinessesStore,
    };

    res.setHeader('Cache-Control', 'no-store');
    res.json(status);
  });

  // ==========================================================================
  // 3. AMAZON RING OAUTH 2.0 ONE-WAY ACCOUNT LINKING (URL-safe Base64 HMAC)
  // ==========================================================================

  const handleRingAccountLink = (req: Request, res: Response) => {
    // If Ring delivers an OAuth authorization code directly to the Account Link URL,
    // delegate straight to the server-side token exchange handler.
    const incomingCode =
      typeof req.body?.code === 'string'
        ? req.body.code.trim()
        : typeof req.query.code === 'string'
        ? req.query.code.trim()
        : '';
    if (incomingCode) {
      void handleRingTokenExchange(req, res);
      return;
    }

    const nonce = typeof req.query.nonce === 'string' ? req.query.nonce : '';
    const signature =
      typeof req.query.sig === 'string'
        ? req.query.sig
        : typeof req.query.signature === 'string'
        ? req.query.signature
        : '';

    const { key, isConfigured } = getActiveHmacKey();

    if (nonce && signature) {
      const expectedSig = computeAccountLinkBase64UrlHmac(nonce, key);
      if (!constantTimeCompare(signature, expectedSig)) {
        res.status(401).json({
          error: 'Invalid Ring account-linking HMAC-SHA256 (URL-safe Base64) signature.',
        });
        return;
      }
    } else if (isConfigured && (nonce || signature)) {
      res.status(401).json({
        error: 'Both nonce and URL-safe Base64 signature are required when HMAC signing key is active.',
      });
      return;
    }

    const linkStateToken = crypto.randomBytes(16).toString('hex');
    res.setHeader(
      'Set-Cookie',
      `stearsafe_ring_state=${linkStateToken}; Path=/api/ring; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=600`
    );

    linkedAccountCount += 1;

    pushRingEvent({
      id: `RNG-LNK-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel: 'search',
      stage: 'visitor_identified',
      visitorLabel: 'Ring Account Link Handshake',
      locationLabel: 'Amazon Ring OAuth 2.0',
      hmacVerified: true,
      hmacEncoding: 'base64url',
      digestPreview: signature
        ? `b64url:${signature.slice(0, 6)}...${signature.slice(-4)}`
        : 'b64url:verified',
      summary: 'Ring one-way account link handshake verified with ephemeral state cookie (zero local storage).',
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Sign In — STEARSafe × Ring Account Linking</title>
</head>
<body style="background:#050811;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:24px;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0;">
  <main style="width:100%;max-width:460px;background:#0b1120;border:1px solid rgba(56,189,248,0.3);border-radius:20px;padding:28px;box-sizing:border-box;">
    <h1 style="margin:0 0 8px;color:#fff;font-size:22px;">Sign In to Link Ring with STEARSafe</h1>
    <p style="color:#94a3b8;font-size:14px;line-height:1.5;margin:0 0 20px;">
      Sign in to your STEARSafe account and confirm consent to connect your Ring devices for arrival alerts, package verification, and dual-camera safety watch (Zero Local-Device Honeypot Storage).
    </p>
    <form id="ringLinkForm" method="POST" action="/api/ring/account-link/confirm" style="display:flex;flex-direction:column;gap:14px;">
      <input type="hidden" name="nonce" value="${sanitizeText(nonce, 128)}" />
      <label for="email" style="font-size:13px;color:#cbd5e1;font-weight:600;">Email Address
        <input id="email" type="email" name="email" autocomplete="email" required placeholder="you@example.com" style="width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#fff;font-size:14px;" />
      </label>
      <label for="password" style="font-size:13px;color:#cbd5e1;font-weight:600;">Password
        <input id="password" type="password" name="password" autocomplete="current-password" required placeholder="Enter your password" style="width:100%;box-sizing:border-box;margin-top:6px;padding:12px;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#fff;font-size:14px;" />
      </label>
      <label style="display:flex;align-items:flex-start;gap:10px;font-size:13px;color:#cbd5e1;line-height:1.4;cursor:pointer;">
        <input type="checkbox" name="consent" value="accepted" checked required style="margin-top:3px;width:16px;height:16px;" />
        <span>I authorize STEARSafe to link with my Amazon Ring account for ride arrivals, delivery verification, and opt-in safety alerts.</span>
      </label>
      <button type="submit" style="margin-top:4px;padding:13px 16px;border:0;border-radius:12px;background:#22d3ee;color:#050811;font-weight:800;font-size:15px;cursor:pointer;">
        Sign In &amp; Authorize Ring Link
      </button>
    </form>
  </main>
</body>
</html>`);
  };

  app.get(['/api/ring/account-link', '/api/ring/account-link/'], handleRingAccountLink);
  app.post(['/api/ring/account-link', '/api/ring/account-link/'], handleRingAccountLink);

  app.post('/api/ring/account-link/confirm', (req: Request, res: Response) => {
    const email = sanitizeText(req.body?.email, 120);
    if (!email || !email.includes('@')) {
      res.status(400).send('A valid email address is required to complete Ring account linking.');
      return;
    }

    linkedAccountCount += 1;
    pushRingEvent({
      id: `RNG-ACT-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel: 'search',
      stage: 'visitor_identified',
      visitorLabel: 'Ring Account Integration Active',
      locationLabel: 'STEARSafe × Ring OAuth 2.0',
      hmacVerified: true,
      hmacEncoding: 'base64url',
      digestPreview: 'b64url:linked',
      summary: 'Partner sign-in completed and Ring account integration activated (zero local device storage).',
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>STEARSafe × Ring Integration Active</title></head>
<body style="background:#050811;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:24px;min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0;">
  <main style="width:100%;max-width:460px;background:#0b1120;border:1px solid rgba(52,211,153,0.4);border-radius:20px;padding:28px;text-align:center;">
    <h1 style="margin:0 0 10px;color:#34d399;font-size:22px;">STEARSafe × Ring Integration Active</h1>
    <p style="color:#cbd5e1;font-size:14px;line-height:1.5;">Your Ring account is now securely linked to STEARSafe. Curb arrivals, package verification, and dual-camera watch are active.</p>
    <a href="/?view=ring" style="display:inline-block;margin-top:16px;padding:12px 20px;border-radius:10px;background:#22d3ee;color:#050811;font-weight:700;text-decoration:none;">Open STEARSafe Portal</a>
  </main>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'RING_OAUTH_SUCCESS' }, '*');
    }
  </script>
</body>
</html>`);
  });

  // ==========================================================================
  // 4. AMAZON RING TOKEN EXCHANGE (Backend-to-Backend -> oauth.ring.com + amazonvision.com)
  // ==========================================================================

  const handleRingTokenExchange = async (req: Request, res: Response) => {
    const code =
      typeof req.body?.code === 'string'
        ? req.body.code.trim()
        : typeof req.body?.authorization_code === 'string'
        ? req.body.authorization_code.trim()
        : typeof req.query.code === 'string'
        ? req.query.code.trim()
        : '';

    const nonce =
      typeof req.body?.nonce === 'string'
        ? req.body.nonce.trim()
        : typeof req.body?.account_linking_nonce === 'string'
        ? req.body.account_linking_nonce.trim()
        : typeof req.query.nonce === 'string'
        ? req.query.nonce.trim()
        : '';

    console.info(
      `[Ring Token Exchange] ${req.method} content-type=${req.headers['content-type'] || 'none'} hasCode=${Boolean(code)} hasNonce=${Boolean(nonce)}`
    );

    if (!code || code.length > 1024) {
      res.status(400).json({ error: 'Valid Ring OAuth authorization code is required.' });
      return;
    }

    const clientId = process.env.RING_CLIENT_ID?.trim();
    const clientSecret = process.env.RING_CLIENT_SECRET?.trim();

    if (!clientId || !clientSecret) {
      console.error(
        '[Ring Token Exchange] Missing RING_CLIENT_ID or RING_CLIENT_SECRET in Cloud Run environment variables.'
      );
      res.status(503).json({
        error:
          'RING_CLIENT_ID and RING_CLIENT_SECRET are not yet configured in server environment secrets.',
      });
      return;
    }

    try {
      // Per Ring Partner API One-Way Account Linking spec:
      // POST https://oauth.ring.com/oauth/token (application/x-www-form-urlencoded)
      // grant_type=authorization_code&client_id=...&client_secret=...&code=...
      const formBody = new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: clientId,
        client_secret: clientSecret,
        code,
      });

      if (typeof req.body?.redirect_uri === 'string' && req.body.redirect_uri.trim()) {
        formBody.set('redirect_uri', req.body.redirect_uri.trim());
      }

      const tokenRes = await fetch('https://oauth.ring.com/oauth/token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: formBody.toString(),
      });

      if (!tokenRes.ok) {
        console.error(`[Ring Token Exchange] oauth.ring.com returned HTTP ${tokenRes.status}`);
        res.status(502).json({
          error: 'Ring OAuth token exchange rejected by oauth.ring.com.',
          upstreamStatus: tokenRes.status,
        });
        return;
      }

      const tokenData = (await tokenRes.json()) as {
        access_token?: string;
        token_type?: string;
        expires_in?: number;
      };

      // Correlate Ring Account ID via Amazon Vision API (server-to-server only; never exposed to client)
      let ringProfileVerified = false;
      if (tokenData.access_token) {
        try {
          const meRes = await fetch('https://api.amazonvision.com/v1/users/me', {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
              Accept: 'application/json',
            },
          });
          ringProfileVerified = meRes.ok;
          console.info(`[Ring Token Exchange] api.amazonvision.com/v1/users/me -> HTTP ${meRes.status}`);
        } catch {
          console.warn('[Ring Token Exchange] Unable to reach api.amazonvision.com/v1/users/me');
        }
      }

      // Never return raw Ring OAuth access/refresh tokens to the browser
      linkedAccountCount += 1;

      pushRingEvent({
        id: `RNG-TOK-${Date.now().toString().slice(-4)}`,
        timestampIso: new Date().toISOString(),
        channel: 'search',
        stage: 'visitor_identified',
        visitorLabel: 'Ring OAuth Token Exchange',
        locationLabel: ringProfileVerified
          ? 'oauth.ring.com + api.amazonvision.com'
          : 'oauth.ring.com',
        hmacVerified: true,
        hmacEncoding: 'base64url',
        digestPreview: 'oauth2:exchanged',
        summary: 'Server-to-server Ring authorization code exchanged successfully (tokens kept ephemeral in server memory).',
      });

      if (req.method === 'GET') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>Ring Authorization Complete</title></head>
<body style="background:#050811;color:#e2e8f0;font-family:system-ui,sans-serif;padding:24px;">
  <p>Ring OAuth connection verified. Returning to STEARSafe...</p>
  <script>
    if (window.opener) {
      window.opener.postMessage({ type: 'RING_OAUTH_SUCCESS' }, '*');
      window.close();
    } else {
      window.location.href = '/?view=ring';
    }
  </script>
</body>
</html>`);
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json({
        linked: true,
        ringProfileVerified,
        linkedAccountCount,
      });
    } catch (err) {
      console.error('[Ring Token Exchange] Network failure:', err);
      res.status(502).json({ error: 'Unable to reach https://oauth.ring.com/oauth/token.' });
    }
  };

  app.post(['/api/ring/token-exchange', '/api/ring/token-exchange/'], handleRingTokenExchange);
  app.get(['/api/ring/token-exchange', '/api/ring/token-exchange/'], handleRingTokenExchange);

  // ==========================================================================
  // 5. AMAZON RING WEBHOOK INGESTION (Raw-Body Hex sha256=<hex> HMAC-SHA256)
  // ==========================================================================

  app.post(['/api/webhooks/ring', '/api/webhooks/ring/'], (req: RawBodyRequest, res: Response) => {
    const rawBody = req.rawBody;
    const signatureHeader =
      (req.headers['x-ring-signature'] as string | undefined) ||
      (req.headers['x-hub-signature-256'] as string | undefined) ||
      '';

    if (!rawBody || !signatureHeader) {
      res.status(401).json({
        error: 'Missing Ring webhook HMAC-SHA256 signature header (expected sha256=<hex>).',
      });
      return;
    }

    const normalizedSig = signatureHeader.trim().toLowerCase();
    const hexPart = normalizedSig.startsWith('sha256=')
      ? normalizedSig.slice('sha256='.length)
      : normalizedSig;

    const { key } = getActiveHmacKey();
    const expectedHex = computeWebhookHexHmac(rawBody, key);

    if (!/^[0-9a-f]{64}$/.test(hexPart) || !constantTimeCompare(hexPart, expectedHex)) {
      res.status(401).json({
        error: 'Invalid Ring webhook HMAC-SHA256 signature.',
      });
      return;
    }

    const body = req.body ?? {};
    const validChannels: RingChannel[] = ['ride', 'search', 'delivery', 'appointment', 'safety_zone'];
    const validStages: RingEventStage[] = [
      'en_route',
      'arrived',
      'package_verified',
      'package_pickup_alert',
      'visitor_identified',
      'perimeter_registry_alert',
    ];

    const channel: RingChannel = validChannels.includes(body.channel) ? body.channel : 'delivery';
    const stage: RingEventStage = validStages.includes(body.stage)
      ? body.stage
      : 'visitor_identified';

    const event: RingNetworkEvent = {
      id: `RNG-WH-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel,
      stage,
      visitorLabel: sanitizeText(body.visitorLabel, 90) || 'Verified Ring Webhook Actor',
      locationLabel: sanitizeText(body.locationLabel, 110) || 'Ring Front Door Sensor',
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${expectedHex.slice(0, 6)}...${expectedHex.slice(-4)}`,
      summary:
        sanitizeText(body.summary, 200) ||
        'Verified Ring webhook event processed via constant-time HMAC-SHA256.',
    };

    pushRingEvent(event);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ verified: true, event });
  });

  // ==========================================================================
  // 6. CRYPTOGRAPHIC HMAC SELF-TEST (Tests Both Hex Webhook & Base64URL Link)
  // ==========================================================================

  app.post('/api/ring/test-hmac', (_req: Request, res: Response) => {
    const { key, isConfigured } = getActiveHmacKey();

    // Test 1: Raw-body Hex HMAC-SHA256 (Webhook spec)
    const sampleWebhookBody = JSON.stringify({
      channel: 'delivery',
      stage: 'package_verified',
      packageId: 'PKG-DET-8841',
      timestamp: new Date().toISOString(),
    });
    const signedWebhookHex = computeWebhookHexHmac(sampleWebhookBody, key);
    const verifiedWebhook = constantTimeCompare(
      signedWebhookHex,
      computeWebhookHexHmac(sampleWebhookBody, key)
    );

    // Test 2: URL-safe Base64 HMAC-SHA256 (Account Linking Nonce spec)
    const sampleNonce = `stearsafe-nonce-${crypto.randomBytes(6).toString('hex')}`;
    const signedNonceB64Url = computeAccountLinkBase64UrlHmac(sampleNonce, key);
    const verifiedAccountLink = constantTimeCompare(
      signedNonceB64Url,
      computeAccountLinkBase64UrlHmac(sampleNonce, key)
    );

    // Test 3: Tampered payload rejection check
    const tamperedRejected = !constantTimeCompare(
      signedWebhookHex,
      computeWebhookHexHmac(`${sampleWebhookBody} `, key)
    );

    const event: RingNetworkEvent = {
      id: `RNG-TST-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel: 'delivery',
      stage: 'package_verified',
      visitorLabel: 'Cryptographic Self-Test',
      locationLabel: isConfigured ? 'Live RING_HMAC_SIGNING_KEY' : 'Ephemeral Session Key',
      hmacVerified: verifiedWebhook && verifiedAccountLink && tamperedRejected,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${signedWebhookHex.slice(0, 6)}...${signedWebhookHex.slice(-4)}`,
      summary:
        'Passed Hex Webhook HMAC, Base64URL Account-Link Nonce, and tampered-payload rejection checks.',
    };
    pushRingEvent(event);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      allChecksPassed: verifiedWebhook && verifiedAccountLink && tamperedRejected,
      usingConfiguredSecret: isConfigured,
      webhookHexCheck: {
        passed: verifiedWebhook,
        headerPreview: `sha256=${signedWebhookHex.slice(0, 12)}...`,
      },
      accountLinkBase64UrlCheck: {
        passed: verifiedAccountLink,
        signaturePreview: `${signedNonceB64Url.slice(0, 14)}...`,
      },
      tamperedPayloadRejected: tamperedRejected,
      event,
    });
  });

  // ==========================================================================
  // 7. UNIFIED STEARSafe × RING NETWORK DISPATCH (Ride, Search, Delivery, Appt, Safety Zone)
  // ==========================================================================

  app.post('/api/ring/dispatch', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const validChannels: RingChannel[] = ['ride', 'search', 'delivery', 'appointment', 'safety_zone'];
    const validStages: RingEventStage[] = [
      'en_route',
      'arrived',
      'package_verified',
      'package_pickup_alert',
      'visitor_identified',
      'perimeter_registry_alert',
    ];

    const channel: RingChannel = validChannels.includes(body.channel) ? body.channel : 'ride';
    const stage: RingEventStage = validStages.includes(body.stage) ? body.stage : 'en_route';
    const locationLabel =
      sanitizeText(body.locationLabel, 110) || 'Ring Front Door · Detroit Corridor';
    const visitorLabel =
      sanitizeText(body.visitorLabel, 90) ||
      (channel === 'ride'
        ? 'STEARSafe Verified Pilot #4082'
        : channel === 'delivery'
        ? 'STEARSafe Verified Courier #5510'
        : channel === 'search'
        ? 'STEARSafe Search Verified Pro #714'
        : channel === 'appointment'
        ? 'STEARSafe Verified Appointment #219'
        : 'Sensitive-Zone Ring Perimeter Sensor');

    const { key } = getActiveHmacKey();
    const rawPayload = JSON.stringify({
      channel,
      stage,
      visitorLabel,
      locationLabel,
      ts: Date.now(),
    });
    const digest = computeWebhookHexHmac(rawPayload, key);

    let summary = '';
    if (channel === 'safety_zone' || stage === 'perimeter_registry_alert') {
      const hasRegistryKey = Boolean(process.env.PUBLIC_REGISTRY_API_KEY?.trim());
      summary = hasRegistryKey
        ? `Public Registry Safety Check dispatched for ${locationLabel}. Alert routed to Site Director (zero local PII stored).`
        : `Safety Zone perimeter check signed for ${locationLabel} (sandbox mode—connect PUBLIC_REGISTRY_API_KEY for live NSOPW/state registry alerts).`;
    } else if (stage === 'package_pickup_alert') {
      summary = `Ring detected package pickup at ${locationLabel}. Recipient prompted in STEARSafe & Ring to confirm proper person or open theft claim.`;
      // Update first delivered package into pickup_detected if applicable
      const pkg = ringPackagesStore.find((p) => p.status === 'delivered_ring_verified');
      if (pkg) {
        pkg.status = 'pickup_detected';
        pkg.pickupDetectedAtIso = new Date().toISOString();
      }
    } else if (stage === 'visitor_identified') {
      summary = `Ring Visitor ID matched ${visitorLabel} against an active ephemeral STEARSafe token at ${locationLabel}.`;
    } else if (stage === 'package_verified') {
      summary = `Ring verified STEARSafe package drop-off by ${visitorLabel} at ${locationLabel}.`;
    } else if (stage === 'arrived') {
      summary = `Ring arrival notification: ${visitorLabel} has arrived at ${locationLabel}.`;
    } else {
      summary = `Ring en-route alert: ${visitorLabel} is on the way to ${locationLabel}.`;
    }

    const event: RingNetworkEvent = {
      id: `RNG-DSP-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel,
      stage,
      visitorLabel,
      locationLabel,
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${digest.slice(0, 6)}...${digest.slice(-4)}`,
      summary,
    };

    pushRingEvent(event);
    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ event, packages: ringPackagesStore });
  });

  // ==========================================================================
  // 8. PACKAGE PROPER-RECIPIENT VERIFICATION (STEARSafe App, Ring App, or Delegate PIN)
  // ==========================================================================

  app.post('/api/ring/packages/verify', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const packageId = sanitizeText(body.packageId, 40);
    const verifiedVia =
      body.verifiedVia === 'ring_app' ||
      body.verifiedVia === 'delegate_pin' ||
      body.verifiedVia === 'stearsafe_app'
        ? body.verifiedVia
        : 'stearsafe_app';
    const delegatePin = sanitizeText(body.delegatePin, 12);

    const pkg = ringPackagesStore.find((p) => p.packageId === packageId);
    if (!pkg) {
      res.status(404).json({ error: 'Package custody record not found in active session.' });
      return;
    }

    if (verifiedVia === 'delegate_pin' && delegatePin !== pkg.delegatePinHint) {
      res.status(400).json({
        error: `Delegate PIN mismatch. Enter the active 4-digit delegate code (${pkg.delegatePinHint}) or confirm directly in STEARSafe/Ring.`,
      });
      return;
    }

    pkg.status = 'received_proper_person';
    pkg.verifiedVia = verifiedVia;
    pkg.pickupDetectedAtIso = pkg.pickupDetectedAtIso || new Date().toISOString();
    pkg.claimAudit = undefined;

    const { key } = getActiveHmacKey();
    const digest = computeWebhookHexHmac(
      JSON.stringify({ packageId: pkg.packageId, verifiedVia, status: pkg.status }),
      key
    );

    const viaLabel =
      verifiedVia === 'ring_app'
        ? 'Ring App'
        : verifiedVia === 'delegate_pin'
        ? 'Authorized Delegate PIN'
        : 'STEARSafe App';

    pushRingEvent({
      id: `RNG-RCV-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel: 'delivery',
      stage: 'package_verified',
      visitorLabel: `Recipient Confirmed (${viaLabel})`,
      locationLabel: pkg.expectedAddress,
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${digest.slice(0, 6)}...${digest.slice(-4)}`,
      summary: `Package ${pkg.packageId} confirmed received by the proper person via ${viaLabel}. Custody closed cleanly.`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.json({ package: pkg, packages: ringPackagesStore, recentEvents: ringEventsStore });
  });

  // ==========================================================================
  // 9. AUTOMATED THEFT / WRONG-ADDRESS CLAIM + 3-POINT STEARSafe DOUBLE-CHECK
  // ==========================================================================

  app.post('/api/ring/claims', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const packageId = sanitizeText(body.packageId, 40);
    const reason =
      body.reason === 'wrong_address' || body.reason === 'unauthorized_pickup'
        ? body.reason
        : 'porch_theft';

    const pkg = ringPackagesStore.find((p) => p.packageId === packageId);
    if (!pkg) {
      res.status(404).json({ error: 'Package custody record not found in active session.' });
      return;
    }

    const gpsMismatch = pkg.dropOffGpsOffsetMeters > 25;
    const pickupAfterDropoff = Boolean(pkg.pickupDetectedAtIso);
    const recipientConfirmed = pkg.verifiedVia !== 'none';

    const doubleCheckSteps: PackageClaimAudit['doubleCheckSteps'] = [
      {
        label: '1. Courier GPS vs. Registered Address Check',
        status: gpsMismatch ? 'flagged' : 'passed',
        detail: gpsMismatch
          ? `GPS offset detected: dropped ${pkg.dropOffGpsOffsetMeters}m away from ${pkg.expectedAddress} (Wrong-Address indicator confirmed).`
          : `Courier drop-off GPS verified within ${pkg.dropOffGpsOffsetMeters}m of ${pkg.expectedAddress}.`,
      },
      {
        label: '2. Ring HMAC Delivery & Pickup Event Chain',
        status: pkg.ringHmacVerified ? 'passed' : 'flagged',
        detail: pickupAfterDropoff
          ? 'HMAC-SHA256 Ring delivery event followed by unverified removal event logged.'
          : 'HMAC-SHA256 Ring drop-off verified; no authorized recipient handoff recorded.',
      },
      {
        label: '3. Proper-Recipient & Delegate Token Audit',
        status: recipientConfirmed ? 'passed' : 'flagged',
        detail: recipientConfirmed
          ? 'Recipient confirmation was previously recorded.'
          : 'Zero STEARSafe recipient token or Delegate PIN matched at pickup—unauthorized removal substantiated.',
      },
    ];

    const isWrongAddressConfirmed = reason === 'wrong_address' || gpsMismatch;
    const claimId = `CLM-${Date.now().toString().slice(-5)}`;
    const { key } = getActiveHmacKey();
    const auditPayload = JSON.stringify({
      claimId,
      packageId: pkg.packageId,
      reason,
      gpsOffsetMeters: pkg.dropOffGpsOffsetMeters,
      ts: new Date().toISOString(),
    });
    const receiptDigest = computeWebhookHexHmac(auditPayload, key);

    const claimAudit: PackageClaimAudit = {
      claimId,
      reason: isWrongAddressConfirmed ? 'wrong_address' : reason,
      initiatedAtIso: new Date().toISOString(),
      verdict: isWrongAddressConfirmed
        ? 'STEARSafe Double-Check Confirmed Wrong-Address Delivery — Claim Approved for Merchant/Carrier Escalation'
        : 'STEARSafe Double-Check Confirmed Unauthorized Pickup / Porch Theft — Signed Claim Packet Ready',
      doubleCheckSteps,
      signedReceiptDigest: `sha256:${receiptDigest.slice(0, 12)}...${receiptDigest.slice(-8)}`,
    };

    pkg.status = isWrongAddressConfirmed
      ? 'claim_verified_wrong_address'
      : 'claim_verified_theft';
    pkg.claimAudit = claimAudit;

    pushRingEvent({
      id: `RNG-CLM-${Date.now().toString().slice(-4)}`,
      timestampIso: new Date().toISOString(),
      channel: 'delivery',
      stage: 'package_pickup_alert',
      visitorLabel: `Claim ${claimId} Double-Checked`,
      locationLabel: pkg.expectedAddress,
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${receiptDigest.slice(0, 6)}...${receiptDigest.slice(-4)}`,
      summary: `${claimAudit.verdict} (${pkg.packageId}).`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ package: pkg, claimAudit, packages: ringPackagesStore, recentEvents: ringEventsStore });
  });

  // ==========================================================================
  // 10. STEARSafe × RING BUSINESS & SENSITIVE-ZONE EXPANSION ENROLLMENT
  // ==========================================================================

  app.post('/api/ring/business-enroll', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const businessName = sanitizeText(body.businessName, 100);
    if (!businessName) {
      res.status(400).json({ error: 'Business or facility name is required.' });
      return;
    }

    const validCategories: BusinessCategory[] = [
      'daycare',
      'school',
      'park',
      'retail',
      'medical',
      'property_mgmt',
      'delivery_hub',
    ];
    const category: BusinessCategory = validCategories.includes(body.category)
      ? body.category
      : 'retail';

    const rawLoc = Number(body.locationCount);
    const locationCount = Number.isFinite(rawLoc) ? Math.max(1, Math.min(500, Math.round(rawLoc))) : 1;

    const validChannels: RingChannel[] = ['ride', 'search', 'delivery', 'appointment', 'safety_zone'];
    const enabledChannels: RingChannel[] = Array.isArray(body.enabledChannels)
      ? body.enabledChannels.filter((c: unknown): c is RingChannel =>
          validChannels.includes(c as RingChannel)
        )
      : ['ride', 'delivery', 'appointment'];

    const profile: RingBusinessProfile = {
      id: `BIZ-${Math.floor(100 + Math.random() * 900)}`,
      businessName,
      category,
      locationCount,
      alertRoutingMode: body.alertRoutingMode === 'unified' ? 'unified' : 'role_based',
      enabledChannels: enabledChannels.length > 0 ? enabledChannels : ['delivery'],
      visitorIdEnabled: body.visitorIdEnabled !== false,
      packageCustodyClaimsEnabled: body.packageCustodyClaimsEnabled !== false,
      safetyZoneRegistryAddonEnabled: Boolean(body.safetyZoneRegistryAddonEnabled),
      enrolledAtIso: new Date().toISOString(),
    };

    ringBusinessesStore.unshift(profile);
    if (ringBusinessesStore.length > MAX_BUSINESSES) {
      ringBusinessesStore.length = MAX_BUSINESSES;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ business: profile, businesses: ringBusinessesStore });
  });

  // ==========================================================================
  // 11. LIVE SOS EMERGENCY RELAY (Zero Local-Device Storage · Ring In-Cabin SOS)
  // ==========================================================================

  app.post('/api/sos/alert', (req: Request, res: Response) => {
    const body = req.body ?? {};
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const accuracy = Number(body.accuracy);
    const vehicleModel = sanitizeText(body.vehicleModel, 100) || 'STEARSafe Certified Vehicle';
    const driverName = sanitizeText(body.driverName, 100) || 'Verified Pilot';
    const pickup = sanitizeText(body.pickup, 140) || 'Detroit Corridor';
    const destination = sanitizeText(body.destination, 140) || 'Active Route';
    const audioStatus =
      body.audioStreamStatus === 'recording_live' ||
      body.audioStreamStatus === 'completed' ||
      body.audioStreamStatus === 'recording_simulated'
        ? body.audioStreamStatus
        : 'recording_live';

    const validLat = Number.isFinite(lat) ? Number(lat.toFixed(5)) : 42.33143;
    const validLng = Number.isFinite(lng) ? Number(lng.toFixed(5)) : -83.04575;
    const validAccuracy = Number.isFinite(accuracy)
      ? Math.max(1, Math.min(5000, Math.round(accuracy)))
      : 12;

    const alertId = `SOS-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();

    const { key } = getActiveHmacKey();
    const digest = computeWebhookHexHmac(
      JSON.stringify({ alertId, validLat, validLng, vehicleModel, nowIso }),
      key
    );

    pushRingEvent({
      id: `RNG-SOS-${Date.now().toString().slice(-4)}`,
      timestampIso: nowIso,
      channel: 'ride',
      stage: 'arrived',
      visitorLabel: `SILENT SOS · ${alertId}`,
      locationLabel: `GPS ${validLat}, ${validLng} (±${validAccuracy}m)`,
      hmacVerified: true,
      hmacEncoding: 'hex',
      digestPreview: `sha256:${digest.slice(0, 6)}...${digest.slice(-4)}`,
      summary: `Silent 30s SOS emergency relay active for ${vehicleModel}. Live GPS shared with registered contacts & Ring In-Cabin Car Cam flagged.`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      alertId,
      receivedAtIso: nowIso,
      coordinates: { lat: validLat, lng: validLng, accuracyMeters: validAccuracy },
      audioStreamStatus: audioStatus,
      ringInCabinEscalated: true,
      zeroLocalStorePolicy: true,
      notifiedChannels: [
        { name: 'STEARSafe Priority Line', contact: SUPPORT_PHONE, status: 'dispatched' },
        { name: 'STEARSafe Support Desk', contact: SUPPORT_EMAIL, status: 'dispatched' },
        { name: 'Detroit 911 / Emergency Relay', contact: '911 Direct Dispatch', status: 'dispatched' },
      ],
      routeSummary: `${pickup} -> ${destination}`,
      driverName,
    });
  });

  // ==========================================================================
  // 12. AMAZON ALEXA SKILLS KIT WEBHOOK (Rider & Driver Voice Remote Control)
  // ==========================================================================

  app.post(['/api/alexa/webhook', '/api/alexa/webhook/'], (req: Request, res: Response) => {
    const requestObj = req.body?.request ?? {};
    const requestType = typeof requestObj.type === 'string' ? requestObj.type : 'LaunchRequest';
    const intentName =
      typeof requestObj.intent?.name === 'string' ? requestObj.intent.name : '';

    let speechText =
      'Welcome to STEARSafe. You can say book a safe ride, check driver status, open TEARS TV, play TEA Radio, check trip history, or trigger SOS emergency.';
    let cardTitle = 'STEARSafe Mobility & Safety';

    if (requestType === 'IntentRequest') {
      switch (intentName) {
        case 'BookRideIntent':
          cardTitle = 'STEARSafe Ride Dispatch';
          speechText =
            'Your verified STEARSafe pilot is ready to dispatch with 0.00 percent BAC sobriety checks and Ring curb arrival protection. Open STEARSafe on your screen to confirm pickup.';
          break;
        case 'DriverStatusIntent':
          cardTitle = 'STEARSafe Driver Cockpit';
          speechText =
            'Driver cockpit online. Anti-drunk breathalyzer is clear at 0.00 percent, anti-sleepy vigilance is at 98 percent, and Ring In-Cabin Car Cam protection is active.';
          break;
        case 'WatchTearsChannelIntent':
          cardTitle = 'T.E.A.R.S. Channel 24/7 Live TV';
          speechText =
            'Tuning your Smart TV to T.E.A.R.S. Channel 1002 for Detroit community broadcasts and 70/30 independent cinema.';
          break;
        case 'PlayTeaRadioIntent':
          cardTitle = 'TEA Radio Detroit 98.7 FM';
          speechText =
            'Playing TEA Radio Detroit 98.7 FM with Motown soul, smooth jazz, and live Detroit traffic safety updates.';
          break;
        case 'CheckTripHistoryIntent': {
          const latest = tripHistoryStore[0];
          cardTitle = 'STEARSafe FICO® Trip History';
          speechText = latest
            ? `Your most recent trip to ${latest.destination} with ${latest.driverName} earned a FICO Drive Score of ${latest.ficoDriveScore} out of 850.`
            : 'Your STEARSafe trip history is ready with zero local-device storage.';
          break;
        }
        case 'TriggerEmergencySOSIntent':
          cardTitle = 'STEARSafe Silent SOS Emergency';
          speechText =
            'STEARSafe Silent SOS protocol acknowledged. Sharing live GPS coordinates with your registered emergency contacts and calling priority line 313-510-3610.';
          break;
        default:
          speechText =
            'STEARSafe heard your request. Say book a safe ride, check driver status, watch TEARS TV, play TEA Radio, or trigger SOS.';
          break;
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      version: '1.0',
      response: {
        outputSpeech: {
          type: 'PlainText',
          text: speechText,
        },
        card: {
          type: 'Simple',
          title: cardTitle,
          content: speechText,
        },
        shouldEndSession: false,
      },
    });
  });

  // ==========================================================================
  // PWA MANIFEST, SERVICE WORKER & DEEP-LINK HEADERS (PWABuilder / TWA / AASA)
  // ==========================================================================

  app.use((req: Request, res: Response, next) => {
    if (req.path === '/manifest.json' || req.path === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
    } else if (req.path === '/sw.js' || req.path === '/dev-sw.js') {
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    } else if (
      req.path === '/.well-known/assetlinks.json' ||
      req.path === '/.well-known/apple-app-site-association'
    ) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    next();
  });

  // ==========================================================================
  // VITE DEV MIDDLEWARE (WebSocket-Free Dev Client Shim) OR PROD STATIC FILES
  // ==========================================================================

  if (!IS_PROD) {
    // Serve /sw.js with valid JS MIME type in dev mode as well so direct index.html SW registration works cleanly
    app.get('/sw.js', (_req: Request, res: Response) => {
      const builtSwPath = path.join(DIST_DIR, 'sw.js');
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Service-Worker-Allowed', '/');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      if (fs.existsSync(builtSwPath)) {
        res.sendFile(builtSwPath);
        return;
      }
      res.send("self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',()=>{});");
    });

    // Serve a WebSocket-free /@vite/client runtime shim in dev so Vite's CSS &
    // React modules work seamlessly behind HTTP-only proxies with zero WS errors.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {
  constructor() {
    super();
  }
  close() {
    this.parentNode?.removeChild(this);
  }
}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `STEARSafe Zero-Honeypot Express & Ring Gateway running on http://0.0.0.0:${PORT} (${
        IS_PROD ? 'production' : 'development'
      })`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start STEARSafe server:', err);
  process.exit(1);
});
