// Michigan Limousine, Taxicab, and Transportation Network Company Act (2016 PA 345) — driver and vehicle rules,
// as summarised in LARA's TNC FAQ (michigan.gov/tnc). Not legal advice; confirm with LARA (517-241-9221).
//
//   - Local and national criminal background check on every driver, every year.
//   - Driving record pulled every year.
//   - A driver is disqualified for: age under 19; no valid operator's license; listing on the National Sex Offender
//     Registry; certain felony convictions in the 5 years before applying; more than 4 moving violations, or 1 major
//     violation, in the 3 years before applying.
//   - Zero-tolerance policy on drugs and alcohol while providing rides.
//   - Vehicles 5 years old or older need an annual inspection by a licensed mechanic.
//   - Drivers must tell passengers the company's nondiscrimination policy.

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

export type BackgroundStatus = 'none' | 'invited' | 'pending' | 'clear' | 'review' | 'not_eligible';

export interface BackgroundCheck {
  status: BackgroundStatus;
  /** When the report came back clear (or was recorded clear after a manual review). */
  completedAtMs?: number | null;
  provider?: 'checkr' | 'manual';
}

export interface DrivingRecord {
  /** When the record was pulled. */
  pulledAtMs: number;
  /** Counts, when STEARSafe has them (manual review). */
  movingViolations3y?: number | null;
  majorViolations3y?: number | null;
  /** When a screening provider applied Michigan's rules for us (e.g. Checkr MVR adjudication). */
  meetsRules?: boolean;
  source?: 'checkr' | 'manual';
}

export interface EligibilityInput {
  ageYears: number | null;
  licenseValid: boolean;
  background: BackgroundCheck | null | undefined;
  drivingRecord: DrivingRecord | null | undefined;
  vehicleYear: number | null;
  /** Last annual inspection by a licensed mechanic, for vehicles 5+ years old. */
  inspectionAtMs?: number | null;
  zeroToleranceHold?: boolean;
}

export interface Eligibility {
  eligible: boolean;
  reasons: string[];
  /** The soonest date something must be renewed (background, record or inspection). */
  renewByMs: number | null;
}

export function checkDriverEligibility(d: EligibilityInput, nowMs = Date.now()): Eligibility {
  const reasons: string[] = [];
  const renewals: number[] = [];
  if (d.ageYears === null || d.ageYears < 19) reasons.push('Drivers must be at least 19 years old.');
  if (!d.licenseValid) reasons.push('A valid driver’s license is required.');
  if (d.zeroToleranceHold) reasons.push('On hold after a zero-tolerance report, pending review.');

  const bg = d.background;
  if (!bg || bg.status === 'none') reasons.push('Background check not started.');
  else if (bg.status === 'invited' || bg.status === 'pending') reasons.push('Background check in progress.');
  else if (bg.status === 'review') reasons.push('Background check needs a manual review by STEARSafe.');
  else if (bg.status === 'not_eligible') reasons.push('Background check result does not meet Michigan TNC rules.');
  else if (!bg.completedAtMs || nowMs - bg.completedAtMs > YEAR_MS) reasons.push('Background check is over 1 year old. Renew it.');
  else renewals.push(bg.completedAtMs + YEAR_MS);

  const rec = d.drivingRecord;
  if (!rec) reasons.push('Driving record not on file.');
  else {
    if (nowMs - rec.pulledAtMs > YEAR_MS) reasons.push('Driving record is over 1 year old. Pull a new one.');
    else renewals.push(rec.pulledAtMs + YEAR_MS);
    if ((rec.movingViolations3y ?? 0) > 4) reasons.push('More than 4 moving violations in 3 years.');
    if ((rec.majorViolations3y ?? 0) > 0) reasons.push('A major violation in the last 3 years.');
    if (rec.meetsRules === false) reasons.push('Driving record does not meet Michigan TNC rules.');
    if (rec.meetsRules === undefined && (rec.movingViolations3y == null || rec.majorViolations3y == null)) reasons.push('Driving record has not been reviewed.');
  }

  if (d.vehicleYear !== null && vehicleNeedsInspection(d.vehicleYear, nowMs)) {
    if (!d.inspectionAtMs || nowMs - d.inspectionAtMs > YEAR_MS) reasons.push('Vehicle is 5+ years old: an annual mechanic inspection is due.');
    else renewals.push(d.inspectionAtMs + YEAR_MS);
  }
  return { eligible: reasons.length === 0, reasons, renewByMs: renewals.length ? Math.min(...renewals) : null };
}

/** Michigan: vehicles 5 years old or older need an annual inspection by a licensed mechanic. */
export function vehicleNeedsInspection(vehicleYear: number, nowMs = Date.now()): boolean {
  return new Date(nowMs).getUTCFullYear() - vehicleYear >= 5;
}

/** Background check status from a Checkr report result. "consider" is never an automatic rejection (FCRA). */
export function statusFromCheckr(result: string | null | undefined, reportStatus: string | null | undefined): BackgroundStatus {
  if (reportStatus === 'pending' || reportStatus === 'suspended') return 'pending';
  if (result === 'clear') return 'clear';
  if (result === 'consider') return 'review';
  return 'pending';
}

export const NONDISCRIMINATION_NOTICE =
  'STEARSafe and its drivers do not discriminate on the basis of race, color, religion, national origin, sex, ' +
  'age, disability, height, weight, marital status, sexual orientation or gender identity. Riders with service ' +
  'animals and mobility devices will be served. Report discrimination to support@stearsafe.com.';
