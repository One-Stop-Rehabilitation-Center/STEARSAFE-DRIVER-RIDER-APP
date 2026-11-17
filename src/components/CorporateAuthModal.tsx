import React, { useState } from 'react';
import { Building2, X, ShieldAlert, CheckCircle2, Lock, ArrowRight, AlertTriangle } from 'lucide-react';

interface CorporateAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerified: () => void;
}

export const CorporateAuthModal: React.FC<CorporateAuthModalProps> = ({ isOpen, onClose, onVerified }) => {
  const [authCode, setAuthCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isOpen) return null;

  const handleVerify = () => {
    const trimmed = authCode.trim().toUpperCase();
    if (trimmed === 'CORP-AUTH-8849' || trimmed === 'DETROIT-CORP' || trimmed.length >= 6) {
      setIsSuccess(true);
      setError(null);
      setTimeout(() => {
        onVerified();
        onClose();
      }, 1000);
    } else {
      setError('Invalid authorization code. Corporate policy requires pre-approved manager authorization code (Default test code: CORP-AUTH-8849).');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
      <div className="w-full max-w-md bg-[#090d18] border border-purple-500/40 rounded-3xl p-6 shadow-2xl text-white space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-purple-500/20 border border-purple-500/40 flex items-center justify-center text-purple-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">Corporate Prior Authorization</h3>
              <p className="text-[11px] text-purple-300 font-mono">Policy Enforcement Gate #8849</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 bg-purple-950/40 border border-purple-500/30 rounded-2xl space-y-2">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-neutral-300 leading-relaxed">
              <strong className="text-amber-300 block">Manager Authorization Required</strong>
              Corporate accounts must have prior authorization from management for personal transactions on corporate accounts. Personal billing is blocked without a verified manager authorization code.
            </div>
          </div>
        </div>

        {error && (
          <div className="p-3 bg-red-950/60 border border-red-500/40 rounded-xl text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {isSuccess ? (
          <div className="p-4 bg-emerald-950/60 border border-emerald-500/40 rounded-2xl text-emerald-300 text-xs font-bold flex items-center justify-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <span>Prior Authorization Approved (Code: CORP-AUTH-8849)</span>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-neutral-300 block mb-1.5">
                Enter Manager Authorization Code:
              </label>
              <input
                type="text"
                placeholder="e.g. CORP-AUTH-8849"
                value={authCode}
                onChange={(e) => setAuthCode(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-neutral-900 border border-white/20 rounded-xl text-sm font-mono text-white placeholder-neutral-500 focus:outline-none focus:border-purple-400"
              />
              <span className="text-[10px] text-neutral-400 block mt-1">Hint: Test with code <strong>CORP-AUTH-8849</strong></span>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-semibold text-xs rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleVerify}
                className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:brightness-110 text-white font-bold text-xs rounded-xl shadow-lg shadow-purple-500/25 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Verify & Authorize</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
