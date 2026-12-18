import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, where, type DocumentData } from 'firebase/firestore';
import { db } from './firebase';
import type { Job, JobType, Profile } from './types';

function ms(v: unknown): number {
  if (v && typeof v === 'object' && 'toMillis' in v && typeof (v as { toMillis: unknown }).toMillis === 'function') {
    return (v as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function toJob(id: string, d: DocumentData): Job {
  return {
    id,
    type: d.type,
    status: d.status,
    riderId: d.riderId,
    riderName: d.riderName || 'Rider',
    driverId: d.driverId ?? null,
    driverName: d.driverName,
    driverVehicle: d.driverVehicle,
    driverPlate: d.driverPlate,
    pickup: d.pickup,
    dropoff: d.dropoff,
    miles: d.miles ?? 0,
    minutes: d.minutes ?? 0,
    fareCents: d.fareCents ?? 0,
    driverEarningsCents: d.driverEarningsCents ?? 0,
    seatFeeCents: typeof d.seatFeeCents === 'number' ? d.seatFeeCents : 0,
    insuranceCents: typeof d.insurance?.riderCents === 'number' ? d.insurance.riderCents : 0,
    driverInsuranceCents: typeof d.insurance?.driverCents === 'number' ? d.insurance.driverCents : 0,
    insurancePayer: d.insurance?.payer === 'driver' || d.insurance?.payer === 'company' ? d.insurance.payer : 'split',
    coveredByDriverCents: typeof d.insurance?.coveredByDriverCents === 'number' ? d.insurance.coveredByDriverCents : 0,
    bookingFeeCents: typeof d.bookingFeeCents === 'number' ? d.bookingFeeCents : 0,
    petFeeCents: typeof d.petFeeCents === 'number' ? d.petFeeCents : 0,
    discountCents: typeof d.discountCents === 'number' ? d.discountCents : 0,
    refundedCents: typeof d.refundedCents === 'number' ? d.refundedCents : 0,
    paymentStatus: d.paymentStatus ?? 'unpaid',
    checkoutUrl: typeof d.checkoutUrl === 'string' ? d.checkoutUrl : undefined,
    details: d.details ?? {},
    seatRequest: d.seatRequest && typeof d.seatRequest.checkoutUrl === 'string' ? { seat: d.seatRequest.seat, checkoutUrl: d.seatRequest.checkoutUrl } : undefined,
    scheduledForMs: typeof d.scheduledForMs === 'number' ? d.scheduledForMs : null,
    acceptedAtMs: typeof d.acceptedAtMs === 'number' ? d.acceptedAtMs : null,
    arrivedAtMs: typeof d.arrivedAtMs === 'number' ? d.arrivedAtMs : null,
    cancellation: d.cancellation && typeof d.cancellation === 'object' ? d.cancellation : null,
    createdAtMs: ms(d.createdAt) || Date.now(),
    completedAtMs: ms(d.completedAt) || undefined,
    priority: d.priority === true,
    requestedAtMs: typeof d.requestedAtMs === 'number' ? d.requestedAtMs : undefined,
    driverLoc:
      d.driverLoc && typeof d.driverLoc.lat === 'number' && typeof d.driverLoc.lng === 'number'
        ? { lat: d.driverLoc.lat, lng: d.driverLoc.lng, accM: typeof d.driverLoc.accM === 'number' ? d.driverLoc.accM : null, atMs: Number(d.driverLoc.atMs) || 0 }
        : null,
    riderReadyAtMs: typeof d.riderReadyAtMs === 'number' ? d.riderReadyAtMs : undefined,
    inProgressAtMs: typeof d.in_progressAtMs === 'number' ? d.in_progressAtMs : undefined,
    tripMiles: typeof d.tax?.tripMiles === 'number' ? d.tax.tripMiles : undefined,
    milesMeasured: d.tax?.milesMeasured === true,
    driverPhoto: typeof d.driverPhoto === 'string' && d.driverPhoto.startsWith('data:image/jpeg;base64,') ? d.driverPhoto : null,
    driverRating: typeof d.driverRating === 'number' ? d.driverRating : null,
    messages: Array.isArray(d.messages)
      ? d.messages
          .filter((m: any) => m && (m.from === 'rider' || m.from === 'driver') && typeof m.text === 'string')
          .map((m: any) => ({ from: m.from, text: String(m.text), atMs: Number(m.atMs) || 0, lang: typeof m.lang === 'string' ? m.lang : undefined, translated: m.translated && typeof m.translated.text === 'string' ? { lang: String(m.translated.lang), text: String(m.translated.text) } : undefined }))
      : [],
    rating: d.rating && typeof d.rating.stars === 'number' ? { stars: d.rating.stars, compliments: d.rating.compliments ?? [], comment: d.rating.comment ?? '', atMs: Number(d.rating.atMs) || 0 } : undefined,
    tip: d.tip && typeof d.tip.cents === 'number' ? { cents: d.tip.cents, status: d.tip.status === 'paid' ? 'paid' : 'pending' } : undefined,
    delivery: d.delivery && typeof d.delivery.receivedBy === 'string' ? { receivedBy: d.delivery.receivedBy, atMs: Number(d.delivery.atMs) || 0 } : undefined,
  };
}

const newestFirst = (a: Job, b: Job) => b.createdAtMs - a.createdAtMs;

/** Live profile for the signed-in user (null = no profile yet, undefined = loading). */
export function useProfile(uid: string | null): Profile | null | undefined {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) {
      setProfile(null);
      return;
    }
    return onSnapshot(
      doc(db(), 'users', uid),
      (snap) => setProfile(snap.exists() ? (snap.data() as Profile) : null),
      () => setProfile(null)
    );
  }, [uid]);
  return profile;
}

/** Live list of jobs where the user is the rider or the driver. */
export function useMyJobs(uid: string | null, as: 'riderId' | 'driverId'): Job[] {
  const [jobs, setJobs] = useState<Job[]>([]);
  useEffect(() => {
    if (!uid) {
      setJobs([]);
      return;
    }
    return onSnapshot(
      query(collection(db(), 'jobs'), where(as, '==', uid)),
      (snap) => setJobs(snap.docs.map((d) => toJob(d.id, d.data())).sort(newestFirst)),
      () => setJobs([])
    );
  }, [uid, as]);
  return jobs;
}

/** Live open jobs for an approved driver (one listener per approved job type). */
export function useOpenJobs(types: JobType[], enabled: boolean): Job[] {
  const [byType, setByType] = useState<Record<string, Job[]>>({});
  const key = types.slice().sort().join(',');
  useEffect(() => {
    if (!enabled || types.length === 0) {
      setByType({});
      return;
    }
    const unsubs = types.map((t) =>
      onSnapshot(
        query(collection(db(), 'jobs'), where('status', '==', 'requested'), where('type', '==', t)),
        (snap) => setByType((prev) => ({ ...prev, [t]: snap.docs.map((d) => toJob(d.id, d.data())) })),
        () => setByType((prev) => ({ ...prev, [t]: [] }))
      )
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  // Safe-way-home rides first (someone can't drive), then rider rewards priority (Silver and up), then newest.
  const rank = (j: Job) => ((j as Job & { safeWayHome?: boolean }).safeWayHome ? 2 : 0) + ((j as Job & { priorityRider?: boolean }).priorityRider ? 1 : 0);
  return Object.values(byType).flat().sort((a, b) => rank(b) - rank(a) || newestFirst(a, b));
}
