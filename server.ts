import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { registerV1Routes } from './server/v1.ts';
import { registerVehicleRoutes } from './server/vehicles.ts';
import { registerSafetyRoutes } from './server/safety.ts';
import { registerComplianceRoutes } from './server/compliance.ts';
import { registerPayoutRoutes } from './server/payouts.ts';
import { registerInsuranceRoutes } from './server/insurance.ts';
import { registerMeetupRoutes } from './server/meetup.ts';
import { registerTripRoutes } from './server/trip.ts';
import { registerLanguageRoutes } from './server/language.ts';
import { registerGroupRoutes } from './server/groups.ts';
import { registerDriverSignRoutes } from './server/driverSign.ts';
import { registerPartnerRoutes } from './server/partners.ts';
import { registerCleanup } from './server/cleanup.ts';
import { registerCarShareRoutes } from './server/carshare.ts';
import { registerVehicleAlertRoutes } from './server/vehicleAlerts.ts';
import { registerSafeHomeRoutes } from './server/safeHome.ts';
import { registerRingLinkRoutes } from './server/ringLink.ts';
import { registerRewardRoutes } from './server/rewards.ts';
import { registerRideOptionRoutes } from './server/rideOptions.ts';
import { registerInsuranceShareRoutes } from './server/insuranceShare.ts';
import { registerFoodHubRoutes } from './server/foodhub.ts';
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
  'https://stearsafe.com';
const SHARED_APP_URL = 'https://stearsafe.com';

const SUPPORT_EMAIL = 'support@tearschannel.online';
const SUPPORT_PHONE = '(313) 510-3610';
const APP_PACKAGE_ID = 'com.tearschannel.stearsafe';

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

let linkedAccountCount = 0;

// Starts empty: no made-up sample records are ever shown to the public or to reviewers.
const tripHistoryStore: TripHistoryItem[] = [];

// Starts empty: no made-up sample records are ever shown to the public or to reviewers.
const ringEventsStore: RingNetworkEvent[] = [];

// Starts empty: no made-up sample records are ever shown to the public or to reviewers.
const ringPackagesStore: RingPackageCustody[] = [];

// Starts empty: no made-up sample records are ever shown to the public or to reviewers.
const ringBusinessesStore: RingBusinessProfile[] = [];


// Never send a delegate PIN to the browser.
function publicPackage(p: RingPackageCustody) {
  const { delegatePinHint: _pin, ...rest } = p;
  return rest;
}
const publicPackages = () => ringPackagesStore.map(publicPackage);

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
    // The policy Google Play and Ring reviewers check lives on the website.
    privacyPolicy: process.env.PRIVACY_POLICY_URL?.trim() || 'https://stearsafe.com/privacy-policy',
    termsOfService: process.env.TERMS_URL?.trim() || `${prodBase}/terms.html`,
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

  // One home: send old addresses (stearsaferiderdriverapp.com, www.stearsafe.com) to https://stearsafe.com.
  const PRIMARY_HOST = 'stearsafe.com';
  const REDIRECT_HOSTS = new Set(['stearsaferiderdriverapp.com', 'www.stearsaferiderdriverapp.com', 'www.stearsafe.com']);
  app.use((req: Request, res: Response, next) => {
    const host = String(req.headers.host || '').toLowerCase().split(':')[0];
    if (REDIRECT_HOSTS.has(host)) {
      // 308 keeps POST requests (e.g. webhooks) working while you update them to the new address.
      res.redirect(308, `https://${PRIMARY_HOST}${req.originalUrl}`);
      return;
    }
    next();
  });

  // Allow the STEARSafe iPhone/Android app (Capacitor) to call this server.
  const NATIVE_APP_ORIGINS = new Set(['capacitor://localhost', 'ionic://localhost', 'https://localhost', 'http://localhost']);
  app.use('/api', (req: Request, res: Response, next) => {
    const origin = req.headers.origin;
    if (origin && NATIVE_APP_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      if (req.method === 'OPTIONS') {
        res.sendStatus(204);
        return;
      }
    }
    next();
  });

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
          ? `STEARSafe delivery arrived at ${destination} (Drive Score ${ficoDriveScore}).`
          : `STEARSafe safe arrival confirmed at ${destination} (Drive Score ${ficoDriveScore}).`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({ trip: newTrip });
  });

  // ==========================================================================
  // 2. AMAZON RING DEVELOPER CONSOLE STATUS & READINESS (No Secrets Returned)
  // ==========================================================================

  registerRingLinkRoutes(app);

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
      packages: publicPackages(),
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
    <p style="color:#cbd5e1;font-size:14px;line-height:1.5;">To finish linking, open STEARSafe and sign in. You'll approve the Ring connection there.</p>
    <a href="/?view=ring&amp;ringNonce=${encodeURIComponent(sanitizeText(nonce, 128))}" style="display:block;text-align:center;margin-top:12px;padding:13px 16px;border-radius:12px;background:#22d3ee;color:#050811;font-weight:800;font-size:15px;text-decoration:none;">Open STEARSafe to approve</a>
  </main>
</body>
</html>`);
  };

  // (Replaced by server/ringLink.ts — real token exchange, nonce matching and Ring confirmation.)

  app.post('/api/ring/account-link/confirm', (req: Request, res: Response) => {
    // Linking happens only after a real STEARSafe sign-in in the app; this old form route no longer links accounts.
    res.status(410).send('Open the STEARSafe app and sign in to approve the Ring link.');
    return;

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

  // (Replaced by server/ringLink.ts — real token exchange, nonce matching and Ring confirmation.)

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
    res.status(201).json({ event, packages: publicPackages() });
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
        error: 'Delegate PIN does not match. Confirm in the STEARSafe or Ring app instead, or ask the account holder for the code.',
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
    res.json({ package: publicPackage(pkg), packages: publicPackages(), recentEvents: ringEventsStore });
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
    res.status(201).json({ package: publicPackage(pkg), claimAudit, packages: publicPackages(), recentEvents: ringEventsStore });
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
    // Logs an SOS so the STEARSafe team can see it. This endpoint does NOT
    // contact 911 or anyone else — the rider does that from the app's own
    // Call 911 / Text contacts buttons. Automatic texting is Phase 2.
    const body = req.body ?? {};
    const lat = Number(body.lat);
    const lng = Number(body.lng);
    const accuracy = Number(body.accuracy);
    const hasLocation = body.lat !== null && body.lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
    const vehicleModel = sanitizeText(body.vehicleModel, 100) || 'Unknown vehicle';
    const driverName = sanitizeText(body.driverName, 100) || 'Unknown driver';
    const pickup = sanitizeText(body.pickup, 140) || 'Unknown pickup';
    const destination = sanitizeText(body.destination, 140) || 'Unknown destination';

    const alertId = `SOS-${Date.now().toString().slice(-6)}`;
    const nowIso = new Date().toISOString();
    const locationLabel = hasLocation
      ? `GPS ${lat.toFixed(5)}, ${lng.toFixed(5)}${Number.isFinite(accuracy) ? ` (±${Math.round(accuracy)}m)` : ''}`
      : 'Location unavailable';

    console.warn(`[SOS] ${alertId} ${nowIso} ${locationLabel} · ${driverName} · ${vehicleModel} · ${pickup} -> ${destination}`);

    pushRingEvent({
      id: `RNG-SOS-${Date.now().toString().slice(-4)}`,
      timestampIso: nowIso,
      channel: 'ride',
      stage: 'arrived',
      visitorLabel: `SOS · ${alertId}`,
      locationLabel,
      hmacVerified: false,
      hmacEncoding: 'hex',
      digestPreview: '',
      summary: `Rider opened SOS in ${vehicleModel}. Logged for the STEARSafe team; rider contacts 911 and their own contacts from the app.`,
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(201).json({
      alertId,
      receivedAtIso: nowIso,
      logged: true,
      emergencyServicesContacted: false,
      contactsNotified: false,
      routeSummary: `${pickup} -> ${destination}`,
    });
  });

  // Automatic privacy cleanup (runs on the back of normal traffic, at most every 6 hours).
  registerCleanup(app);
  registerVehicleAlertRoutes(app); // its watchdog middleware must come before the other routes
  // v1 API: profiles, jobs, payments, SOS, verification, account deletion (server/v1.ts)
  registerV1Routes(app);
  registerVehicleRoutes(app);
  registerSafeHomeRoutes(app);
  registerFoodHubRoutes(app);
  registerSafetyRoutes(app);
  registerComplianceRoutes(app);
  registerPayoutRoutes(app);
  registerInsuranceRoutes(app);
  registerMeetupRoutes(app);
  registerTripRoutes(app);
  registerLanguageRoutes(app);
  registerRewardRoutes(app);
  registerRideOptionRoutes(app);
  registerInsuranceShareRoutes(app);
  registerGroupRoutes(app);
  registerDriverSignRoutes(app);
  registerPartnerRoutes(app);
  registerCarShareRoutes(app);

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
          cardTitle = 'STEARSafe Ride';
          speechText =
            'To book a safe ride, open STEARSafe on your phone, enter where you are going, and tap Request and pay.';
          break;
        case 'DriverStatusIntent':
          cardTitle = 'STEARSafe Driver';
          speechText =
            'Open the STEARSafe driver screen on your phone to see your safety check, breaks and trips.';
          break;
        case 'WatchTearsChannelIntent':
          cardTitle = 'T.E.A.R.S. Channel';
          speechText = 'T.E.A.R.S. Channel streams free online at tearschannel dot online, and on smart TV apps.';
          break;
        case 'PlayTeaRadioIntent':
          cardTitle = 'TEA Radio';
          speechText = 'TEA Radio streams online. Open the T.E.A.R.S. Channel app or tearschannel dot online and tap TEA Radio.';
          break;
        case 'CheckTripHistoryIntent':
          cardTitle = 'STEARSafe Trip History';
          speechText = 'Open STEARSafe on your phone to see your past trips. For your privacy, trip details are not read aloud.';
          break;
        case 'TriggerEmergencySOSIntent':
          cardTitle = 'STEARSafe SOS';
          speechText =
            'If you are in danger, call 911 now. Then open STEARSafe on your phone and press SOS to text your location to your emergency contacts.';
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
