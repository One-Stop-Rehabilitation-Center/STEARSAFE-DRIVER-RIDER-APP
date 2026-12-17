// STEARSafe licensing ("franchise"): transportation companies — Uber, Lyft, fleets, medical-ride and school
// transport, delivery companies — pay to use STEARSafe's safety components in their own operations.
// Partners, not competitors. Prices are from Jeanell's earlier builds (companyUpfrontFeeContractPdf,
// FleetFranchiseBillboardModal, B2BSaasRoyaltyLicensingPortal) as placeholders.

export const MODULES = [
  { key: 'driver_safety_check', label: 'Driver safety check', what: 'Voice check when going online and every 2 hours; rest hold after a failed check.' },
  { key: 'vehicle_guard', label: 'Vehicle Guard', what: 'Car stays locked once safely parked until the driver rests and passes; never while moving.' },
  { key: 'road_watch', label: 'Road Watch', what: 'Mounted phone watches the road and the driver and warns out loud; nothing recorded.' },
  { key: 'driver_sign', label: 'Rider–driver QR check', what: 'Riders scan the driver’s sign to confirm it’s their driver.' },
  { key: 'car_seats', label: 'Child car seat rules', what: 'No child rides without the right seat; driver-supplied seats.' },
  { key: 'trip_insurance', label: 'Per-trip insurance', what: 'Coverage priced and charged per trip by insurance period.' },
  { key: 'ride_check_in', label: 'Ride check-in', what: 'Private “How’s your ride?” with a quiet help button.' },
] as const;
export type ModuleKey = (typeof MODULES)[number]['key'];
export const isModule = (k: unknown): k is ModuleKey => MODULES.some((m) => m.key === k);

export const LICENSE = {
  royaltyPct: 8, // monthly royalty on the gross of trips the partner reports
  units: { micro: 1_000, small: 10_000, mid: 100_000, enterprise: 100_000, enterpriseLarge: 1_000_000, mega: 1_000_000 },
} as const;

/** One-time license fee by fleet size (old build's schedule). One unit = one safety-checked trip. */
export function upfrontTier(driverCount: number): { tier: string; upfrontCents: number; units: number } {
  const n = Math.max(1, Math.floor(driverCount));
  if (n <= 10) return { tier: 'Micro fleet (1–10 drivers)', upfrontCents: 20_000_00, units: 1_000 };
  if (n <= 50) return { tier: 'Small fleet (11–50 drivers)', upfrontCents: 50_000_00, units: 10_000 };
  if (n <= 100) return { tier: 'Mid-size fleet (51–100 drivers)', upfrontCents: 100_000_00, units: 100_000 };
  if (n <= 1000) {
    const dollars = Math.round(250_000 + ((n - 100) / 900) * 250_000);
    return { tier: 'Enterprise fleet (101–1,000 drivers)', upfrontCents: dollars * 100, units: n > 500 ? 1_000_000 : 100_000 };
  }
  const dollars = Math.min(5_000_000, 1_000_000 + Math.floor((n - 1000) / 1000) * 500_000);
  return { tier: 'Global enterprise (1,000+ drivers)', upfrontCents: dollars * 100, units: 1_000_000 };
}

/** Royalty owed on one reported trip. */
export const royaltyCents = (grossCents: number) => Math.round(Math.max(0, grossCents) * LICENSE.royaltyPct / 100);

export type DriverSafetyStatus = { cleared: boolean; reasons: string[]; lastCheckPassedAtMs: number | null; vehicleGuard: boolean };

/** Whether a driver may take a partner's trip right now, from STEARSafe's own safety data. */
export function driverClearance(s: { hasBaseline: boolean; holdActive: boolean; checkDue: boolean; lastPassAtMs: number | null; vehicleGuard: boolean }, modules: ModuleKey[]): DriverSafetyStatus {
  const reasons: string[] = [];
  if (modules.includes('driver_safety_check')) {
    if (!s.hasBaseline) reasons.push('Driver hasn’t set up the STEARSafe voice check.');
    if (s.holdActive) reasons.push('Driver is on a STEARSafe rest hold.');
    else if (s.checkDue) reasons.push('Driver’s 2-hour safety check is due.');
  }
  if (modules.includes('vehicle_guard') && !s.vehicleGuard) reasons.push('No Vehicle Guard on this driver’s vehicle.');
  return { cleared: reasons.length === 0, reasons, lastCheckPassedAtMs: s.lastPassAtMs, vehicleGuard: s.vehicleGuard };
}
