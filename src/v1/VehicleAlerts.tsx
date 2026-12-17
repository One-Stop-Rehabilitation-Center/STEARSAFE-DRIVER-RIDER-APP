// Urgent vehicle alerts: the owner's alert list, the invite page people open to join it, and the stop page.
// Rules: shared/guard/alerts.ts. Server: server/vehicleAlerts.ts.
import React, { useCallback, useEffect, useState } from 'react';
import { BellRing, Check, Copy, Loader2, Trash2, UserPlus } from 'lucide-react';
import { call } from './api';
import { CONTACT_ROLES, ROLE_LABEL, type ContactRole } from '../../shared/guard/alerts';

const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-sm';
const btn = 'min-h-[44px] px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50';
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const KIND_LABEL: Record<string, string> = {
  module_unplugged: 'Guard module unplugged',
  case_opened: 'Guard module cover opened',
  module_silent: 'Guard module stopped checking in',
  module_missing: 'Driven without its Guard module',
  moved_engine_off: 'Moving with the engine off',
  module_back: 'Guard module back online',
  stolen_reported: 'Reported stolen',
  recovered: 'Recovered',
  loan_status: 'Lender update',
};

const SMS_CONSENT =
  'I agree to receive urgent STEARSafe vehicle alert texts at this number. Message and data rates may apply. Frequency varies. Reply STOP to end, HELP for help.';

interface AlertsData {
  ownerAlert: { phone: string | null; email: string | null };
  contacts: { id: string; name: string; role: ContactRole; status: 'invited' | 'active' | 'stopped'; phone: string | null; email: string | null; sms: boolean; emailOn: boolean }[];
  recent: { id: string; kind: string; atMs: number; people: number; lenders: number }[];
  heartbeat: { lastMs: number | null; silent: boolean } | null;
}

/** Inside each vehicle card: who gets urgent alerts and what was sent. */
export const VehicleAlertsPanel: React.FC<{ vehicleId: string }> = ({ vehicleId }) => {
  const [data, setData] = useState<AlertsData | null>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [me, setMe] = useState({ phone: '', email: '', consent: false });
  const [add, setAdd] = useState<{ name: string; role: ContactRole; phone: string; email: string } | null>(null);
  const [invite, setInvite] = useState<{ name: string; link: string } | null>(null);
  const load = useCallback(() => {
    call<AlertsData>(`/api/v1/vehicles/${vehicleId}/alerts`, undefined, 'GET').then(setData).catch((e) => setErr((e as Error).message));
  }, [vehicleId]);
  useEffect(load, [load]);

  const run = async (key: string, fn: () => Promise<string | void>) => {
    setBusy(key);
    setMsg('');
    try {
      const m = await fn();
      if (m) setMsg(m);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  const share = async (link: string, name: string) => {
    const text = `Please join the STEARSafe urgent alert list for my vehicle, so you're told right away if it's tampered with, towed or stolen: ${link}`;
    try {
      if (navigator.share) return await navigator.share({ title: 'STEARSafe vehicle alerts', text });
      await navigator.clipboard.writeText(text);
      setMsg(`Invite copied. Send it to ${name}.`);
    } catch {
      /* cancelled */
    }
  };

  return (
    <details className="p-3 rounded-xl bg-neutral-900 text-sm">
      <summary className="font-semibold cursor-pointer flex items-center gap-2"><BellRing className="w-4 h-4" /> Urgent alerts: who's told</summary>
      <div className="mt-2 space-y-3">
        <p className="text-xs text-neutral-300">
          If the Guard module is unplugged or opened, or the vehicle moves with the engine off (a tow, a flatbed or a thief), everyone below is told at once by app, text and email. Your lender is told only if you report the vehicle stolen.
        </p>
        {err && <p className="text-xs text-amber-300">{err}</p>}
        {!data && !err && <Loader2 className="w-4 h-4 animate-spin" />}
        {data?.heartbeat && (
          <p className={`text-xs ${data.heartbeat.silent ? 'text-red-300' : 'text-emerald-300'}`}>
            Cellular module {data.heartbeat.silent ? 'is NOT checking in' : 'checking in'}{data.heartbeat.lastMs ? ` · last ${when(data.heartbeat.lastMs)}` : ''}
          </p>
        )}

        <div className="space-y-2">
          <div className="font-semibold text-xs">You</div>
          <p className="text-xs text-neutral-400">
            App alerts are always on. {data?.ownerAlert.phone ? `Texts to ${data.ownerAlert.phone}. ` : ''}{data?.ownerAlert.email ? `Email to ${data.ownerAlert.email}.` : ''}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input className={input} placeholder="Your mobile" inputMode="tel" value={me.phone} onChange={(e) => setMe({ ...me, phone: e.target.value })} aria-label="Your mobile number for alerts" />
            <input className={input} placeholder="Your email" inputMode="email" value={me.email} onChange={(e) => setMe({ ...me, email: e.target.value })} aria-label="Your email for alerts" />
          </div>
          {me.phone && (
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={me.consent} onChange={(e) => setMe({ ...me, consent: e.target.checked })} className="mt-0.5" /> {SMS_CONSENT}
            </label>
          )}
          <button
            onClick={() => run('me', async () => { await call(`/api/v1/vehicles/${vehicleId}/alert-me`, { phone: me.phone, email: me.email, smsConsent: me.consent }); setMe({ phone: '', email: '', consent: false }); return 'Saved.'; })}
            disabled={!!busy || (!me.phone && !me.email) || (!!me.phone && !me.consent)}
            className={`${btn} w-full bg-neutral-800`}
          >
            Save my alert number / email
          </button>
        </div>

        <div className="space-y-2">
          <div className="font-semibold text-xs">Alert list</div>
          {data?.contacts.length === 0 && <p className="text-xs text-neutral-400">Nobody yet. Add co-owners, family or fleet admins, proxies and drivers.</p>}
          {data?.contacts.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
              <span>
                <span className="font-semibold">{c.name}</span> · {ROLE_LABEL[c.role]} ·{' '}
                {c.status === 'invited' ? <span className="text-amber-300">waiting for them to accept</span> : c.status === 'stopped' ? <span className="text-neutral-400">left the list</span> : [c.sms && `texts ${c.phone}`, c.emailOn && `email ${c.email}`].filter(Boolean).join(', ') || 'app alerts'}
              </span>
              <button onClick={() => run('rm', async () => { await call(`/api/v1/vehicles/${vehicleId}/alert-contacts/${c.id}`, undefined, 'DELETE'); return `${c.name} removed.`; })} aria-label={`Remove ${c.name}`} className="min-w-[44px] min-h-[44px] flex items-center justify-center">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {add ? (
            <div className="space-y-2 p-2 rounded-xl bg-neutral-950">
              <input className={input} placeholder="Name" value={add.name} onChange={(e) => setAdd({ ...add, name: e.target.value })} />
              <select className={input} value={add.role} onChange={(e) => setAdd({ ...add, role: e.target.value as ContactRole })} aria-label="Role">
                {CONTACT_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
              <input className={input} placeholder="Mobile number" inputMode="tel" value={add.phone} onChange={(e) => setAdd({ ...add, phone: e.target.value })} />
              <input className={input} placeholder="Email" inputMode="email" value={add.email} onChange={(e) => setAdd({ ...add, email: e.target.value })} />
              <p className="text-xs text-neutral-400">They get an invite link from you. Nothing is sent to them until they open it and agree.</p>
              <button
                onClick={() => run('add', async () => {
                  const r = await call<{ inviteLink: string }>(`/api/v1/vehicles/${vehicleId}/alert-contacts`, add);
                  setInvite({ name: add.name, link: r.inviteLink });
                  setAdd(null);
                })}
                disabled={!!busy || !add.name || (!add.phone && !add.email)}
                className={`${btn} w-full bg-cyan-500 text-neutral-950`}
              >
                {busy === 'add' && <Loader2 className="w-4 h-4 animate-spin" />} Create invite
              </button>
            </div>
          ) : (
            <button onClick={() => { setInvite(null); setAdd({ name: '', role: 'co_owner', phone: '', email: '' }); }} className={`${btn} w-full bg-neutral-800`}>
              <UserPlus className="w-4 h-4" /> Add someone
            </button>
          )}
          {invite && (
            <div className="p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs space-y-2">
              <p>Send this link to {invite.name}. It works for 14 days.</p>
              <button onClick={() => share(invite.link, invite.name)} className={`${btn} w-full bg-emerald-500 text-neutral-950`}><Copy className="w-4 h-4" /> Share invite</button>
            </div>
          )}
        </div>

        {data && data.recent.length > 0 && (
          <div className="space-y-1">
            <div className="font-semibold text-xs">Recent alerts</div>
            <ul className="text-xs space-y-1">
              {data.recent.map((a) => (
                <li key={a.id}>{when(a.atMs)} · {KIND_LABEL[a.kind] ?? a.kind} · {a.people} told{a.lenders ? ` (incl. lender)` : ''}</li>
              ))}
            </ul>
          </div>
        )}
        {msg && <p className="text-xs text-amber-200" role="status">{msg}</p>}
      </div>
    </details>
  );
};

const Page: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#050811] text-white flex items-center justify-center p-6">
    <div className="max-w-md w-full space-y-4">{children}</div>
  </div>
);

/** The page someone opens from an alert-list invite. Works signed out; signed in adds app alerts. */
export const AlertInviteScreen: React.FC<{ token: string; signedIn: boolean; onDone: () => void }> = ({ token, signedIn, onDone }) => {
  const [inv, setInv] = useState<{ name: string; role: ContactRole; vehicle: string; ownerFirstName: string; phone: string | null; email: string | null } | null>(null);
  const [err, setErr] = useState('');
  const [sms, setSms] = useState(false);
  const [email, setEmail] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    call<typeof inv>(`/api/v1/alert-invites/${encodeURIComponent(token)}`, undefined, 'GET').then(setInv).catch((e) => setErr((e as Error).message));
  }, [token]);
  const accept = async () => {
    setBusy(true);
    setErr('');
    try {
      await call(`/api/v1/alert-invites/${encodeURIComponent(token)}/accept`, { sms, email });
      setDone(true);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page>
      <h1 className="text-xl font-black flex items-center gap-2"><BellRing className="w-5 h-5" /> STEARSafe vehicle alerts</h1>
      {err && <p className="text-sm text-amber-300">{err}</p>}
      {!inv && !err && <Loader2 className="w-6 h-6 animate-spin" />}
      {inv && !done && (
        <>
          <p className="text-sm">
            {inv.ownerFirstName} added you ({inv.name}, {ROLE_LABEL[inv.role].toLowerCase()}) to the urgent alert list for <strong>{inv.vehicle}</strong>. You'll be told right away if its Guard module is removed or opened, if it moves with the engine off, or if it's reported stolen.
          </p>
          {inv.phone && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} className="mt-1" />
              <span>Text me at {inv.phone}. <span className="text-xs text-neutral-400">{SMS_CONSENT}</span></span>
            </label>
          )}
          {inv.email && (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} className="mt-1" /> Email me at {inv.email}
            </label>
          )}
          <p className="text-xs text-neutral-400">{signedIn ? 'You are signed in, so you will also get app alerts.' : 'Sign in to STEARSafe first if you also want app alerts.'} You can leave the list any time from any alert email, or by replying STOP to a text.</p>
          <button onClick={accept} disabled={busy || (!sms && !email && !signedIn)} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} Join the alert list
          </button>
        </>
      )}
      {done && <p className="text-sm text-emerald-300 flex items-center gap-2"><Check className="w-4 h-4" /> You're on the list. Thank you for watching out for {inv?.ownerFirstName}.</p>}
      <button onClick={onDone} className="text-sm text-neutral-400 underline">Close</button>
    </Page>
  );
};

/** The "stop these alerts" page linked from every alert email. */
export const AlertStopScreen: React.FC<{ token: string; onDone: () => void }> = ({ token, onDone }) => {
  const [state, setState] = useState<'ask' | 'busy' | 'done'>('ask');
  const [err, setErr] = useState('');
  const stop = async () => {
    setState('busy');
    try {
      await call(`/api/v1/alert-stop/${encodeURIComponent(token)}`);
      setState('done');
    } catch (e) {
      setErr((e as Error).message);
      setState('ask');
    }
  };
  return (
    <Page>
      <h1 className="text-xl font-black">Stop vehicle alerts</h1>
      {state === 'done' ? (
        <p className="text-sm text-emerald-300">Done. You won't get alerts for this vehicle, and your number and email were deleted from its list.</p>
      ) : (
        <>
          <p className="text-sm">Leave this vehicle's urgent alert list? The owner will see that you left.</p>
          <button onClick={stop} disabled={state === 'busy'} className={`${btn} w-full bg-red-600`}>Stop alerts</button>
        </>
      )}
      {err && <p className="text-sm text-amber-300">{err}</p>}
      <button onClick={onDone} className="text-sm text-neutral-400 underline">Close</button>
    </Page>
  );
};
