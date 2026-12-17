// Community discount (Jeanell, Dec 17 2026): 5% off for people in these groups, on their word. No proof is
// asked for, and STEARSafe never records WHICH group someone is in, only that they turned the discount on.
// STEARSafe pays for it out of its own share: the driver is paid on the full fare.
// Not a donation and not a tax credit: the app must never call it either.
import { monthKey } from '../rewards/tiers.ts';

/** Jeanell, Dec 17: up to $20 off a ride and $100 off a month per person. */
export const COMMUNITY_DISCOUNT = { pct: 5, maxCentsPerRide: 2000, maxCentsPerMonth: 10000 } as const;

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

/** The discount on one ride's fare (not on insurance, car seats or other fees), within what's left this month. */
export function communityDiscountCents(fareCents: number, leftThisMonthCents: number = COMMUNITY_DISCOUNT.maxCentsPerMonth): number {
  const pct = Math.round((Math.max(0, fareCents) * COMMUNITY_DISCOUNT.pct) / 100);
  return Math.max(0, Math.min(COMMUNITY_DISCOUNT.maxCentsPerRide, Math.max(0, leftThisMonthCents), pct));
}

/** How much discount this rider has left this month. 0 if it's off. Company-paid rides never get it. */
export function discountLeftCents(u: { communityDiscount?: { on?: boolean }; discountCentsUsed?: Record<string, number> } | undefined, billedToGroup: boolean, nowMs = Date.now()): number {
  if (billedToGroup || u?.communityDiscount?.on !== true) return 0;
  return Math.max(0, COMMUNITY_DISCOUNT.maxCentsPerMonth - (u.discountCentsUsed?.[monthKey(nowMs)] ?? 0));
}
