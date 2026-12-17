// "How's your ride?" — a quiet card on the rider's phone during the trip. No sound; the driver isn't told.
import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { call } from './api';
import { checkInDue } from '../../shared/safety/rideCheckIn';
import { loadContacts, buildSmsHref } from '../components/SOSEmergencyAlert';
import type { Job } from './types';

export const RideCheckIn: React.FC<{ job: Job }> = ({ job }) => {
  const [now, setNow] = useState(Date.now());
  const [lastAnswer, setLastAnswer] = useState<number | null>(null);
  const [help, setHelp] = useState(false);
  const [where, setWhere] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const due = checkInDue(job.inProgressAtMs, lastAnswer, now);
  if (!due && !help) return null;

  const answer = (a: 'ok' | 'help') => {
    setLastAnswer(Date.now());
    if (a === 'help') {
      setHelp(true);
      navigator.geolocation?.getCurrentPosition((p) => {
        const loc = { lat: p.coords.latitude, lng: p.coords.longitude };
        setWhere(loc);
        void call(`/api/v1/jobs/${job.id}/checkin`, { answer: 'help', ...loc }).catch(() => {});
      }, () => void call(`/api/v1/jobs/${job.id}/checkin`, { answer: 'help' }).catch(() => {}), { enableHighAccuracy: true, timeout: 8000 });
    } else void call(`/api/v1/jobs/${job.id}/checkin`, { answer: 'ok' }).catch(() => {});
  };

  if (help) {
    const contacts = loadContacts();
    const map = where ? ` https://maps.google.com/?q=${where.lat},${where.lng}` : '';
    const text = `I need help. I'm in a STEARSafe ride: ${job.driverName ?? 'driver'}, ${job.driverVehicle ?? ''} ${job.driverPlate ? `plate ${job.driverPlate}` : ''}, going to ${job.dropoff?.label ?? 'my destination'}.${map}`;
    return (
      <div className="p-4 rounded-2xl bg-neutral-900 border border-red-400/50 space-y-2" role="alert">
        <div className="font-bold">We’ve told the STEARSafe safety team.</div>
        <p className="text-sm text-neutral-300">Your driver was not told. Choose what you need:</p>
        <a href="tel:911" className="block w-full min-h-[48px] leading-[48px] text-center rounded-xl bg-red-600 font-black">Call 911</a>
        {contacts.length > 0
          ? <a href={buildSmsHref(contacts.map((c) => c.phone), text)} className="block w-full min-h-[48px] leading-[48px] text-center rounded-xl bg-neutral-800 font-bold">Text my emergency contacts</a>
          : <p className="text-xs text-neutral-400">Add emergency contacts with the SOS button so you can text them in one tap.</p>}
        <button onClick={() => setHelp(false)} className="w-full min-h-[44px] rounded-xl text-sm text-neutral-300">I’m OK now</button>
      </div>
    );
  }
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-2">
      <div className="font-bold flex items-center gap-2"><ShieldCheck className="w-5 h-5 text-emerald-300" /> How’s your ride?</div>
      <p className="text-xs text-neutral-400">Only you see this. Your driver isn’t told what you choose.</p>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => answer('ok')} className="min-h-[48px] rounded-xl bg-emerald-500 text-neutral-950 font-bold">All good</button>
        <button onClick={() => answer('help')} className="min-h-[48px] rounded-xl bg-neutral-800 font-bold">I need help</button>
      </div>
    </div>
  );
};
