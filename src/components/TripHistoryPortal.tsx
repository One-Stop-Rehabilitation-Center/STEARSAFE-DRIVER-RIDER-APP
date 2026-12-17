import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  History,
  Search,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  MapPin,
  Navigation,
  RefreshCw,
  RotateCcw,
  Bell,
  Lock,
  Gauge,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import type { TripHistoryItem, TripServiceType } from '../types/ringAndTrips';
import { DriverSafetyBadge } from './DriverSafetyBadge';

interface TripHistoryPortalProps {
  refreshTrigger: number;
  onRebookRoute: (pickup: string, destination: string, serviceType: TripServiceType) => void;
  onRequestSameDriver?: (driverName: string, pickup: string, destination: string, serviceType: TripServiceType) => void;
  onOpenRingHub: () => void;
  speakText: (text: string) => void;
}

type FilterOption = 'all' | 'exceptional' | 'ev' | 'wheelchair_nemt' | 'delivery';

export const TripHistoryPortal: React.FC<TripHistoryPortalProps> = ({
  refreshTrigger,
  onRebookRoute,
  onRequestSameDriver,
  onOpenRingHub,
  speakText,
}) => {
  // Strict Zero-Local-Store Policy: trips live exclusively in ephemeral component state
  const [trips, setTrips] = useState<TripHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<FilterOption>('all');
  const [expandedTripId, setExpandedTripId] = useState<string | null>(null);

  const fetchTrips = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/trips', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`Unable to retrieve trip history (HTTP ${res.status}).`);
      }
      const data = (await res.json()) as { trips?: TripHistoryItem[] };
      setTrips(Array.isArray(data.trips) ? data.trips : []);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not reach STEARSafe trip server. Tap Retry to refresh.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTrips();
  }, [fetchTrips, refreshTrigger]);

  const filteredTrips = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trips.filter((trip) => {
      if (activeFilter === 'exceptional' && trip.ficoDriveScore < 800) return false;
      if (activeFilter === 'ev' && trip.serviceType !== 'ev') return false;
      if (activeFilter === 'wheelchair_nemt' && trip.serviceType !== 'wheelchair_nemt') {
        return false;
      }
      if (activeFilter === 'delivery' && trip.serviceType !== 'delivery') return false;

      if (!q) return true;
      return (
        trip.driverName.toLowerCase().includes(q) ||
        trip.pickup.toLowerCase().includes(q) ||
        trip.destination.toLowerCase().includes(q) ||
        trip.id.toLowerCase().includes(q) ||
        trip.vehicleModel.toLowerCase().includes(q)
      );
    });
  }, [trips, searchQuery, activeFilter]);

  const averageFico = useMemo(() => {
    if (trips.length === 0) return 0;
    const total = trips.reduce((sum, t) => sum + t.ficoDriveScore, 0);
    return Math.round(total / trips.length);
  }, [trips]);

  const getScoreColor = (score: number) => {
    if (score >= 800) return 'text-emerald-400';
    if (score >= 740) return 'text-cyan-400';
    return 'text-amber-400';
  };

  const formatServiceLabel = (service: TripServiceType) => {
    switch (service) {
      case 'ev':
        return 'Bolt EV Eco';
      case 'wheelchair_nemt':
        return 'Wheelchair NEMT';
      case 'delivery':
        return 'Courier Delivery';
      default:
        return 'Standard Ride';
    }
  };

  return (
    <section
      aria-labelledby="trip-history-heading"
      className="bg-[#0b1120] border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-cyan-400 shrink-0" />
            <h2 id="trip-history-heading" className="text-lg font-bold text-white">
              Rider Trip History &amp; STEARSafe Drive Score Archive
            </h2>
          </div>
          <p className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
              <Lock className="w-3.5 h-3.5" />
              <span>Zero-Local-Store Session</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>No Device Honeypot Database</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-neutral-300">
              {trips.length} Verified {trips.length === 1 ? 'Trip' : 'Trips'}
              {averageFico > 0 ? ` · Avg Score ${averageFico}/850` : ''}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenRingHub}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-xs font-semibold text-blue-300 flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>Ring Security &amp; Claims</span>
          </button>

          <button
            onClick={() => {
              fetchTrips();
              speakText('Refreshing trip history from STEARSafe server.');
            }}
            disabled={isLoading}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-neutral-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 text-cyan-400 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Search & Segmented Filter Controls */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by driver, route, or trip ID..."
            aria-label="Search past trips"
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 bg-neutral-950 border border-white/15 rounded-xl text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div
          role="group"
          aria-label="Filter trips"
          className="flex flex-wrap items-center gap-1.5"
        >
          {[
            { id: 'all' as const, label: 'All Trips' },
            { id: 'exceptional' as const, label: '800+ Exceptional' },
            { id: 'ev' as const, label: 'Bolt EV' },
            { id: 'wheelchair_nemt' as const, label: 'Wheelchair NEMT' },
            { id: 'delivery' as const, label: 'Courier' },
          ].map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveFilter(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer border ${
                  active
                    ? 'bg-cyan-500 text-neutral-950 border-cyan-400'
                    : 'bg-neutral-950 text-neutral-300 border-white/10 hover:text-white hover:border-white/25'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Error State with Retry */}
      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-red-950/30 border border-red-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={fetchTrips}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Retry Fetch
          </button>
        </div>
      )}

      {/* Loading Skeleton Rows */}
      {isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Loading trip history">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="p-4 rounded-2xl bg-neutral-950 border border-white/10 animate-pulse flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-2 flex-1">
                <div className="h-3.5 w-48 bg-white/10 rounded" />
                <div className="h-4 w-72 bg-white/15 rounded" />
                <div className="h-3 w-56 bg-white/10 rounded" />
              </div>
              <div className="h-9 w-36 bg-white/10 rounded-xl shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Empty Filter State */}
      {!isLoading && !errorMessage && filteredTrips.length === 0 && (
        <div className="p-8 rounded-2xl bg-neutral-950 border border-white/10 text-center space-y-3">
          <p className="text-sm font-semibold text-white">No matching rides found</p>
          <p className="text-xs text-neutral-400">
            Adjust your search or clear active filters to inspect your verified STEARSafe trip log.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setActiveFilter('all');
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      )}

      {/* Trip History List */}
      {!isLoading && filteredTrips.length > 0 && (
        <div className="space-y-3">
          {filteredTrips.map((trip) => {
            const isExpanded = expandedTripId === trip.id;
            return (
              <article
                key={trip.id}
                className="rounded-2xl bg-neutral-950 border border-white/10 overflow-hidden transition-colors hover:border-white/20"
              >
                {/* Primary Row Toggle */}
                <button
                  type="button"
                  onClick={() => setExpandedTripId(isExpanded ? null : trip.id)}
                  aria-expanded={isExpanded}
                  className="w-full text-left p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer min-h-[44px]"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Metadata line — clean unboxed text with separators */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-400">
                      <span className="font-mono tabular-nums text-neutral-300 font-semibold">
                        {trip.formattedDate}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-neutral-500">{trip.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-cyan-300 font-medium">
                        {formatServiceLabel(trip.serviceType)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-blue-300 font-medium">
                        {trip.ringVerificationStatus === 'package_handoff_verified'
                          ? 'Ring Package Verified'
                          : 'Ring Curb Verified'}
                      </span>
                    </div>

                    {/* Route */}
                    <div className="text-sm sm:text-base font-bold text-white flex flex-wrap items-center gap-1.5">
                      <span className="truncate max-w-full">{trip.pickup}</span>
                      <span className="text-cyan-400" aria-hidden="true">
                        →
                      </span>
                      <span className="truncate max-w-full">{trip.destination}</span>
                    </div>

                    {/* Driver & Vehicle */}
                    <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-neutral-400">Driver:</span>
                      <DriverSafetyBadge
                        driverName={trip.driverName}
                        stateCode={trip.driverState || 'MI'}
                        zipLast3={trip.driverZipLast3 || '201'}
                      />
                      <span aria-hidden="true">·</span>
                      <span>{trip.vehicleModel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {trip.distanceMiles.toFixed(1)} mi · {trip.durationMins} min
                      </span>
                    </div>

                    {trip.communityDiscountAmount && trip.communityDiscountAmount > 0 && (
                      <div className="text-[11px] text-emerald-300 font-mono">
                        5% Give-Back ({trip.communityDiscountLabel || 'Community Service'}): -$
                        {trip.communityDiscountAmount.toFixed(2)} · $
                        {(trip.oneStopDonationCredit ?? trip.communityDiscountAmount).toFixed(2)}{' '}
                        One Stop Rehabilitation Center Credit
                      </div>
                    )}
                  </div>

                  {/* Right Summary: FICO Drive Score + Fare + Chevron */}
                  <div className="flex items-center justify-between lg:justify-end gap-5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/5">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                        STEARSafe Drive Score
                      </div>
                      <div className="flex items-baseline lg:justify-end gap-1.5 mt-0.5">
                        <span
                          className={`text-lg font-bold font-mono tabular-nums ${getScoreColor(
                            trip.ficoDriveScore
                          )}`}
                        >
                          {trip.ficoDriveScore}
                        </span>
                        <span className="text-xs font-mono text-neutral-500">/ 850</span>
                        <span className="text-xs text-neutral-300 font-medium">
                          · {trip.ficoTier}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-neutral-500 font-semibold">
                        Fare
                      </div>
                      <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                        {trip.fare}
                      </div>
                    </div>

                    <span
                      aria-hidden="true"
                      className="w-9 h-9 rounded-xl bg-neutral-900 border border-white/10 flex items-center justify-center text-neutral-300 shrink-0"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </div>
                </button>

                {/* Expanded FICO Breakdown & Rebook Actions */}
                {isExpanded && (
                  <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/10 bg-[#070c18] space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10">
                        <div className="text-[11px] text-neutral-400 flex items-center gap-1">
                          <Gauge className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Smooth Braking</span>
                        </div>
                        <div className="text-base font-bold font-mono tabular-nums text-white mt-1">
                          {trip.brakingScore}%
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10">
                        <div className="text-[11px] text-neutral-400">Gentle Acceleration</div>
                        <div className="text-base font-bold font-mono tabular-nums text-white mt-1">
                          {trip.accelerationScore}%
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10">
                        <div className="text-[11px] text-neutral-400">Hands-Free Compliance</div>
                        <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-1">
                          {trip.handsFreeScore}%
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10">
                        <div className="text-[11px] text-neutral-400">Sobriety &amp; Plate</div>
                        <div className="text-xs font-semibold text-emerald-400 mt-1.5 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{trip.bacVerified ? '0.00% BAC' : 'Pending'} · {trip.vehiclePlate}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                      <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 text-neutral-300">
                          <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{trip.pickup}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-neutral-300">
                          <Navigation className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{trip.destination}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-blue-300">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Ring HMAC Verified</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onRequestSameDriver && (
                          <button
                            type="button"
                            onClick={() => {
                              onRequestSameDriver(trip.driverName, trip.pickup, trip.destination, trip.serviceType);
                              speakText(`Selected ${trip.driverName} for same driver request.`);
                            }}
                            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <ShieldCheck className="w-4 h-4" />
                            <span>Request Same Driver</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onRebookRoute(trip.pickup, trip.destination, trip.serviceType);
                            speakText(`Route loaded for rebooking to ${trip.destination}.`);
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>Rebook Route</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
