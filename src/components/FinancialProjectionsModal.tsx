import React from 'react';
import {
  X,
  TrendingUp,
  ShieldCheck,
  DollarSign,
  Briefcase,
  Award,
  Car,
  Truck,
  Calculator,
  Info,
  CheckCircle2,
} from 'lucide-react';

interface FinancialProjectionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const THREE_YEAR_DETROIT_MODEL = [
  {
    year: 'Year 1 (2027 Pilot)',
    focus: 'No-Passenger First Revenue + Detroit Pilot',
    activeDrivers: '35 – 60',
    grossVolume: '$1.42M',
    platformRevenue: '$348K',
    highlights: 'Gig-Driver Schedule C Tax Prep (Jan–Apr), MDOT Escort Dispatch, Medical Courier, Initial Detroit Rides',
  },
  {
    year: 'Year 2 (2028 Metro Detroit)',
    focus: 'Full Metro Detroit TNC + Fleet Pilot',
    activeDrivers: '180 – 260',
    grossVolume: '$6.85M',
    platformRevenue: '$1.39M',
    highlights: 'Michigan TNC Passenger Scaling (+8% Safety Standard), Commercial Medical/Freight Accounts, Vehicle Guard BT Pilots',
  },
  {
    year: 'Year 3 (2029 Michigan & Regional)',
    focus: 'Multi-City Michigan + FDD Franchise Launch',
    activeDrivers: '550 – 750',
    grossVolume: '$21.40M',
    platformRevenue: '$4.28M',
    highlights: 'Detroit, Ann Arbor, Grand Rapids, Lansing Territories (post-FDD), Fleet Safety SaaS & Insurer Consent Pilots',
  },
];

const FIRST_REVENUE_STREAMS = [
  {
    stream: '1. Gig-Driver Schedule C Tax Prep (Jan–Apr 2027)',
    pricing: '$185 base 1040 + Schedule C add-on',
    margin: '100% service fee (Founder holds active IRS PTIN & EFIN)',
    readiness: 'Zero passenger liability · Immediate Q1 2027 cash flow',
  },
  {
    stream: '2. Escort & Pilot-Car Dispatch',
    pricing: '$2.50/mi market base + 8% Safety Standard ($2.70/mi)',
    margin: '15% platform fee (5.0★) / 20% fee (standard) · ~$81–$108 per 200-mi job',
    readiness: 'MDOT-listed operators carry their own commercial insurance',
  },
  {
    stream: '3. Medical Courier Routes',
    pricing: '$5 base + $1.75/mi ($25 min) + 8% Safety Standard',
    margin: '15% (5.0★) / 20% (standard) · ~$5.40–$6.75 per 15-mi run',
    readiness: 'Market-aligned sedan courier pricing · HIPAA BAA signed per clinic',
  },
  {
    stream: '4. Long-Haul Freight Dispatch',
    pricing: '$3.05/mi base + 8% Safety Standard ($3.29/mi)',
    margin: '15% (5.0★) / 20% (standard) · ~$247–$329 per 500-mi load',
    readiness: 'Carriers maintain active FMCSA operating authority',
  },
  {
    stream: '5. Passenger Rideshare (Detroit TNC Pilot)',
    pricing: 'Market fare + 8% STEARSafe Safety Standard',
    margin: '85% driver payout (5.0★) · 80% driver payout (all others) + 100% tips',
    readiness: 'Launches after final $1,000,000 Michigan TNC insurance quote leaves net profit',
  },
];

export const FinancialProjectionsModal: React.FC<FinancialProjectionsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-neutral-950 border border-cyan-500/30 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-cyan-950/60 via-neutral-900 to-neutral-950 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  STEARSAFE LLC · 3-Year Bottom-Up Detroit Model
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Illustrative Projections Only
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                +8% STEARSafe Safety Standard · 85% (5.0★) / 80% (Standard) Driver Share · Patent Pending (U.S. App. No. 19/767,352)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Detroit Financial Model"
            className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {/* Mandatory Honesty Banner */}
          <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/30 flex items-start gap-3">
            <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-xs text-neutral-300 leading-relaxed">
              <strong className="text-amber-300">Illustrative Bottom-Up Detroit Planning Model:</strong> Figures below are operational assumptions built from driver count, weekly jobs, card processing (2.9% + 30¢), and Michigan TNC commercial insurance requirements. They are planning targets to test in market—not financial guarantees or investment advice.
            </p>
          </div>

          {/* Core Pricing & Payout Pillars */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-cyan-950/25 border border-cyan-500/30 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-cyan-300">
                <ShieldCheck className="w-4 h-4" />
                <span>+8% STEARSafe Safety Standard</span>
              </div>
              <div className="text-2xl font-black text-white">+8.0% Fare Standard</div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Applied transparently above standard platform rates to fund on-device voice safety checks, verified driver IDs, Michigan TNC compliance, and higher driver payouts.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-950/25 border border-emerald-500/30 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Award className="w-4 h-4" />
                <span>5.0★ Rated Safety-Verified Drivers</span>
              </div>
              <div className="text-2xl font-black text-white">85% Share + 100% Tips</div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Drivers maintaining a verified 5.0★ safety &amp; rider rating keep 85% of every completed fare (15% platform fee) plus 100% of rider tips via Stripe Connect.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <DollarSign className="w-4 h-4" />
                <span>All Other Verified Drivers (&lt; 5.0★)</span>
              </div>
              <div className="text-2xl font-black text-white">80% Share + 100% Tips</div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Every verified driver starts at 80% share (20% platform fee) plus 100% of tips—with a clear, earned path to 85% through consistent 5.0★ safety performance.
              </p>
            </div>
          </div>

          {/* 3-Year Bottom-Up Detroit Pilot Table */}
          <div className="bg-neutral-900/70 border border-white/10 rounded-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Car className="w-4 h-4 text-cyan-400" />
                <span>3-Year Bottom-Up Detroit Expansion Scenarios (Illustrative)</span>
              </h3>
              <span className="text-[11px] font-mono text-neutral-400">
                Detroit Pilot → Metro Detroit → Michigan Territories
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-950/90 text-[11px] font-mono text-neutral-400 border-b border-white/10">
                    <th className="py-3 px-4">Phase</th>
                    <th className="py-3 px-4">Active Operators</th>
                    <th className="py-3 px-4">Est. Gross Volume</th>
                    <th className="py-3 px-4">Est. Platform Revenue</th>
                    <th className="py-3 px-4">Operational Drivers</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-xs">
                  {THREE_YEAR_DETROIT_MODEL.map((row) => (
                    <tr key={row.year} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-bold text-white">{row.year}</div>
                        <div className="text-[11px] text-cyan-300">{row.focus}</div>
                      </td>
                      <td className="py-3 px-4 font-mono text-neutral-200">{row.activeDrivers}</td>
                      <td className="py-3 px-4 font-mono text-neutral-200">{row.grossVolume}</td>
                      <td className="py-3 px-4 font-mono font-bold text-emerald-400">{row.platformRevenue}</td>
                      <td className="py-3 px-4 text-neutral-300 max-w-xs">{row.highlights}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Honest First-Revenue Sequencing */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-emerald-400" />
              <span>Sequenced Revenue Streams (Non-Passenger First → Passenger Rides)</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FIRST_REVENUE_STREAMS.map((item) => (
                <div
                  key={item.stream}
                  className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 space-y-1.5"
                >
                  <div className="text-xs font-bold text-white flex items-center gap-2">
                    {item.stream.includes('Tax') ? (
                      <Calculator className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : item.stream.includes('Freight') || item.stream.includes('Escort') ? (
                      <Truck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    )}
                    <span>{item.stream}</span>
                  </div>
                  <div className="text-xs text-cyan-300 font-semibold">{item.pricing}</div>
                  <div className="text-[11px] text-emerald-300">{item.margin}</div>
                  <div className="text-[11px] text-neutral-400">{item.readiness}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Patent & Compliance Footer */}
          <div className="p-4 rounded-2xl bg-neutral-900/50 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-neutral-400">
            <div>
              <span className="font-semibold text-white">IP &amp; Licensing Status:</span>{' '}
              Patent Pending (U.S. App. No. 19/767,352 · Driver Safety &amp; Stationary-Only Restart Lock) &amp; TEARSafe Provisional 64/146,142. Michigan Licensed TNC Operator (STEARSAFE LLC, Detroit, MI).
            </div>
            <div className="font-mono text-[11px] text-neutral-500 shrink-0">
              Franchise offers begin only after FDD &amp; MI AG filing.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
