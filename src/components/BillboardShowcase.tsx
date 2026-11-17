import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Eye, 
  UserCheck, 
  Sparkles, 
  Maximize2, 
  X, 
  Tv, 
  Smartphone, 
  ExternalLink,
  ChevronRight,
  Info
} from 'lucide-react';

interface BillboardShowcaseProps {
  onOpenRegister: () => void;
  speakText: (text: string) => void;
}

export const BillboardShowcase: React.FC<BillboardShowcaseProps> = ({ onOpenRegister, speakText }) => {
  const [selectedTip, setSelectedTip] = useState<'drunk' | 'sleepy' | 'fraud' | 'handsfree' | null>(null);
  const [isFullscreenPhoto, setIsFullscreenPhoto] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'appealing' | 'classic'>('appealing');

  return (
    <div className="relative rounded-3xl overflow-hidden border border-cyan-500/30 bg-black/90 shadow-2xl group transition-all">
      
      {/* Top Banner Tagline */}
      <div className="px-4 py-2 bg-gradient-to-r from-neutral-950 via-[#0d1629] to-neutral-950 border-b border-white/10 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
          <span className="font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 via-blue-300 to-indigo-300">
            DETROIT METRO HIGHWAY BILLBOARD • WOODWARD CORRIDOR
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setViewMode(viewMode === 'appealing' ? 'classic' : 'appealing')}
            className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-neutral-300 transition-colors cursor-pointer"
          >
            {viewMode === 'appealing' ? 'Switch to Classic Banner' : 'View Appealing 8K Billboard'}
          </button>
          <button
            onClick={() => setIsFullscreenPhoto(true)}
            className="p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white transition-colors cursor-pointer"
            title="Expand Fullscreen Photo"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Billboard Photo Render */}
      <div className="relative w-full overflow-hidden bg-black flex items-center justify-center cursor-pointer" onClick={() => setIsFullscreenPhoto(true)}>
        <img 
          src={viewMode === 'appealing' ? '/billboard-appealing.jpg' : '/assets/aistudio/Billboard_for_STEARSafe__eb8def0e.png'}
          alt="STEARSafe Highway Billboard: Anti-Drunk Drivers, Anti-Sleepy Drivers, Zero Account Fraud Claims, Hands-Free App. STEARSafe: The Standard of Transaction Certainty. TEARS Channel: Locked In While You Wait. Join at STEARSAFE.COM" 
          className="w-full max-h-[220px] sm:max-h-[280px] md:max-h-[340px] object-cover sm:object-contain object-center transition-transform duration-300 group-hover:scale-[1.01]"
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/assets/aistudio/Billboard_for_STEARSafe__eb8def0e.png';
          }}
        />

        {/* Floating Slogan Overlays */}
        <div className="absolute bottom-2 left-2 right-2 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="bg-black/75 backdrop-blur-md px-3 py-1 rounded-xl border border-white/15 text-[11px] font-mono text-cyan-300">
            ★ STEARSafe: The Standard of Transaction Certainty
          </div>
          <div className="bg-black/75 backdrop-blur-md px-3 py-1 rounded-xl border border-amber-500/30 text-[11px] font-mono text-amber-300">
            📺 TEARS Channel: Locked In While You Wait
          </div>
        </div>
      </div>

      {/* Interactive 4 Core Pillars Strip */}
      <div className="p-3 bg-gradient-to-r from-[#070b16] via-[#0d1527] to-[#070b16] border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        
        <button
          onClick={() => {
            setSelectedTip(selectedTip === 'drunk' ? null : 'drunk');
            speakText("Anti-Drunk Driver Protocol: Continuous digital breathalyzer telemetry locks ignition and guarantees zero BAC before dispatch.");
          }}
          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'drunk' 
              ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-md' 
              : 'bg-neutral-900/60 border-white/5 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="font-bold block text-white text-[11px]">Anti-Drunk Drivers</span>
            <span className="text-[10px] text-emerald-400 font-mono">0.00% BAC Verified</span>
          </div>
        </button>

        <button
          onClick={() => {
            setSelectedTip(selectedTip === 'sleepy' ? null : 'sleepy');
            speakText("Anti-Sleepy Driver Protocol: In-cabin vigilance eye tracking prevents drowsy driving and micro-sleeps.");
          }}
          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'sleepy' 
              ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-md' 
              : 'bg-neutral-900/60 border-white/5 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
            <Eye className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="font-bold block text-white text-[11px]">Anti-Sleepy Drivers</span>
            <span className="text-[10px] text-cyan-400 font-mono">Eye-Tracking Alert</span>
          </div>
        </button>

        <button
          onClick={() => {
            setSelectedTip(selectedTip === 'fraud' ? null : 'fraud');
            speakText("Zero Account Fraud: Government ID and biometric face verification required for all adult passengers, and adults must add teens ages 13 to 17.");
          }}
          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'fraud' 
              ? 'bg-blue-500/20 border-blue-400 text-white shadow-md' 
              : 'bg-neutral-900/60 border-white/5 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="font-bold block text-white text-[11px]">Zero Account Fraud</span>
            <span className="text-[10px] text-blue-400 font-mono">ID & Face Verified</span>
          </div>
        </button>

        <button
          onClick={() => {
            setSelectedTip(selectedTip === 'handsfree' ? null : 'handsfree');
            speakText("Hands-Free Voice App: Dial, dispatch, and stream strictly hands-free with friendly 1.0x voice narrator. Join at STEARSAFE.COM.");
          }}
          className={`p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'handsfree' 
              ? 'bg-purple-500/20 border-purple-400 text-white shadow-md' 
              : 'bg-neutral-900/60 border-white/5 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="truncate">
            <span className="font-bold block text-white text-[11px]">Hands-Free App</span>
            <span className="text-[10px] text-purple-400 font-mono">STEARSAFE.COM</span>
          </div>
        </button>

      </div>

      {/* Expanded Interactive Detail Drawer */}
      {selectedTip && (
        <div className="p-4 bg-neutral-950/95 border-t border-cyan-500/20 text-xs text-neutral-300 flex items-start justify-between gap-3 animate-in fade-in">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              {selectedTip === 'drunk' && (
                <p>
                  <strong>Anti-Drunk Driver Protocol:</strong> STEARSafe drivers are checked using vehicle-integrated non-invasive breath sensors before every shift and high-volume dispatch. If alcohol presence is flagged, vehicle ignition is immobilized and trip dispatch is immediately cancelled.
                </p>
              )}
              {selectedTip === 'sleepy' && (
                <p>
                  <strong>Anti-Sleepy Vigilance System:</strong> STEARSafe uses real-time edge computer vision to monitor driver head movement, gaze direction, and eye-blink rate. If fatigue is detected, the driver is safely routed to rest and another certified driver is dispatched.
                </p>
              )}
              {selectedTip === 'fraud' && (
                <div className="space-y-1">
                  <p>
                    <strong>Zero Account Fraud Policy (Ages 18+ & Teen Sponsorship):</strong>
                    All riders age 18 and up must register with legal name, email, DOB, Government ID, and 3D facial biometrics. Teens ages 13–17 with cell phones must be registered and authorized by an adult parent/guardian with government ID.
                  </p>
                  <button
                    onClick={onOpenRegister}
                    className="mt-1 text-cyan-400 hover:underline font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Complete or Update Your Verified Registration &rarr;</span>
                  </button>
                </div>
              )}
              {selectedTip === 'handsfree' && (
                <p>
                  <strong>Hands-Free In-Cabin Mobility:</strong> Complete voice-driven safety, road alerts, and entertainment. Stream the 24/7 T.E.A.R.S. Channel TV and TEA Radio completely hands-free while in transit. Join at <strong>STEARSAFE.COM</strong>.
                </p>
              )}
            </div>
          </div>
          <button 
            onClick={() => setSelectedTip(null)}
            className="text-neutral-500 hover:text-white text-[11px] font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Fullscreen Photo Lightbox Modal */}
      {isFullscreenPhoto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-xl p-4 sm:p-8">
          <div className="relative max-w-6xl w-full max-h-[90vh] flex flex-col items-center justify-center">
            <button
              onClick={() => setIsFullscreenPhoto(false)}
              className="absolute -top-12 right-0 p-2.5 rounded-full bg-neutral-900 border border-white/20 text-white hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img 
              src={viewMode === 'appealing' ? '/billboard-appealing.jpg' : '/assets/aistudio/Billboard_for_STEARSafe__eb8def0e.png'}
              alt="STEARSafe Billboard Full View" 
              className="max-w-full max-h-[80vh] object-contain rounded-2xl shadow-2xl border border-white/10"
            />
            <div className="mt-4 text-center text-xs text-neutral-400 font-mono">
              STEARSafe™ • The Standard of Transaction Certainty • TEARS Channel: Locked In While You Wait
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
