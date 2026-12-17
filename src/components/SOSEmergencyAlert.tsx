import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ShieldAlert,
  MapPin,
  Phone,
  X,
  MessageSquare,
  Share2,
  UserPlus,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { apiUrl } from '../lib/api';

/**
 * SOS EMERGENCY ALERT
 *
 * What this component really does (and only this):
 *  1. Gets the phone's live GPS position (or says plainly that it couldn't).
 *  2. Gives a one-tap "Call 911" button that opens the phone dialer.
 *  3. Opens the phone's Messages app with a pre-written text (location link,
 *     driver, vehicle, route) addressed to the rider's saved contacts.
 *     The rider presses Send — the app cannot send texts by itself yet.
 *  4. Logs the alert with the STEARSafe server so the team can see it.
 *
 * It never tells the rider that 911 or a contact was notified unless they
 * did it themselves. Automatic server-side texting (e.g. Twilio) is Phase 2.
 */

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
}

interface SOSEmergencyAlertProps {
  rideStatus: 'idle' | 'matching' | 'in_transit' | 'completed';
  vehicleModel: string;
  driverName: string;
  pickup: string;
  destination: string;
  externalTriggerCount?: number;
  speakText: (text: string) => void;
  /** v1 app: log the SOS with the signed-in user's account instead of the old endpoint. */
  onLog?: (lat: number | null, lng: number | null) => void;
}

const CONTACTS_STORAGE_KEY = 'stearsafe.emergencyContacts.v1';
const STEARSAFE_LINE_DISPLAY = '(313) 510-3610';
const STEARSAFE_LINE_TEL = '3135103610';

export function loadContacts(): EmergencyContact[] {
  try {
    const raw = localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((c) => c && typeof c.name === 'string' && typeof c.phone === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Everyone needs at least 1 emergency contact and can have up to 5 (kept on this phone only). */
export const MIN_CONTACTS = 1;
export const MAX_CONTACTS = 5;

export function saveContacts(contacts: EmergencyContact[]) {
  try {
    localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
  } catch {
    // Storage unavailable — contacts stay in memory for this session.
  }
}

/** Keep digits and a leading + so the number works in sms:/tel: links. */
function normalizePhone(input: string): string {
  const trimmed = input.trim();
  const plus = trimmed.startsWith('+') ? '+' : '';
  return plus + trimmed.replace(/[^\d]/g, '');
}

function isAppleDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
}

/** iOS uses "&body=", Android and others use "?body=". */
export function buildSmsHref(phones: string[], body: string): string {
  const recipients = phones.join(',');
  const sep = isAppleDevice() ? '&' : '?';
  return `sms:${recipients}${sep}body=${encodeURIComponent(body)}`;
}

type GpsState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'ok'; lat: number; lng: number; accuracy: number }
  | { status: 'unavailable'; reason: string };

export const SOSEmergencyAlert: React.FC<SOSEmergencyAlertProps> = ({
  rideStatus,
  vehicleModel,
  driverName,
  pickup,
  destination,
  externalTriggerCount = 0,
  speakText,
  onLog,
}) => {
  const [isActive, setIsActive] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [gps, setGps] = useState<GpsState>({ status: 'idle' });
  const [contacts, setContacts] = useState<EmergencyContact[]>(() => loadContacts());
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);
  const [textOpened, setTextOpened] = useState(false);

  const geoWatchRef = useRef<number | null>(null);
  const prevTriggerRef = useRef<number>(externalTriggerCount);
  const loggedRef = useRef(false);

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  const stopWatching = useCallback(() => {
    if (geoWatchRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(geoWatchRef.current);
      geoWatchRef.current = null;
    }
  }, []);

  useEffect(() => stopWatching, [stopWatching]);

  const logAlertWithServer = useCallback(
    async (lat: number | null, lng: number | null, accuracy: number | null) => {
      if (onLog) {
        onLog(lat, lng);
        return;
      }
      try {
        await fetch(apiUrl('/api/sos/alert'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lat, lng, accuracy, vehicleModel, driverName, pickup, destination }),
        });
      } catch {
        // Logging is best-effort; the rider's own call/text buttons still work offline.
      }
    },
    [vehicleModel, driverName, pickup, destination, onLog]
  );

  const triggerSOS = useCallback(() => {
    stopWatching();
    loggedRef.current = false;
    setTextOpened(false);
    setIsActive(true);
    setIsPanelOpen(true);

    if (!('geolocation' in navigator)) {
      setGps({ status: 'unavailable', reason: 'This device does not share location.' });
      logAlertWithServer(null, null, null);
      loggedRef.current = true;
      return;
    }

    setGps({ status: 'locating' });
    geoWatchRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lng = Number(pos.coords.longitude.toFixed(5));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        setGps({ status: 'ok', lat, lng, accuracy });
        if (!loggedRef.current) {
          loggedRef.current = true;
          logAlertWithServer(lat, lng, accuracy);
        }
      },
      (err) => {
        setGps({
          status: 'unavailable',
          reason:
            err.code === err.PERMISSION_DENIED
              ? 'Location permission is off. Tell 911 where you are.'
              : 'Could not get your location. Tell 911 where you are.',
        });
        if (!loggedRef.current) {
          loggedRef.current = true;
          logAlertWithServer(null, null, null);
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  }, [stopWatching, logAlertWithServer]);

  useEffect(() => {
    if (externalTriggerCount > prevTriggerRef.current) {
      prevTriggerRef.current = externalTriggerCount;
      triggerSOS();
    }
  }, [externalTriggerCount, triggerSOS]);

  const handleStandDown = () => {
    stopWatching();
    setIsActive(false);
    setIsPanelOpen(false);
    setGps({ status: 'idle' });
    setTextOpened(false);
    speakText('SOS closed.');
  };

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    const phone = normalizePhone(newContactPhone);
    if (!newContactName.trim() || phone.replace('+', '').length < 7) return;
    setContacts((prev) => (prev.length >= MAX_CONTACTS ? prev : [...prev, { id: `c-${Date.now()}`, name: newContactName.trim(), phone }]));
    setNewContactName('');
    setNewContactPhone('');
    setShowAddContact(false);
  };

  const removeContact = (id: string) => setContacts((prev) => prev.filter((c) => c.id !== id));

  const locationText =
    gps.status === 'ok'
      ? `My location: https://maps.google.com/?q=${gps.lat},${gps.lng} (accurate to about ${gps.accuracy} m)`
      : 'My location could not be found automatically.';

  const alertMessage = [
    'EMERGENCY — I need help. Sent from the STEARSafe app.',
    locationText,
    `Driver: ${driverName}. Vehicle: ${vehicleModel}.`,
    `Route: ${pickup} to ${destination}.`,
  ].join('\n');

  const handleShare = async () => {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: 'STEARSafe emergency', text: alertMessage });
      }
    } catch {
      // User cancelled the share sheet.
    }
  };

  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <>
      {(rideStatus === 'in_transit' || isActive) && !isPanelOpen && (
        <button
          onClick={isActive ? () => setIsPanelOpen(true) : triggerSOS}
          aria-label="Open SOS emergency panel"
          className="fixed bottom-5 right-5 z-50 min-h-[54px] px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-2xl shadow-red-900/60 border-2 border-red-300 flex items-center gap-2.5 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300 cursor-pointer"
        >
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span className="whitespace-nowrap">{isActive ? 'SOS OPEN' : 'SOS EMERGENCY'}</span>
        </button>
      )}

      {isPanelOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="sos-dialog-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-xl bg-[#0d111d] border-2 border-red-500/80 rounded-3xl shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-red-950/70 border-b border-red-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-600 flex items-center justify-center text-white shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 id="sos-dialog-title" className="text-lg font-bold text-white">
                    Emergency
                  </h2>
                  <p className="text-xs text-red-200">If you are in danger, call 911 first.</p>
                </div>
              </div>
              <button
                onClick={() => setIsPanelOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-black/40 hover:bg-black/60 text-neutral-200 flex items-center justify-center cursor-pointer"
                aria-label="Minimize SOS panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* 1. Call 911 */}
              <a
                href="tel:911"
                className="w-full min-h-[60px] px-4 py-4 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-extrabold text-lg flex items-center justify-center gap-3 transition-colors"
              >
                <Phone className="w-6 h-6" />
                <span>Call 911</span>
              </a>

              {/* 2. Location */}
              <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <MapPin className="w-4 h-4 text-cyan-400" />
                  <span>Your location</span>
                </div>
                {gps.status === 'locating' && <p className="text-sm text-neutral-300">Finding your location…</p>}
                {gps.status === 'ok' && (
                  <p className="text-sm text-neutral-200 font-mono tabular-nums">
                    {gps.lat}, {gps.lng} · ±{gps.accuracy} m
                  </p>
                )}
                {gps.status === 'unavailable' && (
                  <p className="text-sm text-amber-300 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{gps.reason}</span>
                  </p>
                )}
                <p className="text-xs text-neutral-400">
                  Driver: <span className="text-white">{driverName}</span> · Vehicle:{' '}
                  <span className="text-white">{vehicleModel}</span>
                </p>
                <p className="text-xs text-neutral-400">
                  Route: <span className="text-neutral-200">{pickup}</span> →{' '}
                  <span className="text-neutral-200">{destination}</span>
                </p>
              </div>

              {/* 3. Text contacts */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">Your emergency contacts</h3>
                  <button
                    onClick={() => setShowAddContact((v) => !v)}
                    className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer min-h-[36px] px-2"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add contact</span>
                  </button>
                </div>

                {showAddContact && (
                  <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Name"
                      autoComplete="name"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="tel"
                      inputMode="tel"
                      placeholder="Mobile number"
                      autoComplete="tel"
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-sm cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                )}

                {contacts.length === 0 ? (
                  <p className="text-sm text-neutral-400 p-3 rounded-2xl bg-neutral-950 border border-white/10">
                    No contacts saved yet. Add someone you trust so you can text them your location in one tap.
                  </p>
                ) : (
                  <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10 overflow-hidden">
                    {contacts.map((c) => (
                      <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">{c.name}</div>
                          <div className="text-xs text-neutral-400">{c.phone}</div>
                        </div>
                        <button
                          onClick={() => removeContact(c.id)}
                          aria-label={`Remove ${c.name}`}
                          className="min-h-[40px] min-w-[40px] rounded-xl text-neutral-400 hover:text-red-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {contacts.length > 0 && (
                  <a
                    href={buildSmsHref(contacts.map((c) => c.phone), alertMessage)}
                    onClick={() => setTextOpened(true)}
                    className="w-full min-h-[52px] px-4 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-neutral-950 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Text my location to {contacts.length === 1 ? contacts[0].name : `${contacts.length} contacts`}</span>
                  </a>
                )}
                {textOpened && (
                  <p className="text-xs text-amber-200">
                    Your Messages app opened with the text ready. Make sure you pressed Send.
                  </p>
                )}
                {canShare && (
                  <button
                    onClick={handleShare}
                    className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share my location another way</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                <a
                  href={`tel:${STEARSAFE_LINE_TEL}`}
                  className="w-full sm:flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call STEARSafe {STEARSAFE_LINE_DISPLAY}</span>
                </a>
                <button
                  onClick={handleStandDown}
                  className="w-full sm:w-auto min-h-[48px] px-5 py-3 rounded-2xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-white font-semibold text-sm cursor-pointer"
                >
                  I'm safe — close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
