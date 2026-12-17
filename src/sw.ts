/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null } | string>;
};

const OFFLINE_CACHE = 'stearsafe-offline-shell-v3';
const RUNTIME_STATIC_CACHE = 'stearsafe-static-runtime-v3';
const OFFLINE_URL = '/offline.html';
const SW_VERSION = '3.0.0';

interface SyncEvent extends ExtendableEvent {
  readonly tag: string;
}

interface PeriodicSyncEvent extends ExtendableEvent {
  readonly tag: string;
}

// Immediately activate updated service worker and claim open tabs
self.skipWaiting();
clientsClaim();

// Precache static build assets injected by VitePWA (never includes /api/*)
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Install: ensure offline fallback page and core brand icons are always cached
self.addEventListener('install', (event: ExtendableEvent) => {
  event.waitUntil(
    caches.open(OFFLINE_CACHE).then((cache) =>
      cache.addAll([
        OFFLINE_URL,
        '/manifest.json',
        '/pwa-192x192.png',
        '/pwa-512x512.png',
        '/apple-touch-icon.png',
      ])
    )
  );
});

// Activate: remove outdated custom caches while preserving zero local PII policy
self.addEventListener('activate', (event: ExtendableEvent) => {
  const allowedCaches = new Set([OFFLINE_CACHE, RUNTIME_STATIC_CACHE]);
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter(
            (name) =>
              name.startsWith('stearsafe-') && !allowedCaches.has(name)
          )
          .map((name) => caches.delete(name))
      )
    )
  );
});

// Fetch: network-only for /api/* (Zero Local-Device Honeypot Storage),
// network-first with offline.html fallback for navigations,
// stale-while-revalidate for static assets and fonts.
self.addEventListener('fetch', (event: FetchEvent) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Strict Zero-Honeypot Guard: NEVER cache API responses, webhooks, auth routes, or Vite dev modules
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@id/') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.endsWith('dev-sw.js')
  ) {
    return;
  }

  // Document navigation: try network first, gracefully fall back to offline.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        const cachedIndex = await caches.match('/index.html');
        if (cachedIndex) return cachedIndex;
        const offlinePage = await caches.match(OFFLINE_URL);
        if (offlinePage) return offlinePage;
        return new Response('STEARSafe is offline. Call (313) 510-3610 for priority support.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
    return;
  }

  // Static Google Fonts & same-origin images/media assets
  const isFont =
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';
  const isSameOriginStatic =
    url.origin === self.location.origin &&
    /\.(?:png|jpg|jpeg|svg|webp|ico|woff2?|css|js)$/i.test(url.pathname);

  if (isFont || isSameOriginStatic) {
    event.respondWith(
      caches.open(RUNTIME_STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && (response.status === 200 || response.type === 'opaque')) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => cached);

        return cached || (await networkPromise) || new Response('', { status: 504 });
      })
    );
  }
});

// Background Sync Capability (PWABuilder + offline resilience without local PII store)
self.addEventListener('sync', (event: Event) => {
  const syncEvent = event as SyncEvent;
  if (
    syncEvent.tag === 'stearsafe-safety-ping' ||
    syncEvent.tag === 'stearsafe-ride-sync'
  ) {
    syncEvent.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({
            type: 'STEARSAFE_BG_SYNC_COMPLETE',
            tag: syncEvent.tag,
            timestamp: new Date().toISOString(),
          });
        }
      })
    );
  }
});

// Periodic Background Sync Capability (keeps static safety shell fresh)
self.addEventListener('periodicsync', (event: Event) => {
  const periodicEvent = event as PeriodicSyncEvent;
  if (periodicEvent.tag === 'stearsafe-network-heartbeat') {
    periodicEvent.waitUntil(
      caches.open(OFFLINE_CACHE).then((cache) =>
        cache.addAll([OFFLINE_URL, '/manifest.json']).catch(() => {})
      )
    );
  }
});

// Push Notifications Capability (Real-Time Ride Status, Driver Arrival, Ring Alerts, Silent SOS)
self.addEventListener('push', (event: PushEvent) => {
  let payload: {
    title?: string;
    body?: string;
    url?: string;
    tag?: string;
    eventType?: string;
    requireInteraction?: boolean;
    eta?: string;
    driverName?: string;
    vehicleModel?: string;
  } = {};

  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const title = payload.title || 'STEARSafe Ride Alert';
  const body =
    payload.body ||
    'Real-time STEARSafe ride status update is ready to view.';
  const tag = payload.tag || `stearsafe-${payload.eventType || 'ride-update'}`;
  const targetUrl = payload.url || '/?view=mobility';

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    requireInteraction: Boolean(payload.requireInteraction),
    data: {
      url: targetUrl,
      eventType: payload.eventType || 'ride_status',
      receivedAt: new Date().toISOString(),
    },
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        for (const client of clients) {
          client.postMessage({
            type: 'STEARSAFE_PUSH_RECEIVED',
            payload: {
              title,
              body,
              tag,
              eventType: payload.eventType || 'ride_status',
              receivedAt: new Date().toISOString(),
            },
          });
        }
      }),
    ])
  );
});

// Notification Click: focus existing STEARSafe window or navigate directly to ride view
self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  const targetUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/?view=mobility';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          if ('navigate' in client && typeof client.navigate === 'function') {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

// Client messaging: instant updates & live capability introspection
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'GET_SW_CAPABILITIES' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({
      version: SW_VERSION,
      offlineFallback: OFFLINE_URL,
      capabilities: [
        'offline_fallback',
        'precache_app_shell',
        'background_sync',
        'periodic_sync',
        'push_notifications',
        'zero_api_pii_caching',
      ],
    });
  }
});
