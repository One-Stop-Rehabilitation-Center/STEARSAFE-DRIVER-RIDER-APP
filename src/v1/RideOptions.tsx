// Pets, shared rides, split fare and airport flight tracking (rules: shared/trip/rideOptions.ts).
import React, { useEffect, useState } from 'react';
import { Loader2, Plane, Users, PawPrint, Share2 } from 'lucide-react';
import { call } from './api';
import { money, type Job } from './types';
import {
  PET_FEE, PET_KINDS, PET_SIZES, PET_RULES, POOL, SPLIT, cleanPet, petText, poolProblem, cleanFlightNumber, nextStop, type Stop,
} from '../../shared/trip/rideOptions';

const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none text-sm';
const AIRPORT_WORDS = /\b(airport|dtw|metro airport|mcnamara|evans terminal|terminal)\b/i;

/** Booking options for a ride: pet, shared ride and the flight number for airport pickups. */
export const RideOptionsPicker: React.FC<{
  details: Record<string, unknown>;
  setD: (k: string, v: unknown) => void;
  pickupText: string;
  teen: boolean;
}> = ({ details, setD, pickupText, teen }) => {
  const pet = cleanPet(details.pet);
  const [showPet, setShowPet] = useState(!!pet);
  const [showFlight, setShowFlight] = useState(AIRPORT_WORDS.test(pickupText) || !!details.flight);
  useEffect(() => { if (AIRPORT_WORDS.test(pickupText)) setShowFlight(true); }, [pickupText]);
  const shareNo = poolProblem({ passengers: Number(details.passengers) || 1, children: (details.children as unknown[]) ?? [], wheelchair: details.wheelchair === true, pet, teen });
  const flightRaw = String(details.flightText ?? details.flight ?? '');
  const flightOk = !flightRaw || !!cleanFlightNumber(flightRaw);

  return (
    <div className="col-span-2 space-y-2">
      {/* Shared ride */}
      <label className={`flex items-start gap-2 rounded-xl bg-neutral-900 p-3 ${shareNo ? 'opacity-60' : ''}`}>
        <input type="checkbox" className="w-4 h-4 mt-0.5 accent-cyan-500" disabled={!!shareNo} checked={details.shared === true && !shareNo} onChange={(e) => setD('shared', e.target.checked)} />
        <span>
          <span className="font-semibold flex items-center gap-1"><Users className="w-4 h-4" /> Shared ride: save {POOL.discountPct}% if we match you</span>
          <span className="block text-xs text-neutral-400">
            {shareNo ?? `Share the car with one more adult going your way. If we match you, ${POOL.discountPct}% comes back to your card. If not, it’s a normal ride at the normal price. Your trip may take a few extra minutes.`}
          </span>
        </span>
      </label>

      {/* Pet */}
      {!showPet ? (
        <button type="button" onClick={() => { setShowPet(true); setD('pet', { kind: 'dog', size: 'small' }); }} className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-left px-3 text-sm flex items-center gap-2" disabled={details.serviceAnimal === true}>
          <PawPrint className="w-4 h-4" /> {details.serviceAnimal === true ? 'Service animal: always free' : `Bringing a pet? (+${money(PET_FEE.feeCents)})`}
        </button>
      ) : (
        <div className="rounded-xl bg-neutral-900 p-3 space-y-2">
          <p className="font-semibold flex items-center gap-1"><PawPrint className="w-4 h-4" /> Pet ride (+{money(PET_FEE.feeCents)}, most of it goes to your driver)</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs">Pet
              <select className={input} value={pet?.kind ?? 'dog'} onChange={(e) => setD('pet', { ...(pet ?? {}), kind: e.target.value })}>
                {PET_KINDS.map((k) => <option key={k} value={k}>{k === 'other' ? 'Other small animal' : k[0].toUpperCase() + k.slice(1)}</option>)}
              </select>
            </label>
            <label className="text-xs">Size
              <select className={input} value={pet?.size ?? 'medium'} onChange={(e) => setD('pet', { ...(pet ?? {}), size: e.target.value })}>
                {PET_SIZES.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={pet?.carrier === true} onChange={(e) => setD('pet', { ...(pet ?? {}), carrier: e.target.checked })} /> In a carrier</label>
            {pet?.size === 'small' && pet.carrier && (
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={pet.count === 2} onChange={(e) => setD('pet', { ...pet, count: e.target.checked ? 2 : 1 })} /> Two small pets</label>
            )}
          </div>
          {pet && <p className="text-xs text-neutral-300">{petText(pet)}</p>}
          <ul className="text-xs text-neutral-400 list-disc pl-4">{PET_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
          <button type="button" onClick={() => { setShowPet(false); setD('pet', null); }} className="text-xs underline text-neutral-400">No pet</button>
        </div>
      )}

      {/* Flight */}
      {!showFlight ? (
        <button type="button" onClick={() => setShowFlight(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-900 text-left px-3 text-sm flex items-center gap-2">
          <Plane className="w-4 h-4" /> Getting picked up at the airport? Add your flight
        </button>
      ) : (
        <label className="block rounded-xl bg-neutral-900 p-3 text-xs space-y-1">
          <span className="font-semibold text-sm flex items-center gap-1"><Plane className="w-4 h-4" /> Your flight number (optional)</span>
          <input
            className={input}
            placeholder="For example DL 1234"
            value={flightRaw}
            maxLength={10}
            onChange={(e) => { setD('flightText', e.target.value); setD('flight', cleanFlightNumber(e.target.value)); }}
          />
          <span className={flightOk ? 'text-neutral-400' : 'text-amber-300'}>
            {flightOk ? 'If your flight is early or late, your pickup moves with it. Book “later” for about when you land.' : 'That doesn’t look like a flight number.'}
          </span>
        </label>
      )}
    </div>
  );
};

/** Flight status on an airport ride (rider and driver). */
export const FlightCard: React.FC<{ job: Job }> = ({ job }) => {
  const number = (job.details as Record<string, unknown>)?.flight as string | undefined;
  const [text, setText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!number) return;
    let stop = false;
    const load = () =>
      call<{ text: string }>(`/api/v1/jobs/${job.id}/flight`, undefined, 'GET')
        .then((r) => !stop && (setText(r.text), setProblem(null)))
        .catch((e) => !stop && setProblem((e as Error).message));
    void load();
    const t = window.setInterval(load, 5 * 60_000);
    return () => { stop = true; window.clearInterval(t); };
  }, [job.id, number]);
  if (!number) return null;
  return (
    <div className="rounded-xl bg-sky-500/10 border border-sky-400/30 p-3 text-sm flex gap-2">
      <Plane className="w-4 h-4 mt-0.5 text-sky-300 shrink-0" />
      <span>{text ?? `Flight ${number}`}{problem && !text ? <span className="block text-xs text-neutral-400">{problem}</span> : null}</span>
    </div>
  );
};

/** Rider: split the fare with friends. Each friend pays by link; their share comes back to your card. */
export const SplitFare: React.FC<{ job: Job }> = ({ job }) => {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState(2);
  const [links, setLinks] = useState<{ link: string; status: string; cents: number }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (job.type !== 'ride' || job.paymentStatus === 'unpaid' || job.status === 'cancelled') return null;
  const start = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await call<{ links: { link: string; status: string; cents: number }[] }>(`/api/v1/jobs/${job.id}/split`, { people });
      setLinks(r.links);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = async (link: string, cents: number) => {
    const text = `Your share of our STEARSafe ride is ${money(cents)}. Pay here:`;
    try {
      if (navigator.share) return void (await navigator.share({ title: 'Split our ride', text, url: link }));
      await navigator.clipboard.writeText(`${text} ${link}`);
      setErr('Link copied. Paste it in a text to your friend.');
    } catch { /* closed */ }
  };
  if (!open) return <button onClick={() => setOpen(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2"><Share2 className="w-4 h-4" /> Split the fare</button>;
  return (
    <div className="rounded-xl bg-neutral-900 p-3 space-y-2 text-sm">
      <p className="font-semibold">Split the fare</p>
      {!links ? (
        <>
          <p className="text-xs text-neutral-400">You’ve paid the whole fare, so your driver is covered. Each friend pays their share by link, and that much comes back to your card. We don’t ask who your friends are.</p>
          <label className="block text-xs">How many people, including you?
            <select className={input} value={people} onChange={(e) => setPeople(Number(e.target.value))}>
              {Array.from({ length: SPLIT.maxPeople - 1 }, (_, i) => i + 2).map((n) => <option key={n} value={n}>{n} people: about {money(Math.floor(job.fareCents / n))} each</option>)}
            </select>
          </label>
          <button onClick={start} disabled={busy} className="w-full min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Make the links</button>
        </>
      ) : (
        <ul className="space-y-2">
          {links.map((l, i) => (
            <li key={l.link} className="flex items-center gap-2">
              <span className="flex-1 text-xs">Friend {i + 1}: {money(l.cents)} · {l.status === 'paid' ? 'paid' : 'not paid yet'}</span>
              {l.status !== 'paid' && <button onClick={() => void share(l.link, l.cents)} className="min-h-[40px] px-3 rounded-xl bg-neutral-800 text-xs font-semibold">Send link</button>}
            </li>
          ))}
        </ul>
      )}
      {err && <p className="text-xs text-amber-300">{err}</p>}
      <button onClick={() => setOpen(false)} className="text-xs underline text-neutral-400">Close</button>
    </div>
  );
};

/** Friend's page from a split link: no account needed. */
export const SplitPayScreen: React.FC<{ splitKey: string; onDone: () => void }> = ({ splitKey, onDone }) => {
  const [info, setInfo] = useState<{ cents: number; from: string; status: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (splitKey === 'paid') return setInfo({ cents: 0, from: '', status: 'paid' });
    call<{ cents: number; from: string; status: string }>(`/api/v1/split/${encodeURIComponent(splitKey)}`, undefined, 'GET').then(setInfo).catch((e) => setErr((e as Error).message));
  }, [splitKey]);
  const pay = async () => {
    setBusy(true);
    try {
      const r = await call<{ checkoutUrl: string }>(`/api/v1/split/${encodeURIComponent(splitKey)}/pay`, {});
      window.location.assign(r.checkoutUrl);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen bg-[#050811] text-white flex items-center justify-center p-6">
      <div className="max-w-sm w-full space-y-3 text-center">
        <h1 className="text-xl font-black">Split a STEARSafe ride</h1>
        {!info && !err && <Loader2 className="w-6 h-6 animate-spin mx-auto" aria-label="Loading" />}
        {info && info.status === 'open' && (
          <>
            <p className="text-neutral-300">{info.from} asked you to split a ride. Your share is <b>{money(info.cents)}</b>.</p>
            <button onClick={pay} disabled={busy} className="w-full min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold flex items-center justify-center gap-2">{busy && <Loader2 className="w-4 h-4 animate-spin" />} Pay my share</button>
            <p className="text-xs text-neutral-500">Paid securely through Stripe. STEARSafe doesn’t keep your card or your name.</p>
          </>
        )}
        {info && info.status === 'paid' && <p className="text-emerald-300">This share is paid. Thank you!</p>}
        {info && info.status === 'expired' && <p className="text-amber-300">This link has expired.</p>}
        {err && <p className="text-amber-300">{err}</p>}
        <button onClick={onDone} className="text-sm underline text-neutral-400">Open STEARSafe</button>
      </div>
    </div>
  );
};

/** Driver: the stops of a shared ride, in order, with the next one marked. */
export const PoolStops: React.FC<{ jobs: Job[] }> = ({ jobs }) => {
  const first = jobs.find((j) => j.poolStops?.length);
  if (!first?.poolStops) return null;
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const stops = first.poolStops as { jobId: string; kind: 'pickup' | 'dropoff' }[];
  const next = nextStop(stops.map((s) => ({ ...s, at: { lat: 0, lng: 0 } })) as Stop[], (id) => byId.get(id)?.status);
  return (
    <div className="rounded-xl bg-violet-500/10 border border-violet-400/30 p-3 text-sm space-y-1">
      <p className="font-semibold flex items-center gap-1"><Users className="w-4 h-4" /> Shared ride: {stops.length} stops</p>
      <ol className="space-y-1">
        {stops.map((s, i) => {
          const j = byId.get(s.jobId);
          const isNext = next && next.jobId === s.jobId && next.kind === s.kind;
          const place = s.kind === 'pickup' ? j?.pickup.label : j?.dropoff.label;
          return (
            <li key={i} className={isNext ? 'text-violet-200 font-semibold' : 'text-neutral-400'}>
              {i + 1}. {s.kind === 'pickup' ? 'Pick up' : 'Drop off'} {j?.riderName ?? 'rider'}: {place ?? ''}{isNext ? ' (next)' : ''}
            </li>
          );
        })}
      </ol>
    </div>
  );
};

/** For a driver with a shared ride: the job whose stop is next, so the usual buttons act on it. */
export function nextPoolJob(myJobs: Job[], fallback: Job | undefined): Job | undefined {
  if (!fallback?.poolId || !fallback.poolStops) return fallback;
  const byId = new Map(myJobs.map((j) => [j.id, j]));
  const next = nextStop((fallback.poolStops as { jobId: string; kind: 'pickup' | 'dropoff' }[]).map((s) => ({ ...s, at: { lat: 0, lng: 0 } })), (id) => byId.get(id)?.status);
  return (next && byId.get(next.jobId)) || fallback;
}

/** Driver setting: take pet rides. Service animals always ride, whatever this says. */
export const PetSetting: React.FC<{ accepts: boolean }> = ({ accepts }) => {
  const [on, setOn] = useState(accepts);
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    try {
      const r = await call<{ acceptsPets: boolean }>('/api/v1/driver/pets', { accepts: !on });
      setOn(r.acceptsPets);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className="flex items-start gap-2 rounded-xl bg-neutral-900 p-3 text-sm">
      <input type="checkbox" className="w-4 h-4 mt-0.5 accent-cyan-500" checked={on} disabled={busy} onChange={flip} />
      <span>
        <span className="font-semibold">I accept pets (+{money(PET_FEE.driverCents)} per pet ride)</span>
        <span className="block text-xs text-neutral-400">Service animals are not pets. You must take them on every ride, by law.</span>
      </span>
    </label>
  );
};

/** Small labels for a job card: pet, shared, flight. */
export function rideBadges(job: Job): string[] {
  const d = (job.details ?? {}) as Record<string, unknown>;
  const out: string[] = [];
  const pet = cleanPet(d.pet);
  if (pet) out.push(`🐾 ${petText(pet)}`);
  if (d.serviceAnimal === true) out.push('Service animal');
  if (d.shared === true) out.push(job.poolId ? 'Shared ride (matched)' : 'Shared ride');
  if (typeof d.flight === 'string') out.push(`✈ ${d.flight}`);
  return out;
}
