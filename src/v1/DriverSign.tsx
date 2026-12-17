// Driver window sign and the rider's check after scanning it.
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Loader2, ShieldCheck, ShieldAlert, QrCode } from 'lucide-react';
import QRCode from 'qrcode';
import { call } from './api';
import { auth } from './firebase';
import { apiUrl } from '../lib/api';
import { SIGN_REFRESH_MS, signMessage, type SignCheck } from '../../shared/safety/driverSign';

export const DriverSignLauncher: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button onClick={onOpen} className="w-full p-4 rounded-2xl bg-neutral-900 border border-white/10 text-left flex items-center gap-3">
    <QrCode className="w-6 h-6 text-emerald-300 shrink-0" />
    <span>
      <span className="block font-bold">My window sign</span>
      <span className="block text-xs text-neutral-400">Riders scan it to check you’re their STEARSafe driver.</span>
    </span>
  </button>
);

/** Driver: full-screen QR to hold up or set in the passenger window at pickup. */
export const DriverSignScreen: React.FC<{ onBack: () => void; firstName: string; vehicle: string }> = ({ onBack, firstName, vehicle }) => {
  const [img, setImg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const r = await call<{ url: string }>('/api/v1/driver-sign', undefined, 'GET');
        const data = await QRCode.toDataURL(r.url, { margin: 1, width: 640, errorCorrectionLevel: 'M' });
        if (alive) { setImg(data); setError(null); }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    void load();
    const t = window.setInterval(() => void load(), SIGN_REFRESH_MS);
    // Keep the screen on while the sign is showing, where the phone allows it.
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => {});
    return () => { alive = false; window.clearInterval(t); void lock?.release().catch(() => {}); };
  }, []);
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <div className="rounded-3xl bg-white text-neutral-950 p-5 text-center space-y-3">
        <div className="text-sm font-black tracking-widest">STEARSAFE DRIVER</div>
        <div className="text-3xl font-black">{firstName}</div>
        <div className="text-sm">{vehicle}</div>
        {img ? <img src={img} alt="STEARSafe driver QR code" className="w-full max-w-[320px] mx-auto" /> : !error && <Loader2 className="w-8 h-8 animate-spin mx-auto" />}
        <div className="text-sm font-semibold">Rider: scan with your phone camera to check I’m your driver.</div>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <p className="text-xs text-neutral-400">Turn your screen brightness up. The code changes every 10 minutes, so a photo of it stops working. Show it only when parked.</p>
    </div>
  );
};

/** Rider (or anyone) after scanning: works signed in or not. */
export const VerifyDriverScreen: React.FC<{ token: string; onDone: () => void }> = ({ token, onDone }) => {
  const [check, setCheck] = useState<SignCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    (async () => {
      try {
        let idToken = '';
        try { idToken = (await auth().currentUser?.getIdToken()) ?? ''; } catch { /* not signed in */ }
        const res = await fetch(apiUrl(`/api/v1/verify-driver/${encodeURIComponent(token)}`), { headers: idToken ? { Authorization: `Bearer ${idToken}` } : {} });
        const j = await res.json();
        if (typeof j?.valid !== 'boolean') throw new Error('bad answer');
        setCheck(j);
      } catch {
        setError('Couldn’t check this sign. If you feel unsafe, don’t get in, and call 911 in an emergency.');
      }
    })();
  }, [token]);
  const m = check ? signMessage(check) : null;
  const tone = m?.tone === 'good' ? 'bg-emerald-600' : m?.tone === 'warn' ? 'bg-amber-500 text-neutral-950' : 'bg-red-600';
  return (
    <div className="min-h-screen bg-neutral-950 text-white p-5 space-y-4 max-w-md mx-auto">
      <h1 className="text-xl font-black">Check your driver</h1>
      {!check && !error && <Loader2 className="w-6 h-6 animate-spin" />}
      {m && (
        <div className={`rounded-3xl p-5 space-y-2 ${tone}`} role="status" aria-live="assertive">
          {m.tone === 'good' ? <ShieldCheck className="w-10 h-10" /> : <ShieldAlert className="w-10 h-10" />}
          <div className="text-2xl font-black">{m.title}</div>
          <p className="text-sm">{m.detail}</p>
        </div>
      )}
      {check?.valid && check.yourTrip === 'yes' && check.photo && <img src={check.photo} alt={`Photo of ${check.firstName}`} className="w-40 h-40 rounded-2xl object-cover" />}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <button onClick={onDone} className="w-full min-h-[48px] rounded-xl bg-neutral-800 font-bold">Open STEARSafe</button>
    </div>
  );
};
