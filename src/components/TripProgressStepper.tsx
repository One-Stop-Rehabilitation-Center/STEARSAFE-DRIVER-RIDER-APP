import React, { useState, useEffect } from 'react';
import { MapPin, Car, Flag, CheckCircle2, Clock, Video } from 'lucide-react';
import { DriverSafetyBadge } from './DriverSafetyBadge';

interface TripProgressStepperProps {
  pickup: string;
  destination: string;
  eta: string;
  driverName: string;
  driverState?: string;
  driverZipLast3?: string;
  onCompleteTrip?: () => void;
}

export const TripProgressStepper: React.FC<TripProgressStepperProps> = ({
  pickup,
  destination,
  eta,
  driverName,
  driverState = 'MI',
  driverZipLast3 = '201',
  onCompleteTrip,
}) => {
  const [transitProgress, setTransitProgress] = useState<number>(28);

  useEffect(() => {
    const interval = setInterval(() => {
      setTransitProgress((prev) => {
        if (prev >= 98) return 98;
        return prev + 4;
      });
    }, 1800);
    return () => clearInterval(interval);
  }, []);

  const isNearArrival = transitProgress >= 88;
  const remainingMins = Math.max(1, Math.ceil(((100 - transitProgress) / 100) * 14));

  return (
    <section
      aria-label="Live Trip Progress"
      className="p-5 sm:p-6 bg-[#0b1120] border border-cyan-500/40 rounded-3xl space-y-5 shadow-xl"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white">Live Trip Progress</h3>
          <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1 mt-0.5">
            <span>Driver:</span>
            <DriverSafetyBadge
              driverName={driverName}
              stateCode={driverState}
              zipLast3={driverZipLast3}
            />
            <span aria-hidden="true">·</span>
            <span className="text-blue-300 inline-flex items-center gap-1">
              <Video className="w-3.5 h-3.5 text-cyan-400" />
              <span>Ring In-Cabin + Curb Cam Watch</span>
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs sm:text-sm font-mono tabular-nums text-cyan-300 font-semibold">
          <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>
            {isNearArrival
              ? 'Arriving now (< 1 min)'
              : `ETA ${remainingMins} min (est. ${eta}) · ${transitProgress}%`}
          </span>
        </div>
      </div>

      {/* Dynamic Moving EV Rail (Desktop & Smart TV) */}
      <div className="hidden sm:block relative px-6 pt-5 pb-3">
        <div className="relative h-2 bg-neutral-800 rounded-full">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-400 rounded-full transition-all duration-700 trip-flow-bar"
            style={{ width: `${transitProgress}%` }}
          />
          {/* CSS Animated Moving EV Glider */}
          <div
            className="absolute top-1/2 -translate-y-1/2 transition-all duration-700"
            style={{ left: `${Math.max(4, Math.min(96, transitProgress))}%` }}
          >
            <div className="relative w-10 h-10 rounded-full bg-cyan-400 text-neutral-950 flex items-center justify-center shadow-lg shadow-cyan-500/50 border-2 border-white trip-ev-glider">
              <Car className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* 3 Dynamic Milestones: Pickup -> In Transit -> Destination */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
        {/* Milestone 1: Pickup */}
        <div className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3.5 rounded-2xl bg-neutral-950/70 border border-emerald-500/25">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-emerald-400">1. Pickup Confirmed</div>
            <div className="text-sm font-semibold text-white truncate max-w-[220px]">{pickup}</div>
            <div className="text-xs text-neutral-400">FaceMatch &amp; 0.00% BAC clear</div>
          </div>
        </div>

        {/* Milestone 2: In Transit (Animated Beacon) */}
        <div className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-400/40">
          <div className="relative w-12 h-12 shrink-0">
            <span className="trip-beacon-ring absolute inset-0 rounded-2xl border-2 border-cyan-400" />
            <div className="relative w-12 h-12 rounded-2xl bg-cyan-500 text-neutral-950 flex items-center justify-center shadow-lg shadow-cyan-500/30">
              <Car className="w-6 h-6" />
            </div>
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-cyan-300">2. In Transit</div>
            <div className="text-sm font-semibold text-white">Woodward Express Corridor</div>
            <div className="text-xs text-cyan-200 font-mono tabular-nums">
              {transitProgress}% of route completed
            </div>
          </div>
        </div>

        {/* Milestone 3: Destination */}
        <div
          className={`flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3.5 rounded-2xl border transition-colors ${
            isNearArrival
              ? 'bg-amber-950/30 border-amber-400/50'
              : 'bg-neutral-950/70 border-white/10'
          }`}
        >
          <div
            className={`w-12 h-12 rounded-2xl border-2 flex items-center justify-center shrink-0 transition-colors ${
              isNearArrival
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-neutral-900 border-white/20 text-neutral-400'
            }`}
          >
            {isNearArrival ? <Flag className="w-6 h-6" /> : <MapPin className="w-6 h-6" />}
          </div>
          <div className="min-w-0">
            <div
              className={`text-xs font-bold ${
                isNearArrival ? 'text-amber-300' : 'text-neutral-400'
              }`}
            >
              3. Destination
            </div>
            <div className="text-sm font-semibold text-white truncate max-w-[220px]">
              {destination}
            </div>
            <div className="text-xs text-neutral-400">
              {isNearArrival ? 'Ring curb alert sent — arriving now' : 'Safe curb arrival ahead'}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile progress bar + Confirm Safe Arrival */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="sm:hidden w-full h-2.5 bg-neutral-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-400 rounded-full transition-all duration-700 trip-flow-bar"
            style={{ width: `${transitProgress}%` }}
          />
        </div>
        {onCompleteTrip && (
          <button
            onClick={onCompleteTrip}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer sm:ml-auto"
          >
            Confirm Safe Arrival &amp; Save STEARSafe Trip
          </button>
        )}
      </div>
    </section>
  );
};
