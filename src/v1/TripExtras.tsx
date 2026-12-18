// Trip extras restored from earlier builds on real data: messages, driver photo, rate & tip,
// the Michigan electronic receipt, share-my-trip, proof of delivery, driver photo setup, offline notice.
import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, Star, Receipt as ReceiptIcon, Share2, Camera, WifiOff, Loader2, UserCircle2 } from 'lucide-react';
import { call } from './api';
import { money, type Job, type Profile } from './types';
import { RATES } from '../../server/pricing';
import {
  RIDER_PRESETS,
  DRIVER_PRESETS,
  MESSAGE_STATUSES,
  messagesOpen,
  REPORT_KINDS,
  COMPLIMENTS,
  TIP_CHOICES_CENTS,
  buildReceipt,
  receiptText,
  driverMayType,
  DELIVERY_TYPES,
  averageRating,
} from '../../shared/trip/extras';

// ---------- Driver photo shown to the rider ----------

export const DriverFace: React.FC<{ job: Job }> = ({ job }) =>
  job.driverPhoto ? (
    <img src={job.driverPhoto} alt={`Photo of your driver ${job.driverName ?? ''}`} className="w-14 h-14 rounded-full object-cover border-2 border-cyan-400 shrink-0" />
  ) : (
    <div className="w-14 h-14 rounded-full bg-neutral-800 flex items-center justify-center shrink-0" aria-hidden>
      <UserCircle2 className="w-8 h-8 text-neutral-500" />
    </div>
  );

// ---------- Trip messages ----------

export const TripMessages: React.FC<{ job: Job; viewer: 'rider' | 'driver'; handsFree?: boolean; speak?: (t: string, lang?: string) => void }> = ({ job, viewer, handsFree = false, speak }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const msgs = job.messages ?? [];
  const seen = useRef(msgs.length);
  const other = viewer === 'rider' ? 'driver' : 'rider';
  const canType = viewer === 'rider' || driverMayType(handsFree);
  const presets = viewer === 'rider' ? RIDER_PRESETS : DRIVER_PRESETS;

  // Read new messages from the other person aloud (drivers keep their eyes on the road).
  useEffect(() => {
    if (msgs.length > seen.current) {
      const fresh = msgs.slice(seen.current).filter((m) => m.from === other);
      if (fresh.length) {
        setOpen(true);
        const who = other === 'driver' ? 'Your driver' : 'Your rider';
        fresh.forEach((m) => speak?.(`${who} says: ${m.translated?.text ?? m.text}`, m.translated?.lang ?? m.lang));
      }
    }
    seen.current = msgs.length;
  }, [msgs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!messagesOpen(job as Job & { lostItemUntilMs?: number })) return null;

  const sendText = async (t: string) => {
    setBusy(true);
    setError(null);
    try {
      await call(`/api/v1/jobs/${job.id}/message`, { text: t });
      setText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const unread = msgs.length > 0 && msgs[msgs.length - 1].from === other;
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
        <MessageCircle className="w-4 h-4 text-cyan-300" /> Message your {other}
        {unread && <span className="ml-1 px-2 py-0.5 rounded-full bg-cyan-500 text-neutral-950 text-xs font-bold">New</span>}
      </button>
    );
  }

  return (
    <section aria-label="Trip messages" className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold flex items-center gap-2"><MessageCircle className="w-4 h-4 text-cyan-300" /> Trip messages</h4>
        <button onClick={() => setOpen(false)} className="text-xs text-neutral-400 underline">Hide</button>
      </div>
      <ul className="space-y-1.5 max-h-48 overflow-y-auto" aria-live="polite">
        {msgs.length === 0 && <li className="text-xs text-neutral-500">No messages yet. Your phone number is never shared.</li>}
        {msgs.map((m, i) => (
          <li key={i} className={`text-sm px-3 py-2 rounded-xl max-w-[85%] ${m.from === viewer ? 'ml-auto bg-cyan-500/20 text-cyan-50' : 'bg-neutral-800'}`}>
            {m.from !== viewer && m.translated ? (
              <>
                <span className="block">{m.translated.text}</span>
                <span className="block text-[11px] text-neutral-400 mt-0.5">Translated · original: {m.text}</span>
              </>
            ) : (
              m.text
            )}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button key={p} disabled={busy} onClick={() => sendText(p)} className="min-h-[36px] px-3 rounded-full bg-neutral-800 text-xs font-semibold">
            {p}
          </button>
        ))}
      </div>
      {canType ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void sendText(text);
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Type a message" aria-label="Message" className="flex-1 min-h-[44px] px-3 rounded-xl bg-neutral-900 border border-white/15 text-sm" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Send" className="min-w-[44px] min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 flex items-center justify-center disabled:opacity-40">
            <Send className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <p className="text-xs text-emerald-300">Hands-free: tap a quick reply. Typing opens when you’re parked.</p>
      )}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </section>
  );
};

// ---------- Share my trip with someone I trust ----------

export const ShareTrip: React.FC<{ job: Job }> = ({ job }) => {
  const [note, setNote] = useState<string | null>(null);
  const text = [
    `I'm on a STEARSafe ${job.type === 'ride' ? 'ride' : 'trip'}.`,
    job.driverName ? `Driver: ${job.driverName}${job.driverVehicle ? `, ${job.driverVehicle}` : ''}${job.driverPlate ? `, plate ${job.driverPlate}` : ''}.` : '',
    `From ${job.pickup.label} to ${job.dropoff.label}.`,
    `Started ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`,
  ]
    .filter(Boolean)
    .join(' ');
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'My STEARSafe trip', text });
        return;
      }
    } catch {
      return; // the person closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(text);
      setNote('Trip details copied. Paste them into a text to someone you trust.');
    } catch {
      setNote(text);
    }
  };
  return (
    <div className="space-y-1">
      <button onClick={share} className="w-full min-h-[44px] rounded-xl bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
        <Share2 className="w-4 h-4 text-cyan-300" /> Share my trip with someone I trust
      </button>
      {note && <p role="status" className="text-xs text-neutral-300">{note}</p>}
    </div>
  );
};

// ---------- Rate and tip ----------

export const RateAndTip: React.FC<{ job: Job }> = ({ job }) => {
  const [stars, setStars] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [safetyIssue, setSafetyIssue] = useState(false);
  const [tip, setTip] = useState<number | null>(null);
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rated = !!job.rating;
  const tipped = job.tip?.status === 'paid';
  const canTip = job.paymentStatus === 'paid' && !tipped;
  if (job.status !== 'completed' || !job.driverId || (rated && !canTip)) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!rated) {
        if (!stars) throw new Error('Tap a star rating first.');
        const r = await call<{ review: boolean }>(`/api/v1/jobs/${job.id}/rate`, { stars, compliments: picked, comment, safetyIssue });
        setMsg(r.review ? 'Thank you. Our safety team will review this trip.' : 'Thank you for rating your driver.');
      }
      const cents = custom ? Math.round(parseFloat(custom) * 100) : tip;
      if (cents && canTip) {
        const t = await call<{ checkoutUrl: string }>(`/api/v1/jobs/${job.id}/tip`, { cents });
        window.location.href = t.checkoutUrl;
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Rate and tip your driver" className="p-3 rounded-xl bg-neutral-950 border border-white/10 space-y-3">
      {!rated && (
        <>
          <div className="text-sm font-bold">How was your trip with {job.driverName || 'your driver'}?</div>
          <div className="flex gap-1" role="radiogroup" aria-label="Star rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => setStars(n)} className="min-w-[44px] min-h-[44px] flex items-center justify-center">
                <Star className={`w-7 h-7 ${n <= stars ? 'fill-amber-400 text-amber-400' : 'text-neutral-600'}`} />
              </button>
            ))}
          </div>
          {stars >= 4 && (
            <div className="flex flex-wrap gap-1.5">
              {COMPLIMENTS.map((c) => (
                <button key={c} aria-pressed={picked.includes(c)} onClick={() => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]))} className={`min-h-[36px] px-3 rounded-full text-xs font-semibold ${picked.includes(c) ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-800'}`}>
                  {c}
                </button>
              ))}
            </div>
          )}
          {stars > 0 && (
            <textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} placeholder="Anything else? (optional)" className="w-full min-h-[64px] p-2 rounded-lg bg-neutral-900 border border-white/15 text-sm" />
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="w-4 h-4 accent-amber-400" checked={safetyIssue} onChange={(e) => setSafetyIssue(e.target.checked)} /> I want to report a safety problem
          </label>
        </>
      )}
      {canTip && (
        <div className="space-y-2">
          <div className="text-sm font-bold">Add a tip <span className="font-normal text-neutral-400">(100% goes to your driver)</span></div>
          <div className="flex flex-wrap gap-2">
            {TIP_CHOICES_CENTS.map((c) => (
              <button key={c} aria-pressed={tip === c && !custom} onClick={() => { setTip(tip === c ? null : c); setCustom(''); }} className={`min-h-[40px] px-4 rounded-xl text-sm font-bold ${tip === c && !custom ? 'bg-emerald-500 text-neutral-950' : 'bg-neutral-800'}`}>
                {money(c)}
              </button>
            ))}
            <input inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Other $" aria-label="Other tip amount in dollars" className="w-24 min-h-[40px] px-2 rounded-xl bg-neutral-900 border border-white/15 text-sm" />
          </div>
        </div>
      )}
      <button onClick={submit} disabled={busy} className="w-full min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold text-sm flex items-center justify-center gap-2">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {rated ? 'Pay tip' : tip || custom ? 'Send rating and pay tip' : 'Send rating'}
      </button>
      {msg && <p role="status" className="text-xs text-emerald-300">{msg}</p>}
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
    </section>
  );
};

// ---------- Michigan electronic receipt (MCL 257.2135) ----------

export const TripReceipt: React.FC<{ job: Job }> = ({ job }) => {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (job.status !== 'completed') return null;
  const r = buildReceipt(
    {
      ...job,
      in_progressAtMs: job.inProgressAtMs,
      tipCents: job.tip?.status === 'paid' ? job.tip.cents : 0,
      // What the original fare held for insurance: the rider's share, including any part the driver later paid.
      insuranceCents: (job.insuranceCents ?? 0) + (job.coveredByDriverCents ?? 0) || undefined,
    },
    RATES[job.type]
  );
  const copy = async () => {
    const t = receiptText(r);
    try {
      if (navigator.share) await navigator.share({ title: `STEARSafe receipt #${r.number}`, text: t });
      else {
        await navigator.clipboard.writeText(t);
        setNote('Receipt copied.');
      }
    } catch {
      /* closed the share sheet */
    }
  };
  const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="w-full min-h-[40px] rounded-xl bg-neutral-800 text-xs font-semibold flex items-center justify-center gap-2">
        <ReceiptIcon className="w-4 h-4 text-cyan-300" /> Receipt
      </button>
    );
  }
  return (
    <section aria-label={`Receipt ${r.number}`} className="p-3 rounded-xl bg-white text-neutral-900 text-sm space-y-2">
      <div className="flex justify-between font-bold"><span>STEARSafe receipt</span><span>#{r.number}</span></div>
      <div className="text-xs text-neutral-600">{r.service}</div>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-0.5 text-xs">
        <dt className="text-neutral-500">From</dt><dd>{r.from}</dd>
        <dt className="text-neutral-500">To</dt><dd>{r.to}</dd>
        <dt className="text-neutral-500">Started</dt><dd>{when(r.startedAtMs)}</dd>
        <dt className="text-neutral-500">Ended</dt><dd>{when(r.endedAtMs)}</dd>
        <dt className="text-neutral-500">Time</dt><dd>{r.minutes} min</dd>
        <dt className="text-neutral-500">Distance</dt><dd>{r.miles} mi ({r.milesNote})</dd>
        {r.driver && <><dt className="text-neutral-500">Driver</dt><dd>{r.driver}</dd></>}
        {job.delivery && <><dt className="text-neutral-500">Received by</dt><dd>{job.delivery.receivedBy}</dd></>}
      </dl>
      <table className="w-full text-xs">
        <tbody>
          {r.lines.map((l) => (
            <tr key={l.label}><td className="py-0.5 pr-2">{l.label}</td><td className="text-right tabular-nums">{l.cents < 0 ? '−' : ''}{money(Math.abs(l.cents))}</td></tr>
          ))}
          <tr className="border-t border-neutral-300 font-bold"><td className="pt-1">Total</td><td className="text-right pt-1 tabular-nums">{money(r.totalCents)}</td></tr>
        </tbody>
      </table>
      <div className="flex gap-2">
        <button onClick={copy} className="flex-1 min-h-[40px] rounded-lg bg-neutral-900 text-white text-xs font-semibold">Share or copy</button>
        <button onClick={() => setOpen(false)} className="min-h-[40px] px-3 rounded-lg bg-neutral-200 text-xs font-semibold">Close</button>
      </div>
      {note && <p role="status" className="text-xs">{note}</p>}
    </section>
  );
};

// ---------- Proof of delivery (driver) ----------

export const DeliveryProof: React.FC<{ job: Job; value: string; onChange: (v: string) => void }> = ({ job, value, onChange }) => {
  if (!DELIVERY_TYPES.includes(job.type) || job.status !== 'in_progress') return null;
  return (
    <label className="block text-xs text-neutral-400 mb-2">
      Received by (name of the person who took the delivery)
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={80} placeholder="First and last name" className="mt-1 w-full min-h-[40px] px-2 rounded-lg bg-neutral-950 border border-white/15 text-sm text-white" />
    </label>
  );
};

// ---------- Driver photo setup ----------

/** Shrinks a picture to 320 px and returns a JPEG data URL. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('That picture could not be opened.'));
      i.src = url;
    });
    const side = Math.min(img.width, img.height);
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 320, 320);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const DriverPhotoSetup: React.FC<{ profile: Profile; compact?: boolean }> = ({ profile, compact }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  if (!profile.roles?.driver) return null;
  const avg = averageRating(profile.ratingSum, profile.ratingCount);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setMsg(null);
    try {
      const photo = await shrink(f);
      await call('/api/v1/profile/photo', { photo });
      setMsg('Photo saved. Riders see it before pickup.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (compact && profile.photo) return null;
  return (
    <div className={`p-3 rounded-xl border space-y-2 ${profile.photo ? 'bg-neutral-900 border-white/10' : 'bg-amber-500/10 border-amber-400/40'}`}>
      <div className="flex items-center gap-3">
        {profile.photo ? (
          <img src={profile.photo} alt="Your driver photo" className="w-14 h-14 rounded-full object-cover" />
        ) : (
          <div className="w-14 h-14 rounded-full bg-neutral-800 flex items-center justify-center"><Camera className="w-6 h-6 text-amber-300" /></div>
        )}
        <div className="text-sm">
          <div className="font-bold">{profile.photo ? 'Your driver photo' : 'Add your driver photo'}</div>
          <div className="text-xs text-neutral-400">
            {profile.photo ? (avg ? `Rider rating ${avg} ★ (${profile.ratingCount})` : 'No ratings yet') : 'Michigan law requires riders to see your photo before pickup. A clear face photo, no sunglasses.'}
          </div>
        </div>
      </div>
      <input ref={input} type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      <button onClick={() => input.current?.click()} disabled={busy} className="w-full min-h-[40px] rounded-lg bg-neutral-800 text-sm font-semibold flex items-center justify-center gap-2">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />} {profile.photo ? 'Change photo' : 'Take or choose a photo'}
      </button>
      <p className="text-[11px] text-neutral-500">Only riders on your trips see it. STEARSafe never uses it for face matching.</p>
      {msg && <p role="status" className="text-xs text-cyan-200">{msg}</p>}
    </div>
  );
};

// ---------- Offline notice ----------

export const OfflineNotice: React.FC = () => {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  if (online) return null;
  return (
    <div role="alert" className="flex items-center gap-2 px-3 py-2 bg-amber-400 text-neutral-950 text-xs font-bold">
      <WifiOff className="w-4 h-4 shrink-0" /> You’re offline. Trips and messages update when you’re back online. SOS still calls 911 from your phone.
    </div>
  );
};

/** Report a problem after a trip: lost item (reopens messages for 72 hours), safety, driving, charge, other. */
export const ReportProblem: React.FC<{ job: Job }> = ({ job }) => {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<string>('');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!['completed', 'cancelled'].includes(job.status)) return null;
  if (!open) return <button onClick={() => setOpen(true)} className="text-xs text-neutral-400 underline min-h-[36px]">Report a problem or lost item</button>;
  const send = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await call<{ messagesOpenHours: number }>(`/api/v1/jobs/${job.id}/report`, { kind, note });
      setMsg(r.messagesOpenHours ? 'Sent. You can message each other about it for the next 72 hours (open this trip).' : 'Sent to the STEARSafe safety team. Thank you. If you are in danger now, call 911.');
      setKind(''); setNote('');
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-xl bg-neutral-950 p-3 space-y-2 text-sm">
      <p className="font-semibold">Report a problem</p>
      <div className="grid grid-cols-1 gap-1">
        {REPORT_KINDS.map((k) => (
          <button key={k.key} onClick={() => setKind(k.key)} aria-pressed={kind === k.key} className={`min-h-[40px] rounded-lg text-left px-3 ${kind === k.key ? 'bg-cyan-500 text-neutral-950 font-semibold' : 'bg-neutral-800'}`}>{k.label}</button>
        ))}
      </div>
      <textarea value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} rows={3} placeholder={kind === 'lost_item' ? 'What did you leave, and where in the car?' : 'What happened?'} aria-label="Details" className="w-full rounded-xl bg-neutral-800 p-2" />
      {msg && <p role="status" className="text-cyan-200">{msg}</p>}
      <div className="flex gap-2">
        <button disabled={!kind || note.trim().length < 3 || busy} onClick={() => void send()} className="flex-1 min-h-[44px] rounded-xl bg-cyan-500 text-neutral-950 font-bold disabled:opacity-40">{busy ? 'Sending…' : 'Send'}</button>
        <button onClick={() => setOpen(false)} className="min-h-[44px] px-4 rounded-xl bg-neutral-800">Close</button>
      </div>
    </div>
  );
};
