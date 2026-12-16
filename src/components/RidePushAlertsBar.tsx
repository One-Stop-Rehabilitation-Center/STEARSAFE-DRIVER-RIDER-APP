import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  dispatchRidePushNotification,
  getWebPushStatus,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  type DispatchedPushRecord,
  type PushAlertPrefs,
  type WebPushStatus,
} from '../utils/webPushClient';

interface RidePushAlertsBarProps {
  role: 'rider' | 'driver';
  driverName?: string;
  driverState?: string;
  driverZipLast3?: string;
  vehicleModel?: string;
  pickup?: string;
  eta?: string;
  recentAlerts: DispatchedPushRecord[];
  onAlertDispatched: (record: DispatchedPushRecord) => void;
  speakText?: (text: string) => void;
}

export const RidePushAlertsBar: React.FC<RidePushAlertsBarProps> = ({
  role,
  driverName = 'Jeanell L.',
  driverState = 'MI',
  driverZipLast3 = '201',
  vehicleModel = '2024 Chevrolet Bolt EV',
  pickup = 'Woodward Ave, Detroit',
  eta = '2 mins',
  recentAlerts,
  onAlertDispatched,
  speakText,
}) => {
  const [status, setStatus] = useState<WebPushStatus>({
    supported: true,
    permission: 'default',
    subscribed: false,
    endpointHost: null,
    inIframe: false,
  });
  const [alertPrefs, setAlertPrefs] = useState<PushAlertPrefs>({
    rideStatus: true,
    driverArrival: true,
    safetyAlerts: true,
  });
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    getWebPushStatus().then(setStatus).catch(() => {});

    // Listen for live SW push receipts forwarded via postMessage
    if ('serviceWorker' in navigator) {
      const handleMessage = (event: MessageEvent) => {
        if (event.data?.type === 'STEARSAFE_PUSH_RECEIVED' && event.data.payload) {
          const p = event.data.payload as {
            title: string;
            body: string;
            eventType?: DispatchedPushRecord['eventType'];
            receivedAt?: string;
          };
          onAlertDispatched({
            id: `SW-${Date.now()}`,
            eventType: p.eventType || 'driver_arriving',
            title: p.title,
            body: p.body,
            sent: 1,
            failed: 0,
            deliveredAt: p.receivedAt || new Date().toISOString(),
            channel: 'web_push',
          });
        }
      };
      navigator.serviceWorker.addEventListener('message', handleMessage);
      return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
    }
    return undefined;
  }, [onAlertDispatched]);

  const handleToggleSubscription = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      if (status.subscribed) {
        const res = await unsubscribeFromWebPush();
        setStatus(res.status);
        setFeedback(res.message);
      } else {
        const res = await subscribeToWebPush({ role, alertPrefs });
        setStatus(res.status);
        setFeedback(res.message);
        if (res.ok) {
          speakText?.('Web Push ride status and driver arrival notifications enabled.');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSendTestArrival = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const record = await dispatchRidePushNotification({
        eventType: 'driver_arrived',
        driverName,
        driverState,
        driverZipLast3,
        vehicleModel,
        pickup,
        eta,
      });
      if (record) {
        onAlertDispatched(record);
        setFeedback(
          record.channel === 'web_push'
            ? `Live Web Push sent to ${record.sent} subscribed device(s).`
            : record.channel === 'browser_notification'
            ? 'Native browser driver-arrival notification delivered.'
            : 'Driver arrival alert dispatched to live feed (enable browser notifications to also receive OS lockscreen push).'
        );
        speakText?.(record.body);
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <section
      aria-label="Real-Time Web Push Ride Status and Driver Arrival Alerts"
      className="bg-[#0b1120] border border-cyan-500/25 rounded-3xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              status.subscribed
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-cyan-500/15 border-cyan-400/35 text-cyan-300'
            }`}
          >
            {status.subscribed ? (
              <BellRing className="w-5 h-5" />
            ) : status.permission === 'denied' ? (
              <BellOff className="w-5 h-5 text-amber-300" />
            ) : (
              <Bell className="w-5 h-5" />
            )}
          </div>
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
              <span>Real-Time Web Push Ride &amp; Driver Arrival Alerts</span>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                  status.subscribed
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : status.permission === 'denied'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35'
                }`}
              >
                {status.subscribed
                  ? `PUSH SUBSCRIBED${status.endpointHost ? ` · ${status.endpointHost}` : ''}`
                  : status.permission === 'denied'
                  ? 'BROWSER BLOCKED'
                  : 'READY TO ENABLE'}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              VAPID-signed Web Push notifications for ride matched, driver 2 mins away, curb arrival, and safe trip completion.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTestArrival}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testing ? 'Sending…' : 'Test Arrival Alert'}</span>
          </button>

          <button
            type="button"
            disabled={busy || !status.supported}
            onClick={handleToggleSubscription}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
              status.subscribed
                ? 'bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-white/15'
                : 'bg-cyan-500 hover:bg-cyan-400 text-neutral-950'
            }`}
          >
            {status.subscribed ? <BellOff className="w-4 h-4" /> : <BellRing className="w-4 h-4" />}
            <span>
              {busy
                ? 'Updating…'
                : status.subscribed
                ? 'Disable Push'
                : 'Enable Web Push'}
            </span>
          </button>
        </div>
      </div>

      {/* Alert Preference Toggles */}
      <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10 text-[11px] text-neutral-300">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={alertPrefs.rideStatus}
            onChange={(e) => setAlertPrefs((p) => ({ ...p, rideStatus: e.target.checked }))}
            className="h-3.5 w-3.5 accent-cyan-400"
          />
          <span>Ride Matched &amp; Completed</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={alertPrefs.driverArrival}
            onChange={(e) => setAlertPrefs((p) => ({ ...p, driverArrival: e.target.checked }))}
            className="h-3.5 w-3.5 accent-cyan-400"
          />
          <span>Driver Approaching &amp; Curb Arrival</span>
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={alertPrefs.safetyAlerts}
            onChange={(e) => setAlertPrefs((p) => ({ ...p, safetyAlerts: e.target.checked }))}
            className="h-3.5 w-3.5 accent-emerald-400"
          />
          <span>Safety Check-In &amp; SOS</span>
        </label>
      </div>

      {feedback && (
        <div className="p-2.5 rounded-xl bg-neutral-950 border border-cyan-500/30 text-[11px] text-cyan-200 flex items-start gap-2">
          {status.permission === 'denied' ? (
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          )}
          <span>{feedback}</span>
        </div>
      )}

      {/* Recent Live Ride Push Feed */}
      {recentAlerts.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <div className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Recent Real-Time Ride Push Alerts</span>
          </div>
          <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
            {recentAlerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="p-2.5 rounded-xl bg-neutral-950 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{alert.title}</div>
                  <div className="text-[11px] text-neutral-300">{alert.body}</div>
                </div>
                <span className="text-[10px] font-mono text-cyan-300 shrink-0">
                  {new Date(alert.deliveredAt).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
