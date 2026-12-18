// Booking fee and who pays the per-trip insurance.
//
// Booking fee: $2.99 on every booking, kept by STEARSafe (it pays for the safety checks). Never paid to the driver,
// never discounted.
//
// Per-trip insurance (the booking quote: rider Period 3 + driver Period 3) is split three ways:
//   split   - the default: rider pays half (the odd cent), driver pays half out of their earnings.
//   driver  - the driver chose "I pay the whole trip insurance" (a business expense for them):
//             the rider's half is refunded to the rider when that driver accepts.
//   company - the ride is billed to a company group: the company pays all of it, the driver pays none.
// The driver's drive to the pickup (Period 2) is always the driver's, added at pickup.

export const BOOKING_FEE_CENTS = 299;

export type InsurancePayer = 'split' | 'driver' | 'company';

export function insuranceShares(totalCents: number, payer: InsurancePayer): { riderCents: number; driverCents: number } {
  const t = Math.max(0, Math.round(totalCents));
  if (payer === 'driver') return { riderCents: 0, driverCents: t };
  if (payer === 'company') return { riderCents: t, driverCents: 0 };
  const half = Math.floor(t / 2);
  return { riderCents: t - half, driverCents: half };
}

/** Who pays on this booking: company-billed rides are the company's; everything else starts as a split. */
export function payerForBooking(billedToCompany: boolean): InsurancePayer {
  return billedToCompany ? 'company' : 'split';
}

export const PAYER_LABEL: Record<InsurancePayer, string> = {
  split: 'Split between rider and driver',
  driver: 'Paid in full by the driver',
  company: 'Paid in full by the company',
};
