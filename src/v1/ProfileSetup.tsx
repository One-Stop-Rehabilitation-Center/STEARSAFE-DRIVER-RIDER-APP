import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { call } from './api';
import { JOB_TYPE_INFO, type JobType, type Profile } from './types';

const ALL_TYPES = Object.keys(JOB_TYPE_INFO) as JobType[];

interface Props {
  existing: Profile | null;
  startAsDriver?: boolean;
  onDone: () => void;
  onCancel?: () => void;
}

export const ProfileSetup: React.FC<Props> = ({ existing, startAsDriver, onDone, onCancel }) => {
  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [wantsDriver, setWantsDriver] = useState<boolean>(startAsDriver || existing?.roles?.driver === true);
  // Age group: asked once (no birth date is stored).
  const savedAge = (existing as { ageGroup?: 'adult' | 'teen' } | null | undefined)?.ageGroup;
  const [ageGroup, setAgeGroup] = useState<'adult' | 'teen' | 'under13' | ''>(savedAge ?? '');
  const [types, setTypes] = useState<JobType[]>(existing?.requestedDriverTypes || ['ride']);
  const [vehicle, setVehicle] = useState<{ make: string; model: string; color: string; plate: string; year?: number | null }>(existing?.vehicle || { make: '', model: '', color: '', plate: '', year: null });
  const [cdlLast4, setCdlLast4] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleType = (t: JobType) =>
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (wantsDriver && types.length === 0) {
      setError('Choose at least one kind of driving.');
      return;
    }
    if (wantsDriver && (!vehicle.make || !vehicle.model || !vehicle.plate || !vehicle.year)) {
      setError('Please add your vehicle make, model, plate and year.');
      return;
    }
    setBusy(true);
    try {
      if (!ageGroup) { setError('Please choose your age group.'); return; }
      if (ageGroup === 'under13') { setError('Children under 13 can’t have a STEARSafe account. A parent can book a ride for them.'); return; }
      await call('/api/v1/profile', { name, phone, ageGroup, wantsDriver: ageGroup === 'teen' ? false : wantsDriver, driverTypes: types, vehicle, cdlLast4 });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 w-full min-h-[46px] px-3 rounded-xl bg-neutral-950 border border-white/15 focus:border-cyan-400 outline-none text-sm';

  return (
    <form onSubmit={save} className="space-y-4 max-w-lg mx-auto">
      <h2 className="text-xl font-black">{existing ? 'Your profile' : 'Set up your profile'}</h2>
      <label className="block text-sm">
        <span className="text-neutral-300">Full name</span>
        <input className={input} required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="block text-sm">
        <span className="text-neutral-300">Mobile number</span>
        <input className={input} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>

      {!savedAge && (
        <fieldset className="space-y-2 text-sm">
          <legend className="text-neutral-300">How old are you?</legend>
          {([['adult', '18 or older'], ['teen', '13 to 17 (a parent adds you to their family group)'], ['under13', 'Under 13']] as const).map(([v, l]) => (
            <label key={v} className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-900 border border-white/10 cursor-pointer">
              <input type="radio" name="ageGroup" className="w-5 h-5 accent-cyan-500" checked={ageGroup === v} onChange={() => setAgeGroup(v)} />
              <span>{l}</span>
            </label>
          ))}
          {ageGroup === 'teen' && <p className="text-xs text-amber-300">Teens ride through a parent’s family group, and every ride waits for the parent’s OK. Teens don’t do ID or face checks.</p>}
          {ageGroup === 'under13' && <p className="text-xs text-amber-300">Children under 13 can’t have an account. A parent can book a ride for them, with a car seat or booster if needed.</p>}
        </fieldset>
      )}

      {ageGroup !== 'teen' && <label className="flex items-center gap-3 p-3 rounded-2xl bg-neutral-900 border border-white/10 cursor-pointer">
        <input type="checkbox" className="w-5 h-5 accent-cyan-500" checked={wantsDriver} onChange={(e) => setWantsDriver(e.target.checked)} />
        <span className="text-sm font-semibold">I also want to drive with STEARSafe</span>
      </label>}

      {wantsDriver && ageGroup !== 'teen' && (
        <div className="space-y-4 p-4 rounded-2xl bg-neutral-900/60 border border-white/10">
          <div>
            <div className="text-sm font-semibold mb-2">What kind of driving?</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {ALL_TYPES.map((t) => (
                <label key={t} className={`flex items-center gap-2 p-3 rounded-xl border cursor-pointer ${types.includes(t) ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/10'}`}>
                  <input type="checkbox" className="w-4 h-4 accent-cyan-500" checked={types.includes(t)} onChange={() => toggleType(t)} />
                  <span className="text-sm">{JOB_TYPE_INFO[t].emoji} {JOB_TYPE_INFO[t].who}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm"><span className="text-neutral-300">Make</span><input className={input} value={vehicle.make} onChange={(e) => setVehicle({ ...vehicle, make: e.target.value })} /></label>
            <label className="text-sm"><span className="text-neutral-300">Model</span><input className={input} value={vehicle.model} onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })} /></label>
            <label className="text-sm"><span className="text-neutral-300">Color</span><input className={input} value={vehicle.color} onChange={(e) => setVehicle({ ...vehicle, color: e.target.value })} /></label>
            <label className="text-sm"><span className="text-neutral-300">Plate</span><input className={input} value={vehicle.plate} onChange={(e) => setVehicle({ ...vehicle, plate: e.target.value })} /></label>
            <label className="text-sm"><span className="text-neutral-300">Year</span><input className={input} inputMode="numeric" maxLength={4} value={vehicle.year ?? ''} onChange={(e) => setVehicle({ ...vehicle, year: e.target.value ? Number(e.target.value.replace(/\D/g, '')) : null })} /></label>
          </div>
          {types.includes('freight') && (
            <label className="block text-sm">
              <span className="text-neutral-300">CDL number — last 4 digits only</span>
              <input className={input} inputMode="numeric" maxLength={4} value={cdlLast4} onChange={(e) => setCdlLast4(e.target.value.replace(/\D/g, ''))} />
            </label>
          )}
          <p className="text-xs text-neutral-400">
            New drivers are reviewed by STEARSafe (license, insurance and background check) before they can accept jobs.
          </p>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <div className="flex gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-[50px] px-5 rounded-2xl bg-neutral-800 font-semibold">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="flex-1 min-h-[50px] rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-neutral-950 font-black flex items-center justify-center gap-2">
          {busy && <Loader2 className="w-4 h-4 animate-spin" />} Save
        </button>
      </div>
    </form>
  );
};
