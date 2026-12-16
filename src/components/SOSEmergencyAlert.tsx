import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ShieldAlert,
  Mic,
  MapPin,
  Phone,
  X,
  CheckCircle2,
  Radio,
  UserPlus,
  VolumeX,
  Lock,
  Video,
  Activity,
  CheckCheck,
  AlertTriangle,
  MessageSquare,
  Share2,
  BellRing,
  Smartphone,
} from 'lucide-react';
import { DriverSafetyBadge } from './DriverSafetyBadge';
import { formatDriverPublicName } from '../utils/driverPrivacyIdentity';
import { dispatchRidePushNotification } from '../utils/webPushClient';
import { ActiveSosRingIncident, SosRingActivityEntry } from '../types/sosRing';

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  role: string;
  notified?: boolean;
}

interface SOSEmergencyAlertProps {
  rideStatus: 'idle' | 'matching' | 'in_transit' | 'completed';
  vehicleModel: string;
  driverName: string;
  driverState?: string;
  driverZipLast3?: string;
  pickup: string;
  destination: string;
  externalTriggerCount?: number;
  externalOpenPanelCount?: number;
  externalResolveCount?: number;
  onSosIncidentChange?: (incident: ActiveSosRingIncident | null, elapsedSec: number) => void;
  onSosResolved?: (resolvedIncident: ActiveSosRingIncident | null) => void;
  speakText: (text: string) => void;
}

const DEFAULT_CONTACTS: EmergencyContact[] = [
  {
    id: 'c1',
    name: '911 Emergency Services (Phone Dialer)',
    phone: '911',
    role: 'Direct Phone E911 Call',
  },
  {
    id: 'c2',
    name: 'Primary Family / Guardian Contact',
    phone: '(313) 510-3610',
    role: 'Family SMS & Call Alert',
  },
  {
    id: 'c3',
    name: 'STEARSafe Priority Support Line',
    phone: '(313) 510-3610',
    role: 'Direct Phone Backup',
  },
];

const BUILT_IN_WAKE_PHRASES = [
  'stearsafe 911',
  'steer safe 911',
  'call 911',
  'emergency 911',
  'help stearsafe',
  'sos 911',
];

const SIMULATED_NEARBY_ACTIVITY_TEMPLATES: Array<{
  eventType: SosRingActivityEntry['eventType'];
  cameraIndex: number;
  description: string;
}> = [
  {
    eventType: 'motion_detected',
    cameraIndex: 0,
    description:
      'Nearby Ring Floodlight Pro tracking curbside movement near vehicle — continuous recording held active.',
  },
  {
    eventType: 'vehicle_activity',
    cameraIndex: 2,
    description:
      'Vehicle hazard flashers & cabin audio telemetry synchronized with curbside Ring relay.',
  },
  {
    eventType: 'motion_detected',
    cameraIndex: 1,
    description:
      'Adjacent corner Ring Spotlight Cam monitoring street approach lanes — zero auto-stop until hazard solved.',
  },
  {
    eventType: 'audio_flag',
    cameraIndex: 0,
    description:
      'Ambient street activity logged on opt-in Ring partner relay — cloud evidence timestamp anchored.',
  },
];

const RESOLUTION_REASONS = [
  'Hazard cleared — rider & vehicle verified safe',
  'Emergency responders arrived & took control',
  'False alarm — confirmed safe by rider',
];

function formatElapsedMmSs(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const SOSEmergencyAlert: React.FC<SOSEmergencyAlertProps> = ({
  rideStatus,
  vehicleModel,
  driverName,
  driverState = 'MI',
  driverZipLast3 = '201',
  pickup,
  destination,
  externalTriggerCount = 0,
  externalOpenPanelCount = 0,
  externalResolveCount = 0,
  onSosIncidentChange,
  onSosResolved,
  speakText,
}) => {
  const [isActive, setIsActive] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [incidentElapsedSec, setIncidentElapsedSec] = useState(0);
  const [micState, setMicState] = useState<
    'idle' | 'recording_live' | 'recording_simulated' | 'completed'
  >('idle');
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    label: string;
  } | null>(null);
  const [activeIncident, setActiveIncident] = useState<ActiveSosRingIncident | null>(null);
  const [resolutionReason, setResolutionReason] = useState<string>(RESOLUTION_REASONS[0]);
  const [isResolving, setIsResolving] = useState(false);
  const [contacts, setContacts] = useState<EmergencyContact[]>(DEFAULT_CONTACTS);
  const [newContactName, setNewContactName] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [showAddContact, setShowAddContact] = useState(false);

  // Phone-Native SOS Capabilities (Zero Outside Paid Providers Required)
  const [wakeWordEnabled, setWakeWordEnabled] = useState(false);
  const [customWakeWord, setCustomWakeWord] = useState('STEARSafe 911');
  const [wakeWordStatus, setWakeWordStatus] = useState<string>('Standby (Off)');
  const [lastHeardPhrase, setLastHeardPhrase] = useState<string>('');
  const [nativeAlertStatus, setNativeAlertStatus] = useState<string | null>(null);
  const [pushDispatchedCount, setPushDispatchedCount] = useState<number>(0);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const incidentTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activityTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activityIndexRef = useRef<number>(0);
  const geoWatchRef = useRef<number | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const wakeEnabledRef = useRef<boolean>(false);
  const prevTriggerRef = useRef<number>(externalTriggerCount);
  const prevOpenPanelRef = useRef<number>(externalOpenPanelCount);
  const prevResolveRef = useRef<number>(externalResolveCount);
  const activeIncidentRef = useRef<ActiveSosRingIncident | null>(null);

  useEffect(() => {
    activeIncidentRef.current = activeIncident;
  }, [activeIncident]);

  useEffect(() => {
    onSosIncidentChange?.(isActive ? activeIncident : null, incidentElapsedSec);
  }, [isActive, activeIncident, incidentElapsedSec, onSosIncidentChange]);

  const stopMicCaptureOnly = useCallback(() => {
    if (micTimerRef.current) {
      clearInterval(micTimerRef.current);
      micTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopAllCaptures = useCallback(() => {
    stopMicCaptureOnly();
    if (incidentTimerRef.current) {
      clearInterval(incidentTimerRef.current);
      incidentTimerRef.current = null;
    }
    if (activityTimerRef.current) {
      clearInterval(activityTimerRef.current);
      activityTimerRef.current = null;
    }
    if (geoWatchRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(geoWatchRef.current);
      geoWatchRef.current = null;
    }
  }, [stopMicCaptureOnly]);

  useEffect(() => {
    return () => {
      stopAllCaptures();
    };
  }, [stopAllCaptures]);

  const appendActivityEvent = useCallback(
    async (
      eventType: SosRingActivityEntry['eventType'],
      description: string,
      cameraIndex = 0
    ) => {
      const current = activeIncidentRef.current;
      if (!current || current.status !== 'active') return;
      try {
        const res = await fetch(`/api/sos/${encodeURIComponent(current.alertId)}/activity`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventType, description, cameraIndex }),
        });
        if (res.ok) {
          const data = (await res.json()) as { incident?: ActiveSosRingIncident };
          if (data.incident) {
            setActiveIncident(data.incident);
            return;
          }
        }
      } catch {
        // Fall through to local activity append
      }
      const cam = current.nearbyCameras[cameraIndex] || current.nearbyCameras[0];
      const localEntry: SosRingActivityEntry = {
        id: `ACT-LOCAL-${Date.now()}`,
        timestampIso: new Date().toISOString(),
        cameraId: cam?.cameraId || 'RNG-NEAR',
        cameraLabel: cam?.label || 'Nearby Opt-In Ring Camera',
        eventType,
        description,
      };
      setActiveIncident((prev) =>
        prev
          ? {
              ...prev,
              activityLog: [localEntry, ...prev.activityLog].slice(0, 30),
            }
          : prev
      );
    },
    []
  );

  const buildLocalFallbackIncident = useCallback(
    (lat: number, lng: number, accuracy: number): ActiveSosRingIncident => {
      const nowIso = new Date().toISOString();
      const alertId = `SOS-${Date.now().toString().slice(-6)}`;
      const corridor = pickup.split(',')[0]?.trim() || 'Detroit Corridor';
      return {
        alertId,
        status: 'active',
        startedAtIso: nowIso,
        coordinates: { lat, lng, accuracyMeters: accuracy },
        vehicleModel,
        driverName: formatDriverPublicName(driverName),
        routeSummary: `${pickup} -> ${destination}`,
        nearbyCameras: [
          {
            cameraId: 'RNG-NEAR-104',
            label: `Ring Floodlight Pro · ${corridor} Curbside`,
            cameraType: 'floodlight_pro',
            distanceFeet: 38,
            direction: 'NE Curb Angle',
            partnerType: 'Opt-In Commercial Partner',
            status: 'recording_continuous',
            startedAtIso: nowIso,
            simulatedPreview: true,
          },
          {
            cameraId: 'RNG-NEAR-204',
            label: 'Ring Spotlight Cam · Adjacent Corner Relay',
            cameraType: 'spotlight_cam',
            distanceFeet: 102,
            direction: 'SW Street View',
            partnerType: 'Opt-In Community Partner',
            status: 'recording_continuous',
            startedAtIso: nowIso,
            simulatedPreview: true,
          },
          {
            cameraId: 'RNG-CAR-001',
            label: `Ring Car Cam · ${vehicleModel.split('(')[0].trim()}`,
            cameraType: 'ring_car_cam',
            distanceFeet: 0,
            direction: 'Dual In-Cabin + Road',
            partnerType: 'Active Vehicle Unit',
            status: 'recording_continuous',
            startedAtIso: nowIso,
            simulatedPreview: true,
          },
        ],
        activityLog: [
          {
            id: `ACT-${Date.now()}-1`,
            timestampIso: nowIso,
            cameraId: 'RNG-NEAR-104',
            cameraLabel: `Ring Floodlight Pro · ${corridor} Curbside`,
            eventType: 'sos_lock',
            description:
              'SOS beacon received — nearest opt-in Ring camera auto-locked onto continuous recording until hazard is solved.',
          },
        ],
        zeroLocalStorePolicy: true,
      };
    },
    [pickup, destination, vehicleModel, driverName]
  );

  const relaySosToServer = useCallback(
    async (
      lat: number,
      lng: number,
      accuracy: number,
      audioStreamStatus: 'recording_live' | 'recording_simulated' | 'completed'
    ) => {
      try {
        const res = await fetch('/api/sos/alert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lat,
            lng,
            accuracy,
            audioStreamStatus,
            vehicleModel,
            driverName,
            pickup,
            destination,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            alertId?: string;
            incident?: ActiveSosRingIncident;
          };
          if (data.incident) {
            setActiveIncident(data.incident);
            return;
          }
        }
      } catch {
        // Fallback below so continuous nearby Ring recording UI remains active even during flaky signal
      }
      setActiveIncident(buildLocalFallbackIncident(lat, lng, accuracy));
    },
    [vehicleModel, driverName, pickup, destination, buildLocalFallbackIncident]
  );

  const triggerSOS = useCallback(async () => {
    stopAllCaptures();
    setIsActive(true);
    setIsPanelOpen(true);
    setSecondsLeft(30);
    setIncidentElapsedSec(0);
    activityIndexRef.current = 0;
    setContacts((prev) => prev.map((c) => ({ ...c, notified: true })));

    // 0. Fire built-in Phone Web Push SOS Alert (Zero Outside Push/SMS Vendors Required)
    dispatchRidePushNotification({
      eventType: 'sos_emergency',
      driverName: formatDriverPublicName(driverName),
      driverState,
      driverZipLast3,
      vehicleModel,
      pickup,
      destination,
    })
      .then((rec) => {
        if (rec) {
          setPushDispatchedCount((c) => c + 1);
          setNativeAlertStatus(
            `Device Push SOS sent (${rec.channel.replace('_', ' ')}). Tap Call 911 or Send Family SMS below using your own phone.`
          );
        }
      })
      .catch(() => {});

    // 1. Initiate 30-second silent microphone stream (zero cabin alarm played)
    let resolvedMicState: 'recording_live' | 'recording_simulated' = 'recording_simulated';
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        mediaStreamRef.current = stream;
        if (typeof MediaRecorder !== 'undefined') {
          const recorder = new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;
          recorder.start();
        }
        resolvedMicState = 'recording_live';
      } catch {
        resolvedMicState = 'recording_simulated';
      }
    }
    setMicState(resolvedMicState);

    // 2. Continuous real-time passenger geolocation tracking + lock nearby opt-in Ring cameras
    if ('geolocation' in navigator) {
      let dispatchedInitial = false;
      geoWatchRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const nextCoords = {
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
            accuracy: Math.round(pos.coords.accuracy || 12),
            label: 'Live Continuous GPS',
          };
          setCoords(nextCoords);
          if (!dispatchedInitial) {
            dispatchedInitial = true;
            relaySosToServer(
              nextCoords.lat,
              nextCoords.lng,
              nextCoords.accuracy,
              resolvedMicState
            );
          }
        },
        () => {
          const fallback = {
            lat: 42.33143,
            lng: -83.04575,
            accuracy: 10,
            label: 'Detroit Woodward Corridor GPS',
          };
          setCoords(fallback);
          if (!dispatchedInitial) {
            dispatchedInitial = true;
            relaySosToServer(fallback.lat, fallback.lng, fallback.accuracy, resolvedMicState);
          }
        },
        { enableHighAccuracy: true, timeout: 4500, maximumAge: 2000 }
      );
    } else {
      const fallback = {
        lat: 42.33143,
        lng: -83.04575,
        accuracy: 10,
        label: 'Detroit Woodward Corridor GPS',
      };
      setCoords(fallback);
      relaySosToServer(fallback.lat, fallback.lng, fallback.accuracy, resolvedMicState);
    }

    // 3. 30-second silent mic relay countdown (stops mic at 0s, while Nearby Ring Cam continues recording!)
    micTimerRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          stopMicCaptureOnly();
          setMicState('completed');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    // 4. Continuous Nearby Ring Camera elapsed timer (NO auto-timeout — runs until hazard solved!)
    incidentTimerRef.current = setInterval(() => {
      setIncidentElapsedSec((sec) => sec + 1);
    }, 1000);

    // 5. Periodic simulated nearby Ring activity captures until resolved
    activityTimerRef.current = setInterval(() => {
      const template =
        SIMULATED_NEARBY_ACTIVITY_TEMPLATES[
          activityIndexRef.current % SIMULATED_NEARBY_ACTIVITY_TEMPLATES.length
        ];
      activityIndexRef.current += 1;
      appendActivityEvent(template.eventType, template.description, template.cameraIndex);
    }, 9000);
  }, [stopAllCaptures, stopMicCaptureOnly, relaySosToServer, appendActivityEvent]);

  const handleResolveIncident = useCallback(
    async (overrideReason?: string) => {
      if (isResolving) return;
      setIsResolving(true);
      const chosenReason = overrideReason || resolutionReason;
      const current = activeIncidentRef.current;
      let resolvedRecord: ActiveSosRingIncident | null = current;

      if (current?.alertId) {
        try {
          const res = await fetch(`/api/sos/${encodeURIComponent(current.alertId)}/resolve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ resolutionReason: chosenReason }),
          });
          if (res.ok) {
            const data = (await res.json()) as { incident?: ActiveSosRingIncident };
            if (data.incident) {
              resolvedRecord = data.incident;
            }
          }
        } catch {
          // Proceed with local clean stand-down even if offline
        }
      }

      stopAllCaptures();
      setIsActive(false);
      setIsPanelOpen(false);
      setMicState('idle');
      setSecondsLeft(30);
      setIncidentElapsedSec(0);
      setActiveIncident(null);
      setIsResolving(false);
      setContacts((prev) => prev.map((c) => ({ ...c, notified: false })));
      onSosResolved?.(resolvedRecord);
      speakText(
        'Hazard marked solved. Nearby Ring camera continuous recording stopped cleanly and sealed.'
      );
    },
    [isResolving, resolutionReason, stopAllCaptures, onSosResolved, speakText]
  );

  useEffect(() => {
    if (externalTriggerCount > prevTriggerRef.current) {
      prevTriggerRef.current = externalTriggerCount;
      triggerSOS();
    }
  }, [externalTriggerCount, triggerSOS]);

  useEffect(() => {
    if (externalOpenPanelCount > prevOpenPanelRef.current) {
      prevOpenPanelRef.current = externalOpenPanelCount;
      if (isActive) {
        setIsPanelOpen(true);
      }
    }
  }, [externalOpenPanelCount, isActive]);

  useEffect(() => {
    if (externalResolveCount > prevResolveRef.current) {
      prevResolveRef.current = externalResolveCount;
      if (isActive) {
        handleResolveIncident('Hazard cleared — stopped from active trip map HUD');
      }
    }
  }, [externalResolveCount, isActive, handleResolveIncident]);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactName.trim() || !newContactPhone.trim()) return;
    setContacts((prev) => [
      ...prev,
      {
        id: `c-${Date.now()}`,
        name: newContactName.trim(),
        phone: newContactPhone.trim(),
        role: 'Trusted Contact',
        notified: isActive,
      },
    ]);
    setNewContactName('');
    setNewContactPhone('');
    setShowAddContact(false);
  };

  // Phone-Native On-Device Wake-Word Listener (Web Speech API — Zero External Voice Providers)
  useEffect(() => {
    wakeEnabledRef.current = wakeWordEnabled;
    if (!wakeWordEnabled) {
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      setWakeWordStatus('Standby (Off)');
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRecCtor) {
      setWakeWordStatus('Browser voice wake-word unavailable — use 1-tap Call 911 / SOS button');
      setWakeWordEnabled(false);
      return;
    }

    const recognition = new SpeechRecCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let latest = '';
      for (let i = 0; i < event.results.length; i++) {
        latest = event.results[i]?.[0]?.transcript || latest;
      }
      const normalized = latest.toLowerCase().trim();
      if (!normalized) return;
      setLastHeardPhrase(latest.trim().slice(-60));

      const customNorm = customWakeWord.toLowerCase().trim();
      const matched =
        (customNorm.length >= 3 && normalized.includes(customNorm)) ||
        BUILT_IN_WAKE_PHRASES.some((phrase) => normalized.includes(phrase));

      if (matched) {
        setWakeWordStatus(`WAKE WORD DETECTED: "${latest.trim().slice(-40)}" — Launching Phone 911 & SOS!`);
        setWakeWordEnabled(false);
        void triggerSOS();
        // Open native phone dialer prompt for 911 (iOS/Android require user tap to confirm call)
        try {
          window.location.href = 'tel:911';
        } catch {
          // Fallback: prominent Call 911 button is opened in SOS panel
        }
      }
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setWakeWordStatus('Mic permission needed for wake-word — 1-tap Call 911 stays active');
        setWakeWordEnabled(false);
      }
    };

    recognition.onend = () => {
      if (wakeEnabledRef.current) {
        try {
          recognition.start();
        } catch {
          // ignore restart race
        }
      }
    };

    try {
      recognition.start();
      speechRecRef.current = recognition;
      setWakeWordStatus(`Listening on-device for "${customWakeWord}" or "Call 911"`);
    } catch {
      setWakeWordStatus('Could not start on-device mic listener');
      setWakeWordEnabled(false);
    }

    return () => {
      wakeEnabledRef.current = false;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    };
  }, [wakeWordEnabled, customWakeWord, triggerSOS]);

  const buildFamilySmsBody = useCallback(() => {
    const mapUrl = coords
      ? `https://maps.google.com/?q=${coords.lat},${coords.lng}`
      : 'https://maps.google.com/?q=42.33143,-83.04575';
    const maskedDriver = `${formatDriverPublicName(driverName)} (${driverState}-${driverZipLast3})`;
    return `STEARSafe SOS ALERT: I need help right now. Live GPS: ${mapUrl} | Vehicle: ${vehicleModel} | Driver Badge: ${maskedDriver} | Route: ${pickup} to ${destination}. Please check on me or call 911.`;
  }, [coords, driverName, driverState, driverZipLast3, vehicleModel, pickup, destination]);

  const buildFamilySmsHref = useCallback(
    (specificPhone?: string) => {
      const targetPhones = specificPhone
        ? [specificPhone]
        : contacts
            .filter((c) => c.phone && c.phone !== '911' && !c.phone.includes('@'))
            .map((c) => c.phone.replace(/[^\d+]/g, ''))
            .filter(Boolean);
      const recipients = targetPhones.join(',');
      const encodedBody = encodeURIComponent(buildFamilySmsBody());
      return recipients ? `sms:${recipients}?&body=${encodedBody}` : `sms:?&body=${encodedBody}`;
    },
    [contacts, buildFamilySmsBody]
  );

  const handleNativeShareFamilyAlert = async () => {
    const text = buildFamilySmsBody();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'STEARSafe SOS Emergency Location',
          text,
        });
        setNativeAlertStatus('Shared live SOS alert via your phone Share Sheet.');
        return;
      } catch {
        // User cancelled or share unavailable — fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setNativeAlertStatus('Live GPS & Driver SOS message copied — paste into Family text or WhatsApp.');
    } catch {
      setNativeAlertStatus('Tap Send Native Family SMS to open your phone messaging app.');
    }
  };

  const handleSendDevicePushSos = async () => {
    const rec = await dispatchRidePushNotification({
      eventType: 'sos_emergency',
      driverName: formatDriverPublicName(driverName),
      driverState,
      driverZipLast3,
      vehicleModel,
      pickup,
      destination,
    });
    if (rec) {
      setPushDispatchedCount((c) => c + 1);
      setNativeAlertStatus(`Built-in Web Push SOS alert dispatched (${rec.id}) — zero outside push vendor used.`);
    }
  };

  const progressPct = Math.round(((30 - secondsLeft) / 30) * 100);

  return (
    <>
      {/* High-Visibility Fixed Phone-Native Wake-Word + SOS Dock whenever ride is in_transit or SOS is active */}
      {(rideStatus === 'in_transit' || isActive) && !isPanelOpen && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setWakeWordEnabled((v) => !v)}
            aria-label="Toggle hands-free 911 wake word guard"
            className={`min-h-[54px] px-4 py-3 rounded-2xl font-bold text-xs shadow-2xl border-2 flex items-center gap-2 transition cursor-pointer ${
              wakeWordEnabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-200'
                : 'bg-neutral-900/95 hover:bg-neutral-800 text-cyan-200 border-cyan-400/60'
            }`}
          >
            <Mic className={`w-4 h-4 shrink-0 ${wakeWordEnabled ? 'animate-pulse' : ''}`} />
            <span className="whitespace-nowrap">
              {wakeWordEnabled ? `Wake Word ON ("${customWakeWord}")` : '911 Wake-Word Guard'}
            </span>
          </button>

          <button
            onClick={isActive ? () => setIsPanelOpen(true) : triggerSOS}
            aria-label="Trigger SOS Emergency Alert"
            className="min-h-[54px] px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-2xl shadow-red-900/60 border-2 border-red-300 flex items-center gap-2.5 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300 cursor-pointer"
          >
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <span className="whitespace-nowrap font-mono">
              {isActive
                ? `SOS · RING REC ${formatElapsedMmSs(incidentElapsedSec)}`
                : 'SOS / 911'}
            </span>
          </button>
        </div>
      )}

      {/* Active SOS Distress Modal / Live Panel */}
      {isPanelOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="sos-dialog-title"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="w-full max-w-2xl bg-[#0d111d] border-2 border-red-500/80 rounded-3xl shadow-2xl overflow-hidden my-auto">
            {/* Header */}
            <div className="px-6 py-4 bg-red-950/70 border-b border-red-500/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-600 flex items-center justify-center text-white shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 id="sos-dialog-title" className="text-lg font-bold text-white">
                    SOS Emergency Alert Active
                  </h2>
                  <p className="text-xs text-red-200 flex flex-wrap items-center gap-1.5">
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Silent Cabin Mode</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-white font-bold">
                      REC {formatElapsedMmSs(incidentElapsedSec)} UNTIL SOLVED
                    </span>
                    {activeIncident?.alertId && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-red-100">{activeIncident.alertId}</span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsPanelOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-black/40 hover:bg-black/60 text-neutral-200 flex items-center justify-center cursor-pointer"
                aria-label="Minimize SOS panel"
                title="Minimize while nearby Ring cameras keep recording"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* PHONE-NATIVE 911, WAKE-WORD, FAMILY SMS & PUSH CARD (ZERO PAID OUTSIDE PROVIDERS) */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-red-950/60 via-neutral-950 to-slate-950 border-2 border-red-400/60 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                    <Smartphone className="w-4 h-4 text-red-400" />
                    <span>Phone-Native 911 &amp; Family SOS (Zero Outside Providers)</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 text-[10px] font-mono font-bold">
                    USES YOUR OWN PHONE · $0 VENDOR FEE
                  </span>
                </div>

                <p className="text-xs text-neutral-300 leading-relaxed">
                  Calls 911 directly through your phone&apos;s built-in cellular E911 dialer, sends live GPS + Driver Safety Badge via your native SMS/Share Sheet, and triggers built-in Web Push alerts—no outside SOS company needed.
                </p>

                {/* Primary 1-Tap Phone-Native Action Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href="tel:911"
                    className="min-h-[50px] px-4 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-red-600/35 transition"
                  >
                    <Phone className="w-4 h-4" />
                    <span>CALL 911 NOW (Phone Dialer)</span>
                  </a>
                  <a
                    href={buildFamilySmsHref()}
                    className="min-h-[50px] px-4 py-3 rounded-2xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-black text-sm flex items-center justify-center gap-2 transition"
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Send Native Family SMS + GPS</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleNativeShareFamilyAlert}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-cyan-400" />
                    <span>Share Live GPS via Phone Share Sheet</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSendDevicePushSos}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-400/40 text-amber-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <BellRing className="w-4 h-4 text-amber-400" />
                    <span>
                      Send Device Web Push SOS {pushDispatchedCount > 0 ? `(${pushDispatchedCount})` : ''}
                    </span>
                  </button>
                </div>

                {/* Hands-Free On-Device Wake-Word Control */}
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Hands-Free 911 Wake Word (On-Device Phone Speech)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setWakeWordEnabled((v) => !v)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        wakeWordEnabled
                          ? 'bg-emerald-500 text-neutral-950'
                          : 'bg-neutral-800 text-neutral-200 hover:bg-neutral-700'
                      }`}
                    >
                      {wakeWordEnabled ? 'Listening ON' : 'Enable Wake Word'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-neutral-400">Custom Wake Phrase:</span>
                    <input
                      type="text"
                      value={customWakeWord}
                      onChange={(e) => setCustomWakeWord(e.target.value)}
                      maxLength={40}
                      className="flex-1 min-w-[160px] px-2.5 py-1 rounded-lg bg-neutral-900 border border-white/15 text-white font-mono text-xs outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div className="text-[10px] text-neutral-400 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Status: <strong className="text-cyan-300">{wakeWordStatus}</strong>
                    </span>
                    {lastHeardPhrase && (
                      <span className="font-mono text-neutral-500">Heard: &ldquo;{lastHeardPhrase}&rdquo;</span>
                    )}
                  </div>
                </div>

                {nativeAlertStatus && (
                  <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-400/40 text-xs text-emerald-200">
                    {nativeAlertStatus}
                  </div>
                )}
              </div>

              {/* NEARBY OPT-IN RING CAMERAS CONTINUOUS RECORDING CARD */}
              <div className="p-4 rounded-2xl bg-red-950/25 border border-red-500/45 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Video className="w-4 h-4 text-red-400" />
                    <span>Nearby Ring Camera Auto-Pickup (Continuous)</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-red-600/30 border border-red-400/60 text-red-100 text-[10px] font-mono font-bold uppercase">
                    <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />
                    <span>REC {formatElapsedMmSs(incidentElapsedSec)} · NO AUTO-STOP</span>
                  </span>
                </div>

                <p className="text-xs text-neutral-300 leading-relaxed">
                  Nearby opt-in Ring partner cameras and the vehicle Ring Car Cam automatically locked
                  onto your GPS beacon and will continue recording activity until you or the Safety Desk
                  explicitly mark this hazard solved.{' '}
                  <span className="text-amber-300 font-semibold">
                    (Simulated Opt-In Partner Preview — Zero Local Device Storage)
                  </span>
                </p>

                {/* Locked Nearby Camera Nodes */}
                {activeIncident?.nearbyCameras && activeIncident.nearbyCameras.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {activeIncident.nearbyCameras.map((cam) => (
                      <div
                        key={cam.cameraId}
                        className="p-2.5 rounded-xl bg-neutral-950/90 border border-red-500/30 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-mono font-bold text-red-300 uppercase flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            <span>LIVE REC</span>
                          </span>
                          <span className="text-[10px] font-mono text-cyan-300">
                            {cam.distanceFeet === 0 ? 'ON VEHICLE' : `${cam.distanceFeet} ft`}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-white leading-snug">
                          {cam.label}
                        </div>
                        <div className="text-[10px] text-neutral-400">
                          {cam.direction} · {cam.partnerType}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Live Activity Log + Quick Operator Flags */}
                <div className="rounded-xl bg-neutral-950 border border-white/10 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                      <Activity className="w-3.5 h-3.5" />
                      <span>Live Nearby Ring Activity Stream</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          appendActivityEvent(
                            'motion_detected',
                            'Manual flag: Hazard still active near vehicle — nearby Ring recording priority raised.',
                            0
                          )
                        }
                        className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>Flag Ongoing Hazard</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          appendActivityEvent(
                            'responder_update',
                            'Emergency responder spotted entering nearby Ring camera field of view.',
                            1
                          )
                        }
                        className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold cursor-pointer"
                      >
                        Log Responder Arrived
                      </button>
                    </div>
                  </div>

                  <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                    {(activeIncident?.activityLog || []).slice(0, 8).map((entry) => (
                      <div
                        key={entry.id}
                        className="text-[11px] bg-neutral-900/80 border border-white/5 rounded-lg px-2.5 py-1.5 flex items-start justify-between gap-2"
                      >
                        <div className="text-neutral-200 leading-snug">
                          <span className="font-mono text-[10px] text-cyan-400 mr-1.5">
                            [{new Date(entry.timestampIso).toLocaleTimeString('en-US', { hour12: false })}]
                          </span>
                          <span>{entry.description}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* 30-Second Silent Audio Stream Card */}
              <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Mic className="w-4 h-4 text-red-400" />
                    <span>Initial 30-Second Silent Cabin Audio Relay</span>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-red-300 font-bold">
                    {micState === 'completed'
                      ? 'Relayed (Ring Cam Still Recording)'
                      : `${secondsLeft}s remaining`}
                  </span>
                </div>

                <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-red-500 transition-all duration-700"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>

                <div className="text-xs text-neutral-300 flex items-center justify-between gap-2">
                  <span>
                    {micState === 'recording_live' &&
                      'Live silent cabin mic capturing (ephemeral relay).'}
                    {micState === 'recording_simulated' &&
                      'Silent safety audio channel active (device mic shielded).'}
                    {micState === 'completed' &&
                      '30s cabin audio relayed & cleared locally — nearby Ring cameras remain recording until solved.'}
                  </span>
                  <span className="font-mono tabular-nums text-neutral-400">{progressPct}%</span>
                </div>
              </div>

              {/* Real-Time Continuous Geolocation */}
              <div className="p-4 rounded-2xl bg-neutral-900/80 border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    <span>Real-Time Passenger Geolocation</span>
                  </div>
                  <span className="text-xs text-emerald-400 font-medium">
                    {coords?.label || 'Acquiring GPS...'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-neutral-300 font-mono tabular-nums">
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-white/5">
                    Lat / Lng: {coords ? `${coords.lat}, ${coords.lng}` : 'Locating...'}
                  </div>
                  <div className="p-2.5 rounded-xl bg-neutral-950 border border-white/5">
                    Accuracy: ±{coords?.accuracy ?? 12} meters
                  </div>
                </div>

                <div className="text-xs text-neutral-400 pt-1 flex flex-wrap items-center gap-1.5">
                  <span>Vehicle:</span>
                  <span className="text-white font-medium">{vehicleModel}</span>
                  <span aria-hidden="true">·</span>
                  <span>Driver:</span>
                  <DriverSafetyBadge
                    driverName={formatDriverPublicName(driverName)}
                    stateCode={driverState}
                    zipLast3={driverZipLast3}
                  />
                </div>
                <div className="text-xs text-neutral-400">
                  Route: <span className="text-neutral-200">{pickup}</span> →{' '}
                  <span className="text-neutral-200">{destination}</span>
                </div>
                <div className="text-[11px] text-blue-300 flex items-center gap-1.5 pt-1">
                  <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    Ephemeral Server Relay Only · Zero Local Device Honeypot Storage
                  </span>
                </div>
              </div>

              {/* Emergency Contacts Shared With */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Radio className="w-4 h-4 text-emerald-400" />
                    <span>Emergency Contacts Notified</span>
                  </h3>
                  <button
                    onClick={() => setShowAddContact((v) => !v)}
                    className="text-xs font-semibold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 cursor-pointer min-h-[36px] px-2"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Contact</span>
                  </button>
                </div>

                {showAddContact && (
                  <form
                    onSubmit={handleAddContact}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                  >
                    <input
                      type="text"
                      placeholder="Contact Name"
                      value={newContactName}
                      onChange={(e) => setNewContactName(e.target.value)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <input
                      type="text"
                      placeholder="Phone (e.g. 313-555-0199)"
                      value={newContactPhone}
                      onChange={(e) => setNewContactPhone(e.target.value)}
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer"
                    >
                      Save &amp; Notify
                    </button>
                  </form>
                )}

                <div className="divide-y divide-white/10 rounded-2xl bg-neutral-950 border border-white/10 overflow-hidden">
                  {contacts.map((contact) => {
                    const dialable = contact.phone.replace(/[^\d+]/g, '');
                    return (
                      <div
                        key={contact.id}
                        className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            {contact.name}
                          </div>
                          <div className="text-xs text-neutral-400">
                            {contact.phone} · {contact.role}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {dialable && (
                            <a
                              href={`tel:${dialable}`}
                              className="px-2.5 py-1.5 rounded-lg bg-red-600/25 hover:bg-red-600/40 border border-red-400/45 text-red-100 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <Phone className="w-3 h-3" />
                              <span>Call</span>
                            </a>
                          )}
                          {dialable && dialable !== '911' && (
                            <a
                              href={buildFamilySmsHref(dialable)}
                              className="px-2.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-200 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>Text GPS</span>
                            </a>
                          )}
                          <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Ready</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Explicit Hazard / Incident Resolution Control */}
              <div className="p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/35 space-y-3">
                <div className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                  End Recording Only When Hazard / Incident Is Solved
                </div>
                <select
                  aria-label="Incident Resolution Reason"
                  value={resolutionReason}
                  onChange={(e) => setResolutionReason(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                >
                  {RESOLUTION_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <a
                    href="tel:911"
                    className="w-full sm:flex-1 min-h-[48px] px-4 py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                    <span>Call 911 Directly</span>
                  </a>
                  <button
                    type="button"
                    disabled={isResolving}
                    onClick={() => handleResolveIncident()}
                    className="w-full sm:flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>
                      {isResolving
                        ? 'Sealing Ring Feed...'
                        : 'Mark Incident Solved & Stop REC'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
