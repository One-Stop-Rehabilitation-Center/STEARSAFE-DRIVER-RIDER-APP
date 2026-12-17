import React, { useState } from 'react';
import { DollarSign, X, Lock, Unlock, TrendingUp, BarChart3, ShieldCheck, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';

interface FinancialProjectionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FinancialProjectionsModal: React.FC<FinancialProjectionsModalProps> = ({ isOpen, onClose }) => {
  const [pinInput, setPinInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUnlock = () => {
    const trimmed = pinInput.trim().toUpperCase();
    if (trimmed === 'DETROIT-2026' || trimmed === '130B' || trimmed === '7777') {
      setIsUnlocked(true);
      setError(null);
    } else {
      setError('Invalid Executive PIN. Investor access is restricted. (Test PIN: DETROIT-2026)');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-[#090d18] border border-emerald-500/30 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-emerald-500/20 via-teal-500/10 to-transparent border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white tracking-wide">10-Year Financial Model & $130B Valuation</h2>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-bold tracking-wider uppercase">
                  CONFIDENTIAL
                </span>
              </div>
              <p className="text-xs text-neutral-400">Executive & Investor Strategic Growth Projections (#1010)</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 space-y-6 overflow-y-auto">
          {!isUnlocked ? (
            <div className="max-w-md mx-auto py-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-white">Executive Clearance Required</h3>
              <p className="text-xs text-neutral-400">
                10-Year financial models, unit economics, and capital allocation schedules are protected under NDA.
              </p>

              {error && (
                <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-xl text-red-300 text-xs flex items-center gap-2 text-left">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
                  <span>{error}</span>
                </div>
              )}

              <div className="pt-2">
                <input
                  type="password"
                  placeholder="Enter Investor PIN (e.g. DETROIT-2026)"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-900 border border-white/20 rounded-xl text-sm font-mono text-center text-white placeholder-neutral-500 focus:outline-none focus:border-emerald-400 mb-3"
                />
                <button
                  onClick={handleUnlock}
                  className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-neutral-950 font-black text-sm rounded-xl shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  <span>Authenticate & View Model</span>
                </button>
                <span className="text-[10px] text-neutral-500 block mt-2">Default Executive PIN: <strong>DETROIT-2026</strong></span>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top Highlights Banner */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Year 10 Enterprise Value', val: '$130.4 Billion', color: 'text-emerald-400' },
                  { label: 'Annual Gross Bookings', val: '$41.8 Billion', color: 'text-cyan-400' },
                  { label: 'Cumulative Community Royalty', val: '$12.2 Billion', color: 'text-amber-400' },
                  { label: 'Autonomous Fleet Efficiency', val: '74.2% Margin', color: 'text-purple-400' }
                ].map((stat, i) => (
                  <div key={i} className="p-4 bg-neutral-900/60 border border-white/10 rounded-2xl">
                    <div className="text-[11px] text-neutral-400">{stat.label}</div>
                    <div className={`text-lg font-black mt-1 ${stat.color}`}>{stat.val}</div>
                  </div>
                ))}
              </div>

              {/* 10-Year Growth Table */}
              <div className="overflow-x-auto border border-white/10 rounded-2xl bg-neutral-900/40">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-900/80 text-neutral-400 border-b border-white/10 font-mono text-[11px]">
                    <tr>
                      <th className="p-3">Timeline</th>
                      <th className="p-3">Annual Rides (M)</th>
                      <th className="p-3">Gross Revenue</th>
                      <th className="p-3">Net EBITDA</th>
                      <th className="p-3">Implied Valuation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono text-neutral-300">
                    <tr>
                      <td className="p-3 font-bold text-white">Year 1 (2026)</td>
                      <td className="p-3">4.2 M</td>
                      <td className="p-3">$92.4 M</td>
                      <td className="p-3">$18.5 M</td>
                      <td className="p-3 text-emerald-400">$650 M</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold text-white">Year 3 (2028)</td>
                      <td className="p-3">28.0 M</td>
                      <td className="p-3">$640.0 M</td>
                      <td className="p-3">$160.0 M</td>
                      <td className="p-3 text-emerald-400">$4.8 B</td>
                    </tr>
                    <tr>
                      <td className="p-3 font-bold text-white">Year 5 (2030)</td>
                      <td className="p-3">110.0 M</td>
                      <td className="p-3">$2.85 B</td>
                      <td className="p-3">$855.0 M</td>
                      <td className="p-3 text-emerald-400">$19.5 B</td>
                    </tr>
                    <tr className="bg-emerald-950/20">
                      <td className="p-3 font-black text-emerald-300">Year 10 (2035)</td>
                      <td className="p-3 font-black text-white">1,420 M</td>
                      <td className="p-3 font-black text-white">$41.8 B</td>
                      <td className="p-3 font-black text-white">$14.6 B</td>
                      <td className="p-3 font-black text-emerald-300">$130.4 B</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Strategic Pillars */}
              <div className="p-4 bg-emerald-950/30 border border-emerald-500/30 rounded-2xl space-y-2 text-xs text-neutral-300">
                <div className="font-bold text-emerald-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Key Valuation Drivers & IP Moat:</span>
                </div>
                <ul className="list-disc list-inside space-y-1 text-neutral-300 pl-2">
                  <li><strong>Patent-Pending Acoustic SOS & Hands-Free HUD:</strong> Exclusive driver safety algorithms.</li>
                  <li><strong>Autonomous Robotaxi Fleet Integration:</strong> 5G V2X low-latency teleoperation.</li>
                  <li><strong>70/30 Community Media Royalty Model:</strong> Captive passenger in-vehicle screens.</li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
