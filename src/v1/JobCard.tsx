import React from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { JOB_TYPE_INFO, STATUS_TEXT, money, whenText, type Job } from './types';
import { DriverFace } from './TripExtras';
import { rideBadges } from './RideOptions';
import { ACCESS_OPTIONS } from '../../shared/trip/extras';
import { seatNote, cleanChildren } from '../../shared/trip/carSeats';
import { TALK_LEVELS, langByCode , CABIN_TEMPS } from '../../shared/language/languages';

const STEPS = ['requested', 'accepted', 'arrived', 'in_progress', 'completed'] as const;

export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

/** Details the driver/rider should see for each job type. */
export function detailLines(job: Job): string[] {
  const d = job.details as Record<string, unknown>;
  const out: string[] = [];
  if (job.type === 'ride') {
    out.push(`${d.passengers ?? 1} passenger(s)${d.wheelchair ? ' · wheelchair accessible needed' : ''}`);
    for (const o of ACCESS_OPTIONS) if (d[o.key]) out.push(o.driverNote);
    const seats = seatNote(cleanChildren(d.children));
    if (seats) out.push(seats);
    const p = (d.prefs ?? {}) as { talk?: string; music?: string; genres?: string[]; textOnly?: boolean; language?: string | null; temp?: string };
    const talk = TALK_LEVELS.find((t) => t.key === p.talk);
    if (talk && p.talk !== 'moderate') out.push(talk.driverNote);
    if (p.textOnly) out.push('Rider communicates by text: read their messages (they arrive in your language and can be read aloud).');
    const temp = CABIN_TEMPS.find((t) => t.key === p.temp);
    if (temp?.driverNote) out.push(temp.driverNote);
    if (p.music === 'none') out.push('No music, please.');
    if (p.music === 'genres' && p.genres?.length) out.push(`Music: ${p.genres.join(', ')}.`);
    const l = langByCode(p.language);
    if (l && l.code !== 'en') out.push(`Rider’s language: ${l.name}. Trip messages are translated automatically.`);
    out.push(...rideBadges(job));
  }
  if (job.type === 'freight') {
    if (d.loadDescription) out.push(`Load: ${d.loadDescription}`);
    if (d.weightLbs) out.push(`Weight: ${Number(d.weightLbs).toLocaleString()} lbs`);
    if (d.trailerType) out.push(`Trailer: ${d.trailerType}`);
    if (d.pickupWindow) out.push(`Pickup window: ${d.pickupWindow}`);
  }
  if (job.type === 'escort') {
    out.push(`Position: ${d.position === 'chase' ? 'Chase (rear)' : 'Lead (front)'}`);
    if (d.loadDimensions) out.push(`Load size: ${d.loadDimensions}`);
    if (d.permitNumber) out.push(`Permit #: ${d.permitNumber}`);
    if (d.travelDate) out.push(`Travel date: ${d.travelDate}`);
  }
  if (job.type === 'medical_courier') {
    if (d.itemType) out.push(`Item: ${d.itemType}`);
    if (d.temperatureControlled) out.push('Temperature controlled');
    out.push(d.signatureRequired === false ? 'No signature needed' : 'Signature required on delivery');
  }
  if (d.notes) out.push(`Notes: ${d.notes}`);
  return out;
}

export const JobCard: React.FC<{
  job: Job;
  viewer: 'rider' | 'driver';
  children?: React.ReactNode;
}> = ({ job, viewer, children }) => {
  const info = JOB_TYPE_INFO[job.type];
  const stepIndex = STEPS.indexOf(job.status as (typeof STEPS)[number]);
  const amount = viewer === 'driver' ? job.driverEarningsCents : job.fareCents;
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-neutral-400">{info.emoji} {info.label}</div>
          <div className="text-base font-bold">{STATUS_TEXT[job.status]}</div>
        </div>
        <div className="text-right">
          <div className="text-lg font-black text-emerald-300">{money(amount)}</div>
          <div className="text-[11px] text-neutral-400">
            {viewer === 'driver' ? (job.driverInsuranceCents ? `your earnings, after ${money(job.driverInsuranceCents)} trip insurance${job.insurancePayer === 'driver' ? ' (all of it, your choice)' : ' (your half)'}` : job.insurancePayer === 'company' ? 'your earnings · the rider’s company pays the trip insurance' : 'your earnings') : job.paymentStatus === 'refunded' ? 'refunded' : job.paymentStatus === 'paid' ? 'paid' : 'not paid'}
            {' · '}{job.miles} mi
          </div>
        </div>
      </div>

      {stepIndex >= 0 && (
        <div className="flex gap-1" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1.5 flex-1 rounded-full ${i <= stepIndex ? 'bg-cyan-400' : 'bg-neutral-700'}`} />
          ))}
        </div>
      )}

      {job.scheduledForMs && !['completed', 'cancelled'].includes(job.status) && (
        <div className="text-sm font-semibold text-amber-200">Scheduled pickup: {whenText(job.scheduledForMs)}</div>
      )}

      <div className="space-y-1.5 text-sm">
        <div className="flex gap-2"><MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /><span>{job.pickup?.label}</span></div>
        <div className="flex gap-2"><Navigation className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" /><span>{job.dropoff?.label}</span></div>
      </div>

      {viewer === 'rider' && job.driverId && (
        <div className="text-sm p-3 rounded-xl bg-neutral-950 border border-white/10 flex items-center gap-3">
          {!['completed', 'cancelled'].includes(job.status) && <DriverFace job={job} />}
          <div className="min-w-0">
            <span className="font-semibold">{job.driverName}</span>
            {job.driverRating ? <span className="text-amber-300"> · {job.driverRating} ★</span> : null}
            {job.driverVehicle && <> · {job.driverVehicle}</>}
            {job.driverPlate && <> · <span className="font-mono">{job.driverPlate}</span></>}
          </div>
        </div>
      )}
      {job.delivery && (
        <div className="text-xs text-emerald-300">Delivered to {job.delivery.receivedBy} · {new Date(job.delivery.atMs).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</div>
      )}
      {viewer === 'driver' && (
        <div className="text-sm text-neutral-300">
          For: <span className="font-semibold">{job.riderName}</span>
        </div>
      )}

      {detailLines(job).length > 0 && (
        <ul className="text-xs text-neutral-300 space-y-0.5">
          {detailLines(job).map((l) => <li key={l}>• {l}</li>)}
        </ul>
      )}
      {job.status === 'cancelled' && job.cancellation?.why && <p className="text-sm text-neutral-300">{job.cancellation.why}</p>}
      {children}
    </div>
  );
};
