// Valet mode on a Guard car (rules: shared/vehicle/valet.ts).
import React, { useEffect, useState } from 'react';
import { Loader2, MapPin, Timer } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { call } from './api';
import { auth } from './firebase';
import { mapsLink } from './location';
import { VALET } from '../../shared/vehicle/valet';

const btn = 'min-h-[44px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50';
const CHOICES = [10, 15, 20, 25, 30, 45, 60, 90, 120];

export type ValetInfo = { endsAtMs: number; minutes: number; status: 'active' | 'overtime' | 'locked'; armed: boolean } | null;

export const ValetPanel: React.FC<{
  vehicleId: string;
  tier: string | null;
  paired: boolean;
  locked: boolean;
  valet: ValetInfo;
  liveLoc: { lat: number; lng: number; atMs: number } | null;
  /** Passes the waiting command to a Bluetooth Guard module, if the phone is connected. */
  sendPending: () => Promise<unknown>;
  reload: () => void;
}> = ({ vehicleId, tier, paired, locked, valet, liveLoc, sendPending, reload }) => {
  const [minutes, setMinutes] = useState<number>(VALET.defaultMinutes);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [needReauth, setNeedReauth] = useState(false);
  const [password, setPassword] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!valet) return;
    const t = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(t);
  }, [valet]);
  if (!paired) return null;

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg('');
    try {
      if (needReauth) {
        const user = auth().currentUser;
        if (!user?.email) throw new Error('Please sign in again.');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
        await user.getIdToken(true);
        setNeedReauth(false);
        setPassword('');
      }
      const m = await fn();
      if (m) setMsg(m);
      reload();
    } catch (e) {
      const err = e as Error & { data?: { code?: string } };
      if (err.data?.code === 'reauth') setNeedReauth(true);
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const left = valet ? Math.max(0, Math.ceil((valet.endsAtMs - now) / 60_000)) : 0;
  return (
    <div className="p-3 rounded-xl bg-neutral-900 text-sm space-y-2">
      <div className="font-semibold flex items-center gap-2"><Timer className="w-4 h-4" /> Valet mode</div>
      {!valet ? (
        <>
          <p className="text-xs text-neutral-400">
            Give the valet a set time to park. When time is up and the car is parked with the engine off, the starter locks, so nobody can drive it until you unlock it.
            {tier === 'lte' ? ' You can see where your car is until you unlock it.' : ' With a Bluetooth-only module you won’t see the car’s location, and you’ll need to be at the car to unlock it.'}
          </p>
          <label className="block text-xs">Time to park
            <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3 text-sm">
              {CHOICES.map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </label>
          <button
            disabled={busy || (needReauth && !password)}
            onClick={() => run(async () => {
              const r = await call<{ message: string }>(`/api/v1/vehicles/${vehicleId}/valet/start`, { minutes });
              await sendPending().catch(() => undefined);
              return r.message;
            })}
            className={`${btn} w-full bg-cyan-500 text-neutral-950`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Hand to valet{locked ? ' (unlocks the car)' : ''}
          </button>
        </>
      ) : (
        <>
          <p className={valet.status === 'overtime' ? 'text-amber-300 font-semibold' : 'text-neutral-200'}>
            {valet.status === 'locked'
              ? 'Valet time is over and the car is parked and locked. Unlock it when you’re ready for your car.'
              : valet.status === 'overtime'
              ? 'Valet time is up, but the car is still running or moving. It locks as soon as it’s parked with the engine off.'
              : `${left} minute${left === 1 ? '' : 's'} left for the valet to park.`}
          </p>
          {liveLoc ? (
            <a href={mapsLink(liveLoc.lat, liveLoc.lng)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-cyan-300 underline">
              <MapPin className="w-4 h-4" /> Where my car is now ({new Date(liveLoc.atMs).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })})
            </a>
          ) : tier === 'lte' ? (
            <p className="text-xs text-neutral-400">Waiting for the car to check in with its location.</p>
          ) : null}
          <button
            disabled={busy || (needReauth && !password)}
            onClick={() => run(async () => {
              await call(`/api/v1/vehicles/${vehicleId}/unlock`);
              await sendPending().catch(() => undefined);
              return 'Unlock sent. Valet mode is off. The car can start once the Guard module confirms.';
            })}
            className={`${btn} w-full bg-emerald-500 text-neutral-950`}
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} I’m ready for my car (unlock)
          </button>
          <button onClick={() => run(async () => { await call(`/api/v1/vehicles/${vehicleId}/valet/end`, {}); return 'Valet mode cancelled.'; })} disabled={busy} className="text-xs underline text-neutral-400">
            Cancel valet mode without unlocking
          </button>
        </>
      )}
      {needReauth && <input type="password" className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm" placeholder="Your STEARSafe password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />}
      {msg && <p className="text-xs text-amber-200" role="status">{msg}</p>}
    </div>
  );
};
