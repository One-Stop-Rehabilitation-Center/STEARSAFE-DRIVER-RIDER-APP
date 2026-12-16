import React, { useEffect, useState } from 'react';
import {
  X,
  ShieldCheck,
  FileCheck2,
  CarFront,
  Lock,
  Phone,
  Mail,
  ExternalLink,
  Volume2,
  HeartHandshake,
  Download,
  FileSpreadsheet,
  CheckCircle2,
} from 'lucide-react';
import {
  DEFAULT_MICHIGAN_TNC_STATUS,
  MichiganTncStatus,
} from './TncLicensedOperatorHeadline';

interface MichiganTncLicenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  speakText?: (text: string) => void;
}

interface TncAuditCounts {
  total: number;
  trips: number;
  preTripInspections: number;
  sosIncidents: number;
  ringEvents: number;
  zeroTolerance: number;
  communityGiveBack: number;
  drivers: number;
}

type AuditCategoryFilter =
  | 'all'
  | 'trips'
  | 'pretrip'
  | 'sos'
  | 'ring'
  | 'giveback'
  | 'drivers';

export const MichiganTncLicenseModal: React.FC<MichiganTncLicenseModalProps> = ({
  isOpen,
  onClose,
  speakText,
}) => {
  const [status, setStatus] = useState<MichiganTncStatus>(DEFAULT_MICHIGAN_TNC_STATUS);
  const [auditCounts, setAuditCounts] = useState<TncAuditCounts | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<AuditCategoryFilter>('all');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetch('/api/tnc/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.licensed === 'boolean') {
          setStatus((prev) => ({ ...prev, ...data }));
        }
      })
      .catch(() => {
        // Keep default status if offline
      });

    fetch('/api/tnc/audit-log?category=all', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.counts) {
          setAuditCounts(data.counts as TncAuditCounts);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleReadAloud = () => {
    if (!speakText) return;
    speakText(
      `State of Michigan Transportation Network Company compliance notice for ${status.operatorName}. Operating under Michigan Public Act 345 of 2016 with commercial per-trip auto liability coverage, strict 0.00 percent BAC zero-tolerance enforcement, annual Michigan safety inspections for vehicles five years and older, ADA and NEMT accessibility, and zero local device honeypot storage.`
    );
  };

  const handleDownloadAuditCsv = async () => {
    setIsExporting(true);
    setExportNotice(null);
    try {
      const url = `/api/tnc/audit-log.csv?category=${encodeURIComponent(selectedCategory)}`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) {
        throw new Error('Failed to generate compliance audit CSV');
      }
      const csvText = await res.text();
      const dateSlug = new Date().toISOString().slice(0, 10);
      const fileName = `stearsafe-michigan-tnc-compliance-audit-${
        selectedCategory === 'all' ? 'full' : selectedCategory
      }-${dateSlug}.csv`;
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setExportNotice(`Downloaded ${fileName} (RFC 4180 CSV · Privacy-Masked · Zero PII).`);
      speakText?.('Michigan TNC compliance audit log exported as a downloadable CSV report.');
    } catch {
      setExportNotice('Could not download CSV right now. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="michigan-tnc-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0b1120] border border-white/15 shadow-2xl text-slate-100">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 px-5 py-4 bg-[#0b1120]/95 backdrop-blur-md border-b border-white/10">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="michigan-tnc-modal-title"
                className="text-base sm:text-lg font-bold text-white tracking-tight"
              >
                Michigan TNC Operating Authority &amp; Compliance
              </h2>
              <p className="text-xs text-emerald-400 mt-0.5">
                {status.jurisdiction} &middot; {status.status}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {speakText && (
              <button
                type="button"
                onClick={handleReadAloud}
                aria-label="Read TNC compliance notice aloud"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Michigan TNC Compliance Modal"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Authority Summary */}
          <div className="rounded-xl bg-[#050811] border border-emerald-500/20 p-4 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Statutory Operating Basis
            </p>
            <p className="text-sm font-semibold text-white">
              {status.operatorName} &mdash; State of Michigan Licensed TNC Operator
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              Authorized under {status.statute}. Public compliance status is verified live through our ephemeral gateway; private credential document numbers are intentionally kept confidential and never exposed in client code.
            </p>
          </div>

          {/* EXPORT MICHIGAN TNC COMPLIANCE AUDIT LOG (DOWNLOADABLE CSV REPORT) */}
          <div className="rounded-2xl bg-cyan-950/25 border border-cyan-500/35 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Michigan TNC Compliance Audit Log (CSV Export)
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Export PA 345 rides, 25-pt/5-photo pre-trip certificates, SOS/Ring HMAC audits, 0.00% BAC &amp; 5% Give-Back credits.
                  </p>
                </div>
              </div>
              {auditCounts && (
                <span className="text-[11px] font-mono font-bold text-cyan-300 bg-cyan-500/10 border border-cyan-400/30 px-2.5 py-1 rounded-lg self-start sm:self-center shrink-0">
                  {auditCounts.total} Live Audit Rows
                </span>
              )}
            </div>

            {/* Live Audit Breakdown */}
            {auditCounts && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2 rounded-xl bg-[#050811] border border-white/10">
                  <div className="text-slate-400">PA 345 Rides</div>
                  <div className="font-mono font-bold text-white text-sm">{auditCounts.trips}</div>
                </div>
                <div className="p-2 rounded-xl bg-[#050811] border border-white/10">
                  <div className="text-slate-400">25-Pt Pre-Trips</div>
                  <div className="font-mono font-bold text-emerald-300 text-sm">
                    {auditCounts.preTripInspections}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-[#050811] border border-white/10">
                  <div className="text-slate-400">SOS &amp; Ring HMAC</div>
                  <div className="font-mono font-bold text-cyan-300 text-sm">
                    {auditCounts.sosIncidents + auditCounts.ringEvents}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-[#050811] border border-white/10">
                  <div className="text-slate-400">5% Give-Back</div>
                  <div className="font-mono font-bold text-amber-300 text-sm">
                    {auditCounts.communityGiveBack}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <select
                aria-label="Select Michigan TNC Audit CSV Scope"
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as AuditCategoryFilter)}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#050811] border border-white/15 text-xs font-semibold text-white outline-none focus:border-cyan-400"
              >
                <option value="all">Full Michigan TNC Compliance Audit Log (All Records)</option>
                <option value="trips">PA 345 Trip Receipts &amp; 1-Yr IRS Ride Log Only</option>
                <option value="pretrip">25-Point Pre-Trip &amp; 5-Photo Shift Clearances Only</option>
                <option value="sos">SOS Nearby Ring Recording &amp; 0.00% BAC Reports Only</option>
                <option value="ring">Ring HMAC-SHA256 Signed Security Events Only</option>
                <option value="giveback">5% Community Give-Back Credits (One Stop Rehab) Only</option>
                <option value="drivers">Privacy-Masked Verified Driver Roster Only</option>
              </select>

              <button
                type="button"
                disabled={isExporting}
                onClick={handleDownloadAuditCsv}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isExporting ? 'Generating CSV...' : 'Export Audit Log (CSV)'}</span>
              </button>
            </div>

            {exportNotice && (
              <div className="text-[11px] text-emerald-300 flex items-center gap-1.5 pt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{exportNotice}</span>
              </div>
            )}
          </div>

          {/* 4 Compliance Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-emerald-400">
                <FileCheck2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">
                  Commercial Trip Insurance
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Michigan-compliant primary and contingent commercial auto liability protection active across driver log-in, en-route, and occupied trip periods, documented on trip receipts.
              </p>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-amber-400">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">
                  Driver Vetting &amp; 0.00% BAC
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Annual driving record and criminal background screening plus strict zero-tolerance {status.zeroToleranceBacPolicy} enforcement with instant ride suspension and reporting.
              </p>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-sky-400">
                <CarFront className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">
                  Michigan Vehicle Safety Rules
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {status.annualVehicleInspectionRequired}. Active operator trade-dress signage and hands-free voice cabin protocols required while logged in.
              </p>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-violet-400">
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-white">
                  Zero Local-Device Storage
                </h3>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                No rider or driver identities, biometrics, or license numbers are persisted in browser localStorage, sessionStorage, or IndexedDB. All compliance checks run ephemerally.
              </p>
            </div>
          </div>

          {/* ADA / NEMT & Non-Discrimination Notice */}
          <div className="rounded-xl bg-white/[0.02] border border-white/10 p-4 flex items-start gap-3">
            <HeartHandshake className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-white">
                ADA, Service Animal &amp; NEMT Non-Discrimination Policy
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Service animals and mobility aids are accommodated at zero additional charge under Michigan PA 345 and federal ADA standards. Voice-guided hands-free booking is available across Rider, Driver, and Amazon Alexa/Ring workflows.
              </p>
            </div>
          </div>

          {/* Zero-Tolerance Reporting & Legal Links */}
          <div className="rounded-xl bg-[#050811] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-white">
                Report Safety, Zero-Tolerance, or Licensing Inquiries
              </p>
              <p className="text-xs text-slate-400">
                Direct 24/7 Michigan TNC compliance desk &middot; {status.publicDomain.replace('https://', '')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={`tel:${status.supportPhone.replace(/[^\d+]/g, '')}`}
                className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{status.supportPhone}</span>
              </a>
              <a
                href={`mailto:${status.supportEmail}?subject=Michigan%20TNC%20Compliance%20Inquiry`}
                className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{status.supportEmail}</span>
              </a>
            </div>
          </div>

          {/* Footer Links */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="https://stearsafe.com/privacy-policy"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white inline-flex items-center gap-1 transition-colors py-1"
              >
                <span>Privacy Policy</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
              <a
                href="/terms.html"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white inline-flex items-center gap-1 transition-colors py-1"
              >
                <span>Terms of Service</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
              <a
                href="/press-kit.html"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-white inline-flex items-center gap-1 transition-colors py-1"
              >
                <span>Official Press Kit</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
