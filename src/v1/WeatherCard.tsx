// Weather where you are (or at the drop-off), with official warnings and plain driving tips.
// The phone asks Open-Meteo and the National Weather Service directly, with a location rounded to about 1 km.
import React, { useEffect, useState } from 'react';
import { CloudRain, AlertTriangle } from 'lucide-react';
import { currentFix } from './location';
import {
  codeText, drivingAdvice, openMeteoUrl, parseOpenMeteo, nwsAlertsUrl, parseNwsAlerts, type Conditions, type WeatherAlert,
} from '../../shared/weather/weather';

const cache = new Map<string, { atMs: number; c: Conditions | null; alerts: WeatherAlert[] }>();

async function load(lat: number, lng: number) {
  const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.atMs < 10 * 60_000) return hit;
  const [c, alerts] = await Promise.all([
    fetch(openMeteoUrl(lat, lng)).then((r) => (r.ok ? r.json() : null)).then(parseOpenMeteo).catch(() => null),
    fetch(nwsAlertsUrl(lat, lng), { headers: { Accept: 'application/geo+json' } }).then((r) => (r.ok ? r.json() : null)).then(parseNwsAlerts).catch(() => []),
  ]);
  const v = { atMs: Date.now(), c, alerts };
  cache.set(key, v);
  return v;
}

/** Roughly Michigan's lower peninsula and Detroit area, for the Detroit radar and Mi Drive links. */
const inMichigan = (p: { lat: number; lng: number } | null) => !!p && p.lat > 41.6 && p.lat < 47.5 && p.lng > -90.5 && p.lng < -82.1;

function isEv(): boolean {
  try { return (JSON.parse(localStorage.getItem('stearsafe.vehicleCare.v1') ?? '{}') as { fuel?: string }).fuel === 'ev'; } catch { return false; }
}

export const WeatherCard: React.FC<{
  /** A place to show weather for. Leave out to use where the phone is. */
  at?: { lat: number; lng: number; label?: string } | null;
  /** Trucks, vans and trailers get crosswind tips sooner. */
  tall?: boolean;
  compact?: boolean;
}> = ({ at, tall = false, compact = false }) => {
  const [place, setPlace] = useState<{ lat: number; lng: number; label?: string } | null>(at ?? null);
  const [data, setData] = useState<{ c: Conditions | null; alerts: WeatherAlert[] } | null>(null);
  useEffect(() => {
    if (at) return setPlace(at);
    let stop = false;
    currentFix().then((f) => !stop && setPlace({ lat: f.lat, lng: f.lng })).catch(() => undefined);
    return () => { stop = true; };
  }, [at?.lat, at?.lng]);
  useEffect(() => {
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return;
    let stop = false;
    const go = () => load(place.lat, place.lng).then((d) => !stop && setData(d)).catch(() => undefined);
    void go();
    const t = window.setInterval(go, 10 * 60_000);
    return () => { stop = true; window.clearInterval(t); };
  }, [place?.lat, place?.lng]);
  if (!data?.c) return null;
  const c = data.c;
  const advice = drivingAdvice(c, { ev: isEv(), tall });
  const color = advice.level === 'danger' ? 'bg-red-950/60 border-red-500/50' : advice.level === 'care' ? 'bg-amber-950/40 border-amber-500/40' : 'bg-neutral-900 border-white/10';
  if (compact && advice.level === 'ok' && data.alerts.length === 0) {
    return <p className="text-xs text-neutral-400">{place?.label ? `${place.label}: ` : ''}{c.tempF}°F, {codeText(c.code).toLowerCase()}</p>;
  }
  return (
    <section aria-label="Weather" className={`rounded-xl border p-3 text-sm space-y-1 ${color}`}>
      <p className="font-semibold flex items-center gap-2">
        <CloudRain className="w-4 h-4" /> {place?.label ? `${place.label}: ` : ''}{c.tempF}°F (feels {c.feelsF}°), {codeText(c.code).toLowerCase()}
        {c.gustMph >= 25 ? `, gusts ${c.gustMph} mph` : ''}
      </p>
      {data.alerts.map((a) => (
        <p key={a.headline} className="flex gap-2 text-red-200"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {a.headline}</p>
      ))}
      {advice.tips.map((t) => <p key={t} className="text-xs text-neutral-200">• {t}</p>)}
      {!compact && inMichigan(place) && (
        <p className="text-xs flex gap-3">
          <a href="https://radar.weather.gov/station/KDTX/standard" target="_blank" rel="noopener noreferrer" className="underline text-cyan-300">Detroit radar (NWS)</a>
          <a href="https://mdotjboss.state.mi.us/MiDrive/map" target="_blank" rel="noopener noreferrer" className="underline text-cyan-300">Live traffic (MDOT Mi Drive)</a>
        </p>
      )}
      {!compact && <p className="text-[10px] text-neutral-500">Weather: Open-Meteo. Warnings: National Weather Service.</p>}
    </section>
  );
};
