import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Volume2,
  VolumeX,
  BatteryCharging,
  Snowflake,
  Fuel,
  Wrench,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { DriverPreTripInspectionCenter } from './DriverPreTripInspectionCenter';

interface DriverVehicleToolsModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicleLabel?: string;
}

type SoundMode = 'chime' | 'focus' | 'crisp';

interface MaintenanceItem {
  id: string;
  label: string;
  intervalMiles: number;
  milesRemaining: number;
  note: string;
}

const DEFAULT_MAINTENANCE: MaintenanceItem[] = [
  { id: 'oil', label: 'Synthetic Oil / Fluid Service (or EV Coolant Check)', intervalMiles: 5000, milesRemaining: 1450, note: 'Track in Schedule C vehicle records' },
  { id: 'tires', label: 'Tire Rotation & Winter Tread Check', intervalMiles: 6000, milesRemaining: 2100, note: 'Critical for Detroit frost & slush traction' },
  { id: 'brakes', label: 'Brake Pads & Regenerative Braking Check', intervalMiles: 20000, milesRemaining: 8400, note: 'Verify zero squeal or pull' },
  { id: 'pa345', label: 'Michigan PA 345 Annual Mechanic Safety Inspection', intervalMiles: 12000, milesRemaining: 3200, note: 'Mandatory every 12 months for vehicles 5+ years old (MCL 257.2137)' },
];

export const DriverVehicleToolsModal: React.FC<DriverVehicleToolsModalProps> = ({
  isOpen,
  onClose,
  vehicleLabel = 'Driver Vehicle (EV / Hybrid / Gas)',
}) => {
  const [activeTab, setActiveTab] = useState<'soundscape' | 'energy' | 'maintenance'>('soundscape');

  // Tab 1: Real Web Audio API Alertness Soundscape
  const [isPlaying, setIsPlaying] = useState(false);
  const [soundMode, setSoundMode] = useState<SoundMode>('focus');
  const [volume, setVolume] = useState<number>(0.25);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  // Tab 2: Honest EV / Cold-Weather Range & Low-Fuel Planner
  const [powertrain, setPowertrain] = useState<'ev' | 'gas'>('ev');
  const [ratedRangeMiles, setRatedRangeMiles] = useState<number>(259); // e.g., Chevy Bolt EV rated 259 mi
  const [chargeOrFuelPct, setChargeOrFuelPct] = useState<number>(68);
  const [ambientTempF, setAmbientTempF] = useState<number>(28);

  // Tab 3: Maintenance reminders (Pre-Trip 25-pt + 5-photo handled by DriverPreTripInspectionCenter)
  const [maintenance, setMaintenance] = useState<MaintenanceItem[]>(DEFAULT_MAINTENANCE);

  const stopAudio = () => {
    if (pulseTimerRef.current !== null) {
      window.clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    try {
      oscRef.current?.stop();
      oscRef.current?.disconnect();
    } catch {
      // ignore if already stopped
    }
    oscRef.current = null;
    try {
      audioCtxRef.current?.close();
    } catch {
      // ignore
    }
    audioCtxRef.current = null;
    gainRef.current = null;
    setIsPlaying(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopAudio();
    }
    return () => {
      stopAudio();
    };
  }, [isOpen]);

  useEffect(() => {
    if (gainRef.current && audioCtxRef.current) {
      gainRef.current.gain.setTargetAtTime(volume * 0.25, audioCtxRef.current.currentTime, 0.05);
    }
  }, [volume]);

  const startAudio = (mode: SoundMode) => {
    stopAudio();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const gain = ctx.createGain();
    gain.gain.value = volume * 0.25;
    gain.connect(ctx.destination);

    audioCtxRef.current = ctx;
    gainRef.current = gain;

    if (mode === 'chime') {
      // Gentle alertness chime every 4 seconds
      const playTone = () => {
        if (!audioCtxRef.current || !gainRef.current) return;
        const osc = audioCtxRef.current.createOscillator();
        const env = audioCtxRef.current.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(528, audioCtxRef.current.currentTime);
        env.gain.setValueAtTime(0.001, audioCtxRef.current.currentTime);
        env.gain.exponentialRampToValueAtTime(volume * 0.35 + 0.01, audioCtxRef.current.currentTime + 0.08);
        env.gain.exponentialRampToValueAtTime(0.001, audioCtxRef.current.currentTime + 0.65);
        osc.connect(env);
        env.connect(gainRef.current);
        osc.start();
        osc.stop(audioCtxRef.current.currentTime + 0.7);
      };
      playTone();
      pulseTimerRef.current = window.setInterval(playTone, 4000);
    } else {
      const osc = ctx.createOscillator();
      osc.type = mode === 'crisp' ? 'triangle' : 'sine';
      osc.frequency.value = mode === 'crisp' ? 396 : 220;
      osc.connect(gain);
      osc.start();
      oscRef.current = osc;
    }

    setSoundMode(mode);
    setIsPlaying(true);
  };

  if (!isOpen) return null;

  // Realistic cold-weather factor (no fake OBD sensor readings; user-entered inputs)
  const coldWeatherMultiplier =
    powertrain === 'ev'
      ? ambientTempF <= 15
        ? 0.68
        : ambientTempF <= 32
        ? 0.8
        : ambientTempF <= 50
        ? 0.92
        : 1.0
      : ambientTempF <= 20
      ? 0.88
      : 0.97;

  const estimatedRemainingMiles = Math.round(
    ratedRangeMiles * (chargeOrFuelPct / 100) * coldWeatherMultiplier
  );
  const lowRangeAlert = chargeOrFuelPct <= 20 || estimatedRemainingMiles <= 40;

  const resetMaintenanceItem = (id: string) => {
    setMaintenance((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, milesRemaining: item.intervalMiles } : item
      )
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Driver Alertness Soundscape, EV Cold-Weather Range, and Maintenance Tools"
    >
      <div className="relative w-full max-w-3xl bg-slate-950 border border-cyan-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-cyan-950/80 via-slate-900 to-slate-950 border-b border-cyan-500/20">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Driver Alertness, EV/Fuel &amp; Inspection Toolkit
              </h2>
              <p className="text-xs text-cyan-200/80">{vehicleLabel}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition"
            aria-label="Close Driver Vehicle Tools"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap border-b border-slate-800 bg-slate-950 px-6 pt-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('soundscape')}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'soundscape'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            Alertness Soundscape
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('energy')}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'energy'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <BatteryCharging className="w-3.5 h-3.5" />
            EV Cold-Weather &amp; Low-Fuel
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('maintenance')}
            className={`px-3.5 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'maintenance'
                ? 'border-cyan-400 text-cyan-300 bg-slate-900'
                : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            25-Pt Pre-Trip &amp; 5 Photos
          </button>
        </div>

        <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
          {activeTab === 'soundscape' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <div>
                  <strong>Safety Rule:</strong> This Web Audio alertness tone helps you stay focused only until you reach the next safe exit. It <strong>never replaces</strong> STEARSafe&apos;s mandatory 15-minute rest break after 2 hours of continuous driving.
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'chime' as SoundMode,
                    title: 'Soft Chime Pulse',
                    desc: 'Gentle 528 Hz chime every 4 seconds to counter highway hypnosis',
                  },
                  {
                    id: 'focus' as SoundMode,
                    title: 'Steady Road Focus',
                    desc: 'Low-fatigue 220 Hz warm cabin hum synthesized on-device',
                  },
                  {
                    id: 'crisp' as SoundMode,
                    title: 'Crisp Cabin Tone',
                    desc: 'Bright 396 Hz alertness cue while pulling toward a rest stop',
                  },
                ].map((opt) => {
                  const active = isPlaying && soundMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => (active ? stopAudio() : startAudio(opt.id))}
                      className={`p-4 rounded-2xl border text-left transition space-y-1.5 ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs">{opt.title}</span>
                        {active ? (
                          <Volume2 className="w-4 h-4 text-cyan-300 animate-pulse" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-slate-500" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{opt.desc}</p>
                      <div className="pt-1 text-[10px] font-black uppercase tracking-wider text-cyan-400">
                        {active ? 'Playing · Click to Stop' : 'Click to Play'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">Cabin Audio Volume</span>
                    <span className="font-mono text-cyan-300">{Math.round(volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.05"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={stopAudio}
                  disabled={!isPlaying}
                  className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-200 text-xs font-bold disabled:opacity-40 transition"
                >
                  Stop Soundscape
                </button>
              </div>
            </div>
          )}

          {activeTab === 'energy' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPowertrain('ev');
                    setRatedRangeMiles(259);
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                    powertrain === 'ev'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <BatteryCharging className="w-4 h-4" />
                  EV (e.g., Chevy Bolt / Tesla)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPowertrain('gas');
                    setRatedRangeMiles(380);
                  }}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                    powertrain === 'gas'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <Fuel className="w-4 h-4" />
                  Gas / Hybrid Vehicle
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">{powertrain === 'ev' ? 'Battery Level' : 'Fuel Tank'}</span>
                    <span className="font-black text-white">{chargeOrFuelPct}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="100"
                    value={chargeOrFuelPct}
                    onChange={(e) => setChargeOrFuelPct(Number(e.target.value))}
                    className="w-full accent-emerald-400"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Snowflake className="w-3.5 h-3.5 text-sky-400" />
                      Detroit Temp
                    </span>
                    <span className="font-black text-sky-300">{ambientTempF}°F</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="85"
                    value={ambientTempF}
                    onChange={(e) => setAmbientTempF(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 space-y-1.5">
                  <label className="block text-xs text-slate-400">EPA Rated Full Range (mi)</label>
                  <input
                    type="number"
                    min="80"
                    max="650"
                    value={ratedRangeMiles}
                    onChange={(e) => setRatedRangeMiles(Math.max(80, Math.min(650, Number(e.target.value) || 259)))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white font-mono outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  lowRangeAlert
                    ? 'bg-rose-500/15 border-rose-500/50'
                    : 'bg-slate-900/90 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-slate-400">
                      Cold-Weather Adjusted Usable Range ({Math.round(coldWeatherMultiplier * 100)}% efficiency)
                    </div>
                    <div className="text-2xl font-black text-white">
                      ~{estimatedRemainingMiles} miles remaining
                    </div>
                  </div>
                  {lowRangeAlert ? (
                    <span className="px-3 py-1 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-200 text-xs font-black flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4" />
                      Low-Range Alert · Pause Dispatch &amp; Refuel / Charge
                    </span>
                  ) : (
                    <span className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Ready for Metro Detroit Trips
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  Honest Calculator Notice: Ranges are computed from your entered vehicle figures and published cold-weather EV/ICE efficiency curves—never simulated telemetry. In Detroit winters (&le;32°F), precondition cabin while plugged in and avoid accepting airport runs under 20% charge.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'maintenance' && (
            <div className="space-y-5">
              {/* Full Multi-Class 25-Point Pre-Trip Inspection + 5 Mandatory STEARSafe Photos */}
              <DriverPreTripInspectionCenter vehicleLabel={vehicleLabel} compact />

              {/* Maintenance Reminders */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                  Vehicle Maintenance &amp; Michigan PA 345 Reminders
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {maintenance.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{item.label}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{item.note}</div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
                        <span className="text-xs font-black text-cyan-300">
                          {item.milesRemaining.toLocaleString()} mi left
                        </span>
                        <button
                          type="button"
                          onClick={() => resetMaintenanceItem(item.id)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white text-[10px] font-bold transition"
                        >
                          Log Serviced
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
