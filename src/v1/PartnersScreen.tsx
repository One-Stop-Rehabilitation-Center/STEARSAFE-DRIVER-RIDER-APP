// Partner licensing: driver consent ("share my safety status with this company") and the staff screen.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Loader2 } from 'lucide-react';
import { call } from './api';
import { money } from './types';

type ModuleInfo = { key: string; label: string; what: string };
const btn = 'min-h-[44px] px-3 rounded-xl text-sm font-bold';

/** Driver: accept a company's invite, and see or remove companies that can check your safety status. */
export const DriverPartnerLinks: React.FC<{ onBack: () => void; token?: string | null; onDone: () => void }> = ({ onBack, token, onDone }) => {
  const [invite, setInvite] = useState<{ partnerName: string; modules: ModuleInfo[] } | null>(null);
  const [links, setLinks] = useState<{ partnerId: string; partnerName: string; sinceMs: number }[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => call<{ links: typeof links }>('/api/v1/partner-links', undefined, 'GET').then((r) => setLinks(r.links ?? [])).catch((e) => setMsg((e as Error).message));
  useEffect(() => {
    void load();
    if (token) call<{ partnerName: string; modules: ModuleInfo[] }>(`/api/v1/partner-invites/${token}`, undefined, 'GET').then(setInvite).catch((e) => setMsg((e as Error).message));
  }, [token]);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black flex items-center gap-2"><Building2 className="w-5 h-5 text-cyan-300" /> Companies I drive for</h2>
      {invite && (
        <div className="p-4 rounded-2xl bg-cyan-500/10 border border-cyan-400/40 space-y-2">
          <div className="font-bold">{invite.partnerName} uses STEARSafe safety</div>
          <p className="text-sm text-neutral-300">If you say yes, {invite.partnerName} can see whether you’re cleared to drive right now: for example, that you passed your voice check and aren’t on a rest hold. They never get your recordings, location history or trips with other companies.</p>
          <ul className="text-xs text-neutral-400 list-disc pl-5">{invite.modules.map((m) => <li key={m.key}>{m.label}: {m.what}</li>)}</ul>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => call<{ partnerName: string }>('/api/v1/partner-links', { token }).then((r) => { setInvite(null); setMsg(`You’re linked to ${r.partnerName}.`); void load(); onDone(); }).catch((e) => setMsg((e as Error).message))} className={`${btn} bg-cyan-500 text-neutral-950`}>Yes, share</button>
            <button onClick={() => { setInvite(null); onDone(); }} className={`${btn} bg-neutral-800`}>No thanks</button>
          </div>
        </div>
      )}
      {!links ? <Loader2 className="w-5 h-5 animate-spin" /> : links.length === 0 ? (
        <p className="text-sm text-neutral-400">No companies can see your safety status. A company that uses STEARSafe will send you a link.</p>
      ) : links.map((l) => (
        <div key={l.partnerId} className="p-3 rounded-2xl bg-neutral-900 flex items-center justify-between gap-2">
          <div><div className="font-semibold">{l.partnerName}</div><div className="text-xs text-neutral-400">Since {new Date(l.sinceMs).toLocaleDateString()}</div></div>
          <button onClick={() => window.confirm(`Stop sharing with ${l.partnerName}?`) && call(`/api/v1/partner-links/${l.partnerId}/remove`, {}).then(load)} className={`${btn} bg-neutral-800 text-red-300`}>Stop sharing</button>
        </div>
      ))}
      {msg && <p className="text-sm text-neutral-300">{msg}</p>}
    </div>
  );
};

type Partner = { id: string; name: string; kind: string; status: string; modules: string[]; driverCount: number; tier: string; upfrontCents: number; unitsIncluded: number; unitsUsed: number; royaltyPct: number; thisMonth: { trips: number; grossCents: number; royaltyCents: number } };

/** STEARSafe staff: partner companies, their modules, fees and this month's royalties. */
export const LicensingAdminScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [data, setData] = useState<{ partners: Partner[]; modules: ModuleInfo[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', kind: 'tnc', driverCount: '10', modules: ['driver_safety_check'] as string[] });
  const load = () => call<{ partners: Partner[]; modules: ModuleInfo[] }>('/api/v1/admin/partners', undefined, 'GET').then(setData).catch((e) => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm';
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black">Staff</h2>
      <CostsAndCleanup />
      <h3 className="text-lg font-black pt-2">Partner licensing</h3>
      <p className="text-sm text-neutral-400">Companies that use STEARSafe safety in their own operations. One-time license fee by fleet size, 8% monthly royalty on reported trips.</p>
      {key && (
        <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/50 space-y-2" role="alert">
          <div className="font-bold">API key: copy it now, it won’t be shown again</div>
          <input readOnly value={key} onFocus={(e) => e.currentTarget.select()} className={input} aria-label="API key" />
          <button onClick={() => setKey(null)} className={`${btn} bg-neutral-800`}>I’ve saved it</button>
        </div>
      )}
      {data && (
        <div className="p-4 rounded-2xl bg-neutral-900 space-y-2">
          <div className="font-bold">Add a partner company</div>
          <label className="block text-sm">Company<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Type<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={input}>{['tnc', 'fleet', 'medical', 'school', 'delivery', 'taxi', 'other'].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
            <label className="text-sm">Drivers<input value={form.driverCount} inputMode="numeric" onChange={(e) => setForm({ ...form, driverCount: e.target.value.replace(/\D/g, '') })} className={input} /></label>
          </div>
          {data.modules.map((m) => (
            <label key={m.key} className="flex items-start gap-2 text-sm"><input type="checkbox" className="w-4 h-4 mt-1 accent-cyan-500" checked={form.modules.includes(m.key)} onChange={(e) => setForm({ ...form, modules: e.target.checked ? [...form.modules, m.key] : form.modules.filter((x) => x !== m.key) })} /><span><b>{m.label}</b> <span className="text-neutral-400">{m.what}</span></span></label>
          ))}
          <button onClick={() => call<{ apiKey: string }>('/api/v1/admin/partners', { ...form, driverCount: Number(form.driverCount) || 1 }).then((r) => { setKey(r.apiKey); void load(); }).catch((e) => setError((e as Error).message))} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>Add partner and create key</button>
        </div>
      )}
      {data?.partners.map((p) => (
        <div key={p.id} className="p-4 rounded-2xl bg-neutral-900 space-y-1 text-sm">
          <div className="flex justify-between"><span className="font-bold">{p.name}</span><span className={p.status === 'active' ? 'text-emerald-300' : 'text-amber-300'}>{p.status}</span></div>
          <div className="text-xs text-neutral-400">{p.kind} · {p.driverCount} drivers · {p.tier} · license {money(p.upfrontCents)}</div>
          <div className="text-xs text-neutral-400">Modules: {p.modules.join(', ')}</div>
          <div>This month: {p.thisMonth.trips} trips · {money(p.thisMonth.grossCents)} gross · royalty {money(p.thisMonth.royaltyCents)} · units {p.unitsUsed}/{p.unitsIncluded}</div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => window.confirm('Make a new key? The old one stops working at once.') && call<{ apiKey: string }>(`/api/v1/admin/partners/${p.id}/key`, {}).then((r) => setKey(r.apiKey))} className={`${btn} bg-neutral-800`}>New key</button>
            <button onClick={() => call(`/api/v1/admin/partners/${p.id}/status`, { status: p.status === 'active' ? 'paused' : 'active' }).then(load)} className={`${btn} bg-neutral-800`}>{p.status === 'active' ? 'Pause' : 'Resume'}</button>
          </div>
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
};

/** Staff: today's paid Google usage against the daily limits, and the privacy cleanup. */
const CostsAndCleanup: React.FC = () => {
  const [u, setU] = useState<{ today: Record<string, { used: number; limit: number }>; lastCleanup: { lastRunMs?: number; lastResult?: Record<string, number> } | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => call<NonNullable<typeof u>>('/api/v1/admin/usage', undefined, 'GET').then(setU).catch(() => setU(null));
  useEffect(() => { void load(); }, []);
  const names: Record<string, string> = { translate_free: 'Free translation (characters)', translate_pass: 'Translator Pass (characters)', maps: 'Google Maps calls' };
  return (
    <div className="p-4 rounded-2xl bg-neutral-900 space-y-2 text-sm">
      <div className="font-bold">Today’s paid services and privacy cleanup</div>
      {u && Object.entries(u.today).map(([k, v]) => (
        <div key={k} className="flex justify-between"><span>{names[k] ?? k}</span><span className={v.used >= v.limit ? 'text-red-300' : 'text-neutral-300'}>{v.used.toLocaleString()} / {v.limit.toLocaleString()}</span></div>
      ))}
      <p className="text-xs text-neutral-400">At a limit, that service pauses until midnight instead of running up a bill. Change limits with the LIMIT_* server settings.</p>
      <div className="text-xs text-neutral-400">Last cleanup: {u?.lastCleanup?.lastRunMs ? new Date(u.lastCleanup.lastRunMs).toLocaleString() : 'not yet'}{u?.lastCleanup?.lastResult ? ` · ${Object.entries(u.lastCleanup.lastResult).filter(([, n]) => n).map(([k, n]) => `${k} ${n}`).join(', ') || 'nothing to delete'}` : ''}</div>
      <button disabled={busy} onClick={() => { setBusy(true); call('/api/v1/admin/cleanup', {}).then(load).finally(() => setBusy(false)); }} className={`${btn} bg-neutral-800`}>{busy ? 'Cleaning…' : 'Run cleanup now'}</button>
    </div>
  );
};
