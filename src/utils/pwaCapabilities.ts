export interface PwaCapabilitySnapshot {
  serviceWorkerRegistered: boolean;
  serviceWorkerState: string;
  serviceWorkerScriptUrl: string | null;
  offlineFallbackReady: boolean;
  backgroundSyncSupported: boolean;
  periodicSyncSupported: boolean;
  pushNotificationsSupported: boolean;
  webShareSupported: boolean;
  appBadgingSupported: boolean;
  wakeLockSupported: boolean;
  geolocationSupported: boolean;
  isStandaloneInstalled: boolean;
}

interface NavigatorWithCapabilities extends Navigator {
  standalone?: boolean;
}

interface ServiceWorkerRegistrationWithSync extends ServiceWorkerRegistration {
  sync?: {
    register: (tag: string) => Promise<void>;
  };
  periodicSync?: {
    register: (tag: string, options: { minInterval: number }) => Promise<void>;
  };
}

export async function getPwaCapabilitySnapshot(): Promise<PwaCapabilitySnapshot> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      serviceWorkerRegistered: false,
      serviceWorkerState: 'unavailable',
      serviceWorkerScriptUrl: null,
      offlineFallbackReady: false,
      backgroundSyncSupported: false,
      periodicSyncSupported: false,
      pushNotificationsSupported: false,
      webShareSupported: false,
      appBadgingSupported: false,
      wakeLockSupported: false,
      geolocationSupported: false,
      isStandaloneInstalled: false,
    };
  }

  const nav = navigator as NavigatorWithCapabilities;
  let swRegistered = false;
  let swState = 'not_registered';
  let swScriptUrl: string | null = null;
  let bgSync = false;
  let periodicSync = false;

  if ('serviceWorker' in navigator) {
    try {
      const reg = (await navigator.serviceWorker.getRegistration()) as
        | ServiceWorkerRegistrationWithSync
        | undefined;
      if (reg) {
        swRegistered = true;
        const worker = reg.active || reg.waiting || reg.installing;
        swState = worker?.state || 'registered';
        swScriptUrl = worker?.scriptURL || null;
        bgSync = Boolean(reg.sync);
        periodicSync = Boolean(reg.periodicSync);
      }
    } catch {
      swState = 'error';
    }
  }

  let offlineFallbackReady = false;
  if ('caches' in window) {
    try {
      const match = await caches.match('/offline.html');
      offlineFallbackReady = Boolean(match);
    } catch {
      offlineFallbackReady = false;
    }
  }

  const isStandaloneInstalled =
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    nav.standalone === true;

  return {
    serviceWorkerRegistered: swRegistered,
    serviceWorkerState: swState,
    serviceWorkerScriptUrl: swScriptUrl,
    offlineFallbackReady,
    backgroundSyncSupported: bgSync || 'SyncManager' in window,
    periodicSyncSupported: periodicSync || 'PeriodicSyncManager' in window,
    pushNotificationsSupported: 'PushManager' in window && 'Notification' in window,
    webShareSupported: typeof navigator.share === 'function',
    appBadgingSupported: typeof nav.setAppBadge === 'function',
    wakeLockSupported: Boolean(nav.wakeLock),
    geolocationSupported: 'geolocation' in navigator,
    isStandaloneInstalled,
  };
}

export async function setStearSafeAppBadge(count: number): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithCapabilities;
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      await nav.setAppBadge(count);
      return true;
    }
    if (count <= 0 && typeof nav.clearAppBadge === 'function') {
      await nav.clearAppBadge();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function requestTripWakeLock(): Promise<(() => Promise<void>) | null> {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as NavigatorWithCapabilities;
  if (!nav.wakeLock) return null;
  try {
    const sentinel = await nav.wakeLock.request('screen');
    return () => sentinel.release().catch(() => {});
  } catch {
    return null;
  }
}

export async function registerBackgroundSafetySync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistrationWithSync;
    if (reg.sync) {
      await reg.sync.register('stearsafe-safety-ping');
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function shareStearSafeLink(
  title: string,
  text: string,
  url: string
): Promise<'shared' | 'copied'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      // User dismissed or browser blocked; fall back to clipboard
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    await navigator.clipboard.writeText(url);
  }
  return 'copied';
}
