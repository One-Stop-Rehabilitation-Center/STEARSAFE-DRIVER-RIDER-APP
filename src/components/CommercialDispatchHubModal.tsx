import React, { useState, useEffect, useCallback } from 'react';
import {
  X,
  Calculator,
  Truck,
  HeartPulse,
  ShieldCheck,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Award,
} from 'lucide-react';

interface CommercialDispatchHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  speakText: (text: string) => void;
}

interface DispatchJob {
  id: string;
  serviceType: 'escort_pilot' | 'medical_courier' | 'long_haul_freight';
  origin: string;
  destination: string;
  miles: number;
  baseMarketAmount: number;
  safetyStandardAmount: number;
  totalClientPrice: number;
  driverRatingTier: 'five_star' | 'standard';
  driverSharePct: number;
  driverPayout: number;
  platformFee: number;
  status: string;
  createdAt: string;
}

export const CommercialDispatchHubModal: React.FC<CommercialDispatchHubModalProps> = ({
  isOpen,
  onClose,
  speakText,
}) => {
  const [activeTab, setActiveTab] = useState<'tax' | 'escort' | 'medical' | 'freight' | 'franchise'>('tax');
  const [jobs, setJobs] = useState<DispatchJob[]>([]);
  const [driverTier, setDriverTier] = useState<'five_star' | 'standard'>('five_star');
  const [origin, setOrigin] = useState('Detroit, MI');
  const [destination, setDestination] = useState('Ann Arbor, MI');
  const [miles, setMiles] = useState<number>(200);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Tax Prep Intake state
  const [driverName, setDriverName] = useState('');
  const [driverEmail, setDriverEmail] = useState('');
  const [platforms, setPlatforms] = useState('STEARSafe + Uber / Lyft');
  const [estMiles, setEstMiles] = useState('18500');
  const [includeScheduleC, setIncludeScheduleC] = useState(true);

  // Franchise Territory Preview state
  const [territoryJobsPerMonth, setTerritoryJobsPerMonth] = useState(450);
  const [avgTicket, setAvgTicket] = useState(42);

  const loadJobs = useCallback(async () => {
    try {
      const res = await fetch('/api/dispatch/jobs');
      if (!res.ok) return;
      const data = await res.json();
      setJobs(data.jobs || []);
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadJobs();
    }
  }, [isOpen, loadJobs]);

  useEffect(() => {
    if (activeTab === 'escort') {
      setMiles(200);
      setOrigin('Detroit Heavy-Haul Yard, MI');
      setDestination('Grand Rapids, MI');
    } else if (activeTab === 'medical') {
      setMiles(15);
      setOrigin('Henry Ford Lab · Detroit, MI');
      setDestination('Midtown Specialty Pharmacy, MI');
    } else if (activeTab === 'freight') {
      setMiles(500);
      setOrigin('Detroit Logistics Hub, MI');
      setDestination('Chicago Intermodal Terminal, IL');
    }
  }, [activeTab]);

  if (!isOpen) return null;

  const computeQuote = (type: 'escort_pilot' | 'medical_courier' | 'long_haul_freight', dist: number) => {
    const safeDist = Math.max(1, Math.min(3000, Number(dist) || 1));
    let base = 0;
    if (type === 'escort_pilot') {
      base = safeDist * 2.5;
    } else if (type === 'medical_courier') {
      base = Math.max(25, 5 + safeDist * 1.75);
    } else {
      base = safeDist * 3.05;
    }
    const safetyStandard = Number((base * 0.08).toFixed(2));
    const total = Number((base + safetyStandard).toFixed(2));
    const sharePct = driverTier === 'five_star' ? 85 : 80;
    const driverPayout = Number((total * (sharePct / 100)).toFixed(2));
    const platformFee = Number((total - driverPayout).toFixed(2));
    return { base: Number(base.toFixed(2)), safetyStandard, total, sharePct, driverPayout, platformFee };
  };

  const activeServiceType: 'escort_pilot' | 'medical_courier' | 'long_haul_freight' =
    activeTab === 'medical'
      ? 'medical_courier'
      : activeTab === 'freight'
      ? 'long_haul_freight'
      : 'escort_pilot';

  const quote = computeQuote(activeServiceType, miles);

  const handleBookDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/dispatch/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceType: activeServiceType,
          origin,
          destination,
          miles,
          driverRatingTier: driverTier,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({
          type: 'ok',
          text: `Dispatch ${data.job.id} queued · Total $${data.job.totalClientPrice.toFixed(2)} (includes +8% STEARSafe Safety Standard) · Driver receives $${data.job.driverPayout.toFixed(2)} (${data.job.driverSharePct}%).`,
        });
        speakText(`Commercial dispatch queued. Driver share is ${data.job.driverSharePct} percent.`);
        await loadJobs();
      } else {
        setStatusMsg({ type: 'err', text: data.error || 'Could not queue dispatch job.' });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error queueing dispatch job.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitTaxPrep = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/dispatch/tax-prep-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          driverName,
          driverEmail,
          platforms,
          estimatedBusinessMiles: Number(estMiles) || 0,
          includeScheduleC,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMsg({
          type: 'ok',
          text: `Tax Prep Intake #${data.request.id} submitted (${data.request.estimatedFeeLabel}). Jeanell Land (IRS PTIN & EFIN) will follow up at ${driverEmail}.`,
        });
        speakText('Gig driver Schedule C tax prep intake submitted.');
        setDriverName('');
        setDriverEmail('');
      } else {
        setStatusMsg({ type: 'err', text: data.error || 'Please fill in your name and valid email.' });
      }
    } catch {
      setStatusMsg({ type: 'err', text: 'Network error submitting tax prep intake.' });
    } finally {
      setSubmitting(false);
    }
  };

  // Illustrative Franchise calculation (only after FDD & MI AG notice)
  const monthlyGross = territoryJobsPerMonth * avgTicket;
  const blendedPlatformFee = monthlyGross * 0.175; // blend of 15% (5★) and 20% (<5★)
  const operatorTerritoryShare = blendedPlatformFee * 0.5;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-5xl bg-neutral-950 border border-amber-500/35 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-950/60 via-neutral-900 to-neutral-950 border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Truck className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                STEARSafe Commercial Dispatch &amp; Gig-Driver Tax Hub
              </h2>
              <p className="text-xs text-neutral-400">
                +8% STEARSafe Safety Standard · 85% (5.0★) / 80% (Standard) Driver Share · Non-Passenger First Revenue
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Commercial Dispatch Hub"
            className="p-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 bg-neutral-900/60 border-b border-white/10 flex flex-wrap gap-2">
          {[
            { id: 'tax' as const, label: '1. Schedule C Tax Prep ($185+)', icon: Calculator },
            { id: 'escort' as const, label: '2. Escort / Pilot-Car', icon: ShieldCheck },
            { id: 'medical' as const, label: '3. Medical Courier', icon: HeartPulse },
            { id: 'freight' as const, label: '4. Long-Haul Freight', icon: Truck },
            { id: 'franchise' as const, label: '5. Franchise Preview', icon: Building2 },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setStatusMsg(null);
                }}
                className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-amber-400 text-neutral-950'
                    : 'bg-neutral-950 text-neutral-300 border border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {statusMsg && (
            <div
              role="status"
              className={`p-3.5 rounded-2xl border text-xs font-medium flex items-start gap-2.5 ${
                statusMsg.type === 'ok'
                  ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                  : 'bg-red-950/40 border-red-500/40 text-red-200'
              }`}
            >
              {statusMsg.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* TAB 1: GIG-DRIVER SCHEDULE C TAX PREP */}
          {activeTab === 'tax' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 p-4 rounded-2xl bg-neutral-900 border border-amber-500/30 space-y-3">
                <div className="text-sm font-bold text-amber-300">
                  Jan–Apr 2027 Tax Season · Prepared by a Licensed Operator Who Drives
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  Import your STEARSafe mileage &amp; earnings summary (or Uber/Lyft 1099-K/1099-NEC statements) directly into Schedule C preparation handled by founder Jeanell Land (active IRS PTIN &amp; EFIN).
                </p>
                <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Base Federal Form 1040</span>
                    <span className="font-mono font-bold text-white">$185</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-neutral-400">Gig-Driver Schedule C + Mileage Audit</span>
                    <span className="font-mono font-bold text-emerald-400">+$75</span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-white/10">
                    <span className="text-neutral-300 font-semibold">STEARSafe Verified Driver Bundle</span>
                    <span className="font-mono font-black text-amber-300">$260 Total</span>
                  </div>
                </div>
                <p className="text-[11px] text-neutral-400">
                  Zero passenger liability · Supports Detroit rideshare, delivery, escort, and courier drivers.
                </p>
              </div>

              <form onSubmit={handleSubmitTaxPrep} className="lg:col-span-7 p-4 rounded-2xl bg-neutral-900/70 border border-white/10 space-y-3">
                <div className="text-sm font-bold text-white">Request Schedule C Tax Prep Appointment</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Full Name</label>
                    <input
                      required
                      value={driverName}
                      onChange={(e) => setDriverName(e.target.value)}
                      placeholder="Your legal name"
                      className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Email Address</label>
                    <input
                      required
                      type="email"
                      value={driverEmail}
                      onChange={(e) => setDriverEmail(e.target.value)}
                      placeholder="driver@example.com"
                      className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Apps Driven In Tax Year</label>
                    <input
                      value={platforms}
                      onChange={(e) => setPlatforms(e.target.value)}
                      className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-neutral-400 block mb-1">Estimated Business Miles</label>
                    <input
                      type="number"
                      min={0}
                      max={300000}
                      value={estMiles}
                      onChange={(e) => setEstMiles(e.target.value)}
                      className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeScheduleC}
                    onChange={(e) => setIncludeScheduleC(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Include Gig-Driver Schedule C &amp; IRS Mileage Summary (+$75)</span>
                </label>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-black cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Reserve Jan–Apr 2027 Tax Prep Slot'}
                </button>
              </form>
            </div>
          )}

          {/* TABS 2, 3, 4: ESCORT, MEDICAL COURIER, LONG-HAUL FREIGHT */}
          {(activeTab === 'escort' || activeTab === 'medical' || activeTab === 'freight') && (
            <div className="space-y-5">
              {/* Compliance Banner per Trade */}
              <div className="p-3.5 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 text-xs text-neutral-300 leading-relaxed">
                {activeTab === 'escort' && (
                  <>
                    <strong className="text-cyan-300">MDOT Escort &amp; Pilot-Car Standard:</strong>{' '}
                    Market base $2.50/mi + <strong>8% STEARSafe Safety Standard ($2.70/mi)</strong>. Operators listed on MDOT carry their own commercial auto insurance.
                  </>
                )}
                {activeTab === 'medical' && (
                  <>
                    <strong className="text-emerald-300">Medical Courier Standard (Market-Aligned):</strong>{' '}
                    <strong>$5.00 base + $1.75/mi ($25.00 minimum)</strong> + <strong>8% STEARSafe Safety Standard</strong>. Chain-of-custody pickup/drop-off logged; a signed HIPAA Business Associate Agreement (BAA) is executed with each clinic/lab before carrying PHI records.
                  </>
                )}
                {activeTab === 'freight' && (
                  <>
                    <strong className="text-amber-300">Long-Haul Freight Dispatch:</strong>{' '}
                    Market base $3.05/mi + <strong>8% STEARSafe Safety Standard ($3.29/mi)</strong>. Carriers operate under their own active FMCSA authority; broker authority is verified prior to paid loads.
                  </>
                )}
              </div>

              <form onSubmit={handleBookDispatch} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
                  <div className="text-sm font-bold text-white">Route &amp; Operator Tier</div>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="text-neutral-400 block mb-1">Origin</label>
                      <input
                        required
                        value={origin}
                        onChange={(e) => setOrigin(e.target.value)}
                        className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-neutral-400 block mb-1">Destination</label>
                      <input
                        required
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                        className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-neutral-400 block mb-1">Distance (Miles)</label>
                      <input
                        required
                        type="number"
                        min={1}
                        max={2500}
                        value={miles}
                        onChange={(e) => setMiles(Number(e.target.value))}
                        className="w-full bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-neutral-400 block mb-1">Assigned Operator Rating Tier</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setDriverTier('five_star')}
                          className={`py-2 rounded-xl font-bold border cursor-pointer ${
                            driverTier === 'five_star'
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                              : 'bg-neutral-950 border-white/10 text-neutral-400'
                          }`}
                        >
                          5.0★ Operator (85% Share)
                        </button>
                        <button
                          type="button"
                          onClick={() => setDriverTier('standard')}
                          className={`py-2 rounded-xl font-bold border cursor-pointer ${
                            driverTier === 'standard'
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                              : 'bg-neutral-950 border-white/10 text-neutral-400'
                          }`}
                        >
                          Standard (&lt;5.0★ · 80%)
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Transparent +8% Safety Standard Breakdown */}
                <div className="lg:col-span-6 p-4 rounded-2xl bg-neutral-900 border border-emerald-500/30 flex flex-col justify-between space-y-4">
                  <div className="space-y-2.5 text-xs">
                    <div className="text-sm font-bold text-white flex items-center gap-2">
                      <Award className="w-4 h-4 text-emerald-400" />
                      <span>Upfront Pricing &amp; Driver Payout Breakdown</span>
                    </div>
                    <div className="flex justify-between text-neutral-300">
                      <span>Standard Market Base ({miles} mi)</span>
                      <span className="font-mono">${quote.base.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-cyan-300">
                      <span>+8% STEARSafe Safety &amp; Verification Standard</span>
                      <span className="font-mono">+${quote.safetyStandard.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-base font-black text-white pt-2 border-t border-white/10">
                      <span>Total Client Rate</span>
                      <span className="font-mono text-amber-300">${quote.total.toFixed(2)}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-1.5">
                      <div className="flex justify-between text-emerald-400 font-bold">
                        <span>Driver Payout ({quote.sharePct}% + 100% Tips)</span>
                        <span className="font-mono">${quote.driverPayout.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-neutral-400">
                        <span>STEARSAFE LLC Platform Fee ({100 - quote.sharePct}%)</span>
                        <span className="font-mono">${quote.platformFee.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[46px] py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-black cursor-pointer"
                  >
                    {submitting ? 'Queueing Dispatch...' : `Queue Commercial Dispatch · $${quote.total.toFixed(2)}`}
                  </button>
                </div>
              </form>

              {/* Recent Queued Commercial Dispatches */}
              {jobs.length > 0 && (
                <div className="bg-neutral-900/60 border border-white/10 rounded-2xl overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-white/10 text-xs font-bold text-white">
                    Recent Commercial Dispatch Board ({jobs.length})
                  </div>
                  <div className="divide-y divide-white/5 max-h-48 overflow-y-auto">
                    {jobs.map((job) => (
                      <div key={job.id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-mono text-cyan-300 font-bold">{job.id}</span>{' '}
                          <span className="text-white font-semibold">
                            {job.origin} → {job.destination} ({job.miles} mi)
                          </span>
                        </div>
                        <div className="font-mono text-[11px] flex items-center gap-3">
                          <span className="text-amber-300">Client ${job.totalClientPrice.toFixed(2)}</span>
                          <span className="text-emerald-400">
                            Driver ${job.driverPayout.toFixed(2)} ({job.driverSharePct}%)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: FRANCHISE TERRITORY PREVIEW */}
          {activeTab === 'franchise' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-500/40 text-xs text-neutral-200 leading-relaxed flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300">Michigan Franchise Compliance Notice:</strong> This calculator is an educational preview only. No STEARSafe franchise territory is offered or sold until our franchise attorney finalizes the Federal Trade Commission Franchise Disclosure Document (FDD) and STEARSAFE LLC files the required annual Michigan Attorney General franchise notice.
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-4 text-xs">
                  <div className="text-sm font-bold text-white flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-cyan-400" />
                    <span>Illustrative Territory Assumptions</span>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-neutral-400">Monthly Completed Jobs in Territory</span>
                      <span className="font-mono font-bold text-white">{territoryJobsPerMonth} jobs</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={3000}
                      step={50}
                      value={territoryJobsPerMonth}
                      onChange={(e) => setTerritoryJobsPerMonth(Number(e.target.value))}
                      className="w-full accent-cyan-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span className="text-neutral-400">Average Blended Job Fare (+8% Standard)</span>
                      <span className="font-mono font-bold text-white">${avgTicket}</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={250}
                      step={2}
                      value={avgTicket}
                      onChange={(e) => setAvgTicket(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-900 border border-cyan-500/30 space-y-2.5 text-xs">
                  <div className="text-sm font-bold text-white">Illustrative Monthly Territory Split</div>
                  <div className="flex justify-between text-neutral-300">
                    <span>Gross Territory Volume</span>
                    <span className="font-mono font-bold text-white">${monthlyGross.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-neutral-300">
                    <span>Blended Platform Fee (15% 5★ / 20% Std)</span>
                    <span className="font-mono text-cyan-300">${Math.round(blendedPlatformFee).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-emerald-400 pt-2 border-t border-white/10">
                    <span>Illustrative Local Operator 50% Fee Share</span>
                    <span className="font-mono">${Math.round(operatorTerritoryShare).toLocaleString()}/mo</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 pt-1">
                    Illustrative math only — not an earnings claim or financial guarantee. Actual territory splits are governed by the future FDD &amp; signed franchise agreement.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
