import React, { useEffect, useState } from 'react';
import {
  HeartHandshake,
  Shield,
  Award,
  CheckCircle2,
  Building2,
  FileCheck2,
} from 'lucide-react';

export interface CommunityGiveBackCategory {
  id: string;
  label: string;
  discountPercent: number;
  description: string;
}

export const COMMUNITY_DISCOUNT_OPTIONS: CommunityGiveBackCategory[] = [
  {
    id: 'senior_65_plus',
    label: 'Senior Citizens (65+)',
    discountPercent: 5,
    description: 'Honoring elders who built our families and neighborhoods.',
  },
  {
    id: 'military_veteran',
    label: 'Active Military & Veterans',
    discountPercent: 5,
    description: 'Honoring all U.S. Armed Forces members and veterans.',
  },
  {
    id: 'police_officer',
    label: 'Police Officers & Law Enforcement',
    discountPercent: 5,
    description: 'Honoring officers who protect lives and communities.',
  },
  {
    id: 'first_responder',
    label: 'Firefighters, EMTs & First Responders',
    discountPercent: 5,
    description: 'Honoring emergency medical and fire-rescue personnel.',
  },
  {
    id: 'municipal_employee',
    label: 'Municipal & Public Service Employees',
    discountPercent: 5,
    description: 'Honoring city, county, and state public servants.',
  },
  {
    id: 'educator_healthcare',
    label: 'Teachers, Nurses & Healthcare Workers',
    discountPercent: 5,
    description: 'Honoring educators and medical care providers.',
  },
  {
    id: 'community_nonprofit',
    label: 'Community & Nonprofit Care Workers',
    discountPercent: 5,
    description: 'Honoring community mentors and rehabilitation partners.',
  },
];

interface GiveBackApiSummary {
  totals: {
    totalDiscountedRides: number;
    totalRiderSavings: number;
    totalDonationAllocated: number;
    totalEntries: number;
  };
  taxCreditNotice: string;
}

interface CommunityGiveBackCardProps {
  selectedCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
  refreshTrigger?: number;
  speakText?: (text: string) => void;
}

export const CommunityGiveBackCard: React.FC<CommunityGiveBackCardProps> = ({
  selectedCategoryId,
  onSelectCategory,
  refreshTrigger = 0,
  speakText,
}) => {
  const [summary, setSummary] = useState<GiveBackApiSummary | null>(null);
  const [donating, setDonating] = useState<boolean>(false);
  const [donationReceipt, setDonationReceipt] = useState<string | null>(null);

  const loadSummary = () => {
    fetch('/api/community/giveback', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok && data.totals) {
          setSummary({
            totals: data.totals,
            taxCreditNotice: data.taxCreditNotice,
          });
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadSummary();
  }, [refreshTrigger]);

  const handleDirectDonation = async (amount: number) => {
    setDonating(true);
    setDonationReceipt(null);
    try {
      const res = await fetch('/api/community/giveback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'direct_donation',
          donationAmount: amount,
        }),
      });
      const data = await res.json();
      if (res.ok && data.record) {
        setDonationReceipt(data.message);
        loadSummary();
        speakText?.(
          `Thank you for giving back. ${amount} dollar donation logged for One Stop Rehabilitation Center.`
        );
      }
    } finally {
      setDonating(false);
    }
  };

  return (
    <section
      aria-label="5% Community and Service Give-Back Discount and One Stop Rehabilitation Center Donations"
      className="bg-gradient-to-br from-[#0b1324] via-[#0b1120] to-[#081a18] border border-emerald-500/35 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xl"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-mono font-bold uppercase tracking-wider">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>5% Community &amp; Service Give-Back</span>
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-cyan-300">
              <Building2 className="w-3.5 h-3.5" />
              <span>Beneficiary: One Stop Rehabilitation Center</span>
            </span>
          </div>

          <h2 className="text-lg sm:text-xl font-bold text-white leading-snug">
            We All Serve(d) to Protect Lives &amp; Communities — 5% Off Every Ride
          </h2>

          <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
            Because <strong className="text-white">STEARSafe</strong> and all its partners (
            <strong className="text-emerald-300">One Stop Rehabilitation Center</strong>,{' '}
            <strong className="text-cyan-300">T.E.A.R.S. Channel TV</strong> &amp;{' '}
            <strong className="text-amber-300">TEA Radio</strong>) believe in giving back, we
            discount <strong className="text-emerald-300">5%</strong> for Senior Citizens (65+),
            Active Military &amp; Veterans, Police Officers, Firefighters &amp; EMTs, Municipal
            Employees, Teachers, Nurses &amp; Community Care Workers. Drivers keep their full{' '}
            <strong className="text-white">85% (5.0★) / 80%</strong> share — our give-back
            allocates charitable donation credits directly to{' '}
            <strong className="text-emerald-300">One Stop Rehabilitation Center</strong>.
          </p>
        </div>

        {/* Live Impact Metrics */}
        <div className="grid grid-cols-2 gap-3 shrink-0 min-w-[240px]">
          <div className="p-3.5 rounded-2xl bg-neutral-950/90 border border-emerald-500/25">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-semibold">
              Give-Back Rides
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
              {summary ? summary.totals.totalDiscountedRides : 3}
            </div>
            <div className="text-[10px] text-neutral-400">5% service discount</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-neutral-950/90 border border-cyan-500/25">
            <div className="text-[11px] uppercase tracking-wider text-neutral-400 font-semibold">
              One Stop Rehab
            </div>
            <div className="text-xl font-bold font-mono tabular-nums text-cyan-300 mt-0.5">
              ${summary ? summary.totals.totalDonationAllocated.toFixed(2) : '4.34'}
            </div>
            <div className="text-[10px] text-neutral-400">Donation credits logged</div>
          </div>
        </div>
      </div>

      {/* Quick Honored Service Category Selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-400" />
            <span>Select Your Honored Service Group to Apply 5% Off Immediately:</span>
          </span>
          {selectedCategoryId !== 'none' && (
            <button
              type="button"
              onClick={() => onSelectCategory('none')}
              className="text-[11px] text-neutral-400 hover:text-white underline underline-offset-2 cursor-pointer"
            >
              Clear 5% Discount
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {COMMUNITY_DISCOUNT_OPTIONS.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  const next = active ? 'none' : cat.id;
                  onSelectCategory(next);
                  if (next !== 'none') {
                    speakText?.(
                      `Applied 5 percent ${cat.label} community give-back discount with charitable credit to One Stop Rehabilitation Center.`
                    );
                  }
                }}
                className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-start justify-between gap-2 ${
                  active
                    ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-md shadow-emerald-500/10'
                    : 'bg-neutral-950/80 border-white/10 text-neutral-300 hover:border-emerald-400/40 hover:text-white'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight">{cat.label}</div>
                  <div className="text-[10px] text-neutral-400 mt-0.5 line-clamp-2">
                    {cat.description}
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-bold px-1.5 py-0.5 rounded ${
                    active
                      ? 'bg-emerald-400 text-neutral-950'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  -5%
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Optional Direct Gift to One Stop Rehabilitation Center + IRS Tax Credit Compliance Notice */}
      <div className="pt-3 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-2 text-[11px] text-neutral-400 max-w-2xl leading-relaxed">
          <FileCheck2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong className="text-neutral-200">
              One Stop Rehabilitation Center Tax-Credit &amp; Donation Notice:
            </strong>{' '}
            {summary?.taxCreditNotice ||
              'Charitable donation allocations and eligible tax credits support One Stop Rehabilitation Center (subject to active IRS 501(c)(3) tax-exempt status and applicable federal/state tax rules; verify on IRS Tax Exempt Organization Search and consult a tax professional).'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="text-[11px] font-semibold text-neutral-300 flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-emerald-400" />
            <span>Add Gift to One Stop Rehab:</span>
          </span>
          {[1, 3, 5, 10].map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={donating}
              onClick={() => handleDirectDonation(amt)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-mono font-bold transition cursor-pointer disabled:opacity-50"
            >
              +${amt}
            </button>
          ))}
        </div>
      </div>

      {donationReceipt && (
        <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{donationReceipt}</span>
        </div>
      )}
    </section>
  );
};
