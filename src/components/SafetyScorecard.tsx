import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ShieldCheck, Gauge, Activity } from 'lucide-react';

interface SafetyScorecardProps {
  rideStatus: 'idle' | 'matching' | 'in_transit' | 'completed';
  driverName: string;
}

interface TelemetryPoint {
  time: string;
  braking: number;
  acceleration: number;
  ficoTrend: number;
}

const INITIAL_TELEMETRY: TelemetryPoint[] = [
  { time: '00:00', braking: 95, acceleration: 92, ficoTrend: 804 },
  { time: '00:30', braking: 97, acceleration: 94, ficoTrend: 808 },
  { time: '01:00', braking: 94, acceleration: 95, ficoTrend: 809 },
  { time: '01:30', braking: 98, acceleration: 96, ficoTrend: 814 },
  { time: '02:00', braking: 96, acceleration: 93, ficoTrend: 812 },
  { time: '02:30', braking: 99, acceleration: 97, ficoTrend: 818 },
];

export const SafetyScorecard: React.FC<SafetyScorecardProps> = ({ rideStatus, driverName }) => {
  const [data, setData] = useState<TelemetryPoint[]>(INITIAL_TELEMETRY);
  const [chartView, setChartView] = useState<'telemetry' | 'fico'>('telemetry');

  useEffect(() => {
    if (rideStatus !== 'in_transit') return;

    let tick = 3;
    const interval = setInterval(() => {
      const mins = Math.floor((tick * 30) / 60);
      const secs = (tick * 30) % 60;
      const label = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      tick += 1;

      setData((prev) => {
        const last = prev[prev.length - 1];
        const nextBraking = Math.min(100, Math.max(88, last.braking + Math.floor(Math.random() * 5) - 2));
        const nextAccel = Math.min(100, Math.max(87, last.acceleration + Math.floor(Math.random() * 5) - 2));
        const nextFico = Math.min(850, Math.max(780, Math.round(720 + (nextBraking + nextAccel) * 0.55)));
        return [...prev.slice(-7), { time: label, braking: nextBraking, acceleration: nextAccel, ficoTrend: nextFico }];
      });
    }, 2500);

    return () => clearInterval(interval);
  }, [rideStatus]);

  const latest = data[data.length - 1];
  const ficoDriveScore = latest.ficoTrend;
  const scoreTier =
    ficoDriveScore >= 800
      ? 'Exceptional Safety Tier'
      : ficoDriveScore >= 740
      ? 'Very Good Tier'
      : 'Verified Safe Tier';

  const pillars = [
    { label: 'Smooth Braking', value: `${latest.braking}%`, pct: latest.braking, color: 'bg-cyan-400' },
    { label: 'Gentle Acceleration', value: `${latest.acceleration}%`, pct: latest.acceleration, color: 'bg-emerald-400' },
    { label: 'Hands-Free Compliance', value: '100%', pct: 100, color: 'bg-blue-400' },
    { label: 'BAC & Eye Vigilance', value: '0.00% · Alert', pct: 100, color: 'bg-amber-400' },
  ];

  return (
    <section
      aria-label="Safety Scorecard and STEARSafe Drive Score"
      className="p-5 sm:p-6 bg-[#0b1120] border border-white/10 rounded-3xl space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-base font-bold text-white">
            <Gauge className="w-5 h-5 text-cyan-400 shrink-0" />
            <h3>Safety Scorecard & STEARSafe Drive Score</h3>
          </div>
          <p className="text-xs text-neutral-400 mt-1">
            Live ride telemetry for {driverName} · {rideStatus === 'in_transit' ? 'Streaming live sensor feed' : 'Verified pre-trip baseline'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-950 rounded-xl border border-white/10 self-start">
          <button
            onClick={() => setChartView('telemetry')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
              chartView === 'telemetry'
                ? 'bg-cyan-500 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Braking & Accel
          </button>
          <button
            onClick={() => setChartView('fico')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[36px] ${
              chartView === 'fico'
                ? 'bg-emerald-500 text-neutral-950'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            Score Trend
          </button>
        </div>
      </div>

      {/* STEARSafe Drive Score Hero Strip */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-neutral-950/90 border border-white/10">
        <div className="md:col-span-5 flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex flex-col items-center justify-center shrink-0">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400 leading-none">
              {ficoDriveScore}
            </span>
            <span className="text-[10px] font-mono text-neutral-400 mt-1">/ 850</span>
          </div>
          <div>
            <div className="text-xs text-neutral-400 font-medium">STEARSafe Safe Driving Score</div>
            <div className="text-base font-bold text-white mt-0.5">{scoreTier}</div>
            <div className="text-xs text-emerald-400 flex items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Commercial insurance verified</span>
            </div>
          </div>
        </div>

        {/* 4 Clean Sub-Metric Progress Bars */}
        <div className="md:col-span-7 grid grid-cols-2 gap-3">
          {pillars.map((item) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-neutral-300 truncate">{item.label}</span>
                <span className="font-mono tabular-nums font-semibold text-white">{item.value}</span>
              </div>
              <div className="w-full h-1.5 bg-neutral-800 rounded-full overflow-hidden">
                <div className={`h-full ${item.color} rounded-full transition-all duration-500`} style={{ width: `${item.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Recharts Visualization */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-neutral-400">
          <span className="flex items-center gap-1.5 font-medium text-neutral-300">
            <Activity className="w-3.5 h-3.5 text-cyan-400" />
            {chartView === 'telemetry'
              ? 'Smooth Braking vs. Gentle Acceleration Index (0–100)'
              : 'Live STEARSafe Drive Score Trajectory (300–850)'}
          </span>
          <span className="font-mono tabular-nums">
            {rideStatus === 'in_transit' ? 'Updating live (2.5s)' : 'Start ride to stream live'}
          </span>
        </div>

        <div className="w-full h-56 bg-neutral-950/60 rounded-2xl border border-white/5 p-3">
          <ResponsiveContainer width="100%" height="100%">
            {chartView === 'telemetry' ? (
              <AreaChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="brakingFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="accelFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[75, 100]} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1220',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="braking"
                  name="Smooth Braking"
                  stroke="#06b6d4"
                  strokeWidth={2.5}
                  fill="url(#brakingFill)"
                />
                <Area
                  type="monotone"
                  dataKey="acceleration"
                  name="Gentle Acceleration"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#accelFill)"
                />
              </AreaChart>
            ) : (
              <AreaChart data={data} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="ficoFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} />
                <YAxis domain={[740, 850]} stroke="#94a3b8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1220',
                    borderColor: 'rgba(255,255,255,0.15)',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#ffffff',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="ficoTrend"
                  name="STEARSafe Drive Score"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  fill="url(#ficoFill)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
};
