import React, { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { call } from './api';
import type { Job } from './types';
import { atMeetup, feetApart, firstName, driverReadyMessage, driverArrivedMessage, pickupArrivedMessage, READY_CHECK_TYPES, RIDER_PROMPT, SHARE_DRIVER_LOCATION, type LocFix } from '../../shared/safety/meetup';

/** Calls back with each GPS reading; returns a stop function. Native app uses Capacitor, the web uses the browser. */
function watchFix(onFix: (f: LocFix) => void): () => void {
  let id: string | number | null = null;
  let stopped = false;
  (async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const w = await Geolocation.watchPosition({ enableHighAccuracy: true }, (p) => {
          if (p) onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accM: p.coords.accuracy ?? null, atMs: Date.now() });
        });
        if (stopped) await Geolocation.clearWatch({ id: w });
        else id = w;
      } else if ('geolocation' in navigator) {
        id = navigator.geolocation.watchPosition(
          (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accM: p.coords.accuracy ?? null, atMs: Date.now() }),
          () => undefined,
          { enableHighAccuracy: true, maximumAge: 5000 }
        );
      }
    } catch {
      /* location off: the rider can still use "I'm at the car" */
    }
  })();
  return () => {
    stopped = true;
    if (typeof id === 'string') void Geolocation.clearWatch({ id });
    else if (typeof id === 'number') navigator.geolocation.clearWatch(id);
  };
}

function say(text: string) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  } catch {
    /* ignore */
  }
}

/** Driver: share position with the rider's app on the way to pickup (every 5 s at most). */
export function useShareDriverLocation(job: Job | null | undefined) {
  const jobId = job && SHARE_DRIVER_LOCATION.includes(job.status) ? job.id : null;
  useEffect(() => {
    if (!jobId) return;
    let last = 0;
    return watchFix((f) => {
      if (f.atMs - last < 5000) return;
      last = f.atMs;
      call(`/api/v1/jobs/${jobId}/driver-location`, { lat: f.lat, lng: f.lng, accuracy: f.accM }).catch(() => undefined);
    });
  }, [jobId]);
}

/** Rider: "Are you ready to ride STEARSafe?" when they reach the driver. */
export const RiderMeetup: React.FC<{ job: Job }> = ({ job }) => {
  const [me, setMe] = useState<LocFix | null>(null);
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dismissedAt = useRef(0);
  const ready = !!job.riderReadyAtMs;
  const driver = job.driverLoc ? { lat: job.driverLoc.lat, lng: job.driverLoc.lng, accM: job.driverLoc.accM, atMs: job.driverLoc.atMs } : null;
  const close = atMeetup(me, driver, now);

  useEffect(() => (ready ? undefined : watchFix(setMe)), [ready]);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 3000);
    return () => window.clearInterval(t);
  }, []);

  // Ask automatically once the phones are together (again a minute after "Not yet").
  useEffect(() => {
    if (!ready && close && !open && Date.now() - dismissedAt.current > 60_000) setOpen(true);
  }, [close, ready, open]);
  useEffect(() => {
    if (open) say(RIDER_PROMPT);
  }, [open]);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await call(`/api/v1/jobs/${job.id}/rider-ready`);
      setOpen(false);
      say('Thank you. Buckle up and enjoy your STEARSafe ride.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const driverName = firstName(job.driverName) === 'your rider' ? 'your driver' : firstName(job.driverName);

  if (ready) {
    return (
      <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-400/40 flex items-center gap-2 text-sm" role="status">
        <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" /> You’re checked in. {driverName === 'your driver' ? 'Your driver' : driverName} knows you’re ready to ride STEARSafe.
      </div>
    );
  }

  return (
    <>
      <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 flex items-center justify-between gap-3">
        <span className="text-sm text-neutral-300 flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="truncate">
            {me && driver ? (close ? 'You’re at your driver.' : `Your driver is about ${feetApart(me, driver)} ft away.`) : job.status === 'arrived' ? 'Your driver has arrived.' : 'Your driver is on the way.'}
          </span>
        </span>
        <button onClick={() => setOpen(true)} className="min-h-[44px] px-3 rounded-xl bg-neutral-800 text-sm font-semibold shrink-0">I’m at the car</button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={RIDER_PROMPT}>
          <div className="w-full max-w-sm rounded-3xl bg-neutral-950 border border-cyan-400/50 p-6 space-y-4 text-center">
            <ShieldCheck className="w-12 h-12 text-cyan-300 mx-auto" />
            <h2 className="text-2xl font-black">{RIDER_PROMPT}</h2>
            <p className="text-sm text-neutral-300">
              Check that the car and driver match your app{job.driverVehicle ? `: ${job.driverVehicle}` : ''}. When you say yes, {driverName} is told you’re ready.
            </p>
            {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
            <button onClick={confirm} disabled={busy} autoFocus className="w-full min-h-[56px] rounded-2xl bg-cyan-500 text-neutral-950 text-lg font-black">
              {busy ? 'One moment…' : 'Yes, I’m ready'}
            </button>
            <button onClick={() => { dismissedAt.current = Date.now(); setOpen(false); }} className="w-full min-h-[48px] rounded-2xl bg-neutral-800 font-semibold">
              Not yet
            </button>
          </div>
        </div>
      )}
    </>
  );
};

/** Driver: hear the rider's name on arrival, and that the rider depends on them once they confirm. */
export const DriverMeetup: React.FC<{ job: Job; speak: (t: string) => void }> = ({ job, speak }) => {
  const spokenArrived = useRef<string | null>(null);
  const spokenReady = useRef<string | null>(null);
  useEffect(() => {
    if (job.status === 'arrived' && spokenArrived.current !== job.id) {
      spokenArrived.current = job.id;
      speak(READY_CHECK_TYPES.includes(job.type) ? driverArrivedMessage(job.riderName) : pickupArrivedMessage(job.riderName));
    }
  }, [job.status, job.id, job.riderName, speak]);
  useEffect(() => {
    if (job.riderReadyAtMs && spokenReady.current !== job.id) {
      spokenReady.current = job.id;
      speak(driverReadyMessage(job.riderName));
    }
  }, [job.riderReadyAtMs, job.id, job.riderName, speak]);

  if (!SHARE_DRIVER_LOCATION.includes(job.status) || !READY_CHECK_TYPES.includes(job.type)) return null;
  const name = firstName(job.riderName);
  return job.riderReadyAtMs ? (
    <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-400/40 text-sm" role="status">
      <span className="font-bold text-emerald-200">{driverReadyMessage(job.riderName)}</span>
    </div>
  ) : (
    <div className="p-3 rounded-xl bg-neutral-950 border border-white/10 text-sm text-neutral-300">
      Your rider is <span className="font-bold text-white">{name}</span>. When you meet, {name === 'your rider' ? 'they' : name} will be asked “{RIDER_PROMPT}”
    </div>
  );
};
