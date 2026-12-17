// Finishes Ring account linking after the person signs in (they arrive with ?ringLink=…).
import React, { useState } from 'react';
import { call } from './api';

const KEY = 'stearsafe.ringLink';

/** Remember the link id across the sign-in step (the page may reload). */
export function pendingRingLink(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('ringLink');
    if (fromUrl) sessionStorage.setItem(KEY, fromUrl);
    return fromUrl ?? sessionStorage.getItem(KEY);
  } catch { return null; }
}

export const RingLinkCard: React.FC<{ linkId: string; onDone: () => void }> = ({ linkId, onDone }) => {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const finish = () => {
    try { sessionStorage.removeItem(KEY); } catch { /* ignore */ }
    const u = new URL(window.location.href);
    u.searchParams.delete('ringLink');
    window.history.replaceState(null, '', u.toString());
    onDone();
  };
  const confirm = async () => {
    setBusy(true);
    try {
      await call('/api/ring/link/confirm', { linkId });
      setOk(true);
      setMsg('Your Ring account is linked to STEARSafe. You can go back to the Ring app.');
    } catch (e) {
      setMsg((e as Error).message);
    } finally { setBusy(false); }
  };
  return (
    <div role="dialog" aria-label="Link Ring" className="rounded-2xl border border-cyan-500/40 bg-neutral-900 p-4 space-y-3">
      <h2 className="text-lg font-black">Link your Ring account?</h2>
      <p className="text-sm text-neutral-300">STEARSafe will use Ring only for ride arrival and delivery notices you turn on. We never sell your information. You can unlink any time in the Ring app.</p>
      {msg && <p role="status" className={`text-sm ${ok ? 'text-emerald-300' : 'text-amber-300'}`}>{msg}</p>}
      {!ok ? (
        <div className="flex gap-2">
          <button onClick={() => void confirm()} disabled={busy} className="flex-1 min-h-[48px] rounded-xl bg-cyan-500 text-neutral-950 font-bold">{busy ? 'Linking…' : 'Yes, link Ring'}</button>
          <button onClick={finish} className="min-h-[48px] px-4 rounded-xl bg-neutral-800">Not now</button>
        </div>
      ) : (
        <button onClick={finish} className="w-full min-h-[48px] rounded-xl bg-neutral-800">Done</button>
      )}
    </div>
  );
};
