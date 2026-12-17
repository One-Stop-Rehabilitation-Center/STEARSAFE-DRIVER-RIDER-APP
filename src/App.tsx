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
  Video,
  Lock,
  Truck,
  Utensils,
  Star,
  Globe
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
import { TncLicensedOperatorHeadline } from './components/TncLicensedOperatorHeadline';
import { MichiganTncLicenseModal } from './components/MichiganTncLicenseModal';
import { RiderSafetyToolkit } from './components/RiderSafetyToolkit';
import { VehicleGuardModal } from './components/VehicleGuardModal';
import { CommercialDispatchHubModal } from './components/CommercialDispatchHubModal';
import { FoodSafetyHubModal } from './components/FoodSafetyHubModal';
import { PostTripRatingAndSplitModal } from './components/PostTripRatingAndSplitModal';
import { DriverVehicleToolsModal } from './components/DriverVehicleToolsModal';
import { RiderExtrasHubModal } from './components/RiderExtrasHubModal';
import { MichiganRoadWeatherRadar } from './components/MichiganRoadWeatherRadar';
import { RidePushAlertsBar } from './components/RidePushAlertsBar';
import { DriverSafetyBadge } from './components/DriverSafetyBadge';
import {
  CommunityGiveBackCard,
  COMMUNITY_DISCOUNT_OPTIONS,
} from './components/CommunityGiveBackCard';
import {
  RingCamHudOverlay,
  RingCamToggleChip,
} from './components/RingCamHudOverlay';
import { ActiveSosRingIncident } from './types/sosRing';
import { CompanyBadgeOfficeView } from './components/CompanyBadgeOfficeView';
import { StearSafeTaxPortalView } from './components/StearSafeTaxPortalView';
import { RideOptionsPanel } from './components/RideOptionsPanel';
import {
  getAnimalRideFee,
  type RideOptionsState,
} from './utils/rideOptionsRules';
import { formatDriverPublicName } from './utils/driverPrivacyIdentity';
import {
  dispatchRidePushNotification,
  type DispatchedPushRecord,
} from './utils/webPushClient';
import type { CabinInventoryItem } from './components/DriverCabinInventoryCard';
import type { TripServiceType } from './types/ringAndTrips';

interface RepeatDriverOption {
  driverId: string;
  driverName: string;
  stateCode?: string;
  zipLast3?: string;
  zoneCode?: string;
  zoneColorName?: string;
  zoneColorHex?: string;
  vehicleModel: string;
  rating: number;
  acceptSameDriverRequests: boolean;
  lastRodeWithRiderDate: string;
  tripsTogetherLastYear: number;
}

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
  driverState: string;
  driverZipLast3: string;
  driverRating: number;
  vehicleModel: string;
  eta: string;
}

export default function App() {
  // Primary standalone app is STEARSafe Mobility; Badge Office, TEARS TV, TEA Radio & My Channel are accessible options
  const [initialBadgeToken] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('badge')?.trim() || '';
    }
    return '';
  });

  const [pwaMode, setPwaMode] = useState<'mobility' | 'badge_office' | 'tax_portal' | 'tears_tv' | 'tea_radio' | 'my_channel'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view');
      if (params.get('badge') || view === 'badges' || view === 'badge' || view === 'badge_office') {
        return 'badge_office';
      }
      if (view === 'tax' || view === 'tax_portal' || view === 'tax_prep') {
        return 'tax_portal';
      }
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
  const [showTncModal, setShowTncModal] = useState<boolean>(false);
  const [showVehicleGuardModal, setShowVehicleGuardModal] = useState<boolean>(false);
  const [showCommercialHubModal, setShowCommercialHubModal] = useState<boolean>(false);
  const [showFoodSafetyModal, setShowFoodSafetyModal] = useState<boolean>(false);
  const [showPostTripModal, setShowPostTripModal] = useState<boolean>(false);
  const [showDriverToolsModal, setShowDriverToolsModal] = useState<boolean>(false);
  const [showRiderExtrasModal, setShowRiderExtrasModal] = useState<boolean>(false);
  const [riderExtrasInitialTab, setRiderExtrasInitialTab] = useState<'language' | 'loyalty' | 'suggestions' | 'privacy'>('language');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('en');
  const [translatorPassActive, setTranslatorPassActive] = useState<boolean>(false);
  const [cabinInventory, setCabinInventory] = useState<CabinInventoryItem[]>([]);
  const [selectedExtraIds, setSelectedExtraIds] = useState<string[]>([]);
  const [communityDiscountGroup, setCommunityDiscountGroup] = useState<string>('none');
  const [giveBackRefreshKey, setGiveBackRefreshKey] = useState<number>(0);
  const [pastDrivers, setPastDrivers] = useState<RepeatDriverOption[]>([]);
  const [preferredDriverId, setPreferredDriverId] = useState<string>('');
  const [qrFavoriteDriverIds, setQrFavoriteDriverIds] = useState<string[]>(['DRV-104']);
  const [activeQrReferralBanner, setActiveQrReferralBanner] = useState<{
    driverId: string;
    driverPublicName: string;
    zoneCode: string;
    referralCode: string;
    message: string;
    welcomeCreditUsd: number;
  } | null>(null);
  const [qrReferralInput, setQrReferralInput] = useState<string>('');
  const [dispatchMatchNotice, setDispatchMatchNotice] = useState<string | null>(null);
  const [recentPushAlerts, setRecentPushAlerts] = useState<DispatchedPushRecord[]>([]);
  const [zeroToleranceReportId, setZeroToleranceReportId] = useState<string | null>(null);
  const [showRingCamOverlay, setShowRingCamOverlay] = useState<boolean>(true);
  const [activeSosIncident, setActiveSosIncident] = useState<ActiveSosRingIncident | null>(null);
  const [sosElapsedSec, setSosElapsedSec] = useState<number>(0);
  const [sosOpenPanelCount, setSosOpenPanelCount] = useState<number>(0);
  const [sosResolveCount, setSosResolveCount] = useState<number>(0);
  const [smartEcoInitialTab, setSmartEcoInitialTab] = useState<'tv_alexa' | 'ring' | 'adp' | 'store_kit'>('tv_alexa');
  const [tripHistoryRefreshKey, setTripHistoryRefreshKey] = useState<number>(0);
  const [rideOptions, setRideOptions] = useState<RideOptionsState>({
    animalMode: 'none',
    sharedRideRequested: false,
    hasChildCarSeat: false,
    hasBlockedRiderConflict: false,
    splitFareEnabled: false,
    splitTotalPeople: 2,
    flightNumber: '',
  });
  const bookingCardRef = useRef<HTMLDivElement | null>(null);

  const handleSosIncidentChange = useCallback(
    (incident: ActiveSosRingIncident | null, elapsedSec: number) => {
      setActiveSosIncident(incident);
      setSosElapsedSec(elapsedSec);
      if (incident?.status === 'active') {
        setShowRingCamOverlay(true);
      }
    },
    []
  );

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
    govtIdNumber: 'STRIPE-ID-VERIFIED',
    faceVerified: true,
    govtIdVerified: true,
    verifiedAt: new Date().toISOString(),
  });

  // Booking & Ride State
  const [rideState, setRideState] = useState<RideBooking>({
    pickup: 'Downtown Detroit, MI',
    destination: 'Detroit Metro Airport (DTW)',
    vehicleType: 'human',
    serviceType: 'standard',
    paymentMethod: 'personal_card',
    corporatePurpose: 'business',
    isCorporateAuthorized: false,
    status: 'idle',
    price: '$26.46',
    driverName: 'Jeanell L.',
    driverState: 'MI',
    driverZipLast3: '201',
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
    const verifyDriverParam = params.get('verify_driver');
    const refParam = params.get('ref');
    const prefParam = params.get('pref');

    if (verifyDriverParam || refParam) {
      setPwaMode('mobility');
      setIsDriverMode(false);
      fetch('/api/driver/qr-referrals/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: verifyDriverParam || undefined,
          referralCode: refParam || undefined,
          scanType: prefParam === '1' ? 'new_rider_referral' : 'existing_rider_favorite',
          actorName: 'New Rider',
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.driver) return;
          setPreferredDriverId(data.driver.driverId);
          if (Array.isArray(data.favoriteDriverIds)) {
            setQrFavoriteDriverIds(data.favoriteDriverIds);
          }
          setActiveQrReferralBanner({
            driverId: data.driver.driverId,
            driverPublicName: data.driver.driverName,
            zoneCode: data.driver.zoneCode,
            referralCode: data.attribution?.referralCode || refParam || '',
            message: data.message,
            welcomeCreditUsd: data.attribution?.riderWelcomeCreditUsd ?? 10,
          });
          setNotification(data.message);
        })
        .catch(() => {});
    }

    if (view === 'driver') {
      setPwaMode('mobility');
      setIsDriverMode(true);
    } else if (view === 'ring') {
      setPwaMode('mobility');
      setSmartEcoInitialTab('ring');
      setShowSmartEcoModal(true);
    } else if (view === 'tnc') {
      setPwaMode('mobility');
      setShowTncModal(true);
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
      } else if (normalized.includes('tnc')) {
        setPwaMode('mobility');
        setShowTncModal(true);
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
        setShowTncModal(false);
        setShowVehicleGuardModal(false);
        setShowCommercialHubModal(false);
        setShowFoodSafetyModal(false);
        setShowPostTripModal(false);
        setShowDriverToolsModal(false);
        setShowRiderExtrasModal(false);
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
          title: 'Detroit Evening Groove & Traffic Safety Live',
          artist: 'TEA Radio 24/7 Online Stream · Detroit',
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

  // Sync Driver Cabin Inventory & 1-Year Same-Driver Preferences whenever viewing Rider Dashboard
  useEffect(() => {
    if (pwaMode !== 'mobility' || isDriverMode) return;
    fetch('/api/driver/cabin-inventory', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.items)) setCabinInventory(data.items);
      })
      .catch(() => {});
    fetch('/api/driver/repeat-rider-prefs', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.drivers)) setPastDrivers(data.drivers);
      })
      .catch(() => {});
    fetch('/api/driver/qr-referrals', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.favoriteDriverIds)) {
          setQrFavoriteDriverIds(data.favoriteDriverIds);
        }
      })
      .catch(() => {});
  }, [pwaMode, isDriverMode]);

  const handleApplyDriverQrReferral = useCallback(
    async (
      codeOrDriverId: string,
      scanType: 'new_rider_referral' | 'existing_rider_favorite' = 'new_rider_referral'
    ) => {
      const cleaned = codeOrDriverId.trim();
      if (!cleaned) return;
      try {
        const res = await fetch('/api/driver/qr-referrals/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            driverId: cleaned.startsWith('DRV-') ? cleaned : undefined,
            referralCode: cleaned,
            scanType,
            actorName: userProfile?.fullName || 'Verified Rider',
          }),
        });
        const data = await res.json();
        if (res.ok && data.driver) {
          setPreferredDriverId(data.driver.driverId);
          if (Array.isArray(data.favoriteDriverIds)) {
            setQrFavoriteDriverIds(data.favoriteDriverIds);
          }
          setActiveQrReferralBanner({
            driverId: data.driver.driverId,
            driverPublicName: data.driver.driverName,
            zoneCode: data.driver.zoneCode,
            referralCode: data.attribution?.referralCode || cleaned,
            message: data.message,
            welcomeCreditUsd: data.attribution?.riderWelcomeCreditUsd ?? 0,
          });
          setQrReferralInput('');
          setIsDriverMode(false);
          setPwaMode('mobility');
          showToast(data.message, true);
          setTimeout(() => {
            bookingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 150);
        }
      } catch {
        showToast('Could not match driver QR referral code right now.', false);
      }
    },
    [userProfile, showToast]
  );

  const selectedCabinExtrasTotal = cabinInventory
    .filter((item) => selectedExtraIds.includes(item.id) && item.available && item.quantity > 0)
    .reduce((sum, item) => sum + (item.pricingMode === 'paid' ? item.price : 0), 0);

  const baseNumericFare = Number(rideState.price.replace(/[^0-9.]/g, '')) || 26.46;
  const activeCommunityDiscount =
    COMMUNITY_DISCOUNT_OPTIONS.find((c) => c.id === communityDiscountGroup) || null;
  const communityDiscountAmount = activeCommunityDiscount
    ? Number((baseNumericFare * 0.05).toFixed(2))
    : 0;
  const netBaseFare = Number((baseNumericFare - communityDiscountAmount).toFixed(2));
  const animalRideFee = getAnimalRideFee(rideOptions.animalMode).riderFeeUsd;
  const totalWithExtras = Number(
    (netBaseFare + selectedCabinExtrasTotal + animalRideFee).toFixed(2)
  );

  const toggleCabinExtra = (id: string) => {
    setSelectedExtraIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Handle ride request action (with Same-Driver Opt-In/Opt-Out & 1-Year IRS/TNC Log Match)
  const handleRequestRide = useCallback(async () => {
    if (!userProfile?.isRegistered || !userProfile?.faceVerified || !userProfile?.govtIdVerified) {
      setShowRegistrationModal(true);
      showToast('Account verification required: Complete your profile or optional Stripe Identity check before booking.', true);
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
    setDispatchMatchNotice(null);

    let assignedName = formatDriverPublicName(rideState.driverName);
    let assignedState = rideState.driverState || 'MI';
    let assignedZipLast3 = rideState.driverZipLast3 || '201';
    let assignedVehicle = rideState.vehicleModel;
    let matchNotice = 'Connecting to nearest certified STEARSafe driver...';

    try {
      const matchRes = await fetch('/api/trips/request-driver-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestedDriverId: preferredDriverId || undefined,
          referralCode: activeQrReferralBanner?.referralCode || undefined,
          riderName: userProfile.fullName,
        }),
      });
      if (matchRes.ok) {
        const matchData = await matchRes.json();
        if (matchData.assignedDriver) {
          assignedName = formatDriverPublicName(matchData.assignedDriver.driverName);
          assignedState = matchData.assignedDriver.stateCode || 'MI';
          assignedZipLast3 = matchData.assignedDriver.zipLast3 || '201';
          assignedVehicle = matchData.assignedDriver.vehicleModel;
        }
        if (matchData.riderNotice) {
          matchNotice = matchData.riderNotice;
          setDispatchMatchNotice(matchData.riderNotice);
        }
      }
    } catch {
      // Fallback to default local driver assignment if offline
    }

    showToast(matchNotice, true);

    // Fire real-time Web Push: Ride Matched
    dispatchRidePushNotification({
      eventType: 'ride_matched',
      driverName: assignedName,
      driverState: assignedState,
      driverZipLast3: assignedZipLast3,
      vehicleModel: assignedVehicle,
      pickup: rideState.pickup,
      destination: rideState.destination,
      eta: rideState.eta,
    }).then((rec) => {
      if (rec) setRecentPushAlerts((prev) => [rec, ...prev].slice(0, 10));
    });

    setTimeout(() => {
      setRideState((prev) => ({
        ...prev,
        driverName: assignedName,
        driverState: assignedState,
        driverZipLast3: assignedZipLast3,
        vehicleModel: assignedVehicle,
        status: 'in_transit',
      }));
      setShowRingCamOverlay(true);
      showToast(
        `Driver ${assignedName} (${assignedState}-${assignedZipLast3}) is on the way in a ${assignedVehicle}. ETA is ${rideState.eta}.`,
        true
      );
      // Fire real-time Web Push: Driver Approaching / Arriving
      dispatchRidePushNotification({
        eventType: 'driver_arriving',
        driverName: assignedName,
        driverState: assignedState,
        driverZipLast3: assignedZipLast3,
        vehicleModel: assignedVehicle,
        pickup: rideState.pickup,
        destination: rideState.destination,
        eta: '2 mins',
      }).then((rec) => {
        if (rec) setRecentPushAlerts((prev) => [rec, ...prev].slice(0, 10));
      });
    }, 2500);
  }, [userProfile, rideState, preferredDriverId, showToast]);

  const handleCancelRide = () => {
    setRideState((prev) => ({ ...prev, status: 'idle' }));
    showToast('Ride cancelled safely.', true);
  };

  const handleCompleteTrip = async () => {
    setRideState((prev) => ({ ...prev, status: 'completed' }));
    showToast('You have arrived safely at your destination. Trip logged with STEARSafe Drive Score.', true);

    // Fire real-time Web Push: Trip Completed
    dispatchRidePushNotification({
      eventType: 'trip_completed',
      driverName: rideState.driverName,
      driverState: rideState.driverState,
      driverZipLast3: rideState.driverZipLast3,
      vehicleModel: rideState.vehicleModel,
      pickup: rideState.pickup,
      destination: rideState.destination,
    }).then((rec) => {
      if (rec) setRecentPushAlerts((prev) => [rec, ...prev].slice(0, 10));
    });

    try {
      if (activeCommunityDiscount && communityDiscountAmount > 0) {
        await fetch('/api/community/giveback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: 'ride_5pct_giveback',
            categoryId: activeCommunityDiscount.id,
            baseFare: baseNumericFare,
          }),
        });
        setGiveBackRefreshKey((k) => k + 1);
      }

      const res = await fetch('/api/trips', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pickup: rideState.pickup,
          destination: rideState.destination,
          driverName: rideState.driverName,
          driverState: rideState.driverState,
          driverZipLast3: rideState.driverZipLast3,
          vehicleModel: rideState.vehicleModel,
          fare: `$${totalWithExtras.toFixed(2)}`,
          serviceType: rideState.serviceType,
          ficoDriveScore: 824,
          communityDiscountGroup: activeCommunityDiscount?.id,
          communityDiscountLabel: activeCommunityDiscount?.label,
          communityDiscountAmount: communityDiscountAmount || undefined,
          oneStopDonationCredit: communityDiscountAmount || undefined,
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
      setShowPostTripModal(true);
    }, 1800);
  };

  const handleDownloadMyData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      privacyNotice:
        'STEARSafe Zero-Honeypot Export: No face images, government ID photos, or voice recordings are stored by STEARSafe.',
      account: userProfile
        ? {
            fullName: userProfile.fullName,
            email: userProfile.email,
            accountType: userProfile.accountType,
            faceVerified: userProfile.faceVerified,
            govtIdVerified: userProfile.govtIdVerified,
            medicalMaskAccommodation: Boolean(userProfile.medicalMaskAccommodation),
          }
        : null,
      preferences: {
        language: selectedLanguage,
        translatorPassActive,
        voiceAssistance: activeVoiceAssistance,
        smartTvMode,
      },
      activeRouteSnapshot: {
        pickup: rideState.pickup,
        destination: rideState.destination,
        serviceType: rideState.serviceType,
        upfrontFare: rideState.price,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `stearsafe-my-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Your STEARSafe privacy data JSON export has been downloaded.', false);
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
    if (cmd.includes('radio') || cmd.includes('music') || cmd.includes('tea radio')) {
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

  // Handle Michigan Zero-Tolerance Impaired Driver Report
  const handleZeroToleranceReport = async () => {
    try {
      const res = await fetch('/api/safety/zero-tolerance-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverName: rideState.driverName,
          tripReference: `TRIP-${rideState.serviceType.toUpperCase()}`,
          reason: 'Rider submitted Michigan Zero-Tolerance suspected driver impairment report.',
        }),
      });
      const data = await res.json();
      if (res.ok && data.report?.id) {
        setZeroToleranceReportId(data.report.id);
        setRideState((prev) => ({ ...prev, status: 'idle' }));
        showToast(
          `Zero-Tolerance Report ${data.report.id} filed. Driver placed on immediate dispatch hold pending human review.`,
          true
        );
      }
    } catch {
      showToast('Zero-Tolerance safety line: call (313) 510-3610 immediately for urgent driver safety hold.', true);
    }
  };

  // Handle My Apps selection
  const handleSelectApp = (appId: string) => {
    if (appId === 'APP-02') {
      setPwaMode('tears_tv');
      speakText('Switching to T.E.A.R.S. Channel 24/7 Live Television.');
    } else if (appId === 'APP-03') {
      setPwaMode('tea_radio');
      speakText('Switching to TEA Radio 24/7 Online Stream.');
    } else if (appId === 'APP-06') {
      setShowVehicleGuardModal(true);
      speakText('Opening STEARSafe Vehicle Guard Portal.');
    } else if (appId === 'APP-10') {
      setShowProjectionsModal(true);
    } else if (appId === 'APP-11') {
      setShowCommercialHubModal(true);
      speakText('Opening STEARSafe Commercial Dispatch and Tax Prep Hub.');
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
              src="/stearsafe-logo-512.png"
              alt="S.T.E.A.R.S. SAFE Official Medallion Icon"
              className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-white/25 shadow-sm"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/pwa-512x512.png';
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
              Rides &amp; Safety
            </button>

            <button
              onClick={() => {
                setPwaMode('badge_office');
                speakText('Opened STEARSafe Zero-Honeypot Company Badge Office and Scanner.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'badge_office'
                  ? 'border-emerald-400 text-emerald-300 font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              Badge Office
            </button>

            <button
              onClick={() => {
                setPwaMode('tax_portal');
                speakText('Opened STEARSafe Anti-Fraud Tax Preparation Portal for personal, business, and bank products.');
              }}
              className={`min-h-[44px] px-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                pwaMode === 'tax_portal'
                  ? 'border-cyan-400 text-cyan-300 font-semibold'
                  : 'border-transparent text-neutral-400 hover:text-white'
              }`}
            >
              Tax Prep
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

          {/* Zone 3: Global Translator (All Apps) + Floating SOS EMERGENCY Button + Install */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRiderExtrasInitialTab('language');
                setShowRiderExtrasModal(true);
                speakText('Opened Translator and Language Settings.');
              }}
              aria-label="Open Translator and Language Settings"
              title="Translator & Language Selector (Available in All Apps)"
              className="min-h-[44px] px-3 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="hidden sm:inline">Translator</span>
              <span className="font-mono uppercase text-[10px] text-indigo-300">
                ({selectedLanguage})
              </span>
            </button>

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
          { id: 'badge_office' as const, label: 'Badge Office', icon: BadgeCheck },
          { id: 'tax_portal' as const, label: 'Tax Prep', icon: FileText },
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

            {/* Michigan Licensed TNC Operator Authority Strip */}
            <TncLicensedOperatorHeadline
              onOpenModal={() => setShowTncModal(true)}
              speakText={speakText}
            />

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
                onOpenVehicleGuard={() => setShowVehicleGuardModal(true)}
                onOpenCommercialHub={() => setShowCommercialHubModal(true)}
                onOpenDriverTools={() => setShowDriverToolsModal(true)}
                onSimulateRiderQrScan={({ referralCode }) =>
                  handleApplyDriverQrReferral(referralCode, 'new_rider_referral')
                }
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
                    driverState={rideState.driverState}
                    driverZipLast3={rideState.driverZipLast3}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <RingCamToggleChip
                            isExpanded={showRingCamOverlay}
                            isSosRecording={activeSosIncident?.status === 'active'}
                            onClick={() => setShowRingCamOverlay((v) => !v)}
                          />
                        </div>
                      </div>

                      {/* Simulated Live Ring In-Cabin, Exterior & SOS Nearby Camera Feed Overlay directly inside Map HUD */}
                      <RingCamHudOverlay
                        rideStatus={rideState.status}
                        driverName={rideState.driverName}
                        driverState={rideState.driverState}
                        driverZipLast3={rideState.driverZipLast3}
                        vehicleModel={rideState.vehicleModel}
                        pickup={rideState.pickup}
                        destination={rideState.destination}
                        isExpanded={showRingCamOverlay}
                        activeSosIncident={activeSosIncident}
                        sosElapsedSec={sosElapsedSec}
                        onToggleExpand={() => setShowRingCamOverlay((v) => !v)}
                        onTriggerSOS={() => setSosTriggerCount((c) => c + 1)}
                        onOpenSosPanel={() => setSosOpenPanelCount((c) => c + 1)}
                        onResolveSosIncident={() => setSosResolveCount((c) => c + 1)}
                        onOpenRingHub={() => openEcosystemHub('ring')}
                      />

                      <div className="relative z-10 flex flex-col items-center justify-center my-4">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-600 border border-cyan-300/60 flex items-center justify-center text-white shadow-xl">
                          {rideState.vehicleType === 'autonomous' ? (
                            <Bot className="w-7 h-7" />
                          ) : (
                            <Car className="w-7 h-7" />
                          )}
                        </div>
                        <div className="mt-2.5 text-center space-y-1.5">
                          <div className="text-base font-bold text-white">{rideState.vehicleModel}</div>
                          <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-neutral-400">
                            <span>Driver:</span>
                            <DriverSafetyBadge
                              driverName={rideState.driverName}
                              stateCode={rideState.driverState}
                              zipLast3={rideState.driverZipLast3}
                            />
                            <span>· ★{rideState.driverRating.toFixed(1)}</span>
                          </div>
                          <div className="text-[10px] text-neutral-500">
                            Safety Privacy: First Name + Last Initial &amp; Local State/ZIP-3 Color Code only (T.E.A.R.S.afe Standard)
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
                          <div className="text-xs text-neutral-400">
                            {activeCommunityDiscount
                              ? 'Estimated Fare (-5% Give-Back)'
                              : 'Estimated Fare'}
                          </div>
                          <div className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                            ${totalWithExtras.toFixed(2)}
                          </div>
                          {activeCommunityDiscount && (
                            <div className="text-[10px] font-mono text-emerald-300">
                              Saved ${communityDiscountAmount.toFixed(2)} · One Stop Rehab Credit
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* LIVE MICHIGAN ROAD WEATHER & TRAFFIC HAZARD RADAR (OFFICIAL NOAA/NWS + MDOT) */}
                    <MichiganRoadWeatherRadar />

                    {/* Live Safety Scorecard & FICO® Drive Score (Recharts Telemetry) */}
                    <SafetyScorecard
                      rideStatus={rideState.status}
                      driverName={rideState.driverName}
                      driverState={rideState.driverState}
                      driverZipLast3={rideState.driverZipLast3}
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

                      {/* Fleet Service Selection (+8% STEARSafe Safety Standard over Standard Platforms) */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs font-semibold text-neutral-300">
                            Choose Vehicle Type
                          </span>
                          <span className="text-[11px] font-mono text-cyan-300">
                            Includes +8% Safety Standard
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          {[
                            {
                              id: 'standard' as const,
                              name: 'Standard Ride',
                              base: '$24.50',
                              price: '$26.46',
                              icon: Car,
                            },
                            {
                              id: 'ev' as const,
                              name: 'Bolt EV Eco',
                              base: '$26.00',
                              price: '$28.08',
                              icon: Zap,
                            },
                            {
                              id: 'wheelchair_nemt' as const,
                              name: 'Wheelchair NEMT',
                              base: '$28.00',
                              price: '$30.24',
                              icon: HeartPulse,
                            },
                            {
                              id: 'delivery' as const,
                              name: 'Medical / Courier',
                              base: '$25.00 min',
                              price: '$27.00',
                              icon: Sparkles,
                            },
                          ].map((srv) => {
                            const Icon = srv.icon;
                            const isSel = rideState.serviceType === srv.id;
                            return (
                              <button
                                key={srv.id}
                                onClick={() =>
                                  setRideState((prev) => ({ ...prev, serviceType: srv.id, price: srv.price }))
                                }
                                className={`min-h-[70px] p-3 rounded-2xl border text-left transition-colors cursor-pointer ${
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
                                <div className="text-sm font-semibold mt-1">{srv.name}</div>
                                <div className="text-[10px] text-neutral-400 font-mono">
                                  Base {srv.base} + 8% Safety
                                </div>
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
                                ? 'Partner AV preview mode'
                                : 'Background-checked & Voice Safety Verified'}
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

                        {/* 5% Community & Service Give-Back Discount (One Stop Rehabilitation Center) */}
                        <div className="p-3.5 rounded-2xl bg-emerald-950/30 border border-emerald-500/35 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-white">
                              5% Community &amp; Service Give-Back
                            </span>
                            <span className="text-[10px] font-mono font-bold text-emerald-300">
                              {activeCommunityDiscount
                                ? `-$${communityDiscountAmount.toFixed(2)} Applied`
                                : 'Seniors · Military · Police · Municipal'}
                            </span>
                          </div>
                          <select
                            aria-label="5% Community and Service Give-Back Discount"
                            value={communityDiscountGroup}
                            onChange={(e) => {
                              setCommunityDiscountGroup(e.target.value);
                              const chosen = COMMUNITY_DISCOUNT_OPTIONS.find(
                                (c) => c.id === e.target.value
                              );
                              if (chosen) {
                                showToast(
                                  `5% ${chosen.label} Give-Back applied! Charitable credit allocated to One Stop Rehabilitation Center.`,
                                  true
                                );
                              }
                            }}
                            className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                          >
                            <option value="none">No Service Discount (Standard +8% Safety Fare)</option>
                            {COMMUNITY_DISCOUNT_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label} — 5% Off (One Stop Rehab Give-Back)
                              </option>
                            ))}
                          </select>
                          <p className="text-[10px] text-neutral-300 leading-relaxed">
                            Because STEARSafe, One Stop Rehabilitation Center &amp; T.E.A.R.S. believe in giving back — we all serve(d) to protect lives and communities. Drivers still keep their full 85%/80% share; eligible tax-credit donations support <strong className="text-emerald-300">One Stop Rehabilitation Center</strong>.
                          </p>
                        </div>

                        {/* Favorite / Preferred Driver (Pre-Added via Window Emblem QR or 12-Month IRS/TNC Ride Log) */}
                        <div className="p-3.5 rounded-2xl bg-neutral-900/80 border border-indigo-500/30 space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-white flex items-center gap-1.5">
                              <UserCheck className="w-4 h-4 text-indigo-400" />
                              <span>Favorite / Preferred Driver (QR Pre-Add &amp; Same-Driver)</span>
                            </span>
                            <span className="text-[10px] font-mono text-pink-300">
                              ★ {qrFavoriteDriverIds.length} QR Favorite
                            </span>
                          </div>

                          {activeQrReferralBanner && (
                            <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-400/45 text-[11px] text-emerald-100 space-y-1">
                              <div className="flex items-center justify-between gap-2 font-bold text-emerald-300">
                                <span>
                                  ★ Window Emblem QR Matched · {activeQrReferralBanner.driverPublicName} ({activeQrReferralBanner.zoneCode})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setActiveQrReferralBanner(null)}
                                  className="text-[10px] text-neutral-400 hover:text-white cursor-pointer"
                                >
                                  Dismiss
                                </button>
                              </div>
                              <p className="leading-snug text-emerald-100/90">
                                {activeQrReferralBanner.message}
                              </p>
                              {activeQrReferralBanner.welcomeCreditUsd > 0 && (
                                <div className="text-[10px] font-mono text-amber-300">
                                  Referral Code {activeQrReferralBanner.referralCode} · ${activeQrReferralBanner.welcomeCreditUsd.toFixed(2)} New-Rider Credit + $15.00 Driver Bonus Matched
                                </div>
                              )}
                            </div>
                          )}

                          <select
                            aria-label="Choose Favorite or Preferred Driver"
                            value={preferredDriverId}
                            onChange={(e) => {
                              setPreferredDriverId(e.target.value);
                              setDispatchMatchNotice(null);
                            }}
                            className="w-full rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white outline-none focus:border-indigo-400"
                          >
                            <option value="">Nearest Available Verified Driver (Fastest Pickup)</option>
                            {pastDrivers.map((drv) => {
                              const isFav = qrFavoriteDriverIds.includes(drv.driverId);
                              return (
                                <option key={drv.driverId} value={drv.driverId}>
                                  {isFav ? '★ QR Favorite · ' : ''}
                                  {formatDriverPublicName(drv.driverName)} [{drv.zoneColorName || 'COBALT'} {drv.zoneCode || `${drv.stateCode || 'MI'}-${drv.zipLast3 || '201'}`}] · ★{drv.rating.toFixed(2)} · {isFav ? 'Pre-Added Preferred' : `Rode ${drv.lastRodeWithRiderDate}`} (
                                  {drv.acceptSameDriverRequests ? 'Opted In' : 'Opted Out · Nearest Only'})
                                </option>
                              );
                            })}
                          </select>

                          {/* Pre-Add a Favorite/Preferred Driver via Window Emblem QR Referral Code */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <input
                              type="text"
                              value={qrReferralInput}
                              onChange={(e) => setQrReferralInput(e.target.value.toUpperCase())}
                              placeholder="Enter Driver QR Code (e.g. STEARS-MI201-DRV104)"
                              className="flex-1 min-w-[180px] rounded-xl bg-neutral-950 border border-white/15 px-3 py-1.5 text-[11px] font-mono text-white outline-none focus:border-cyan-400"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyDriverQrReferral(
                                  qrReferralInput || 'STEARS-MI201-DRV104',
                                  'existing_rider_favorite'
                                )
                              }
                              className="px-3 py-1.5 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/45 text-indigo-200 text-[11px] font-bold cursor-pointer shrink-0"
                            >
                              Pre-Add Favorite via QR
                            </button>
                          </div>

                          {preferredDriverId && (() => {
                            const sel = pastDrivers.find((d) => d.driverId === preferredDriverId);
                            if (!sel) return null;
                            return (
                              <div className="pt-0.5 flex flex-wrap items-center gap-2">
                                <span className="text-[10px] text-neutral-400">Selected Safety Badge:</span>
                                <DriverSafetyBadge
                                  driverName={sel.driverName}
                                  stateCode={sel.stateCode || 'MI'}
                                  zipLast3={sel.zipLast3 || '201'}
                                />
                                {qrFavoriteDriverIds.includes(sel.driverId) && (
                                  <span className="text-[10px] font-bold text-pink-300">
                                    ★ Pre-Added Favorite via Window QR
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                          <p className="text-[10px] text-neutral-400 leading-relaxed">
                            Scan any driver&apos;s State-approved window emblem QR code to verify their masked badge, claim a $10 new-rider bonus (matching their $15 referral bonus), and pre-add them as your Favorite / Preferred Driver. Full last names and full ZIP codes are never shown.
                          </p>
                          {dispatchMatchNotice && (
                            <div className="p-2 rounded-lg bg-indigo-500/15 border border-indigo-400/30 text-[11px] text-indigo-200">
                              {dispatchMatchNotice}
                            </div>
                          )}
                        </div>

                        {/* Driver Cabin Inventory & Snacks / Extras (Complimentary or Paid) */}
                        {cabinInventory.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-neutral-900/80 border border-amber-500/25 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-white">
                                Driver Cabin Inventory &amp; Snacks
                              </span>
                              <span className="text-[10px] font-mono text-amber-300">
                                {selectedCabinExtrasTotal > 0
                                  ? `+$${selectedCabinExtrasTotal.toFixed(2)} Extras (100% Driver)`
                                  : 'Paid Car Seats · Free/Paid Masks, Water & Snacks'}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                              {cabinInventory
                                .filter((item) => item.available && item.quantity > 0)
                                .map((item) => {
                                  const checked = selectedExtraIds.includes(item.id);
                                  return (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => toggleCabinExtra(item.id)}
                                      className={`p-2 rounded-xl border text-left text-[11px] flex items-center justify-between gap-2 transition cursor-pointer ${
                                        checked
                                          ? 'bg-amber-500/20 border-amber-400 text-white'
                                          : 'bg-neutral-950 border-white/10 text-neutral-300 hover:border-white/25'
                                      }`}
                                    >
                                      <span className="truncate font-medium">{item.name}</span>
                                      <span
                                        className={`font-mono font-bold shrink-0 ${
                                          item.pricingMode === 'complimentary'
                                            ? 'text-emerald-400'
                                            : 'text-amber-300'
                                        }`}
                                      >
                                        {item.pricingMode === 'complimentary'
                                          ? 'FREE'
                                          : `+$${item.price.toFixed(2)}`}
                                      </span>
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}

                        {/* Ride Options: Pet Rides ($5 / $4 Driver), Free Service Animals, Shared Rides (20% Back), Split Fare & Flight Tracking */}
                        <RideOptionsPanel
                          options={rideOptions}
                          onChange={setRideOptions}
                          serviceType={rideState.serviceType}
                          isTeenAccount={userProfile?.accountType === 'teen_sponsored'}
                          totalFareUsd={totalWithExtras}
                          baseFareForShareUsd={netBaseFare}
                          speakText={speakText}
                        />

                        {/* Transparent +8% Safety Standard & Michigan TNC Nondiscrimination Notice */}
                        <div className="p-3 rounded-xl bg-neutral-900/90 border border-white/10 space-y-1.5 text-[11px] text-neutral-300 leading-relaxed">
                          <div className="flex items-center justify-between text-cyan-300 font-semibold">
                            <span>STEARSafe Safety Standard (+8% over standard fares)</span>
                            <span className="font-mono">85% (5★) / 80% Driver Share</span>
                          </div>
                          <p className="text-neutral-400">
                            <strong className="text-neutral-200">Michigan Nondiscrimination Notice (MCL 257.2139):</strong>{' '}
                            STEARSAFE LLC strictly prohibits discrimination based on destination, race, color, national origin, religion, sex, disability, age, or service animals.
                          </p>
                        </div>

                        {rideState.status === 'idle' || rideState.status === 'completed' ? (
                          <button
                            onClick={handleRequestRide}
                            className="w-full min-h-[52px] py-3.5 bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-base rounded-2xl shadow-lg shadow-cyan-500/20 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
                          >
                            <Car className="w-5 h-5" />
                            <span>
                              Request Safe Ride · ${totalWithExtras.toFixed(2)}
                              {animalRideFee > 0
                                ? ' (incl. $5 pet fee)'
                                : selectedCabinExtrasTotal > 0
                                ? ' (incl. extras)'
                                : ''}
                            </span>
                          </button>
                        ) : (
                          <div className="space-y-2">
                            <button
                              onClick={handleCancelRide}
                              className="w-full min-h-[48px] py-3 bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 font-bold text-sm rounded-2xl transition-colors cursor-pointer"
                            >
                              Cancel Active Ride
                            </button>
                          </div>
                        )}

                        {/* Michigan Zero-Tolerance Impaired Driver Report */}
                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-neutral-400">
                            {zeroToleranceReportId
                              ? `Report ${zeroToleranceReportId}: Driver held for safety review.`
                              : 'Michigan Zero-Tolerance Impaired Driver Policy (MCL 257.2135)'}
                          </span>
                          <button
                            type="button"
                            onClick={handleZeroToleranceReport}
                            className="text-amber-300 hover:text-amber-200 font-bold underline underline-offset-2 cursor-pointer"
                          >
                            Report Impaired Driver (Immediate Hold)
                          </button>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>

                {/* 5% COMMUNITY & SERVICE GIVE-BACK + ONE STOP REHABILITATION CENTER IMPACT */}
                <CommunityGiveBackCard
                  selectedCategoryId={communityDiscountGroup}
                  onSelectCategory={setCommunityDiscountGroup}
                  refreshTrigger={giveBackRefreshKey}
                  speakText={speakText}
                />

                {/* REAL-TIME WEB PUSH API RIDE STATUS & DRIVER ARRIVAL ALERTS */}
                <RidePushAlertsBar
                  role="rider"
                  driverName={rideState.driverName}
                  driverState={rideState.driverState}
                  driverZipLast3={rideState.driverZipLast3}
                  vehicleModel={rideState.vehicleModel}
                  pickup={rideState.pickup}
                  eta={rideState.eta}
                  recentAlerts={recentPushAlerts}
                  onAlertDispatched={(rec) =>
                    setRecentPushAlerts((prev) => [rec, ...prev].slice(0, 10))
                  }
                  speakText={speakText}
                />

                {/* RIDER SAFETY SHIELD: 4-Digit Pickup PIN, Check-Ins, Safe Word, Comfort & Tax CSV */}
                <RiderSafetyToolkit
                  rideStatus={rideState.status}
                  pickup={rideState.pickup}
                  destination={rideState.destination}
                  fare={`$${totalWithExtras.toFixed(2)}`}
                  driverName={rideState.driverName}
                  driverState={rideState.driverState}
                  driverZipLast3={rideState.driverZipLast3}
                  onTriggerSOS={() => setSosTriggerCount((c) => c + 1)}
                  speakText={speakText}
                />

                {/* RIDER TRIP HISTORY PORTAL (Ephemeral Server Fetch · Zero Local Honeypot) */}
                <TripHistoryPortal
                  refreshTrigger={tripHistoryRefreshKey}
                  onRebookRoute={handleRebookRoute}
                  onRequestSameDriver={(driverName, pickup, destination, serviceType) => {
                    const masked = formatDriverPublicName(driverName);
                    const matched = pastDrivers.find((d) =>
                      formatDriverPublicName(d.driverName)
                        .toLowerCase()
                        .includes(masked.toLowerCase().split(' ')[0])
                    );
                    if (matched) setPreferredDriverId(matched.driverId);
                    handleRebookRoute(pickup, destination, serviceType);
                    showToast(
                      `Loaded ${masked} into Request Same Driver (12-month ride log).`,
                      false
                    );
                  }}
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
                        onClick={() => setShowFoodSafetyModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/30 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Utensils className="w-4 h-4 text-emerald-400" />
                        <span>Food Safety Hub</span>
                      </button>
                      <button
                        onClick={() => setShowPostTripModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-400/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Star className="w-4 h-4 text-amber-400" />
                        <span>Rate · Tip · Split Fare</span>
                      </button>
                      <button
                        onClick={() => setShowRiderExtrasModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-indigo-400/30 text-xs font-semibold text-indigo-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Globe className="w-4 h-4 text-indigo-400" />
                        <span>Language, Loyalty &amp; Data</span>
                      </button>
                      <button
                        onClick={() => setShowVehicleGuardModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/30 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Lock className="w-4 h-4 text-emerald-400" />
                        <span>Vehicle Guard</span>
                      </button>
                      <button
                        onClick={() => setShowCommercialHubModal(true)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-4 h-4 text-amber-400" />
                        <span>Commercial &amp; Tax Hub</span>
                      </button>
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
                        <div className="text-xs text-orange-400 font-semibold">24/7 Online Radio Stream · Detroit</div>
                        <h3 className="text-base font-bold text-white">TEA Radio Network</h3>
                        <p className="text-xs text-neutral-400 leading-relaxed">
                          Stream Motown classics, smooth jazz, Sunday gospel, and live traffic safety radar hands-free online.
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
              userEmail={userProfile?.email || 'support@tearschannel.online'}
            />
          </div>
        )}
        {/* VIEW 5: ZERO-HONEYPOT COMPANY BADGE OFFICE, WORKER BADGE & SCANNER */}
        {pwaMode === 'badge_office' && (
          <div className="space-y-4">
            <button
              onClick={() => setPwaMode('mobility')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>← Back to STEARSafe Rides</span>
            </button>
            <CompanyBadgeOfficeView
              speakText={speakText}
              initialBadgeToken={initialBadgeToken}
            />
          </div>
        )}
        {/* VIEW 6: STEARSAFE ANTI-FRAUD TAX PREPARATION PORTAL (PERSONAL, BUSINESS & BANK PRODUCTS) */}
        {pwaMode === 'tax_portal' && (
          <div className="space-y-4">
            <button
              onClick={() => setPwaMode('mobility')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-2 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>← Back to STEARSafe Rides</span>
            </button>
            <StearSafeTaxPortalView
              speakText={speakText}
              onOpenBadgeOffice={() => setPwaMode('badge_office')}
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
            <span className="text-emerald-400 font-medium">Michigan Licensed TNC Operator</span>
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
            <button
              type="button"
              onClick={() => setShowTncModal(true)}
              className="text-emerald-400 hover:text-emerald-300 font-medium underline-offset-4 hover:underline cursor-pointer"
            >
              Michigan TNC License
            </button>
            <a href="/press-kit.html" target="_blank" rel="noopener noreferrer" className="hover:text-amber-300 underline-offset-4 hover:underline">
              Store &amp; Press Kit
            </a>
            <a href="/accessibility.html" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-4 hover:underline">
              Accessibility Statement
            </a>
            <a href="https://stearsafe.com/privacy-policy" target="_blank" rel="noopener noreferrer" className="hover:text-white underline-offset-4 hover:underline">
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

      {/* 4. SOS EMERGENCY ALERT (Fixed In-Transit Button + Nearby Ring Continuous Recording Until Resolved) */}
      <SOSEmergencyAlert
        rideStatus={rideState.status}
        vehicleModel={rideState.vehicleModel}
        driverName={rideState.driverName}
        driverState={rideState.driverState}
        driverZipLast3={rideState.driverZipLast3}
        pickup={rideState.pickup}
        destination={rideState.destination}
        externalTriggerCount={sosTriggerCount}
        externalOpenPanelCount={sosOpenPanelCount}
        externalResolveCount={sosResolveCount}
        onSosIncidentChange={handleSosIncidentChange}
        onSosResolved={(resolved) => {
          const secs = resolved?.totalDurationSec ?? sosElapsedSec;
          showToast(
            `Hazard marked solved — Nearby Ring camera recording stopped cleanly after ${secs}s${
              resolved?.hmacEvidenceSeal ? ` (Seal ${resolved.hmacEvidenceSeal})` : ''
            }.`,
            false
          );
        }}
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

      <MichiganTncLicenseModal
        isOpen={showTncModal}
        onClose={() => setShowTncModal(false)}
        speakText={speakText}
      />

      <VehicleGuardModal
        isOpen={showVehicleGuardModal}
        onClose={() => setShowVehicleGuardModal(false)}
        speakText={speakText}
      />

      <CommercialDispatchHubModal
        isOpen={showCommercialHubModal}
        onClose={() => setShowCommercialHubModal(false)}
        speakText={speakText}
      />

      <FoodSafetyHubModal
        isOpen={showFoodSafetyModal}
        onClose={() => setShowFoodSafetyModal(false)}
        defaultCustomerName={userProfile?.fullName || ''}
      />

      <PostTripRatingAndSplitModal
        isOpen={showPostTripModal}
        onClose={() => setShowPostTripModal(false)}
        tripFare={totalWithExtras}
        driverName={rideState.driverName}
        driverState={rideState.driverState}
        driverZipLast3={rideState.driverZipLast3}
        communityDiscountLabel={activeCommunityDiscount?.label}
        communityDiscountAmount={communityDiscountAmount}
        tripLabel={`${rideState.pickup} → ${rideState.destination} (+8% Safety Standard${activeCommunityDiscount ? ' · -5% Give-Back' : ''})`}
        onSubmitted={({ rating, tipAmount, driverSharePercent }) => {
          showToast(
            `Submitted ${rating}.0★ rating (${driverSharePercent}% driver share) + $${tipAmount.toFixed(2)} 100% driver tip.`,
            false
          );
        }}
      />

      <DriverVehicleToolsModal
        isOpen={showDriverToolsModal}
        onClose={() => setShowDriverToolsModal(false)}
        vehicleLabel="2024 Chevrolet Bolt EV · Plate STR-SAFE"
      />

      <RiderExtrasHubModal
        isOpen={showRiderExtrasModal}
        onClose={() => setShowRiderExtrasModal(false)}
        initialTab={riderExtrasInitialTab}
        userName={userProfile?.fullName || 'STEARSafe Member'}
        userRole={isDriverMode ? 'driver' : 'rider'}
        selectedLanguage={selectedLanguage}
        onLanguageChange={(lang) => {
          setSelectedLanguage(lang);
          showToast(`Display language set to ${lang.toUpperCase()}.`, false);
        }}
        translatorPassActive={translatorPassActive}
        onToggleTranslatorPass={(active) => {
          setTranslatorPassActive(active);
          showToast(
            active
              ? 'Travel Translator Day Pass preview enabled ($25/day).'
              : 'Travel Translator Day Pass preview disabled.',
            false
          );
        }}
        onDownloadMyData={handleDownloadMyData}
      />
    </div>
  );
}
