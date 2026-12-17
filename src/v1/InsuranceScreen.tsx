import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { call } from './api';
import { INSURANCE_LINES, CONSENT_VERSION, type InsuranceLine } from '../../shared/insurance/quote';

// STEARSafe Insurance: a quote request passed, with consent, to the licensed agency.
// Shows "coming soon" until the server has the agency's license details.

type Config =
  | { enabled: false }
  | { enabled: true; agencyName: string; agencyLicense: string; producerName: string; producerNpn?: string; consentText: string };

const LINE_IDS = Object.keys(INSURANCE_LINES) as InsuranceLine[];

export const InsuranceLauncher: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button onClick={onOpen} className="w-full p-4 rounded-2xl bg-neutral-900 border border-white/10 flex items-center gap-3 text-left min-h-[64px]">
    <span className="w-11 h-11 rounded-xl bg-cyan-500 text-neutral-950 flex items-center justify-center shrink-0">
      <ShieldCheck className="w-5 h-5" />
    </span>
    <span className="min-w-0">
      <span className="block font-black">Insurance for owners and renters</span>
      <span className="block text-xs text-neutral-300">Car sharing, rideshare, home and renters coverage from a licensed Michigan agency.</span>
    </span>
  </button>
);

export const InsuranceScreen: React.FC<{ onBack: () => void; defaultName?: string; defaultEmail?: string }> = ({ onBack, defaultName, defaultEmail }) => {
  const [cfg, setCfg] = useState<Config | null>(null);
  const [lines, setLines] = useState<InsuranceLine[]>([]);
  const [name, setName] = useState(defaultName ?? '');
  const [method, setMethod] = useState<'phone' | 'email'>('phone');
  const [contact, setContact] = useState('');
  const [zip, setZip] = useState('');
  const [bestTime, setBestTime] = useState<'morning' | 'afternoon' | 'evening'>('afternoon');
  const [vehicles, setVehicles] = useState('1');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    call<Config>('/api/v1/insurance/config', undefined, 'GET')
      .then(setCfg)
      .catch(() => setCfg({ enabled: false }));
  }, []);

  useEffect(() => {
    if (method === 'email' && !contact && defaultEmail) setContact(defaultEmail);
  }, [method, contact, defaultEmail]);

  const toggle = (l: InsuranceLine) => setLines((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await call<{ message: string }>('/api/v1/insurance/quote-request', {
        lines,
        name,
        contact: { method, value: contact },
        zip,
        bestTime,
        vehicles: lines.includes('vehicle_owner') ? Number(vehicles) : undefined,
        consent: { accepted: agree, version: CONSENT_VERSION },
      });
      setDone(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full min-h-[48px] px-3 rounded-xl bg-neutral-900 border border-white/10 text-base';

  return (
    <section className="space-y-4" aria-label="STEARSafe Insurance">
      <div className="flex items-center gap-2">
        <button onClick={onBack} aria-label="Back" className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center hover:bg-neutral-900">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h2 className="text-lg font-black leading-tight">STEARSafe Insurance</h2>
          <p className="text-xs text-neutral-400">For vehicle owners, drivers, home owners and renters in Michigan</p>
        </div>
      </div>

      {!cfg && <Loader2 className="w-6 h-6 animate-spin text-cyan-300" aria-label="Loading" />}

      {cfg && !cfg.enabled && (
        <div className="p-4 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
          <p className="font-bold">Coming soon</p>
          <p className="text-sm text-neutral-300">
            STEARSafe Insurance will offer quotes through a licensed Michigan agency for:
          </p>
          <ul className="text-sm text-neutral-300 list-disc pl-5 space-y-1">
            {LINE_IDS.map((l) => (
              <li key={l}>{INSURANCE_LINES[l].sub}</li>
            ))}
          </ul>
          <p className="text-xs text-neutral-500">Quotes open as soon as the agency license and insurer appointments are in place.</p>
        </div>
      )}

      {cfg && cfg.enabled && done && (
        <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-400/40 flex gap-3" role="status">
          <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0" />
          <div>
            <p className="font-bold">Request sent</p>
            <p className="text-sm text-emerald-100/90">{done}</p>
          </div>
        </div>
      )}

      {cfg && cfg.enabled && !done && (
        <form onSubmit={submit} className="space-y-4">
          <fieldset className="space-y-2">
            <legend className="text-sm font-bold mb-1">What do you need a quote for?</legend>
            {LINE_IDS.map((l) => (
              <label key={l} className={`flex gap-3 items-start p-3 rounded-xl border cursor-pointer ${lines.includes(l) ? 'border-cyan-400 bg-cyan-500/10' : 'border-white/10 bg-neutral-900'}`}>
                <input type="checkbox" checked={lines.includes(l)} onChange={() => toggle(l)} className="mt-1 w-5 h-5 accent-cyan-400" />
                <span>
                  <span className="block text-sm font-semibold">{INSURANCE_LINES[l].label}</span>
                  <span className="block text-xs text-neutral-400">{INSURANCE_LINES[l].sub}</span>
                </span>
              </label>
            ))}
          </fieldset>

          {lines.includes('vehicle_owner') && (
            <label className="block text-sm">
              <span className="font-semibold">How many vehicles?</span>
              <input type="number" min={1} max={500} value={vehicles} onChange={(e) => setVehicles(e.target.value)} className={field + ' mt-1'} />
            </label>
          )}

          <label className="block text-sm">
            <span className="font-semibold">Your name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={field + ' mt-1'} required />
          </label>

          <div className="text-sm space-y-1">
            <span className="font-semibold">How should the agency reach you?</span>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Contact method">
              {(['phone', 'email'] as const).map((m) => (
                <button type="button" key={m} role="radio" aria-checked={method === m} onClick={() => { setMethod(m); setContact(''); }}
                  className={`min-h-[44px] rounded-xl text-sm font-bold ${method === m ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900 border border-white/10'}`}>
                  {m === 'phone' ? 'Phone' : 'Email'}
                </button>
              ))}
            </div>
            <input value={contact} onChange={(e) => setContact(e.target.value)} type={method === 'email' ? 'email' : 'tel'} autoComplete={method === 'email' ? 'email' : 'tel'}
              placeholder={method === 'email' ? 'you@example.com' : '(313) 555-0100'} className={field} required />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="font-semibold">ZIP code</span>
              <input value={zip} onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))} inputMode="numeric" autoComplete="postal-code" className={field + ' mt-1'} required />
            </label>
            <label className="block text-sm">
              <span className="font-semibold">Best time</span>
              <select value={bestTime} onChange={(e) => setBestTime(e.target.value as typeof bestTime)} className={field + ' mt-1'}>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
              </select>
            </label>
          </div>

          <label className="flex gap-3 items-start text-xs text-neutral-300">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 w-5 h-5 accent-cyan-400 shrink-0" />
            <span>{cfg.consentText}</span>
          </label>

          {error && <p className="text-sm text-red-300" role="alert">{error}</p>}

          <button type="submit" disabled={busy || !lines.length || !agree} className="w-full min-h-[52px] rounded-xl bg-cyan-500 text-neutral-950 font-black disabled:opacity-50">
            {busy ? 'Sending…' : 'Request my quote'}
          </button>

          <p className="text-xs text-neutral-500">
            Insurance is offered by {cfg.agencyName}, Michigan agency license {cfg.agencyLicense}. Licensed producer: {cfg.producerName}
            {cfg.producerNpn ? ` (NPN ${cfg.producerNpn})` : ''}. We never ask for your Social Security number, birth date or license number in this form.
          </p>
        </form>
      )}
    </section>
  );
};
