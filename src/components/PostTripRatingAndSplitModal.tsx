import React, { useState } from 'react';
import {
  X,
  Star,
  Heart,
  Users,
  CheckCircle2,
  ShieldCheck,
  DollarSign,
  Copy,
  Check,
} from 'lucide-react';

import { DriverSafetyBadge } from './DriverSafetyBadge';
import { formatDriverPublicName } from '../utils/driverPrivacyIdentity';

interface PostTripRatingAndSplitModalProps {
  isOpen: boolean;
  onClose: () => void;
  tripFare?: number;
  driverName?: string;
  driverState?: string;
  driverZipLast3?: string;
  communityDiscountLabel?: string;
  communityDiscountAmount?: number;
  tripLabel?: string;
  onSubmitted?: (summary: {
    rating: number;
    tipAmount: number;
    splitCount: number;
    driverSharePercent: number;
  }) => void;
}

const TIP_PRESETS = [0, 3, 5, 10];
const COMPLIMENT_TAGS = [
  'Safe & Smooth Driving',
  'Respected Health Mask Choice',
  'Clean Quiet Cabin',
  'Verified Pre-Shift Voice Check',
  'On-Time Pickup',
];

export const PostTripRatingAndSplitModal: React.FC<PostTripRatingAndSplitModalProps> = ({
  isOpen,
  onClose,
  tripFare = 24.5,
  driverName = 'Jeanell L.',
  driverState = 'MI',
  driverZipLast3 = '201',
  communityDiscountLabel,
  communityDiscountAmount = 0,
  tripLabel = 'Detroit Safety-Standard Trip (+8% Safety Standard Included)',
  onSubmitted,
}) => {
  const [rating, setRating] = useState<number>(5);
  const [tipAmount, setTipAmount] = useState<number>(5);
  const [customTip, setCustomTip] = useState<string>('');
  const [splitCount, setSplitCount] = useState<number>(1);
  const [selectedTags, setSelectedTags] = useState<string[]>(['Safe & Smooth Driving']);
  const [feedbackNote, setFeedbackNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedReceipt, setSubmittedReceipt] = useState<{
    rating: number;
    tipAmount: number;
    driverSharePercent: number;
    driverPayoutTotal: number;
    perRiderTotal: number;
  } | null>(null);
  const [copiedSplit, setCopiedSplit] = useState(false);

  if (!isOpen) return null;

  const effectiveTip = customTip.trim() !== '' ? Math.max(0, Math.min(500, Number(customTip) || 0)) : tipAmount;
  const driverSharePercent = rating === 5 ? 85 : 80;
  const platformFeePercent = 100 - driverSharePercent;
  const driverFareEarnings = +(tripFare * (driverSharePercent / 100)).toFixed(2);
  const driverTotalPayout = +(driverFareEarnings + effectiveTip).toFixed(2);
  const grandTotal = +(tripFare + effectiveTip).toFixed(2);
  const perRiderShare = +(grandTotal / splitCount).toFixed(2);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleCopySplitSummary = () => {
    const text = `STEARSafe Split Fare: $${grandTotal.toFixed(2)} total (Fare $${tripFare.toFixed(2)} + $${effectiveTip.toFixed(2)} 100% Driver Tip) split ${splitCount} ways = $${perRiderShare.toFixed(2)} per rider.`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedSplit(true);
    setTimeout(() => setCopiedSplit(false), 2000);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/trips/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          tipAmount: effectiveTip,
          fareAmount: tripFare,
          splitCount,
          compliments: selectedTags,
          note: feedbackNote.trim(),
        }),
      });
      const data = await res.json();
      const sharePct = data.driverSharePercent ?? driverSharePercent;
      const payoutTotal = data.driverPayoutTotal ?? driverTotalPayout;
      setSubmittedReceipt({
        rating,
        tipAmount: effectiveTip,
        driverSharePercent: sharePct,
        driverPayoutTotal: payoutTotal,
        perRiderTotal: perRiderShare,
      });
      onSubmitted?.({
        rating,
        tipAmount: effectiveTip,
        splitCount,
        driverSharePercent: sharePct,
      });
    } catch {
      setSubmittedReceipt({
        rating,
        tipAmount: effectiveTip,
        driverSharePercent,
        driverPayoutTotal: driverTotalPayout,
        perRiderTotal: perRiderShare,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Post-Trip Rating, 100% Driver Tip, and Split Fare"
    >
      <div className="relative w-full max-w-xl bg-slate-950 border border-amber-400/30 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-amber-950/60 via-slate-900 to-slate-950 border-b border-amber-400/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <Star className="w-5 h-5 fill-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Rate Trip, 100% Tip &amp; Split Fare
              </h2>
              <p className="text-xs text-amber-200/80">{tripLabel}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Close Post-Trip Rating Modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {submittedReceipt ? (
            <div className="space-y-4 text-center py-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-black text-white">Thank You for Riding STEARSafe</h3>
              <p className="text-xs text-slate-300 max-w-md mx-auto">
                Your {submittedReceipt.rating}.0★ rating and ${submittedReceipt.tipAmount.toFixed(2)} tip (100% to {formatDriverPublicName(driverName)}) have been recorded.
              </p>
              <div className="grid grid-cols-2 gap-3 text-left bg-slate-900 p-4 rounded-2xl border border-slate-800 text-xs">
                <div>
                  <div className="text-slate-400">Driver Fare Tier</div>
                  <div className="text-emerald-400 font-black text-base">
                    {submittedReceipt.driverSharePercent}% Driver Share
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Total Driver Payout</div>
                  <div className="text-white font-black text-base">
                    ${submittedReceipt.driverPayoutTotal.toFixed(2)}
                  </div>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-800 flex items-center justify-between">
                  <span className="text-slate-400">Per-Rider Split ({splitCount} {splitCount === 1 ? 'rider' : 'riders'})</span>
                  <span className="font-black text-amber-300 text-sm">
                    ${submittedReceipt.perRiderTotal.toFixed(2)} each
                  </span>
                </div>
                {communityDiscountLabel && communityDiscountAmount > 0 && (
                  <div className="col-span-2 pt-2 border-t border-slate-800 text-[11px] text-emerald-300">
                    5% {communityDiscountLabel} Give-Back (-${communityDiscountAmount.toFixed(2)}) · ${communityDiscountAmount.toFixed(2)} charitable credit logged for One Stop Rehabilitation Center.
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Star Rating + 85% / 80% Tier Notice */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-center space-y-2.5">
                <div className="text-xs font-bold text-slate-300 flex flex-wrap items-center justify-center gap-1.5">
                  <span>How was your trip with</span>
                  <DriverSafetyBadge
                    driverName={driverName}
                    stateCode={driverState}
                    zipLast3={driverZipLast3}
                  />
                  <span>?</span>
                </div>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1.5 rounded-xl hover:bg-slate-800 transition"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-8 h-8 transition ${
                          star <= rating
                            ? 'text-amber-400 fill-amber-400 scale-105'
                            : 'text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold border ${
                    rating === 5
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {rating === 5
                    ? '5.0★ Unlocks 85% Driver Share (15% STEARSafe Fee)'
                    : `${rating}.0★ Standard Tier: 80% Driver Share (20% STEARSafe Fee)`}
                </div>
              </div>

              {/* Compliment Chips */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Safety &amp; Cabin Highlights
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {COMPLIMENT_TAGS.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                            : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 100% Driver Tip */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Heart className="w-4 h-4 text-rose-400" />
                    Add a 100% Driver Tip
                  </span>
                  <span className="text-[10px] font-bold text-emerald-400">
                    0% platform cut on tips
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {TIP_PRESETS.map((amt) => {
                    const selected = customTip.trim() === '' && tipAmount === amt;
                    return (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => {
                          setCustomTip('');
                          setTipAmount(amt);
                        }}
                        className={`py-2 rounded-xl text-xs font-black border transition ${
                          selected
                            ? 'bg-amber-400 text-slate-950 border-amber-300'
                            : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {amt === 0 ? 'No Tip' : `$${amt}`}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <DollarSign className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="number"
                      min="0"
                      max="500"
                      step="0.5"
                      placeholder="Custom tip amount"
                      value={customTip}
                      onChange={(e) => setCustomTip(e.target.value)}
                      className="w-full rounded-xl bg-slate-950 border border-slate-700 pl-8 pr-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* Split Fare Calculator */}
              <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-sky-400" />
                    Split Fare Evenly
                  </span>
                  <button
                    type="button"
                    onClick={handleCopySplitSummary}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-300 hover:text-sky-200"
                  >
                    {copiedSplit ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedSplit ? 'Copied Split' : 'Copy Split Summary'}
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setSplitCount(count)}
                      className={`py-2 rounded-xl text-xs font-bold border transition ${
                        splitCount === count
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-950 text-slate-300 border-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {count === 1 ? 'Just Me' : `${count} Riders`}
                    </button>
                  ))}
                </div>
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1">
                  <div className="flex justify-between text-slate-400">
                    <span>Upfront Safety-Standard Fare (+8% included)</span>
                    <span className="text-slate-200 font-semibold">${tripFare.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>Driver Payout ({driverSharePercent}% fare + 100% tip)</span>
                    <span className="text-emerald-400 font-bold">${driverTotalPayout.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 text-[11px]">
                    <span>STEARSafe Safety Platform Fee ({platformFeePercent}%)</span>
                    <span>${(tripFare - driverFareEarnings).toFixed(2)}</span>
                  </div>
                  <div className="pt-1.5 mt-1.5 border-t border-slate-800 flex justify-between font-black text-white">
                    <span>
                      {splitCount === 1 ? 'Total Charged' : `Per-Rider Share (${splitCount} ways)`}
                    </span>
                    <span className="text-amber-300">${perRiderShare.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              {/* Optional Note */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Optional Private Note for Driver / Safety Team
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={feedbackNote}
                  onChange={(e) => setFeedbackNote(e.target.value)}
                  placeholder="Share appreciation or note any cabin comfort preference…"
                  className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white outline-none focus:border-amber-400 resize-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs transition disabled:opacity-50"
              >
                {submitting
                  ? 'Saving Rating & Tip…'
                  : `Submit ${rating}.0★ Rating & $${effectiveTip.toFixed(2)} Tip`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
