import React, { useState, useEffect } from 'react';
import { DriverSafetySuite } from './DriverSafetySuite';
import { DriverCabinInventoryCard } from './DriverCabinInventoryCard';
import { DriverPreTripInspectionCenter } from './DriverPreTripInspectionCenter';
import { DriverBackgroundAndEmblemHub } from './DriverBackgroundAndEmblemHub';
import { DriverSafetyBadge } from './DriverSafetyBadge';
import {
  US_STATE_OPTIONS,
  resolveDriverPublicIdentity,
} from '../utils/driverPrivacyIdentity';
import { dispatchRidePushNotification } from '../utils/webPushClient';
import { 
  Car, 
  ShieldCheck, 
  Power, 
  MapPin, 
  Navigation, 
  DollarSign, 
  CheckCircle2, 
  AlertTriangle, 
  Eye, 
  Activity, 
  PhoneCall, 
  Sparkles, 
  Tv, 
  Radio, 
  Clock, 
  TrendingUp, 
  UserCheck, 
  ChevronRight,
  ShieldAlert,
  ArrowUpRight,
  Zap,
  Volume2,
  Wrench,
  PawPrint
} from 'lucide-react';

interface DriverPortalViewProps {
  onOpenTearsTv: () => void;
  onOpenTeaRadio: () => void;
  onOpenAppSuite: () => void;
  onTriggerSOS?: () => void;
  onOpenSmartEco?: () => void;
  onOpenVehicleGuard?: () => void;
  onOpenCommercialHub?: () => void;
  onOpenDriverTools?: () => void;
  onSimulateRiderQrScan?: (payload: {
    driverId: string;
    referralCode: string;
    driverPublicName: string;
    zoneCode: string;
    plate: string;
  }) => void;
  speakText: (text: string) => void;
}

interface IncomingRideRequest {
  id: string;
  riderName: string;
  riderRating: number;
  pickup: string;
  destination: string;
  distance: string;
  estTime: string;
  fare: string;
  vehicleType: string;
  isVerified: boolean;
  corporateVerified: boolean;
  timeLeft: number;
}

export const DriverPortalView: React.FC<DriverPortalViewProps> = ({
  onOpenTearsTv,
  onOpenTeaRadio,
  onOpenAppSuite,
  onTriggerSOS,
  onOpenSmartEco,
  onOpenVehicleGuard,
  onOpenCommercialHub,
  onOpenDriverTools,
  onSimulateRiderQrScan,
  speakText
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [driverRatingTier, setDriverRatingTier] = useState<'five_star' | 'standard'>('five_star');
  const [voiceHoldActive, setVoiceHoldActive] = useState<boolean>(false);
  const [acceptSameDriver, setAcceptSameDriver] = useState<boolean>(true);
  const [sameDriverNotice, setSameDriverNotice] = useState<string | null>(null);
  const [acceptPets, setAcceptPets] = useState<boolean>(true);
  const [petPrefNotice, setPetPrefNotice] = useState<string | null>(null);
  const [driverState, setDriverState] = useState<string>('MI');
  const [driverZipInput, setDriverZipInput] = useState<string>('48201');
  const [driverZipLast3, setDriverZipLast3] = useState<string>('201');
  const [zoneSaveNotice, setZoneSaveNotice] = useState<string | null>(null);
  const [activeShiftHours] = useState<string>('3h 42m');
  const [antiSleepyScore] = useState<number>(98);

  const driverPublicIdentity = resolveDriverPublicIdentity(
    'Jeanell Land',
    driverState,
    driverZipLast3
  );

  useEffect(() => {
    fetch('/api/driver/repeat-rider-prefs', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const me = Array.isArray(data?.drivers)
          ? data.drivers.find((d: { driverId: string }) => d.driverId === 'DRV-104')
          : null;
        if (me) {
          setAcceptSameDriver(Boolean(me.acceptSameDriverRequests));
          if (typeof me.acceptPets === 'boolean') setAcceptPets(me.acceptPets);
          if (me.stateCode) setDriverState(me.stateCode);
          if (me.zipLast3) setDriverZipLast3(me.zipLast3);
        }
      })
      .catch(() => {});
  }, []);

  const handleSaveDriverZone = async (nextState: string, rawZip: string) => {
    const cleanDigits = rawZip.replace(/\D/g, '').slice(0, 5);
    setDriverState(nextState);
    setDriverZipInput(cleanDigits);
    const nextLast3 = cleanDigits.length >= 3 ? cleanDigits.slice(-3) : driverZipLast3;
    setDriverZipLast3(nextLast3);

    try {
      const res = await fetch('/api/driver/repeat-rider-prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverId: 'DRV-104',
          stateCode: nextState,
          zipCode: cleanDigits || nextLast3,
        }),
      });
      const data = await res.json();
      if (res.ok && data.driver) {
        setDriverState(data.driver.stateCode);
        setDriverZipLast3(data.driver.zipLast3);
        setZoneSaveNotice(
          `Safety badge updated: ${data.driver.driverName} · ${data.driver.zoneColorName} ${data.driver.zoneCode} (Full last name & full ZIP stay hidden).`
        );
      }
    } catch {
      setZoneSaveNotice('Updated safety badge locally.');
    }
  };

  const handleToggleSameDriverPref = async (nextVal: boolean) => {
    setAcceptSameDriver(nextVal);
    try {
      const res = await fetch('/api/driver/repeat-rider-prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId: 'DRV-104', acceptSameDriverRequests: nextVal }),
      });
      const data = await res.json();
      if (res.ok && data.message) {
        setSameDriverNotice(data.message);
        speakText(nextVal ? 'Opted in to direct same driver requests.' : 'Opted out of direct same driver requests. Nearest driver alerts remain active with one-year ride log notice.');
      }
    } catch {
      setSameDriverNotice('Preference saved for this shift.');
    }
  };

  const handleToggleAcceptPets = async (nextVal: boolean) => {
    setAcceptPets(nextVal);
    try {
      const res = await fetch('/api/driver/repeat-rider-prefs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId: 'DRV-104', acceptPets: nextVal }),
      });
      if (res.ok) {
        setPetPrefNotice(
          nextVal
            ? 'Pet rides enabled: you will see $5 pet rides ($4.00 goes to you). Service animals always ride free.'
            : 'Pet rides hidden: you will not receive pet-ride requests. Service animals are still always welcome at $0.'
        );
      }
    } catch {
      setPetPrefNotice(
        nextVal ? 'Pet rides enabled locally for this shift.' : 'Pet rides paused locally for this shift.'
      );
    }
    speakText(
      nextVal
        ? 'I accept pets turned on. You earn four dollars from each five dollar pet ride.'
        : 'Pet rides turned off. Service animals are still always required and ride free.'
    );
  };

  const driverSharePct = driverRatingTier === 'five_star' ? 85 : 80;
  const platformFeePct = 100 - driverSharePct;
  const sampleFareTotal = 38.75; // $35.88 market base + 8% STEARSafe Safety Standard ($2.87)
  const sampleBaseFare = 35.88;
  const sampleSafetyStandard = 2.87;
  const sampleDriverPayout = Number((sampleFareTotal * (driverSharePct / 100)).toFixed(2));

  // Earnings
  const [todayEarnings, setTodayEarnings] = useState<number>(184.50);
  const [completedTrips, setCompletedTrips] = useState<number>(7);
  const [tipsEarned, setTipsEarned] = useState<number>(38.00);

  // Active incoming request
  const [incomingRequest, setIncomingRequest] = useState<IncomingRideRequest | null>({
    id: 'RIDE-8849',
    riderName: 'Marcus T.',
    riderRating: 4.96,
    pickup: 'Downtown Detroit, MI',
    destination: 'Detroit Metro Airport (DTW Terminal Evans)',
    distance: '19.4 miles',
    estTime: '24 mins',
    fare: '$38.75',
    vehicleType: 'EV Premium Comfort',
    isVerified: true,
    corporateVerified: true,
    timeLeft: 22
  });

  const [activeTrip, setActiveTrip] = useState<IncomingRideRequest | null>(null);

  // Timer countdown for incoming ride
  useEffect(() => {
    if (!incomingRequest) return;
    const interval = setInterval(() => {
      setIncomingRequest(prev => {
        if (!prev) return null;
        if (prev.timeLeft <= 1) return null;
        return { ...prev, timeLeft: prev.timeLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [incomingRequest]);

  const handleAcceptRide = () => {
    if (!incomingRequest) return;
    setActiveTrip(incomingRequest);
    speakText(`Ride accepted for ${incomingRequest.riderName}. Routing to ${incomingRequest.pickup}.`);
    setIncomingRequest(null);
  };

  const handleDeclineRide = () => {
    speakText("Ride passed. Searching for next nearby dispatch.");
    setIncomingRequest(null);
  };

  const handleCompleteActiveTrip = () => {
    if (!activeTrip) return;
    setTodayEarnings(prev => Number((prev + sampleDriverPayout).toFixed(2)));
    setCompletedTrips(prev => prev + 1);
    setTipsEarned(prev => prev + 7.50);
    speakText(
      `Trip completed safely. ${driverSharePct} percent driver share ($${sampleDriverPayout.toFixed(2)}) plus 100 percent tips deposited to your Stripe Connect driver wallet.`
    );
    setActiveTrip(null);
  };

  const handleToggleOnline = () => {
    if (voiceHoldActive && !isOnline) {
      speakText('Dispatch is paused during your safety check-in hold. Complete your rest break or clear the voice check first.');
      return;
    }
    const nextState = !isOnline;
    setIsOnline(nextState);
    if (nextState) {
      speakText("You are now online. On-device voice safety check active and ready for dispatch.");
    } else {
      speakText("You are now offline. Great shift! Stay safe Detroit.");
    }
  };

  return (
    <div className="space-y-6">
      
      {/* 1. DRIVER STATUS & VIGILANCE HERO CARD */}
      <div className="bg-gradient-to-br from-[#0c1322] via-[#070b16] to-[#121c33] border border-cyan-500/30 rounded-3xl p-4 sm:p-6 shadow-xl relative overflow-hidden">
        
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          {/* Driver Profile & Online State (First Name + Last Initial + State/ZIP-3 Color Code ONLY) */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg border-2 border-white/25"
                style={{ backgroundColor: driverPublicIdentity.colorHex }}
              >
                {driverPublicIdentity.initials}
              </div>
              <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#070b16] ${isOnline ? 'bg-emerald-400' : 'bg-neutral-600'}`} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <DriverSafetyBadge
                  driverName={driverPublicIdentity.publicName}
                  stateCode={driverState}
                  zipLast3={driverZipLast3}
                  size="md"
                />
                <span className="text-xs font-mono font-bold text-emerald-400">
                  · Michigan Licensed TNC · {driverRatingTier === 'five_star' ? '5.0★ (85% Share)' : '4.9★ Standard (80% Share)'}
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-1">
                Vehicle: 2024 Chevrolet Bolt EV · Plate: STR-SAFE · PA 345 Inspected · Shift: {activeShiftHours}
              </p>
              <p className="text-[11px] text-cyan-300/90 mt-0.5">
                Privacy Shield (T.E.A.R.S.afe Standard): Riders see only First Name + Last Initial &amp; State/ZIP-3 Color Code — never your full last name.
              </p>
            </div>
          </div>

          {/* Online / Offline, Rating Tier & Cockpit Tools */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-neutral-950 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setDriverRatingTier('five_star')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  driverRatingTier === 'five_star'
                    ? 'bg-emerald-500 text-neutral-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                5.0★ · 85%
              </button>
              <button
                type="button"
                onClick={() => setDriverRatingTier('standard')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  driverRatingTier === 'standard'
                    ? 'bg-cyan-500 text-neutral-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                &lt;5.0★ · 80%
              </button>
            </div>
            {onOpenVehicleGuard && (
              <button
                onClick={onOpenVehicleGuard}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-emerald-500/30 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Vehicle Guard</span>
              </button>
            )}
            {onOpenCommercialHub && (
              <button
                onClick={onOpenCommercialHub}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-amber-500/30 text-xs font-semibold text-amber-300 flex items-center gap-1.5 cursor-pointer"
              >
                <TrendingUp className="w-4 h-4" />
                <span>Commercial &amp; Tax</span>
              </button>
            )}
            {onOpenDriverTools && (
              <button
                onClick={onOpenDriverTools}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/30 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                <span>EV, Sound &amp; Inspect</span>
              </button>
            )}
            {onOpenSmartEco && (
              <button
                onClick={onOpenSmartEco}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Tv className="w-4 h-4" />
                <span>TV &amp; Alexa</span>
              </button>
            )}
            <button
              onClick={handleToggleOnline}
              className={`min-h-[44px] px-5 py-2.5 rounded-2xl font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer active:scale-95 ${
                voiceHoldActive
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50'
                  : isOnline
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-white/10'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{voiceHoldActive ? 'Dispatch Paused (Safety Hold)' : isOnline ? 'On Duty (Online)' : 'Go Online'}</span>
            </button>
          </div>

        </div>

        {/* Hands-Free Driver Voice & Smart TV D-Pad Quick Actions */}
        <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center gap-2 relative z-10">
          <span className="text-xs font-semibold text-neutral-400 mr-1">
            Hands-Free Voice / D-Pad:
          </span>
          <button
            onClick={handleToggleOnline}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
          >
            &ldquo;Alexa, {isOnline ? 'Go Offline' : 'Go Online'}&rdquo;
          </button>
          {incomingRequest && !activeTrip && (
            <button
              onClick={handleAcceptRide}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-semibold text-cyan-200 cursor-pointer"
            >
              &ldquo;Alexa, Accept Next Ride&rdquo;
            </button>
          )}
          {activeTrip && (
            <button
              onClick={handleCompleteActiveTrip}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 cursor-pointer"
            >
              &ldquo;Alexa, Complete Trip&rdquo;
            </button>
          )}
          <button
            onClick={() =>
              speakText(
                `Driver status: ${isOnline ? 'Online' : 'Offline'}. Today's earnings are $${todayEarnings.toFixed(
                  2
                )} across ${completedTrips} trips. Hands-free safety check-ins are ready.`
              )
            }
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
          >
            &ldquo;Alexa, Read Shift Status&rdquo;
          </button>
          <button
            onClick={onOpenAppSuite}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
          >
            All 15 Apps
          </button>
        </div>

        {/* 2. THREE CORE BILLBOARD PROMISES VERIFICATION BAR */}
        <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">
          
          {/* Anti-Drunk Driver Protocol */}
          <div className="p-3 rounded-2xl bg-neutral-900/60 border border-emerald-500/30 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-bold text-white">
                <span>Anti-Drunk Protocol</span>
                <span className="text-[10px] text-emerald-400">● VERIFIED</span>
              </div>
              <div className="text-[11px] text-neutral-400 font-mono">0.00% BAC Policy · Safe Way Home</div>
            </div>
          </div>

          {/* Anti-Sleepy Driver Vigilance */}
          <div className="p-3 rounded-2xl bg-neutral-900/60 border border-cyan-500/30 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-bold text-white">
                <span>On-Device Voice Check</span>
                <span className="text-[10px] text-cyan-400 font-mono">{antiSleepyScore}% CLEAR</span>
              </div>
              <div className="text-[11px] text-neutral-400 font-mono">8 Acoustic Numbers · No Audio Stored</div>
            </div>
          </div>

          {/* Zero Account Fraud Claims */}
          <div className="p-3 rounded-2xl bg-neutral-900/60 border border-blue-500/30 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-bold text-white">
                <span>Stripe ID &amp; Pickup PIN</span>
                <span className="text-[10px] text-blue-400">● SECURED</span>
              </div>
              <div className="text-[11px] text-neutral-400 font-mono">Zero Face or Voice Storage</div>
            </div>
          </div>

        </div>

      </div>

      {/* 3. ACTIVE TRIP OR INCOMING DISPATCH QUEUE */}
      {activeTrip ? (
        <div className="bg-neutral-900/90 border-2 border-emerald-500/50 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                Trip In Progress
              </span>
              <span className="text-neutral-600" aria-hidden="true">·</span>
              <span className="text-xs text-neutral-400 font-mono">{activeTrip.id}</span>
            </div>
            <div className="text-lg font-black text-emerald-400 font-mono">
              {activeTrip.fare} Upfront · Your Share: ${sampleDriverPayout.toFixed(2)} ({driverSharePct}%)
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2">
              <div className="text-xs font-bold text-neutral-400">PASSENGER DETAILS</div>
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-white">{activeTrip.riderName}</span>
                <span className="text-xs text-amber-400 font-mono">★ {activeTrip.riderRating}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-cyan-400 font-mono">
                <ShieldCheck className="w-4 h-4 text-cyan-400" />
                <span>Michigan TNC Zero-Fraud ID Confirmed</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-black/40 border border-white/10 space-y-2">
              <div className="text-xs font-bold text-neutral-400">NAVIGATION ROUTE</div>
              <div className="text-xs text-neutral-200">
                <span className="text-neutral-500">To: </span>
                <span className="font-semibold text-white">{activeTrip.destination}</span>
              </div>
              <div className="text-xs text-emerald-400 font-mono">
                Distance: {activeTrip.distance} • Remaining: {activeTrip.estTime}
              </div>
            </div>
          </div>

          {/* Passenger In-Cabin Entertainment Shortcuts */}
          <div className="p-3 rounded-2xl bg-neutral-950/80 border border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-neutral-300">
              <Volume2 className="w-4 h-4 text-cyan-400" />
              <span>Entertain Passenger In-Cabin:</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenTearsTv}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5" />
                <span>T.E.A.R.S. Channel 24/7 TV</span>
              </button>
              <button
                onClick={onOpenTeaRadio}
                className="px-3 py-1.5 rounded-xl bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-orange-300 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>TEA Radio Network</span>
              </button>
            </div>
          </div>

          {/* Real-Time Web Push Arrival Alert + Complete Trip Action */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={async () => {
                await dispatchRidePushNotification({
                  eventType: 'driver_arrived',
                  driverName: driverPublicIdentity.publicName,
                  driverState,
                  driverZipLast3,
                  vehicleModel: '2024 Chevrolet Bolt EV',
                  pickup: activeTrip.pickup,
                  destination: activeTrip.destination,
                  eta: 'Arrived at Curb',
                });
                speakText(`Driver arrival Web Push alert sent to ${activeTrip.riderName} at ${activeTrip.pickup}.`);
              }}
              className="w-full py-3.5 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 font-black text-xs sm:text-sm transition-all cursor-pointer"
            >
              SEND CURB ARRIVAL PUSH ALERT
            </button>
            <button
              onClick={handleCompleteActiveTrip}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-neutral-950 font-black text-xs sm:text-sm transition-all cursor-pointer shadow-lg shadow-emerald-500/20 active:scale-98"
            >
              COMPLETE TRIP &amp; COLLECT PAYOUT
            </button>
          </div>
        </div>
      ) : incomingRequest ? (
        <div className="bg-gradient-to-br from-[#121c33] via-neutral-900 to-[#0c1322] border-2 border-cyan-400 rounded-3xl p-5 sm:p-6 shadow-2xl relative">
          
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                New Ride Request
              </span>
              <span aria-hidden="true" className="text-neutral-600">·</span>
              <span className="text-xs font-mono tabular-nums text-neutral-300">
                Expires in {incomingRequest.timeLeft}s
              </span>
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-400">{incomingRequest.fare}</div>
          </div>

          {/* Prior-Rider 1-Year IRS/TNC Compliance Log Alert */}
          <div className="mb-4 p-3 rounded-2xl bg-indigo-950/60 border border-indigo-400/40 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-indigo-200 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-indigo-300 shrink-0" />
                <span>
                  Prior Rider Alert · Rode with you in the last 12 months (Nov 28, 2026)
                </span>
              </span>
              <span className="text-[10px] font-mono text-indigo-300">
                {acceptSameDriver ? 'Direct Preferred Request' : 'Nearest Available Driver Dispatch'}
              </span>
            </div>
            <p className="text-[11px] text-indigo-200/80">
              Verified via STEARSafe&apos;s legally required 1-year IRS &amp; Michigan TNC ride log.{' '}
              {acceptSameDriver
                ? 'You are opted IN to direct same-driver requests.'
                : 'You opted OUT of direct repeat requests, so this alert was sent only because you are the nearest available driver — accept or pass freely.'}
            </p>
          </div>

          <div className="space-y-3 mb-5">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] text-neutral-400 uppercase font-mono">Pickup Location</div>
                <div className="text-sm font-bold text-white">{incomingRequest.pickup}</div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Navigation className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] text-neutral-400 uppercase font-mono">Destination</div>
                <div className="text-sm font-bold text-white">{incomingRequest.destination}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-neutral-300 pt-2 border-t border-white/10">
              <span>Distance: {incomingRequest.distance}</span>
              <span>Est: {incomingRequest.estTime}</span>
              <span className="text-amber-300">
                Base ${sampleBaseFare.toFixed(2)} + 8% Safety Standard (${sampleSafetyStandard.toFixed(2)})
              </span>
              <span className="text-emerald-400 font-bold">
                Your Share ({driverSharePct}%): ${sampleDriverPayout.toFixed(2)} + 100% Tips
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleDeclineRide}
              className="py-3 rounded-2xl bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-bold text-xs border border-white/10 transition-colors cursor-pointer"
            >
              PASS (DECLINE)
            </button>
            <button
              onClick={handleAcceptRide}
              disabled={voiceHoldActive}
              className="py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-cyan-500/20"
            >
              {voiceHoldActive ? 'DISPATCH PAUSED (SAFETY HOLD)' : `ACCEPT RIDE (${incomingRequest.timeLeft}s)`}
            </button>
          </div>

        </div>
      ) : (
        <div className="p-8 rounded-3xl bg-neutral-900/40 border border-white/5 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mx-auto">
            <Navigation className="w-6 h-6 animate-spin" />
          </div>
          <div className="text-base font-bold text-white">Monitoring Detroit Metro Dispatch Radar</div>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            Vigilance and anti-sleepy sensors are streaming telemetry. You will receive real-time audio and visual alerts when a rider requests a pickup near you.
          </p>
        </div>
      )}

      {/* 3A-PRIVACY. DRIVER SAFETY IDENTITY: LOCAL STATE + LAST-3 ZIP COLOR & NUMBER CODE */}
      <div className="bg-[#0b1120] border border-cyan-500/30 rounded-3xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            <span>Driver Privacy Identity · State &amp; Last-3 ZIP Color Code</span>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl">
            Just like the T.E.A.R.S.afe social media app, STEARSafe <strong>never shows your full first and last name</strong> to riders. Your public badge displays only <strong>First Name + Last Initial</strong> plus a deterministic <strong>Color &amp; Number Code</strong> generated from your local state and the <strong>last 3 digits of your ZIP code</strong>.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-neutral-400">Live Public Rider View:</span>
            <DriverSafetyBadge
              driverName={driverPublicIdentity.publicName}
              stateCode={driverState}
              zipLast3={driverZipLast3}
              size="sm"
            />
          </div>
          {zoneSaveNotice && (
            <p className="text-[11px] text-emerald-300">{zoneSaveNotice}</p>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-2 shrink-0">
          <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
            <span>Local State</span>
            <select
              aria-label="Driver Local State"
              value={driverState}
              onChange={(e) => handleSaveDriverZone(e.target.value, driverZipInput)}
              className="rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs text-white font-semibold outline-none focus:border-cyan-400"
            >
              {US_STATE_OPTIONS.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.code} — {st.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-neutral-400">
            <span>ZIP Code (Last 3 Published)</span>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              value={driverZipInput}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                setDriverZipInput(digits);
                if (digits.length >= 3) {
                  handleSaveDriverZone(driverState, digits);
                }
              }}
              placeholder="48201"
              className="w-32 rounded-xl bg-neutral-950 border border-white/15 px-3 py-2 text-xs font-mono text-white outline-none focus:border-cyan-400"
            />
          </label>
        </div>
      </div>

      {/* 3A-BG-EMBLEM. DRIVER HUB: BACKGROUND CHECK PRE-PAY & PERSONALIZED STATE-APPROVED QR WINDOW EMBLEMS */}
      <DriverBackgroundAndEmblemHub
        driverId="DRV-104"
        driverRawName="Jeanell Land"
        driverState={driverState}
        driverZipLast3={driverZipLast3}
        vehicleLabel="2024 Chevrolet Bolt EV"
        onSimulateRiderQrScan={onSimulateRiderQrScan}
        speakText={speakText}
      />

      {/* 3B. SAME-DRIVER OPT-IN / OPT-OUT CONTROL (IRS & MICHIGAN TNC 1-YEAR LOG COMPLIANT) */}
      <div className="bg-[#0b1120] border border-indigo-500/30 rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-indigo-400" />
            <span>Same-Driver Repeat Requests (Driver Opt-In / Opt-Out)</span>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl">
            Choose whether past riders from the last 12 months can request you directly. Even if you <strong>Opt Out</strong>, STEARSafe still alerts you if you are the <strong>nearest available driver</strong> and notifies you that the rider rode with you in the last year (verified from legally required IRS &amp; Michigan TNC ride logs).
          </p>
          {sameDriverNotice && (
            <p className="text-[11px] text-emerald-300 pt-1">{sameDriverNotice}</p>
          )}
        </div>
        <div className="inline-flex rounded-xl bg-neutral-950 p-1 border border-white/10 shrink-0 self-start md:self-center">
          <button
            type="button"
            onClick={() => handleToggleSameDriverPref(true)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              acceptSameDriver
                ? 'bg-emerald-500 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Opt In (Accept Direct)
          </button>
          <button
            type="button"
            onClick={() => handleToggleSameDriverPref(false)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              !acceptSameDriver
                ? 'bg-amber-400 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Opt Out (Nearest Only)
          </button>
        </div>
      </div>

      {/* 3B-PET. DRIVER PET RIDES OPT-IN & ADA SERVICE ANIMAL RULE */}
      <div className="bg-[#0b1120] border border-amber-500/30 rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-sm font-bold text-white flex items-center gap-2">
            <PawPrint className="w-4 h-4 text-amber-400" />
            <span>Pet Rides Preference (&ldquo;I accept pets&rdquo;)</span>
          </div>
          <p className="text-xs text-neutral-400 max-w-2xl">
            Pet rides add <strong className="text-amber-300">$5.00 per ride ($4.00 goes straight to you)</strong>. Only drivers who turn on <strong>&ldquo;I accept pets&rdquo;</strong> see pet ride requests. <strong className="text-emerald-300">Service animals always ride free ($0)</strong>, and every STEARSafe driver is required by law to accept them.
          </p>
          {petPrefNotice && (
            <p className="text-[11px] text-emerald-300 pt-1">{petPrefNotice}</p>
          )}
        </div>
        <div className="inline-flex rounded-xl bg-neutral-950 p-1 border border-white/10 shrink-0 self-start md:self-center">
          <button
            type="button"
            onClick={() => handleToggleAcceptPets(true)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              acceptPets
                ? 'bg-amber-400 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            I Accept Pets (+$4/ride)
          </button>
          <button
            type="button"
            onClick={() => handleToggleAcceptPets(false)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
              !acceptPets
                ? 'bg-neutral-700 text-white'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            No Pets (Service Animals OK)
          </button>
        </div>
      </div>

      {/* 3B-2. START-OF-SHIFT 25-POINT PRE-TRIP INSPECTION & 5 MANDATORY PHOTOS (OPERATOR / CHAUFFEUR / CDL A & B) */}
      <DriverPreTripInspectionCenter
        vehicleLabel="2024 Chevrolet Bolt EV · Plate STR-SAFE"
        speakText={speakText}
      />

      {/* 3C. DRIVER IN-CABIN INVENTORY & SNACK EXTRAS (SYNCED LIVE TO RIDERS) */}
      <DriverCabinInventoryCard speakText={speakText} />

      {/* 3D. ON-DEVICE VOICE SAFETY CHECK, 5-MIN COUNTDOWN, MANDATORY BREAKS & MICHIGAN PA 345 INSPECTION */}
      <DriverSafetySuite
        speakText={speakText}
        onDispatchHoldChange={(held) => {
          setVoiceHoldActive(held);
          if (held) setIsOnline(false);
        }}
        onTriggerSOS={
          onTriggerSOS ||
          (() => speakText('Safe Way Home and emergency support activated.'))
        }
      />

      {/* 4. DRIVER EARNINGS & TIERED PAYOUT DASHBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TODAY&apos;S NET EARNINGS</div>
          <div className="text-2xl font-black text-emerald-400 font-mono">${todayEarnings.toFixed(2)}</div>
          <div className="text-[11px] text-neutral-400">
            {driverSharePct}% Driver Share ({platformFeePct}% Fee) · 5.0★ earns 85%, all others 80%
          </div>
        </div>

        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TIPS &amp; SAFETY STANDARD</div>
          <div className="text-2xl font-black text-cyan-400 font-mono">${tipsEarned.toFixed(2)}</div>
          <div className="text-[11px] text-neutral-400">100% Tips Kept · +8% STEARSafe Safety Standard Fares</div>
        </div>

        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TRIPS COMPLETED TODAY</div>
          <div className="text-2xl font-black text-white font-mono">{completedTrips}</div>
          <div className="text-[11px] text-emerald-400 font-mono">Stripe Connect Payouts · Zero-Incident Record</div>
        </div>

      </div>

      {/* 5. IN-CABIN SAFETY RECORDER & LIVE SOS DISPATCH */}
      <div className="p-4 rounded-3xl bg-red-950/30 border border-red-500/35 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">In-Cabin Ring Car Cam &amp; Silent SOS Relay</div>
            <p className="text-xs text-neutral-300">
              Initiates 30-second silent audio capture, shares continuous live GPS, and notifies priority dispatch (313-510-3610).
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            if (onTriggerSOS) {
              onTriggerSOS();
            } else {
              speakText("Emergency SOS signal triggered. Live GPS and silent cabin audio channel active.");
            }
          }}
          className="min-h-[46px] px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-600/30 transition-colors cursor-pointer active:scale-95 shrink-0"
        >
          Trigger Live SOS Alert
        </button>
      </div>

    </div>
  );
};
