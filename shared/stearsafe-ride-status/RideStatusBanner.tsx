// STEARSafe ride status banner for the other apps in the network
// (TEARSafe, T.E.A.R.S. Channel TV, TEA Radio, Jeanell Land Odyssey).
//
// It shows "Your STEARSafe ride: driver on the way" or "Pickup in 45 min" at the top of any app,
// for the person who is signed in. It only works when that app uses the SAME Firebase project
// and sign-in as STEARSafe (one STEARSafe account across every app). See README.md next to this file.
//
// Read-only: it never changes a trip. Tapping it opens STEARSafe.
import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where, type Firestore } from 'firebase/firestore';

type Status = 'awaiting_payment' | 'requested' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';

interface Trip {
  id: string;
  type: string;
  status: Status;
  pickupLabel: string;
  scheduledForMs: number | null;
  driverName?: string;
  driverPlate?: string;
}

const LABEL: Record<string, string> = {
  ride: 'Safe Ride',
  freight: 'Freight load',
  escort: 'Escort job',
  medical_courier: 'Medical courier',
};

const STATUS: Partial<Record<Status, string>> = {
  requested: 'finding a driver',
  accepted: 'driver on the way',
  arrived: 'driver has arrived',
  in_progress: 'in progress',
};

const LIVE: Status[] = ['requested', 'accepted', 'arrived', 'in_progress'];
const DAY = 24 * 60 * 60 * 1000;

/** Pick the one trip worth showing: a trip happening now, else the soonest booked within 24 hours. */
export function pickTrip(trips: Trip[], now = Date.now()): Trip | null {
  const live = trips.filter((t) => LIVE.includes(t.status));
  const happening = live.find((t) => t.status !== 'requested' && (!t.scheduledForMs || t.scheduledForMs - now < 60 * 60 * 1000));
  if (happening) return happening;
  const asap = live.find((t) => !t.scheduledForMs);
  if (asap) return asap;
  return (
    live
      .filter((t) => t.scheduledForMs && t.scheduledForMs - now <= DAY)
      .sort((a, b) => (a.scheduledForMs ?? 0) - (b.scheduledForMs ?? 0))[0] || null
  );
}

function soon(ms: number, now: number): string {
  const min = Math.round((ms - now) / 60000);
  if (min <= 0) return 'now';
  if (min < 60) return `in ${min} min`;
  return `at ${new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

export interface RideStatusBannerProps {
  db: Firestore;
  /** The signed-in user's Firebase uid, or null when signed out. */
  uid: string | null;
  /** Where tapping goes. Default: the STEARSafe web app (the phone opens the app if it is installed). */
  href?: string;
}

export const RideStatusBanner: React.FC<RideStatusBannerProps> = ({ db, uid, href = 'https://stearsafe.com' }) => {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!uid) {
      setTrips([]);
      return;
    }
    // Firestore rules let a rider read only their own trips, so this query is all an app can see.
    return onSnapshot(
      query(collection(db, 'jobs'), where('riderId', '==', uid)),
      (snap) =>
        setTrips(
          snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              type: String(x.type || 'ride'),
              status: x.status as Status,
              pickupLabel: x.pickup?.label || '',
              scheduledForMs: typeof x.scheduledForMs === 'number' ? x.scheduledForMs : null,
              driverName: x.driverName,
              driverPlate: x.driverPlate,
            };
          })
        ),
      () => setTrips([])
    );
  }, [db, uid]);

  const trip = pickTrip(trips, now);
  if (!trip) return null;

  const what = LABEL[trip.type] || 'Trip';
  const headline =
    trip.scheduledForMs && trip.scheduledForMs - now >= 60 * 60 * 1000
      ? `${what} pickup ${soon(trip.scheduledForMs, now)}`
      : `${what}: ${STATUS[trip.status] || 'active'}`;

  return (
    <a
      href={href}
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        margin: 8,
        borderRadius: 14,
        background: 'rgba(245, 158, 11, 0.12)',
        border: '1px solid rgba(251, 191, 36, 0.45)',
        color: '#fff',
        textDecoration: 'none',
        fontFamily: 'inherit',
        fontSize: 14,
        lineHeight: 1.3,
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 20 }}>🛡️</span>
      <span style={{ flex: 1 }}>
        <strong>STEARSafe · {headline}</strong>
        <br />
        <span style={{ opacity: 0.8, fontSize: 12 }}>
          {trip.driverName ? `${trip.driverName}${trip.driverPlate ? ` · ${trip.driverPlate}` : ''} · ` : ''}
          {trip.pickupLabel}
        </span>
      </span>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#fcd34d' }}>Open</span>
    </a>
  );
};
