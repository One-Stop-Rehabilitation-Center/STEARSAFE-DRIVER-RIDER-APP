// Child car seats. STEARSafe rule: no child under 8 (or under 4'9") rides without the right car seat.
// That follows Michigan law (MCL 257.710d / 257.710e: car seat under 4, booster under 8 or 4'9").
// The family brings the seat, or the driver supplies one for $10: $5 to the driver, $5 to STEARSafe.

export const SEAT_TYPES = [
  { key: 'infant', label: 'Infant seat (rear-facing)', who: 'babies, usually under 2' },
  { key: 'convertible', label: 'Toddler / convertible seat', who: 'toddlers, usually 2 to 4' },
  { key: 'booster', label: 'Booster seat', who: 'kids 4 to 8, or until 4 ft 9 in' },
] as const;
export type SeatType = (typeof SEAT_TYPES)[number]['key'];
export type ChildSeat = { seat: SeatType; source: 'own' | 'driver' };
export type DriverSeats = Partial<Record<SeatType, number>>;

export const CAR_SEAT = { feeCents: 1000, driverCents: 500, maxChildren: 3 } as const;

const isSeat = (s: unknown): s is SeatType => SEAT_TYPES.some((t) => t.key === s);

export function cleanChildren(raw: unknown): ChildSeat[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c): c is { seat: unknown; source: unknown } => !!c && typeof c === 'object')
    .filter((c) => isSeat(c.seat))
    .slice(0, CAR_SEAT.maxChildren)
    .map((c) => ({ seat: c.seat as SeatType, source: c.source === 'driver' ? 'driver' : 'own' }));
}

export function cleanDriverSeats(raw: unknown): DriverSeats {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: DriverSeats = {};
  for (const t of SEAT_TYPES) {
    const n = Math.floor(Number(o[t.key]));
    if (n > 0) out[t.key] = Math.min(3, n);
  }
  return out;
}

/** What the driver-supplied seats add to the fare, and the driver's share of it. */
export function seatCharge(children: ChildSeat[]): { feeCents: number; driverCents: number; count: number } {
  const count = children.filter((c) => c.source === 'driver').length;
  return { feeCents: count * CAR_SEAT.feeCents, driverCents: count * CAR_SEAT.driverCents, count };
}

/** Seats the driver must bring for this trip, by type. */
export function seatsNeeded(children: ChildSeat[]): DriverSeats {
  const out: DriverSeats = {};
  for (const c of children) if (c.source === 'driver') out[c.seat] = (out[c.seat] ?? 0) + 1;
  return out;
}

/** Whether a driver carries every seat this trip needs. */
export function driverHasSeats(have: DriverSeats, children: ChildSeat[]): boolean {
  const need = seatsNeeded(children);
  return SEAT_TYPES.every((t) => (have[t.key] ?? 0) >= (need[t.key] ?? 0));
}

export const seatLabel = (s: SeatType) => SEAT_TYPES.find((t) => t.key === s)?.label ?? s;

/** Driver note for the job card. */
export function seatNote(children: ChildSeat[]): string | null {
  if (!children.length) return null;
  const own = children.filter((c) => c.source === 'own').map((c) => seatLabel(c.seat));
  const drv = children.filter((c) => c.source === 'driver').map((c) => seatLabel(c.seat));
  const parts = [`${children.length} child${children.length > 1 ? 'ren' : ''} riding.`];
  if (own.length) parts.push(`Family brings: ${own.join(', ')}.`);
  if (drv.length) parts.push(`YOU supply: ${drv.join(', ')} (you earn $5 each).`);
  parts.push('Every child must be buckled in a car seat before you start the trip.');
  return parts.join(' ');
}
