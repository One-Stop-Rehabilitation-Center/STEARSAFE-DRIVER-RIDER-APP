// Favorite drivers and free courtesy items (Jeanell, Dec 17 2026).
//
// Favorite drivers: after a finished trip, a rider can save that driver (up to 10). When booking, the rider can ask
// for a favorite first: only that driver sees the request for the first 2 minutes, then every driver does, so the
// ride is never held up. The favorite is kept on the rider's own account; drivers never see who saved them.
//
// Courtesy items: drivers can list free, sealed, store-bought items they carry. Never sold through STEARSafe.

export const FAVORITES = { max: 10, firstLookMs: 2 * 60_000 } as const;

export type Favorite = { driverId: string; firstName: string; vehicle: string; addedAtMs: number };

/** Can this driver see this open request yet? Other drivers wait while the favorite gets the first look. */
export function favoriteMayAccept(job: { preferredDriverId?: string | null; requestedAtMs?: number }, driverUid: string, now: number): boolean {
  if (!job.preferredDriverId || job.preferredDriverId === driverUid) return true;
  return now - (job.requestedAtMs ?? 0) >= FAVORITES.firstLookMs;
}

/** Add a driver to the front of the list (no duplicates, at most 10). */
export function addFavorite(list: Favorite[], f: Favorite): Favorite[] {
  return [f, ...list.filter((x) => x.driverId !== f.driverId)].slice(0, FAVORITES.max);
}

/** Jeanell, Dec 17: complimentary items only on rides over $10, and only when the driver chooses them at accept. */
export const COURTESY_MIN_FARE_CENTS = 1000;
export function courtesyOffered(rideFareCents: number, driverChoseItems: boolean, items: readonly string[]): boolean {
  return driverChoseItems && items.length > 0 && rideFareCents > COURTESY_MIN_FARE_CENTS;
}

export const COURTESY_ITEMS = [
  { key: 'water', label: 'Bottled water' },
  { key: 'mints', label: 'Mints or gum' },
  { key: 'snacks', label: 'Sealed snacks' },
  { key: 'chargers', label: 'Phone chargers' },
  { key: 'masks', label: 'Face masks' },
  { key: 'tissues', label: 'Tissues and wipes' },
  { key: 'umbrella', label: 'Umbrella' },
] as const;
export type CourtesyKey = (typeof COURTESY_ITEMS)[number]['key'];

export const COURTESY_RULES = [
  'Free only. Never charge riders for these. Offered only on rides over $10, when you choose “Accept with complimentary items”.',
  'Food and drinks must be sealed, store-bought and shelf-stable, with the label on. Nothing homemade or opened.',
  'Offer only when the rider asks. For children, ask the parent first.',
];

export function cleanCourtesy(raw: unknown): CourtesyKey[] {
  if (!Array.isArray(raw)) return [];
  return COURTESY_ITEMS.map((i) => i.key).filter((k) => raw.includes(k));
}

export const courtesyText = (keys: CourtesyKey[]) =>
  keys.map((k) => COURTESY_ITEMS.find((i) => i.key === k)?.label.toLowerCase()).filter(Boolean).join(', ');
