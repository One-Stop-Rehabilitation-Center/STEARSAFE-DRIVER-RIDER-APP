// Family & company ride groups: members, admins, monthly limits, the group card, and rides waiting for an admin's OK.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, Users } from 'lucide-react';
import { call } from './api';
import { money } from './types';

type Member = { uid: string; role: 'owner' | 'admin' | 'member'; name: string; monthlyLimitCents: number | null; perRideLimitCents?: number | null; teen?: boolean; spentThisMonthCents?: number };
type GroupView = {
  id: string; kind: 'family' | 'company'; name: string; myRole: Member['role'] | null; cap: number | null;
  hasCard: boolean; cardLast4: string | null; monthlyLimitCents: number | null; spentThisMonthCents?: number; members: Member[];
  rules: { familyMaxMembers: number; maxAdmins: number; approvalOverCents: number; approvalTimeoutMin: number };
};
type Pending = { jobId: string; riderName: string; fareCents: number; pickup?: string; dropoff?: string; requestedAtMs: number };

const dollarsToCents = (v: string): number | null => (v.trim() === '' ? null : Math.round(Number(v) * 100));
const centsToDollars = (c: number | null | undefined) => (c == null ? '' : (c / 100).toFixed(0));

export const GroupsScreen: React.FC<{ onBack: () => void; myUid: string; joinToken?: string | null }> = ({ onBack, myUid, joinToken }) => {
  const [data, setData] = useState<{ group: GroupView | null; pending: Pending[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [kind, setKind] = useState<'family' | 'company'>('family');
  const [name, setName] = useState('');
  const [employees, setEmployees] = useState('');
  const [invite, setInvite] = useState<{ link: string; text: string } | null>(null);

  const load = () => call<{ group: GroupView | null; pending: Pending[] }>('/api/v1/groups/mine', undefined, 'GET').then(setData).catch((e) => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  // Admins see new requests without refreshing.
  useEffect(() => {
    if (!data?.group || data.group.myRole === 'member') return;
    const t = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(t);
  }, [data?.group?.id, data?.group?.myRole]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setError(null); setNote(null);
    try { await fn(); await load(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const g = data?.group;
  const admin = g?.myRole === 'owner' || g?.myRole === 'admin';
  const owner = g?.myRole === 'owner';
  const btn = 'min-h-[44px] px-3 rounded-xl text-sm font-bold';
  const input = 'w-full min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm';

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black flex items-center gap-2"><Users className="w-5 h-5 text-cyan-300" /> Family & company groups</h2>
      {!data && !error && <Loader2 className="w-5 h-5 animate-spin" />}

      {data && !g && (
        <div className="space-y-3">
          {joinToken ? (
            <button onClick={() => run('join', async () => { const r = await call<{ name: string }>('/api/v1/groups/join', { token: joinToken }); setNote(`You joined ${r.name}.`); })} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>
              {busy === 'join' ? 'Joining…' : 'Join the group you were invited to'}
            </button>
          ) : (
            <p className="text-sm text-neutral-300">One card pays for everyone’s rides. Admins approve rides over $50 and set monthly limits. Got an invite link? Open it on this phone to join.</p>
          )}
          <div className="p-4 rounded-2xl bg-neutral-900 space-y-3">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Group type">
              {(['family', 'company'] as const).map((k) => (
                <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`${btn} ${kind === k ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-950 text-neutral-300'}`}>{k === 'family' ? 'Family (up to 5 + you)' : 'Company'}</button>
              ))}
            </div>
            <label className="block text-sm">Group name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={input} placeholder={kind === 'family' ? 'The Land family' : 'Company name'} /></label>
            {kind === 'company' && (
              <label className="block text-sm">Number of employees<input value={employees} onChange={(e) => setEmployees(e.target.value.replace(/\D/g, ''))} inputMode="numeric" className={input} placeholder="50 or more: no limit on riders" /></label>
            )}
            <button onClick={() => run('create', () => call('/api/v1/groups', { kind, name, employeeCount: Number(employees) || undefined }))} className={`${btn} w-full bg-emerald-500 text-neutral-950`}>{busy === 'create' ? 'Starting…' : 'Start my group'}</button>
          </div>
        </div>
      )}

      {g && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-neutral-900 space-y-1">
            <div className="font-bold">{g.name}</div>
            <div className="text-xs text-neutral-400">
              {g.kind === 'family' ? 'Family' : 'Company'} · {g.members.length}{admin ? '' : ' (you)'} {admin && (g.cap === null ? '· no limit on riders' : `of ${g.cap + 1} people`)} · you are {g.myRole}
            </div>
            <div className="text-sm">{g.hasCard ? `Group card${g.cardLast4 ? ` ending ${g.cardLast4}` : ''} pays for rides.` : 'No group card yet.'}</div>
            {owner && (
              <button onClick={() => run('card', async () => { const r = await call<{ url: string }>('/api/v1/groups/card', {}); window.location.assign(r.url); })} className={`${btn} mt-2 bg-cyan-500 text-neutral-950`}>{g.hasCard ? 'Change the group card' : 'Add the group card'}</button>
            )}
          </div>

          {admin && data!.pending.length > 0 && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
              <div className="font-bold">Waiting for your OK</div>
              {data!.pending.map((p) => (
                <div key={p.jobId} className="space-y-2">
                  <div className="text-sm">{p.riderName}: {money(p.fareCents)} · {p.pickup} → {p.dropoff}</div>
                  <div className="text-xs text-neutral-400">Expires {Math.max(0, Math.ceil((p.requestedAtMs + g.rules.approvalTimeoutMin * 60_000 - Date.now()) / 60_000))} min from now</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => run(`ok-${p.jobId}`, () => call(`/api/v1/groups/approvals/${p.jobId}`, { approve: true }))} className={`${btn} bg-emerald-500 text-neutral-950`}>Approve</button>
                    <button onClick={() => run(`no-${p.jobId}`, () => call(`/api/v1/groups/approvals/${p.jobId}`, { approve: false }))} className={`${btn} bg-neutral-800`}>Decline</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {admin && (
            <div className="p-4 rounded-2xl bg-neutral-900 space-y-2">
              <div className="font-bold">Group monthly limit</div>
              <div className="text-xs text-neutral-400">Spent this month: {money(g.spentThisMonthCents ?? 0)}. Leave empty for no limit.</div>
              <LimitField initial={centsToDollars(g.monthlyLimitCents)} busy={busy === 'glimit'} onSave={(v) => run('glimit', () => call('/api/v1/groups/limit', { monthlyLimitCents: dollarsToCents(v) }))} />
            </div>
          )}

          <div className="space-y-2">
            <div className="font-bold">{admin ? 'People' : 'Your limit'}</div>
            {g.members.map((m) => (
              <div key={m.uid} className="p-3 rounded-2xl bg-neutral-900 space-y-2">
                <div className="flex justify-between text-sm"><span className="font-semibold">{m.name}{m.uid === myUid ? ' (you)' : ''}</span><span className="text-neutral-400">{m.role}</span></div>
                <div className="text-xs text-neutral-400">This month: {money(m.spentThisMonthCents ?? 0)}{m.monthlyLimitCents != null ? ` of ${money(m.monthlyLimitCents)}` : ' · no personal limit'}</div>
                {admin && m.role !== 'owner' && (
                  <>
                    <LimitField initial={centsToDollars(m.monthlyLimitCents)} busy={busy === `lim-${m.uid}`} onSave={(v) => run(`lim-${m.uid}`, () => call(`/api/v1/groups/members/${m.uid}`, { monthlyLimitCents: dollarsToCents(v) }))} />
                    <LimitField per="ride" initial={centsToDollars(m.perRideLimitCents)} busy={busy === `ride-${m.uid}`} onSave={(v) => run(`ride-${m.uid}`, () => call(`/api/v1/groups/members/${m.uid}`, { perRideLimitCents: dollarsToCents(v) }))} />
                    {g.kind === 'family' && m.role === 'member' && (
                      <label className="flex items-start gap-2 text-xs">
                        <input type="checkbox" checked={!!m.teen} onChange={(e) => run(`teen-${m.uid}`, () => call(`/api/v1/groups/members/${m.uid}/teen`, { teen: e.target.checked }))} className="mt-0.5" />
                        Teen (13–17): every ride they book waits for a parent's OK.
                      </label>
                    )}
                    <div className="flex gap-2">
                      {owner && <button onClick={() => run(`role-${m.uid}`, () => call(`/api/v1/groups/members/${m.uid}`, { role: m.role === 'admin' ? 'member' : 'admin' }))} className={`${btn} bg-neutral-800`}>{m.role === 'admin' ? 'Make member' : 'Make admin'}</button>}
                      {(owner || m.role === 'member') && <button onClick={() => window.confirm(`Remove ${m.name} from the group?`) && run(`rm-${m.uid}`, () => call(`/api/v1/groups/members/${m.uid}/remove`, {}))} className={`${btn} bg-neutral-800 text-red-300`}>Remove</button>}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>

          {admin && (
            <div className="p-4 rounded-2xl bg-neutral-900 space-y-2">
              <div className="font-bold">Invite someone</div>
              <p className="text-xs text-neutral-400">You get a link to text or email from your own phone. It works once, for 7 days.</p>
              <div className="flex gap-2">
                <button onClick={() => run('inv', async () => setInvite(await call<{ link: string; text: string }>('/api/v1/groups/invites', { role: 'member' })))} className={`${btn} bg-cyan-500 text-neutral-950`}>Invite a rider</button>
                {owner && <button onClick={() => run('inva', async () => setInvite(await call<{ link: string; text: string }>('/api/v1/groups/invites', { role: 'admin' })))} className={`${btn} bg-neutral-800`}>Invite an admin</button>}
              </div>
              {invite && (
                <div className="space-y-2">
                  <input readOnly value={invite.link} className={input} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" />
                  <div className="flex gap-2">
                    <a href={`sms:?&body=${encodeURIComponent(invite.text)}`} className={`${btn} bg-neutral-800 leading-[44px]`}>Text it</a>
                    <a href={`mailto:?subject=${encodeURIComponent('Join my STEARSafe group')}&body=${encodeURIComponent(invite.text)}`} className={`${btn} bg-neutral-800 leading-[44px]`}>Email it</a>
                    <button onClick={() => { void navigator.clipboard?.writeText(invite.link); setNote('Link copied.'); }} className={`${btn} bg-neutral-800`}>Copy</button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button onClick={() => window.confirm(owner ? 'Close this group? (Everyone else must leave first.)' : 'Leave this group?') && run('leave', () => call(`/api/v1/groups/members/${myUid}/remove`, {}))} className={`${btn} w-full bg-neutral-900 text-red-300`}>{owner ? 'Close the group' : 'Leave the group'}</button>
        </div>
      )}
      {note && <p className="text-sm text-emerald-300">{note}</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
    </div>
  );
};

const LimitField: React.FC<{ initial: string; busy: boolean; onSave: (v: string) => void; per?: 'month' | 'ride' }> = ({ initial, busy, onSave, per = 'month' }) => {
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <div className="flex gap-2 items-center">
      <span className="text-sm">$</span>
      <input value={v} onChange={(e) => setV(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="No limit" aria-label={per === 'ride' ? 'Per-ride limit in dollars (over it needs approval)' : 'Monthly limit in dollars'} className="flex-1 min-h-[44px] px-3 rounded-xl bg-neutral-950 border border-white/15 text-sm" />
      <span className="text-xs text-neutral-400">/ {per}</span>
      <button onClick={() => onSave(v)} disabled={busy} className="min-h-[44px] px-3 rounded-xl text-sm font-bold bg-neutral-800">{busy ? '…' : 'Save'}</button>
    </div>
  );
};
