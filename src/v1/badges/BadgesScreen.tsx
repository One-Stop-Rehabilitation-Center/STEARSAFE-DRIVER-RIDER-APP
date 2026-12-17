// STEARSafe Workforce Badges. Three parts, all on the device; nothing is sent to STEARSafe:
//   My badge  — a worker's phone badge (photo + a code that changes every 30 seconds)
//   Company   — the employer's badge office: add people, permanent or temporary, turn off instantly, print cards, back up
//   Check     — scan or paste a badge and see right away if it is real, current and not turned off
import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  newKeyPair, issueBadge, liveCode, checkCode, signTurnedOffList, readTurnedOffList, fingerprint, sha256b64u,
  holderCode, readHolderCode, randomId, BADGE, type Check, type Credential, type BadgeKind,
} from '../../../shared/badges/badge';
import { store, backupCompany, restoreCompany, smallPhoto, type Company, type HeldBadge, type Worker } from './store';

type Tab = 'mine' | 'company' | 'check';
const btn = 'min-h-[48px] px-4 rounded-xl font-bold';
const card = 'rounded-2xl bg-neutral-900 border border-white/10 p-4 space-y-3';
const field = 'mt-1 w-full min-h-[44px] rounded-xl bg-neutral-800 px-3';
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function credOf(badge: string): Credential | null {
  try { const b = badge.split('.')[1]; return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b.length + 3) % 4)), (c) => c.charCodeAt(0)))) as Credential; } catch { return null; }
}
const photoBytes = (dataUrl: string) => new TextEncoder().encode(dataUrl) as Uint8Array<ArrayBuffer>;
const appBase = () => `${window.location.origin}${window.location.pathname}`;

const Qr: React.FC<{ text: string; label: string; size?: number }> = ({ text, label, size = 260 }) => {
  const [src, setSrc] = useState('');
  useEffect(() => { void QRCode.toDataURL(text, { margin: 2, width: 720, errorCorrectionLevel: 'L' }).then(setSrc).catch(() => setSrc('')); }, [text]);
  return src ? <img src={src} alt={label} width={size} height={size} className="mx-auto rounded-xl bg-white p-2" /> : <p className="text-xs text-neutral-400">Making code…</p>;
};

/** Reads #badge=…, #company=… links (the part after # never reaches any server). */
export function badgeLinkInUrl(): { badge?: string; photo?: string; company?: string; companyName?: string } | null {
  const h = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  if (h.get('badge')) return { badge: h.get('badge')!, photo: h.get('photo') ?? undefined };
  if (h.get('company')) return { company: h.get('company')!, companyName: h.get('name') ?? '' };
  return null;
}
const clearHash = () => window.history.replaceState(null, '', window.location.pathname + window.location.search);

export const BadgesScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [tab, setTab] = useState<Tab>(() => (store.company() ? 'company' : 'mine'));
  const [note, setNote] = useState<string | null>(null);

  // Incoming links: a badge for this phone, or a company to trust.
  useEffect(() => {
    const link = badgeLinkInUrl();
    if (!link) return;
    void (async () => {
      if (link.badge) {
        const cred = credOf(link.badge);
        const holder = store.holder();
        if (!cred) setNote('That badge link is damaged.');
        else if (cred.hk && holder?.publicRaw !== cred.hk) setNote('This badge was made for a different phone. Ask your employer to make it for this phone.');
        else if (cred.ph && (!link.photo || (await sha256b64u(photoBytes(link.photo))) !== cred.ph)) setNote('The photo in this link does not match the badge. Ask your employer to send it again.');
        else {
          store.setHeld([{ badge: link.badge, photo: link.photo, addedAtMs: Date.now() }, ...store.held().filter((b) => credOf(b.badge)?.id !== cred.id)]);
          setNote(`Badge from ${cred.cn} added to this phone.`);
          setTab('mine');
        }
      } else if (link.company) {
        const fp = await fingerprint(link.company);
        store.setTrusted([{ ck: link.company, name: link.companyName || 'Company', fingerprint: fp }, ...store.trusted().filter((t) => t.ck !== link.company)]);
        setNote(`${link.companyName || 'Company'} (code ${fp}) added to the companies you trust on this phone.`);
        setTab('check');
      }
      clearHash();
    })();
  }, []);

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-sm text-cyan-300 underline">Back</button>
      <h2 className="text-xl font-black">STEARSafe Badges</h2>
      <p className="text-sm text-neutral-400">Everything stays on this device. STEARSafe never receives names, photos, background checks or tax forms.</p>
      <div role="tablist" className="grid grid-cols-3 gap-2">
        {([['mine', 'My badge'], ['company', 'Company'], ['check', 'Check a badge']] as [Tab, string][]).map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setNote(null); }}
            className={`min-h-[44px] rounded-xl text-sm font-semibold ${tab === t ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900'}`}>{l}</button>
        ))}
      </div>
      {note && <p role="status" className="text-sm text-cyan-200">{note}</p>}
      {tab === 'mine' && <MyBadge />}
      {tab === 'company' && <CompanyOffice />}
      {tab === 'check' && <CheckBadge />}
    </div>
  );
};

// ================= Worker: my badge =================
const MyBadge: React.FC = () => {
  const [holder, setHolder] = useState(store.holder);
  const [held, setHeld] = useState<HeldBadge[]>(store.held);
  const [paste, setPaste] = useState('');
  const [showing, setShowing] = useState<HeldBadge | null>(null);

  const start = async () => { const k = await newKeyPair(); store.setHolder(k); setHolder(k); };
  const addPasted = () => {
    const t = paste.trim();
    const link = t.includes('#badge=') ? new URLSearchParams(t.split('#')[1]) : null;
    const badge = link?.get('badge') ?? t;
    if (!credOf(badge)) return;
    const next = [{ badge, photo: link?.get('photo') ?? undefined, addedAtMs: Date.now() }, ...held];
    store.setHeld(next); setHeld(next); setPaste('');
  };

  if (showing) return <LiveBadge held={showing} holderJwk={holder!.privateJwk} onClose={() => setShowing(null)} />;
  return (
    <div className="space-y-3">
      {held.map((h) => {
        const c = credOf(h.badge)!;
        const expired = Date.now() > c.exp;
        return (
          <div key={c.id} className={card}>
            <div className="flex items-center gap-3">
              {h.photo && <img src={h.photo} alt="" className="w-14 h-14 rounded-xl object-cover" />}
              <div className="flex-1"><p className="font-bold">{c.cn}</p><p className="text-sm text-neutral-300">{c.r} · {c.k === 'temporary' ? 'Temporary' : 'Permanent'}</p>
                <p className={`text-xs ${expired ? 'text-red-300' : 'text-neutral-400'}`}>{expired ? 'Expired' : 'Good until'} {new Date(c.exp).toLocaleDateString()}</p></div>
            </div>
            <div className="flex gap-2">
              {c.hk && holder ? <button onClick={() => setShowing(h)} className={`${btn} flex-1 bg-cyan-500 text-neutral-950`}>Show my badge</button>
                : <p className="text-xs text-neutral-400 flex-1">Printed-card badge. Use the card your employer gave you.</p>}
              <button onClick={() => { if (window.confirm('Remove this badge from this phone?')) { const n = held.filter((x) => x !== h); store.setHeld(n); setHeld(n); } }} className={`${btn} bg-neutral-800 text-sm`}>Remove</button>
            </div>
          </div>
        );
      })}
      <div className={card}>
        <h3 className="font-bold">Get a badge from your employer</h3>
        {!holder ? (
          <><p className="text-sm text-neutral-300">First, set up this phone. It makes a private key that never leaves the phone, so your badge only works here.</p>
            <button onClick={() => void start()} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>Set up this phone</button></>
        ) : (
          <><p className="text-sm text-neutral-300"><b>Step 1.</b> Show this code to your employer so they can make your badge for this phone:</p>
            <Qr text={holderCode(holder.publicRaw)} label="Code for your employer" size={200} />
            <button onClick={() => void navigator.clipboard?.writeText(holderCode(holder.publicRaw))} className={`${btn} w-full bg-neutral-800 text-sm`}>Copy this code to send instead</button>
            <p className="text-sm text-neutral-300"><b>Step 2.</b> Open the badge link they send you, or paste it here:</p>
            <div className="flex gap-2"><input value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="Paste badge link" aria-label="Paste badge link" className={field + ' mt-0'} />
              <button onClick={addPasted} className={`${btn} bg-neutral-800`}>Add</button></div></>
        )}
      </div>
    </div>
  );
};

const LiveBadge: React.FC<{ held: HeldBadge; holderJwk: JsonWebKey; onClose: () => void }> = ({ held, holderJwk, onClose }) => {
  const c = credOf(held.badge)!;
  const [code, setCode] = useState('');
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    let step = -1;
    const tick = async () => {
      const t = Date.now(); setNow(t);
      const s = Math.floor(t / BADGE.stepMs);
      if (s !== step) { step = s; setCode(await liveCode(held.badge, holderJwk, t)); }
    };
    void tick();
    const i = setInterval(() => void tick(), 1000);
    let lock: { release?: () => void } | null = null;
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => void }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { clearInterval(i); lock?.release?.(); };
  }, [held.badge, holderJwk]);
  const secs = 30 - Math.floor((now % BADGE.stepMs) / 1000);
  return (
    <div className="rounded-3xl bg-white text-neutral-950 p-5 space-y-3 text-center">
      <p className="text-xs font-bold tracking-widest text-cyan-700">STEARSAFE VERIFIED BADGE</p>
      {held.photo && <img src={held.photo} alt={`Photo of ${c.n}`} className="w-40 h-40 mx-auto rounded-2xl object-cover" />}
      <p className="text-2xl font-black">{c.n}</p>
      <p className="font-semibold">{c.r}</p>
      <p className="text-sm">{c.cn}</p>
      {/* Moving bar and live clock: a still screenshot is easy to spot. */}
      <div className="h-2 rounded-full bg-neutral-200 overflow-hidden"><div className="h-full bg-cyan-500 transition-all" style={{ width: `${(secs / 30) * 100}%` }} /></div>
      <p className="text-lg font-mono font-bold">{new Date(now).toLocaleTimeString()}</p>
      {code ? <Qr text={code} label="Your live badge code" size={240} /> : null}
      <p className="text-xs">Code changes in {secs}s · Good until {new Date(c.exp).toLocaleDateString()}</p>
      <button onClick={onClose} className={`${btn} w-full bg-neutral-900 text-white`}>Done</button>
    </div>
  );
};

// ================= Employer: badge office =================
const CompanyOffice: React.FC = () => {
  const [co, setCo] = useState<Company | null>(store.company);
  const [name, setName] = useState('');
  const [fp, setFp] = useState('');
  const save = (c: Company | null) => { store.setCompany(c); setCo(c); };
  useEffect(() => { if (co) void fingerprint(co.key.publicRaw).then(setFp); }, [co]);

  if (!co) {
    return (
      <div className={card}>
        <h3 className="font-bold">Set up your company’s badge office</h3>
        <p className="text-sm text-neutral-300">This device becomes your badge office. Your workers’ names, photos and badge records stay on this device (and in backups you keep). STEARSafe never sees them.</p>
        <label className="block text-sm">Company name<input value={name} onChange={(e) => setName(e.target.value)} className={field} /></label>
        <button disabled={!name.trim()} onClick={async () => save({ name: name.trim(), key: await newKeyPair(), workers: [] })} className={`${btn} w-full bg-cyan-500 text-neutral-950 disabled:opacity-40`}>Create badge office</button>
        <RestoreBackup onRestored={save} />
      </div>
    );
  }
  const companyLink = `${appBase()}#company=${co.key.publicRaw}&name=${encodeURIComponent(co.name)}`;
  return (
    <div className="space-y-3">
      <div className={card}>
        <h3 className="font-bold">{co.name}</h3>
        <p className="text-sm">Company code: <span className="font-mono font-bold text-cyan-300">{fp}</span></p>
        <p className="text-xs text-neutral-400">Give homes and front desks your company link so their phones trust your badges. If they ask, read them your company code.</p>
        <div className="flex gap-2">
          <button onClick={() => void (navigator.share ? navigator.share({ title: `${co.name} badges`, url: companyLink }) : navigator.clipboard?.writeText(companyLink))} className={`${btn} flex-1 bg-neutral-800 text-sm`}>Share company link</button>
        </div>
      </div>
      <AddWorker co={co} onChange={save} />
      <WorkerList co={co} onChange={save} />
      <TurnedOffList co={co} onChange={save} />
      <Backup co={co} onReset={() => { if (window.confirm('Remove the badge office from this device? Make a backup first, or you will lose it — STEARSafe cannot recover it.')) save(null); }} />
    </div>
  );
};

const LENGTHS: [string, number][] = [['1 day', 1], ['1 week', 7], ['30 days', 30], ['90 days', 90], ['1 year', 365]];

const AddWorker: React.FC<{ co: Company; onChange: (c: Company) => void }> = ({ co, onChange }) => {
  const [f, setF] = useState({ name: '', role: '', kind: 'permanent' as BadgeKind, days: 30, phone: '', photo: '', wdays: [1, 2, 3, 4, 5], from: '08:00', to: '17:00' });
  const [made, setMade] = useState<{ worker: Worker; link?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });

  const make = async () => {
    setErr(null);
    try {
      const hk = f.phone.trim() ? readHolderCode(f.phone) : null;
      if (f.phone.trim() && !hk) throw new Error('That phone code is not right. Ask the worker to copy it again from “My badge”.');
      const now = Date.now();
      const exp = now + f.days * 86_400_000;
      const id = randomId();
      const badge = await issueBadge(co.key, {
        cn: co.name, id, n: f.name, r: f.role || 'Staff', k: f.kind, iat: now, exp,
        ...(f.kind === 'temporary' ? { win: { days: f.wdays, from: f.from, to: f.to } } : {}),
        ...(hk ? { hk } : {}),
        ...(f.photo ? { ph: await sha256b64u(photoBytes(f.photo)) } : {}),
        ...(co.listUrl ? { rl: co.listUrl } : {}),
      });
      const worker: Worker = { id, name: f.name.trim(), role: f.role.trim() || 'Staff', kind: f.kind, photo: f.photo || undefined, holderKey: hk ?? undefined, issuedAtMs: now, expMs: exp, off: false, badge,
        ...(f.kind === 'temporary' ? { win: { days: f.wdays, from: f.from, to: f.to } } : {}) };
      onChange({ ...co, workers: [worker, ...co.workers] });
      const link = hk ? `${appBase()}#badge=${badge}${f.photo ? `&photo=${encodeURIComponent(f.photo)}` : ''}` : undefined;
      setMade({ worker, link });
      setF({ ...f, name: '', role: '', phone: '', photo: '' });
    } catch (e) { setErr((e as Error).message); }
  };

  if (made) return <IssuedBadge worker={made.worker} link={made.link} co={co} onDone={() => setMade(null)} />;
  return (
    <div className={card}>
      <h3 className="font-bold">Add a person</h3>
      <label className="block text-sm">Full name<input value={f.name} onChange={(e) => set({ name: e.target.value })} className={field} /></label>
      <label className="block text-sm">Role<input value={f.role} onChange={(e) => set({ role: e.target.value })} placeholder="Housekeeper, Nurse, Contractor…" className={field} /></label>
      <label className="block text-sm">Photo
        <input type="file" accept="image/*" capture="user" onChange={async (e) => { const file = e.target.files?.[0]; if (file) set({ photo: await smallPhoto(file) }); }} className="mt-1 block text-sm" />
      </label>
      {f.photo && <img src={f.photo} alt="Badge photo" className="w-20 h-20 rounded-xl object-cover" />}
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">Badge type<select value={f.kind} onChange={(e) => set({ kind: e.target.value as BadgeKind, days: e.target.value === 'temporary' ? 1 : 30 })} className={field}>
          <option value="permanent">Permanent (employee)</option><option value="temporary">Temporary (guest, contractor)</option></select></label>
        <label className="text-sm">Good for<select value={f.days} onChange={(e) => set({ days: Number(e.target.value) })} className={field}>
          {LENGTHS.map(([l, d]) => <option key={d} value={d}>{l}</option>)}</select></label>
      </div>
      {f.kind === 'permanent' && <p className="text-xs text-neutral-400">Permanent badges stay on until you turn them off. Renew them before they run out; shorter periods limit risk if a phone is lost.</p>}
      {f.kind === 'temporary' && (
        <div className="space-y-2">
          <p className="text-sm">Only on these days and hours:</p>
          <div className="flex flex-wrap gap-1">{DAY.map((d, i) => (
            <button key={d} onClick={() => set({ wdays: f.wdays.includes(i) ? f.wdays.filter((x) => x !== i) : [...f.wdays, i] })}
              aria-pressed={f.wdays.includes(i)} className={`min-h-[40px] px-3 rounded-lg text-sm ${f.wdays.includes(i) ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-800'}`}>{d}</button>))}</div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">From<input type="time" value={f.from} onChange={(e) => set({ from: e.target.value })} className={field} /></label>
            <label className="text-sm">To<input type="time" value={f.to} onChange={(e) => set({ to: e.target.value })} className={field} /></label>
          </div>
        </div>
      )}
      <label className="block text-sm">Their phone code (from “My badge” on their phone)
        <input value={f.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="SSK1.… — leave blank for a printed card only" className={field} />
      </label>
      <p className="text-xs text-neutral-400">Phone badges are strongest: the code changes every 30 seconds, so a screenshot or copy doesn’t work. Printed cards can be copied, so checkers must compare the face.</p>
      <p className="text-xs text-neutral-400">Background checks and tax forms: run them through your own background-check and payroll providers. Results go to you, not STEARSafe.</p>
      {err && <p role="alert" className="text-sm text-red-300">{err}</p>}
      <button disabled={!f.name.trim() || (f.kind === 'temporary' && f.wdays.length === 0)} onClick={() => void make()} className={`${btn} w-full bg-cyan-500 text-neutral-950 disabled:opacity-40`}>Make badge</button>
    </div>
  );
};

const IssuedBadge: React.FC<{ worker: Worker; link?: string; co: Company; onDone: () => void }> = ({ worker, link, co, onDone }) => (
  <div className={card}>
    <h3 className="font-bold">Badge ready for {worker.name}</h3>
    {link ? (
      <>
        <p className="text-sm text-neutral-300">Send this link to {worker.name} by text or email. It only works on their phone.</p>
        <button onClick={() => void (navigator.share ? navigator.share({ title: `${co.name} badge`, url: link }) : navigator.clipboard?.writeText(link))} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>Send badge link</button>
      </>
    ) : null}
    <PrintCard worker={worker} co={co} />
    <button onClick={onDone} className={`${btn} w-full bg-neutral-800`}>Done</button>
  </div>
);

const PrintCard: React.FC<{ worker: Worker; co: Company }> = ({ worker, co }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const print = () => {
    const w = window.open('', '_blank', 'width=420,height=640');
    if (!w || !ref.current) return;
    w.document.write(`<html><head><title>${co.name} badge</title></head><body style="font-family:system-ui;margin:0;display:flex;justify-content:center">${ref.current.outerHTML}</body></html>`);
    w.document.close(); w.focus(); w.print();
  };
  return (
    <div className="space-y-2">
      <div ref={ref} style={{ width: 300, background: '#fff', color: '#0a0a0a', borderRadius: 16, padding: 16, textAlign: 'center', border: '1px solid #ddd' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 2, color: '#0e7490' }}>STEARSAFE VERIFIED BADGE</div>
        {worker.photo && <img src={worker.photo} alt="" style={{ width: 110, height: 110, borderRadius: 12, objectFit: 'cover', margin: '8px auto' }} />}
        <div style={{ fontSize: 20, fontWeight: 900 }}>{worker.name}</div>
        <div style={{ fontWeight: 600 }}>{worker.role}</div>
        <div style={{ fontSize: 13 }}>{co.name}</div>
        <Qr text={worker.badge} label="Badge code" size={150} />
        <div style={{ fontSize: 10 }}>{worker.kind === 'temporary' ? 'Temporary' : 'Permanent'} · Good until {new Date(worker.expMs).toLocaleDateString()}</div>
      </div>
      {!worker.holderKey && <button onClick={print} className={`${btn} w-full bg-neutral-800 text-sm`}>Print card</button>}
    </div>
  );
};

const WorkerList: React.FC<{ co: Company; onChange: (c: Company) => void }> = ({ co, onChange }) => {
  const [q, setQ] = useState('');
  const list = co.workers.filter((w) => !q || `${w.name} ${w.role}`.toLowerCase().includes(q.toLowerCase()));
  if (co.workers.length === 0) return null;
  const turnOff = (w: Worker) => {
    if (!window.confirm(`Turn off ${w.name}'s badge now? This cannot be undone; you can make a new badge later.`)) return;
    onChange({ ...co, workers: co.workers.map((x) => (x.id === w.id ? { ...x, off: true } : x)) });
  };
  return (
    <div className={card}>
      <h3 className="font-bold">People ({co.workers.filter((w) => !w.off && w.expMs > Date.now()).length} active)</h3>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search people" className={field} />
      {list.map((w) => {
        const state = w.off ? 'Turned off' : w.expMs < Date.now() ? 'Expired' : 'Active';
        return (
          <div key={w.id} className="flex items-center gap-3 border-t border-white/5 pt-2">
            {w.photo ? <img src={w.photo} alt="" className="w-10 h-10 rounded-lg object-cover" /> : <div className="w-10 h-10 rounded-lg bg-neutral-800" />}
            <div className="flex-1 text-sm"><p className="font-semibold">{w.name}</p><p className="text-neutral-400">{w.role} · {w.kind} · {w.holderKey ? 'phone' : 'card'} · until {new Date(w.expMs).toLocaleDateString()}</p></div>
            <span className={`text-xs font-bold ${state === 'Active' ? 'text-emerald-300' : 'text-red-300'}`}>{state}</span>
            {state === 'Active' && <button onClick={() => turnOff(w)} className="min-h-[40px] px-3 rounded-lg bg-red-600 text-white text-sm font-bold">Turn off</button>}
          </div>
        );
      })}
    </div>
  );
};

const TurnedOffList: React.FC<{ co: Company; onChange: (c: Company) => void }> = ({ co, onChange }) => {
  const [url, setUrl] = useState(co.listUrl ?? '');
  const offIds = co.workers.filter((w) => w.off).map((w) => w.id);
  const download = async () => {
    const text = await signTurnedOffList(co.key, offIds);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    a.download = 'stearsafe-badges-off.txt'; a.click();
  };
  return (
    <div className={card}>
      <h3 className="font-bold">Instant turn-off for every scanner</h3>
      <p className="text-sm text-neutral-300">Turned-off badges stop working on scanners that check your “turned off” list. You keep the list on your own website or storage — it holds only badge numbers, no names.</p>
      <ol className="text-xs text-neutral-400 list-decimal pl-5 space-y-1">
        <li>Put the address where you’ll keep the file below (must start with https://; it must allow other sites to read it — GitHub Pages does). New badges carry this address.</li>
        <li>After turning someone off, tap “Download list” and replace the file at that address.</li>
        <li>Without a list, badges still end on their own when their time runs out.</li>
      </ol>
      <label className="block text-sm">List address<input value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => onChange({ ...co, listUrl: /^https:\/\//i.test(url.trim()) ? url.trim() : undefined })} placeholder="https://yourcompany.com/stearsafe-badges-off.txt" className={field} /></label>
      <button onClick={() => void download()} className={`${btn} w-full bg-neutral-800`}>Download list ({offIds.length} turned off)</button>
    </div>
  );
};

const Backup: React.FC<{ co: Company; onReset: () => void }> = ({ co, onReset }) => {
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className={card}>
      <h3 className="font-bold">Backup (keep it yourself)</h3>
      <p className="text-sm text-neutral-300">If this device is lost and you have no backup, your badge office is gone — STEARSafe never had a copy. Save an encrypted backup to your own cloud storage.</p>
      <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Backup password (10+ characters)" aria-label="Backup password" className={field} />
      <button onClick={async () => {
        try {
          const blob = await backupCompany(co, pass);
          const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${co.name.replace(/[^A-Za-z0-9 _-]/g, '')}-badge-backup.json`; a.click();
          setMsg('Backup saved. Store it in your company’s cloud storage and keep the password somewhere safe.');
        } catch (e) { setMsg((e as Error).message); }
      }} className={`${btn} w-full bg-neutral-800`}>Download encrypted backup</button>
      {msg && <p role="status" className="text-sm text-cyan-200">{msg}</p>}
      <button onClick={onReset} className="text-xs text-red-300 underline">Remove badge office from this device</button>
    </div>
  );
};

const RestoreBackup: React.FC<{ onRestored: (c: Company) => void }> = ({ onRestored }) => {
  const [pass, setPass] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <details className="text-sm"><summary className="cursor-pointer text-cyan-300">Restore from a backup</summary>
      <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Backup password" aria-label="Backup password" className={field} />
      <input type="file" accept="application/json" className="mt-2 block" onChange={async (e) => {
        const file = e.target.files?.[0]; if (!file) return;
        try { onRestored(await restoreCompany(await file.text(), pass)); } catch (x) { setErr((x as Error).message); }
      }} />
      {err && <p role="alert" className="text-red-300">{err}</p>}
    </details>
  );
};

// ================= Anyone: check a badge =================
async function fetchTurnedOff(cred: Credential) {
  if (!cred.rl || !navigator.onLine) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(cred.rl, { cache: 'no-store', signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    return r.ok ? await readTurnedOffList((await r.text()).slice(0, 200_000), cred.ck) : null;
  } catch { return null; } finally { clearTimeout(t); }
}

const CheckBadge: React.FC = () => {
  const [text, setText] = useState('');
  const [res, setRes] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [trusted, setTrusted] = useState(store.trusted);
  const [scanning, setScanning] = useState(false);
  const trustedKeys = useMemo(() => trusted.map((t) => t.ck), [trusted]);

  const run = async (code: string) => {
    setBusy(true); setRes(null);
    try {
      const cred = credOf(code.split('.').slice(0, 3).join('.'));
      const list = cred ? await fetchTurnedOff(cred) : null;
      const r = await checkCode(code, { trustedCompanyKeys: trustedKeys, turnedOff: list });
      setRes(r);
      try { navigator.vibrate?.(r.ok ? 80 : [200, 80, 200]); } catch { /* none */ }
    } finally { setBusy(false); }
  };
  const trust = async () => {
    if (!res?.cred) return;
    const t = [{ ck: res.cred.ck, name: res.cred.cn, fingerprint: res.company!.fingerprint }, ...trusted.filter((x) => x.ck !== res.cred!.ck)];
    store.setTrusted(t); setTrusted(t); await run(text);
  };

  return (
    <div className="space-y-3">
      <div className={card}>
        <h3 className="font-bold">Check a badge</h3>
        {scanning ? <Scanner onCode={(c) => { setScanning(false); setText(c); void run(c); }} onClose={() => setScanning(false)} />
          : <button onClick={() => setScanning(true)} className={`${btn} w-full bg-cyan-500 text-neutral-950`}>Scan with camera</button>}
        <div className="flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Or paste a badge code" aria-label="Badge code" className={field + ' mt-0'} />
          <button disabled={!text.trim() || busy} onClick={() => void run(text)} className={`${btn} bg-neutral-800 disabled:opacity-40`}>Check</button>
        </div>
        <p className="text-xs text-neutral-400">Nothing about the person is saved or sent anywhere. The check happens on this phone.</p>
      </div>
      {res && (
        <div role="alert" className={`rounded-2xl p-4 space-y-2 ${res.ok ? (res.level === 'phone' && res.company?.trusted ? 'bg-emerald-950 border border-emerald-500' : 'bg-amber-950 border border-amber-500') : 'bg-red-950 border border-red-500'}`}>
          <p className="text-2xl font-black">{res.ok ? (res.company?.trusted ? '✓ Valid badge' : '✓ Real badge — company not yet trusted') : '✗ Do not accept'}</p>
          {res.cred && (
            <div className="text-sm">
              <p className="text-lg font-bold">{res.cred.n}</p>
              <p>{res.cred.r} · {res.cred.cn}</p>
              <p className="text-neutral-300">{res.cred.k === 'temporary' ? 'Temporary' : 'Permanent'} · good until {new Date(res.cred.exp).toLocaleString()}{res.cred.win ? ` · ${res.cred.win.days.map((d) => DAY[d]).join(' ')} ${res.cred.win.from}–${res.cred.win.to}` : ''}</p>
              <p className="text-neutral-300">Company code {res.company?.fingerprint}</p>
            </div>
          )}
          {res.problems.map((p) => <p key={p} className="text-sm text-red-200">• {p}</p>)}
          {res.warnings.map((w) => <p key={w} className="text-sm text-amber-200">• {w}</p>)}
          {res.ok && <p className="text-sm font-semibold">Now compare their face with the photo on their badge.</p>}
          {res.cred && !res.company?.trusted && res.problems.length === 0 && (
            <button onClick={() => { if (window.confirm(`Only trust ${res.cred!.cn} if the company confirmed its code is ${res.company!.fingerprint}. Trust it?`)) void trust(); }} className={`${btn} w-full bg-neutral-800`}>Trust {res.cred.cn} on this phone</button>
          )}
        </div>
      )}
      {trusted.length > 0 && (
        <div className={card}>
          <h3 className="text-sm font-bold">Companies you trust on this phone</h3>
          {trusted.map((t) => (
            <div key={t.ck} className="flex items-center justify-between text-sm">
              <span>{t.name} <span className="font-mono text-neutral-400">{t.fingerprint}</span></span>
              <button onClick={() => { const n = trusted.filter((x) => x.ck !== t.ck); store.setTrusted(n); setTrusted(n); }} className="text-red-300 underline text-xs">Remove</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** Camera scanning: the phone's built-in barcode reader when it has one, otherwise the html5-qrcode library. */
const Scanner: React.FC<{ onCode: (c: string) => void; onClose: () => void }> = ({ onCode, onClose }) => {
  const id = 'stearsafe-badge-scanner';
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let done = false;
    const found = (c: string) => { if (!done && c.startsWith(BADGE.prefix)) { done = true; stop?.(); onCode(c); } };
    void (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        const s = new Html5Qrcode(id);
        await s.start({ facingMode: 'environment' }, { fps: 10, qrbox: 260 }, (t: string) => found(t), () => {});
        stop = () => { void s.stop().catch(() => {}); };
      } catch (e) {
        setErr('Could not open the camera. Allow camera access, or paste the code instead.');
        console.warn(e);
      }
    })();
    return () => { done = true; stop?.(); };
  }, [onCode]);
  return (
    <div className="space-y-2">
      <div id={id} className="w-full rounded-xl overflow-hidden bg-black min-h-[260px]" />
      {err && <p role="alert" className="text-sm text-amber-300">{err}</p>}
      <button onClick={onClose} className={`${btn} w-full bg-neutral-800`}>Stop camera</button>
    </div>
  );
};
