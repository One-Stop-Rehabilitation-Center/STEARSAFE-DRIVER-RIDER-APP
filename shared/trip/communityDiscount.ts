// Community discount (Jeanell, Dec 17 2026): 5% off for people in these groups, on their word. No proof is
// asked for, and STEARSafe never records WHICH group someone is in, only that they turned the discount on.
// STEARSafe pays for it out of its own share: the driver is paid on the full fare.
// Not a donation and not a tax credit: the app must never call it either.
import { monthKey } from '../rewards/tiers.ts';

export const COMMUNITY_DISCOUNT = { pct: 5, maxCentsPerRide: 300, maxRidesPerMonth: 30 } as const;

export const DISCOUNT_GROUPS = [
  'Seniors (65 and older)',
  'Active military and veterans',
  'Police, firefighters, EMTs and other first responders',
  'Teachers, nurses and health care workers',
  'City, county, state and federal public employees',
  'Community and nonprofit workers',
  'People with a disability',
  'Low-income riders (including SNAP, Medicaid, SSI, TANF or WIC)',
  'People experiencing homelessness',
  'Returning citizens (formerly incarcerated)',
  'Students',
  'Caregivers',
] as const;

/** The discount on one ride's fare (not on insurance, car seats or other fees). */
export function communityDiscountCents(fareCents: number): number {
  return Math.min(COMMUNITY_DISCOUNT.maxCentsPerRide, Math.round((Math.max(0, fareCents) * COMMUNITY_DISCOUNT.pct) / 100));
}

/** Whether this rider gets the discount on a new ride. Company-paid rides never do (the company pays). */
export function discountApplies(u: { communityDiscount?: { on?: boolean }; discountUses?: Record<string, number> } | undefined, billedToGroup: boolean, nowMs = Date.now()): boolean {
  if (billedToGroup || u?.communityDiscount?.on !== true) return false;
  return (u.discountUses?.[monthKey(nowMs)] ?? 0) < COMMUNITY_DISCOUNT.maxRidesPerMonth;
}
