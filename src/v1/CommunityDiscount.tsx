// Settings: community discount, on the rider's word (rules: shared/trip/communityDiscount.ts).
import React, { useState } from 'react';
import { call } from './api';
import { COMMUNITY_DISCOUNT, DISCOUNT_GROUPS } from '../../shared/trip/communityDiscount';

export const CommunityDiscountSettings: React.FC<{ on: boolean }> = ({ on: initial }) => {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    try {
      const r = await call<{ on: boolean }>('/api/v1/account/community-discount', { on: !on });
      setOn(r.on);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Community discount" className="rounded-xl bg-neutral-900 p-4 space-y-2 text-sm">
      <p className="font-semibold">Community discount: {COMMUNITY_DISCOUNT.pct}% off rides</p>
      <p className="text-xs text-neutral-400">Thank you for what you do, and for riding with us. If you’re in any of these groups, turn this on. We take your word for it, and we never ask or save which group.</p>
      <ul className="text-xs text-neutral-300 list-disc pl-4 space-y-0.5">{DISCOUNT_GROUPS.map((g) => <li key={g}>{g}</li>)}</ul>
      <label className="flex items-center justify-between gap-3 min-h-[44px]">
        <span className="font-semibold">I’m in one of these groups</span>
        <input type="checkbox" checked={on} disabled={busy} onChange={flip} aria-label="Community discount" className="w-5 h-5 accent-cyan-500" />
      </label>
      <p className="text-[11px] text-neutral-500">
        {COMMUNITY_DISCOUNT.pct}% off the ride fare (not insurance or extras), up to ${(COMMUNITY_DISCOUNT.maxCentsPerRide / 100).toFixed(2)} a ride and {COMMUNITY_DISCOUNT.maxRidesPerMonth} rides a month. Not for company-paid rides. Your driver is paid in full. STEARSafe may end the discount for misuse.
      </p>
    </section>
  );
};
