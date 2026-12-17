/**
 * STEARSafe pricing — SET YOUR OWN RATES HERE before launch.
 *
 * All prices are in US cents. The server is the only place fares are
 * calculated; the app can never set its own price.
 */

export type JobType = 'ride' | 'freight' | 'escort' | 'medical_courier' | 'food_delivery';

export const JOB_TYPES: JobType[] = ['ride', 'freight', 'escort', 'medical_courier', 'food_delivery'];
/** Food delivery is ordered from a Verified Vendor in the Food Safety Hub, not booked directly. */
export const BOOKABLE_JOB_TYPES: JobType[] = ['ride', 'freight', 'escort', 'medical_courier'];

export interface Rate {
  label: string;
  baseCents: number;
  perMileCents: number;
  perMinuteCents: number;
  minimumCents: number;
}

export const RATES: Record<JobType, Rate> = {
  ride: { label: 'Safe Ride', baseCents: 300, perMileCents: 150, perMinuteCents: 30, minimumCents: 1000 },
  freight: { label: 'Long-Haul Freight', baseCents: 15000, perMileCents: 275, perMinuteCents: 0, minimumCents: 50000 },
  escort: { label: 'Escort / Pilot Car', baseCents: 10000, perMileCents: 200, perMinuteCents: 0, minimumCents: 35000 },
  // Priced to the 2026 market for sedan medical couriers (about $1.40–$1.90 a mile on longer routes).
  medical_courier: { label: 'Medical Courier', baseCents: 500, perMileCents: 175, perMinuteCents: 0, minimumCents: 2500 },
  // Food Safety Hub deliveries from Verified Vendors (placeholder rates: set your own before launch).
  food_delivery: { label: 'Food Delivery', baseCents: 399, perMileCents: 125, perMinuteCents: 0, minimumCents: 599 },
};

/** STEARSafe's share of each completed job (the rest is the driver's earnings). */
export const PLATFORM_FEE_PERCENT = 20;

export function quoteCents(type: JobType, miles: number, minutes: number): number {
  const r = RATES[type];
  const raw = r.baseCents + Math.round(miles * r.perMileCents) + Math.round(minutes * r.perMinuteCents);
  return Math.max(r.minimumCents, raw);
}

export function driverEarningsCents(fareCents: number): number {
  return Math.round(fareCents * (1 - PLATFORM_FEE_PERCENT / 100));
}
