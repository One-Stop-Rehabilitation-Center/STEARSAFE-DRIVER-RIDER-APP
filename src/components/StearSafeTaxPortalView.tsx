import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  FileKey2,
  FileText,
  Landmark,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Upload,
  User,
  XCircle,
} from 'lucide-react';
import {
  AntiFraudInput,
  BankProductInput,
  BankProductType,
  BusinessEntityType,
  BusinessTaxInput,
  DisbursementMethod,
  FilingStatus,
  PersonalTaxInput,
  SignedTaxIntegritySeal,
  calculateBankProduct,
  calculateBusinessTax,
  calculatePersonalTax,
  decryptTaxClientVault,
  encryptTaxClientVault,
  runAntiFraudTaxAudit,
  signTaxIntegritySeal,
  validateAbaRoutingNumber,
  verifyTaxIntegritySeal,
} from '../utils/stearSafeTaxEngine';
import { downloadStearSafeTaxPacketPdf } from '../utils/stearSafeTaxPacketPdf';

interface StearSafeTaxPortalViewProps {
  speakText?: (text: string) => void;
  onOpenBadgeOffice?: () => void;
}

type TaxPortalTab = 'personal' | 'business' | 'bank_products' | 'anti_fraud';

function fmtUsd(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  return `${sign}$${Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const StearSafeTaxPortalView: React.FC<StearSafeTaxPortalViewProps> = ({
  speakText,
  onOpenBadgeOffice,
}) => {
  const [activeTab, setActiveTab] = useState<TaxPortalTab>('personal');
  const [syncBusinessToPersonal, setSyncBusinessToPersonal] = useState<boolean>(true);

  // Personal 1040 state (strictly masked last-4 TIN, zero server storage)
  const [personal, setPersonal] = useState<PersonalTaxInput>({
    taxYear: 2025,
    taxpayerName: 'Jordan Smith',
    ssnLast4: '4821',
    filingStatus: 'hoh',
    w2Wages: 44500,
    federalWithholding: 5800,
    stateWithholding: 1450,
    form1099NecIncome: 2400,
    otherTaxableIncome: 0,
    linkedBusinessNetProfit: 0,
    useItemizedDeductions: false,
    itemizedDeductionAmount: 16200,
    qualifyingChildrenCount: 2,
    otherDependentsCount: 0,
    estimatedTaxPaymentsPaid: 800,
    includeMichiganState: true,
  });

  // Business return state (Schedule C / 1120-S / 1065 / 1120)
  const [business, setBusiness] = useState<BusinessTaxInput>({
    taxYear: 2025,
    businessName: 'Great Lakes Mobility & Courier LLC',
    einLast4: '9042',
    entityType: 'schedule_c',
    ownershipPercent: 100,
    grossReceipts: 38600,
    businessMiles: 18400,
    mileageRatePerMile: 0.7,
    useActualVehicleExpenses: false,
    actualVehicleExpenses: 9400,
    insuranceAndCompliance: 2850,
    suppliesAndEquipment: 1420,
    rentOrHomeOffice: 1800,
    officerAndStaffPayroll: 0,
    softwareAndProfessionalFees: 960,
    advertisingAndMarketing: 650,
    otherDeductibleExpenses: 480,
  });

  // Bank products & §7216 disclosure state
  const [bankProduct, setBankProduct] = useState<BankProductInput>({
    productType: 'refund_transfer',
    partnerBankName: 'Pathward / TPG / Republic Bank (Partner Ready)',
    prepFeeUsd: 249,
    bankProductFeeUsd: 44.95,
    transmitterFeeUsd: 19.95,
    requestedAdvanceUsd: 1000,
    disbursementMethod: 'direct_deposit',
    routingNumber: '072000326', // Valid Detroit-area ABA checksum format example
    accountLast4: '7714',
    accountHolderName: 'Jordan Smith',
    section7216ConsentSigned: true,
    feeDisclosureAcknowledged: true,
    bankTermsAcknowledged: true,
  });

  // STEARSafe Anti-Fraud Controls
  const [antiFraud, setAntiFraud] = useState<AntiFraudInput>({
    preparerName: 'Jeanell L. (Authorized ERO)',
    preparerPtin: 'P02481920',
    firmEfin: '384920',
    irsIpPinProvided: true,
    irsIpPinLast2: '84',
    taxpayerIdVerifiedOnDevice: true,
    badgeVerificationCode: 'BDG-1042',
    inPersonOrVideoConfirmed: true,
  });

  // Cryptographic Integrity Seal & Encrypted Vault state
  const [signedSeal, setSignedSeal] = useState<SignedTaxIntegritySeal | null>(null);
  const [sealQrUrl, setSealQrUrl] = useState<string>('');
  const [sealVerifyStatus, setSealVerifyStatus] = useState<{
    valid: boolean;
    reason: string;
  } | null>(null);
  const [isSigning, setIsSigning] = useState<boolean>(false);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);

  const [vaultPassphrase, setVaultPassphrase] = useState<string>('');
  const [restorePassphrase, setRestorePassphrase] = useState<string>('');
  const [restoreFileText, setRestoreFileText] = useState<string>('');
  const [restoreFilename, setRestoreFilename] = useState<string>('');

  const [statusNotice, setStatusNotice] = useState<string>('');
  const [errorNotice, setErrorNotice] = useState<string>('');

  const businessCalc = useMemo(() => calculateBusinessTax(business), [business]);

  const effectivePersonalInput = useMemo<PersonalTaxInput>(() => {
    const passThroughProfit =
      syncBusinessToPersonal && business.entityType !== 'ccorp_1120'
        ? businessCalc.ownerShareNetProfit
        : 0;
    return {
      ...personal,
      linkedBusinessNetProfit: passThroughProfit,
    };
  }, [personal, syncBusinessToPersonal, business.entityType, businessCalc.ownerShareNetProfit]);

  const personalCalc = useMemo(
    () => calculatePersonalTax(effectivePersonalInput),
    [effectivePersonalInput]
  );

  const bankCalc = useMemo(
    () => calculateBankProduct(personalCalc, effectivePersonalInput, bankProduct),
    [personalCalc, effectivePersonalInput, bankProduct]
  );

  const audit = useMemo(
    () =>
      runAntiFraudTaxAudit(
        effectivePersonalInput,
        personalCalc,
        business,
        bankProduct,
        bankCalc,
        antiFraud
      ),
    [effectivePersonalInput, personalCalc, business, bankProduct, bankCalc, antiFraud]
  );

  // Render QR code whenever a tamper-evident return seal is signed
  useEffect(() => {
    let active = true;
    if (!signedSeal?.token) {
      setSealQrUrl('');
      return;
    }
    QRCode.toDataURL(signedSeal.token, {
      width: 280,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#050811', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setSealQrUrl(url);
      })
      .catch(() => {
        if (active) setSealQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [signedSeal?.token]);

  const announce = (msg: string) => {
    setStatusNotice(msg);
    setErrorNotice('');
    if (speakText) speakText(msg);
  };

  const handleSignReturnSeal = async () => {
    setIsSigning(true);
    setErrorNotice('');
    try {
      const sealId = `STX-${personal.taxYear}-${Math.floor(100000 + Math.random() * 900000)}`;
      const seal = await signTaxIntegritySeal({
        v: 1,
        sealId,
        taxYear: personal.taxYear,
        returnScope: syncBusinessToPersonal ? 'combined_personal_business' : 'personal_1040',
        taxpayerLabel: personal.taxpayerName.trim() || 'Taxpayer',
        tinLast4: personal.ssnLast4.replace(/\D/g, '').slice(-4) || 'XXXX',
        businessName: business.businessName.trim() || undefined,
        entityType: business.entityType,
        preparerPtin: antiFraud.preparerPtin.trim().toUpperCase(),
        firmEfin: antiFraud.firmEfin.trim(),
        federalRefundOrOwed: personalCalc.federalRefundOrOwed,
        bankProductType: bankProduct.productType,
        totalFeesDisclosed: bankCalc.totalFeesDeducted,
        netToTaxpayer: bankCalc.netToTaxpayerAtFunding,
        section7216ConsentSigned: bankProduct.section7216ConsentSigned,
        antiFraudScore: audit.score,
        signedAtIso: new Date().toISOString(),
      });
      setSignedSeal(seal);
      const verified = await verifyTaxIntegritySeal(seal.token);
      setSealVerifyStatus({ valid: verified.valid, reason: verified.reason });
      announce(
        `Signed tamper-evident STEARSafe Tax Seal ${sealId} on this device. Return totals and bank product fees are now cryptographically locked.`
      );
    } catch {
      setErrorNotice('Could not generate Web Crypto ECDSA seal on this device.');
    } finally {
      setIsSigning(false);
    }
  };

  const handleTestTamperedFeeAttack = async () => {
    if (!signedSeal) {
      setErrorNotice('Sign the Return Integrity Seal first, then test tamper detection.');
      return;
    }
    const parts = signedSeal.token.split('.');
    if (parts.length !== 4) return;
    const flippedSig = `${parts[2][0] === 'A' ? 'B' : 'A'}${parts[2].slice(1)}`;
    const forgedToken = `${parts[0]}.${parts[1]}.${flippedSig}.${parts[3]}`;
    const result = await verifyTaxIntegritySeal(forgedToken);
    setSealVerifyStatus({ valid: result.valid, reason: result.reason });
  };

  const handleDownloadClientPacketPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setErrorNotice('');
    try {
      const filename = await downloadStearSafeTaxPacketPdf({
        personal: effectivePersonalInput,
        personalCalc,
        business,
        businessCalc,
        bankInput: bankProduct,
        bankCalc,
        antiFraudInput: antiFraud,
        audit,
        seal: signedSeal,
      });
      announce(
        `Downloaded ${filename} (Client Return Summary, IRC §7216 Bank Fee Disclosure, and Anti-Fraud Certificate).`
      );
    } catch {
      setErrorNotice('Could not build the Client Tax Packet PDF right now.');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleDownloadEncryptedVault = async () => {
    try {
      const encrypted = await encryptTaxClientVault(
        {
          version: 1,
          personal: effectivePersonalInput,
          business,
          bankProduct,
          antiFraud,
          exportedAtIso: new Date().toISOString(),
        },
        vaultPassphrase
      );
      const slug = (personal.taxpayerName || 'client')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      triggerBlobDownload(
        new Blob([JSON.stringify(encrypted, null, 2)], { type: 'application/json' }),
        `${slug || 'client'}-${personal.taxYear}.stearsafe-tax-vault.json`
      );
      announce(
        'Encrypted AES-256-GCM tax vault downloaded. Save it to your own computer or private firm cloud drive — STEARSafe holds nothing.'
      );
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Vault encryption failed.');
    }
  };

  const handleSelectRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setRestoreFileText(String(reader.result || ''));
      setRestoreFilename(file.name);
      setErrorNotice('');
    };
    reader.readAsText(file);
  };

  const handleRestoreEncryptedVault = async () => {
    if (!restoreFileText) {
      setErrorNotice('Choose a .stearsafe-tax-vault.json file first.');
      return;
    }
    try {
      const data = await decryptTaxClientVault(restoreFileText, restorePassphrase);
      setPersonal(data.personal);
      setBusiness(data.business);
      setBankProduct(data.bankProduct);
      setAntiFraud(data.antiFraud);
      setRestoreFileText('');
      setRestoreFilename('');
      setRestorePassphrase('');
      setSignedSeal(null);
      setSealVerifyStatus(null);
      announce(`Restored ${data.personal.taxYear} return for ${data.personal.taxpayerName} from encrypted vault.`);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Could not decrypt tax vault file.');
    }
  };

  const numChange = (val: string) => {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  return (
    <div className="space-y-8">
      {/* Header & Workspace Switcher */}
      <div className="border-b border-white/10 pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-cyan-400">
            STEARSafe Anti-Fraud Tax Preparation · Zero-Honeypot Architecture
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
            Personal &amp; Business Tax Portal + Bank Products
          </h1>
          <p className="text-sm text-neutral-300 leading-relaxed">
            Prepare Form 1040 and business returns (Schedule C, 1120-S, 1065, 1120) with transparent
            bank product disclosures and 6-point cryptographic fraud protection. SSNs, EINs, and
            client files stay strictly on your device — STEARSafe never stores taxpayer records.
          </p>
        </div>

        {/* 4-Tab Segmented Control */}
        <div
          role="tablist"
          aria-label="Tax Preparation Portal Sections"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0b1120] border border-white/10 rounded-xl self-start lg:self-auto"
        >
          {(
            [
              { id: 'personal', label: 'Personal (1040)', icon: User },
              { id: 'business', label: 'Business Return', icon: Building2 },
              { id: 'bank_products', label: 'Bank Products', icon: Landmark },
              { id: 'anti_fraud', label: 'Anti-Fraud & Export', icon: ShieldCheck },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeTab === t.id}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 ${
                  activeTab === t.id
                    ? 'bg-cyan-500 text-neutral-950'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Unboxed KPI Summary Strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-neutral-400">
        <span>
          Federal {personalCalc.federalRefundOrOwed >= 0 ? 'Est. Refund' : 'Est. Balance Due'}:{' '}
          <strong
            className={`font-mono tabular-nums text-sm ${
              personalCalc.federalRefundOrOwed >= 0 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {fmtUsd(Math.abs(personalCalc.federalRefundOrOwed))}
          </strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          Business Net Profit:{' '}
          <strong className="font-mono tabular-nums text-white">
            {fmtUsd(businessCalc.netProfit)}
          </strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          Net After Bank Fees:{' '}
          <strong className="font-mono tabular-nums text-cyan-300">
            {fmtUsd(bankCalc.netToTaxpayerAtFunding)}
          </strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          Anti-Fraud Score:{' '}
          <strong
            className={`font-mono tabular-nums ${
              audit.status === 'verified_ready'
                ? 'text-emerald-400'
                : audit.status === 'review_required'
                ? 'text-amber-400'
                : 'text-rose-400'
            }`}
          >
            {audit.score}/100
          </strong>
        </span>
        <span aria-hidden="true">&middot;</span>
        <span>
          Server Storage: <strong className="text-white">0 bytes at STEARSafe</strong>
        </span>
      </div>

      {/* Inline Feedback Notices */}
      {statusNotice && (
        <div className="p-4 rounded-xl bg-emerald-950/50 border border-emerald-500/30 text-sm text-emerald-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice('')}
            className="text-xs text-emerald-300 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorNotice && (
        <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-500/30 text-sm text-rose-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorNotice('')}
            className="text-xs text-rose-300 hover:text-white cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: PERSONAL RETURN (FORM 1040 + MICHIGAN 4.25% ESTIMATE)      */}
      {/* ================================================================= */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Form 1040 Inputs */}
          <div className="lg:col-span-7 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Taxpayer Profile &amp; Filing Status (Form 1040)
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Enter only the last 4 digits of SSN here — full TIN stays offline until MeF
                    transmission via your EFIN software.
                  </p>
                </div>
                <select
                  aria-label="Tax Year"
                  value={personal.taxYear}
                  onChange={(e) =>
                    setPersonal((p) => ({ ...p, taxYear: Number(e.target.value) || 2025 }))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono font-bold text-cyan-300"
                >
                  <option value={2025}>TY 2025</option>
                  <option value={2026}>TY 2026 (Est.)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="sm:col-span-2 block space-y-1.5 text-xs text-neutral-300">
                  <span>Taxpayer Name</span>
                  <input
                    type="text"
                    value={personal.taxpayerName}
                    onChange={(e) => setPersonal((p) => ({ ...p, taxpayerName: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>SSN (Last 4 Only)</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={personal.ssnLast4}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        ssnLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    placeholder="4821"
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-neutral-300 block">Filing Status</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'single', label: 'Single' },
                      { id: 'mfj', label: 'Married Joint' },
                      { id: 'hoh', label: 'Head of House' },
                      { id: 'mfs', label: 'Married Sep.' },
                    ] as Array<{ id: FilingStatus; label: string }>
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setPersonal((p) => ({ ...p, filingStatus: st.id }))}
                      className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        personal.filingStatus === st.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                          : 'bg-[#050811] border-white/10 text-neutral-400 hover:text-white'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-white">
                  Income, Withholding, Deductions &amp; Credits
                </h2>
                <label className="inline-flex items-center gap-2 text-xs text-cyan-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncBusinessToPersonal}
                    onChange={(e) => setSyncBusinessToPersonal(e.target.checked)}
                    className="accent-cyan-500"
                  />
                  <span>
                    Link Business Net Profit ({fmtUsd(businessCalc.ownerShareNetProfit)})
                  </span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>W-2 Gross Wages (Box 1)</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={personal.w2Wages}
                    onChange={(e) =>
                      setPersonal((p) => ({ ...p, w2Wages: numChange(e.target.value) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Federal Tax Withheld (W-2 Box 2)</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={personal.federalWithholding}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        federalWithholding: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>1099-NEC / Gig / Side Income</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={personal.form1099NecIncome}
                    onChange={(e) =>
                      setPersonal((p) => ({ ...p, form1099NecIncome: numChange(e.target.value) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Quarterly Estimated Payments Paid (1040-ES)</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={personal.estimatedTaxPaymentsPaid}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        estimatedTaxPaymentsPaid: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Qualifying Children Under 17 ($2,000 CTC)</span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={personal.qualifyingChildrenCount}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        qualifyingChildrenCount: Math.max(0, Math.floor(numChange(e.target.value))),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Other Dependents ($500 Credit)</span>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={personal.otherDependentsCount}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        otherDependentsCount: Math.max(0, Math.floor(numChange(e.target.value))),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <label className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={personal.useItemizedDeductions}
                    onChange={(e) =>
                      setPersonal((p) => ({ ...p, useItemizedDeductions: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span>Compare Itemized vs Standard ({fmtUsd(personalCalc.standardDeduction)})</span>
                </label>
                {personal.useItemizedDeductions && (
                  <input
                    type="number"
                    min={0}
                    value={personal.itemizedDeductionAmount}
                    onChange={(e) =>
                      setPersonal((p) => ({
                        ...p,
                        itemizedDeductionAmount: numChange(e.target.value),
                      }))
                    }
                    placeholder="Itemized total"
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                )}
              </div>

              <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <label className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={personal.includeMichiganState}
                    onChange={(e) =>
                      setPersonal((p) => ({ ...p, includeMichiganState: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span>Include Michigan 4.25% State Tax Estimate</span>
                </label>
                {personal.includeMichiganState && (
                  <label className="block space-y-1 text-[11px] text-neutral-400">
                    <span>Michigan State Tax Withheld (W-2 Box 17)</span>
                    <input
                      type="number"
                      min={0}
                      value={personal.stateWithholding}
                      onChange={(e) =>
                        setPersonal((p) => ({ ...p, stateWithholding: numChange(e.target.value) }))
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Right: Live 1040 Calculation & Progressive Brackets */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-cyan-500/30 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                    Live Form 1040 Summary
                  </p>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    2025 Federal Progressive Brackets · Real Math
                  </p>
                </div>
                <Calculator className="w-5 h-5 text-cyan-400" />
              </div>

              <div
                className={`p-4 rounded-xl border ${
                  personalCalc.federalRefundOrOwed >= 0
                    ? 'bg-emerald-950/40 border-emerald-500/40'
                    : 'bg-amber-950/40 border-amber-500/40'
                }`}
              >
                <p className="text-xs text-neutral-300">
                  {personalCalc.federalRefundOrOwed >= 0
                    ? 'Estimated Federal Refund'
                    : 'Estimated Federal Balance Due'}
                </p>
                <p
                  className={`text-3xl font-extrabold font-mono tabular-nums mt-1 ${
                    personalCalc.federalRefundOrOwed >= 0 ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {fmtUsd(Math.abs(personalCalc.federalRefundOrOwed))}
                </p>
                <p className="text-[11px] text-neutral-400 mt-1 font-mono tabular-nums">
                  Effective Federal Rate: {personalCalc.effectiveFederalRatePct.toFixed(1)}%
                </p>
              </div>

              <div className="divide-y divide-white/10 text-xs">
                {[
                  ['Gross Income', fmtUsd(personalCalc.grossIncome)],
                  ['Half Self-Employment Tax Deduction', `-${fmtUsd(personalCalc.halfSeTaxDeduction)}`],
                  ['Adjusted Gross Income (AGI)', fmtUsd(personalCalc.adjustedGrossIncome)],
                  [
                    `Deduction (${personalCalc.deductionMethod})`,
                    `-${fmtUsd(personalCalc.appliedDeduction)}`,
                  ],
                  ['Sec. 199A QBI Deduction (Est.)', `-${fmtUsd(personalCalc.qbiDeductionEstimate)}`],
                  ['Federal Taxable Income', fmtUsd(personalCalc.taxableIncome)],
                  ['Federal Income Tax', fmtUsd(personalCalc.federalIncomeTax)],
                  ['Self-Employment Tax (15.3%)', fmtUsd(personalCalc.selfEmploymentTax)],
                  ['Child & Dependent Credits', `-${fmtUsd(personalCalc.childAndDependentCredits)}`],
                  ['Total Withholding & Est. Paid', fmtUsd(personalCalc.totalFederalPayments)],
                ].map(([label, value]) => (
                  <div key={label} className="py-2 flex items-center justify-between gap-3">
                    <span className="text-neutral-400">{label}</span>
                    <span className="font-mono tabular-nums font-semibold text-white">{value}</span>
                  </div>
                ))}
              </div>

              {personal.includeMichiganState && (
                <div className="p-3.5 rounded-xl bg-[#050811] border border-white/10 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-white">Michigan 4.25% State Estimate</p>
                    <p className="text-[11px] text-neutral-400">
                      State Tax {fmtUsd(personalCalc.michiganStateTax)} vs Withheld{' '}
                      {fmtUsd(personal.stateWithholding)}
                    </p>
                  </div>
                  <span
                    className={`font-mono tabular-nums font-bold text-sm ${
                      personalCalc.michiganRefundOrOwed >= 0 ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {personalCalc.michiganRefundOrOwed >= 0 ? 'Refund ' : 'Due '}
                    {fmtUsd(Math.abs(personalCalc.michiganRefundOrOwed))}
                  </span>
                </div>
              )}

              {personalCalc.bracketBreakdown.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <p className="text-xs font-semibold text-neutral-300">
                    Federal Tax Bracket Breakdown
                  </p>
                  <div className="space-y-1.5 text-[11px] font-mono tabular-nums">
                    {personalCalc.bracketBreakdown.map((b) => (
                      <div key={b.ratePercent} className="flex items-center justify-between text-neutral-300">
                        <span>
                          {b.ratePercent}% on {fmtUsd(b.taxableInBracket)}
                        </span>
                        <span className="text-white font-semibold">{fmtUsd(b.taxAmount)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('bank_products')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer transition-colors"
              >
                Continue to Bank Products &amp; Fee Disclosure &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: BUSINESS RETURN (SCHEDULE C / 1120-S / 1065 / 1120)        */}
      {/* ================================================================= */}
      {activeTab === 'business' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Business Entity &amp; Gross Receipts
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Supports Sole Proprietors / TNC Drivers (Schedule C), S-Corps (1120-S),
                  Partnerships (1065), and C-Corps (1120).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="sm:col-span-2 block space-y-1.5 text-xs text-neutral-300">
                  <span>Business Legal Name</span>
                  <input
                    type="text"
                    value={business.businessName}
                    onChange={(e) => setBusiness((b) => ({ ...b, businessName: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>EIN (Last 4 Only)</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={business.einLast4}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        einLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-cyan-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'schedule_c', label: 'Schedule C' },
                    { id: 'scorp_1120s', label: 'S-Corp 1120-S' },
                    { id: 'partnership_1065', label: 'Partner 1065' },
                    { id: 'ccorp_1120', label: 'C-Corp 1120' },
                  ] as Array<{ id: BusinessEntityType; label: string }>
                ).map((ent) => (
                  <button
                    key={ent.id}
                    type="button"
                    onClick={() => setBusiness((b) => ({ ...b, entityType: ent.id }))}
                    className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                      business.entityType === ent.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-[#050811] border-white/10 text-neutral-400 hover:text-white'
                    }`}
                  >
                    {ent.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Gross Business Receipts / Revenue</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={business.grossReceipts}
                    onChange={(e) =>
                      setBusiness((b) => ({ ...b, grossReceipts: numChange(e.target.value) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Owner Share Percentage (%)</span>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={business.ownershipPercent}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        ownershipPercent: Math.min(100, Math.max(1, numChange(e.target.value))),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-white">
                  IRS Deductible Business Expenses
                </h2>
                <div className="inline-flex rounded-lg bg-[#050811] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setBusiness((b) => ({ ...b, useActualVehicleExpenses: false }))}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      !business.useActualVehicleExpenses
                        ? 'bg-cyan-500 text-neutral-950'
                        : 'text-neutral-400'
                    }`}
                  >
                    Standard Mileage ($0.70/mi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setBusiness((b) => ({ ...b, useActualVehicleExpenses: true }))}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                      business.useActualVehicleExpenses
                        ? 'bg-cyan-500 text-neutral-950'
                        : 'text-neutral-400'
                    }`}
                  >
                    Actual Vehicle Costs
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {!business.useActualVehicleExpenses ? (
                  <label className="block space-y-1.5 text-xs text-neutral-300">
                    <span>Business Miles Driven (2025 IRS $0.70/mi)</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={business.businessMiles}
                      onChange={(e) =>
                        setBusiness((b) => ({ ...b, businessMiles: numChange(e.target.value) }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                    />
                  </label>
                ) : (
                  <label className="block space-y-1.5 text-xs text-neutral-300">
                    <span>Actual Fuel, EV Charging &amp; Repairs</span>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={business.actualVehicleExpenses}
                      onChange={(e) =>
                        setBusiness((b) => ({
                          ...b,
                          actualVehicleExpenses: numChange(e.target.value),
                        }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                    />
                  </label>
                )}

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Commercial Insurance &amp; Licensing</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={business.insuranceAndCompliance}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        insuranceAndCompliance: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Supplies &amp; Equipment</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={business.suppliesAndEquipment}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        suppliesAndEquipment: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Office Rent / Qualified Home Office</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={business.rentOrHomeOffice}
                    onChange={(e) =>
                      setBusiness((b) => ({ ...b, rentOrHomeOffice: numChange(e.target.value) }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>W-2 Officer &amp; Staff Payroll</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={business.officerAndStaffPayroll}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        officerAndStaffPayroll: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Software, Phone &amp; Professional Fees</span>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={business.softwareAndProfessionalFees}
                    onChange={(e) =>
                      setBusiness((b) => ({
                        ...b,
                        softwareAndProfessionalFees: numChange(e.target.value),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-cyan-500/30 space-y-5">
              <div>
                <p className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">
                  Business Return Worksheet Summary
                </p>
                <p className="text-sm font-bold text-white mt-1">{business.businessName}</p>
              </div>

              <div className="p-4 rounded-xl bg-[#050811] border border-white/10">
                <p className="text-xs text-neutral-400">Net Business Profit / (Loss)</p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-white mt-1">
                  {fmtUsd(businessCalc.netProfit)}
                </p>
                <p className="text-[11px] text-cyan-300 font-mono tabular-nums mt-1">
                  Profit Margin: {businessCalc.profitMarginPct.toFixed(1)}%
                </p>
              </div>

              <div className="divide-y divide-white/10 text-xs">
                {[
                  ['Gross Receipts', fmtUsd(businessCalc.grossReceipts)],
                  [
                    `Vehicle Deduction (${
                      businessCalc.vehicleMethod === 'standard_mileage' ? 'Mileage' : 'Actual'
                    })`,
                    `-${fmtUsd(businessCalc.vehicleDeduction)}`,
                  ],
                  ['Total Business Deductions', `-${fmtUsd(businessCalc.totalDeductions)}`],
                  ['Owner Pass-Through Share', fmtUsd(businessCalc.ownerShareNetProfit)],
                  [
                    business.entityType === 'ccorp_1120'
                      ? 'Estimated C-Corp Tax (21% Flat)'
                      : 'Est. Schedule C SE Tax (15.3%)',
                    fmtUsd(
                      business.entityType === 'ccorp_1120'
                        ? businessCalc.estimatedEntityTax
                        : businessCalc.estimatedSeTaxIfScheduleC
                    ),
                  ],
                  [
                    'Suggested Quarterly Est. Tax (1040-ES)',
                    fmtUsd(businessCalc.suggestedQuarterlyEstimate),
                  ],
                ].map(([label, val]) => (
                  <div key={label} className="py-2 flex items-center justify-between gap-3">
                    <span className="text-neutral-400">{label}</span>
                    <span className="font-mono tabular-nums font-semibold text-white">{val}</span>
                  </div>
                ))}
              </div>

              {business.entityType !== 'ccorp_1120' && (
                <button
                  type="button"
                  onClick={() => {
                    setSyncBusinessToPersonal(true);
                    setActiveTab('personal');
                    announce(
                      `Synced ${fmtUsd(businessCalc.ownerShareNetProfit)} net business profit into Personal Form 1040.`
                    );
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer transition-colors"
                >
                  Sync Net Profit to Personal 1040 &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: BANK PRODUCTS & IRC §7216 FEE DISCLOSURE                   */}
      {/* ================================================================= */}
      {activeTab === 'bank_products' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            {/* Bank Product Selector */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Choose Refund Settlement / Bank Product
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Full Truth-in-Fee transparency: taxpayers are never required to purchase a bank
                  product — Direct IRS Deposit ($0 bank fee) is always available.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(
                  [
                    {
                      id: 'direct_irs_free',
                      title: 'Direct IRS Deposit',
                      feeLine: '$0 Bank Fee · Pay Prep Upfront',
                      desc: 'IRS deposits 100% of your refund directly into your own bank account.',
                    },
                    {
                      id: 'refund_transfer',
                      title: 'Refund Transfer (Pay-By-Refund)',
                      feeLine: 'Prep + Bank RT Fee Deducted From Refund',
                      desc: 'Zero out-of-pocket today. Partner bank deducts disclosed fees upon IRS funding.',
                    },
                    {
                      id: 'refund_advance_partner',
                      title: '0% APR Partner Refund Advance',
                      feeLine: 'Up to 50% of Net Refund (Max $4,000)',
                      desc: 'Optional advance funded by partner bank after IRS acceptance (subject to underwriting).',
                    },
                    {
                      id: 'business_tax_escrow',
                      title: 'Business Quarterly Tax Reserve',
                      feeLine: '$0 Bank Product Fee',
                      desc: 'Direct settlement paired with Form 1040-ES quarterly reserve schedule.',
                    },
                  ] as Array<{ id: BankProductType; title: string; feeLine: string; desc: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBankProduct((b) => ({ ...b, productType: opt.id }))}
                    className={`p-4 rounded-xl border text-left transition-colors cursor-pointer space-y-1 ${
                      bankProduct.productType === opt.id
                        ? 'bg-cyan-500/15 border-cyan-400 text-white'
                        : 'bg-[#050811] border-white/10 text-neutral-300 hover:border-white/25'
                    }`}
                  >
                    <p className="text-sm font-bold text-white">{opt.title}</p>
                    <p className="text-[11px] font-mono text-cyan-300">{opt.feeLine}</p>
                    <p className="text-[11px] text-neutral-400 leading-relaxed pt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>

              {(bankProduct.productType === 'refund_transfer' ||
                bankProduct.productType === 'refund_advance_partner') && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-white/10">
                  <label className="block space-y-1.5 text-xs text-neutral-300">
                    <span>Tax Prep Fee ($)</span>
                    <input
                      type="number"
                      min={0}
                      value={bankProduct.prepFeeUsd}
                      onChange={(e) =>
                        setBankProduct((b) => ({ ...b, prepFeeUsd: numChange(e.target.value) }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono text-white"
                    />
                  </label>
                  <label className="block space-y-1.5 text-xs text-neutral-300">
                    <span>Partner Bank RT Fee ($)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.05}
                      value={bankProduct.bankProductFeeUsd}
                      onChange={(e) =>
                        setBankProduct((b) => ({
                          ...b,
                          bankProductFeeUsd: numChange(e.target.value),
                        }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono text-white"
                    />
                  </label>
                  <label className="block space-y-1.5 text-xs text-neutral-300">
                    <span>Transmitter / Tech Fee ($)</span>
                    <input
                      type="number"
                      min={0}
                      step={0.05}
                      value={bankProduct.transmitterFeeUsd}
                      onChange={(e) =>
                        setBankProduct((b) => ({
                          ...b,
                          transmitterFeeUsd: numChange(e.target.value),
                        }))
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono text-white"
                    />
                  </label>

                  {bankProduct.productType === 'refund_advance_partner' && (
                    <label className="sm:col-span-3 block space-y-1.5 text-xs text-neutral-300">
                      <span>Requested 0% APR Partner Advance Amount ($)</span>
                      <input
                        type="number"
                        min={250}
                        max={4000}
                        step={250}
                        value={bankProduct.requestedAdvanceUsd}
                        onChange={(e) =>
                          setBankProduct((b) => ({
                            ...b,
                            requestedAdvanceUsd: numChange(e.target.value),
                          }))
                        }
                        className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono text-white"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Refund Hijacking Guard: ABA Routing Checksum + Account Holder Match */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <h2 className="text-base font-semibold text-white">
                Anti-Hijack Bank Account &amp; Disbursement Verification
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>9-Digit ABA Routing Number</span>
                  <input
                    type="text"
                    maxLength={9}
                    value={bankProduct.routingNumber}
                    onChange={(e) =>
                      setBankProduct((b) => ({
                        ...b,
                        routingNumber: e.target.value.replace(/\D/g, '').slice(0, 9),
                      }))
                    }
                    className={`w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border text-sm font-mono tabular-nums text-white focus:outline-none ${
                      validateAbaRoutingNumber(bankProduct.routingNumber)
                        ? 'border-emerald-500/60'
                        : 'border-rose-500/60'
                    }`}
                  />
                  <span
                    className={`text-[11px] block ${
                      validateAbaRoutingNumber(bankProduct.routingNumber)
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {validateAbaRoutingNumber(bankProduct.routingNumber)
                      ? 'Valid Federal Reserve ABA checksum'
                      : 'Invalid ABA routing checksum'}
                  </span>
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Account Last 4 Digits Only</span>
                  <input
                    type="text"
                    maxLength={4}
                    value={bankProduct.accountLast4}
                    onChange={(e) =>
                      setBankProduct((b) => ({
                        ...b,
                        accountLast4: e.target.value.replace(/\D/g, '').slice(0, 4),
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm font-mono tabular-nums text-white"
                  />
                </label>

                <label className="block space-y-1.5 text-xs text-neutral-300">
                  <span>Disbursement Method</span>
                  <select
                    value={bankProduct.disbursementMethod}
                    onChange={(e) =>
                      setBankProduct((b) => ({
                        ...b,
                        disbursementMethod: e.target.value as DisbursementMethod,
                      }))
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white"
                  >
                    <option value="direct_deposit">Direct Deposit (ACH)</option>
                    <option value="cashiers_check">In-Office Printed Check</option>
                    <option value="prepaid_card">Partner Prepaid Card</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1.5 text-xs text-neutral-300">
                <span>Account Holder Name (Must Match Taxpayer to Block Refund Diversion)</span>
                <input
                  type="text"
                  value={bankProduct.accountHolderName}
                  onChange={(e) =>
                    setBankProduct((b) => ({ ...b, accountHolderName: e.target.value }))
                  }
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-sm text-white"
                />
              </label>

              {/* Mandatory IRC §7216 Consents */}
              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <p className="text-xs font-semibold text-white">
                  Required IRC §7216 Taxpayer Consent &amp; Fee Disclosures
                </p>
                <label className="flex items-start gap-2.5 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bankProduct.section7216ConsentSigned}
                    onChange={(e) =>
                      setBankProduct((b) => ({ ...b, section7216ConsentSigned: e.target.checked }))
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span>
                    <strong>IRC §7216 Consent to Disclose Tax Return Information:</strong> Taxpayer
                    voluntarily authorizes disclosure of return data solely to the selected partner
                    bank to process a Refund Transfer / Advance.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bankProduct.feeDisclosureAcknowledged}
                    onChange={(e) =>
                      setBankProduct((b) => ({
                        ...b,
                        feeDisclosureAcknowledged: e.target.checked,
                      }))
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span>
                    <strong>Zero-Hidden-Fee Disclosure:</strong> Taxpayer reviewed the itemized
                    preparation, bank product, and transmitter fees below and knows free Direct IRS
                    Deposit is available.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bankProduct.bankTermsAcknowledged}
                    onChange={(e) =>
                      setBankProduct((b) => ({ ...b, bankTermsAcknowledged: e.target.checked }))
                    }
                    className="mt-0.5 accent-cyan-500"
                  />
                  <span>
                    <strong>Partner Bank Underwriting Notice:</strong> Live funding requires
                    preparer&apos;s active IRS EFIN, banking partner onboarding, and IRS acceptance.
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Right: Live Net-To-Taxpayer Settlement Box */}
          <div className="lg:col-span-5 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-cyan-500/30 space-y-5">
              <h3 className="text-base font-semibold text-white">
                Taxpayer Settlement &amp; Fee Breakdown
              </h3>

              {!bankCalc.eligibleForBankProduct && bankCalc.ineligibilityReason && (
                <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{bankCalc.ineligibilityReason}</span>
                </div>
              )}

              <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/40">
                <p className="text-xs text-neutral-300">Estimated Net to Taxpayer at IRS Funding</p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-emerald-400 mt-1">
                  {fmtUsd(bankCalc.netToTaxpayerAtFunding)}
                </p>
                {bankCalc.approvedAdvanceEstimate > 0 && (
                  <p className="text-xs text-cyan-300 font-mono tabular-nums mt-1">
                    + {fmtUsd(bankCalc.approvedAdvanceEstimate)} Est. 0% APR Advance Upon IRS
                    Acceptance
                  </p>
                )}
              </div>

              <div className="divide-y divide-white/10 text-xs">
                {[
                  ['Expected Federal Refund', fmtUsd(bankCalc.expectedFederalRefund)],
                  ['Tax Preparation Fee', `-${fmtUsd(bankCalc.prepFeeDeducted)}`],
                  ['Partner Bank Product Fee', `-${fmtUsd(bankCalc.bankFeeDeducted)}`],
                  ['Transmitter / Technology Fee', `-${fmtUsd(bankCalc.transmitterFeeDeducted)}`],
                  ['Total Disclosed Fees', `-${fmtUsd(bankCalc.totalFeesDeducted)}`],
                  ['Estimated Partner Advance (0% APR)', `-${fmtUsd(bankCalc.approvedAdvanceEstimate)}`],
                ].map(([l, v]) => (
                  <div key={l} className="py-2 flex items-center justify-between gap-3">
                    <span className="text-neutral-400">{l}</span>
                    <span className="font-mono tabular-nums font-semibold text-white">{v}</span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-[#050811] border border-white/10 text-[11px] text-neutral-400 leading-relaxed">
                <strong className="text-neutral-200 block mb-1">
                  Honest Partner Readiness Notice
                </strong>
                STEARSafe prepares returns, validates routing checksums, enforces §7216 consent, and
                cryptographically seals disclosed fees. Connect your firm&apos;s IRS EFIN and bank
                partner (such as Pathward / TPG / Republic Bank / EPS) for live MeF e-file &amp;
                funded disbursements.
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('anti_fraud')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-neutral-950 font-bold text-xs cursor-pointer transition-colors"
              >
                Run STEARSafe 6-Point Anti-Fraud Shield &rarr;
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: STEARSafe ANTI-FRAUD SHIELD, SEAL, PDF & ENCRYPTED VAULT   */}
      {/* ================================================================= */}
      {activeTab === 'anti_fraud' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Preparer Credentials + 6-Point Audit */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Preparer &amp; Taxpayer Anti-Fraud Verification
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Stops ghost preparers, stolen-SSN filings, and unauthorized fee inflation.
                  </p>
                </div>
                {onOpenBadgeOffice && (
                  <button
                    type="button"
                    onClick={onOpenBadgeOffice}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-cyan-500/35 text-cyan-300 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Verify Staff Badge
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-3 block space-y-1 text-xs text-neutral-300">
                  <span>Paid Preparer / ERO Name</span>
                  <input
                    type="text"
                    value={antiFraud.preparerName}
                    onChange={(e) => setAntiFraud((a) => ({ ...a, preparerName: e.target.value }))}
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-sm text-white"
                  />
                </label>
                <label className="block space-y-1 text-xs text-neutral-300">
                  <span>IRS PTIN (P########)</span>
                  <input
                    type="text"
                    maxLength={9}
                    value={antiFraud.preparerPtin}
                    onChange={(e) =>
                      setAntiFraud((a) => ({ ...a, preparerPtin: e.target.value.toUpperCase() }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
                <label className="block space-y-1 text-xs text-neutral-300">
                  <span>Firm 6-Digit EFIN</span>
                  <input
                    type="text"
                    maxLength={6}
                    value={antiFraud.firmEfin}
                    onChange={(e) =>
                      setAntiFraud((a) => ({
                        ...a,
                        firmEfin: e.target.value.replace(/\D/g, '').slice(0, 6),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
                <label className="block space-y-1 text-xs text-neutral-300">
                  <span>IRS IP PIN (Last 2)</span>
                  <input
                    type="text"
                    maxLength={2}
                    value={antiFraud.irsIpPinLast2}
                    onChange={(e) =>
                      setAntiFraud((a) => ({
                        ...a,
                        irsIpPinLast2: e.target.value.replace(/\D/g, '').slice(0, 2),
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-lg bg-[#050811] border border-white/15 text-xs font-mono text-white"
                  />
                </label>
              </div>

              <div className="space-y-2 pt-2">
                <label className="flex items-center gap-2.5 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiFraud.irsIpPinProvided}
                    onChange={(e) =>
                      setAntiFraud((a) => ({ ...a, irsIpPinProvided: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span>Taxpayer provided valid 6-digit IRS Identity Protection PIN (IP PIN)</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiFraud.taxpayerIdVerifiedOnDevice}
                    onChange={(e) =>
                      setAntiFraud((a) => ({ ...a, taxpayerIdVerifiedOnDevice: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span>Government photo ID inspected on-device (not uploaded to STEARSafe)</span>
                </label>
                <label className="flex items-center gap-2.5 text-xs text-neutral-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={antiFraud.inPersonOrVideoConfirmed}
                    onChange={(e) =>
                      setAntiFraud((a) => ({ ...a, inPersonOrVideoConfirmed: e.target.checked }))
                    }
                    className="accent-cyan-500"
                  />
                  <span>Live in-person or video taxpayer face match confirmed</span>
                </label>
              </div>
            </div>

            {/* 6-Point Audit Checklist */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-white">
                  6-Point STEARSafe Anti-Fraud Audit
                </h3>
                <span
                  className={`text-sm font-mono font-extrabold ${
                    audit.status === 'verified_ready'
                      ? 'text-emerald-400'
                      : audit.status === 'review_required'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                  }`}
                >
                  {audit.score}/100
                </span>
              </div>

              <div className="divide-y divide-white/10">
                {audit.checks.map((chk) => (
                  <div key={chk.id} className="py-3 flex items-start gap-3">
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-white">{chk.label}</p>
                      <p className="text-[11px] text-neutral-400 leading-relaxed">{chk.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: ECDSA Tamper-Evident Return Seal + Printable PDF + AES-256-GCM Client Vault */}
          <div className="lg:col-span-6 space-y-6">
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-cyan-500/35 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    ECDSA P-256 Tamper-Evident Return &amp; Fee Seal
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5 leading-relaxed">
                    Locks exact refund totals, preparer PTIN/EFIN, and disclosed bank product fees
                    with an on-device cryptographic signature so nothing can be altered after
                    taxpayer signing.
                  </p>
                </div>
                <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0" />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={isSigning}
                  onClick={() => void handleSignReturnSeal()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-neutral-950 font-bold text-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isSigning
                      ? 'Signing on Device...'
                      : signedSeal
                      ? 'Re-Sign Integrity Seal'
                      : 'Sign Anti-Fraud Return Seal'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={() => void handleDownloadClientPacketPdf()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-neutral-950 font-bold text-xs cursor-pointer inline-flex items-center gap-2"
                >
                  <FileText className="w-4 h-4" />
                  <span>
                    {isExportingPdf
                      ? 'Building PDF...'
                      : 'Download Client Tax Packet & §7216 PDF'}
                  </span>
                </button>
              </div>

              {signedSeal && (
                <div className="p-4 rounded-xl bg-[#050811] border border-white/10 flex flex-col sm:flex-row items-center gap-4">
                  {sealQrUrl && (
                    <div className="p-2 bg-white rounded-xl shrink-0">
                      <img
                        src={sealQrUrl}
                        alt={`STEARSafe Anti-Fraud Tax Seal ${signedSeal.payload.sealId}`}
                        className="w-28 h-28 block"
                      />
                    </div>
                  )}
                  <div className="space-y-1.5 text-xs min-w-0 flex-1">
                    <p className="font-mono font-bold text-cyan-300">{signedSeal.payload.sealId}</p>
                    <p className="text-neutral-300">
                      Locked Net Proceeds:{' '}
                      <strong className="font-mono text-white">
                        {fmtUsd(signedSeal.payload.netToTaxpayer)}
                      </strong>{' '}
                      · Fees:{' '}
                      <strong className="font-mono text-white">
                        {fmtUsd(signedSeal.payload.totalFeesDisclosed)}
                      </strong>
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await verifyTaxIntegritySeal(signedSeal.token);
                          setSealVerifyStatus({ valid: r.valid, reason: r.reason });
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/35 text-emerald-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Verify Seal
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTestTamperedFeeAttack()}
                        className="px-2.5 py-1 rounded-lg bg-rose-950/60 border border-rose-500/35 text-rose-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Simulate Fee Tampering
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {sealVerifyStatus && (
                <div
                  className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                    sealVerifyStatus.valid
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {sealVerifyStatus.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <span>{sealVerifyStatus.reason}</span>
                </div>
              )}
            </div>

            {/* AES-256-GCM Encrypted Client Tax Vault (Firm-Owned Storage Only) */}
            <div className="p-6 rounded-2xl bg-[#0b1120] border border-white/10 space-y-5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Lock className="w-4 h-4 text-emerald-400" />
                  <span>Zero-Honeypot AES-256-GCM Client Tax Vault</span>
                </div>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                  Export this return encrypted with your firm&apos;s passphrase to save in your own
                  office drive or cloud storage. STEARSafe cannot open or recover lost files because
                  STEARSafe never stores client tax records.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={vaultPassphrase}
                  onChange={(e) => setVaultPassphrase(e.target.value)}
                  placeholder="Create vault passphrase (8+ chars)"
                  className="flex-1 min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white placeholder:text-neutral-500"
                />
                <button
                  type="button"
                  onClick={() => void handleDownloadEncryptedVault()}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Save Encrypted Vault</span>
                </button>
              </div>

              <div className="pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <FileKey2 className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Restore Encrypted Client Vault</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] px-3.5 py-2 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-white/15 text-xs font-medium text-neutral-200 cursor-pointer inline-flex items-center gap-2">
                    <Upload className="w-3.5 h-3.5 text-cyan-400" />
                    <span>{restoreFilename || 'Choose Vault File'}</span>
                    <input
                      type="file"
                      accept=".json"
                      onChange={handleSelectRestoreFile}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="password"
                    value={restorePassphrase}
                    onChange={(e) => setRestorePassphrase(e.target.value)}
                    placeholder="Vault passphrase"
                    className="flex-1 min-w-[140px] min-h-[40px] px-3 py-2 rounded-lg bg-[#050811] border border-white/15 text-xs text-white placeholder:text-neutral-500"
                  />
                  <button
                    type="button"
                    onClick={() => void handleRestoreEncryptedVault()}
                    className="min-h-[40px] px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Restore
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
