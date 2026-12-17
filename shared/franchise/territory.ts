// STEARSafe franchise territories. A franchise operator owns an area (a centre point and radius).
// Every job that starts inside it is credited to that franchise, and the operator earns an agreed share of
// STEARSafe's platform fee on it. Overlapping areas: the nearest centre wins.
//
// LEGAL: before STEARSafe OFFERS or SELLS a franchise it must give buyers a Franchise Disclosure Document
// (FTC Franchise Rule, 16 CFR 436) and file Michigan's annual notice ($250) under the Franchise Investment Law.
// This code only tracks territories and revenue shares; it does not sell anything.
import { milesBetween } from '../safety/dispatchPriority.ts';

export interface Territory {
  id: string;
  name: string;
  centre: { lat: number; lng: number };
  radiusMiles: number;
  /** Operator's share of STEARSafe's platform fee, 0–100. */
  sharePct: number;
  active: boolean;
}

export function territoryFor(point: { lat: number; lng: number }, territories: Territory[]): Territory | null {
  let best: Territory | null = null;
  let bestMiles = Infinity;
  for (const t of territories) {
    if (!t.active) continue;
    const d = milesBetween(point, t.centre);
    if (d <= t.radiusMiles && d < bestMiles) {
      best = t;
      bestMiles = d;
    }
  }
  return best;
}

/** Splits STEARSafe's platform fee between STEARSafe and the franchise. Rounds in STEARSafe's favour by at most 1 cent. */
export function splitPlatformFee(platformFeeCents: number, sharePct: number): { franchiseCents: number; stearsafeCents: number } {
  const pct = Math.max(0, Math.min(100, sharePct));
  const franchiseCents = Math.floor((platformFeeCents * pct) / 100);
  return { franchiseCents, stearsafeCents: platformFeeCents - franchiseCents };
}

export function validateTerritory(t: Partial<Territory>): string | null {
  if (!t.name || t.name.length > 80) return 'Give the territory a name.';
  if (!t.centre || !Number.isFinite(t.centre.lat) || !Number.isFinite(t.centre.lng) || Math.abs(t.centre.lat) > 90 || Math.abs(t.centre.lng) > 180) return 'Centre point is not valid.';
  if (!(Number(t.radiusMiles) > 0 && Number(t.radiusMiles) <= 100)) return 'Radius must be 1–100 miles.';
  if (!(Number(t.sharePct) >= 0 && Number(t.sharePct) <= 100)) return 'Share must be 0–100%.';
  return null;
}
