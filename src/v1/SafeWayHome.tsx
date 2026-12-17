// Impaired driver's safe way home (rules: shared/safety/safeWayHome.ts) and the trusted contact's screen.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Car, Loader2, MapPin, Phone, ShieldCheck, Users } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { call } from './api';
import { auth } from './firebase';
import { currentFix, mapsLink } from './location';
import { connectGuard, type GuardLink } from './guardModule';
import { SAFE_HOME_WARNING } from '../../shared/safety/safeWayHome';

const btn = 'w-full min-h-[52px] rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50';

interface Held {
  id: string;
  name: string;
  parkedAt: { lat: number; lng: number } | null;
  locked: boolean;
  drivers: { id: string; name: string; role: string }[];
  handoffs: { id: string; contactName: string; status: string; createdAtMs: number }[];
}

/** Shown to a driver whose safety hold is on (or counting down). */
export const SafeWayHomePanel: React.FC<{ onRideHome: (from: { lat: number; lng: number } | null) => void }> = ({ onRideHome }) => {
  const [data, setData] = useState<{ vehicles: Held[] } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [here, setHere] = useState<{ lat: number; lng: number; accuracyM: number | null } | null>(null);
  const load = useCallback(() => {
    call<{ vehicles: Held[] }>('/api/v1/safe-home', undefined, 'GET').then(setData).catch(() => setData({ vehicles: [] }));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    currentFix().then((f) => setHere({ lat: f.lat, lng: f.lng, accuracyM: f.accuracyM ?? null })).catch(() => undefined);
  }, []);
  const car = data?.vehicles[0] ?? null;
  const spot = car?.parkedAt ?? here;

  const ask = async (vehicleId: string, contactId: string, name: string) => {
    setBusy(contactId);
    setMsg('');
    try {
      await call('/api/v1/safe-home/handoff', { vehicleId, contactId });
      setMsg(`${name} was asked to come drive your car home. They'll unlock it at the car. Stay with the car or somewhere safe.`);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-red-950/50 border border-red-500/50 space-y-3" role="region" aria-label="Safe way home">
      <div className="font-black text-lg">Safe way home</div>
      <p className="text-sm">{SAFE_HOME_WARNING}</p>

      {data?.vehicles.map((v) => (
        <div key={v.id} className="space-y-2">
          <div className="text-sm font-semibold flex items-center gap-2"><Car className="w-4 h-4" /> {v.name}: {v.locked ? 'starter locked' : 'locks when parked'}</div>
          {v.handoffs.filter((h) => ['waiting', 'driving'].includes(h.status)).map((h) => (
            <p key={h.id} className="text-sm text-emerald-300">{h.contactName} {h.status === 'driving' ? 'is driving it home now.' : 'has been asked and is on the way.'}</p>
          ))}
          <div className="text-xs font-semibold flex items-center gap-2"><Users className="w-4 h-4" /> A trusted person drives your car</div>
          {v.drivers.length === 0 ? (
            <p className="text-xs text-neutral-300">Nobody on this car's alert list has a STEARSafe account yet. Add them in My vehicles → Urgent alerts.</p>
          ) : (
            v.drivers.map((d) => (
              <button key={d.id} onClick={() => ask(v.id, d.id, d.name)} disabled={!!busy} className={`${btn} bg-neutral-800`}>
                {busy === d.id && <Loader2 className="w-4 h-4 animate-spin" />} Ask {d.name} to drive it
              </button>
            ))
          )}
        </div>
      ))}

      <button onClick={() => onRideHome(spot ? { lat: spot.lat, lng: spot.lng } : null)} className={`${btn} bg-cyan-500 text-neutral-950`}>
        <ShieldCheck className="w-5 h-5" /> Get a STEARSafe ride home (priority)
      </button>
      <a href="tel:911" onClick={() => call('/api/v1/sos', { lat: spot?.lat ?? null, lng: spot?.lng ?? null }).catch(() => undefined)} className={`${btn} bg-red-600 text-white`}>
        <Phone className="w-5 h-5" /> Call 911
      </a>
      {spot && (
        <p className="text-sm">
          <MapPin className="inline w-4 h-4" /> Tell the dispatcher: latitude <strong>{spot.lat.toFixed(5)}</strong>, longitude <strong>{spot.lng.toFixed(5)}</strong>{' '}
          <a className="text-cyan-300 underline" href={mapsLink(spot.lat, spot.lng)} target="_blank" rel="noopener noreferrer">map</a>
        </p>
      )}
      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
    </div>
  );
};

interface MyHandoff {
  id: string;
  status: 'waiting' | 'driving';
  holderName: string;
  vehicleId: string;
  vehicle: string;
  plate: string;
  carAt: { lat: number; lng: number } | null;
  expiresAtMs: number;
}

/** For the trusted contact: requests to drive someone's car home. Hidden when there are none. */
export const HandoffCard: React.FC = () => {
  const [list, setList] = useState<MyHandoff[]>([]);
  const [sober, setSober] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [needPw, setNeedPw] = useState(false);
  const [pw, setPw] = useState('');
  const link = useRef<GuardLink | null>(null);
  const load = useCallback(() => {
    call<{ handoffs: MyHandoff[] }>('/api/v1/handoffs/mine', undefined, 'GET').then((r) => setList(r.handoffs)).catch(() => undefined);
  }, []);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => () => void link.current?.disconnect(), []);

  const connect = async (vehicleId: string) => {
    try {
      link.current ??= await connectGuard(vehicleId, () => undefined);
      await link.current.sendPending();
    } catch {
      setMsg('Couldn’t reach the Guard module by Bluetooth. Stand next to the car with Bluetooth on and try again.');
    }
  };

  const claim = async (h: MyHandoff) => {
    setBusy(h.id);
    setMsg('');
    try {
      if (needPw) {
        const user = auth().currentUser;
        if (!user?.email) throw new Error('Please sign in again.');
        await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, pw));
        await user.getIdToken(true);
        setNeedPw(false);
        setPw('');
      }
      const f = await currentFix();
      const r = await call<{ note: string }>(`/api/v1/handoffs/${h.id}/claim`, { lat: f.lat, lng: f.lng, accuracyM: f.accuracyM, soberAndLicensed: sober });
      setMsg(r.note);
      await connect(h.vehicleId);
      load();
    } catch (e) {
      const err = e as Error & { data?: { code?: string } };
      if (err.data?.code === 'reauth') setNeedPw(true);
      setMsg(err.message);
    } finally {
      setBusy('');
    }
  };

  const parked = async (h: MyHandoff) => {
    setBusy(h.id);
    try {
      const f = await currentFix().catch(() => null);
      await call(`/api/v1/handoffs/${h.id}/parked`, f ? { lat: f.lat, lng: f.lng, accuracyM: f.accuracyM } : {});
      await connect(h.vehicleId);
      setMsg(`Thank you. ${h.holderName}'s car is parked and will lock again. Their family was told.`);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  if (list.length === 0 && !msg) return null;
  return (
    <div className="p-4 rounded-2xl bg-amber-950/50 border border-amber-500/50 space-y-3" role="region" aria-label="Drive someone home">
      {list.map((h) => (
        <div key={h.id} className="space-y-2">
          <div className="font-black">{h.holderName} needs you to drive their car home</div>
          <p className="text-sm">{h.vehicle}{h.plate ? ` · ${h.plate}` : ''}. {h.carAt && <a className="text-cyan-300 underline" href={mapsLink(h.carAt.lat, h.carAt.lng)} target="_blank" rel="noopener noreferrer">Where the car is</a>}</p>
          {h.status === 'waiting' ? (
            <>
              <p className="text-xs text-neutral-300">Go to the car. It unlocks for you only when you're there (within 50 ft).</p>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={sober} onChange={(e) => setSober(e.target.checked)} className="mt-1" />
                I'm sober, I have a valid driver's license, and I'll drive this car safely.
              </label>
              {needPw && <input type="password" className="w-full min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-sm" placeholder="Your STEARSafe password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />}
              <button onClick={() => claim(h)} disabled={!!busy || !sober || (needPw && !pw)} className={`${btn} bg-emerald-500 text-neutral-950`}>
                {busy === h.id && <Loader2 className="w-4 h-4 animate-spin" />} I'm at the car: unlock it for me
              </button>
            </>
          ) : (
            <button onClick={() => parked(h)} disabled={!!busy} className={`${btn} bg-emerald-500 text-neutral-950`}>
              {busy === h.id && <Loader2 className="w-4 h-4 animate-spin" />} I've parked it
            </button>
          )}
        </div>
      ))}
      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
    </div>
  );
};
