/**
 * STEARSafe Ride Options Rules Engine
 *
 * Covers:
 * 1. Pet Rides ($5.00 starting fee; $4.00 to driver) & ADA Service Animals (always $0.00, every driver must accept).
 * 2. Shared Rides (2 adults going the same way -> 20% back on each rider's card if matched;
 *    normal price if unmatched; blocked for car seats, wheelchairs, pets, teens, deliveries, or blocked riders).
 * 3. Split Fare (rider pays full fare so driver is always covered; 2–4 people total;
 *    shareable link refunds each friend's share back to rider's card; STEARSafe stores nothing about friends).
 * 4. Flight Tracking (normalizes airline flight numbers for driver display & optional FlightAware auto-adjust).
 */

export const DEFAULT_PET_RIDE_FEE_USD = 5.0;
export const DEFAULT_PET_DRIVER_PAYOUT_USD = 4.0;
export const SHARED_RIDE_MATCH_CASHBACK_PCT = 20;

export type AnimalRideMode = 'none' | 'pet' | 'service_animal';

export interface RideOptionsState {
  animalMode: AnimalRideMode;
  sharedRideRequested: boolean;
  hasChildCarSeat: boolean;
  hasBlockedRiderConflict: boolean;
  splitFareEnabled: boolean;
  splitTotalPeople: 2 | 3 | 4;
  flightNumber: string;
}

export interface SharedRideEligibilityResult {
  eligible: boolean;
  reasons: string[];
  cashbackPctIfMatched: number;
}

export interface SplitFareBreakdown {
  totalFareUsd: number;
  totalPeople: 2 | 3 | 4;
  friendsCount: number;
  perPersonShareUsd: number;
  riderNetAfterFriendsUsd: number;
  totalRefundBackToRiderUsd: number;
  shareUrl: string;
}

export function getAnimalRideFee(animalMode: AnimalRideMode): {
  riderFeeUsd: number;
  driverShareUsd: number;
  requiresPetOptInDriver: boolean;
  policyLabel: string;
} {
  if (animalMode === 'pet') {
    return {
      riderFeeUsd: DEFAULT_PET_RIDE_FEE_USD,
      driverShareUsd: DEFAULT_PET_DRIVER_PAYOUT_USD,
      requiresPetOptInDriver: true,
      policyLabel: `Pet Ride (+$${DEFAULT_PET_RIDE_FEE_USD.toFixed(2)} · $${DEFAULT_PET_DRIVER_PAYOUT_USD.toFixed(2)} to driver · pet-friendly drivers only)`,
    };
  }
  if (animalMode === 'service_animal') {
    return {
      riderFeeUsd: 0,
      driverShareUsd: 0,
      requiresPetOptInDriver: false,
      policyLabel: 'Service Animal ($0.00 FREE · every driver is required by law to welcome service animals)',
    };
  }
  return {
    riderFeeUsd: 0,
    driverShareUsd: 0,
    requiresPetOptInDriver: false,
    policyLabel: 'No pet or service animal added',
  };
}

export function evaluateSharedRideEligibility(params: {
  serviceType: 'standard' | 'ev' | 'wheelchair_nemt' | 'delivery';
  animalMode: AnimalRideMode;
  hasChildCarSeat: boolean;
  isTeenAccount: boolean;
  hasBlockedRiderConflict: boolean;
}): SharedRideEligibilityResult {
  const reasons: string[] = [];

  if (params.serviceType === 'wheelchair_nemt') {
    reasons.push('Not offered for wheelchair (NEMT) rides.');
  }
  if (params.serviceType === 'delivery') {
    reasons.push('Not offered for courier / delivery orders.');
  }
  if (params.hasChildCarSeat) {
    reasons.push('Not offered when traveling with a child in a car seat.');
  }
  if (params.animalMode === 'pet') {
    reasons.push('Not offered for pet rides.');
  }
  if (params.isTeenAccount) {
    reasons.push('Not offered for teen rider accounts (adults only).');
  }
  if (params.hasBlockedRiderConflict) {
    reasons.push('Not offered when a blocked-rider safety flag is active.');
  }

  return {
    eligible: reasons.length === 0,
    reasons,
    cashbackPctIfMatched: SHARED_RIDE_MATCH_CASHBACK_PCT,
  };
}

export function calculateSharedMatchCashback(
  fareBeforeExtrasUsd: number,
  sharedEnabledAndEligible: boolean
): number {
  if (!sharedEnabledAndEligible || fareBeforeExtrasUsd <= 0) return 0;
  return Number((fareBeforeExtrasUsd * (SHARED_RIDE_MATCH_CASHBACK_PCT / 100)).toFixed(2));
}

export function calculateSplitFare(
  totalFareUsd: number,
  totalPeople: 2 | 3 | 4,
  originUrl = 'https://app.stearsafe.com',
  tripRef = 'TRIP'
): SplitFareBreakdown {
  const safeTotal = Math.max(0, Number(totalFareUsd.toFixed(2)));
  const perPersonShareUsd = Number((safeTotal / totalPeople).toFixed(2));
  const friendsCount = totalPeople - 1;
  const totalRefundBackToRiderUsd = Number((perPersonShareUsd * friendsCount).toFixed(2));
  const riderNetAfterFriendsUsd = Number((safeTotal - totalRefundBackToRiderUsd).toFixed(2));

  // Zero-honeypot split link: contains only trip reference, count, and dollar amount — never friend PII
  const cleanOrigin = originUrl.replace(/\/$/, '');
  const shareUrl = `${cleanOrigin}/?split=${encodeURIComponent(tripRef)}&people=${totalPeople}&share=${perPersonShareUsd.toFixed(2)}`;

  return {
    totalFareUsd: safeTotal,
    totalPeople,
    friendsCount,
    perPersonShareUsd,
    riderNetAfterFriendsUsd,
    totalRefundBackToRiderUsd,
    shareUrl,
  };
}

export function normalizeFlightNumber(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidFlightNumberFormat(normalized: string): boolean {
  return /^[A-Z0-9]{2,3}\d{1,4}$/.test(normalized);
}
