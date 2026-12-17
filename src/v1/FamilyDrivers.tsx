// Family and guest drivers for a Guard-protected car (rules: shared/vehicle/familyDrivers.ts).
import React, { useEffect, useRef, useState } from 'react';
import { Car, Loader2, Lock, LockOpen, Share2, Trash2, UserPlus } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { call } from './api';
import { auth } from './firebase';
import { connectGuard, type GuardLink } from './guardModule';
import { FAMILY_DRIVERS } from '../../shared/vehicle/familyDrivers';

const btn = 'min-h-[44px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50';
const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-sm';
const day = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export type FamilyCar = { id: string; nickname: string; make?: string; model?: string; plate?: string; locked: boolean; pendingCommandId: string | null; guard: { paired: boolean; tier: string | null }; untilMs: number | null };

/** Owner: who else can lock and unlock this car. */
export const FamilyDriversPanel: React.FC<{ vehicleId: string; drivers: { uid: string; firstName: string; untilMs: number | null }[]; reload: () => void }> = ({ vehicleId, drivers, reload }) => {
  const [open, setOpen] = useState(false);
  const [until, setUntil] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const invite = async () => {
    setBusy(true);
    setMsg('');
    try {
      const untilMs = until ? new Date(`${until}T23:59`).getTime() : null;
      const r = await call<{ link: string }>(`/api/v1/vehicles/${vehicleId}/family/invite`, { untilMs });
      setLink(r.link);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!link) return;
    const text = 'I added you as a driver of my car in STEARSafe. Open this link to accept (it works for 48 hours):';
    try {
      if (navigator.share) return void (await navigator.share({ title: 'Drive my car', text, url: link }));
      await navigator.clipboard.writeText(`${text} ${link}`);
      setMsg('Link copied. Paste it in a text.');
    } catch { /* closed */ }
  };
  const remove = async (uid: string, name: string) => {
    if (!window.confirm(`Remove ${name}? They won't be able to lock or unlock this car anymore.`)) return;
    await call(`/api/v1/vehicles/${vehicleId}/family/${uid}/remove`, {}).catch((e) => setMsg((e as Error).message));
    reload();
  };
  return (
    <div className="p-3 rounded-xl bg-neutral-900 text-sm space-y-2">
      <div className="font-semibold">Family and guest drivers</div>
      <p className="text-xs text-neutral-400">People you add can lock and unlock this car from their own STEARSafe app. Only adults. Their voice safety check still applies: if it fails, they can’t unlock it.</p>
      {drivers.length === 0 && <p className="text-xs text-neutral-400">Only you.</p>}
      {drivers.map((d) => (
        <div key={d.uid} className="flex items-center justify-between gap-2 text-xs">
          <span>{d.firstName}{d.untilMs ? ` · until ${day(d.untilMs)}` : ''}</span>
          <button onClick={() => void remove(d.uid, d.firstName)} aria-label={`Remove ${d.firstName}`} className="min-w-[44px] min-h-[44px] flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
        </div>
      ))}
      {!open ? (
        drivers.length < FAMILY_DRIVERS.max && <button onClick={() => setOpen(true)} className="text-xs text-cyan-300 underline flex items-center gap-1"><UserPlus className="w-3 h-3" /> Add a family or guest driver</button>
      ) : !link ? (
        <div className="space-y-2">
          <label className="block text-xs">End date (optional)
            <input type="date" className={input} value={until} onChange={(e) => setUntil(e.target.value)} />
          </label>
          <button onClick={invite} disabled={busy} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Make an invite link</button>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-neutral-300">Send this link only to the person you’re adding. It works once, for 48 hours.</p>
          <button onClick={() => void send()} className={`${btn} w-full bg-neutral-800`}><Share2 className="w-4 h-4" /> Send the invite</button>
          <button onClick={() => { setLink(null); setOpen(false); }} className="text-xs underline text-neutral-400">Done</button>
        </div>
      )}
      {msg && <p className="text-xs text-amber-300">{msg}</p>}
    </div>
  );
};

/** A car someone shared with me: lock, unlock, leave. */
export const FamilyCarCard: React.FC<{ car: FamilyCar; reload: () => void }> = ({ car, reload }) => {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [needReauth, setNeedReauth] = useState(false);
  const [password, setPassword] = useState('');
  const link = useRef<GuardLink | null>(null);
  useEffect(() => () => void link.current?.disconnect(), []);
  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg('');
    try {
      const m = await fn();
      if (m) setMsg(m);
      reload();
    } catch (e) {
      const err = e as Error & { data?: { code?: string } };
      if (err.data?.code === 'reauth') setNeedReauth(true);
      setMsg(err.message);
    } finally {
      setBusy('');
    }
  };
  const unlock = () =>
    run('unlock', async () => {
      if (needReauth) {
        const user = auth().currentUser;
        if (!user?.email) throw new Error('Please sign in again.');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
        await user.getIdToken(true);
        setNeedReauth(false);
        setPassword('');
      }
      await call(`/api/v1/vehicles/${car.id}/unlock`);
      if (link.current) await link.current.sendPending();
      return 'Unlock sent. It takes effect when the Guard module confirms.';
    });
  return (
    <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold flex items-center gap-2"><Car className="w-4 h-4" /> {car.nickname}</div>
          <div className="text-xs text-neutral-400">{[car.make, car.model].filter(Boolean).join(' ')} · {car.plate || 'no plate'} · shared with you{car.untilMs ? ` until ${day(car.untilMs)}` : ''}</div>
        </div>
        <span className={`text-xs font-bold px-2 py-1 rounded-lg ${car.locked ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/15 text-emerald-200'}`}>{car.locked ? 'Starter locked' : car.pendingCommandId ? 'Command waiting' : 'Unlocked'}</span>
      </div>
      {car.guard.paired && car.guard.tier === 'bt' && (
        <button onClick={() => run('connect', async () => { link.current = await connectGuard(car.id, () => reload()); return 'Connected to the Guard module.'; })} disabled={!!busy} className={`${btn} w-full bg-neutral-800`}>Connect to the car (at the car)</button>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => run('lock', async () => { const m = (await call<{ message: string }>(`/api/v1/vehicles/${car.id}/lock`)).message; if (link.current) await link.current.sendPending(); return m; })} disabled={!!busy || car.locked} className={`${btn} bg-amber-500 text-neutral-950`}><Lock className="w-4 h-4" /> Lock</button>
        <button onClick={unlock} disabled={!!busy || (!car.locked && !car.pendingCommandId) || (needReauth && !password)} className={`${btn} bg-neutral-800`}><LockOpen className="w-4 h-4" /> Unlock</button>
      </div>
      {needReauth && <input type="password" className={input} placeholder="Your STEARSafe password to unlock" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />}
      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
      <button onClick={() => { if (window.confirm(`Stop being a driver of ${car.nickname}?`)) void run('leave', async () => { await call(`/api/v1/vehicles/${car.id}/family/${auth().currentUser?.uid}/remove`, {}); }); }} className="text-xs text-neutral-400 underline">Leave this car</button>
    </div>
  );
};

const INVITE_KEY = 'stearsafe.carInvite';
/** An invite link (?carInvite=…), kept through sign-in for this tab only. */
export function pendingCarInvite(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('carInvite');
    if (fromUrl && /^[\w-]{1,64}\.[0-9a-f]{32}$/.test(fromUrl)) sessionStorage.setItem(INVITE_KEY, fromUrl);
    return sessionStorage.getItem(INVITE_KEY);
  } catch { return null; }
}
export function clearCarInvite(): void {
  try { sessionStorage.removeItem(INVITE_KEY); } catch { /* ignore */ }
}

/** Opened from an invite link (?carInvite=…) after signing in. */
export const CarInviteCard: React.FC<{ inviteKey: string; onDone: () => void }> = ({ inviteKey, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const accept = async () => {
    setBusy(true);
    try {
      const r = await call<{ vehicle: { nickname: string } }>(`/api/v1/car-invites/${encodeURIComponent(inviteKey)}/accept`, {});
      setMsg(`You can now lock and unlock ${r.vehicle.nickname}. Find it under My vehicles.`);
      setDone(true);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section aria-label="Car invite" className="rounded-2xl bg-cyan-950 border border-cyan-500/50 p-4 space-y-2 text-sm">
      <p className="font-bold">You’ve been invited to drive a car</p>
      <p className="text-neutral-300">Accept to lock and unlock it from your STEARSafe app. The owner can remove you any time.</p>
      {!done && <button onClick={accept} disabled={busy} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>{busy && <Loader2 className="w-4 h-4 animate-spin" />} Accept</button>}
      {msg && <p className="text-cyan-100">{msg}</p>}
      <button onClick={onDone} className="text-xs underline text-neutral-400">{done ? 'Close' : 'Not now'}</button>
    </section>
  );
};
