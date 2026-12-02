import React, { useState, useEffect } from 'react';
import { MapPin, Car, Flag, CheckCircle2, Clock } from 'lucide-react';

interface TripProgressStepperProps {
  pickup: string;
  destination: string;
  eta: string;
  driverName: string;
  onCompleteTrip?: () => void;
}

export const TripProgressStepper: React.FC<TripProgressStepperProps> = ({
  pickup,
  destination,
  eta,
  driverName,
  onCompleteTrip,
}) => {
  const [transitProgress, setTransitProgress] = useState<number>(42);

  useEffect(() => {
    const interval = setInterval(() => {
      setTransitProgress((prev) => {
        if (prev >= 96) return 96;
        return prev + 3;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const isNearArrival = transitProgress >= 90;

  return (
    <section
      aria-label="Live Trip Progress"
      className="p-5 sm:p-6 bg-[#0b1120] border border-cyan-500/35 rounded-3xl space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-white">Live Trip Progress</h3>
          <p className="text-xs text-neutral-400">
            Pilot {driverName} · Hands-free verified route
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-cyan-300">
          <Clock className="w-4 h-4 text-cyan-400" />
          <span>{isNearArrival ? 'Arriving now (< 1 min)' : `ETA ${eta} · ${transitProgress}% complete`}</span>
        </div>
      </div>

      {/* Animated CSS Stepper Track */}
      <div className="relative pt-2 pb-1">
        {/* Background Rail */}
        <div className="hidden sm:block absolute top-8 left-[14%] right-[14%] h-1.5 bg-neutral-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-blue-400 rounded-full transition-all duration-700 trip-flow-bar"
            style={{ width: `${transitProgress}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 relative z-10">
          {/* Milestone 1: Pickup */}
          <div className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3 sm:p-0 rounded-2xl bg-neutral-950/60 sm:bg-transparent border border-white/5 sm:border-0">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 flex items-center justify-center text-emerald-300 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-emerald-400">1. Pickup Confirmed</div>
              <div className="text-sm font-semibold text-white truncate max-w-[200px]">{pickup}</div>
              <div className="text-xs text-neutral-400">FaceMatch & ID verified</div>
            </div>
          </div>

          {/* Milestone 2: In Transit (Animated) */}
          <div className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3 sm:p-0 rounded-2xl bg-cyan-950/30 sm:bg-transparent border border-cyan-500/30 sm:border-0">
            <div className="relative w-12 h-12 shrink-0">
              <span className="trip-beacon-ring absolute inset-0 rounded-2xl border-2 border-cyan-400" />
              <div className="relative w-12 h-12 rounded-2xl bg-cyan-500 text-neutral-950 flex items-center justify-center shadow-lg shadow-cyan-500/30">
                <Car className="w-6 h-6" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-cyan-300">2. In Transit</div>
              <div className="text-sm font-semibold text-white">Woodward Express Corridor</div>
              <div className="text-xs text-neutral-400 font-mono tabular-nums">{transitProgress}% of route</div>
            </div>
          </div>

          {/* Milestone 3: Destination */}
          <div className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 p-3 sm:p-0 rounded-2xl bg-neutral-950/60 sm:bg-transparent border border-white/5 sm:border-0">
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
              <div className={`text-xs font-bold ${isNearArrival ? 'text-amber-300' : 'text-neutral-400'}`}>
                3. Destination
              </div>
              <div className="text-sm font-semibold text-white truncate max-w-[200px]">{destination}</div>
              <div className="text-xs text-neutral-400">
                {isNearArrival ? 'Approaching drop-off curb' : 'Safe curb arrival'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile progress bar + Optional Arrival Confirmation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="sm:hidden w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-400 to-cyan-400 rounded-full transition-all duration-700 trip-flow-bar"
            style={{ width: `${transitProgress}%` }}
          />
        </div>
        {onCompleteTrip && (
          <button
            onClick={onCompleteTrip}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs transition-colors cursor-pointer sm:ml-auto"
          >
            Confirm Safe Arrival
          </button>
        )}
      </div>
    </section>
  );
};
