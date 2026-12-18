import React, { useEffect, useState } from 'react';
import { needsContacts, CONTACTS_NEEDED_MSG } from './EmergencyContacts';
import { RewardsCard } from './RewardsCard';
import { RideOptionsPicker, FlightCard, SplitFare } from './RideOptions';
import { SpeakForMe } from './SpeakForMe';
import { WeatherCard } from './WeatherCard';
import { useFavorites, FavoritePicker, SaveFavorite, CourtesyLine } from './Favorites';
import { PET_FEE, cleanPet } from '../../shared/trip/rideOptions';
import { communityDiscountCents } from '../../shared/trip/communityDiscount';
import { RecurringRides, RepeatTripForm } from './RecurringRides';
import { readDeepLink } from '../../shared/family/apps';

// Read when the app first loads, before the address bar is tidied: ?book=medical_courier from another app.
const INITIAL_SERVICE: JobType = ((): JobType => {
  try {
    const b = readDeepLink(window.location.href).book;
    return b === 'freight' || b === 'escort' || b === 'medical_courier' || b === 'ride' ? b : 'ride';
  } catch {
    return 'ride';
  }
})();
import { Loader2, LocateFixed, CalendarPlus } from 'lucide-react';
import { call, authFetch } from './api';
import { PickupPin, TripEmergency, NeverMatch } from './TripSafety';
import { PIN_JOB_TYPES } from '../../shared/safety/tripSafety';
import { PURPOSES, PURPOSE_LABEL, suggestPurpose, type TripPurpose } from '../../shared/trip/purpose';
import { BOOKING_FEE_CENTS } from '../../shared/trip/fees';
import { apiUrl } from '../lib/api';
import { JobCard } from './JobCard';
import { RiderMeetup } from './Meetup';
import { TripMessages, ShareTrip, RateAndTip, TripReceipt, ReportProblem } from './TripExtras';
import { RideCheckIn } from './RideCheckIn';
import { ChildrenPicker, SeatRequestCard } from './CarSeats';
import { seatCharge, cleanChildren } from '../../shared/trip/carSeats';
import { ACCESS_OPTIONS } from '../../shared/trip/extras';
import { CANCEL_REASONS, riderCancelQuote } from '../../shared/trip/cancellation';
import { TALK_LEVELS, MUSIC_GENRES , CABIN_TEMPS } from '../../shared/language/languages';
import { currentLanguage } from './language';
import { NONDISCRIMINATION_NOTICE } from '../../shared/compliance/michiganTnc';
import { downloadIcs, googleCalendarUrl } from './calendar';
import { askForReminderPermission } from './reminders';
import { JOB_TYPE_INFO, isLaterScheduled, money, whenText, type Job, type JobType } from './types';

/** Value for <input type="datetime-local"> in the person's own time zone. */
function localInputValue(ms: number): string {
  const d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

const CalendarButtons: React.FC<{ job: Job }> = ({ job }) => (
  <div className="grid grid-cols-2 gap-2">
    <a
      href={googleCalendarUrl(job)}
      target="_blank"
      rel="noopener noreferrer"
      className="min-h-[44px] rounded-xl bg-neutral-800 text-xs font-semibold flex items-center justify-center gap-1"
    >
      <CalendarPlus className="w-4 h-4" /> Google Calendar
    </a>
    <button onClick={() => downloadIcs(job)} className="min-h-[44px] rounded-xl bg-neutral-800 text-xs font-semibold flex items-center justify-center gap-1">
      <CalendarPlus className="w-4 h-4" /> Apple / Outlook
    </button>
  </div>
);

const ACTIVE = ['awaiting_payment', 'awaiting_approval', 'requested', 'accepted', 'arrived', 'in_progress'];

interface Quote {
  quoteId?: string;
  miles: number;
  minutes: number;
  fareCents: number;
  insuranceCents?: number;
  insuranceTotalCents?: number;
  bookingFeeCents?: number;
  night?: boolean;
  pickup: { label: string };
  dropoff: { label: string };
}

interface Props {
  jobs: Job[];
  /** Riders 13–17 can't book shared rides with strangers. */
  teen?: boolean;
  /** Community discount turned on in Settings. */
  discountOn?: boolean;
}

export const RiderHome: React.FC<Props> = ({ jobs, teen = false, discountOn = false }) => {
  const active = jobs.find((j) => ACTIVE.includes(j.status) && !isLaterScheduled(j));
  const upcoming = jobs
    .filter((j) => isLaterScheduled(j))
    .sort((a, b) => (a.scheduledForMs ?? 0) - (b.scheduledForMs ?? 0));
  const allHistory = jobs.filter((j) => !ACTIVE.includes(j.status));
  // Past-trip search and filters (old build's trip history portal).
  const [histQuery, setHistQuery] = useState('');
  const [repeatFor, setRepeatFor] = useState<string | null>(null);
  const [histFilter, setHistFilter] = useState<'all' | 'completed' | 'cancelled' | 'business' | JobType>('all');
  const [histRange, setHistRange] = useState<'all' | '7' | '30' | 'month' | 'year'>('all');
  const rangeStartMs = (() => {
    const now = new Date();
    if (histRange === '7') return now.getTime() - 7 * 86_400_000;
    if (histRange === '30') return now.getTime() - 30 * 86_400_000;
    if (histRange === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    if (histRange === 'year') return new Date(now.getFullYear(), 0, 1).getTime();
    return 0;
  })();
  const history = allHistory
    .filter((j) => {
      if (histFilter === 'completed' || histFilter === 'cancelled') return j.status === histFilter;
      if (histFilter === 'business') return (j as Job & { purpose?: string }).purpose === 'business';
      if (histFilter !== 'all') return j.type === histFilter;
      return true;
    })
    .filter((j) => {
      const at = (j as Job & { completedAtMs?: number; createdAtMs?: number }).completedAtMs ?? (j as Job & { createdAtMs?: number }).createdAtMs ?? 0;
      return !rangeStartMs || at >= rangeStartMs;
    })
    .filter((j) => {
      const q = histQuery.trim().toLowerCase();
      return !q || [j.pickup?.label, j.dropoff?.label, j.id].some((x) => (x ?? '').toLowerCase().includes(q));
    })
    .slice(0, 20);

  // A link from another app (e.g. T.E.A.R.S. Channel's "Book a safe ride") can choose the service: ?book=medical_courier
  const [type, setType] = useState<JobType>(INITIAL_SERVICE);
  const [pickupText, setPickupText] = useState('');
  const [pickupGps, setPickupGps] = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffText, setDropoffText] = useState('');
  // Safe way home: an impaired driver's ride from where their car is parked (priority dispatch).
  const [safeWayHome, setSafeWayHome] = useState(false);
  // Business or personal: suggested from the destination; the rider confirms or changes it.
  const [purposePicked, setPurposePicked] = useState<TripPurpose | null>(null);
  const [purposeNote, setPurposeNote] = useState('');
  // Voice: "Hey STEARSafe, take me to …" fills in the service and destination.
  useEffect(() => {
    const onBook = (e: Event) => {
      const d = (e as CustomEvent<{ service?: JobType; to?: string | null; safeWayHome?: boolean; from?: { lat: number; lng: number } | null }>).detail ?? {};
      if (d.service) setType(d.service);
      if (d.to) setDropoffText(d.to);
      if (d.safeWayHome) setSafeWayHome(true);
      if (d.from) {
        setPickupGps(d.from);
        setPickupText('Where my car is parked');
      }
    };
    window.addEventListener('stearsafe:book', onBook);
    return () => window.removeEventListener('stearsafe:book', onBook);
  }, []);
  const [details, setDetails] = useState<Record<string, unknown>>({ passengers: 1, position: 'lead', signatureRequired: true });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [laterText, setLaterText] = useState('');
  const scheduledForMs = when === 'later' && laterText ? new Date(laterText).getTime() : null;
  const scheduleProblem =
    when !== 'later'
      ? null
      : !scheduledForMs || Number.isNaN(scheduledForMs)
        ? 'Pick a pickup date and time.'
        : scheduledForMs < Date.now() + 30 * 60 * 1000
          ? 'Pick a time at least 30 minutes from now.'
          : scheduledForMs > Date.now() + 30 * 24 * 60 * 60 * 1000
            ? 'You can schedule up to 30 days ahead.'
            : null;
  const [busy, setBusy] = useState<'quote' | 'pay' | 'cancel' | 'gps' | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Family or company group: the rider can bill the ride to the group card.
  const [group, setGroup] = useState<{ name: string; hasCard: boolean; kind?: 'family' | 'company' } | null>(null);
  const [billToGroup, setBillToGroup] = useState(false);
  const [favorites, reloadFavorites] = useFavorites();
  const [favorite, setFavorite] = useState(-1);
  const purpose: TripPurpose = purposePicked ?? suggestPurpose(dropoffText, { companyGroup: billToGroup && group?.kind === 'company' });
  const [groupNote, setGroupNote] = useState<string | null>(null);
  useEffect(() => {
    call<{ group: { name: string; hasCard: boolean } | null }>('/api/v1/groups/mine', undefined, 'GET')
      .then((r) => { setGroup(r.group); setBillToGroup(!!r.group?.hasCard); })
      .catch(() => setGroup(null));
  }, []);

  const seatFee = type === 'ride' ? seatCharge(cleanChildren(details.children)).feeCents : 0;
  // Trip insurance: split with the driver, or all of it when the ride is billed to a company.
  const companyPays = billToGroup && group?.kind === 'company';
  const insurance = companyPays ? (quote?.insuranceTotalCents ?? quote?.insuranceCents ?? 0) : (quote?.insuranceCents ?? 0);
  const bookingFee = quote ? (quote.bookingFeeCents ?? BOOKING_FEE_CENTS) : 0;
  const petFee = type === 'ride' && details.serviceAnimal !== true && cleanPet(details.pet) ? PET_FEE.feeCents : 0;
  // Estimate only: the server applies the discount (and its monthly limit, and never on company-paid rides).
  const discount = discountOn && !billToGroup && quote ? communityDiscountCents(quote.fareCents) : 0;
  const total = (quote?.fareCents ?? 0) - discount + seatFee + petFee + insurance + bookingFee;
  const setD = (k: string, v: unknown) => {
    setDetails((p) => ({ ...p, [k]: v }));
    setQuote(null);
  };
  const pickup = pickupGps ? { ...pickupGps, label: pickupText || 'My current location' } : { address: pickupText };
  const dropoff = { address: dropoffText };

  const useMyLocation = () => {
    setError(null);
    if (!('geolocation' in navigator)) {
      setError('Location is not available on this device. Type the pickup address.');
      return;
    }
    setBusy('gps');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPickupGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setPickupText('My current location');
        setQuote(null);
        setBusy(null);
      },
      () => {
        setError('Could not get your location. Type the pickup address instead.');
        setBusy(null);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const getQuote = async () => {
    setError(null);
    setBusy('quote');
    try {
      setQuote(await call<Quote>('/api/v1/quote', { type, pickup, dropoff }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const requestAndPay = async () => {
    setError(null);
    if (needsContacts()) { setError(CONTACTS_NEEDED_MSG); return; }
    setBusy('pay');
    try {
      // Reuse the saved price (no second map lookup). Falls back to addresses if there's no quote id.
      if (scheduleProblem) throw new Error(scheduleProblem);
      if (scheduledForMs) await askForReminderPermission();
      const r = await call<{ checkoutUrl?: string; billedTo?: 'group'; why?: string }>('/api/v1/jobs', {
        quoteId: quote?.quoteId,
        type,
        pickup,
        dropoff,
        details,
        scheduledForMs: scheduledForMs ?? undefined,
        ...(billToGroup ? { billTo: 'group' } : {}),
        ...(favorite >= 0 ? { favorite } : {}),
        ...(safeWayHome ? { safeWayHome: true } : {}),
        purpose,
        ...(purpose === 'business' && purposeNote.trim() ? { purposeNote: purposeNote.trim() } : {}),
      });
      if (r.checkoutUrl) return window.location.assign(r.checkoutUrl);
      // Billed to the group: no checkout page. The trip shows up above (finding a driver, or waiting for an admin).
      setGroupNote(r.why ?? null);
      setQuote(null);
      setBusy(null);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  };

  const cancel = async (job: Job, reason: string) => {
    setBusy('cancel');
    setError(null);
    try {
      await call(`/api/v1/jobs/${job.id}/status`, { status: 'cancelled', reason });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const input = 'w-full min-h-[46px] px-3 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none text-sm';

  if (active) {
    return (
      <div className="space-y-4">
        <JobCard job={active} viewer="rider">
          {active.scheduledForMs && active.status !== 'awaiting_payment' && <CalendarButtons job={active} />}
          <FlightCard job={active} />
          <CourtesyLine job={active} />
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && Number.isFinite(active.dropoff?.lat) && <WeatherCard compact at={{ lat: active.dropoff.lat, lng: active.dropoff.lng, label: 'Where you’re going' }} />}
          {active.poolId && <p className="text-sm text-violet-200">Shared ride: you’re matched with one more rider going your way. {active.poolDiscountCents ? `${money(active.poolDiscountCents)} is coming back to your card.` : ''}</p>}
          {active.status === 'awaiting_payment' && active.checkoutUrl && (
            <a href={active.checkoutUrl} className="block text-center min-h-[48px] leading-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">
              Finish payment
            </a>
          )}
          {active.type === 'ride' && ['accepted', 'arrived'].includes(active.status) && <RiderMeetup job={active} />}
          {active.type === 'ride' && active.status === 'in_progress' && <RideCheckIn job={active} />}
          {active.status === 'arrived' && <SeatRequestCard job={active} />}
          {PIN_JOB_TYPES.includes(active.type) && ['accepted', 'arrived'].includes(active.status) && <PickupPin jobId={active.id} />}
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && <TripEmergency jobId={active.id} />}
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && <TripMessages job={active} viewer="rider" />}
          {active.type === 'ride' && ['arrived', 'in_progress'].includes(active.status) && <SpeakForMe />}
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && <ShareTrip job={active} />}
          {['requested', 'accepted', 'arrived', 'in_progress'].includes(active.status) && <SplitFare job={active} />}
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && <ReportImpaired jobId={active.id} />}
          {groupNote && ['awaiting_approval', 'requested'].includes(active.status) && <p className="text-sm text-emerald-200">{groupNote}</p>}
          {['awaiting_payment', 'awaiting_approval', 'requested', 'accepted', 'arrived'].includes(active.status) && (
            <CancelPanel job={active} busy={busy === 'cancel'} onConfirm={(reason) => cancel(active, reason)} />
          )}
        </JobCard>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {upcoming.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">Your upcoming trips</h3>
          {upcoming.map((j) => (
            <JobCard key={j.id} job={j} viewer="rider">
              {j.status === 'awaiting_payment' && j.checkoutUrl ? (
                <a href={j.checkoutUrl} className="block text-center min-h-[44px] leading-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold text-sm">
                  Finish payment
                </a>
              ) : (
                <CalendarButtons job={j} />
              )}
              <FlightCard job={j} />
              <CancelPanel job={j} busy={busy === 'cancel'} onConfirm={(reason) => cancel(j, reason)} />
            </JobCard>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Service">
        {(Object.keys(JOB_TYPE_INFO) as JobType[]).map((t) => (
          <button
            key={t}
            role="radio"
            aria-checked={type === t}
            onClick={() => {
              setType(t);
              setQuote(null);
            }}
            className={`min-h-[64px] p-2 rounded-2xl border text-sm font-semibold ${type === t ? 'border-cyan-400 bg-cyan-500/15' : 'border-white/10 bg-neutral-900'}`}
          >
            <div className="text-xl">{JOB_TYPE_INFO[t].emoji}</div>
            {JOB_TYPE_INFO[t].label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <input
            className={input}
            placeholder="Pickup address"
            aria-label="Pickup address"
            value={pickupText}
            onChange={(e) => {
              setPickupText(e.target.value);
              setPickupGps(null);
              setQuote(null);
            }}
          />
          <button onClick={useMyLocation} aria-label="Use my location" className="min-w-[46px] min-h-[46px] rounded-xl bg-neutral-800 flex items-center justify-center">
            {busy === 'gps' ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-5 h-5 text-cyan-300" />}
          </button>
        </div>
        <input
          className={input}
          placeholder={type === 'escort' ? 'Final destination of the load' : 'Drop-off address'}
          aria-label="Drop-off address"
          value={dropoffText}
          onChange={(e) => {
            setDropoffText(e.target.value);
            setQuote(null);
          }}
        />
      </div>

      {/* Business or personal */}
      {dropoffText && (
        <div className="space-y-2">
          <label className="block text-sm">
            <span className="font-semibold">What is this {type === 'ride' || type === 'escort' ? 'trip' : 'delivery'} for?</span>
            <span className="block text-xs text-neutral-400">Business and medical {type === 'ride' || type === 'escort' ? 'trips' : 'deliveries'} go on your yearly download for taxes.</span>
            {!purposePicked && <span className="block text-xs text-neutral-400">Suggested from where you're going. Change it if it's not right.</span>}
            <select className={input} value={purpose} onChange={(e) => setPurposePicked(e.target.value as TripPurpose)} aria-label="Trip purpose">
              {PURPOSES.map((p) => <option key={p} value={p}>{PURPOSE_LABEL[p]}</option>)}
            </select>
          </label>
          {purpose === 'business' && <input className={input} placeholder="Business purpose for your records (optional, e.g. client meeting)" value={purposeNote} onChange={(e) => setPurposeNote(e.target.value.slice(0, 80))} />}
        </div>
      )}

      {/* When */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 p-1 rounded-xl bg-neutral-900 border border-white/10" role="radiogroup" aria-label="Pickup time">
          {(['now', 'later'] as const).map((w) => (
            <button
              key={w}
              role="radio"
              aria-checked={when === w}
              onClick={() => {
                setWhen(w);
                if (w === 'later' && !laterText) setLaterText(localInputValue(Date.now() + 2 * 60 * 60 * 1000));
              }}
              className={`min-h-[40px] rounded-lg text-sm font-bold ${when === w ? 'bg-cyan-500 text-neutral-950' : 'text-neutral-300'}`}
            >
              {w === 'now' ? 'As soon as possible' : 'Schedule for later'}
            </button>
          ))}
        </div>
        {when === 'later' && (
          <label className="block text-sm">
            Pickup date and time
            <input
              type="datetime-local"
              className={input}
              value={laterText}
              min={localInputValue(Date.now() + 30 * 60 * 1000)}
              max={localInputValue(Date.now() + 30 * 24 * 60 * 60 * 1000)}
              onChange={(e) => setLaterText(e.target.value)}
            />
            {scheduledForMs && !scheduleProblem && (
              <span className="text-xs text-neutral-400">We'll remind you 1 hour and 15 minutes before {whenText(scheduledForMs)}.</span>
            )}
            {scheduleProblem && <span className="text-xs text-amber-300">{scheduleProblem}</span>}
          </label>
        )}
      </div>

      {/* Details for each service */}
      <div className="grid grid-cols-2 gap-2 text-sm">
        {type === 'ride' && (
          <>
            <label>Passengers<input className={input} type="number" min={1} max={6} value={Number(details.passengers ?? 1)} onChange={(e) => setD('passengers', Number(e.target.value))} /></label>
            <label className="flex items-center gap-2 mt-6"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={details.wheelchair === true} onChange={(e) => setD('wheelchair', e.target.checked)} /> Wheelchair accessible</label>
            {ACCESS_OPTIONS.map((o) => (
              <label key={o.key} className="col-span-2 flex items-center gap-2"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={details[o.key] === true} onChange={(e) => setD(o.key, e.target.checked)} /> {o.label}</label>
            ))}
            <ChildrenPicker value={details.children} onChange={(v) => setD('children', v)} />
            {type === 'ride' && <FavoritePicker favorites={favorites} value={favorite} onChange={setFavorite} />}
            <RideOptionsPicker details={details} setD={setD} pickupText={pickupText} teen={teen} />
            <RidePrefs value={(details.prefs ?? {}) as Prefs} onChange={(p) => setD('prefs', { ...p, language: currentLanguage() })} />
          </>
        )}
        {type === 'freight' && (
          <>
            <label className="col-span-2">What is the load?<input className={input} value={String(details.loadDescription ?? '')} onChange={(e) => setD('loadDescription', e.target.value)} /></label>
            <label>Weight (lbs)<input className={input} type="number" min={0} value={Number(details.weightLbs ?? 0)} onChange={(e) => setD('weightLbs', Number(e.target.value))} /></label>
            <label>Trailer type<input className={input} placeholder="Dry van, reefer, flatbed…" value={String(details.trailerType ?? '')} onChange={(e) => setD('trailerType', e.target.value)} /></label>
            <label className="col-span-2">Pickup window<input className={input} placeholder="e.g. Dec 10, 8am–noon" value={String(details.pickupWindow ?? '')} onChange={(e) => setD('pickupWindow', e.target.value)} /></label>
          </>
        )}
        {type === 'escort' && (
          <>
            <label>Position
              <select className={input} value={String(details.position)} onChange={(e) => setD('position', e.target.value)}>
                <option value="lead">Lead (front)</option>
                <option value="chase">Chase (rear)</option>
              </select>
            </label>
            <label>Travel date<input className={input} type="date" value={String(details.travelDate ?? '')} onChange={(e) => setD('travelDate', e.target.value)} /></label>
            <label>Load size (L × W × H)<input className={input} value={String(details.loadDimensions ?? '')} onChange={(e) => setD('loadDimensions', e.target.value)} /></label>
            <label>Oversize permit #<input className={input} value={String(details.permitNumber ?? '')} onChange={(e) => setD('permitNumber', e.target.value)} /></label>
          </>
        )}
        {type === 'medical_courier' && (
          <>
            <label className="col-span-2">What are we carrying?<input className={input} placeholder="Lab samples, prescriptions, records…" value={String(details.itemType ?? '')} onChange={(e) => setD('itemType', e.target.value)} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={details.temperatureControlled === true} onChange={(e) => setD('temperatureControlled', e.target.checked)} /> Temperature controlled</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={details.signatureRequired !== false} onChange={(e) => setD('signatureRequired', e.target.checked)} /> Signature required</label>
          </>
        )}
        <label className="col-span-2">Notes for the driver<input className={input} value={String(details.notes ?? '')} onChange={(e) => setD('notes', e.target.value)} /></label>
      </div>

      {quote ? (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/40 space-y-3">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-neutral-300">{quote.miles} mi · about {quote.minutes} min</span>
            <span className="text-2xl font-black text-emerald-300">{money(total)}</span>
          </div>
          <p className="text-xs text-neutral-400">Fare {money(quote.fareCents)}{seatFee > 0 ? ` · car seats ${money(seatFee)}` : ''}{petFee > 0 ? ` · pet ${money(petFee)}` : ''}{discount > 0 ? ` · community discount −${money(discount)}` : ''} · booking fee {money(bookingFee)} · trip insurance {money(insurance)}{quote.night ? ' (night rate)' : ''}{companyPays ? ' (your company pays all of it)' : ' (your half; your driver pays the other half)'}. Every STEARSafe trip carries its own insurance while you’re on board{companyPays ? '' : ', and if your driver chooses to pay all of it, your half is refunded'}.</p>
          {group?.hasCard && (
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who pays">
              <button role="radio" aria-checked={!billToGroup} onClick={() => setBillToGroup(false)} className={`min-h-[44px] rounded-xl text-sm font-bold ${!billToGroup ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>My card</button>
              <button role="radio" aria-checked={billToGroup} onClick={() => setBillToGroup(true)} className={`min-h-[44px] rounded-xl text-sm font-bold ${billToGroup ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>Bill to {group.name}</button>
            </div>
          )}
          <p className="text-xs text-neutral-400">
            {billToGroup
              ? `Your group pays. Rides over $50 wait for an admin’s OK (up to 15 minutes).`
              : 'You pay now. Drivers see your request after payment.'}{' '}
            Cancelling is free until 5 minutes after a driver accepts; after that a $5–$10 fee may apply.
          </p>
          <button onClick={requestAndPay} disabled={busy === 'pay' || !!scheduleProblem} className="w-full min-h-[52px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-neutral-950 font-black flex items-center justify-center gap-2">
            {busy === 'pay' && <Loader2 className="w-4 h-4 animate-spin" />} {billToGroup ? (when === 'later' ? 'Book on group card' : 'Request on group card') : when === 'later' ? 'Book & pay' : 'Request & pay'} {money(total)}
          </button>
          <NondiscriminationNotice />
        </div>
      ) : (
        <button
          onClick={getQuote}
          disabled={busy === 'quote' || !(pickupText || pickupGps) || !dropoffText}
          className="w-full min-h-[52px] rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-neutral-950 font-black flex items-center justify-center gap-2"
        >
          {busy === 'quote' && <Loader2 className="w-4 h-4 animate-spin" />} See price
        </button>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      <RecurringRides onBook={(r) => { setType(r.type as JobType); setPickupGps(null); setPickupText(r.pickup); setDropoffText(r.dropoff); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
      <RewardsCard />

      {allHistory.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-neutral-300">Past trips</h3>
            <div className="flex flex-col items-end gap-1">
              {(['business', 'medical'] as const).map((p) => (
                <button
                  key={p}
                  onClick={async () => {
                    const y = new Date().getFullYear();
                    const r = await authFetch(apiUrl(`/api/v1/rider/business-trips.csv?year=${y}&purpose=${p}`));
                    const url = URL.createObjectURL(await r.blob());
                    const a = document.createElement('a');
                    a.href = url; a.download = `STEARSafe-${p}-trips-${y}.csv`; a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="text-xs text-cyan-300 underline"
                >
                  Download {p} trips for taxes
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="search"
              value={histQuery}
              onChange={(e) => setHistQuery(e.target.value)}
              placeholder="Search past trips by place"
              aria-label="Search past trips"
              className="flex-1 min-w-[10rem] min-h-[44px] rounded-xl bg-neutral-900 border border-white/10 px-3 text-sm"
            />
            <select
              value={histFilter}
              onChange={(e) => setHistFilter(e.target.value as typeof histFilter)}
              aria-label="Filter past trips"
              className="min-h-[44px] rounded-xl bg-neutral-900 border border-white/10 px-2 text-sm"
            >
              <option value="all">All trips</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="business">Business trips</option>
              {[...new Set(allHistory.map((j) => j.type))].map((t) => (
                <option key={t} value={t}>{JOB_TYPE_INFO[t]?.label ?? t}</option>
              ))}
            </select>
            <select
              value={histRange}
              onChange={(e) => setHistRange(e.target.value as typeof histRange)}
              aria-label="Show trips from"
              className="min-h-[44px] rounded-xl bg-neutral-900 border border-white/10 px-2 text-sm"
            >
              <option value="all">Any date</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
            </select>
          </div>
          {history.length === 0 && <p className="text-sm text-neutral-400">No past trips match. Clear the search or pick "All trips".</p>}
          {history.map((j, i) => (
            <JobCard key={j.id} job={j} viewer="rider">
              {j.dropoff?.label && (
                <button
                  onClick={() => {
                    setType(j.type);
                    setPickupGps(null);
                    setPickupText(j.pickup?.label ?? '');
                    setDropoffText(j.dropoff.label);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-neutral-800 text-sm font-semibold text-cyan-300"
                >
                  Book this trip again
                </button>
              )}
              {j.dropoff?.label && (repeatFor === j.id
                ? <RepeatTripForm trip={{ type: j.type, pickup: j.pickup?.label ?? '', dropoff: j.dropoff.label }} onDone={() => setRepeatFor(null)} />
                : <button onClick={() => setRepeatFor(j.id)} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 text-sm font-semibold">Repeat this trip</button>)}
              {i < 3 && <RateAndTip job={j} />}
              <ReportProblem job={j} />
              <TripMessages job={j} viewer="rider" />
              <TripReceipt job={j} />
              {j.status === 'completed' && <SplitFare job={j} />}
              {j.type === 'ride' && <SaveFavorite job={j} onSaved={reloadFavorites} />}
              {i < 5 && j.driverId && ['completed', 'cancelled'].includes(j.status) && <NeverMatch jobId={j.id} other="driver" />}
            </JobCard>
          ))}
        </div>
      )}
    </div>
  );
};

/** Zero-tolerance policy: a rider can report a driver they believe is impaired. The driver is taken off jobs at once. */
const ReportImpaired: React.FC<{ jobId: string }> = ({ jobId }) => {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (done) return <p role="status" className="text-sm text-cyan-200">{done}</p>;
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold text-amber-300">
        Report an impaired driver
      </button>
    );
  }
  const submit = async () => {
    setBusy(true);
    try {
      const r = await call<{ message: string }>(`/api/v1/jobs/${jobId}/report-impaired`, { note });
      setDone(r.message);
    } catch (e) {
      setDone((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2 p-3 rounded-xl bg-neutral-950 border border-amber-400/40">
      <p className="text-sm">If you are in danger, <a href="tel:911" className="underline font-bold">call 911</a> first.</p>
      <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="What did you notice? (optional)" className="w-full min-h-[72px] p-2 rounded-lg bg-neutral-900 border border-white/15 text-sm" />
      <button onClick={submit} disabled={busy} className="w-full min-h-[44px] rounded-xl bg-amber-400 text-neutral-950 font-bold text-sm">Send report</button>
    </div>
  );
};

export const NondiscriminationNotice: React.FC = () => <p className="text-[11px] text-neutral-500">{NONDISCRIMINATION_NOTICE}</p>;

/** Cancel button that first shows the reason choices and exactly what cancelling costs (often nothing). */
const CancelPanel: React.FC<{ job: Job; busy: boolean; onConfirm: (reason: string) => void }> = ({ job, busy, onConfirm }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>('changed_plans');
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, [open]);
  if (!open) {
    return (
      <button onClick={() => { setNow(Date.now()); setOpen(true); }} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold">
        {job.paymentStatus === 'paid' ? 'Cancel trip' : 'Cancel request'}
      </button>
    );
  }
  const q = riderCancelQuote(job, now, reason);
  const fee = job.paymentStatus === 'paid' ? q.feeCents : 0;
  return (
    <div className="p-3 rounded-xl bg-neutral-900 border border-white/10 space-y-2">
      <p className="text-sm font-semibold">Why are you cancelling?</p>
      <div className="space-y-1" role="radiogroup" aria-label="Reason">
        {CANCEL_REASONS.map((r) => (
          <label key={r.key} className="flex items-start gap-2 text-sm min-h-[36px]">
            <input type="radio" name={`reason-${job.id}`} checked={reason === r.key} onChange={() => setReason(r.key)} className="mt-1" />
            <span>{r.label}</span>
          </label>
        ))}
      </div>
      <p className={`text-sm ${fee > 0 ? 'text-amber-200' : 'text-emerald-200'}`}>
        {fee > 0 ? `Cancelling now costs ${money(fee)}. ${q.why} The rest is refunded.` : `${q.why}${job.paymentStatus === 'paid' ? ' You get a full refund.' : ''}`}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setOpen(false)} className="min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold">Keep my trip</button>
        <button onClick={() => onConfirm(reason)} disabled={busy} className="min-h-[44px] rounded-xl bg-red-500/90 text-white text-sm font-bold">
          {busy ? 'Cancelling…' : fee > 0 ? `Cancel (${money(fee)})` : 'Cancel (free)'}
        </button>
      </div>
      <p className="text-xs text-neutral-400">Free for 5 minutes after a driver accepts, free if your driver is 20+ minutes late, and always free if you don’t feel safe. Otherwise $5–$10, based on trip length and how far your driver has driven.</p>
    </div>
  );
};

type Prefs = { talk?: string; music?: string; genres?: string[]; textOnly?: boolean; temp?: string };

/** Rider's ride preferences: how much talking, music, and text-only (for riders who can't or prefer not to speak). */
const RidePrefs: React.FC<{ value: Prefs; onChange: (p: Prefs) => void }> = ({ value, onChange }) => {
  const v = { talk: value.talk ?? 'moderate', music: value.music ?? 'any', genres: value.genres ?? [], textOnly: value.textOnly === true, temp: value.temp ?? 'normal' };
  const set = (p: Partial<typeof v>) => onChange({ ...v, ...p });
  return (
    <div className="col-span-2 space-y-2 p-3 rounded-xl bg-neutral-950 border border-white/10">
      <p className="text-xs font-semibold text-neutral-300">Conversation</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="radiogroup" aria-label="Conversation">
        {TALK_LEVELS.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={v.talk === t.key} onClick={() => set({ talk: t.key })}
            className={`min-h-[40px] rounded-lg text-xs font-semibold ${v.talk === t.key ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>{t.label}</button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={v.textOnly} onChange={(e) => set({ textOnly: e.target.checked })} /> I’ll talk by text (my messages are translated and can be read aloud to the driver)</label>
      <p className="text-xs font-semibold text-neutral-300 pt-1">Cabin temperature</p>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Cabin temperature">
        {CABIN_TEMPS.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={v.temp === t.key} onClick={() => set({ temp: t.key })}
            className={`min-h-[40px] rounded-lg text-xs font-semibold ${v.temp === t.key ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>{t.label}</button>
        ))}
      </div>
      <p className="text-xs font-semibold text-neutral-300 pt-1">Music</p>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Music">
        {([['any', 'Driver’s choice'], ['none', 'No music'], ['genres', 'My picks']] as const).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={v.music === k} onClick={() => set({ music: k })}
            className={`min-h-[40px] rounded-lg text-xs font-semibold ${v.music === k ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>{label}</button>
        ))}
      </div>
      {v.music === 'genres' && (
        <div className="flex flex-wrap gap-1.5">
          {MUSIC_GENRES.map((g) => {
            const on = v.genres.includes(g);
            return (
              <button key={g} type="button" aria-pressed={on} disabled={!on && v.genres.length >= 5}
                onClick={() => set({ genres: on ? v.genres.filter((x) => x !== g) : [...v.genres, g] })}
                className={`min-h-[36px] px-3 rounded-full text-xs ${on ? 'bg-cyan-500 text-neutral-950 font-bold' : 'bg-neutral-900 text-neutral-300 disabled:opacity-40'}`}>{g}</button>
            );
          })}
          <span className="text-[11px] text-neutral-500 self-center">Up to 5</span>
        </div>
      )}
    </div>
  );
};
