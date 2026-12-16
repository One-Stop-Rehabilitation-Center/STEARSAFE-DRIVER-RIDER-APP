export type RidePushEventType =
  | 'ride_matched'
  | 'driver_arriving'
  | 'driver_arrived'
  | 'trip_in_progress'
  | 'trip_completed'
  | 'sos_emergency'
  | 'test_alert';

export interface PushAlertPrefs {
  rideStatus: boolean;
  driverArrival: boolean;
  safetyAlerts: boolean;
}

export interface WebPushStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  endpointHost: string | null;
  inIframe: boolean;
}

export interface DispatchedPushRecord {
  id: string;
  eventType: RidePushEventType;
  title: string;
  body: string;
  sent: number;
  failed: number;
  deliveredAt: string;
  channel: 'web_push' | 'browser_notification' | 'in_app_banner';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getWebPushStatus(): Promise<WebPushStatus> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      endpointHost: null,
      inIframe: false,
    };
  }

  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  const supported =
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window;

  if (!supported) {
    return {
      supported: false,
      permission: 'unsupported',
      subscribed: false,
      endpointHost: null,
      inIframe,
    };
  }

  const permission = Notification.permission;
  let subscribed = false;
  let endpointHost: string | null = null;

  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (registration && registration.pushManager) {
      const sub = await registration.pushManager.getSubscription();
      if (sub) {
        subscribed = true;
        try {
          endpointHost = new URL(sub.endpoint).hostname;
        } catch {
          endpointHost = 'push-service';
        }
      }
    }
  } catch {
    // Ignore read errors
  }

  return {
    supported,
    permission,
    subscribed,
    endpointHost,
    inIframe,
  };
}

export async function subscribeToWebPush(options: {
  role: 'rider' | 'driver';
  alertPrefs: PushAlertPrefs;
}): Promise<{ ok: boolean; status: WebPushStatus; message: string }> {
  const current = await getWebPushStatus();
  if (!current.supported) {
    return {
      ok: false,
      status: current,
      message: 'This browser does not support the Web Push API. In-app live ride alerts remain active.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = 'denied';
    }
  }

  if (permission !== 'granted') {
    const next = await getWebPushStatus();
    return {
      ok: false,
      status: next,
      message: current.inIframe
        ? 'Browser notification permission is restricted inside embedded frames. Open STEARSafe in its own tab or install the PWA to enable OS Web Push alerts.'
        : 'Notification permission was blocked. Enable notifications for STEARSafe in your browser site settings.',
    };
  }

  try {
    const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!keyRes.ok) {
      throw new Error('Could not retrieve VAPID public key from STEARSafe server.');
    }
    const keyData = (await keyRes.json()) as { publicKey?: string };
    if (!keyData.publicKey) {
      throw new Error('Server VAPID public key unavailable.');
    }

    const registration = await navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
      });
    }

    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        role: options.role,
        alertPrefs: options.alertPrefs,
      }),
    });

    if (!saveRes.ok) {
      const errData = await saveRes.json().catch(() => ({}));
      throw new Error(errData.error || 'Could not register Web Push subscription.');
    }

    const next = await getWebPushStatus();
    return {
      ok: true,
      status: next,
      message: 'Web Push alerts enabled! You will receive real-time ride status and driver arrival notifications.',
    };
  } catch (err) {
    const next = await getWebPushStatus();
    return {
      ok: false,
      status: next,
      message:
        err instanceof Error
          ? err.message
          : 'Could not complete Web Push subscription right now.',
    };
  }
}

export async function unsubscribeFromWebPush(): Promise<{
  ok: boolean;
  status: WebPushStatus;
  message: string;
}> {
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const sub = await registration?.pushManager?.getSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
    const next = await getWebPushStatus();
    return {
      ok: true,
      status: next,
      message: 'Web Push notifications disabled for this device.',
    };
  } catch {
    const next = await getWebPushStatus();
    return {
      ok: false,
      status: next,
      message: 'Could not remove push subscription right now.',
    };
  }
}

export async function dispatchRidePushNotification(params: {
  eventType: RidePushEventType;
  driverName?: string;
  driverState?: string;
  driverZipLast3?: string;
  vehicleModel?: string;
  pickup?: string;
  destination?: string;
  eta?: string;
  pickupPin?: string;
}): Promise<DispatchedPushRecord | null> {
  try {
    const res = await fetch('/api/push/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      notificationId: string;
      eventType: RidePushEventType;
      title: string;
      body: string;
      sent: number;
      failed: number;
      deliveredAt: string;
    };

    let channel: DispatchedPushRecord['channel'] = data.sent > 0 ? 'web_push' : 'in_app_banner';

    // If no active PushManager subscription delivered remotely (e.g., local preview),
    // still surface a real native browser/SW notification when Notification.permission === 'granted'
    if (
      data.sent === 0 &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted'
    ) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(data.title, {
            body: data.body,
            icon: '/pwa-192x192.png',
            badge: '/pwa-192x192.png',
            tag: `stearsafe-${data.eventType}`,
            data: { url: '/?view=mobility', eventType: data.eventType },
          });
          channel = 'browser_notification';
        }
      } catch {
        // Silent fallback to in-app live alert feed
      }
    }

    return {
      id: data.notificationId,
      eventType: data.eventType,
      title: data.title,
      body: data.body,
      sent: data.sent,
      failed: data.failed,
      deliveredAt: data.deliveredAt,
      channel,
    };
  } catch {
    return null;
  }
}
