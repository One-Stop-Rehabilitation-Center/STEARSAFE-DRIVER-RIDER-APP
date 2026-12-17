/**
 * On-Device Client Tax Summary, Bank Product Fee Disclosure (IRC §7216),
 * & STEARSafe Anti-Fraud Integrity Certificate PDF Generator.
 *
 * - Runs 100% locally in the browser using jsPDF + QRCode.
 * - Strictly masks SSN/EIN/bank account numbers to last-4 digits only.
 * - Embeds the ECDSA P-256 STEARTAX1 verification QR code so neither fees nor
 *   refund figures can be silently altered after taxpayer signing.
 */

import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type {
  AntiFraudAuditReport,
  AntiFraudInput,
  BankProductCalculation,
  BankProductInput,
  BusinessTaxCalculation,
  BusinessTaxInput,
  PersonalTaxCalculation,
  PersonalTaxInput,
  SignedTaxIntegritySeal,
} from './stearSafeTaxEngine';

function fmtUsd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function entityLabel(type: BusinessTaxInput['entityType']): string {
  switch (type) {
    case 'schedule_c':
      return 'Schedule C (Sole Proprietor / Single-Member LLC)';
    case 'scorp_1120s':
      return 'Form 1120-S (S-Corporation)';
    case 'partnership_1065':
      return 'Form 1065 (Partnership / Multi-Member LLC)';
    case 'ccorp_1120':
      return 'Form 1120 (C-Corporation)';
  }
}

function bankProductLabel(type: BankProductInput['productType']): string {
  switch (type) {
    case 'direct_irs_free':
      return 'Direct IRS Deposit ($0 Bank Product Fee)';
    case 'refund_transfer':
      return 'Refund Transfer (Pay-By-Refund Bank Product)';
    case 'refund_advance_partner':
      return '0% APR Partner Refund Advance + Refund Transfer';
    case 'business_tax_escrow':
      return 'Business Quarterly Tax Reserve / Direct Settlement';
  }
}

export async function downloadStearSafeTaxPacketPdf(args: {
  personal: PersonalTaxInput;
  personalCalc: PersonalTaxCalculation;
  business: BusinessTaxInput;
  businessCalc: BusinessTaxCalculation;
  bankInput: BankProductInput;
  bankCalc: BankProductCalculation;
  antiFraudInput: AntiFraudInput;
  audit: AntiFraudAuditReport;
  seal?: SignedTaxIntegritySeal | null;
}): Promise<string> {
  const {
    personal,
    personalCalc,
    business,
    businessCalc,
    bankInput,
    bankCalc,
    antiFraudInput,
    audit,
    seal,
  } = args;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'in',
    format: 'letter',
    compress: true,
  });

  const pageW = 8.5;
  const marginX = 0.55;
  const usableW = pageW - marginX * 2;

  // --- PAGE 1: RETURN SUMMARY & BANK PRODUCT FEE DISCLOSURE ---
  doc.setFillColor(10, 17, 32);
  doc.rect(0, 0, pageW, 0.92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('STEARSafe Anti-Fraud Tax Preparation Summary & Fee Disclosure', marginX, 0.42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(186, 230, 253);
  doc.text(
    `Tax Year ${personal.taxYear} · Zero-Honeypot On-Device Client Packet · Masked Identifiers Only`,
    marginX,
    0.66
  );

  let y = 1.22;

  // Taxpayer & Preparer Identification Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y, usableW, 1.05, 0.06, 0.06, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Taxpayer & Paid Preparer Identification', marginX + 0.16, y + 0.24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Taxpayer: ${personal.taxpayerName || 'Client'}   ·   SSN (Last 4): •••-••-${
      personal.ssnLast4 || 'XXXX'
    }   ·   Filing Status: ${personal.filingStatus.toUpperCase()}`,
    marginX + 0.16,
    y + 0.48
  );
  doc.text(
    `Business: ${business.businessName || 'None'} (${entityLabel(
      business.entityType
    )})   ·   EIN (Last 4): ••-•••${business.einLast4 || 'XXXX'}`,
    marginX + 0.16,
    y + 0.7
  );
  doc.text(
    `Preparer: ${antiFraudInput.preparerName || 'Authorized Preparer'}   ·   PTIN: ${
      antiFraudInput.preparerPtin || 'Required'
    }   ·   EFIN: ${antiFraudInput.firmEfin || 'Required'}`,
    marginX + 0.16,
    y + 0.92
  );

  y += 1.28;

  // Personal 1040 Calculation Summary
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('1. Personal Form 1040 Calculation Summary', marginX, y);
  y += 0.18;

  const personalRows: Array<[string, string]> = [
    ['Gross Income (W-2 + 1099-NEC + Linked Business Net)', fmtUsd(personalCalc.grossIncome)],
    ['Adjusted Gross Income (AGI)', fmtUsd(personalCalc.adjustedGrossIncome)],
    [
      `Applied Deduction (${
        personalCalc.deductionMethod === 'itemized' ? 'Itemized' : 'Standard 2025'
      }) + Est. QBI`,
      `${fmtUsd(personalCalc.appliedDeduction)} + ${fmtUsd(personalCalc.qbiDeductionEstimate)}`,
    ],
    ['Federal Taxable Income', fmtUsd(personalCalc.taxableIncome)],
    ['Federal Income Tax + Self-Employment Tax', `${fmtUsd(personalCalc.federalIncomeTax)} + ${fmtUsd(personalCalc.selfEmploymentTax)}`],
    ['Child & Dependent Tax Credits Applied', `-${fmtUsd(personalCalc.childAndDependentCredits)}`],
    ['Total Federal Withholding & Estimated Payments', fmtUsd(personalCalc.totalFederalPayments)],
    [
      personalCalc.federalRefundOrOwed >= 0
        ? 'ESTIMATED FEDERAL REFUND'
        : 'ESTIMATED FEDERAL BALANCE DUE',
      fmtUsd(Math.abs(personalCalc.federalRefundOrOwed)),
    ],
  ];

  if (personal.includeMichiganState) {
    personalRows.push([
      `Michigan 4.25% State Estimate (${
        personalCalc.michiganRefundOrOwed >= 0 ? 'Refund' : 'Balance Due'
      })`,
      fmtUsd(Math.abs(personalCalc.michiganRefundOrOwed)),
    ]);
  }

  doc.setFontSize(8.5);
  personalRows.forEach(([label, val], idx) => {
    const isHighlight = label.startsWith('ESTIMATED FEDERAL');
    if (isHighlight) {
      doc.setFillColor(236, 253, 245);
      doc.rect(marginX, y - 0.14, usableW, 0.24, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(6, 95, 70);
    } else {
      doc.setFont('helvetica', idx % 2 === 0 ? 'normal' : 'normal');
      doc.setTextColor(51, 65, 85);
    }
    doc.text(label, marginX + 0.1, y);
    doc.text(val, pageW - marginX - 0.1, y, { align: 'right' });
    y += 0.23;
  });

  y += 0.2;

  // Business Return Summary
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Business Return Worksheet Summary', marginX, y);
  y += 0.18;

  const bizRows: Array<[string, string]> = [
    ['Gross Business Receipts', fmtUsd(businessCalc.grossReceipts)],
    [
      `Vehicle Deduction (${
        businessCalc.vehicleMethod === 'standard_mileage'
          ? `${business.businessMiles.toLocaleString()} mi @ $${business.mileageRatePerMile.toFixed(2)}/mi`
          : 'Actual Vehicle Expenses'
      })`,
      fmtUsd(businessCalc.vehicleDeduction),
    ],
    ['Total Deductible Business Expenses', fmtUsd(businessCalc.totalDeductions)],
    ['Net Business Profit / (Loss)', fmtUsd(businessCalc.netProfit)],
    ['Owner Share / Pass-Through Profit', fmtUsd(businessCalc.ownerShareNetProfit)],
    ['Suggested Quarterly Estimated Tax (Form 1040-ES)', fmtUsd(businessCalc.suggestedQuarterlyEstimate)],
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  bizRows.forEach(([label, val]) => {
    doc.text(label, marginX + 0.1, y);
    doc.text(val, pageW - marginX - 0.1, y, { align: 'right' });
    y += 0.22;
  });

  y += 0.22;

  // Bank Product Fee Disclosure & IRC §7216 Notice
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(14, 116, 144);
  doc.setLineWidth(0.015);
  doc.roundedRect(marginX, y, usableW, 2.25, 0.08, 0.08, 'FD');

  doc.setTextColor(14, 116, 144);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    '3. Bank Product Truth-in-Fee Disclosure & IRC §7216 Consent Summary',
    marginX + 0.16,
    y + 0.26
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(30, 41, 59);
  doc.text(`Selected Option: ${bankProductLabel(bankInput.productType)}`, marginX + 0.16, y + 0.5);
  doc.text(
    `Partner Bank: ${bankInput.partnerBankName || 'Direct IRS (No Intermediary)'}   ·   Disbursement: ${bankInput.disbursementMethod.replace('_', ' ')}`,
    marginX + 0.16,
    y + 0.7
  );
  doc.text(
    `Account Ending In: ••••${bankInput.accountLast4 || 'XXXX'}   ·   ABA Routing Checksum: ${
      bankCalc.routingChecksumValid ? 'VALID' : 'NEEDS VERIFICATION'
    }`,
    marginX + 0.16,
    y + 0.9
  );

  const bankSummaryLines: Array<[string, string]> = [
    ['Expected Federal Refund', fmtUsd(bankCalc.expectedFederalRefund)],
    [
      'Disclosed Preparation + Bank + Transmitter Fees',
      `-${fmtUsd(bankCalc.totalFeesDeducted)}`,
    ],
    [
      'Optional Partner Refund Advance (0% APR, Subject to Bank Approval)',
      fmtUsd(bankCalc.approvedAdvanceEstimate),
    ],
    ['ESTIMATED NET TO TAXPAYER AT IRS FUNDING', fmtUsd(bankCalc.netToTaxpayerAtFunding)],
  ];

  let by = y + 1.18;
  bankSummaryLines.forEach(([l, v], idx) => {
    doc.setFont('helvetica', idx === bankSummaryLines.length - 1 ? 'bold' : 'normal');
    doc.setTextColor(idx === bankSummaryLines.length - 1 ? 6 : 51, idx === bankSummaryLines.length - 1 ? 95 : 65, idx === bankSummaryLines.length - 1 ? 70 : 85);
    doc.text(l, marginX + 0.16, by);
    doc.text(v, pageW - marginX - 0.16, by, { align: 'right' });
    by += 0.21;
  });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `IRC §7216 Taxpayer Consent Recorded: ${
      bankInput.section7216ConsentSigned ? 'YES' : 'PENDING'
    } · You are never required to purchase a bank product; free Direct IRS Deposit is always available.`,
    marginX + 0.16,
    y + 2.1
  );

  // Page 1 footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Page 1 of 2 · Worksheet & Fee Disclosure generated locally on-device. Live IRS MeF e-file & bank funding require preparer EFIN + active bank agreement.',
    marginX,
    10.65
  );

  // --- PAGE 2: STEARSafe ANTI-FRAUD AUDIT CERTIFICATE & TAMPER-EVIDENT QR SEAL ---
  doc.addPage('letter', 'portrait');
  doc.setFillColor(10, 17, 32);
  doc.rect(0, 0, pageW, 0.86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('STEARSafe Anti-Fraud Tax Preparation Certificate', marginX, 0.42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(186, 230, 253);
  doc.text(
    `6-Point Fraud Defense Score: ${audit.score}/100 · Zero-Honeypot Cryptographic Integrity Seal`,
    marginX,
    0.64
  );

  let y2 = 1.2;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('6-Point Anti-Fraud Verification Audit', marginX, y2);
  y2 += 0.26;

  audit.checks.forEach((chk) => {
    const badgeColor: [number, number, number] =
      chk.status === 'pass'
        ? [16, 185, 129]
        : chk.status === 'warn'
        ? [217, 119, 6]
        : [225, 29, 72];
    doc.setFillColor(badgeColor[0], badgeColor[1], badgeColor[2]);
    doc.roundedRect(marginX, y2 - 0.14, 0.62, 0.2, 0.04, 0.04, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(chk.status.toUpperCase(), marginX + 0.31, y2, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(chk.label, marginX + 0.74, y2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(chk.detail, usableW - 0.74);
    doc.text(wrapped, marginX + 0.74, y2 + 0.17);
    y2 += 0.22 + wrapped.length * 0.16 + 0.14;
  });

  // Embedded ECDSA P-256 Tamper-Evident QR Seal
  y2 += 0.15;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, y2, usableW, 2.35, 0.08, 0.08, 'FD');

  if (seal?.token) {
    const qrUrl = await QRCode.toDataURL(seal.token, {
      width: 260,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#050811', light: '#FFFFFF' },
    });
    doc.addImage(qrUrl, 'PNG', marginX + 0.18, y2 + 0.22, 1.85, 1.85);
  }

  const textX = marginX + 2.22;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ECDSA P-256 Tamper-Evident Return & Fee Seal', textX, y2 + 0.36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  const sealLines = [
    `Seal ID: ${seal?.payload.sealId || 'Not yet signed — sign in Anti-Fraud tab'}`,
    `Signed At: ${seal ? new Date(seal.payload.signedAtIso).toLocaleString() : 'Pending'}`,
    `Locked Refund / Due: ${fmtUsd(personalCalc.federalRefundOrOwed)}`,
    `Locked Total Fees: ${fmtUsd(bankCalc.totalFeesDeducted)}`,
    `Locked Net to Taxpayer: ${fmtUsd(bankCalc.netToTaxpayerAtFunding)}`,
    'If any figure, preparer PTIN, or fee is modified after signing, this cryptographic seal fails verification immediately.',
  ];
  let sy = y2 + 0.62;
  sealLines.forEach((line) => {
    const split = doc.splitTextToSize(line, usableW - 2.38);
    doc.text(split, textX, sy);
    sy += split.length * 0.17 + 0.06;
  });

  // Taxpayer & Preparer Physical Signature Lines
  const sigY = 9.2;
  doc.setDrawColor(100, 116, 139);
  doc.line(marginX, sigY, marginX + 3.1, sigY);
  doc.line(marginX + 3.9, sigY, pageW - marginX, sigY);
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('Taxpayer Signature & Date (IRC §7216 & Form 8879 Review)', marginX, sigY + 0.18);
  doc.text('Paid Preparer Signature (PTIN Required)', marginX + 3.9, sigY + 0.18);

  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Page 2 of 2 · STEARSafe Zero-Honeypot Tax Prep · Zero taxpayer TINs or documents stored on STEARSafe servers.',
    marginX,
    10.65
  );

  const safeClient = (personal.taxpayerName || 'Client')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '');
  const filename = `STEARSafe-Tax-Packet-${personal.taxYear}-${safeClient || 'Return'}.pdf`;
  doc.save(filename);
  return filename;
}
