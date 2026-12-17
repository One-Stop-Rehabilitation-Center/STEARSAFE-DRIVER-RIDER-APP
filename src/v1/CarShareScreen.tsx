// STEARSafe Vehicle Sharing: rent a vehicle to drive for STEARSafe, or earn from your own.
// Restored from the earlier Vehicle Rental Exchange, on real data and Michigan's car sharing law (2024 PA 223).
import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Car, Loader2, CheckCircle2, ShieldCheck } from 'lucide-react';
import { call } from './api';
import { money } from './types';
import { bookingMoney, MAX_WEEKS } from '../../shared/carshare/rules';

interface Config {
  enabled: boolean;
  feePercent: number;
  consentVersion: string;
  disclosures: string[];
  needsPersonalPolicy: boolean;
  lienNotice: string;
  recallRules: string[];
  supportPhone: string;
}
interface Listing {
  id: string;
  title: string;
  weeklyCents: number;
  area: string;
  notes: string;
  status: string;
  hasGuard: boolean;
  ownerFirstName: string;
  vehicleId?: string;
}
interface Booking {
  id: string;
  title: string;
  area: string;
  weeks: number;
  startMs: number;
  endMs: number;
  totalCents: number;
  feeCents: number;
  ownerCents: number;
  status: string;
  renterFirstName: string;
  ownerFirstName: string;
  checkoutUrl?: string;
  payout: string | null;
}
interface Vehicle {
  id: string;
  nickname: string;
  make: string;
  model: string;
  year: number | null;
}

const STATUS: Record<string, string> = {
  requested: 'Waiting for the owner',
  awaiting_payment: 'Approved, waiting for payment',
  active: 'Rental active',
  returned: 'Returned',
  declined: 'Declined',
  cancelled: 'Cancelled',
};
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const input = 'mt-1 w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none text-sm';

export const CarShareLauncher: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button onClick={onOpen} className="w-full p-4 rounded-2xl bg-neutral-900 border border-white/10 flex items-center gap-3 text-left min-h-[64px]">
    <span className="w-11 h-11 rounded-xl bg-emerald-500 text-neutral-950 flex items-center justify-center shrink-0">
      <Car className="w-5 h-5" />
    </span>
    <span className="min-w-0">
      <span className="block font-black">Vehicle Sharing</span>
      <span className="block text-xs text-neutral-300">Rent a car to drive for STEARSafe, or earn from a vehicle that sits idle.</span>
    </span>
  </button>
);

const Disclosures: React.FC<{ cfg: Config; agree: boolean; setAgree: (v: boolean) => void }> = ({ cfg, agree, setAgree }) => (
  <div className="space-y-2">
    <details className="p-3 rounded-xl bg-neutral-950 border border-white/10 text-xs text-neutral-300">
      <summary className="font-semibold text-sm text-white cursor-pointer">Car sharing terms (Michigan law requires these)</summary>
      <ol className="list-decimal pl-5 mt-2 space-y-1">
        {cfg.disclosures.map((d) => <li key={d}>{d}</li>)}
      </ol>
    </details>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="w-4 h-4 mt-0.5 accent-cyan-500" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
      <span>I have read and accept the car sharing terms.</span>
    </label>
  </div>
);

export const CarShareScreen: React.FC<{ onBack: () => void; isDriver: boolean }> = ({ onBack, isDriver }) => {
  const [tab, setTab] = useState<'rent' | 'share'>(isDriver ? 'rent' : 'share');
  const [cfg, setCfg] = useState<Config | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [mine, setMine] = useState<{ listings: Listing[]; asOwner: Booking[]; asRenter: Booking[] }>({ listings: [], asOwner: [], asRenter: [] });
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, l, m] = await Promise.all([
        call<Config>('/api/v1/carshare/config', undefined, 'GET'),
        call<{ listings: Listing[] }>('/api/v1/carshare/listings', undefined, 'GET'),
        call<{ listings: Listing[]; asOwner: Booking[]; asRenter: Booking[] }>('/api/v1/carshare/mine', undefined, 'GET'),
      ]);
      setCfg(c);
      setListings(l.listings);
      setMine(m);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
    // Requests, approvals and payments come from the other person: check again every 10 seconds.
    const t = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(t);
  }, [load]);

  const act = async (path: string, body: unknown = {}, done?: string) => {
    setError(null);
    setNote(null);
    try {
      await call(path, body);
      if (done) setNote(done);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <div>
        <h2 className="text-xl font-black">Vehicle Sharing</h2>
        <p className="text-sm text-neutral-400">Owners list a car, van or truck. Verified STEARSafe drivers who pass the voice safety check rent it by the week.</p>
      </div>
      <div role="tablist" className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-neutral-900 border border-white/10">
        {(['rent', 'share'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-[44px] rounded-xl text-sm font-bold ${tab === t ? 'bg-cyan-500 text-neutral-950' : 'text-neutral-300'}`}>
            {t === 'rent' ? 'Rent a vehicle' : 'Share my vehicle'}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {note && <p role="status" className="text-sm text-emerald-300">{note}</p>}
      {!cfg ? (
        <Loader2 className="w-5 h-5 animate-spin text-neutral-400" />
      ) : tab === 'rent' ? (
        <RentTab cfg={cfg} listings={listings} rentals={mine.asRenter} isDriver={isDriver} act={act} />
      ) : (
        <ShareTab cfg={cfg} mine={mine} act={act} />
      )}
    </div>
  );
};

const RentTab: React.FC<{ cfg: Config; listings: Listing[]; rentals: Booking[]; isDriver: boolean; act: (p: string, b?: unknown, d?: string) => Promise<void> }> = ({ cfg, listings, rentals, isDriver, act }) => {
  const [pick, setPick] = useState<Listing | null>(null);
  const [weeks, setWeeks] = useState(1);
  const [start, setStart] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [license, setLicense] = useState('');
  const [state, setState] = useState('MI');
  const [address, setAddress] = useState('');
  const [policy, setPolicy] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);

  const request = async () => {
    if (!pick) return;
    setBusy(true);
    await act(
      '/api/v1/carshare/bookings',
      { listingId: pick.id, weeks, startMs: new Date(`${start}T09:00:00`).getTime(), licenseNumber: license, licenseState: state, address, personalPolicy: policy, consentVersion: cfg.consentVersion },
      'Request sent. The owner will approve it, then you pay to start the rental.'
    );
    setBusy(false);
    setPick(null);
  };

  return (
    <div className="space-y-4">
      {!cfg.enabled && (
        <p className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-sm text-amber-100">
          Coming soon: rentals open once STEARSafe’s car sharing insurance is in place. You can look at vehicles now.
        </p>
      )}
      {!isDriver && <p className="text-sm text-neutral-400">Rentals are for approved STEARSafe drivers. Apply in Settings → Drive with STEARSafe.</p>}

      {rentals.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">Your rentals</h3>
          {rentals.map((b) => (
            <div key={b.id} className="p-3 rounded-xl bg-neutral-900 border border-white/10 text-sm space-y-1">
              <div className="flex justify-between gap-2"><span className="font-bold">{b.title}</span><span className="text-emerald-300 font-bold">{money(b.totalCents)}</span></div>
              <div className="text-xs text-neutral-400">{STATUS[b.status] ?? b.status} · {day(b.startMs)} to {day(b.endMs)} · {b.area}</div>
              {b.status === 'awaiting_payment' && b.checkoutUrl && (
                <a href={b.checkoutUrl} className="block text-center min-h-[44px] leading-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">Pay {money(b.totalCents)}</a>
              )}
              {['requested', 'awaiting_payment'].includes(b.status) && (
                <button onClick={() => act(`/api/v1/carshare/bookings/${b.id}/cancel`, {}, 'Request cancelled.')} className="w-full min-h-[40px] rounded-xl bg-neutral-800 text-xs font-semibold">Cancel request</button>
              )}
              {b.status === 'active' && <p className="text-xs text-neutral-400">Roadside help and support: <a className="underline" href={`tel:${cfg.supportPhone.replace(/\D/g, '')}`}>{cfg.supportPhone}</a></p>}
            </div>
          ))}
        </div>
      )}

      <h3 className="text-sm font-bold text-neutral-300">Available vehicles</h3>
      {listings.length === 0 && <p className="text-sm text-neutral-400">No vehicles listed right now.</p>}
      {listings.map((l) => (
        <div key={l.id} className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
          <div className="flex justify-between gap-3">
            <div>
              <div className="font-bold">{l.title}</div>
              <div className="text-xs text-neutral-400">Pick up: {l.area} · Owner {l.ownerFirstName}</div>
            </div>
            <div className="text-right"><div className="text-lg font-black text-emerald-300">{money(l.weeklyCents)}</div><div className="text-[11px] text-neutral-400">a week</div></div>
          </div>
          {l.notes && <p className="text-sm text-neutral-300">{l.notes}</p>}
          <div className="text-xs text-neutral-400 flex flex-wrap gap-x-3">
            <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> Recalls checked</span>
            {l.hasGuard && <span className="flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5 text-cyan-300" /> Vehicle Guard installed</span>}
          </div>
          {pick?.id === l.id ? (
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <label>Weeks<select className={input} value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{Array.from({ length: MAX_WEEKS }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
                <label>Start date<input className={input} type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
                <label>Driver license number<input className={input} value={license} onChange={(e) => setLicense(e.target.value)} autoComplete="off" /></label>
                <label>License state<input className={input} value={state} maxLength={2} onChange={(e) => setState(e.target.value.toUpperCase())} /></label>
                <label className="col-span-2">Home address<input className={input} value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" /></label>
                {cfg.needsPersonalPolicy && (
                  <label className="col-span-2">Your auto insurer and policy number<input className={input} value={policy} onChange={(e) => setPolicy(e.target.value)} placeholder="It must cover this vehicle during the rental" /></label>
                )}
              </div>
              <p className="text-[11px] text-neutral-500">Michigan law requires STEARSafe to keep your name, address and license number for rentals. They are stored on the server only, never shown to the owner, and kept 3 years.</p>
              {(() => { const m = bookingMoney(l.weeklyCents, weeks); return <p className="text-sm">Total for {weeks} week{weeks > 1 ? 's' : ''}: <span className="font-bold">{money(m.totalCents)}</span>. No other fees.</p>; })()}
              <Disclosures cfg={cfg} agree={agree} setAgree={setAgree} />
              <button onClick={request} disabled={busy || !agree || !cfg.enabled || !isDriver} className="w-full min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold disabled:opacity-40 flex items-center justify-center gap-2">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Request rental
              </button>
            </div>
          ) : (
            <button onClick={() => { setPick(l); setAgree(false); }} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold">Rent this vehicle</button>
          )}
        </div>
      ))}
    </div>
  );
};

const ShareTab: React.FC<{ cfg: Config; mine: { listings: Listing[]; asOwner: Booking[] }; act: (p: string, b?: unknown, d?: string) => Promise<void> }> = ({ cfg, mine, act }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [recalls, setRecalls] = useState<{ campaign: string; component: string; summary: string }[] | null>(null);
  const [repaired, setRepaired] = useState(false);
  const [weekly, setWeekly] = useState('350');
  const [area, setArea] = useState('');
  const [notes, setNotes] = useState('');
  const [insurer, setInsurer] = useState('');
  const [allows, setAllows] = useState(false);
  const [lien, setLien] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    call<{ vehicles: Vehicle[] }>('/api/v1/vehicles', undefined, 'GET')
      .then((r) => {
        setVehicles(r.vehicles);
        if (r.vehicles[0]) setVehicleId(r.vehicles[0].id);
      })
      .catch(() => setVehicles([]));
  }, []);

  const checkRecalls = async () => {
    setErr(null);
    setRecalls(null);
    try {
      const r = await call<{ recalls: { campaign: string; component: string; summary: string }[] }>('/api/v1/carshare/recalls', { vehicleId });
      setRecalls(r.recalls);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const list = async () => {
    setBusy(true);
    await act(
      '/api/v1/carshare/listings',
      { vehicleId, weeklyCents: Math.round(parseFloat(weekly) * 100), area, notes, insurer, policyAllowsSharing: allows, hasLien: lien, recallsRepaired: repaired, consentVersion: cfg.consentVersion },
      'Your vehicle is listed.'
    );
    setBusy(false);
  };
  const m = bookingMoney(Math.round((parseFloat(weekly) || 0) * 100), 1);

  return (
    <div className="space-y-4">
      {mine.asOwner.filter((b) => ['requested', 'awaiting_payment', 'active'].includes(b.status)).length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">Rental requests</h3>
          {mine.asOwner.filter((b) => ['requested', 'awaiting_payment', 'active'].includes(b.status)).map((b) => (
            <div key={b.id} className="p-3 rounded-xl bg-neutral-900 border border-white/10 text-sm space-y-2">
              <div className="flex justify-between gap-2"><span className="font-bold">{b.title} · {b.renterFirstName}</span><span className="text-emerald-300 font-bold">You get {money(b.ownerCents)}</span></div>
              <div className="text-xs text-neutral-400">{b.status === 'requested' ? 'New request: approve or decline' : STATUS[b.status]} · {b.weeks} week{b.weeks > 1 ? 's' : ''} from {day(b.startMs)} · verified STEARSafe driver</div>
              {b.status === 'requested' && (
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => act(`/api/v1/carshare/bookings/${b.id}/approve`, {}, 'Approved. The driver can now pay.')} className="min-h-[40px] rounded-xl bg-emerald-500 text-neutral-950 font-bold text-sm">Approve</button>
                  <button onClick={() => act(`/api/v1/carshare/bookings/${b.id}/decline`, {}, 'Declined.')} className="min-h-[40px] rounded-xl bg-neutral-800 text-sm font-semibold">Decline</button>
                </div>
              )}
              {b.status === 'active' && (
                <button onClick={() => act(`/api/v1/carshare/bookings/${b.id}/return`, {}, 'Marked as returned. Your payout is on its way.')} className="w-full min-h-[40px] rounded-xl bg-neutral-800 text-sm font-semibold">Vehicle is back: end the rental</button>
              )}
            </div>
          ))}
        </div>
      )}

      {mine.listings.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">Your listings</h3>
          {mine.listings.map((l) => (
            <div key={l.id} className="p-3 rounded-xl bg-neutral-900 border border-white/10 text-sm flex items-center justify-between gap-2">
              <span><span className="font-bold">{l.title}</span> · {money(l.weeklyCents)}/week · <span className="text-neutral-400">{l.status}</span></span>
              {l.status === 'listed' && <button onClick={() => act(`/api/v1/carshare/listings/${l.id}/pause`, {}, 'Listing paused.')} className="min-h-[36px] px-3 rounded-lg bg-neutral-800 text-xs font-semibold">Pause</button>}
              {l.status === 'paused' && <button onClick={() => act(`/api/v1/carshare/listings/${l.id}/resume`, {}, 'Listed again.')} className="min-h-[36px] px-3 rounded-lg bg-neutral-800 text-xs font-semibold">Relist</button>}
            </div>
          ))}
        </div>
      )}

      <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
        <h3 className="font-bold">List a vehicle</h3>
        {vehicles.length === 0 ? (
          <p className="text-sm text-neutral-400">Add your vehicle in Settings → My vehicles first (make, model, year and VIN).</p>
        ) : (
          <>
            <label className="block text-sm">Vehicle
              <select className={input} value={vehicleId} onChange={(e) => { setVehicleId(e.target.value); setRecalls(null); setRepaired(false); }}>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{[v.year, v.make, v.model].filter(Boolean).join(' ') || v.nickname}</option>)}
              </select>
            </label>
            <div className="space-y-2">
              <button onClick={checkRecalls} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold">Step 1: Check federal safety recalls</button>
              {recalls && recalls.length === 0 && <p className="text-sm text-emerald-300 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> No safety recalls found for this make, model and year.</p>}
              {recalls && recalls.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-sm space-y-2">
                  <p className="font-bold text-amber-200">{recalls.length} safety recall{recalls.length > 1 ? 's' : ''} for this model</p>
                  <ul className="text-xs space-y-1 max-h-40 overflow-y-auto">{recalls.map((r) => <li key={r.campaign}><span className="font-mono">{r.campaign}</span> · {r.component}</li>)}</ul>
                  <p className="text-xs text-amber-100/80">Check your VIN at nhtsa.gov/recalls. A dealer repairs recalls for free.</p>
                  <label className="flex items-start gap-2"><input type="checkbox" className="w-4 h-4 mt-0.5 accent-amber-400" checked={repaired} onChange={(e) => setRepaired(e.target.checked)} /> Every recall that applies to my VIN has been repaired.</label>
                </div>
              )}
              <ul className="text-[11px] text-neutral-500 list-disc pl-4">{cfg.recallRules.map((r) => <li key={r}>{r}</li>)}</ul>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <label>Weekly price ($)<input className={input} inputMode="decimal" value={weekly} onChange={(e) => setWeekly(e.target.value)} /></label>
              <label>Pick-up area<input className={input} value={area} onChange={(e) => setArea(e.target.value)} placeholder="Midtown Detroit" /></label>
              <label className="col-span-2">Notes for drivers (optional)<input className={input} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} /></label>
              <label className="col-span-2">Your auto insurer<input className={input} value={insurer} onChange={(e) => setInsurer(e.target.value)} /></label>
            </div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="w-4 h-4 mt-0.5 accent-cyan-500" checked={allows} onChange={(e) => setAllows(e.target.checked)} /> My policy allows car sharing during rentals.</label>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="w-4 h-4 mt-0.5 accent-cyan-500" checked={lien} onChange={(e) => setLien(e.target.checked)} /> This vehicle has a loan or lease.</label>
            {lien && <p className="text-xs text-amber-200">{cfg.lienNotice}</p>}
            <button
              onClick={async () => {
                try {
                  const r = await call<{ url: string }>('/api/v1/driver/payouts/setup');
                  window.location.href = r.url;
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
              className="w-full min-h-[40px] rounded-xl bg-neutral-800 text-xs font-semibold"
            >
              Set up or check owner payouts (Stripe)
            </button>
            <p className="text-sm">On {money(m.totalCents)} a week you get <span className="font-bold text-emerald-300">{money(m.ownerCents)}</span> after STEARSafe’s {cfg.feePercent}% booking fee. Payouts go to your bank through Stripe.</p>
            <Disclosures cfg={cfg} agree={agree} setAgree={setAgree} />
            {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
            <button onClick={list} disabled={busy || !agree || recalls === null} className="w-full min-h-[48px] rounded-xl bg-emerald-500 text-neutral-950 font-bold disabled:opacity-40 flex items-center justify-center gap-2">
              {busy && <Loader2 className="w-4 h-4 animate-spin" />} List my vehicle
            </button>
          </>
        )}
      </div>
    </div>
  );
};
