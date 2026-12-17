// Rider rewards card: level from rides in the last 12 months, progress to the next level, perks.
import React, { useEffect, useState } from 'react';
import { call } from './api';
import type { Tier } from '../../shared/rewards/tiers';

type Info = { rides: number; tier: Tier; next: { tier: Tier; ridesToGo: number } | null; translatorDaysLeft: number };
const COLORS: Record<string, string> = { bronze: 'text-amber-600', silver: 'text-neutral-200', gold: 'text-yellow-300', platinum: 'text-cyan-200', diamond: 'text-sky-300' };

export const RewardsCard: React.FC = () => {
  const [info, setInfo] = useState<Info | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => call<Info>('/api/v1/rewards', undefined, 'GET').then(setInfo).catch(() => setInfo(null));
  useEffect(() => { void load(); }, []);
  if (!info?.tier) return null; // nothing to show if the answer is missing or unexpected
  const pct = info.next ? Math.round(((info.rides - info.tier.minRides) / (info.next.tier.minRides - info.tier.minRides)) * 100) : 100;
  return (
    <section aria-label="My rewards" className="rounded-2xl bg-neutral-900 border border-white/10 p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="font-bold">My rewards</h3>
        <span className={`text-lg font-black ${COLORS[info.tier.key]}`}>{info.tier.label}</span>
      </div>
      <p className="text-sm text-neutral-300">{info.rides} ride{info.rides === 1 ? '' : 's'} in the last 12 months{info.next ? ` · ${info.next.ridesToGo} more to ${info.next.tier.label}` : ' · top level'}</p>
      <div className="h-2 rounded-full bg-neutral-800 overflow-hidden"><div className="h-full bg-cyan-500" style={{ width: `${pct}%` }} /></div>
      <ul className="text-sm text-neutral-300 list-disc pl-5">{(info.tier.perks ?? []).map((p) => <li key={p}>{p}</li>)}</ul>
      {info.next && <p className="text-xs text-neutral-400">Next at {info.next.tier.label}: {(info.next.tier.perks ?? []).join(', ')}.</p>}
      {info.translatorDaysLeft > 0 && (
        <button
          onClick={async () => {
            try { await call('/api/v1/rewards/translator-day', {}); setMsg('Your free translator day pass is on for the next 24 hours.'); void load(); }
            catch (e) { setMsg((e as Error).message); }
          }}
          className="w-full min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold"
        >
          Use a free translator day pass ({info.translatorDaysLeft} left this month)
        </button>
      )}
      {msg && <p role="status" className="text-sm text-cyan-200">{msg}</p>}
      <p className="text-xs text-neutral-500">We never sell your information, and rewards never change your safety checks or driver.</p>
    </section>
  );
};
