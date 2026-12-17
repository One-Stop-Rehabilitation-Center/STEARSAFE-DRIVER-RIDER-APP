import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  HeartHandshake,
  PawPrint,
  Plane,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AnimalRideMode,
  DEFAULT_PET_DRIVER_PAYOUT_USD,
  DEFAULT_PET_RIDE_FEE_USD,
  RideOptionsState,
  calculateSharedMatchCashback,
  calculateSplitFare,
  evaluateSharedRideEligibility,
  isValidFlightNumberFormat,
  normalizeFlightNumber,
} from '../utils/rideOptionsRules';

interface RideOptionsPanelProps {
  options: RideOptionsState;
  onChange: (next: RideOptionsState) => void;
  serviceType: 'standard' | 'ev' | 'wheelchair_nemt' | 'delivery';
  isTeenAccount: boolean;
  totalFareUsd: number;
  baseFareForShareUsd: number;
  speakText?: (text: string) => void;
}

interface FlightLookupStatus {
  flightNumber: string;
  liveTrackingActive: boolean;
  statusLabel: string;
  pickupAdjustmentNote: string;
  privacyNotice?: string;
}

export const RideOptionsPanel: React.FC<RideOptionsPanelProps> = ({
  options,
  onChange,
  serviceType,
  isTeenAccount,
  totalFareUsd,
  baseFareForShareUsd,
  speakText,
}) => {
  const [splitCopied, setSplitCopied] = useState(false);
  const [flightLoading, setFlightLoading] = useState(false);
  const [flightStatus, setFlightStatus] = useState<FlightLookupStatus | null>(null);
  const [flightError, setFlightError] = useState<string | null>(null);

  const sharedEligibility = evaluateSharedRideEligibility({
    serviceType,
    animalMode: options.animalMode,
    hasChildCarSeat: options.hasChildCarSeat,
    isTeenAccount,
    hasBlockedRiderConflict: options.hasBlockedRiderConflict,
  });

  const sharedActive = options.sharedRideRequested && sharedEligibility.eligible;
  const potentialCashback = calculateSharedMatchCashback(baseFareForShareUsd, sharedActive);

  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://app.stearsafe.com';

  const splitBreakdown = calculateSplitFare(
    totalFareUsd,
    options.splitTotalPeople,
    origin,
    `STEAR-${Math.round(totalFareUsd * 100)}`
  );

  const setAnimalMode = (mode: AnimalRideMode) => {
    const next: RideOptionsState = {
      ...options,
      animalMode: mode,
      // Auto-turn off shared ride if pet is selected
      sharedRideRequested: mode === 'pet' ? false : options.sharedRideRequested,
    };
    onChange(next);
    if (mode === 'pet') {
      speakText?.(
        `Pet ride added for $${DEFAULT_PET_RIDE_FEE_USD.toFixed(2)}. $${DEFAULT_PET_DRIVER_PAYOUT_USD.toFixed(2)} goes to a driver who accepts pets.`
      );
    } else if (mode === 'service_animal') {
      speakText?.('Service animal noted. Service animals always ride free on STEARSafe.');
    }
  };

  const handleCopySplitLink = async () => {
    try {
      await navigator.clipboard.writeText(splitBreakdown.shareUrl);
      setSplitCopied(true);
      speakText?.('Split fare link copied. STEARSafe keeps nothing about your friends.');
      setTimeout(() => setSplitCopied(false), 3000);
    } catch {
      setSplitCopied(true);
      setTimeout(() => setSplitCopied(false), 3000);
    }
  };

  const handleCheckFlight = async () => {
    const cleaned = normalizeFlightNumber(options.flightNumber);
    if (!cleaned) {
      setFlightError('Enter a flight number such as DL1428 or AA210.');
      setFlightStatus(null);
      return;
    }
    if (!isValidFlightNumberFormat(cleaned)) {
      setFlightError('Use airline code + flight number (example: DL1428, WN405).');
      setFlightStatus(null);
      return;
    }

    setFlightLoading(true);
    setFlightError(null);
    try {
      const res = await fetch(`/api/flights/status?flight=${encodeURIComponent(cleaned)}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok) {
        setFlightError(data.error || 'Could not check flight right now.');
        setFlightStatus(null);
      } else {
        setFlightStatus({
          flightNumber: data.flightNumber || cleaned,
          liveTrackingActive: Boolean(data.liveTrackingActive),
          statusLabel: data.statusLabel || 'Flight number attached for driver',
          pickupAdjustmentNote: data.message || 'Driver sees your flight number.',
          privacyNotice: data.privacyNotice,
        });
        speakText?.(`Flight ${cleaned} attached to your ride request.`);
      }
    } catch {
      setFlightError('Network error checking flight status. Your driver will still see the flight number.');
    } finally {
      setFlightLoading(false);
    }
  };

  return (
    <div className="p-3.5 rounded-2xl bg-neutral-900/80 border border-cyan-500/25 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-white flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>Ride Options (Pets · Shared · Split Fare · Flight)</span>
        </span>
        <span className="text-[10px] font-mono text-cyan-300">Transparent Rules</span>
      </div>

      {/* 1. PET RIDES & SERVICE ANIMALS */}
      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <PawPrint className="w-3.5 h-3.5 text-amber-400" />
            <span>Pets &amp; Service Animals</span>
          </span>
          <span className="text-[10px] font-mono text-emerald-300">
            Service Animals: Always FREE
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => setAnimalMode('none')}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
              options.animalMode === 'none'
                ? 'bg-cyan-500/20 border-cyan-400 text-white'
                : 'bg-neutral-900 border-white/10 text-neutral-400 hover:text-white'
            }`}
          >
            No Animal
          </button>
          <button
            type="button"
            onClick={() => setAnimalMode('pet')}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
              options.animalMode === 'pet'
                ? 'bg-amber-400 text-neutral-950 border-amber-300 font-bold'
                : 'bg-neutral-900 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            Pet (+${DEFAULT_PET_RIDE_FEE_USD.toFixed(0)})
          </button>
          <button
            type="button"
            onClick={() => setAnimalMode('service_animal')}
            className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
              options.animalMode === 'service_animal'
                ? 'bg-emerald-500 text-neutral-950 border-emerald-400 font-bold'
                : 'bg-neutral-900 border-white/10 text-emerald-300 hover:text-white'
            }`}
          >
            Service Animal ($0)
          </button>
        </div>

        <p className="text-[10px] text-neutral-400 leading-relaxed">
          {options.animalMode === 'pet'
            ? `Pet ride adds $${DEFAULT_PET_RIDE_FEE_USD.toFixed(2)} ($${DEFAULT_PET_DRIVER_PAYOUT_USD.toFixed(2)} goes straight to the driver). Only drivers who turn on "I accept pets" see this ride.`
            : options.animalMode === 'service_animal'
            ? 'Service animals always ride free ($0.00), and every STEARSafe driver is required to welcome them.'
            : 'Bringing a pet adds $5 ($4 to the driver) and routes only to pet-friendly drivers. Service animals always ride free.'}
        </p>
      </div>

      {/* 2. SHARED RIDES (20% BACK IF MATCHED) */}
      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>Shared Ride (20% Back on Card)</span>
          </span>
          <button
            type="button"
            disabled={!sharedEligibility.eligible}
            onClick={() =>
              onChange({
                ...options,
                sharedRideRequested: !options.sharedRideRequested,
              })
            }
            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              sharedActive
                ? 'bg-cyan-400 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            {sharedActive ? 'Shared: ON' : 'Shared: OFF'}
          </button>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer">
          <input
            type="checkbox"
            checked={options.hasChildCarSeat}
            onChange={(e) =>
              onChange({
                ...options,
                hasChildCarSeat: e.target.checked,
                sharedRideRequested: e.target.checked ? false : options.sharedRideRequested,
              })
            }
            className="rounded accent-cyan-400"
          />
          <span>Traveling with a child in a car seat</span>
        </label>

        {!sharedEligibility.eligible ? (
          <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/35 text-[10px] text-amber-200 flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Shared ride unavailable:</strong> {sharedEligibility.reasons.join(' ')}
            </span>
          </div>
        ) : sharedActive ? (
          <div className="p-2 rounded-lg bg-cyan-950/40 border border-cyan-400/35 text-[10px] text-cyan-200 flex items-start gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              If matched with another adult going the same way, you get{' '}
              <strong>20% back (~${potentialCashback.toFixed(2)})</strong> on your card. If nobody matches, it&apos;s a normal solo ride at the normal price.
            </span>
          </div>
        ) : (
          <p className="text-[10px] text-neutral-400 leading-relaxed">
            Two adults going the same way share one car and each gets 20% back on their card. Not offered for children in car seats, wheelchairs, pets, teens, or blocked riders.
          </p>
        )}
      </div>

      {/* 3. SPLIT FARE (2–4 PEOPLE, ZERO FRIEND DATA KEPT) */}
      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            <span>Split Fare with Friends (2–4 People)</span>
          </span>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...options,
                splitFareEnabled: !options.splitFareEnabled,
              })
            }
            className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
              options.splitFareEnabled
                ? 'bg-emerald-400 text-neutral-950'
                : 'bg-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            {options.splitFareEnabled ? 'Split: ON' : 'Split: OFF'}
          </button>
        </div>

        {options.splitFareEnabled ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-1.5">
              {([2, 3, 4] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChange({ ...options, splitTotalPeople: count })}
                  className={`flex-1 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                    options.splitTotalPeople === count
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-neutral-900 border-white/10 text-neutral-400'
                  }`}
                >
                  {count} People
                </button>
              ))}
            </div>

            <div className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/30 text-[11px] space-y-1">
              <div className="flex justify-between text-neutral-300">
                <span>You pay upfront (driver always covered):</span>
                <span className="font-mono font-bold text-white">
                  ${splitBreakdown.totalFareUsd.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-emerald-300">
                <span>
                  Each friend pays ({splitBreakdown.friendsCount}{' '}
                  {splitBreakdown.friendsCount === 1 ? 'friend' : 'friends'}):
                </span>
                <span className="font-mono font-bold">
                  ${splitBreakdown.perPersonShareUsd.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-cyan-300">
                <span>Refunded back to your card:</span>
                <span className="font-mono font-bold">
                  +${splitBreakdown.totalRefundBackToRiderUsd.toFixed(2)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={splitBreakdown.shareUrl}
                aria-label="Split fare share link"
                className="flex-1 rounded-lg bg-neutral-900 border border-white/10 px-2.5 py-1.5 text-[10px] font-mono text-neutral-300 truncate"
              />
              <button
                type="button"
                onClick={handleCopySplitLink}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{splitCopied ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <p className="text-[10px] text-neutral-400 flex items-center gap-1">
              <HeartHandshake className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>STEARSafe keeps nothing about your friends—no friend names, emails, or cards stored.</span>
            </p>
          </div>
        ) : (
          <p className="text-[10px] text-neutral-400">
            You pay the full fare so your driver is always covered, then send a link to 1–3 friends. Each share refunds back to your card; STEARSafe keeps nothing about your friends.
          </p>
        )}
      </div>

      {/* 4. FLIGHT TRACKING */}
      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-white flex items-center gap-1.5">
            <Plane className="w-3.5 h-3.5 text-sky-400" />
            <span>Airport Flight Tracking (Optional)</span>
          </span>
          <span className="text-[10px] font-mono text-neutral-400">DTW / Any Airport</span>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            maxLength={8}
            value={options.flightNumber}
            onChange={(e) => {
              const cleaned = normalizeFlightNumber(e.target.value);
              onChange({ ...options, flightNumber: cleaned });
              if (flightError) setFlightError(null);
            }}
            placeholder="Flight # (e.g. DL1428)"
            className="flex-1 rounded-lg bg-neutral-900 border border-white/15 px-3 py-1.5 text-xs font-mono text-white uppercase outline-none focus:border-sky-400"
          />
          <button
            type="button"
            disabled={flightLoading}
            onClick={handleCheckFlight}
            className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
          >
            {flightLoading ? 'Checking…' : 'Attach Flight'}
          </button>
        </div>

        {flightError && (
          <div className="text-[10px] text-amber-300 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 shrink-0" />
            <span>{flightError}</span>
          </div>
        )}

        {flightStatus && (
          <div className="p-2 rounded-lg bg-sky-950/35 border border-sky-400/35 text-[10px] text-sky-100 space-y-0.5">
            <div className="font-bold text-sky-300">
              Flight {flightStatus.flightNumber} · {flightStatus.statusLabel}
            </div>
            <div>{flightStatus.pickupAdjustmentNote}</div>
            {flightStatus.privacyNotice && (
              <div className="text-neutral-400">{flightStatus.privacyNotice}</div>
            )}
          </div>
        )}

        {!flightStatus && !flightError && (
          <p className="text-[10px] text-neutral-400 leading-relaxed">
            Add your flight number so your driver sees it right away. Pickup time shifts automatically when your flight is early or late once FlightAware (<code className="text-neutral-300">FLIGHT_API_KEY</code>) is enabled.
          </p>
        )}
      </div>
    </div>
  );
};
