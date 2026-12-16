import React, { useState } from 'react';
import { 
  X, 
  ExternalLink, 
  Smartphone, 
  Car, 
  Tv, 
  Radio, 
  Share2, 
  Heart, 
  FileText, 
  ShieldAlert, 
  Lock, 
  Landmark, 
  TrendingUp, 
  Zap, 
  HardHat, 
  UserCheck, 
  Fingerprint, 
  GraduationCap,
  Sparkles,
  Search,
  CheckCircle2
} from 'lucide-react';

interface AppSuiteSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectApp: (appId: string) => void;
}

export interface AppItem {
  id: string;
  code: string;
  name: string;
  subtitle: string;
  desc: string;
  category: 'mobility' | 'media' | 'safety' | 'health' | 'finance' | 'enterprise';
  icon: React.ElementType;
  color: string;
  actionLabel: string;
  bundleId: string;
}

export const ALL_APPS: AppItem[] = [
  {
    id: 'APP-01',
    code: 'APP-01 HUD',
    name: 'STEARSafe Hands-Free Driver HUD',
    subtitle: 'Flagship Google Play Live App #1001',
    desc: 'Patent Pending (U.S. App. No. 19/767,352) voice-controlled driver cockpit, on-device voice safety check, +8% Safety Standard pricing, and 85% (5★) / 80% driver share.',
    category: 'mobility',
    icon: Car,
    color: 'from-cyan-500 to-blue-600',
    actionLabel: 'Launch Driver HUD',
    bundleId: 'com.tearschannel.stearsafe'
  },
  {
    id: 'APP-02',
    code: 'APP-02 TV',
    name: 'T.E.A.R.S. Channel 24/7 Live TV',
    subtitle: 'Roku, Fire TV, Apple TV & Web (#1002)',
    desc: '24/7 Live OTT Television broadcast with creator PPV and 70/30 community royalty distribution.',
    category: 'media',
    icon: Tv,
    color: 'from-amber-500 to-orange-600',
    actionLabel: 'Watch Live Stream',
    bundleId: 'com.tearschannel.tv'
  },
  {
    id: 'APP-03',
    code: 'APP-03 RADIO',
    name: 'TEA Radio Digital Broadcast Network',
    subtitle: '24/7 Online Radio Stream & Mobile App (#1003)',
    desc: '24/7 online Detroit radio network streaming Detroit indie soul, community talk shows, and live traffic safety updates.',
    category: 'media',
    icon: Radio,
    color: 'from-orange-500 to-red-600',
    actionLabel: 'Listen Live',
    bundleId: 'com.tearschannel.radio'
  },
  {
    id: 'APP-04',
    code: 'APP-04 SOCIAL',
    name: 'TEARSafe Social Platform',
    subtitle: 'Community Incident Network (#1004)',
    desc: 'Verified neighborhood incident alerts, community ride shares, and driver safety threads.',
    category: 'safety',
    icon: Share2,
    color: 'from-blue-500 to-indigo-600',
    actionLabel: 'Open Social Feed',
    bundleId: 'com.tearschannel.social'
  },
  {
    id: 'APP-05',
    code: 'APP-05 REHAB',
    name: 'One Stop Rehabilitation Center 501(c)(3)',
    subtitle: 'Healthcare, NEMT & Telehealth (#1005)',
    desc: 'Wheelchair-accessible non-emergency medical transportation, Medicaid billing, and recovery counseling.',
    category: 'health',
    icon: Heart,
    color: 'from-teal-500 to-emerald-600',
    actionLabel: 'Open NEMT Portal',
    bundleId: 'org.onestoprehab.nemt'
  },
  {
    id: 'APP-06',
    code: 'APP-06 TAX',
    name: 'Tax Auto-Ledger & 1099 Deduction Hub',
    subtitle: 'Schedule C Tax Optimization (#1006)',
    desc: 'Automated mileage tracking ($0.67/mile IRS standard rate), fuel deduction ledger, and quarterly tax exports.',
    category: 'finance',
    icon: FileText,
    color: 'from-emerald-500 to-teal-600',
    actionLabel: 'Open Tax Ledger',
    bundleId: 'com.stearsafe.taxledger'
  },
  {
    id: 'APP-07',
    code: 'APP-07 SOS',
    name: 'STEARSafe Acoustic SOS Beacon',
    subtitle: 'Emergency 911 Dispatch (#1007)',
    desc: 'Hands-free voice distress trigger ("HELP STEARSAFE"), automated GPS coordinate broadcast, and dashcam upload.',
    category: 'safety',
    icon: ShieldAlert,
    color: 'from-red-500 to-rose-600',
    actionLabel: 'Launch SOS Portal',
    bundleId: 'com.stearsafe.sos'
  },
  {
    id: 'APP-08',
    code: 'APP-08 IP',
    name: 'Patent Vault & Intellectual Property Lock',
    subtitle: 'USPTO Patent Docket & Evidence Vault (#1008)',
    desc: 'Verified claims documentation, prior art registry, and licensing protection for STEARSafe systems.',
    category: 'enterprise',
    icon: Lock,
    color: 'from-yellow-500 to-amber-600',
    actionLabel: 'View Patents',
    bundleId: 'com.stearsafe.patentvault'
  },
  {
    id: 'APP-09',
    code: 'APP-09 DEED',
    name: 'Real Estate Deed Lock & Title Registry',
    subtitle: 'Wayne County Title Lock (#1009)',
    desc: 'Tamper-evident real estate deed verification, property lien alert monitors, and land equity registry.',
    category: 'finance',
    icon: Landmark,
    color: 'from-amber-600 to-yellow-700',
    actionLabel: 'Open Title Lock',
    bundleId: 'com.stearsafe.deedlock'
  },
  {
    id: 'APP-10',
    code: 'APP-10 MODEL',
    name: '10-Year Projections & $130B Valuation',
    subtitle: 'Executive PIN-Protected Financial Model (#1010)',
    desc: 'Comprehensive 10-year EBITDA schedules, unit economics, and enterprise growth milestones.',
    category: 'finance',
    icon: TrendingUp,
    color: 'from-emerald-600 to-green-700',
    actionLabel: 'Enter Investor PIN',
    bundleId: 'com.stearsafe.projections'
  },
  {
    id: 'APP-11',
    code: 'APP-11 FLEET',
    name: 'EV Fleet & Charging Dispatch',
    subtitle: 'High-Voltage Logistics (#1011)',
    desc: 'State-of-charge battery monitors, DC fast charging station reservations, and EV fleet balancing.',
    category: 'mobility',
    icon: Zap,
    color: 'from-cyan-600 to-teal-700',
    actionLabel: 'Open EV Dispatch',
    bundleId: 'com.stearsafe.evfleet'
  },
  {
    id: 'APP-12',
    code: 'APP-12 P2P',
    name: 'P2P Contractor & Labor Exchange',
    subtitle: 'On-Demand Skilled Services (#1012)',
    desc: 'Escrow-backed dispatch for mechanics, roadside assistance, and home renovation technicians.',
    category: 'enterprise',
    icon: HardHat,
    color: 'from-indigo-600 to-purple-700',
    actionLabel: 'Open Contractor Hub',
    bundleId: 'com.stearsafe.contractors'
  },
  {
    id: 'APP-13',
    code: 'APP-13 SAFE',
    name: 'Juvenile Safe Escort Transit',
    subtitle: 'Verified School Transit (#1013)',
    desc: 'Fingerprinted driver escorts, live child arrival geofence alerts, and two-way parent audio monitoring.',
    category: 'safety',
    icon: UserCheck,
    color: 'from-sky-500 to-blue-600',
    actionLabel: 'Open Safe Escort',
    bundleId: 'com.stearsafe.juvenile'
  },
  {
    id: 'APP-14',
    code: 'APP-14 BIO',
    name: 'Biometric Driver Verification Engine',
    subtitle: 'Facial & Voice Authenticator (#1014)',
    desc: 'Anti-spoof liveness detection, real-time driver identity verification, and fatigue monitoring.',
    category: 'safety',
    icon: Fingerprint,
    color: 'from-purple-600 to-pink-600',
    actionLabel: 'Verify Biometrics',
    bundleId: 'com.stearsafe.biometrics'
  },
  {
    id: 'APP-15',
    code: 'APP-15 ACAD',
    name: 'Driver Academy & Community Hub',
    subtitle: 'Detroit Commercial Certifications (#1015)',
    desc: 'Chauffeur license prep, CPR/first aid credentials, customer de-escalation, and financial literacy.',
    category: 'enterprise',
    icon: GraduationCap,
    color: 'from-amber-500 to-yellow-600',
    actionLabel: 'Open Academy',
    bundleId: 'com.stearsafe.academy'
  }
];

export const AppSuiteSelectorModal: React.FC<AppSuiteSelectorModalProps> = ({ isOpen, onClose, onSelectApp }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  if (!isOpen) return null;

  const filteredApps = ALL_APPS.filter(app => {
    const matchesSearch = app.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          app.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          app.desc.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = selectedCategory === 'all' || app.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl bg-[#090d18] border border-cyan-500/30 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-cyan-950/40 via-neutral-900 to-neutral-900 border-b border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-white tracking-wide">My Apps Suite (15 Connected Portals)</h2>
                <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px] font-mono font-bold">
                  v2026.4
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Specialized standalone applications, media streams, and institutional portals
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-neutral-900/80 hover:bg-neutral-800 text-neutral-400 hover:text-white transition-colors cursor-pointer self-end sm:self-auto"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 bg-neutral-950/70 border-b border-white/5 flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search 15 apps (e.g. TV, Tax, SOS)..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-neutral-900 border border-white/10 rounded-xl text-xs text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-400 font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 no-scrollbar">
            {[
              { id: 'all', label: 'All 15 Apps' },
              { id: 'mobility', label: '🚗 Mobility' },
              { id: 'media', label: '📺 Media & TV' },
              { id: 'safety', label: '🛡️ Safety & SOS' },
              { id: 'health', label: '🏥 Healthcare' },
              { id: 'finance', label: '💼 Finance & Tax' }
            ].map(cat => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedCategory === cat.id
                    ? 'bg-cyan-500 text-neutral-950 font-bold'
                    : 'bg-neutral-900 text-neutral-400 hover:text-white border border-white/5'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Apps Grid */}
        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredApps.map(app => {
            const Icon = app.icon;
            return (
              <div
                key={app.id}
                className="p-4 rounded-2xl bg-neutral-900/60 border border-white/10 hover:border-cyan-500/40 transition-all flex flex-col justify-between group shadow-sm hover:shadow-cyan-500/10"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${app.color} flex items-center justify-center text-white shrink-0 shadow-md`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-[10px] font-mono text-cyan-400 font-bold block">{app.code}</span>
                        <h4 className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors leading-tight">
                          {app.name}
                        </h4>
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] text-amber-400/90 font-medium mt-1">{app.subtitle}</div>
                  <p className="text-[11px] text-neutral-400 mt-2 line-clamp-2 leading-relaxed">
                    {app.desc}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[10px] font-mono text-neutral-500 truncate max-w-[140px]">{app.bundleId}</span>
                  <button
                    onClick={() => {
                      onSelectApp(app.id);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-xl bg-neutral-800 hover:bg-cyan-500 hover:text-neutral-950 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <span>{app.actionLabel}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
