import React, { useEffect, useState } from 'react';
import { ShieldCheck, ArrowUpRight, Volume2, Download } from 'lucide-react';

export interface MichiganTncStatus {
  licensed: boolean;
  operatorName: string;
  status: string;
  jurisdiction: string;
  statute: string;
  commercialInsuranceCompliant: boolean;
  zeroToleranceBacPolicy: string;
  annualVehicleInspectionRequired: string;
  zeroLocalStorePolicy: boolean;
  adaNemtSupport: boolean;
  supportEmail: string;
  supportPhone: string;
  publicDomain: string;
  verifiedAt?: string;
}

export const DEFAULT_MICHIGAN_TNC_STATUS: MichiganTncStatus = {
  licensed: true,
  operatorName: 'S.T.E.A.R.S.afe Mobility',
  status: 'Active Licensed TNC Operator',
  jurisdiction: 'State of Michigan (LARA)',
  statute: 'PA 345 of 2016 — Limousine, Taxicab, and Transportation Network Company Act',
  commercialInsuranceCompliant: true,
  zeroToleranceBacPolicy: '0.00% BAC Zero-Tolerance Policy',
  annualVehicleInspectionRequired: 'Annual Michigan safety inspection required for vehicles 5+ years old',
  zeroLocalStorePolicy: true,
  adaNemtSupport: true,
  supportEmail: 'support@tearschannel.online',
  supportPhone: '(313) 510-3610',
  publicDomain: 'https://app.stearsafe.com',
};

interface TncLicensedOperatorHeadlineProps {
  onOpenModal: () => void;
  speakText?: (text: string) => void;
}

export const TncLicensedOperatorHeadline: React.FC<TncLicensedOperatorHeadlineProps> = ({
  onOpenModal,
  speakText,
}) => {
  const [tncStatus, setTncStatus] = useState<MichiganTncStatus>(DEFAULT_MICHIGAN_TNC_STATUS);

  useEffect(() => {
    let active = true;
    fetch('/api/tnc/status', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.licensed === 'boolean') {
          setTncStatus((prev) => ({ ...prev, ...data }));
        }
      })
      .catch(() => {
        // Keep immediate baseline status if offline
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSpeakSummary = () => {
    if (!speakText) return;
    speakText(
      `${tncStatus.operatorName} is a ${tncStatus.jurisdiction} licensed Transportation Network Company under Michigan Public Act 345 of 2016, with commercial trip coverage, zero-tolerance 0.00 percent BAC enforcement, and zero local device storage.`
    );
  };

  return (
    <section
      aria-label="Michigan Licensed TNC Operator Authority"
      className="rounded-2xl bg-[#0b1120] border border-emerald-500/25 px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.28)]"
    >
      <div className="flex items-start gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5 text-emerald-400" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              Michigan Licensed TNC Operator
            </h2>
            <span className="text-xs font-semibold text-emerald-400">
              {tncStatus.status}
            </span>
          </div>
          <p className="text-xs text-slate-300 mt-1 leading-relaxed">
            {tncStatus.jurisdiction} &middot; PA 345 of 2016 &middot; Commercial Per-Trip Coverage &middot; {tncStatus.zeroToleranceBacPolicy} &middot; Zero Local Storage
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {speakText && (
          <button
            type="button"
            onClick={handleSpeakSummary}
            aria-label="Read Michigan TNC license summary aloud"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        )}
        <a
          href="/api/tnc/audit-log.csv"
          download
          onClick={() =>
            speakText?.('Exporting Michigan TNC compliance audit log as a CSV report.')
          }
          className="min-h-[44px] px-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 hover:text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Export Audit CSV</span>
        </a>
        <button
          type="button"
          onClick={onOpenModal}
          className="min-h-[44px] px-4 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 hover:text-emerald-200 text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Verify TNC Compliance</span>
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
