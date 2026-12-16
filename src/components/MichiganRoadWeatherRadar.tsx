import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudRain,
  CloudSnow,
  Sun,
  Wind,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  Radar,
  Thermometer,
  Eye,
  ShieldCheck,
  Navigation,
} from 'lucide-react';

interface MichiganWeatherAlert {
  id: string;
  event: string;
  severity: string;
  headline: string;
  areaDesc: string;
  expires: string | null;
}

interface MichiganRoadWeatherPayload {
  ok: boolean;
  source: 'NWS_LIVE' | 'NWS_UNAVAILABLE';
  station: string;
  cityLabel: string;
  radarSite: string;
  radarGifUrl: string;
  observedAt: string | null;
  temperatureF: number | null;
  windMph: number | null;
  visibilityMiles: number | null;
  conditionText: string;
  hazardLevel: 'CLEAR' | 'CAUTION' | 'HAZARD';
  roadGuidance: string;
  activeAlerts: MichiganWeatherAlert[];
  corridors: { name: string; area: string; mdotUrl: string }[];
  mdotLiveMapUrl: string;
}

const MICHIGAN_STATIONS = [
  { code: 'KDTW', label: 'Detroit Metro (DTW)' },
  { code: 'KARB', label: 'Ann Arbor' },
  { code: 'KLAN', label: 'Lansing' },
  { code: 'KGRR', label: 'Grand Rapids' },
  { code: 'KFNT', label: 'Flint' },
];

export const MichiganRoadWeatherRadar: React.FC = () => {
  const [station, setStation] = useState<string>('KDTW');
  const [data, setData] = useState<MichiganRoadWeatherPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [radarImgError, setRadarImgError] = useState<boolean>(false);
  const [showRadarMap, setShowRadarMap] = useState<boolean>(true);

  const fetchWeather = useCallback(async (selectedStation: string) => {
    setLoading(true);
    setRadarImgError(false);
    try {
      const res = await fetch(
        `/api/michigan/road-weather?station=${encodeURIComponent(selectedStation)}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as MichiganRoadWeatherPayload;
        setData(json);
      }
    } catch {
      // Keep last known or render honest offline banner
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWeather(station);
  }, [station, fetchWeather]);

  const hazardTone =
    data?.hazardLevel === 'HAZARD'
      ? 'border-rose-500/50 bg-rose-950/30 text-rose-200'
      : data?.hazardLevel === 'CAUTION'
      ? 'border-amber-500/50 bg-amber-950/25 text-amber-200'
      : 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200';

  const WeatherIcon =
    data?.temperatureF !== null && data?.temperatureF !== undefined && data.temperatureF <= 33
      ? CloudSnow
      : data?.conditionText?.toLowerCase().includes('rain')
      ? CloudRain
      : Sun;

  return (
    <section
      aria-label="Live Michigan Road Weather and Traffic Hazard Radar"
      className="bg-[#0b1120] border border-cyan-500/25 rounded-3xl p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
            <Radar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <span>Live Michigan Road Weather &amp; Traffic Hazard Radar</span>
            </h3>
            <p className="text-[11px] text-neutral-400">
              Official National Weather Service (NOAA/NWS) live observations &amp; MDOT Mi Drive road corridors
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select Michigan Weather Station"
            value={station}
            onChange={(e) => setStation(e.target.value)}
            className="min-h-[38px] rounded-xl bg-neutral-950 border border-white/15 px-3 py-1.5 text-xs font-semibold text-white outline-none focus:border-cyan-400"
          >
            {MICHIGAN_STATIONS.map((st) => (
              <option key={st.code} value={st.code}>
                {st.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => fetchWeather(station)}
            disabled={loading}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-white/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Main Content: Live Metrics + NOAA Doppler Radar Loop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Live Conditions, Hazard Level & Active NWS Alerts */}
        <div className="lg:col-span-7 space-y-3">
          {/* Hazard Status Banner */}
          <div className={`p-3.5 rounded-2xl border ${hazardTone} space-y-1.5`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider">
                {data?.hazardLevel === 'CLEAR' ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  Road Hazard Status:{' '}
                  {loading && !data ? 'Checking NWS…' : data?.hazardLevel || 'CHECK MDOT'}
                </span>
              </div>
              <span className="text-[10px] font-mono opacity-85">
                {data?.source === 'NWS_LIVE'
                  ? `Live NWS ${data.station}${
                      data.observedAt
                        ? ` · ${new Date(data.observedAt).toLocaleTimeString([], {
                            hour: 'numeric',
                            minute: '2-digit',
                          })}`
                        : ''
                    }`
                  : 'NWS Feed Reconnecting'}
              </span>
            </div>
            <p className="text-xs leading-relaxed">
              {data?.roadGuidance ||
                'Fetching live National Weather Service surface observations for Michigan corridors…'}
            </p>
          </div>

          {/* 3 Real Observation Readouts */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-2xl bg-neutral-950 border border-white/10">
              <div className="text-[10px] text-neutral-400 flex items-center gap-1">
                <Thermometer className="w-3.5 h-3.5 text-cyan-400" />
                <span>Surface Temp</span>
              </div>
              <div className="text-lg font-black text-white font-mono mt-0.5">
                {data?.temperatureF !== null && data?.temperatureF !== undefined
                  ? `${data.temperatureF}°F`
                  : '—'}
              </div>
              <div className="text-[10px] text-neutral-400 truncate flex items-center gap-1">
                <WeatherIcon className="w-3 h-3 text-cyan-300 shrink-0" />
                <span className="truncate">{data?.conditionText || 'Checking…'}</span>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-950 border border-white/10">
              <div className="text-[10px] text-neutral-400 flex items-center gap-1">
                <Wind className="w-3.5 h-3.5 text-sky-400" />
                <span>Wind Speed</span>
              </div>
              <div className="text-lg font-black text-white font-mono mt-0.5">
                {data?.windMph !== null && data?.windMph !== undefined ? `${data.windMph} mph` : '—'}
              </div>
              <div className="text-[10px] text-neutral-400">Crosswind check</div>
            </div>

            <div className="p-3 rounded-2xl bg-neutral-950 border border-white/10">
              <div className="text-[10px] text-neutral-400 flex items-center gap-1">
                <Eye className="w-3.5 h-3.5 text-emerald-400" />
                <span>Visibility</span>
              </div>
              <div className="text-lg font-black text-white font-mono mt-0.5">
                {data?.visibilityMiles !== null && data?.visibilityMiles !== undefined
                  ? `${data.visibilityMiles} mi`
                  : '—'}
              </div>
              <div className="text-[10px] text-neutral-400">NWS Station</div>
            </div>
          </div>

          {/* Active Michigan NWS Weather Advisories */}
          <div className="p-3 rounded-2xl bg-neutral-950/80 border border-white/10 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-neutral-300">
              <span>Active Michigan NWS Road &amp; Weather Alerts ({data?.activeAlerts?.length ?? 0})</span>
              <a
                href={data?.mdotLiveMapUrl || 'https://mdotjboss.state.mi.us/MiDrive/map'}
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1 font-semibold"
              >
                <span>MDOT Mi Drive Live Traffic</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            {data?.activeAlerts && data.activeAlerts.length > 0 ? (
              <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                {data.activeAlerts.map((alert, idx) => (
                  <div
                    key={`${alert.id}-${idx}`}
                    className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px]"
                  >
                    <div className="font-bold text-amber-300">
                      {alert.event} ({alert.severity})
                    </div>
                    <div className="text-neutral-300 line-clamp-2">{alert.headline}</div>
                    <div className="text-[10px] text-neutral-400 truncate mt-0.5">
                      Areas: {alert.areaDesc}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-emerald-300/90 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>No active severe Michigan NWS road weather warnings reported right now.</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Live NOAA Doppler Radar Loop + MDOT Corridor Quick-Links */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-3">
          <div className="rounded-2xl bg-neutral-950 border border-white/10 overflow-hidden flex flex-col">
            <div className="px-3 py-2 bg-neutral-900/90 border-b border-white/10 flex items-center justify-between text-[11px]">
              <span className="font-bold text-cyan-300">
                NOAA Doppler Radar ({data?.radarSite || 'KDTX'})
              </span>
              <button
                type="button"
                onClick={() => setShowRadarMap((v) => !v)}
                className="text-neutral-400 hover:text-white text-[10px] font-semibold cursor-pointer"
              >
                {showRadarMap ? 'Hide Loop' : 'Show Loop'}
              </button>
            </div>
            {showRadarMap && (
              <div className="relative h-44 bg-slate-950 flex items-center justify-center overflow-hidden">
                {!radarImgError ? (
                  <img
                    src={data?.radarGifUrl || 'https://radar.weather.gov/ridge/standard/KDTX_loop.gif'}
                    alt={`Live NOAA Doppler Radar Loop for ${data?.cityLabel || 'Detroit, Michigan'}`}
                    referrerPolicy="no-referrer"
                    onError={() => setRadarImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-4 text-center space-y-2">
                    <Radar className="w-7 h-7 text-cyan-400 mx-auto" />
                    <p className="text-[11px] text-neutral-400">
                      Live NOAA radar loop image unavailable in this network. Open official radar directly:
                    </p>
                    <a
                      href="https://radar.weather.gov/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-cyan-300 underline"
                    >
                      <span>Open NOAA Radar</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Michigan MDOT Major Corridors */}
          <div className="grid grid-cols-2 gap-1.5">
            {(
              data?.corridors || [
                { name: 'I-75 & Woodward', area: 'Detroit Metro', mdotUrl: 'https://mdotjboss.state.mi.us/MiDrive/map' },
                { name: 'I-94 → DTW Airport', area: 'Wayne County', mdotUrl: 'https://mdotjboss.state.mi.us/MiDrive/map' },
                { name: 'I-96 & M-10 Lodge', area: 'West Detroit', mdotUrl: 'https://mdotjboss.state.mi.us/MiDrive/map' },
                { name: 'I-696 Corridor', area: 'Oakland / Macomb', mdotUrl: 'https://mdotjboss.state.mi.us/MiDrive/map' },
              ]
            ).map((corridor) => (
              <a
                key={corridor.name}
                href={corridor.mdotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-xl bg-neutral-950 hover:bg-neutral-900 border border-white/10 hover:border-cyan-400/40 transition flex items-center justify-between gap-1 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate flex items-center gap-1">
                    <Navigation className="w-3 h-3 text-cyan-400 shrink-0" />
                    <span className="truncate">{corridor.name}</span>
                  </div>
                  <div className="text-[10px] text-neutral-400 truncate">{corridor.area}</div>
                </div>
                <ExternalLink className="w-3 h-3 text-neutral-500 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
