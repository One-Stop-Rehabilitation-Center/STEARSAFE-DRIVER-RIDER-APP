import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Lock, MapPin, Send } from 'lucide-react';
import { call } from './api';
import { mapsLink } from './location';

interface SharedVehicle {
  id: string;
  nickname: string;
  make: string;
  model: string;
  year: number | null;
  plate: string;
  stolen: boolean;
  policeReportNumber?: string | null;
  locked: boolean;
  allowLock: boolean;
  lockNoticeAtMs: number | null;
  loanStatus?: 'current' | 'late_60' | 'repo_order' | null;
  theftLocationConsent?: boolean;
}

const LOAN_LABEL = { current: 'Current', late_60: '60+ days late', repo_order: 'Repossession order' } as const;

interface LocEvent {
  atMs: number;
  lat: number;
  lng: number;
  type: 'start' | 'park';
}

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const btn = 'min-h-[44px] px-3 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50';

const Row: React.FC<{ v: SharedVehicle; orgType: string; reload: () => void }> = ({ v, orgType, reload }) => {
  const [view, setView] = useState<{ location: { live?: { lat: number; lng: number; atMs: number } | null; last: LocEvent | null; lastStart: LocEvent | null } | null; note: string } | null>(null);
  const [loan, setLoan] = useState<'current' | 'late_60' | 'repo_order'>(v.loanStatus ?? 'current');
  const [ref, setRef] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  return (
    <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2 text-sm">
      <div className="font-bold">{[v.year, v.make, v.model].filter(Boolean).join(' ') || v.nickname} · {v.plate}</div>
      <div className="text-xs text-neutral-400">
        {v.stolen ? <span className="text-red-300 font-bold">Reported stolen{v.policeReportNumber ? ` · police report ${v.policeReportNumber}` : ''}</span> : 'Not reported stolen'} · {v.locked ? 'starter locked' : 'starter unlocked'}
        {orgType === 'lender' && ` · loan: ${LOAN_LABEL[v.loanStatus ?? 'current']}`}
      </div>
      <button onClick={() => act('view', async () => setView(await call(`/api/v1/partner/vehicles/${v.id}`, undefined, 'GET')))} disabled={!!busy} className={`${btn} bg-neutral-800 w-full`}>
        {busy === 'view' ? <Loader2 className="w-4 h-4 animate-spin" /> : <MapPin className="w-4 h-4" />} View location (the owner is notified)
      </button>
      {view?.location?.live && (
        <a className="block text-red-300 underline" href={mapsLink(view.location.live.lat, view.location.live.lng)} target="_blank" rel="noopener noreferrer">
          Live: {when(view.location.live.atMs)}
        </a>
      )}
      {view && (
        view.location?.last ? (
          <a className="block text-cyan-300 underline" href={mapsLink(view.location.last.lat, view.location.last.lng)} target="_blank" rel="noopener noreferrer">
            Last known: {when(view.location.last.atMs)} ({view.location.last.type === 'park' ? 'parked' : 'started'})
          </a>
        ) : (
          <p className="text-xs text-neutral-400">{view.note || 'No location recorded yet.'}</p>
        )
      )}
      {orgType === 'lender' && v.allowLock && (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => act('notice', async () => { await call(`/api/v1/partner/vehicles/${v.id}/lock-notice`); setMsg('Notice sent. A lock is possible after 48 hours, only while the vehicle is parked.'); reload(); })} disabled={!!busy} className={`${btn} bg-neutral-800`}>
            <Send className="w-4 h-4" /> Send lock notice
          </button>
          <button onClick={() => act('lock', async () => { await call(`/api/v1/partner/vehicles/${v.id}/lock`); setMsg('Lock queued. It applies only while the vehicle is parked.'); reload(); })} disabled={!!busy || v.locked} className={`${btn} bg-amber-500 text-neutral-950`}>
            <Lock className="w-4 h-4" /> Lock starter
          </button>
        </div>
      )}
      {orgType === 'lender' && (
        <div className="space-y-2 p-2 rounded-xl bg-neutral-900">
          <div className="text-xs font-semibold">Loan status</div>
          <p className="text-xs text-neutral-400">Location stays private while the loan is current. It opens at 60+ days late or with a repossession order. The owner is told of every change.</p>
          <select className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm" value={loan} onChange={(e) => setLoan(e.target.value as typeof loan)} aria-label="Loan status">
            {(Object.keys(LOAN_LABEL) as (keyof typeof LOAN_LABEL)[]).map((k) => <option key={k} value={k}>{LOAN_LABEL[k]}</option>)}
          </select>
          {loan === 'repo_order' && <input className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm" placeholder="Order or case number" value={ref} onChange={(e) => setRef(e.target.value)} />}
          <button onClick={() => act('loan', async () => { await call(`/api/v1/partner/vehicles/${v.id}/loan-status`, { status: loan, reference: ref }); setMsg('Loan status saved. The owner was told.'); reload(); })} disabled={!!busy || loan === (v.loanStatus ?? 'current') || (loan === 'repo_order' && !ref)} className={`${btn} bg-neutral-800 w-full`}>
            Save loan status
          </button>
        </div>
      )}
      {v.lockNoticeAtMs && <p className="text-xs text-neutral-400">Lock notice sent {when(v.lockNoticeAtMs)}.</p>}
      {msg && <p className="text-xs text-amber-200" role="status">{msg}</p>}
    </div>
  );
};

/** Portal for approved insurers, lenders and agencies: only vehicles whose owners chose to share. */
export const PartnerScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [data, setData] = useState<{ org: { name: string; type: string }; vehicles: SharedVehicle[] } | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    call<{ org: { name: string; type: string }; vehicles: SharedVehicle[] }>('/api/v1/partner/vehicles', undefined, 'GET')
      .then(setData)
      .catch((e) => setErr((e as Error).message));
  }, []);
  useEffect(load, [load]);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black">Partner portal{data ? `: ${data.org.name}` : ''}</h2>
      <p className="text-sm text-neutral-400">You see only vehicles whose owners shared them with you. Every location view is logged and shown to the owner.</p>
      {err && <p className="text-sm text-amber-300">{err}</p>}
      {!data && !err && <Loader2 className="w-6 h-6 animate-spin" />}
      {data?.vehicles.length === 0 && <p className="text-sm text-neutral-400">No vehicles are shared with you yet.</p>}
      {data?.vehicles.map((v) => <Row key={v.id} v={v} orgType={data.org.type} reload={load} />)}
    </div>
  );
};
