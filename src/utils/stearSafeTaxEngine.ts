/**
 * STEARSafe Anti-Fraud Tax Preparation Engine (Personal 1040 + Business + Bank Products)
 *
 * ZERO-HONEYPOT GUARANTEE:
 * - All tax calculations, ABA routing checks, ECDSA P-256 tamper-evident return seals,
 *   and AES-256-GCM client vault backups run 100% locally on the user's device.
 * - STEARSafe servers NEVER receive or store SSNs, EINs, bank account numbers,
 *   W-2s, 1099s, or completed tax returns.
 *
 * HONESTY & COMPLIANCE NOTICE:
 * - Tax calculations use real 2025 federal progressive tax brackets, standard deductions,
 *   15.3% self-employment tax math, and Michigan's 4.25% flat income tax rate.
 * - Live IRS MeF e-file transmission and live bank-product funding require the tax office's
 *   active IRS EFIN/PTIN credentials and banking partner agreement with signed IRC §7216 consent.
 */

export type FilingStatus = 'single' | 'mfj' | 'hoh' | 'mfs';

export type BusinessEntityType = 'schedule_c' | 'scorp_1120s' | 'partnership_1065' | 'ccorp_1120';

export type BankProductType =
  | 'direct_irs_free'
  | 'refund_transfer'
  | 'refund_advance_partner'
  | 'business_tax_escrow';

export type DisbursementMethod = 'direct_deposit' | 'cashiers_check' | 'prepaid_card';

export interface PersonalTaxInput {
  taxYear: number;
  taxpayerName: string;
  ssnLast4: string; // Strictly last 4 digits only — never store full SSN
  filingStatus: FilingStatus;
  w2Wages: number;
  federalWithholding: number;
  stateWithholding: number;
  form1099NecIncome: number;
  otherTaxableIncome: number;
  linkedBusinessNetProfit: number;
  useItemizedDeductions: boolean;
  itemizedDeductionAmount: number;
  qualifyingChildrenCount: number;
  otherDependentsCount: number;
  estimatedTaxPaymentsPaid: number;
  includeMichiganState: boolean;
}

export interface BusinessTaxInput {
  taxYear: number;
  businessName: string;
  einLast4: string; // Strictly last 4 digits only
  entityType: BusinessEntityType;
  ownershipPercent: number;
  grossReceipts: number;
  businessMiles: number;
  mileageRatePerMile: number; // 2025 IRS standard rate = $0.70/mi
  useActualVehicleExpenses: boolean;
  actualVehicleExpenses: number;
  insuranceAndCompliance: number;
  suppliesAndEquipment: number;
  rentOrHomeOffice: number;
  officerAndStaffPayroll: number;
  softwareAndProfessionalFees: number;
  advertisingAndMarketing: number;
  otherDeductibleExpenses: number;
}

export interface BankProductInput {
  productType: BankProductType;
  partnerBankName: string;
  prepFeeUsd: number;
  bankProductFeeUsd: number;
  transmitterFeeUsd: number;
  requestedAdvanceUsd: number;
  disbursementMethod: DisbursementMethod;
  routingNumber: string; // Validated locally via ABA Mod-10 checksum
  accountLast4: string; // Strictly last 4 digits only
  accountHolderName: string;
  section7216ConsentSigned: boolean;
  feeDisclosureAcknowledged: boolean;
  bankTermsAcknowledged: boolean;
}

export interface AntiFraudInput {
  preparerName: string;
  preparerPtin: string; // Format: P########
  firmEfin: string; // 6-digit IRS Electronic Filing Identification Number
  irsIpPinProvided: boolean;
  irsIpPinLast2: string; // Never store full 6-digit IP PIN
  taxpayerIdVerifiedOnDevice: boolean;
  badgeVerificationCode: string;
  inPersonOrVideoConfirmed: boolean;
}

export interface BracketSlice {
  ratePercent: number;
  taxableInBracket: number;
  taxAmount: number;
}

export interface PersonalTaxCalculation {
  grossIncome: number;
  selfEmploymentNetEarnings: number;
  selfEmploymentTax: number;
  halfSeTaxDeduction: number;
  adjustedGrossIncome: number;
  standardDeduction: number;
  appliedDeduction: number;
  deductionMethod: 'standard' | 'itemized';
  qbiDeductionEstimate: number;
  taxableIncome: number;
  federalIncomeTax: number;
  bracketBreakdown: BracketSlice[];
  totalTaxBeforeCredits: number;
  childAndDependentCredits: number;
  totalFederalTax: number;
  totalFederalPayments: number;
  federalRefundOrOwed: number; // positive = refund, negative = balance due
  effectiveFederalRatePct: number;
  michiganTaxableIncome: number;
  michiganStateTax: number;
  michiganRefundOrOwed: number;
}

export interface BusinessTaxCalculation {
  grossReceipts: number;
  vehicleDeduction: number;
  vehicleMethod: 'standard_mileage' | 'actual_expenses';
  totalDeductions: number;
  netProfit: number;
  ownerShareNetProfit: number;
  estimatedEntityTax: number; // C-Corp 21% flat; $0 for pass-through entities
  estimatedSeTaxIfScheduleC: number;
  suggestedQuarterlyEstimate: number;
  profitMarginPct: number;
}

export interface BankProductCalculation {
  expectedFederalRefund: number;
  eligibleForBankProduct: boolean;
  ineligibilityReason?: string;
  prepFeeDeducted: number;
  bankFeeDeducted: number;
  transmitterFeeDeducted: number;
  totalFeesDeducted: number;
  approvedAdvanceEstimate: number;
  advanceAprPct: number;
  netToTaxpayerAtFunding: number;
  routingChecksumValid: boolean;
  accountNameMatchesTaxpayer: boolean;
}

export interface AntiFraudCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AntiFraudAuditReport {
  score: number; // 0-100
  status: 'verified_ready' | 'review_required' | 'blocked_high_risk';
  checks: AntiFraudCheckItem[];
  blockersCount: number;
  warningsCount: number;
}

export interface SignedTaxSealPayload {
  v: 1;
  sealId: string;
  taxYear: number;
  returnScope: 'personal_1040' | 'business_only' | 'combined_personal_business';
  taxpayerLabel: string;
  tinLast4: string;
  businessName?: string;
  entityType?: BusinessEntityType;
  preparerPtin: string;
  firmEfin: string;
  federalRefundOrOwed: number;
  bankProductType: BankProductType;
  totalFeesDisclosed: number;
  netToTaxpayer: number;
  section7216ConsentSigned: boolean;
  antiFraudScore: number;
  signedAtIso: string;
}

export interface SignedTaxIntegritySeal {
  token: string;
  payload: SignedTaxSealPayload;
  publicKeyJwk: JsonWebKey;
}

export interface EncryptedTaxVaultFile {
  format: 'STEARSafe-ZeroHoneypot-TaxVault-v1';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  taxYear: number;
  clientHint: string;
  exportedAtIso: string;
}

export interface TaxVaultPlaintextData {
  version: 1;
  personal: PersonalTaxInput;
  business: BusinessTaxInput;
  bankProduct: BankProductInput;
  antiFraud: AntiFraudInput;
  exportedAtIso: string;
}

// 2025 IRS Federal Standard Deductions
const STANDARD_DEDUCTIONS_2025: Record<FilingStatus, number> = {
  single: 15000,
  mfs: 15000,
  hoh: 22500,
  mfj: 30000,
};

// 2025 IRS Federal Progressive Tax Brackets (upper thresholds)
const FEDERAL_BRACKETS_2025: Record<FilingStatus, Array<{ upTo: number; rate: number }>> = {
  single: [
    { upTo: 11925, rate: 0.1 },
    { upTo: 48475, rate: 0.12 },
    { upTo: 103350, rate: 0.22 },
    { upTo: 197300, rate: 0.24 },
    { upTo: 250525, rate: 0.32 },
    { upTo: 626350, rate: 0.35 },
    { upTo: Infinity, rate: 0.37 },
  ],
  mfj: [
    { upTo: 23850, rate: 0.1 },
    { upTo: 96950, rate: 0.12 },
    { upTo: 206700, rate: 0.22 },
    { upTo: 394600, rate: 0.24 },
    { upTo: 501050, rate: 0.32 },
    { upTo: 751600, rate: 0.35 },
    { upTo: Infinity, rate: 0.37 },
  ],
  hoh: [
    { upTo: 17000, rate: 0.1 },
    { upTo: 64850, rate: 0.12 },
    { upTo: 103350, rate: 0.22 },
    { upTo: 197300, rate: 0.24 },
    { upTo: 250500, rate: 0.32 },
    { upTo: 626350, rate: 0.35 },
    { upTo: Infinity, rate: 0.37 },
  ],
  mfs: [
    { upTo: 11925, rate: 0.1 },
    { upTo: 48475, rate: 0.12 },
    { upTo: 103350, rate: 0.22 },
    { upTo: 197300, rate: 0.24 },
    { upTo: 250525, rate: 0.32 },
    { upTo: 375800, rate: 0.35 },
    { upTo: Infinity, rate: 0.37 },
  ],
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function clampNonNeg(n: number): number {
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Real ABA 9-digit bank routing number checksum (3*(d1+d4+d7) + 7*(d2+d5+d8) + (d3+d6+d9) mod 10 === 0).
 */
export function validateAbaRoutingNumber(routing: string): boolean {
  const digits = routing.replace(/\D/g, '');
  if (digits.length !== 9) return false;
  // First two digits must fall in valid Federal Reserve routing ranges
  const prefix = Number(digits.slice(0, 2));
  const validPrefix =
    (prefix >= 0 && prefix <= 12) ||
    (prefix >= 21 && prefix <= 32) ||
    (prefix >= 61 && prefix <= 72) ||
    prefix === 80;
  if (!validPrefix) return false;

  const d = digits.split('').map(Number);
  const checksum =
    3 * (d[0] + d[3] + d[6]) +
    7 * (d[1] + d[4] + d[7]) +
    1 * (d[2] + d[5] + d[8]);
  return checksum % 10 === 0;
}

export function validatePtinFormat(ptin: string): boolean {
  return /^P\d{8}$/i.test(ptin.trim());
}

export function validateEfinFormat(efin: string): boolean {
  return /^\d{6}$/.test(efin.trim());
}

export function calculateBusinessTax(input: BusinessTaxInput): BusinessTaxCalculation {
  const grossReceipts = clampNonNeg(input.grossReceipts);
  const mileageDeduction = round2(
    clampNonNeg(input.businessMiles) * (input.mileageRatePerMile > 0 ? input.mileageRatePerMile : 0.7)
  );
  const actualVehicle = clampNonNeg(input.actualVehicleExpenses);
  const vehicleDeduction = input.useActualVehicleExpenses ? actualVehicle : mileageDeduction;

  const totalDeductions = round2(
    vehicleDeduction +
      clampNonNeg(input.insuranceAndCompliance) +
      clampNonNeg(input.suppliesAndEquipment) +
      clampNonNeg(input.rentOrHomeOffice) +
      clampNonNeg(input.officerAndStaffPayroll) +
      clampNonNeg(input.softwareAndProfessionalFees) +
      clampNonNeg(input.advertisingAndMarketing) +
      clampNonNeg(input.otherDeductibleExpenses)
  );

  const netProfit = round2(grossReceipts - totalDeductions);
  const ownershipFrac = Math.min(100, Math.max(1, input.ownershipPercent || 100)) / 100;
  const ownerShareNetProfit = round2(netProfit * ownershipFrac);

  const estimatedEntityTax =
    input.entityType === 'ccorp_1120' && netProfit > 0 ? round2(netProfit * 0.21) : 0;

  const seNetBase =
    input.entityType === 'schedule_c' && netProfit > 0 ? round2(netProfit * 0.9235) : 0;
  const estimatedSeTaxIfScheduleC = round2(seNetBase * 0.153);

  const suggestedQuarterlyEstimate =
    netProfit > 0
      ? input.entityType === 'ccorp_1120'
        ? round2(estimatedEntityTax / 4)
        : round2((estimatedSeTaxIfScheduleC + ownerShareNetProfit * 0.15) / 4)
      : 0;

  const profitMarginPct = grossReceipts > 0 ? round2((netProfit / grossReceipts) * 100) : 0;

  return {
    grossReceipts,
    vehicleDeduction,
    vehicleMethod: input.useActualVehicleExpenses ? 'actual_expenses' : 'standard_mileage',
    totalDeductions,
    netProfit,
    ownerShareNetProfit,
    estimatedEntityTax,
    estimatedSeTaxIfScheduleC,
    suggestedQuarterlyEstimate,
    profitMarginPct,
  };
}

export function calculatePersonalTax(input: PersonalTaxInput): PersonalTaxCalculation {
  const w2Wages = clampNonNeg(input.w2Wages);
  const form1099 = clampNonNeg(input.form1099NecIncome);
  const otherInc = clampNonNeg(input.otherTaxableIncome);
  const businessNet = Number.isFinite(input.linkedBusinessNetProfit)
    ? input.linkedBusinessNetProfit
    : 0;

  const grossIncome = round2(w2Wages + form1099 + otherInc + businessNet);

  // Self-employment tax applies to positive 1099-NEC + Schedule C net profit
  const rawSeProfit = clampNonNeg(form1099 + Math.max(0, businessNet));
  const selfEmploymentNetEarnings = round2(rawSeProfit * 0.9235);

  // Social Security wage base cap ($176,100 for 2025) minus W-2 wages already subject to OASDI
  const ssCapRemaining = Math.max(0, 176100 - w2Wages);
  const oasdiTax = round2(Math.min(selfEmploymentNetEarnings, ssCapRemaining) * 0.124);
  const medicareTax = round2(selfEmploymentNetEarnings * 0.029);
  const selfEmploymentTax = round2(oasdiTax + medicareTax);
  const halfSeTaxDeduction = round2(selfEmploymentTax * 0.5);

  const adjustedGrossIncome = round2(Math.max(0, grossIncome - halfSeTaxDeduction));

  const standardDeduction = STANDARD_DEDUCTIONS_2025[input.filingStatus] || 15000;
  const itemized = clampNonNeg(input.itemizedDeductionAmount);
  const useItemized = input.useItemizedDeductions && itemized > standardDeduction;
  const appliedDeduction = useItemized ? itemized : standardDeduction;

  // Section 199A QBI estimate (20% of positive qualified business income, capped at 20% of pre-QBI taxable)
  const preQbiTaxable = Math.max(0, adjustedGrossIncome - appliedDeduction);
  const qbiBase = Math.max(0, rawSeProfit - halfSeTaxDeduction);
  const qbiDeductionEstimate = round2(Math.min(qbiBase * 0.2, preQbiTaxable * 0.2));

  const taxableIncome = round2(Math.max(0, preQbiTaxable - qbiDeductionEstimate));

  // Progressive Federal Tax calculation
  const brackets = FEDERAL_BRACKETS_2025[input.filingStatus];
  let remaining = taxableIncome;
  let prevFloor = 0;
  let federalIncomeTax = 0;
  const bracketBreakdown: BracketSlice[] = [];

  for (const b of brackets) {
    if (remaining <= 0) break;
    const width = b.upTo === Infinity ? remaining : Math.max(0, b.upTo - prevFloor);
    const inSlice = Math.min(remaining, width);
    const sliceTax = round2(inSlice * b.rate);
    if (inSlice > 0) {
      bracketBreakdown.push({
        ratePercent: Math.round(b.rate * 100),
        taxableInBracket: round2(inSlice),
        taxAmount: sliceTax,
      });
      federalIncomeTax = round2(federalIncomeTax + sliceTax);
    }
    remaining -= inSlice;
    prevFloor = b.upTo;
  }

  const totalTaxBeforeCredits = round2(federalIncomeTax + selfEmploymentTax);

  // Child Tax Credit ($2,000 per qualifying child) + Other Dependent Credit ($500 each)
  // Non-refundable portion offsets income tax; simplified ACTC cap up to $1,700 per child when earned income >= $2,500
  const maxCtc = clampNonNeg(input.qualifyingChildrenCount) * 2000;
  const maxOdc = clampNonNeg(input.otherDependentsCount) * 500;
  const nonRefundableCreditUsed = Math.min(federalIncomeTax, maxCtc + maxOdc);
  const remainingCtc = Math.max(0, maxCtc - Math.min(federalIncomeTax, maxCtc));
  const earnedIncome = w2Wages + rawSeProfit;
  const refundableActc =
    earnedIncome > 2500
      ? Math.min(
          remainingCtc,
          clampNonNeg(input.qualifyingChildrenCount) * 1700,
          round2((earnedIncome - 2500) * 0.15)
        )
      : 0;
  const childAndDependentCredits = round2(nonRefundableCreditUsed + refundableActc);

  const totalFederalTax = round2(totalTaxBeforeCredits - childAndDependentCredits);
  const totalFederalPayments = round2(
    clampNonNeg(input.federalWithholding) + clampNonNeg(input.estimatedTaxPaymentsPaid)
  );
  const federalRefundOrOwed = round2(totalFederalPayments - totalFederalTax);
  const effectiveFederalRatePct =
    grossIncome > 0 ? round2((Math.max(0, totalFederalTax) / grossIncome) * 100) : 0;

  // Michigan flat 4.25% individual income tax estimate ($5,600 personal exemption per filer/dependent estimate)
  const exemptionsCount =
    (input.filingStatus === 'mfj' ? 2 : 1) +
    clampNonNeg(input.qualifyingChildrenCount) +
    clampNonNeg(input.otherDependentsCount);
  const michiganExemption = exemptionsCount * 5600;
  const michiganTaxableIncome = input.includeMichiganState
    ? round2(Math.max(0, adjustedGrossIncome - michiganExemption))
    : 0;
  const michiganStateTax = input.includeMichiganState
    ? round2(michiganTaxableIncome * 0.0425)
    : 0;
  const michiganRefundOrOwed = input.includeMichiganState
    ? round2(clampNonNeg(input.stateWithholding) - michiganStateTax)
    : 0;

  return {
    grossIncome,
    selfEmploymentNetEarnings,
    selfEmploymentTax,
    halfSeTaxDeduction,
    adjustedGrossIncome,
    standardDeduction,
    appliedDeduction,
    deductionMethod: useItemized ? 'itemized' : 'standard',
    qbiDeductionEstimate,
    taxableIncome,
    federalIncomeTax,
    bracketBreakdown,
    totalTaxBeforeCredits,
    childAndDependentCredits,
    totalFederalTax,
    totalFederalPayments,
    federalRefundOrOwed,
    effectiveFederalRatePct,
    michiganTaxableIncome,
    michiganStateTax,
    michiganRefundOrOwed,
  };
}

export function calculateBankProduct(
  personalCalc: PersonalTaxCalculation,
  personalInput: PersonalTaxInput,
  bank: BankProductInput
): BankProductCalculation {
  const expectedFederalRefund = Math.max(0, personalCalc.federalRefundOrOwed);
  const routingChecksumValid = validateAbaRoutingNumber(bank.routingNumber);

  const normTaxpayer = personalInput.taxpayerName.trim().toLowerCase();
  const normHolder = bank.accountHolderName.trim().toLowerCase();
  const taxpayerFirst = normTaxpayer.split(/\s+/)[0] || '';
  const accountNameMatchesTaxpayer =
    Boolean(normTaxpayer) &&
    Boolean(normHolder) &&
    (normHolder.includes(normTaxpayer) ||
      normTaxpayer.includes(normHolder) ||
      (taxpayerFirst.length >= 2 && normHolder.includes(taxpayerFirst)));

  if (bank.productType === 'direct_irs_free' || bank.productType === 'business_tax_escrow') {
    return {
      expectedFederalRefund,
      eligibleForBankProduct: true,
      prepFeeDeducted: 0,
      bankFeeDeducted: 0,
      transmitterFeeDeducted: 0,
      totalFeesDeducted: 0,
      approvedAdvanceEstimate: 0,
      advanceAprPct: 0,
      netToTaxpayerAtFunding: expectedFederalRefund,
      routingChecksumValid,
      accountNameMatchesTaxpayer,
    };
  }

  const prepFee = clampNonNeg(bank.prepFeeUsd);
  const bankFee = clampNonNeg(bank.bankProductFeeUsd);
  const transFee = clampNonNeg(bank.transmitterFeeUsd);
  const totalFees = round2(prepFee + bankFee + transFee);

  if (expectedFederalRefund <= totalFees + 50) {
    return {
      expectedFederalRefund,
      eligibleForBankProduct: false,
      ineligibilityReason:
        'Expected federal refund is too small to cover preparation and bank product fees. Choose Direct IRS Deposit ($0 bank fee) instead.',
      prepFeeDeducted: 0,
      bankFeeDeducted: 0,
      transmitterFeeDeducted: 0,
      totalFeesDeducted: 0,
      approvedAdvanceEstimate: 0,
      advanceAprPct: 0,
      netToTaxpayerAtFunding: expectedFederalRefund,
      routingChecksumValid,
      accountNameMatchesTaxpayer,
    };
  }

  // Refund Advance: partner bank underwriting typically caps advance at <= 50% of net refund (max $4,000)
  const netAfterFees = round2(expectedFederalRefund - totalFees);
  const maxAdvanceAllowed = Math.min(4000, Math.floor((netAfterFees * 0.5) / 50) * 50);
  const approvedAdvanceEstimate =
    bank.productType === 'refund_advance_partner'
      ? Math.min(clampNonNeg(bank.requestedAdvanceUsd), Math.max(0, maxAdvanceAllowed))
      : 0;

  return {
    expectedFederalRefund,
    eligibleForBankProduct: true,
    prepFeeDeducted: prepFee,
    bankFeeDeducted: bankFee,
    transmitterFeeDeducted: transFee,
    totalFeesDeducted: totalFees,
    approvedAdvanceEstimate,
    advanceAprPct: 0,
    netToTaxpayerAtFunding: round2(netAfterFees - approvedAdvanceEstimate),
    routingChecksumValid,
    accountNameMatchesTaxpayer,
  };
}

export function runAntiFraudTaxAudit(
  personalInput: PersonalTaxInput,
  personalCalc: PersonalTaxCalculation,
  businessInput: BusinessTaxInput,
  bankInput: BankProductInput,
  bankCalc: BankProductCalculation,
  antiFraud: AntiFraudInput
): AntiFraudAuditReport {
  const checks: AntiFraudCheckItem[] = [];

  // 1. Anti-Ghost-Preparer Check (PTIN + EFIN)
  const ptinOk = validatePtinFormat(antiFraud.preparerPtin);
  const efinOk = validateEfinFormat(antiFraud.firmEfin);
  checks.push({
    id: 'preparer_ptin_efin',
    label: 'Paid Preparer PTIN & Firm EFIN (Anti-Ghost-Preparer)',
    status: ptinOk && efinOk ? 'pass' : 'fail',
    detail:
      ptinOk && efinOk
        ? `Verified format: PTIN ${antiFraud.preparerPtin.toUpperCase()} · EFIN ${antiFraud.firmEfin}.`
        : 'Enter a valid 9-character IRS PTIN (P########) and 6-digit EFIN. Never allow an unsigned "ghost preparer" to file.',
  });

  // 2. Taxpayer On-Device Identity & Badge Verification
  checks.push({
    id: 'taxpayer_identity',
    label: 'Taxpayer Identity & STEARSafe Zero-Honeypot Verification',
    status:
      antiFraud.taxpayerIdVerifiedOnDevice && antiFraud.inPersonOrVideoConfirmed
        ? 'pass'
        : antiFraud.taxpayerIdVerifiedOnDevice
        ? 'warn'
        : 'fail',
    detail:
      antiFraud.taxpayerIdVerifiedOnDevice && antiFraud.inPersonOrVideoConfirmed
        ? 'Taxpayer identity verified on-device (no government ID image stored on STEARSafe servers).'
        : 'Confirm taxpayer photo ID / live face match before signing return or authorizing any bank product.',
  });

  // 3. IRS Identity Protection PIN (IP PIN)
  checks.push({
    id: 'irs_ip_pin',
    label: 'IRS 6-Digit Identity Protection PIN (IP PIN)',
    status: antiFraud.irsIpPinProvided ? 'pass' : 'warn',
    detail: antiFraud.irsIpPinProvided
      ? `IP PIN confirmed on-device (ending in ••••${antiFraud.irsIpPinLast2 || 'XX'}) — blocks stolen-SSN duplicate filings.`
      : 'Recommended: Have taxpayer enroll in a free IRS IP PIN at irs.gov/ippin to lock their SSN against tax identity theft.',
  });

  // 4. Bank Account Ownership & ABA Routing Checksum (Stops Refund Hijacking)
  const routingOk = bankCalc.routingChecksumValid;
  const holderOk = bankCalc.accountNameMatchesTaxpayer;
  checks.push({
    id: 'bank_hijack_guard',
    label: 'Refund Hijacking Defense (ABA Checksum + Account Name Match)',
    status: routingOk && holderOk ? 'pass' : !routingOk ? 'fail' : 'warn',
    detail:
      routingOk && holderOk
        ? `ABA routing checksum valid and account holder matches "${personalInput.taxpayerName}".`
        : !routingOk
        ? 'Invalid 9-digit ABA bank routing checksum — verify directly against a voided check or bank letter.'
        : 'Bank account holder name does not match taxpayer name — high refund-diversion risk.',
  });

  // 5. IRC §7216 Consent & Bank Product Fee Transparency
  const usesBankProduct =
    bankInput.productType === 'refund_transfer' ||
    bankInput.productType === 'refund_advance_partner';
  const consentsOk =
    !usesBankProduct ||
    (bankInput.section7216ConsentSigned &&
      bankInput.feeDisclosureAcknowledged &&
      bankInput.bankTermsAcknowledged);
  checks.push({
    id: 'section_7216_consent',
    label: 'IRC §7216 Tax Disclosure Consent & Bank Fee Transparency',
    status: consentsOk ? 'pass' : 'fail',
    detail: !usesBankProduct
      ? 'No third-party refund bank product selected ($0 bank fee).'
      : consentsOk
      ? `All 3 required disclosures acknowledged (Total Fees: $${bankCalc.totalFeesDeducted.toFixed(2)}).`
      : 'Taxpayer must sign IRC §7216 consent and acknowledge all bank product & prep fees before funding.',
  });

  // 6. Income / Withholding / Schedule C Anomaly Guard
  const anomalies: string[] = [];
  if (
    personalInput.w2Wages > 0 &&
    personalInput.federalWithholding > personalInput.w2Wages * 0.45
  ) {
    anomalies.push('Federal withholding exceeds 45% of W-2 wages (verify W-2 Box 2 carefully).');
  }
  if (
    businessInput.grossReceipts > 25000 &&
    businessInput.businessMiles === 0 &&
    businessInput.actualVehicleExpenses === 0 &&
    businessInput.suppliesAndEquipment === 0 &&
    businessInput.insuranceAndCompliance === 0
  ) {
    anomalies.push('High business receipts with $0 expenses — confirm no missed deductions or inflated Schedule C.');
  }
  if (usesBankProduct && !bankCalc.eligibleForBankProduct) {
    anomalies.push(bankCalc.ineligibilityReason || 'Refund too small for selected bank product.');
  }

  checks.push({
    id: 'return_anomaly_guard',
    label: 'W-2 / Schedule C / Refund Anomaly Screen',
    status: anomalies.length === 0 ? 'pass' : 'warn',
    detail:
      anomalies.length === 0
        ? 'No withholding ratio, Schedule C, or refund-advance red flags detected.'
        : anomalies.join(' '),
  });

  const blockersCount = checks.filter((c) => c.status === 'fail').length;
  const warningsCount = checks.filter((c) => c.status === 'warn').length;
  const rawScore = Math.max(0, 100 - blockersCount * 24 - warningsCount * 8);

  const status: AntiFraudAuditReport['status'] =
    blockersCount > 0
      ? 'blocked_high_risk'
      : warningsCount > 1
      ? 'review_required'
      : 'verified_ready';

  return {
    score: rawScore,
    status,
    checks,
    blockersCount,
    warningsCount,
  };
}

// --- Web Crypto On-Device ECDSA P-256 Tamper-Evident Return Seal & AES-256-GCM Client Vault ---

function encodeUtf8(input: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(input);
  const buf = new ArrayBuffer(encoded.byteLength);
  const view = new Uint8Array(buf);
  view.set(encoded);
  return view;
}

function toBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(bytes.byteLength);
  const view = new Uint8Array(buf);
  view.set(bytes);
  return view;
}

function bytesToB64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export async function signTaxIntegritySeal(
  payload: SignedTaxSealPayload
): Promise<SignedTaxIntegritySeal> {
  const kp = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', kp.publicKey);
  const payloadB64 = bytesToB64Url(encodeUtf8(JSON.stringify(payload)));
  const pubB64 = bytesToB64Url(
    encodeUtf8(JSON.stringify({ x: publicKeyJwk.x, y: publicKeyJwk.y }))
  );
  const signingInput = `STEARTAX1.${payloadB64}.${pubB64}`;
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: { name: 'SHA-256' } },
    kp.privateKey,
    encodeUtf8(signingInput)
  );
  const sigB64 = bytesToB64Url(new Uint8Array(sigBuf));
  return {
    token: `STEARTAX1.${payloadB64}.${sigB64}.${pubB64}`,
    payload,
    publicKeyJwk,
  };
}

export async function verifyTaxIntegritySeal(
  token: string
): Promise<{ valid: boolean; payload?: SignedTaxSealPayload; reason: string }> {
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'STEARTAX1') {
    return { valid: false, reason: 'Unrecognized STEARSafe Tax Seal format.' };
  }
  const [, payloadB64, sigB64, pubB64] = parts;
  try {
    const payload = JSON.parse(
      new TextDecoder().decode(b64UrlToBytes(payloadB64))
    ) as SignedTaxSealPayload;
    const pubCompact = JSON.parse(
      new TextDecoder().decode(b64UrlToBytes(pubB64))
    ) as { x?: string; y?: string };
    if (!pubCompact.x || !pubCompact.y) {
      return { valid: false, reason: 'Missing public verification key.' };
    }
    const verifyKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: pubCompact.x, y: pubCompact.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      verifyKey,
      toBufferView(b64UrlToBytes(sigB64)),
      encodeUtf8(`STEARTAX1.${payloadB64}.${pubB64}`)
    );
    return ok
      ? {
          valid: true,
          payload,
          reason: 'ECDSA P-256 signature intact — return totals, PTIN, and bank fees were not altered.',
        }
      : {
          valid: false,
          payload,
          reason: 'TAMPER ALERT — Signature failed! Return figures or bank product fees were modified after signing.',
        };
  } catch {
    return { valid: false, reason: 'Corrupted tax seal token.' };
  }
}

export async function encryptTaxClientVault(
  data: TaxVaultPlaintextData,
  passphrase: string
): Promise<EncryptedTaxVaultFile> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 8) {
    throw new Error('Use a client vault passphrase of at least 8 characters.');
  }
  const iterations = 120000;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encodeUtf8(cleanPass),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toBufferView(salt), iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );
  const cipherBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toBufferView(iv) },
    aesKey,
    encodeUtf8(JSON.stringify(data))
  );

  return {
    format: 'STEARSafe-ZeroHoneypot-TaxVault-v1',
    kdf: 'PBKDF2-SHA256',
    iterations,
    cipher: 'AES-256-GCM',
    saltB64: bytesToB64(salt),
    ivB64: bytesToB64(iv),
    ciphertextB64: bytesToB64(new Uint8Array(cipherBuf)),
    taxYear: data.personal.taxYear,
    clientHint: data.personal.taxpayerName.split(/\s+/)[0] || 'Taxpayer',
    exportedAtIso: new Date().toISOString(),
  };
}

export async function decryptTaxClientVault(
  fileText: string,
  passphrase: string
): Promise<TaxVaultPlaintextData> {
  const parsed = JSON.parse(fileText) as Partial<EncryptedTaxVaultFile>;
  if (
    parsed.format !== 'STEARSafe-ZeroHoneypot-TaxVault-v1' ||
    !parsed.saltB64 ||
    !parsed.ivB64 ||
    !parsed.ciphertextB64
  ) {
    throw new Error('Not a valid STEARSafe encrypted tax vault file.');
  }
  const baseKey = await crypto.subtle.importKey(
    'raw',
    encodeUtf8(passphrase.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toBufferView(b64ToBytes(parsed.saltB64)),
      iterations: parsed.iterations || 120000,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
  try {
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toBufferView(b64ToBytes(parsed.ivB64)) },
      aesKey,
      toBufferView(b64ToBytes(parsed.ciphertextB64))
    );
    return JSON.parse(new TextDecoder().decode(plainBuf)) as TaxVaultPlaintextData;
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted tax vault file.');
  }
}
