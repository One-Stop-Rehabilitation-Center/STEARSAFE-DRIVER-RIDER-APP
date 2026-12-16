import React, { useState } from 'react';
import {
  ShieldCheck,
  Mic,
  UserCheck,
  Sparkles,
  Maximize2,
  X,
  Info,
} from 'lucide-react';

interface BillboardShowcaseProps {
  onOpenRegister: () => void;
  speakText: (text: string) => void;
}

export const BillboardShowcase: React.FC<BillboardShowcaseProps> = ({
  onOpenRegister,
  speakText,
}) => {
  const [selectedTip, setSelectedTip] = useState<
    'sobriety' | 'voice_check' | 'identity' | 'handsfree' | null
  >(null);
  const [isFullscreenPhoto, setIsFullscreenPhoto] = useState<boolean>(false);

  return (
    <div className="relative rounded-3xl overflow-hidden border border-cyan-500/30 bg-[#070b16] shadow-2xl group transition-all">
      {/* Top Showcase Header (Classic Banner Removed) */}
      <div className="px-4 py-2.5 bg-[#0b1120] border-b border-white/10 flex items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="font-extrabold tracking-wider text-cyan-300 uppercase">
            STEARSafe™ Detroit Metro Mobility
          </span>
          <span className="text-neutral-600" aria-hidden="true">
            &middot;
          </span>
          <span className="text-neutral-400 truncate">
            STEARSAFE LLC &middot; State of Michigan Licensed TNC &middot; Zero Ad Trackers
          </span>
        </div>
        <button
          type="button"
          onClick={() => setIsFullscreenPhoto(true)}
          className="min-h-[36px] min-w-[36px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-neutral-300 hover:text-white transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          title="Expand Billboard View"
          aria-label="Expand STEARSafe Billboard Photo"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-[11px] font-semibold">Expand</span>
        </button>
      </div>

      {/* Modern 8K Showcase Photo */}
      <div
        className="relative w-full overflow-hidden bg-[#04070f] flex items-center justify-center cursor-pointer"
        onClick={() => setIsFullscreenPhoto(true)}
      >
        <img
          src="/billboard-appealing.jpg"
          alt="STEARSafe Michigan Licensed TNC Mobility: 0.00% BAC Zero-Tolerance, On-Device Voice Safety Check, Optional Stripe Identity Verification, and Hands-Free Safety at app.stearsafe.com"
          className="w-full max-h-[220px] sm:max-h-[280px] md:max-h-[340px] object-cover sm:object-contain object-center transition-transform duration-300 group-hover:scale-[1.01]"
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/billboard-stearsafe.png';
          }}
        />

        {/* Clean Bottom Trust Strip */}
        <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="bg-black/80 backdrop-blur-md px-3 py-1 rounded-xl border border-white/15 text-[11px] font-medium text-cyan-200">
            STEARSafe &middot; Safe Rides, 4-Digit Pickup PIN &amp; Zero Data Sales
          </div>
          <div className="bg-black/80 backdrop-blur-md px-3 py-1 rounded-xl border border-emerald-500/30 text-[11px] font-medium text-emerald-300">
            app.stearsafe.com &middot; com.tearschannel.stearsafe
          </div>
        </div>
      </div>

      {/* Interactive 4 Core All-State Compliant Safety Pillars */}
      <div className="p-3 bg-[#070b16] border-t border-white/10 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            setSelectedTip(selectedTip === 'sobriety' ? null : 'sobriety');
            speakText(
              'Zero-Tolerance 0.00 percent BAC Policy: Michigan licensed TNC sobriety enforcement and Safe Way Home support that never stops a moving vehicle.'
            );
          }}
          className={`min-h-[56px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'sobriety'
              ? 'bg-emerald-500/20 border-emerald-400 text-white'
              : 'bg-neutral-900/60 border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-bold block text-white text-[11px] truncate">
              0.00% BAC Policy
            </span>
            <span className="text-[10px] text-emerald-400 font-mono block truncate">
              Safe Way Home
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedTip(selectedTip === 'voice_check' ? null : 'voice_check');
            speakText(
              'On-Device Voice Safety Check: Analyzes eight non-biometric acoustic indicators on your phone and deletes audio immediately, paired with mandatory two-hour rest breaks.'
            );
          }}
          className={`min-h-[56px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'voice_check'
              ? 'bg-cyan-500/20 border-cyan-400 text-white'
              : 'bg-neutral-900/60 border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0">
            <Mic className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-bold block text-white text-[11px] truncate">
              Voice Safety Check
            </span>
            <span className="text-[10px] text-cyan-400 font-mono block truncate">
              8 Numbers · No Audio
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedTip(selectedTip === 'identity' ? null : 'identity');
            speakText(
              'Privacy-First Identity & Pickup PIN: Optional Stripe Identity verification with zero stored face images or measurements, plus a 4-digit pickup PIN for every ride.'
            );
          }}
          className={`min-h-[56px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'identity'
              ? 'bg-blue-500/20 border-blue-400 text-white'
              : 'bg-neutral-900/60 border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
            <UserCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-bold block text-white text-[11px] truncate">
              Stripe ID &amp; 4-Digit PIN
            </span>
            <span className="text-[10px] text-blue-400 font-mono block truncate">
              Zero Biometric Store
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedTip(selectedTip === 'handsfree' ? null : 'handsfree');
            speakText(
              'Hands-Free Mobility & Ride Check-Ins: Voice-guided dispatch, 5-minute and 20-minute ride check-ins, Silent SOS, and zero advertising trackers.'
            );
          }}
          className={`min-h-[56px] p-2.5 rounded-2xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
            selectedTip === 'handsfree'
              ? 'bg-purple-500/20 border-purple-400 text-white'
              : 'bg-neutral-900/60 border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="font-bold block text-white text-[11px] truncate">
              Hands-Free &amp; Check-Ins
            </span>
            <span className="text-[10px] text-purple-400 font-mono block truncate">
              Zero Data Sales
            </span>
          </div>
        </button>
      </div>

      {/* Expanded Interactive Detail Drawer */}
      {selectedTip && (
        <div className="p-4 bg-neutral-950/95 border-t border-cyan-500/20 text-xs text-neutral-300 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              {selectedTip === 'sobriety' && (
                <p>
                  <strong>0.00% BAC Zero-Tolerance &amp; Safe Way Home:</strong>{' '}
                  STEARSAFE LLC enforces strict 0.00% BAC compliance under Michigan PA 345 of 2016 with immediate dispatch suspension on impairment reports and Safe Way Home assistance (contact pickup, safe ride, or 911). STEARSafe never immobilizes or stops a moving vehicle.
                </p>
              )}
              {selectedTip === 'voice_check' && (
                <p>
                  <strong>On-Device Voice Safety Check (BIPA &amp; All-State Compliant):</strong>{' '}
                  Driver voice checks are analyzed strictly on the phone and the recording is deleted immediately. Only 8 non-biometric acoustic indicators (such as pitch steadiness and pauses) and a pass/fail result are recorded for 31 days—paired with mandatory 2-hour rest breaks and 90-minute stretch reminders.
                </p>
              )}
              {selectedTip === 'identity' && (
                <div className="space-y-1">
                  <p>
                    <strong>Optional Stripe Identity &amp; COPPA-Compliant Ages Policy:</strong>{' '}
                    Adults 18+ may verify optionally through Stripe Identity—STEARSafe receives only verified status, age band, document type, and expiry date, and never stores face images or face measurements. Teens 13–17 ride only on a parent/guardian-managed profile, and children under 13 ride only with an adult and required car seat.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    className="mt-1 text-cyan-400 hover:underline font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Manage Verified Account &amp; Teen Sponsorship &rarr;</span>
                  </button>
                </div>
              )}
              {selectedTip === 'handsfree' && (
                <p>
                  <strong>Hands-Free Safety &amp; Zero-Sale Promise:</strong>{' '}
                  Enjoy voice-guided dispatch, 4-digit pickup PINs, 5-minute / 20-minute safety check-ins, Silent SOS with on-device emergency contacts, and zero advertising trackers. STEARSAFE LLC never sells, rents, or trades your personal information.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedTip(null)}
            className="text-neutral-400 hover:text-white text-[11px] font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Fullscreen Photo Lightbox Modal */}
      {isFullscreenPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="STEARSafe Billboard Fullscreen View"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-xl p-4 sm:p-8"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsFullscreenPhoto(false);
          }}
        >
          <div className="relative max-w-6xl w-full max-h-[90vh] flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={() => setIsFullscreenPhoto(false)}
              aria-label="Close Fullscreen Billboard"
              className="min-h-[44px] min-w-[44px] mb-3 self-end rounded-xl bg-neutral-900 border border-white/20 text-white hover:bg-neutral-800 transition-colors cursor-pointer flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src="/billboard-appealing.jpg"
              alt="STEARSafe Billboard Full View"
              className="max-w-full max-h-[78vh] object-contain rounded-2xl shadow-2xl border border-white/10"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/billboard-stearsafe.png';
              }}
            />
            <div className="mt-4 text-center text-xs text-neutral-400">
              STEARSAFE LLC &middot; Michigan Licensed TNC Operator &middot; app.stearsafe.com
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
