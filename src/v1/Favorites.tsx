// Favorite drivers (rider) and free courtesy items (driver). Rules: shared/trip/favorites.ts.
import React, { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { call } from './api';
import type { Job } from './types';
import { COURTESY_ITEMS, COURTESY_RULES, FAVORITES, courtesyText, type CourtesyKey } from '../../shared/trip/favorites';

export type FavoriteView = { firstName: string; vehicle: string };

/** The rider's saved drivers, for the booking form. */
export function useFavorites(): [FavoriteView[], () => void] {
  const [list, setList] = useState<FavoriteView[]>([]);
  const load = () => void call<{ favorites: FavoriteView[] }>('/api/v1/favorites', undefined, 'GET').then((r) => setList(r.favorites)).catch(() => setList([]));
  useEffect(load, []);
  return [list, load];
}

/** Booking: ask for a favorite driver first. Value = position in the list, or -1 for anyone. */
export const FavoritePicker: React.FC<{ favorites: FavoriteView[]; value: number; onChange: (i: number) => void }> = ({ favorites, value, onChange }) => {
  if (!favorites.length) return null;
  return (
    <label className="col-span-2 block text-xs text-neutral-400">Driver
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full min-h-[44px] rounded-xl bg-neutral-950 border border-white/15 px-3 text-sm text-white">
        <option value={-1}>Any safe driver nearby</option>
        {favorites.map((f, i) => <option key={i} value={i}>Ask {f.firstName} first{f.vehicle ? ` (${f.vehicle})` : ''}</option>)}
      </select>
      {value >= 0 && <span className="block mt-1">{favorites[value]?.firstName} gets the first 2 minutes. If they can’t take it, it goes to other drivers, so your ride isn’t held up.</span>}
    </label>
  );
};

/** On a finished trip: save this driver as a favorite. */
export const SaveFavorite: React.FC<{ job: Job; onSaved?: () => void }> = ({ job, onSaved }) => {
  const [state, setState] = useState<'idle' | 'saved' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  if (job.status !== 'completed' || !job.driverName) return null;
  const save = async () => {
    try {
      await call(`/api/v1/jobs/${job.id}/favorite`, { on: true });
      setState('saved');
      onSaved?.();
    } catch (e) {
      setState('error');
      setMsg((e as Error).message);
    }
  };
  return (
    <div>
      <button onClick={save} disabled={state === 'saved'} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-70">
        <Heart className="w-4 h-4" /> {state === 'saved' ? `${job.driverName} is a favorite` : `Save ${job.driverName} as a favorite driver`}
      </button>
      {state === 'error' && <p className="text-xs text-amber-300 mt-1">{msg}</p>}
    </div>
  );
};

/** Rider Settings: see and remove favorites. */
export const FavoritesSettings: React.FC = () => {
  const [list, reload] = useFavorites();
  if (!list.length) return null;
  return (
    <section aria-label="Favorite drivers" className="rounded-xl bg-neutral-900 p-4 space-y-2 text-sm">
      <p className="font-semibold">Favorite drivers ({list.length} of {FAVORITES.max})</p>
      <p className="text-xs text-neutral-400">Kept on your account only. Drivers never see who saved them.</p>
      {list.map((f, i) => (
        <div key={i} className="flex items-center justify-between gap-2">
          <span>{f.firstName}{f.vehicle ? ` · ${f.vehicle}` : ''}</span>
          <button onClick={() => void call('/api/v1/favorites/remove', { index: i }).then(reload)} className="min-h-[44px] px-3 text-xs underline text-neutral-400">Remove</button>
        </div>
      ))}
    </section>
  );
};

/** Driver Settings: free courtesy items they carry. */
export const CourtesySetting: React.FC<{ initial: string[] }> = ({ initial }) => {
  const [items, setItems] = useState<string[]>(initial);
  const [saved, setSaved] = useState(false);
  const flip = async (k: CourtesyKey) => {
    const next = items.includes(k) ? items.filter((x) => x !== k) : [...items, k];
    setItems(next);
    setSaved(false);
    const r = await call<{ items: string[] }>('/api/v1/driver/courtesy', { items: next }).catch(() => null);
    if (r) { setItems(r.items); setSaved(true); }
  };
  return (
    <section aria-label="Free courtesy items" className="rounded-xl bg-neutral-900 p-3 space-y-2 text-sm">
      <p className="font-semibold">Complimentary items in my car (optional)</p>
      <p className="text-xs text-neutral-400">On rides over $10 you’ll choose “Accept with complimentary items” or “Accept without”. Riders see them only when you choose “with”.</p>
      <div className="grid grid-cols-2 gap-1">
        {COURTESY_ITEMS.map((i) => (
          <label key={i.key} className="flex items-center gap-2 min-h-[40px]">
            <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={items.includes(i.key)} onChange={() => void flip(i.key)} /> {i.label}
          </label>
        ))}
      </div>
      <ul className="text-xs text-neutral-400 list-disc pl-4">{COURTESY_RULES.map((r) => <li key={r}>{r}</li>)}</ul>
      {saved && <p className="text-xs text-emerald-300">Saved. Riders see this on your trips.</p>}
    </section>
  );
};

/** Rider's trip card: what the driver offers for free. */
export const CourtesyLine: React.FC<{ job: Job }> = ({ job }) => {
  const items = (job.driverCourtesy ?? []) as CourtesyKey[];
  if (!items.length || !['accepted', 'arrived', 'in_progress'].includes(job.status)) return null;
  return <p className="text-xs text-neutral-300">Complimentary in your driver’s car, just ask: {courtesyText(items)}.</p>;
};

/** Driver Settings: pay the whole trip insurance on rides I accept (the rider's half is refunded to them). */
export const InsuranceShareSetting: React.FC<{ initial: boolean }> = ({ initial }) => {
  const [payAll, setPayAll] = useState(initial);
  const [saved, setSaved] = useState(false);
  const flip = async () => {
    const next = !payAll;
    setPayAll(next);
    setSaved(false);
    const r = await call<{ payAll: boolean }>('/api/v1/driver/insurance', { payAll: next }).catch(() => null);
    if (r) { setPayAll(r.payAll); setSaved(true); } else setPayAll(!next);
  };
  return (
    <section aria-label="Trip insurance" className="rounded-xl bg-neutral-900 p-3 space-y-2 text-sm">
      <p className="font-semibold">Trip insurance</p>
      <p className="text-xs text-neutral-400">Every trip carries its own insurance. Normally you and the rider each pay half, and rides billed to a company are paid in full by the company. Your drive to the pickup is always yours.</p>
      <label className="flex items-center gap-2 min-h-[44px]">
        <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={payAll} onChange={() => void flip()} />
        I pay the whole trip insurance on rides I accept (riders paying by card get their half refunded)
      </label>
      <p className="text-xs text-neutral-400">It comes out of your pay and shows on each job and in your trip records. Ask your tax preparer how to deduct it as a business expense.</p>
      {saved && <p className="text-xs text-emerald-300">Saved. Applies to the next ride you accept.</p>}
    </section>
  );
};
