import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Car,
  Tv,
  Radio,
  Layers,
  ShieldCheck,
  ShieldAlert,
  Navigation,
  MapPin,
  Volume2,
  VolumeX,
  Bot,
  CreditCard,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  HeartPulse,
  Zap,
  UserCheck,
  Smartphone,
  BadgeCheck,
  RadioTower,
  FileText,
  Phone,
  Accessibility,
  Mic,
  Video
} from 'lucide-react';
import { PWAInstallButton } from './components/PWAInstallButton';
import { TearsChannelModal } from './components/TearsChannelModal';
import { TeaRadioModal } from './components/TeaRadioModal';
import { CorporateAuthModal } from './components/CorporateAuthModal';
import { FinancialProjectionsModal } from './components/FinancialProjectionsModal';
import { AppSuiteSelectorModal, ALL_APPS } from './components/AppSuiteSelectorModal';
import { DriverPortalView } from './components/DriverPortalView';
import { CrossPlatformGuideModal } from './components/CrossPlatformGuideModal';
import { IdentityRegistrationModal, UserProfile } from './components/IdentityRegistrationModal';
import { BillboardShowcase } from './components/BillboardShowcase';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  registerBackgroundSafetySync,
  requestTripWakeLock,
  setStearSafeAppBadge,
} from './utils/pwaCapabilities';
import { TearsChannelView } from './components/TearsChannelView';
import { TeaRadioView } from './components/TeaRadioView';
import { MyChannelStudioView } from './components/MyChannelStudioView';
import { CommercialContractModal } from './components/CommercialContractModal';
import { SOSEmergencyAlert } from './components/SOSEmergencyAlert';
import { SafetyScorecard } from './components/SafetyScorecard';
import { TripProgressStepper } from './components/TripProgressStepper';
import { SmartEcosystemModal } from './components/SmartEcosystemModal';
import { TripHistoryPortal } from './components/TripHistoryPortal';
import type { TripServiceType } from './types/ringAndTrips';

interface RideBooking {
  pickup: string;
  destination: string;
  vehicleType: 'human' | 'autonomous';
  serviceType: 'standard' | 'ev' | 'wheelchair_nemt' | 'delivery';
  paymentMethod: 'personal_card' | 'corporate_account' | 'cash_wallet';
  corporatePurpose: 'business' | 'personal';
  isCorporateAuthorized: boolean;
  status: 'idle' | 'matching' | 'in_transit' | 'completed';
  price: string;
  driverName: string;
  driverRating: number;
  vehicleModel: string;
  eta: string;
}

export default function App() {
  // Primary standalone app is STEARSafe Mobility; TEARS TV, TEA Radio & My Channel are accessible options
  const [pwaMode, setPwaMode] = useState<'mobility' | 'tears_tv' | 'tea_radio' | 'my_channel'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (view === 'tv') return 'tears_tv';
      if (view === 'radio') return 'tea_radio';
      if (view === 'mychannel' || view === 'channel' || view === 'studio') return 'my_channel';
    }
    return 'mobility';
  });

  // Navigation, Accessibility & Smart TV Mode
  const [isDriverMode, setIsDriverMode] = useState<boolean>(false);
  const [activeVoiceAssistance, setActiveVoiceAssistance] = useState<boolean>(true);
  const [smartTvMode, setSmartTvMode] = useState<boolean>(false);
  const [sosTriggerCount, setSosTriggerCount] = useState<number>(0);

  // Modals state
  const [showTearsTvModal, setShowTearsTvModal] = useState<boolean>(false);
  const [showTeaRadioModal, setShowTeaRadioModal] = useState<boolean>(false);
  const [showAppSuiteModal, setShowAppSuiteModal] = useState<boolean>(false);
  const [showCorpAuthModal, setShowCorpAuthModal] = useState<boolean>(false);
  const [showProjectionsModal, setShowProjectionsModal] = useState<boolean>(false);
  const [showPlatformModal, setShowPlatformModal] = useState<boolean>(false);
  const [showRegistrationModal, setShowRegistrationModal] = useState<boolean>(false);
  const [showContractModal, setShowContractModal] = useState<boolean>(false);
  const [showSmartEcoModal, setShowSmartEcoModal] = useState<boolean>(false);
  const [smartEcoInitialTab, setSmartEcoInitialTab] = useState<'tv_alexa' | 'ring' | 'adp' | 'store_kit'>('tv_alexa');
  const [tripHistoryRefreshKey, setTripHistoryRefreshKey] = useState<number>(0);
  const bookingCardRef = useRef<HTMLDivElement | null>(null);

  // Ephemeral User Identity State (Zero Local-Device Honeypot Storage)
  const [userProfile, setUserProfile] = useState<UserProfile | null>({
    isRegistered: true,
    fullName: 'Jeanell Detroit',
    email: 'support@tearschannel.online',
    phone: '(313) 510-3610',
    dob: '1992-06-15',
    age: 34,
    isAdult: true,
    accountType: 'adult_independent',
    govtIdType: 'driver_license',
    govtIdNumber: 'M-482-990-128',
    faceVerified: true,
    govtIdVerified: true,
    verifiedAt: new Date().toISOString(),
  });

  // Booking & Ride State
  const [rideState, setRideState] = useState<RideBooking>({
    pickup: 'STEARSafe Detroit HQ (Woodward Ave)',
    destination: 'Detroit Metro Airport (DTW)',
    vehicleType: 'human',
    serviceType: 'standard',
    paymentMethod: 'personal_card',
    corporatePurpose: 'business',
    isCorporateAuthorized: false,
    status: 'idle',
    price: '$24.50',
    driverName: 'Jeanell (STEARSafe Elite Pilot)',
    driverRating: 5.0,
    vehicleModel: '2024 Chevrolet Bolt EV (Plate: STR-SAFE)',
    eta: '4 mins',
  });

  const [notification, setNotification] = useState<string | null>(null);

  // Handle PWA Manifest App Capabilities on launch:
  // shortcuts (?view=driver|ring), share_target (?share_text=...), protocol_handlers (?protocol=web+stearsafe://...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const view = params.get('view');
    const protocolRaw = params.get('protocol');
    const sharedText = params.get('share_text') || params.get('share_title') || '';

    if (view === 'driver') {
      setPwaMode('mobility');
      setIsDriverMode(true);
    } else if (view === 'ring') {
      setPwaMode('mobility');
      setSmartEcoInitialTab('ring');
      setShowSmartEcoModal(true);
    }

    if (sharedText.trim().length > 0) {
      const cleanedDest = sharedText.replace(/[<>]/g, '').trim().slice(0, 120);
      setRideState((prev) => ({ ...prev, destination: cleanedDest }));
      setNotification(`Shared destination loaded via PWA Share Target: ${cleanedDest}`);
    }

    if (protocolRaw) {
      const normalized = protocolRaw.toLowerCase();
      if (normalized.includes('driver')) {
        setPwaMode('mobility');
        setIsDriverMode(true);
      } else if (normalized.includes('ring')) {
        setSmartEcoInitialTab('ring');
        setShowSmartEcoModal(true);
      } else if (normalized.includes('tv')) {
        setPwaMode('tears_tv');
      } else if (normalized.includes('radio')) {
        setPwaMode('tea_radio');
      }
    }

    // Register lightweight background sync heartbeat when supported
    registerBackgroundSafetySync().catch(() => {});
  }, []);

  // Keep Screen Wake Lock & OS App Badge active while ride is in_transit
  useEffect(() => {
    let releaseWakeLock: (() => Promise<void>) | null = null;
    if (rideState.status === 'in_transit') {
      setStearSafeAppBadge(1).catch(() => {});
      requestTripWakeLock().then((releaser) => {
        releaseWakeLock = releaser;
      });
    } else {
      setStearSafeAppBadge(0).catch(() => {});
    }
    return () => {
      if (releaseWakeLock) {
        releaseWakeLock().catch(() => {});
      }
    };
  }, [rideState.status]);

  // Toggle html.smart-tv-mode for Large-Text & TV D-Pad Focus Rings
  useEffect(() => {
    if (smartTvMode) {
      document.documentElement.classList.add('smart-tv-mode');
    } else {
      document.documentElement.classList.remove('smart-tv-mode');
    }
  }, [smartTvMode]);

  // Smart TV 2D Geometric Spatial D-Pad, Escape/Back & MediaPlayPause Navigation
  useEffect(() => {
    const handleRemoteKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSmartEcoModal(false);
        setShowTearsTvModal(false);
        setShowTeaRadioModal(false);
        setShowAppSuiteModal(false);
        setShowCorpAuthModal(false);
        setShowProjectionsModal(false);
        setShowPlatformModal(false);
        setShowRegistrationModal(false);
        setShowContractModal(false);
        return;
      }

      if (e.key === 'MediaPlayPause') {
        e.preventDefault();
        setPwaMode((prev) => (prev === 'tea_radio' ? 'tears_tv' : 'tea_radio'));
        return;
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        const focusables = Array.from(
          document.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => {
          const rect = el.getBoundingClientRect();
          return el.offsetParent !== null && rect.width > 0 && rect.height > 0;
        });

        if (focusables.length === 0) return;
        const activeEl = document.activeElement as HTMLElement | null;
        if (!activeEl || !focusables.includes(activeEl)) {
          e.preventDefault();
          focusables[0]?.focus();
          return;
        }

        const curr = activeEl.getBoundingClientRect();
        const currX = curr.left + curr.width / 2;
        const currY = curr.top + curr.height / 2;

        let bestEl: HTMLElement | null = null;
        let bestScore = Infinity;

        for (const candidate of focusables) {
          if (candidate === activeEl) continue;
          const rect = candidate.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const dx = cx - currX;
          const dy = cy - currY;

          let inDirection = false;
          let primaryDist = 0;
          let crossDist = 0;

          if (e.key === 'ArrowRight' && dx > 8) {
            inDirection = true;
            primaryDist = dx;
            crossDist = Math.abs(dy);
          } else if (e.key === 'ArrowLeft' && dx < -8) {
            inDirection = true;
            primaryDist = -dx;
            crossDist = Math.abs(dy);
          } else if (e.key === 'ArrowDown' && dy > 8) {
            inDirection = true;
            primaryDist = dy;
            crossDist = Math.abs(dx);
          } else if (e.key === 'ArrowUp' && dy < -8) {
            inDirection = true;
            primaryDist = -dy;
            crossDist = Math.abs(dx);
          }

          if (!inDirection) continue;
          const score = primaryDist + crossDist * 2.2;
          if (score < bestScore) {
            bestScore = score;
            bestEl = candidate;
          }
        }

        e.preventDefault();
        if (bestEl) {
          bestEl.focus();
          bestEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else {
          const idx = focusables.indexOf(activeEl);
          const fallback =
            e.key === 'ArrowRight' || e.key === 'ArrowDown'
              ? focusables[(idx + 1) % focusables.length]
              : focusables[(idx - 1 + focusables.length) % focusables.length];
          fallback?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleRemoteKeyDown);
    return () => window.removeEventListener('keydown', handleRemoteKeyDown);
  }, []);

  // MediaSession API integration for car Bluetooth, lockscreen & Smart TV playback
  useEffect(() => {
    if ('mediaSession' in navigator) {
      if (pwaMode === 'tea_radio') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Signed, Sealed, Delivered (I’m Yours)',
          artist: 'Stevie Wonder • TEA Radio 98.7 FM',
          album: 'T.E.A.R.S. Network Detroit',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      } else if (pwaMode === 'tears_tv') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'Detroit Community Spotlight & Mobility Hour',
          artist: 'T.E.A.R.S. Channel 24/7 OTT (#1002)',
          album: 'T.E.A.R.S. Broadcast Network',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      } else if (pwaMode === 'my_channel') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: "Jeanell's Detroit Broadcaster Control Room",
          artist: 'T.E.A.R.S. Channel & TEA Radio Master Feed',
          album: 'T.E.A.R.S. Network Detroit',
          artwork: [
            { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        });
      }
    }
  }, [pwaMode]);

  // Friendly 1.0x Voice Narrator (strictly rate = 1.0)
  const speakText = useCallback(
    (text: string) => {
      if (!activeVoiceAssistance || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.lang = 'en-US';
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore speech synthesis errors
      }
    },
    [activeVoiceAssistance]
  );

  const showToast = useCallback(
    (msg: string, voice = true) => {
      setNotification(msg);
      if (voice) speakText(msg);
      setTimeout(() => setNotification(null), 5000);
    },
    [speakText]
  );

  // Handle ride request action
  const handleRequestRide = useCallback(() => {
    if (!userProfile?.isRegistered || !userProfile?.faceVerified || !userProfile?.govtIdVerified) {
      setShowRegistrationModal(true);
      showToast('Identity verification required: Passengers must register with Government ID and 3D FaceMatch.', true);
      return;
    }

    if (
      rideState.paymentMethod === 'corporate_account' &&
      rideState.corporatePurpose === 'personal' &&
      !rideState.isCorporateAuthorized
    ) {
      setShowCorpAuthModal(true);
      showToast('Prior authorization is required for personal rides on corporate accounts.', true);
      return;
    }

    setRideState((prev) => ({ ...prev, status: 'matching' }));
    showToast('Connecting to nearest certified STEARSafe driver...', true);

    setTimeout(() => {
      setRideState((prev) => ({ ...prev, status: 'in_transit' }));
      showToast(
        `Driver ${rideState.driverName} is on the way in a ${rideState.vehicleModel}. ETA is ${rideState.eta}.`,
        true
      );
    }, 2500);
  }, [userProfile, rideState, showToast]);

  const handleCancelRide = () => {
    setRideState((prev) => ({ ...prev, status: 'idle' }));
    showToast('Ride cancelled safely.', true);
  };

  const handleCompleteTrip = async () => {
    setRideState((prev) => ({ ...prev, status: 'completed' }));
    showToast('You have arrived safely at your destination. Trip logged with FICO® Drive Score.', true);

    try {
      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickup: rideState.pickup,
          destination: rideState.destination,
          driverName: rideState.driverName,
          vehicleModel: rideState.vehicleModel,
          fare: rideState.price,
          serviceType: rideState.serviceType,
          ficoDriveScore: 824,
        }),
      });
      if (res.ok) {
        setTripHistoryRefreshKey((k) => k + 1);
      }
    } catch {
      // Ephemeral session continues cleanly if network is unreachable
    }

    setTimeout(() => {
      setRideState((prev) => ({ ...prev, status: 'idle' }));
    }, 3500);
  };

  const handleRebookRoute = (
    pickup: string,
    destination: string,
    serviceType: TripServiceType
  ) => {
    const priceByService: Record<TripServiceType, string> = {
      standard: '$24.50',
      ev: '$26.00',
      wheelchair_nemt: '$28.00',
      delivery: '$18.00',
    };
    setRideState((prev) => ({
      ...prev,
      pickup,
      destination,
      serviceType,
      price: priceByService[serviceType],
      status: 'idle',
    }));
    showToast(`Loaded route to ${destination} in Rider Booking.`, false);
    bookingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const openEcosystemHub = (tab: 'tv_alexa' | 'ring' | 'adp' | 'store_kit') => {
    setSmartEcoInitialTab(tab);
    setShowSmartEcoModal(true);
  };

  // Handle Alexa / Smart TV Voice Remote commands (Rider & Driver Portals)
  const handleVoiceCommand = (rawCommand: string) => {
    const cmd = rawCommand.toLowerCase();
    if (cmd.includes('sos') || cmd.includes('help') || cmd.includes('emergency')) {
      setPwaMode('mobility');
      setSosTriggerCount((c) => c + 1);
      return;
    }
    if (cmd.includes('driver') || cmd.includes('cockpit') || cmd.includes('online')) {
      setPwaMode('mobility');
      setIsDriverMode(true);
      showToast('Voice command executed: Opened STEARSafe Driver Cockpit.', true);
      return;
    }
    if (cmd.includes('radio') || cmd.includes('music') || cmd.includes('98.7')) {
      setPwaMode('tea_radio');
      showToast('Voice command executed: Tuned to TEA Radio Detroit.', true);
      return;
    }
    if (cmd.includes('tv') || cmd.includes('tears') || cmd.includes('channel')) {
      setPwaMode('tears_tv');
      showToast('Voice command executed: Opened T.E.A.R.S. Channel 24/7 Live TV.', true);
      return;
    }
    if (cmd.includes('book') || cmd.includes('ride')) {
      setPwaMode('mobility');
      setIsDriverMode(false);
      handleRequestRide();
      return;
    }
    showToast(`Voice command received: "${rawCommand}"`, true);
  };

  // Handle My Apps selection
  const handleSelectApp = (appId: string) => {
    if (appId === 'APP-02') {
      setPwaMode('tears_tv');
      speakText('Switching to T.E.A.R.S. Channel 24/7 Live Television.');
    } else if (appId === 'APP-03') {
      setPwaMode('tea_radio');
      speakText('Switching to TEA Radio Network.');
    } else if (appId === 'APP-10') {
      setShowProjectionsModal(true);
    } else {
      const app = ALL_APPS.find((a) => a.id === appId);
      showToast(`Opening ${app?.name || appId} in standalone mode.`, true);
    }
  };

  return (
    <div className="min-h-screen bg-[#050811] text-white flex flex-col font-sans selection:bg-cyan-500 selection:text-black">
      {/* 1. CLEAN, ALL-AGES TOP NAVIGATION HEADER (3-Zone Structure) */}
      <header className="sticky top-0 z-40 bg-[#070b16]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Zone 1: STEARSafe Individual Brand Identity */}
          <button
            onClick={() => {
              setPwaMode('mobility');
              speakText('Home: STEARSafe Mobility Portal.');
            }}
            className="flex items-center gap-3 text-left shrink-0 cursor-pointer rounded-xl py-1 pr-2"
            aria-label="STEARSafe Home"
          >
            <img
              src="/assets/aistudio/512_512_tears_logo_dd2c59df.png"
              alt="STEARSafe Seal"
              referrerPolicy="no-referrer"
              className="w-10 h-10 object-contain shrink-0"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/tears-logo-512.png';
              }}
            />
            <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
              STEARSafe
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav aria-label="Main Navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              onClick={() => {
                setPwaMode('mobility');
                speakText('STEARSafe Rider and Driver Portal.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'mobility'
                  ? 'border-cyan-400 text-white font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              Rides & Safety
            </button>

            <button
              onClick={() => {
                setPwaMode('tears_tv');
                speakText('Opened T.E.A.R.S. Channel Television.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'tears_tv'
                  ? 'border-amber-400 text-amber-300 font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              T.E.A.R.S. TV
            </button>

            <button
              onClick={() => {
                setPwaMode('tea_radio');
                speakText('Opened TEA Radio Detroit.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'tea_radio'
                  ? 'border-orange-400 text-orange-300 font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              TEA Radio
            </button>

            <button
              onClick={() => {
                setPwaMode('my_channel');
                speakText('Opened My Channel Broadcaster Studio.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'my_channel'
                  ? 'border-red-400 text-red-300 font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              My Channel
            </button>

            <button
              onClick={() => openEcosystemHub('ring')}
              className="min-h-[44px] px-1 border-b-2 border-transparent text-neutral-400 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ring &amp; Alexa
            </button>
          </nav>

          {/* Zone 3: Primary Action — Floating SOS EMERGENCY Button + Install */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => {
                setSosTriggerCount((c) => c + 1);
              }}
              aria-label="SOS Emergency Alert"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-red-900/40 transition-all cursor-pointer active:scale-95 whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>SOS EMERGENCY</span>
            </button>

            <div className="hidden sm:block">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Quick Navigation Strip (Easy Large Targets for All Ages) */}
      <div className="md:hidden bg-[#090e1c] border-b border-white/10 px-3 py-2 flex items-center gap-2 overflow-x-auto">
        {[
          { id: 'mobility' as const, label: 'STEARSafe Rides', icon: Car },
          { id: 'tears_tv' as const, label: 'T.E.A.R.S. TV', icon: Tv },
          { id: 'tea_radio' as const, label: 'TEA Radio', icon: Radio },
          { id: 'my_channel' as const, label: 'My Channel', icon: RadioTower },
        ].map((item) => {
          const Icon = item.icon;
          const active = pwaMode === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setPwaMode(item.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-cyan-500 text-neutral-950'
                  : 'bg-neutral-900 text-neutral-300 border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. TOAST NOTIFICATION BANNER */}
      {notification && (
        <div
          role="status"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#0b1326] border border-cyan-500/50 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 max-w-md"
        >
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-sm font-medium">{notification}</span>
        </div>
      )}

      {/* 3. MAIN VIEW CONTAINER */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-4 sm:p-6 space-y-6">
        {/* VIEW 1: STEARSAFE INDIVIDUAL APP (DEFAULT) */}
        {pwaMode === 'mobility' && (
          <div className="space-y-6">
            {/* Clean Workspace Utility & Accessibility Bar (Easy for All Ages) */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#0b1120] border border-white/10 rounded-2xl">
              {/* Rider vs Driver Segmented Toggle */}
              <div className="flex items-center gap-1.5 bg-neutral-950 p-1 rounded-xl border border-white/10 w-full sm:w-auto">
                <button
                  onClick={() => {
                    setIsDriverMode(false);
                    speakText('Switched to Rider Portal.');
                  }}
                  className={`flex-1 sm:flex-initial min-h-[44px] px-5 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${
                    !isDriverMode
                      ? 'bg-cyan-500 text-neutral-950'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <Car className="w-4 h-4" />
                  <span>Rider Portal</span>
                </button>
                <button
                  onClick={() => {
                    setIsDriverMode(true);
                    speakText('Switched to Driver Portal.');
                  }}
                  className={`flex-1 sm:flex-initial min-h-[44px] px-5 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap ${
                    isDriverMode
                      ? 'bg-emerald-500 text-neutral-950'
                      : 'text-neutral-300 hover:text-white hover:bg-neutral-800/60'
                  }`}
                >
                  <Navigation className="w-4 h-4" />
                  <span>Driver Portal</span>
                </button>
              </div>

              {/* All-Ages Accessibility, Voice, Smart TV, ID & Tools */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => {
                    setSmartTvMode((v) => !v);
                    speakText(
                      smartTvMode
                        ? 'Standard display size restored.'
                        : 'Large text and Smart TV remote navigation enabled.'
                    );
                  }}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    smartTvMode
                      ? 'bg-amber-400 text-neutral-950 border-amber-300'
                      : 'bg-neutral-950 border-white/10 text-neutral-200 hover:border-cyan-400/50'
                  }`}
                  title="Toggle Large Text & Smart TV Remote Focus Mode"
                >
                  <Accessibility className="w-4 h-4" />
                  <span>{smartTvMode ? 'Large Text / TV: On' : 'Large Text / TV'}</span>
                </button>

                <button
                  onClick={() => openEcosystemHub('ring')}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-950 border border-white/10 hover:border-blue-400/50 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Mic className="w-4 h-4 text-blue-400" />
                  <span>Ring · Alexa · ADP</span>
                </button>

                <button
                  onClick={() => {
                    setActiveVoiceAssistance(!activeVoiceAssistance);
                    showToast(
                      activeVoiceAssistance
                        ? 'Voice Reader Muted.'
                        : 'Voice Reader Active at normal speed.',
                      !activeVoiceAssistance
                    );
                  }}
                  className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-neutral-950 border border-white/10 hover:border-white/25 text-neutral-300 hover:text-white flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
                  aria-label={activeVoiceAssistance ? 'Mute voice assistance' : 'Enable voice assistance'}
                  title={activeVoiceAssistance ? 'Voice Reader On' : 'Voice Reader Off'}
                >
                  {activeVoiceAssistance ? (
                    <Volume2 className="w-4 h-4 text-cyan-400" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-neutral-500" />
                  )}
                  <span className="hidden sm:inline">{activeVoiceAssistance ? 'Voice On' : 'Muted'}</span>
                </button>

                <button
                  onClick={() => setShowRegistrationModal(true)}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    userProfile?.isRegistered
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                      : 'bg-red-500/20 border-red-500/40 text-red-200 hover:bg-red-500/30'
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  <span>
                    {userProfile?.accountType === 'teen_sponsored'
                      ? `Teen: ${userProfile.fullName}`
                      : userProfile?.fullName || 'Verify ID'}
                  </span>
                </button>
              </div>
            </div>

            {/* Billboard Showcase */}
            <BillboardShowcase
              onOpenRegister={() => setShowRegistrationModal(true)}
              speakText={speakText}
            />

            {/* Driver Cockpit or Rider Booking Hub */}
            {isDriverMode ? (
              <DriverPortalView
                onOpenTearsTv={() => setPwaMode('tears_tv')}
                onOpenTeaRadio={() => setPwaMode('tea_radio')}
                onOpenAppSuite={() => setShowAppSuiteModal(true)}
                onTriggerSOS={() => setSosTriggerCount((c) => c + 1)}
                onOpenSmartEco={() => openEcosystemHub('tv_alexa')}
                speakText={speakText}
              />
            ) : (
              <div className="space-y-6">
                {/* Visual Trip Progress Stepper during Active In-Transit Rides */}
                {rideState.status === 'in_transit' && (
                  <TripProgressStepper
                    pickup={rideState.pickup}
                    destination={rideState.destination}
                    eta={rideState.eta}
                    driverName={rideState.driverName}
                    onCompleteTrip={handleCompleteTrip}
                  />
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Column: Live Ride Map HUD + Safety Scorecard (FICO Drive Score) */}
                  <section className="lg:col-span-7 flex flex-col gap-6">
                    <div className="relative w-full min-h-[340px] bg-neutral-950 border border-white/10 rounded-3xl overflow-hidden flex flex-col justify-between p-5">
                      <div
                        className="absolute inset-0 opacity-15 pointer-events-none"
                        style={{
                          backgroundImage: 'radial-gradient(circle at 1px 1px, #06b6d4 1px, transparent 0)',
                          backgroundSize: '24px 24px',
                        }}
                      />

                      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-300">
                        <span className="font-medium">GPS Live · Detroit Woodward Corridor</span>
                        <button
                          type="button"
                          onClick={() => openEcosystemHub('ring')}
                          className="font-mono text-blue-300 hover:text-blue-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Ring In-Cabin + Exterior Cam Ready</span>
                        </button>
                      </div>

                      <div className="relative z-10 flex flex-col items-center justify-center my-6">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 border border-cyan-300/60 flex items-center justify-center text-white shadow-xl">
                          {rideState.vehicleType === 'autonomous' ? (
                            <Bot className="w-8 h-8" />
                          ) : (
                            <Car className="w-8 h-8" />
                          )}
                        </div>
                        <div className="mt-3 text-center">
                          <div className="text-base font-bold text-white">{rideState.vehicleModel}</div>
                          <div className="text-xs text-neutral-400 mt-0.5">
                            Pilot: {rideState.driverName} · {rideState.driverRating.toFixed(1)} Rating
                          </div>
                        </div>
                      </div>

                      <div className="relative z-10 bg-neutral-900/90 border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs text-neutral-400">Trip Status</div>
                          <div className="text-sm font-bold text-cyan-300 mt-0.5">
                            {rideState.status === 'idle' && 'Ready for Safe Dispatch'}
                            {rideState.status === 'matching' && 'Matching with verified driver...'}
                            {rideState.status === 'in_transit' && 'In Transit — SOS Protection Active'}
                            {rideState.status === 'completed' && 'Arrived Safely at Destination'}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs text-neutral-400">Estimated Fare</div>
                          <div className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                            {rideState.price}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Live Safety Scorecard & FICO® Drive Score (Recharts Telemetry) */}
                    <SafetyScorecard
                      rideStatus={rideState.status}
                      driverName={rideState.driverName}
                    />
                  </section>

                  {/* Right Column: Clear, All-Ages Ride Booking Card */}
                  <section ref={bookingCardRef} className="lg:col-span-5 flex flex-col gap-5">
                    <div className="p-5 sm:p-6 bg-[#0b1120] border border-white/10 rounded-3xl space-y-5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                          <Car className="w-5 h-5 text-cyan-400" />
                          <span>Book Your Safe Ride</span>
                        </h2>
                        {userProfile?.isRegistered && (
                          <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                            <BadgeCheck className="w-4 h-4" />
                            <span>ID Verified</span>
                          </span>
                        )}
                      </div>

                      {/* Large Accessible Pickup & Destination Inputs */}
                      <div className="space-y-3">
                        <div>
                          <label htmlFor="pickup-input" className="text-xs font-semibold text-neutral-300 block mb-1">
                            Pickup Location
                          </label>
                          <div className="relative">
                            <MapPin className="w-4 h-4 text-emerald-400 absolute left-3.5 top-3.5" />
                            <input
                              id="pickup-input"
                              type="text"
                              value={rideState.pickup}
                              onChange={(e) => setRideState((prev) => ({ ...prev, pickup: e.target.value }))}
                              placeholder="Enter pickup address"
                              className="w-full min-h-[46px] pl-10 pr-3 py-2.5 bg-neutral-950 border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="dest-input" className="text-xs font-semibold text-neutral-300 block mb-1">
                            Destination
                          </label>
                          <div className="relative">
                            <Navigation className="w-4 h-4 text-cyan-400 absolute left-3.5 top-3.5" />
                            <input
                              id="dest-input"
                              type="text"
                              value={rideState.destination}
                              onChange={(e) => setRideState((prev) => ({ ...prev, destination: e.target.value }))}
                              placeholder="Where are you going?"
                              className="w-full min-h-[46px] pl-10 pr-3 py-2.5 bg-neutral-950 border border-white/15 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Fleet Service Selection */}
                      <div>
                        <span className="text-xs font-semibold text-neutral-300 block mb-2">
                          Choose Vehicle Type
                        </span>
                        <div className="grid grid-cols-2 gap-2.5">
                          {[
                            { id: 'standard' as const, name: 'Standard Ride', price: '$24.50', icon: Car },
                            { id: 'ev' as const, name: 'Bolt EV Eco', price: '$26.00', icon: Zap },
                            { id: 'wheelchair_nemt' as const, name: 'Wheelchair NEMT', price: '$28.00', icon: HeartPulse },
                            { id: 'delivery' as const, name: 'Courier Delivery', price: '$18.00', icon: Sparkles },
                          ].map((srv) => {
                            const Icon = srv.icon;
                            const isSel = rideState.serviceType === srv.id;
                            return (
                              <button
                                key={srv.id}
                                onClick={() =>
                                  setRideState((prev) => ({ ...prev, serviceType: srv.id, price: srv.price }))
                                }
                                className={`min-h-[64px] p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                                  isSel
                                    ? 'bg-cyan-500/15 border-cyan-400 text-white'
                                    : 'bg-neutral-950 border-white/10 text-neutral-300 hover:border-white/25'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <Icon className={`w-4 h-4 ${isSel ? 'text-cyan-400' : 'text-neutral-400'}`} />
                                  <span className="text-xs font-bold font-mono tabular-nums text-emerald-400">
                                    {srv.price}
                                  </span>
                                </div>
                                <div className="text-sm font-semibold mt-1.5">{srv.name}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Driver Mode Switch (Human vs Autonomous) */}
                      <div className="p-3.5 bg-neutral-950 border border-white/10 rounded-2xl flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {rideState.vehicleType === 'autonomous' ? (
                            <Bot className="w-5 h-5 text-cyan-400 shrink-0" />
                          ) : (
                            <Car className="w-5 h-5 text-amber-400 shrink-0" />
                          )}
                          <div>
                            <div className="text-sm font-semibold text-white">
                              {rideState.vehicleType === 'autonomous'
                                ? 'Autonomous Self-Driving AV'
                                : 'Verified Human Pilot'}
                            </div>
                            <div className="text-xs text-neutral-400">
                              {rideState.vehicleType === 'autonomous'
                                ? '15% V2X teleoperation discount'
                                : 'Background-checked & BAC verified'}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const next = rideState.vehicleType === 'autonomous' ? 'human' : 'autonomous';
                            setRideState((prev) => ({ ...prev, vehicleType: next }));
                            speakText(
                              next === 'autonomous'
                                ? 'Switched to Autonomous Vehicle.'
                                : 'Switched to Verified Human Driver.'
                            );
                          }}
                          className="min-h-[40px] px-3.5 py-2 bg-neutral-800 hover:bg-neutral-700 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0"
                        >
                          Switch
                        </button>
                      </div>

                      {/* Payment Method & Corporate Account Policy */}
                      <div className="p-4 bg-neutral-950 border border-white/10 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white flex items-center gap-1.5">
                            <CreditCard className="w-4 h-4 text-cyan-400" />
                            <span>Payment Method</span>
                          </span>
                          <span className="text-neutral-400">
                            {rideState.paymentMethod === 'corporate_account' ? 'Corporate Account' : 'Standard'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { id: 'personal_card' as const, label: 'Card' },
                            { id: 'cash_wallet' as const, label: 'Wallet ($50)' },
                            { id: 'corporate_account' as const, label: 'Corporate' },
                          ].map((p) => (
                            <button
                              key={p.id}
                              onClick={() => setRideState((prev) => ({ ...prev, paymentMethod: p.id }))}
                              className={`min-h-[44px] py-2 px-2 rounded-xl text-xs font-semibold border transition-colors text-center cursor-pointer ${
                                rideState.paymentMethod === p.id
                                  ? 'bg-cyan-500/20 border-cyan-400 text-white'
                                  : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        {rideState.paymentMethod === 'corporate_account' && (
                          <div className="p-3 bg-neutral-900 border border-white/10 rounded-xl space-y-2.5">
                            <div className="flex items-center justify-between text-xs text-neutral-300">
                              <span className="font-semibold">Corporate Policy</span>
                              <span className="font-mono text-neutral-400">#CORP-8849-DET</span>
                            </div>

                            <div className="flex gap-2">
                              <button
                                onClick={() => setRideState((prev) => ({ ...prev, corporatePurpose: 'business' }))}
                                className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                  rideState.corporatePurpose === 'business'
                                    ? 'bg-cyan-500 text-neutral-950 border-cyan-400'
                                    : 'bg-neutral-950 text-neutral-300 border-white/10'
                                }`}
                              >
                                Business Travel
                              </button>
                              <button
                                onClick={() => setRideState((prev) => ({ ...prev, corporatePurpose: 'personal' }))}
                                className={`flex-1 min-h-[40px] py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                  rideState.corporatePurpose === 'personal'
                                    ? 'bg-amber-400 text-neutral-950 border-amber-300'
                                    : 'bg-neutral-950 text-neutral-300 border-white/10'
                                }`}
                              >
                                Personal Ride
                              </button>
                            </div>

                            {rideState.corporatePurpose === 'personal' && (
                              <div className="p-3 bg-black/50 border border-amber-500/40 rounded-lg space-y-2 text-xs">
                                <div className="flex items-start gap-2 text-neutral-300">
                                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                  <span>
                                    <strong className="text-amber-300">Prior Authorization Required:</strong> Manager code required for personal rides on corporate accounts.
                                  </span>
                                </div>

                                {rideState.isCorporateAuthorized ? (
                                  <div className="flex items-center justify-between p-2 bg-emerald-950/60 border border-emerald-500/40 rounded-lg text-emerald-300 font-semibold">
                                    <span className="flex items-center gap-1.5">
                                      <CheckCircle2 className="w-4 h-4" />
                                      Authorization Verified
                                    </span>
                                    <button
                                      onClick={() =>
                                        setRideState((prev) => ({ ...prev, isCorporateAuthorized: false }))
                                      }
                                      className="text-xs text-neutral-300 hover:text-white underline cursor-pointer"
                                    >
                                      Reset
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setShowCorpAuthModal(true)}
                                    className="w-full min-h-[42px] py-2 bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                                  >
                                    Verify Manager Authorization
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {rideState.status === 'idle' || rideState.status === 'completed' ? (
                          <button
                            onClick={handleRequestRide}
                            className="w-full min-h-[52px] py-3.5 bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-base rounded-2xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                          >
                            <Car className="w-5 h-5" />
                            <span>Request Safe Ride · {rideState.price}</span>
                          </button>
                        ) : (
                          <button
                            onClick={handleCancelRide}
                            className="w-full min-h-[48px] py-3 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 font-bold text-sm rounded-2xl transition-colors cursor-pointer"
                          >
                            Cancel Active Ride
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                </div>

                {/* RIDER TRIP HISTORY PORTAL (Ephemeral Server Fetch · Zero Local Honeypot) */}
                <TripHistoryPortal
                  refreshTrigger={tripHistoryRefreshKey}
                  onRebookRoute={handleRebookRoute}
                  onOpenRingHub={() => openEcosystemHub('ring')}
                  speakText={speakText}
                />

                {/* ADDITIONAL OPTIONS SECTION: T.E.A.R.S. TV, TEA RADIO & PARTNER TOOLS */}
                <section aria-label="Additional Options" className="pt-2 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <h2 className="text-lg font-bold text-white">Additional Options & Entertainment</h2>
                      <p className="text-xs text-neutral-400">
                        Enjoy Detroit live television, digital radio, delivery contracts, and PWA packaging tools anytime.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setShowContractModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-amber-400" />
                        <span>Delivery Contracts</span>
                      </button>
                      <button
                        onClick={() => setShowPlatformModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Smartphone className="w-4 h-4 text-cyan-400" />
                        <span>PWA Package Links</span>
                      </button>
                      <button
                        onClick={() => setShowAppSuiteModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="w-4 h-4 text-cyan-400" />
                        <span>All 15 Apps</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Option 1: T.E.A.R.S. Channel TV */}
                    <div className="p-5 bg-[#0b1120] border border-white/10 rounded-3xl flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs text-amber-400 font-semibold">Live OTT Television · Channel 1002</div>
                        <h3 className="text-base font-bold text-white">T.E.A.R.S. Channel</h3>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Watch 24/7 Detroit community news, safety broadcasts, and 70/30 indie cinema while you wait or ride.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setPwaMode('tears_tv');
                          speakText('Opening T.E.A.R.S. Channel 24/7 Live Television.');
                        }}
                        className="w-full min-h-[46px] py-2.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        <Tv className="w-4 h-4" />
                        <span>Open T.E.A.R.S. Channel</span>
                      </button>
                    </div>

                    {/* Option 2: TEA Radio Network */}
                    <div className="p-5 bg-[#0b1120] border border-white/10 rounded-3xl flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs text-orange-400 font-semibold">Digital Radio · 98.7 FM & 107.1 FM</div>
                        <h3 className="text-base font-bold text-white">TEA Radio Network</h3>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Stream Motown classics, smooth jazz, Sunday gospel, and live traffic safety radar hands-free.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setPwaMode('tea_radio');
                          speakText('Opening TEA Radio Detroit Network.');
                        }}
                        className="w-full min-h-[46px] py-2.5 bg-orange-500 hover:bg-orange-400 text-neutral-950 text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        <Radio className="w-4 h-4" />
                        <span>Listen to TEA Radio</span>
                      </button>
                    </div>

                    {/* Option 3: My Channel Studio */}
                    <div className="p-5 bg-[#0b1120] border border-white/10 rounded-3xl flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="text-xs text-cyan-400 font-semibold">Creator Studio · Simulcast Hub</div>
                        <h3 className="text-base font-bold text-white">My Channel Studio</h3>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Go live across T.E.A.R.S. TV, TEA Radio, and in-cabin screens with your audio mixer and caller board.
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setPwaMode('my_channel');
                          speakText('Opening My Channel Broadcaster Studio.');
                        }}
                        className="w-full min-h-[46px] py-2.5 bg-neutral-800 hover:bg-neutral-700 text-white border border-white/15 text-sm font-bold rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
                      >
                        <RadioTower className="w-4 h-4 text-amber-400" />
                        <span>Open Broadcaster Studio</span>
                      </button>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* VIEW 2: T.E.A.R.S. CHANNEL 24/7 LIVE OTT TELEVISION */}
        {pwaMode === 'tears_tv' && (
          <div className="space-y-4">
            <button
              onClick={() => setPwaMode('mobility')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>← Back to STEARSafe Rides</span>
            </button>
            <TearsChannelView
              onSwitchToRadio={() => setPwaMode('tea_radio')}
              onOpenStudio={() => setPwaMode('my_channel')}
              speakText={speakText}
            />
          </div>
        )}

        {/* VIEW 3: TEA RADIO DIGITAL BROADCAST NETWORK */}
        {pwaMode === 'tea_radio' && (
          <div className="space-y-4">
            <button
              onClick={() => setPwaMode('mobility')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>← Back to STEARSafe Rides</span>
            </button>
            <TeaRadioView
              onSwitchToTv={() => setPwaMode('tears_tv')}
              onOpenStudio={() => setPwaMode('my_channel')}
              speakText={speakText}
            />
          </div>
        )}

        {/* VIEW 4: MY CHANNEL BROADCASTER STUDIO */}
        {pwaMode === 'my_channel' && (
          <div className="space-y-4">
            <button
              onClick={() => setPwaMode('mobility')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>← Back to STEARSafe Rides</span>
            </button>
            <MyChannelStudioView
              onSwitchToTv={() => setPwaMode('tears_tv')}
              onSwitchToRadio={() => setPwaMode('tea_radio')}
              speakText={speakText}
              userEmail={userProfile?.email || 'jeanelldetroit37@gmail.com'}
            />
          </div>
        )}
      </main>

      {/* Clean Quiet Footer with Legal, Accessibility & Phone Support */}
      <footer className="border-t border-white/10 bg-[#070b16] px-4 sm:px-6 py-6 mt-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-white">STEARSafe Mobility</span>
            <span aria-hidden="true">·</span>
            <a href="tel:3135103610" className="hover:text-cyan-300 inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5" />
              <span>(313) 510-3610</span>
            </a>
            <span aria-hidden="true">·</span>
            <a href="mailto:support@tearschannel.online" className="hover:text-cyan-300">
              support@tearschannel.online
            </a>
            <span aria-hidden="true">·</span>
            <span>Detroit, Michigan</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <a href="/press-kit.html" target="_blank" rel="noopener noreferrer" className="hover:text-amber-300 underline-offset-4 hover:underline">
              Store &amp; Press Kit
            </a>
            <a href="/accessibility.html" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-4 hover:underline">
              Accessibility Statement
            </a>
            <a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-4 hover:underline">
              Privacy Policy
            </a>
            <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-4 hover:underline">
              Terms of Service
            </a>
            <button
              onClick={() => openEcosystemHub('store_kit')}
              className="hover:text-cyan-300 cursor-pointer"
            >
              Icons &amp; Store Links
            </button>
          </div>
        </div>
      </footer>

      {/* 4. SOS EMERGENCY ALERT (Fixed In-Transit Button + Silent Audio & Geolocation Modal) */}
      <SOSEmergencyAlert
        rideStatus={rideState.status}
        vehicleModel={rideState.vehicleModel}
        driverName={rideState.driverName}
        pickup={rideState.pickup}
        destination={rideState.destination}
        externalTriggerCount={sosTriggerCount}
        speakText={speakText}
      />

      {/* 5. PWA OFFLINE INDICATOR */}
      <OfflineIndicator />

      {/* 6. MODALS */}
      <IdentityRegistrationModal
        isOpen={showRegistrationModal}
        onClose={() => setShowRegistrationModal(false)}
        onRegistered={(profile) => {
          setUserProfile(profile);
          showToast(`Welcome ${profile.fullName}! Zero-Fraud Identity Verified.`);
        }}
        currentProfile={userProfile}
        speakText={speakText}
      />

      <TearsChannelModal
        isOpen={showTearsTvModal}
        onClose={() => setShowTearsTvModal(false)}
        onOpenRadio={() => {
          setShowTearsTvModal(false);
          setShowTeaRadioModal(true);
        }}
      />

      <TeaRadioModal
        isOpen={showTeaRadioModal}
        onClose={() => setShowTeaRadioModal(false)}
        onOpenTv={() => {
          setShowTeaRadioModal(false);
          setShowTearsTvModal(true);
        }}
      />

      <CorporateAuthModal
        isOpen={showCorpAuthModal}
        onClose={() => setShowCorpAuthModal(false)}
        onVerified={() => {
          setRideState((prev) => ({ ...prev, isCorporateAuthorized: true }));
          showToast('Manager Prior Authorization Verified successfully.', true);
        }}
      />

      <FinancialProjectionsModal
        isOpen={showProjectionsModal}
        onClose={() => setShowProjectionsModal(false)}
      />

      <AppSuiteSelectorModal
        isOpen={showAppSuiteModal}
        onClose={() => setShowAppSuiteModal(false)}
        onSelectApp={handleSelectApp}
      />

      <CrossPlatformGuideModal
        isOpen={showPlatformModal}
        onClose={() => setShowPlatformModal(false)}
      />

      <CommercialContractModal
        isOpen={showContractModal}
        onClose={() => setShowContractModal(false)}
        speakText={speakText}
      />

      <SmartEcosystemModal
        isOpen={showSmartEcoModal}
        onClose={() => setShowSmartEcoModal(false)}
        initialTab={smartEcoInitialTab}
        smartTvMode={smartTvMode}
        onToggleSmartTvMode={() => setSmartTvMode((v) => !v)}
        onVoiceCommand={handleVoiceCommand}
        speakText={speakText}
      />
    </div>
  );
}
