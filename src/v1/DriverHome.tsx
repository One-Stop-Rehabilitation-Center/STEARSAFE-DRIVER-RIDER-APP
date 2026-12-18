import React, { useEffect, useRef, useState } from 'react';
import { loadCare, CareReminder } from './VehicleCare';
import { EarningsPanel } from './EarningsPanel';
import { VehicleCheck } from './VehicleCheck';
import { needsContacts, CONTACTS_NEEDED_MSG } from './EmergencyContacts';
import { jobFitsRange, milesBetween } from '../../shared/vehicle/care';
import { Power, Loader2, Clock, UserCheck, ShieldAlert } from 'lucide-react';
import { call, authFetch } from './api';
import { PinEntry, TripEmergency } from './TripSafety';
import { PIN_JOB_TYPES } from '../../shared/safety/tripSafety';
import { noShowQuote, CANCEL_POLICY } from '../../shared/trip/cancellation';
import { JobCard, mapsLink } from './JobCard';
import { TaxSummary } from './TaxSummary';
import { DriverSeatCheck, DriverSeatsPanel } from './CarSeats';
import { cleanDriverSeats, cleanChildren } from '../../shared/trip/carSeats';
import { BiometricVerificationPanel } from '../components/BiometricVerificationPanel';
import {
  loadDriveTime,
  saveDriveTime,
  goOnline,
  goOffline,
  getStatus,
  formatDuration,
  type DriveTimeState,
} from '../lib/driveTime';
import { JOB_TYPE_INFO, isLaterScheduled, money, type Job, type Profile } from './types';
import { useOpenJobs } from './data';
import { PoolStops, nextPoolJob, PetSetting, FlightCard } from './RideOptions';
import { WeatherCard } from './WeatherCard';
import { CourtesySetting, InsuranceShareSetting } from './Favorites';
import { favoriteMayAccept, courtesyOffered } from '../../shared/trip/favorites';
import { cleanPet, driverTakesPet } from '../../shared/trip/rideOptions';
import { DriverMeetup, useShareDriverLocation } from './Meetup';
import { TripMessages, DeliveryProof, DriverPhotoSetup, ReportProblem } from './TripExtras';
import { SafetyCheck, useSafetyStatus } from './SafetyCheck';
import { DriverCompliance, DriverPayouts } from './DriverCompliance';
import { startLeg, endLeg, peekLeg, activeLeg } from './tripMeter';
import { currentFix } from './location';
import { canSeeJob } from '../../shared/safety/dispatchPriority';

const ACTIVE = ['accepted', 'arrived', 'in_progress'];
const NEXT_LABEL: Record<string, { status: string; label: string }> = {
  accepted: { status: 'arrived', label: "I've arrived" },
  arrived: { status: 'in_progress', label: 'Start trip' },
  in_progress: { status: 'completed', label: 'Complete trip' },
};

interface Props {
  profile: Profile;
  myJobs: Job[];
  speak: (t: string, lang?: string) => void;
  onEditProfile: () => void;
  /** Signed-in user, so a driver never sees their own ride requests as open jobs. */
  uid?: string;
  /** Hands-free mode: typing is off, quick replies only. */
  handsFree?: boolean;
}

export const DriverHome: React.FC<Props> = ({ profile, myJobs, speak, onEditProfile, uid, handsFree = false }) => {
  const approved = profile.driverStatus === 'approved';
  const verified = profile.identityVerified === true;
  const approvedTypes = profile.approvedDriverTypes || [];
  // Voice safety check: at the start of duty and every 2 hours (patent claim 1).
  const safety = useSafetyStatus(approved);
  const safetyCleared = !!safety.status && !safety.status.due.due;
  const tier = safety.status?.tier ?? 'none';

  // Two-hour continuous driving rule (stored on this phone only)
  const [driveTime, setDriveTime] = useState<DriveTimeState>(() => loadDriveTime());
  const [now, setNow] = useState(Date.now());
  const isOnline = driveTime.onlineSinceMs !== null;
  const status = getStatus(driveTime, now);
  const breakNeeded = status.kind === 'break_required' || status.kind === 'on_break';
  const announced = useRef('');

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => saveDriveTime(driveTime), [driveTime]);
  useEffect(() => {
    const key = `${status.kind}:${driveTime.onlineSinceMs ?? 'off'}`;
    if (announced.current === key) return;
    if (status.kind === 'warning') {
      announced.current = key;
      speak('About fifteen minutes of driving left before your required fifteen-minute break.');
    } else if (status.kind === 'break_required') {
      announced.current = key;
      speak('You have driven for two hours. Finish your current job, then take a fifteen-minute break. New jobs are paused.');
    }
  }, [status.kind, driveTime.onlineSinceMs, speak]);

  // A shared ride has two jobs: the buttons act on whichever rider's stop is next.
  const active = nextPoolJob(myJobs, myJobs.find((j) => ACTIVE.includes(j.status) && !isLaterScheduled(j)));
  useShareDriverLocation(active);
  const upcoming = myJobs
    .filter((j) => isLaterScheduled(j))
    .sort((a, b) => (a.scheduledForMs ?? 0) - (b.scheduledForMs ?? 0));
  const canSeeJobs = approved && isOnline && !breakNeeded && !active && verified && safetyCleared;
  const open = useOpenJobs(approvedTypes, approved && isOnline);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showVerify, setShowVerify] = useState(false);
  const [tolls, setTolls] = useState('');
  const [receivedBy, setReceivedBy] = useState('');
  const [seatsBuckled, setSeatsBuckled] = useState(false);
  const [pin, setPin] = useState('');
  const [parking, setParking] = useState('');
  // Show priority jobs only once they have opened to this driver's tier (the server enforces it too).
  const visibleOpen = open.filter((j) => j.riderId !== uid).filter((j) => !j.priority || canSeeJob(tier, true, j.requestedAtMs ?? j.createdAtMs, now)).filter((j) => driverTakesPet(profile.acceptsPets, cleanPet((j.details as Record<string, unknown>)?.pet)))
    .filter((j) => favoriteMayAccept(j, uid ?? '', now));

  // Resume GPS mileage if the app was closed mid-job (patent claim 3).
  useEffect(() => {
    if (!active) return;
    const want = active.status === 'accepted' ? 'pickup' : active.status === 'in_progress' ? 'trip' : null;
    const cur = activeLeg();
    if (want && (!cur || cur.jobId !== active.id || cur.leg !== want)) void startLeg(active.id, want);
  }, [active?.id, active?.status]);

  const toggleOnline = () => {
    const t = Date.now();
    setNow(t);
    if (isOnline) {
      setDriveTime((p) => goOffline(p, t));
      return;
    }
    if (!safetyCleared) {
      setError(safety.status?.due.reason || 'Take your voice safety check before going online.');
      return;
    }
    const next = goOnline(driveTime, t);
    if (getStatus(next, t).kind === 'break_required') {
      const left = getStatus(driveTime, t);
      setError(`Your break isn't finished. Please rest ${left.kind === 'on_break' ? Math.ceil(left.breakRemainingMs / 60000) : 15} more minutes.`);
      return;
    }
    setError(null);
    setDriveTime(next);
  };

  const accept = async (job: Job, courtesy = false) => {
    setBusyId(job.id);
    setError(null);
    try {
      if (needsContacts()) { window.alert(CONTACTS_NEEDED_MSG); return; }
      const fix = await currentFix().catch(() => null);
      // Range check (old builds' low-fuel / EV range alert): warn if the job won't fit what the driver said is left.
      const care = loadCare();
      const fit = jobFitsRange({
        rangeMiles: care.rangeMiles,
        readAtMs: care.readAtMs,
        toPickupMiles: fix ? milesBetween(fix, job.pickup) * 1.25 : 0,
        tripMiles: Number(job.miles) || 0,
        fuel: care.fuel,
      });
      if (!fit.fits && !window.confirm(`${fit.message}\n\nAccept anyway?`)) return;
      await call(`/api/v1/jobs/${job.id}/accept`, { ...(fix ? { lat: fix.lat, lng: fix.lng } : {}), courtesy });
      await startLeg(job.id, 'pickup').catch(() => {});
      speak(`Job accepted. Head to ${job.pickup.label}.`);
    } catch (err) {
      setError((err as Error).message);
      if ((err as { data?: { code?: string } }).data?.code === 'safety_check') void safety.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const advance = async (job: Job) => {
    const next = NEXT_LABEL[job.status];
    if (!next) return;
    setBusyId(job.id);
    setError(null);
    try {
      // Patent claim 3: send the GPS miles for the leg that just ended, and tolls/parking at drop-off.
      let trip: Record<string, unknown> | undefined;
      if (next.status === 'arrived' || next.status === 'completed') {
        trip = { ...peekLeg(job.id) };
        if (next.status === 'completed') {
          trip.tollsCents = Math.round((parseFloat(tolls) || 0) * 100);
          trip.parkingCents = Math.round((parseFloat(parking) || 0) * 100);
        }
      }
      await call(`/api/v1/jobs/${job.id}/status`, { status: next.status, trip, ...(next.status === 'in_progress' ? { seatsBuckled, pin } : {}), ...(next.status === 'completed' ? { delivery: { receivedBy } } : {}) });
      if (next.status === 'arrived' || next.status === 'completed') await endLeg(job.id);
      if (next.status === 'in_progress') await startLeg(job.id, 'trip').catch(() => {});
      if (next.status === 'in_progress') setSeatsBuckled(false);
      if (next.status === 'completed') {
        setTolls('');
        setParking('');
        setReceivedBy('');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Account status */}
      {profile.driverStatus === 'pending' && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 text-sm space-y-1">
          <div className="font-bold text-amber-200">Your driver application is being reviewed</div>
          <p className="text-amber-100/80">
            STEARSafe checks your license, insurance and background before you can accept jobs.
            You applied for: {(profile.requestedDriverTypes || []).map((t) => JOB_TYPE_INFO[t].label).join(', ') || '—'}.
          </p>
          <button onClick={onEditProfile} className="text-cyan-300 underline text-sm">Edit driver details</button>
        </div>
      )}
      {profile.driverStatus === 'suspended' && (
        <div className="p-4 rounded-2xl bg-red-500/10 border border-red-400/40 text-sm text-red-100">
          Your driver account is paused. Please contact STEARSafe support at (313) 510-3610.
        </div>
      )}

      {/* ID verification */}
      <button
        onClick={() => setShowVerify((v) => !v)}
        className={`w-full p-3 rounded-2xl border flex items-center gap-3 text-left ${verified ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-amber-500/40 bg-amber-500/5'}`}
      >
        <UserCheck className={`w-5 h-5 ${verified ? 'text-emerald-300' : 'text-amber-300'}`} />
        <div className="flex-1">
          <div className="text-sm font-bold">Face & ID verification</div>
          <div className="text-xs text-neutral-400">{verified ? 'Verified' : 'Required before you can accept jobs · tap to verify'}</div>
        </div>
      </button>
      {showVerify && !verified && (
        <BiometricVerificationPanel
          subject="driver"
          fetcher={authFetch}
          basePath="/api/v1/verification"
          hideVoice
          onVerified={() => {
            setShowVerify(false);
            speak('Your face and ID are verified.');
          }}
        />
      )}

      {/* Michigan TNC requirements: background check, driving record, age, inspection */}
      {approved && <DriverCompliance />}
      {approved && <DriverPayouts />}

      {/* Voice safety check (patent claims 1, 2 and 4) */}
      <CareReminder onOpen={() => window.dispatchEvent(new Event('stearsafe:open-care'))} speak={speak} />
      {approved && <VehicleCheck profile={profile} speak={speak} />}
      {approved && safety.status && <SafetyCheck status={safety.status} setStatus={safety.setStatus} speak={speak} />}

      {/* Online + 2-hour rule */}
      <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="w-4 h-4 text-cyan-300" />
            <span>
              Driving {formatDuration(status.drivenMs)} of 2h 00m
              {status.kind === 'warning' && ` · ${formatDuration(status.remainingMs)} left`}
            </span>
          </div>
          <button
            onClick={toggleOnline}
            disabled={!approved}
            className={`min-h-[44px] px-4 rounded-xl font-bold text-sm flex items-center gap-2 disabled:opacity-40 ${isOnline ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-800 text-white'}`}
          >
            <Power className="w-4 h-4" /> {isOnline ? 'Online' : 'Go online'}
          </button>
        </div>
        {breakNeeded && (
          <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-sm">
            <div className="font-bold">Time for a 15-minute break</div>
            {status.kind === 'on_break'
              ? `You can go back online in ${Math.ceil(status.breakRemainingMs / 60000)} minutes.`
              : 'You have driven 2 hours straight. Finish any current job, then go offline for 15 minutes. New jobs are paused.'}
          </div>
        )}
      </div>

      {approved && !profile.photo && !handsFree && <DriverPhotoSetup profile={profile} compact />}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      {/* Active job */}
      {isOnline && !active && <WeatherCard tall={approvedTypes.some((t) => t === 'freight' || t === 'escort')} />}
      {active && (
        <JobCard job={active} viewer="driver">
          {Number.isFinite(active.dropoff?.lat) && <WeatherCard compact tall={active.type === 'freight' || active.type === 'escort'} at={{ lat: active.dropoff.lat, lng: active.dropoff.lng, label: 'At the drop-off' }} />}
          <PoolStops jobs={myJobs} />
          <FlightCard job={active} />
          <DriverMeetup job={active} speak={speak} />
          <TripMessages job={active} viewer="driver" handsFree={handsFree} speak={speak} />
          <DeliveryProof job={active} value={receivedBy} onChange={setReceivedBy} />
          {active.status === 'in_progress' && (
            <div className="grid grid-cols-2 gap-2 mb-2">
              <label className="text-xs text-neutral-400">Tolls paid ($)
                <input inputMode="decimal" value={tolls} onChange={(e) => setTolls(e.target.value)} className="mt-1 w-full min-h-[40px] px-2 rounded-lg bg-neutral-950 border border-white/15 text-sm text-white" />
              </label>
              <label className="text-xs text-neutral-400">Parking paid ($)
                <input inputMode="decimal" value={parking} onChange={(e) => setParking(e.target.value)} className="mt-1 w-full min-h-[40px] px-2 rounded-lg bg-neutral-950 border border-white/15 text-sm text-white" />
              </label>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={mapsLink(
                active.status === 'in_progress' ? active.dropoff.lat : active.pickup.lat,
                active.status === 'in_progress' ? active.dropoff.lng : active.pickup.lng
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[48px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center"
            >
              Navigate
            </a>
            <button
              onClick={() => advance(active)}
              disabled={busyId === active.id || (active.status === 'arrived' && cleanChildren(active.details?.children).length > 0 && !seatsBuckled) || (active.status === 'arrived' && PIN_JOB_TYPES.includes(active.type) && pin.length !== 4)}
              className="min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold text-sm flex items-center justify-center gap-2"
            >
              {busyId === active.id && <Loader2 className="w-4 h-4 animate-spin" />}
              {NEXT_LABEL[active.status]?.label}
            </button>
          </div>
          {active.status === 'arrived' && active.type === 'ride' && <DriverSeatCheck job={active} buckled={seatsBuckled} onBuckled={setSeatsBuckled} mySeats={cleanDriverSeats(profile.carSeats)} />}
          {active.status === 'arrived' && PIN_JOB_TYPES.includes(active.type) && <PinEntry value={pin} onChange={setPin} />}
          {active.status === 'arrived' && <NoShowButton job={active} />}
          {['accepted', 'arrived', 'in_progress'].includes(active.status) && <TripEmergency jobId={active.id} />}
        </JobCard>
      )}

      {upcoming.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">Your upcoming scheduled jobs</h3>
          {upcoming.map((j) => <JobCard key={j.id} job={j} viewer="driver" />)}
        </div>
      )}

      {/* Open jobs */}
      {approved && !active && (
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-neutral-300">
            Open jobs · {approvedTypes.map((t) => JOB_TYPE_INFO[t].emoji).join(' ')}
          </h3>
          {!isOnline && <p className="text-sm text-neutral-400">Go online to see jobs near you.</p>}
          {isOnline && verified && !safetyCleared && (
            <p className="text-sm text-amber-300 flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Pass your voice safety check to see and accept jobs.</p>
          )}
          {isOnline && !verified && (
            <p className="text-sm text-amber-300 flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Finish face & ID verification to see and accept jobs.</p>
          )}
          {canSeeJobs && visibleOpen.length === 0 && <p className="text-sm text-neutral-400">No open jobs right now. We'll show new ones here as they come in.</p>}
          {canSeeJobs &&
            visibleOpen.map((job) => (
              <JobCard key={job.id} job={job} viewer="driver">
                {job.priority && <div className="mb-2 text-xs font-bold text-amber-300">Priority job · opened to safety tier {tier} first</div>}
                {job.type === 'ride' && courtesyOffered((job as Job & { baseFareCents?: number }).baseFareCents ?? job.fareCents, true, profile.courtesyItems ?? []) ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => accept(job, true)} disabled={busyId === job.id} className="min-h-[48px] rounded-xl bg-emerald-500 text-neutral-950 font-black flex items-center justify-center gap-2 text-sm">
                      {busyId === job.id && <Loader2 className="w-4 h-4 animate-spin" />} Accept with complimentary items
                    </button>
                    <button onClick={() => accept(job, false)} disabled={busyId === job.id} className="min-h-[48px] rounded-xl bg-emerald-700 text-white font-black text-sm">
                      Accept without
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => accept(job)}
                    disabled={busyId === job.id}
                    className="w-full min-h-[48px] rounded-xl bg-emerald-500 text-neutral-950 font-black flex items-center justify-center gap-2"
                  >
                    {busyId === job.id && <Loader2 className="w-4 h-4 animate-spin" />} Accept job
                  </button>
                )}
              </JobCard>
            ))}
        </div>
      )}

      {approved && <DriverSeatsPanel initial={profile.carSeats} />}
      {approved && <PetSetting accepts={profile.acceptsPets === true} />}
      {approved && <CourtesySetting initial={profile.courtesyItems ?? []} />}
      {approved && <InsuranceShareSetting initial={profile.payAllInsurance === true} />}
      {myJobs.filter((j) => ((j as Job & { lostItemUntilMs?: number }).lostItemUntilMs ?? 0) > Date.now()).map((j) => (
        <section key={`lost-${j.id}`} aria-label="Lost item" className="rounded-2xl bg-amber-950 border border-amber-500 p-3 space-y-2">
          <p className="font-bold text-sm">Lost item reported on your trip to {j.dropoff?.label ?? 'drop-off'}</p>
          <TripMessages job={j} viewer="driver" handsFree={handsFree} speak={speak} />
        </section>
      ))}
      <EarningsPanel jobs={myJobs} />
      {myJobs.some((j) => j.status === 'completed') && (
        <details className="rounded-2xl bg-neutral-900 border border-white/10 p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Recent trips — report a problem or found item</summary>
          {myJobs.filter((j) => j.status === 'completed').slice(0, 5).map((j) => (
            <div key={`rp-${j.id}`} className="mt-2 border-t border-white/5 pt-2">
              <p className="text-neutral-300">{j.completedAtMs ? new Date(j.completedAtMs).toLocaleString() : ''} · {j.pickup?.label} → {j.dropoff?.label}</p>
              <ReportProblem job={j} />
            </div>
          ))}
        </details>
      )}
      <TaxSummary jobs={myJobs} />
    </div>
  );
};

/** After waiting 10 minutes at the pickup, the driver can cancel as a no-show; the no-show fee goes to them. */
const NoShowButton: React.FC<{ job: Job }> = ({ job }) => {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 15000);
    return () => window.clearInterval(t);
  }, []);
  const q = noShowQuote(job, now);
  const mark = async () => {
    if (!window.confirm(`Mark the rider as a no-show? The trip is cancelled and you receive ${money(q.feeCents)}.`)) return;
    setBusy(true);
    setMsg(null);
    try {
      await call(`/api/v1/jobs/${job.id}/status`, { status: 'no_show' });
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-1">
      <button onClick={mark} disabled={!q.allowed || busy} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold disabled:opacity-50">
        {q.allowed ? `Rider didn’t show (${money(q.feeCents)} to you)` : `Rider didn’t show: available in ${Math.max(1, Math.ceil(q.waitLeftMs / 60000))} min`}
      </button>
      <p className="text-xs text-neutral-400">Please wait {CANCEL_POLICY.noShowWaitMin} minutes and message the rider before marking a no-show.</p>
      {msg && <p role="alert" className="text-xs text-red-300">{msg}</p>}
    </div>
  );
};
