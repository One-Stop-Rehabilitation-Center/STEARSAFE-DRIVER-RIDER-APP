import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Car, Loader2, Lock, LockOpen, MapPin, Plus, ShieldAlert, Share2, Trash2 } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { call } from './api';
import { auth } from './firebase';
import { currentFix, mapsLink } from './location';
import { connectGuard, type GuardLink } from './guardModule';
import type { GuardStatus } from '../../shared/guard/protocol';
import { VehicleAlertsPanel } from './VehicleAlerts';
import { FamilyDriversPanel, FamilyCarCard, type FamilyCar } from './FamilyDrivers';
import { ValetPanel, type ValetInfo } from './Valet';

type PartyType = 'insurer' | 'lender' | 'city';

interface LocEvent {
  type: 'start' | 'park';
  atMs: number;
  lat: number;
  lng: number;
  accuracyM: number | null;
  speedMph: number | null;
}

interface Grant {
  id: string;
  partnerName: string;
  partyType: PartyType;
  allowLock: boolean;
  lockNoticeAtMs: number | null;
}

interface AccessEntry {
  id: string;
  whoName: string;
  action: string;
  detail?: string;
  atMs: number;
}

interface Vehicle {
  id: string;
  nickname: string;
  make: string;
  model: string;
  year: number | null;
  plate: string;
  vinLast6: string;
  guard: { paired: boolean; tier: 'bt' | 'lte' | null; moduleId: string | null };
  locked: boolean;
  lockReason?: 'owner' | 'lender' | 'safety_hold' | null;
  restartHold?: { reason: string; sinceMs: number } | null;
  pendingCommandId: string | null;
  stolen: boolean;
  policeReportNumber: string | null;
  liveLoc?: { lat: number; lng: number; atMs: number } | null;
  guardFlags?: { onBackupPower?: boolean; caseOpen?: boolean; movingEngineOff?: boolean } | null;
  lastEvent: LocEvent | null;
  startEvent: LocEvent | null;
  parkEvent: LocEvent | null;
  grants: Grant[];
  access: AccessEntry[];
}

const PARTY_LABEL: Record<PartyType, string> = { insurer: 'Insurance company', lender: 'Lender / finance company', city: 'City or police agency' };
const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-sm';
const btn = 'min-h-[44px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50';

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const Place: React.FC<{ label: string; ev: LocEvent | null }> = ({ label, ev }) => (
  <div className="flex items-start gap-2 text-sm">
    <MapPin className="w-4 h-4 mt-0.5 text-cyan-300 shrink-0" />
    <div>
      <div className="font-semibold">{label}</div>
      {ev ? (
        <a href={mapsLink(ev.lat, ev.lng)} target="_blank" rel="noopener noreferrer" className="text-cyan-300 underline">
          {when(ev.atMs)} · open map{ev.accuracyM ? ` (±${ev.accuracyM} m)` : ''}
        </a>
      ) : (
        <span className="text-neutral-400">Not recorded yet</span>
      )}
    </div>
  </div>
);

const AddVehicle: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [f, setF] = useState({ nickname: '', vin: '', make: '', model: '', year: '', plate: '' });
  const [owns, setOwns] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await call('/api/v1/vehicles', { ...f, year: Number(f.year) || null, ownershipConfirmed: owns });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-2">
      <h3 className="font-bold">Add a vehicle</h3>
      <input className={input} placeholder="Nickname (e.g. My truck)" value={f.nickname} onChange={set('nickname')} />
      <input className={input} placeholder="VIN (17 characters)" value={f.vin} onChange={set('vin')} autoCapitalize="characters" />
      <div className="grid grid-cols-3 gap-2">
        <input className={input} placeholder="Make" value={f.make} onChange={set('make')} />
        <input className={input} placeholder="Model" value={f.model} onChange={set('model')} />
        <input className={input} placeholder="Year" inputMode="numeric" value={f.year} onChange={set('year')} />
      </div>
      <input className={input} placeholder="Plate" value={f.plate} onChange={set('plate')} />
      <label className="flex items-start gap-2 text-xs text-neutral-300">
        <input type="checkbox" checked={owns} onChange={(e) => setOwns(e.target.checked)} className="mt-0.5" />
        I own or lease this vehicle. I understand that tracking a vehicle without the owner's consent is a crime.
      </label>
      {err && <p className="text-sm text-amber-300">{err}</p>}
      <button onClick={save} disabled={busy || !owns} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} Add vehicle
      </button>
    </div>
  );
};

const ShareForm: React.FC<{ vehicleId: string; onDone: () => void }> = ({ vehicleId, onDone }) => {
  const [type, setType] = useState<PartyType>('insurer');
  const [partners, setPartners] = useState<{ id: string; name: string }[] | null>(null);
  const [pick, setPick] = useState('');
  const [allowLock, setAllowLock] = useState(false);
  const [disclosure, setDisclosure] = useState(false);
  const [theftLoc, setTheftLoc] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    setPartners(null);
    setPick('');
    call<{ partners: { id: string; name: string }[] }>(`/api/v1/partners?type=${type}`, undefined, 'GET')
      .then((r) => setPartners(r.partners))
      .catch((e) => setErr((e as Error).message));
  }, [type]);
  const share = async () => {
    setErr('');
    try {
      await call(`/api/v1/vehicles/${vehicleId}/grants`, { partnerOrgId: pick, allowLock, disclosureConfirmed: disclosure, theftLocationConsent: theftLoc });
      onDone();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="p-3 rounded-xl bg-neutral-900 space-y-2">
      <select className={input} value={type} onChange={(e) => setType(e.target.value as PartyType)} aria-label="Who to share with">
        {(Object.keys(PARTY_LABEL) as PartyType[]).map((t) => (
          <option key={t} value={t}>{PARTY_LABEL[t]}</option>
        ))}
      </select>
      {partners === null ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : partners.length === 0 ? (
        <p className="text-xs text-neutral-400">No approved partners of this kind yet.</p>
      ) : (
        <select className={input} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Partner">
          <option value="">Choose…</option>
          {partners.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      )}
      <p className="text-xs text-neutral-400">
        {type === 'city'
          ? 'Agencies see the location only while you have an open stolen-vehicle report.'
          : type === 'lender'
            ? 'Your lender is told if you report the vehicle stolen, and when it’s recovered. They never see its location while your loan is current: only at 60+ days late or with a repossession order, which you’ll be told about.'
            : 'They will see your vehicle’s last known and start locations. Every look is logged here.'}
      </p>
      {type === 'lender' && (
        <>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={theftLoc} onChange={(e) => setTheftLoc(e.target.checked)} className="mt-0.5" />
            My financing contract lets this lender see the vehicle’s location while it is reported stolen (until it’s recovered).
          </label>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={allowLock} onChange={(e) => setAllowLock(e.target.checked)} className="mt-0.5" />
            My loan agreement allows this lender to lock the starter while the vehicle is parked.
          </label>
          {allowLock && (
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={disclosure} onChange={(e) => setDisclosure(e.target.checked)} className="mt-0.5" />
              I signed the written disclosure. They must give me 48 hours' notice first, and I keep the emergency override.
            </label>
          )}
        </>
      )}
      {err && <p className="text-sm text-amber-300">{err}</p>}
      <button onClick={share} disabled={!pick} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>
        <Share2 className="w-4 h-4" /> Share
      </button>
    </div>
  );
};

const VehicleCard: React.FC<{ v: Vehicle; reload: () => void }> = ({ v, reload }) => {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [showShare, setShowShare] = useState(false);
  const [showPair, setShowPair] = useState(false);
  const [pair, setPair] = useState({ moduleId: '', tier: 'bt', pairingSecret: '' });
  const [password, setPassword] = useState('');
  const [needReauth, setNeedReauth] = useState(false);
  const [report, setReport] = useState('');
  const link = useRef<GuardLink | null>(null);
  const [live, setLive] = useState<GuardStatus | null>(null);
  const [linked, setLinked] = useState(false);
  useEffect(() => () => void link.current?.disconnect(), []);
  const connect = () =>
    run('connect', async () => {
      link.current = await connectGuard(v.id, (s, note) => {
        setLive(s);
        if (!s) setLinked(false);
        if (note) setMsg(note);
        reload();
      });
      setLinked(true);
      return 'Connected to the Guard module. Starts and parks now record automatically.';
    });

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

  const record = (type: 'start' | 'park') =>
    run(type, async () => {
      const fix = await currentFix();
      await call(`/api/v1/vehicles/${v.id}/events`, { type, ...fix, source: 'phone' });
      return type === 'start' ? 'Start location saved.' : 'Parked location saved.';
    });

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
      await call(`/api/v1/vehicles/${v.id}/unlock`);
      if (link.current) await link.current.sendPending();
      return 'Unlock sent. It takes effect when the Guard module confirms.';
    });

  return (
    <div className="p-4 rounded-2xl bg-neutral-950 border border-white/10 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-bold flex items-center gap-2"><Car className="w-4 h-4" /> {v.nickname}</div>
          <div className="text-xs text-neutral-400">
            {[v.year, v.make, v.model].filter(Boolean).join(' ')} · {v.plate || 'no plate'} · VIN …{v.vinLast6}
          </div>
        </div>
        <span className={`text-xs font-bold px-2 py-1 rounded-lg ${v.stolen ? 'bg-red-500/20 text-red-200' : v.locked ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/15 text-emerald-200'}`}>
          {v.stolen ? 'Reported stolen' : v.locked ? 'Starter locked' : v.pendingCommandId ? 'Command waiting' : 'Unlocked'}
        </span>
      </div>

      <div className="space-y-2">
        <Place label="Last known location" ev={v.lastEvent} />
        <Place label="Last start" ev={v.startEvent} />
        {v.liveLoc && (
          <a href={mapsLink(v.liveLoc.lat, v.liveLoc.lng)} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-red-300 underline">
            <MapPin className="w-4 h-4" /> Live location {when(v.liveLoc.atMs)} (stolen or moving with the engine off)
          </a>
        )}
      </div>
      {(v.guardFlags?.onBackupPower || v.guardFlags?.caseOpen || v.guardFlags?.movingEngineOff) && (
        <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-xs">
          <div className="font-bold text-sm">Tamper alert</div>
          {[v.guardFlags.onBackupPower && 'Guard module lost vehicle power (unplugged?)', v.guardFlags.caseOpen && 'module cover opened', v.guardFlags.movingEngineOff && 'moving with the engine off (tow, repossession or theft)'].filter(Boolean).join(' · ')}. Everyone on your alert list was told. Don't confront anyone; call 911 if it's being stolen.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => record('start')} disabled={!!busy} className={`${btn} bg-neutral-800`}>
          {busy === 'start' && <Loader2 className="w-4 h-4 animate-spin" />} I'm starting it
        </button>
        <button onClick={() => record('park')} disabled={!!busy} className={`${btn} bg-neutral-800`}>
          {busy === 'park' && <Loader2 className="w-4 h-4 animate-spin" />} I've parked
        </button>
      </div>
      {!linked && <p className="text-xs text-neutral-400">These record automatically while your phone is connected to a Guard module.</p>}
      {v.restartHold && (
        <div role="alert" className="p-3 rounded-xl bg-red-950/60 border border-red-500/50 text-xs">
          <div className="font-bold text-sm">Safety restart hold</div>
          {v.restartHold.reason} The vehicle will not restart after it is parked until the driver rests and passes a voice check. It is never stopped while moving.
        </div>
      )}

      <div className="p-3 rounded-xl bg-neutral-900 text-sm space-y-2">
        <div className="font-semibold">Guard module</div>
        {v.guard.paired ? (
          <>
            <p className="text-xs text-neutral-300">Paired: {v.guard.moduleId} ({v.guard.tier === 'lte' ? 'Bluetooth + LTE' : 'Bluetooth'})</p>
            {linked && live ? (
              <p className="text-xs text-emerald-300">Connected · engine {live.ignitionOn ? 'on' : 'off'}{live.speedMph !== null ? ` · ${live.speedMph} mph` : ''} · starter {live.locked ? 'locked' : 'unlocked'}</p>
            ) : (
              <button onClick={connect} disabled={!!busy} className={`${btn} w-full bg-neutral-800`}>
                {busy === 'connect' && <Loader2 className="w-4 h-4 animate-spin" />} Connect to Guard module (Bluetooth)
              </button>
            )}
          </>
        ) : (
          <p className="text-xs text-neutral-400">Not installed. The starter can be locked only after a professional installs and pairs a Guard module.</p>
        )}
        <p className="text-xs text-neutral-400">The starter can only be locked when the engine is off and the vehicle is stopped. A running or moving vehicle is never shut off.</p>
        <div className="grid grid-cols-2 gap-2">
          <button onClick={() => run('lock', async () => { const m = (await call<{ message: string }>(`/api/v1/vehicles/${v.id}/lock`)).message; if (link.current) await link.current.sendPending(); return m; })} disabled={!!busy || v.locked} className={`${btn} bg-amber-500 text-neutral-950`}>
            <Lock className="w-4 h-4" /> Lock starter
          </button>
          <button onClick={unlock} disabled={!!busy || (!v.locked && !v.pendingCommandId) || (needReauth && !password)} className={`${btn} bg-neutral-800`}>
            <LockOpen className="w-4 h-4" /> Unlock
          </button>
        </div>
        {needReauth && (
          <input type="password" className={input} placeholder="Your STEARSafe password to unlock" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        )}
        <button onClick={() => setShowPair(!showPair)} className="text-xs text-cyan-300 underline">Installer: pair a Guard module</button>
        {showPair && (
          <div className="space-y-2">
            <input className={input} placeholder="Module ID" value={pair.moduleId} onChange={(e) => setPair({ ...pair, moduleId: e.target.value })} />
            <select className={input} value={pair.tier} onChange={(e) => setPair({ ...pair, tier: e.target.value })} aria-label="Module type">
              <option value="bt">Guard BT (Bluetooth)</option>
              <option value="lte">Guard LTE (Bluetooth + cellular)</option>
            </select>
            <input className={input} placeholder="Pairing code from the installer" value={pair.pairingSecret} onChange={(e) => setPair({ ...pair, pairingSecret: e.target.value })} />
            <button onClick={() => run('pair', async () => { await call(`/api/v1/vehicles/${v.id}/guard/pair`, pair); setShowPair(false); return 'Guard module paired.'; })} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>Pair module</button>
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-neutral-900 text-sm space-y-2">
        <div className="font-semibold flex items-center gap-2"><ShieldAlert className="w-4 h-4" /> Stolen vehicle</div>
        {v.stolen ? (
          <>
            <p className="text-xs">Reported stolen{v.policeReportNumber ? ` · police report ${v.policeReportNumber}` : ''}. Your alert list and lender were told. Agencies you've added can see its location.</p>
            <button onClick={() => run('stolen', async () => { await call(`/api/v1/vehicles/${v.id}/stolen`, { stolen: false }); return 'Stolen report closed.'; })} className={`${btn} w-full bg-neutral-800`}>It's been recovered</button>
          </>
        ) : (
          <>
            <input className={input} placeholder="Police report number (if you have one)" value={report} onChange={(e) => setReport(e.target.value)} />
            <button onClick={() => run('stolen', async () => { await call(`/api/v1/vehicles/${v.id}/stolen`, { stolen: true, policeReportNumber: report }); return 'Reported stolen. Your alert list and lender were told. Call 911 if you are in danger.'; })} className={`${btn} w-full bg-red-600`}>Report stolen</button>
          </>
        )}
      </div>

      <div className="p-3 rounded-xl bg-neutral-900 text-sm space-y-2">
        <div className="font-semibold">Shared with</div>
        {v.grants.length === 0 && <p className="text-xs text-neutral-400">Nobody. Your vehicle's location is private.</p>}
        {v.grants.map((g) => (
          <div key={g.id} className="flex items-center justify-between gap-2 text-xs">
            <span>
              {g.partnerName} · {PARTY_LABEL[g.partyType]}{g.allowLock ? ' · can lock (loan)' : ''}
              {g.lockNoticeAtMs ? ` · lock notice sent ${when(g.lockNoticeAtMs)}` : ''}
            </span>
            {!g.allowLock && (
              <button onClick={() => run('revoke', async () => { await call(`/api/v1/vehicles/${v.id}/grants/${g.id}`, undefined, 'DELETE'); return 'Sharing stopped.'; })} aria-label={`Stop sharing with ${g.partnerName}`} className="min-w-[44px] min-h-[44px] flex items-center justify-center">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
        <button onClick={() => setShowShare(!showShare)} className="text-xs text-cyan-300 underline">Share with an insurer, lender or agency</button>
        {showShare && <ShareForm vehicleId={v.id} onDone={() => { setShowShare(false); reload(); }} />}
      </div>

      <ValetPanel
        vehicleId={v.id}
        tier={v.guard.tier}
        paired={v.guard.paired}
        locked={v.locked}
        valet={(v as Vehicle & { valet?: ValetInfo }).valet ?? null}
        liveLoc={v.liveLoc ?? null}
        sendPending={async () => link.current?.sendPending()}
        reload={reload}
      />

      <FamilyDriversPanel vehicleId={v.id} drivers={(v as Vehicle & { familyDrivers?: { uid: string; firstName: string; untilMs: number | null }[] }).familyDrivers ?? []} reload={reload} />

      <VehicleAlertsPanel vehicleId={v.id} />

      <details className="p-3 rounded-xl bg-neutral-900 text-sm">
        <summary className="font-semibold cursor-pointer">Who looked at or acted on this vehicle</summary>
        <ul className="mt-2 space-y-1 text-xs">
          {v.access.length === 0 && <li className="text-neutral-400">Nothing yet.</li>}
          {v.access.map((a) => (
            <li key={a.id}>{when(a.atMs)} · {a.whoName} {a.action}{a.detail ? ` (${a.detail})` : ''}</li>
          ))}
        </ul>
      </details>

      {msg && <p className="text-sm text-amber-200" role="status">{msg}</p>}
      <button onClick={() => { if (window.confirm(`Remove ${v.nickname} from STEARSafe? Sharing will stop.`)) run('delete', async () => { await call(`/api/v1/vehicles/${v.id}`, undefined, 'DELETE'); }); }} className="text-xs text-neutral-400 underline">Remove vehicle</button>
    </div>
  );
};

/** "My vehicles": Vehicle Guard for owners. */
export const VehiclesScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [vehicles, setVehicles] = useState<Vehicle[] | null>(null);
  const [familyCars, setFamilyCars] = useState<FamilyCar[]>([]);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(() => {
    call<{ vehicles: Vehicle[]; familyCars?: FamilyCar[] }>('/api/v1/vehicles', undefined, 'GET')
      .then((r) => { setVehicles(r.vehicles); setFamilyCars(r.familyCars ?? []); })
      .catch((e) => setErr((e as Error).message));
  }, []);
  useEffect(load, [load]);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <div>
        <h2 className="text-xl font-black">My vehicles</h2>
        <p className="text-sm text-neutral-400">Vehicle Guard keeps where your vehicle started and was last parked, and locks the starter while it's parked. You decide who else can see it.</p>
      </div>
      {err && <p className="text-sm text-amber-300">{err}</p>}
      {vehicles === null && !err && <Loader2 className="w-6 h-6 animate-spin" />}
      {vehicles?.map((v) => <VehicleCard key={v.id} v={v} reload={load} />)}
      {familyCars.length > 0 && <h3 className="text-sm font-bold text-neutral-300 pt-2">Cars shared with me</h3>}
      {familyCars.map((c) => <FamilyCarCard key={c.id} car={c} reload={load} />)}
      {adding ? (
        <AddVehicle onDone={() => { setAdding(false); load(); }} />
      ) : (
        <button onClick={() => setAdding(true)} className={`${btn} w-full bg-cyan-500 text-neutral-950`}><Plus className="w-4 h-4" /> Add a vehicle</button>
      )}
    </div>
  );
};
