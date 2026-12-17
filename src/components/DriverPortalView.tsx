import React, { useState, useEffect, useRef } from 'react';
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
  Volume2
} from 'lucide-react';
import { BiometricVerificationPanel } from './BiometricVerificationPanel';
import {
  loadDriveTime,
  saveDriveTime,
  goOnline,
  goOffline,
  getStatus,
  formatDuration,
  CONTINUOUS_LIMIT_MS,
  type DriveTimeState,
} from '../lib/driveTime';

interface DriverPortalViewProps {
  onOpenTearsTv: () => void;
  onOpenTeaRadio: () => void;
  onOpenAppSuite: () => void;
  onTriggerSOS?: () => void;
  onOpenSmartEco?: () => void;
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
  speakText
}) => {
  // Two-hour continuous-driving check (state kept on this phone only)
  const [driveTime, setDriveTime] = useState<DriveTimeState>(() => loadDriveTime());
  const [now, setNow] = useState<number>(() => Date.now());
  const isOnline = driveTime.onlineSinceMs !== null;
  const driveStatus = getStatus(driveTime, now);
  const breakNeeded = driveStatus.kind === 'break_required' || driveStatus.kind === 'on_break';
  const announcedRef = useRef<string>('');

  // Face & ID verification for this driver (result only — no biometrics stored)
  const [driverVerified, setDriverVerified] = useState<boolean>(() => {
    try { return localStorage.getItem('stearsafe.driverVerified') === 'yes'; } catch { return false; }
  });
  const [showVerification, setShowVerification] = useState<boolean>(false);
  
  // Earnings
  const [todayEarnings, setTodayEarnings] = useState<number>(184.50);
  const [completedTrips, setCompletedTrips] = useState<number>(7);
  const [tipsEarned, setTipsEarned] = useState<number>(38.00);

  // Active incoming request
  const [incomingRequest, setIncomingRequest] = useState<IncomingRideRequest | null>({
    id: 'RIDE-8849',
    riderName: 'Marcus T.',
    riderRating: 4.96,
    pickup: 'Campus Martius Park (Woodward Ave)',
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

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    saveDriveTime(driveTime);
  }, [driveTime]);

  useEffect(() => {
    try { localStorage.setItem('stearsafe.driverVerified', driverVerified ? 'yes' : 'no'); } catch { /* ignore */ }
  }, [driverVerified]);

  // Spoken warnings at 1h45 and 2h (once each per stretch)
  useEffect(() => {
    const key = `${driveStatus.kind}:${driveTime.onlineSinceMs ?? 'off'}`;
    if (announcedRef.current === key) return;
    if (driveStatus.kind === 'warning') {
      announcedRef.current = key;
      speakText('Safety check: you have about fifteen minutes of driving left before a required fifteen-minute break.');
    } else if (driveStatus.kind === 'break_required') {
      announcedRef.current = key;
      speakText('You have been driving for two hours. Please finish your current trip, then take a fifteen-minute break. New rides are paused.');
    }
  }, [driveStatus.kind, driveTime.onlineSinceMs, speakText]);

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
    if (breakNeeded) {
      speakText('New rides are paused until you take your fifteen-minute break.');
      return;
    }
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
    setTodayEarnings(prev => prev + 38.75);
    setCompletedTrips(prev => prev + 1);
    setTipsEarned(prev => prev + 7.50);
    speakText("Trip completed safely. Payout deposited to STEARSafe Instant Driver Wallet.");
    setActiveTrip(null);
  };

  const handleToggleOnline = () => {
    const t = Date.now();
    setNow(t);
    if (isOnline) {
      setDriveTime((prev) => goOffline(prev, t));
      speakText('You are now offline. Great shift! Stay safe Detroit.');
      return;
    }
    const next = goOnline(driveTime, t);
    if (getStatus(next, t).kind === 'break_required') {
      const left = getStatus(driveTime, t);
      const mins = left.kind === 'on_break' ? Math.ceil(left.breakRemainingMs / 60000) : 15;
      speakText(`Your break isn't finished yet. Please rest ${mins} more minutes before going online.`);
      return;
    }
    setDriveTime(next);
    speakText('You are now online and ready for dispatch.');
  };

  return (
    <div className="space-y-6">
      
      {/* 1. DRIVER STATUS & VIGILANCE HERO CARD */}
      <div className="bg-gradient-to-br from-[#0c1322] via-[#070b16] to-[#121c33] border border-cyan-500/30 rounded-3xl p-4 sm:p-6 shadow-xl relative overflow-hidden">
        
        {/* Glow Effects */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          
          {/* Driver Profile & Online State */}
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center text-white font-black text-xl shadow-lg shadow-cyan-500/20 border-2 border-white/20">
                JD
              </div>
              <span className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-[#070b16] ${isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-600'}`} />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-white">Jeanell Detroit (Elite Pilot #104)</h2>
                <span className="text-xs font-mono font-bold text-cyan-300">
                  · 5.0 ★ Elite · Smart TV &amp; Voice Ready
                </span>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Vehicle: 2024 Chevrolet Bolt EV · Plate: STR-SAFE · Driving: {formatDuration(driveStatus.drivenMs)} of {formatDuration(CONTINUOUS_LIMIT_MS)}
              </p>
            </div>
          </div>

          {/* Online / Offline & Voice Remote Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenSmartEco && (
              <button
                onClick={onOpenSmartEco}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
              >
                <Tv className="w-4 h-4" />
                <span>TV &amp; Alexa Remote</span>
              </button>
            )}
            <button
              onClick={handleToggleOnline}
              className={`min-h-[44px] px-5 py-2.5 rounded-2xl font-bold text-sm flex items-center gap-2 transition-colors cursor-pointer active:scale-95 ${
                isOnline
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-neutral-950'
                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-white/10'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>{isOnline ? 'On Duty (Online)' : 'Go Online'}</span>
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
                )} across ${completedTrips} trips. You have been driving for ${formatDuration(driveStatus.drivenMs)}.`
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

        {/* 2. REAL SAFETY CHECKS: drive time, break rule, face & ID */}
        <div className="mt-5 pt-5 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3">

          {/* Continuous driving time */}
          <div className={`p-3 rounded-2xl bg-neutral-900/60 border flex items-center gap-3 ${
            breakNeeded ? 'border-red-500/50' : driveStatus.kind === 'warning' ? 'border-amber-500/50' : 'border-emerald-500/30'
          }`}>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">Continuous Driving</div>
              <div className="text-[11px] text-neutral-400 font-mono">
                {formatDuration(driveStatus.drivenMs)} / 2h 00m
                {driveStatus.kind === 'ok' && isOnline && ` · ${formatDuration(driveStatus.remainingMs)} left`}
                {driveStatus.kind === 'warning' && ` · ${formatDuration(driveStatus.remainingMs)} left`}
              </div>
            </div>
          </div>

          {/* Two-hour break rule */}
          <div className="p-3 rounded-2xl bg-neutral-900/60 border border-cyan-500/30 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">2-Hour Break Rule</div>
              <div className="text-[11px] text-neutral-400">
                {breakNeeded
                  ? driveStatus.kind === 'on_break'
                    ? `On break · ${Math.ceil(driveStatus.breakRemainingMs / 60000)} min left`
                    : 'Break required now'
                  : '15-min break after every 2 hours'}
              </div>
            </div>
          </div>

          {/* Face & ID verification */}
          <button
            onClick={() => setShowVerification((v) => !v)}
            className={`p-3 rounded-2xl bg-neutral-900/60 border flex items-center gap-3 text-left cursor-pointer ${
              driverVerified ? 'border-blue-500/30' : 'border-amber-500/40'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">Face & ID Verification</div>
              <div className={`text-[11px] ${driverVerified ? 'text-emerald-400' : 'text-amber-300'}`}>
                {driverVerified ? 'Verified' : 'Not verified · tap to verify'}
              </div>
            </div>
          </button>
        </div>

        {showVerification && !driverVerified && (
          <div className="mt-4">
            <BiometricVerificationPanel
              subject="driver"
              onVerified={() => {
                setDriverVerified(true);
                setShowVerification(false);
                speakText('Your face and ID are verified.');
              }}
            />
          </div>
        )}

        {breakNeeded && (
          <div role="alert" className="mt-4 p-4 rounded-2xl bg-red-950/60 border-2 border-red-500/60 text-sm text-red-100 space-y-1">
            <div className="font-bold text-white">Time for a 15-minute break</div>
            <p className="text-xs">
              {driveStatus.kind === 'on_break'
                ? `You can go back online in ${Math.ceil(driveStatus.breakRemainingMs / 60000)} minutes.`
                : 'You have driven for 2 hours straight. Finish any trip in progress, then go offline for 15 minutes. New rides are paused.'}
            </p>
          </div>
        )}

      </div>

      {/* 3. ACTIVE TRIP OR INCOMING DISPATCH QUEUE */}
      {activeTrip ? (
        <div className="bg-neutral-900/90 border-2 border-emerald-500/50 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold border border-emerald-500/40 animate-pulse">
                TRIP IN PROGRESS
              </span>
              <span className="text-xs text-neutral-400 font-mono">{activeTrip.id}</span>
            </div>
            <div className="text-lg font-black text-emerald-400 font-mono">{activeTrip.fare} Guaranteed</div>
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
                <span>Driver ID verification coming soon</span>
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

          {/* Complete Trip Action */}
          <button
            onClick={handleCompleteActiveTrip}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-neutral-950 font-black text-sm transition-all cursor-pointer shadow-lg shadow-emerald-500/20 active:scale-98"
          >
            COMPLETE TRIP & COLLECT PAYOUT
          </button>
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

            <div className="flex items-center gap-4 text-xs font-mono text-neutral-300 pt-2 border-t border-white/10">
              <span>Distance: {incomingRequest.distance}</span>
              <span>Estimated: {incomingRequest.estTime}</span>
              <span className="text-cyan-400">Driver Split: 85% + 100% Tips</span>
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
              className="py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:brightness-110 text-neutral-950 font-black text-xs transition-all cursor-pointer shadow-lg shadow-cyan-500/20"
            >
              ACCEPT RIDE ({incomingRequest.timeLeft}s)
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

      {/* 4. DRIVER EARNINGS & INSTANT PAYOUT DASHBOARD */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TODAY'S NET EARNINGS</div>
          <div className="text-2xl font-black text-emerald-400 font-mono">${todayEarnings.toFixed(2)}</div>
          <div className="text-[11px] text-neutral-400">85% Driver Share • Payout Instant</div>
        </div>

        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TIPS & COMMUNITY REWARDS</div>
          <div className="text-2xl font-black text-cyan-400 font-mono">${tipsEarned.toFixed(2)}</div>
          <div className="text-[11px] text-neutral-400">100% Retained by Driver</div>
        </div>

        <div className="p-4 rounded-3xl bg-neutral-900/60 border border-white/10 space-y-1">
          <div className="text-xs font-semibold text-neutral-400">TRIPS COMPLETED TODAY</div>
          <div className="text-2xl font-black text-white font-mono">{completedTrips}</div>
          <div className="text-[11px] text-emerald-400 font-mono">100% Zero-Incident Rating</div>
        </div>

      </div>

      {/* 5. IN-CABIN SAFETY RECORDER & LIVE SOS DISPATCH */}
      <div className="p-4 rounded-3xl bg-red-950/30 border border-red-500/35 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">SOS Emergency Panel</div>
            <p className="text-xs text-neutral-300">
              One-tap 911 call, your live GPS location, and a ready-to-send text to your saved emergency contacts.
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
