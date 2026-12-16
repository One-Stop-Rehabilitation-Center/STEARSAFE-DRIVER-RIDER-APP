import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  Eye,
  ShieldAlert,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Lock,
  ExternalLink,
  CheckCircle2,
  Radio,
  CheckCheck,
} from 'lucide-react';
import { resolveDriverPublicIdentity } from '../utils/driverPrivacyIdentity';
import { ActiveSosRingIncident } from '../types/sosRing';

interface RingCamHudOverlayProps {
  rideStatus: 'idle' | 'matching' | 'in_transit' | 'completed';
  driverName: string;
  driverState?: string;
  driverZipLast3?: string;
  vehicleModel: string;
  pickup: string;
  destination: string;
  isExpanded: boolean;
  activeSosIncident?: ActiveSosRingIncident | null;
  sosElapsedSec?: number;
  onToggleExpand: () => void;
  onTriggerSOS: () => void;
  onOpenSosPanel?: () => void;
  onResolveSosIncident?: () => void;
  onOpenRingHub: () => void;
}

type CamLayoutMode = 'dual' | 'cabin' | 'exterior' | 'nearby';

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const RingCamHudOverlay: React.FC<RingCamHudOverlayProps> = ({
  rideStatus,
  driverName,
  driverState = 'MI',
  driverZipLast3 = '201',
  vehicleModel,
  pickup,
  destination,
  isExpanded,
  activeSosIncident = null,
  sosElapsedSec = 0,
  onToggleExpand,
  onTriggerSOS,
  onOpenSosPanel,
  onResolveSosIncident,
  onOpenRingHub,
}) => {
  const [layoutMode, setLayoutMode] = useState<CamLayoutMode>('dual');
  const [nightVision, setNightVision] = useState<boolean>(false);
  const [audioMuted, setAudioMuted] = useState<boolean>(true);
  const [clipFlagged, setClipFlagged] = useState<boolean>(false);
  const [clockStr, setClockStr] = useState<string>(() =>
    new Date().toLocaleTimeString('en-US', { hour12: false })
  );

  const exteriorCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cabinCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const nearbyCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const driverIdentity = resolveDriverPublicIdentity(
    driverName,
    driverState,
    driverZipLast3
  );
  const isMoving = rideStatus === 'in_transit';
  const isSosActive = activeSosIncident?.status === 'active';
  const primaryNearbyCam = activeSosIncident?.nearbyCameras?.[0] || null;
  const latestActivity = activeSosIncident?.activityLog?.[0] || null;

  // Live timestamp tick (1s)
  useEffect(() => {
    const id = window.setInterval(() => {
      setClockStr(new Date().toLocaleTimeString('en-US', { hour12: false }));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Reset layout back to 'dual' if user was viewing 'nearby' and SOS resolves
  useEffect(() => {
    if (!isSosActive && layoutMode === 'nearby') {
      setLayoutMode('dual');
    }
  }, [isSosActive, layoutMode]);

  // Smooth simulated exterior, in-cabin, and SOS-locked nearby street Ring camera canvases
  useEffect(() => {
    if (!isExpanded) return;

    let rafId = 0;
    let frame = 0;

    const drawExterior = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const speedFactor = isMoving ? 2.6 : 0.25;
      const offset = (frame * speedFactor) % 40;

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.48);
      if (nightVision) {
        skyGrad.addColorStop(0, '#04140d');
        skyGrad.addColorStop(1, '#0a291b');
      } else {
        skyGrad.addColorStop(0, '#060c1a');
        skyGrad.addColorStop(1, '#10203a');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.48);

      ctx.fillStyle = nightVision ? '#0d3624' : '#0b1528';
      const buildings = [
        [10, 22, 18],
        [32, 34, 22],
        [58, 18, 16],
        [80, 40, 26],
        [112, 26, 20],
        [142, 46, 18],
        [170, 24, 24],
        [205, 34, 20],
        [235, 22, 22],
        [265, 30, 28],
      ];
      const horizonY = h * 0.48;
      buildings.forEach(([bx, bh, bw]) => {
        const sx = (bx / 300) * w;
        const sw = (bw / 300) * w;
        ctx.fillRect(sx, horizonY - bh, sw, bh);
      });

      const roadGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      if (nightVision) {
        roadGrad.addColorStop(0, '#092418');
        roadGrad.addColorStop(1, '#04100a');
      } else {
        roadGrad.addColorStop(0, '#131a29');
        roadGrad.addColorStop(1, '#080b12');
      }
      ctx.fillStyle = roadGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      const vanishX = w * 0.5;
      ctx.strokeStyle = nightVision
        ? 'rgba(52, 211, 153, 0.55)'
        : 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(vanishX - 14, horizonY);
      ctx.lineTo(w * 0.08, h);
      ctx.moveTo(vanishX + 14, horizonY);
      ctx.lineTo(w * 0.92, h);
      ctx.stroke();

      ctx.strokeStyle = nightVision
        ? 'rgba(110, 231, 183, 0.85)'
        : 'rgba(250, 204, 21, 0.85)';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 6; i++) {
        const t1 = ((i * 40 + offset) % 240) / 240;
        const t2 = Math.min(1, t1 + 0.08);
        const y1 = horizonY + t1 * t1 * (h - horizonY);
        const y2 = horizonY + t2 * t2 * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(vanishX, y1);
        ctx.lineTo(vanishX, y2);
        ctx.stroke();
      }

      for (let s = 0; s < 4; s++) {
        const phase = ((s * 60 + offset * 1.5) % 240) / 240;
        const y = horizonY - 10 + phase * 32;
        const spread = 24 + phase * (w * 0.44);
        const radius = 1.2 + phase * 2.5;
        ctx.fillStyle = nightVision
          ? `rgba(110, 231, 183, ${0.35 + phase * 0.5})`
          : `rgba(125, 211, 252, ${0.35 + phase * 0.5})`;
        ctx.beginPath();
        ctx.arc(vanishX - spread, y, radius, 0, Math.PI * 2);
        ctx.arc(vanishX + spread, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      const boxW = w * 0.24;
      const boxH = h * 0.22;
      const bx = vanishX - boxW / 2;
      const by = horizonY + 8;
      ctx.strokeStyle = isSosActive
        ? 'rgba(248, 113, 113, 0.85)'
        : nightVision
        ? 'rgba(52, 211, 153, 0.7)'
        : 'rgba(16, 185, 129, 0.65)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(bx, by, boxW, boxH);
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let sy = 0; sy < h; sy += 4) {
        ctx.fillRect(0, sy, w, 1);
      }
    };

    const drawCabin = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      const bg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.35,
        10,
        w * 0.5,
        h * 0.5,
        w * 0.75
      );
      if (nightVision) {
        bg.addColorStop(0, '#0f3323');
        bg.addColorStop(1, '#030d08');
      } else {
        bg.addColorStop(0, '#17233a');
        bg.addColorStop(1, '#070b14');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = nightVision
        ? 'rgba(52, 211, 153, 0.28)'
        : 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.78, w * 0.44, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();

      ctx.fillStyle = nightVision ? '#061f14' : '#0b1220';
      ctx.strokeStyle = nightVision
        ? 'rgba(110, 231, 183, 0.4)'
        : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(w * 0.38, 10, w * 0.24, 14, 4);
      ctx.fill();
      ctx.stroke();

      const seatColor = nightVision ? '#09261a' : '#111a2d';
      const seatBorder = nightVision
        ? 'rgba(52, 211, 153, 0.35)'
        : 'rgba(56, 189, 248, 0.25)';
      ctx.fillStyle = seatColor;
      ctx.strokeStyle = seatBorder;
      ctx.lineWidth = 1.5;

      ctx.beginPath();
      ctx.roundRect(w * 0.14, h * 0.48, w * 0.25, h * 0.52, [14, 14, 0, 0]);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(w * 0.19, h * 0.31, w * 0.15, h * 0.15, 8);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.roundRect(w * 0.61, h * 0.48, w * 0.25, h * 0.52, [14, 14, 0, 0]);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(w * 0.66, h * 0.31, w * 0.15, h * 0.15, 8);
      ctx.fill();
      ctx.stroke();

      const bars = 10;
      const barBaseY = h - 14;
      for (let b = 0; b < bars; b++) {
        const amp =
          audioMuted && !isSosActive
            ? 2
            : 4 + Math.abs(Math.sin(frame * 0.09 + b * 0.7)) * 12;
        ctx.fillStyle =
          audioMuted && !isSosActive
            ? 'rgba(148, 163, 184, 0.35)'
            : isSosActive
            ? 'rgba(248, 113, 113, 0.9)'
            : nightVision
            ? 'rgba(52, 211, 153, 0.85)'
            : 'rgba(34, 211, 238, 0.85)';
        ctx.fillRect(w - 64 + b * 5, barBaseY - amp, 3, amp);
      }

      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let sy = 0; sy < h; sy += 4) {
        ctx.fillRect(0, sy, w, 1);
      }
    };

    const drawNearbyRingFloodlight = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number
    ) => {
      // Overhead wide-angle Ring Floodlight Pro curbside street perspective
      const bg = ctx.createRadialGradient(
        w * 0.5,
        h * 0.15,
        8,
        w * 0.5,
        h * 0.55,
        w * 0.85
      );
      if (nightVision) {
        bg.addColorStop(0, '#123d28');
        bg.addColorStop(1, '#040e09');
      } else {
        bg.addColorStop(0, '#1e2b42');
        bg.addColorStop(0.55, '#0f1625');
        bg.addColorStop(1, '#060911');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Floodlight illumination cone from upper-left mounting bracket
      const cone = ctx.createRadialGradient(w * 0.2, 0, 5, w * 0.45, h * 0.65, w * 0.65);
      cone.addColorStop(0, 'rgba(254, 249, 195, 0.22)');
      cone.addColorStop(0.6, 'rgba(56, 189, 248, 0.08)');
      cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, w, h);

      // Sidewalk & curb diagonal geometry
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.38);
      ctx.lineTo(w, h * 0.28);
      ctx.stroke();

      // Street lane dashes
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.78);
      ctx.lineTo(w, h * 0.68);
      ctx.stroke();
      ctx.setLineDash([]);

      // Target STEARSafe vehicle silhouette on curbside with flashing amber hazard lights
      const vx = w * 0.34;
      const vy = h * 0.46;
      const vw = w * 0.32;
      const vh = h * 0.22;
      ctx.fillStyle = '#0c1424';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(vx, vy, vw, vh, 8);
      ctx.fill();
      ctx.stroke();

      // Windshield
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.beginPath();
      ctx.roundRect(vx + vw * 0.22, vy + 5, vw * 0.56, vh - 10, 4);
      ctx.fill();

      // Flashing hazard beacons on corners of vehicle
      const flashOn = Math.floor(frame / 18) % 2 === 0;
      if (flashOn) {
        ctx.fillStyle = 'rgba(251, 191, 36, 0.95)';
        ctx.beginPath();
        ctx.arc(vx + 4, vy + 5, 4, 0, Math.PI * 2);
        ctx.arc(vx + vw - 4, vy + 5, 4, 0, Math.PI * 2);
        ctx.arc(vx + 4, vy + vh - 5, 4, 0, Math.PI * 2);
        ctx.arc(vx + vw - 4, vy + vh - 5, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Moving curbside activity detection target box (subtle drift)
      const driftX = Math.sin(frame * 0.04) * 8;
      const tx = vx - 14 + driftX;
      const ty = vy - 12;
      const tw = vw + 28;
      const th = vh + 24;
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(tx, ty, tw, th);
      ctx.setLineDash([]);

      // Reticle corner label
      ctx.fillStyle = 'rgba(248, 113, 113, 0.95)';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('SOS TARGET LOCK · ACTIVITY TRACKING', tx + 2, ty - 4);

      // Subtle scanlines
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      for (let sy = 0; sy < h; sy += 4) {
        ctx.fillRect(0, sy, w, 1);
      }
    };

    const tick = () => {
      frame += 1;
      const extCanvas = exteriorCanvasRef.current;
      if (extCanvas) {
        const ctx = extCanvas.getContext('2d');
        if (ctx) drawExterior(ctx, extCanvas.width, extCanvas.height);
      }
      const cabCanvas = cabinCanvasRef.current;
      if (cabCanvas) {
        const ctx = cabCanvas.getContext('2d');
        if (ctx) drawCabin(ctx, cabCanvas.width, cabCanvas.height);
      }
      const nearCanvas = nearbyCanvasRef.current;
      if (nearCanvas) {
        const ctx = nearCanvas.getContext('2d');
        if (ctx) drawNearbyRingFloodlight(ctx, nearCanvas.width, nearCanvas.height);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isExpanded, isMoving, nightVision, audioMuted, layoutMode, isSosActive]);

  if (!isExpanded) {
    return null;
  }

  return (
    <div
      aria-label="Simulated Live Ring In-Cabin, Exterior and Nearby SOS Camera Feed Overlay"
      className={`relative z-20 rounded-2xl bg-[#050914]/95 shadow-2xl overflow-hidden my-3 border ${
        isSosActive
          ? 'border-red-500/80 ring-2 ring-red-500/35'
          : 'border-cyan-500/40'
      }`}
    >
      {/* SOS Active Continuous Nearby Ring Recording Alert Strip */}
      {isSosActive && (
        <div className="px-3.5 py-2 bg-red-950/90 border-b border-red-500/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-red-100 font-semibold">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-mono font-bold uppercase">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              <span>SOS REC {formatElapsed(sosElapsedSec)}</span>
            </span>
            <span>
              Nearby Ring Camera Auto-Locked (
              {primaryNearbyCam
                ? `${primaryNearbyCam.distanceFeet} ft away`
                : 'Nearby Relay'}
              ) — Recording Until Hazard Solved
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenSosPanel && (
              <button
                type="button"
                onClick={onOpenSosPanel}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-bold text-[10px] cursor-pointer"
              >
                SOS Panel
              </button>
            )}
            {onResolveSosIncident && (
              <button
                type="button"
                onClick={onResolveSosIncident}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                <span>Mark Solved</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Top Overlay Toolbar */}
      <div className="px-3.5 py-2.5 bg-neutral-950/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[10px] font-mono font-bold uppercase tracking-wider">
            <Eye className="w-3 h-3" />
            <span>Simulated Preview · Not Live Hardware</span>
          </span>
          <span className="text-[11px] font-mono text-cyan-300 font-semibold">
            Ring Car Cam ·{' '}
            {isSosActive
              ? 'SOS + NEARBY RING LOCKED'
              : isMoving
              ? 'ACTIVE TRIP FEED'
              : 'CURB STANDBY'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Layout switcher */}
          <div className="inline-flex rounded-lg bg-neutral-900 p-0.5 border border-white/10 text-[10px] font-bold">
            {(
              [
                { id: 'dual', label: isSosActive ? 'All Cams' : 'Dual Split' },
                ...(isSosActive ? [{ id: 'nearby', label: 'Nearby SOS' }] : []),
                { id: 'cabin', label: 'In-Cabin' },
                { id: 'exterior', label: 'Exterior' },
              ] as Array<{ id: CamLayoutMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setLayoutMode(m.id)}
                className={`px-2 py-1 rounded-md transition cursor-pointer ${
                  layoutMode === m.id
                    ? m.id === 'nearby'
                      ? 'bg-red-500 text-white'
                      : 'bg-cyan-500 text-neutral-950'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setNightVision((v) => !v)}
            title="Toggle Night Vision IR Preview"
            className={`px-2 py-1 rounded-lg border text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              nightVision
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-neutral-900 border-white/10 text-neutral-300 hover:text-white'
            }`}
          >
            {nightVision ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
            <span>{nightVision ? 'IR On' : 'Color'}</span>
          </button>

          <button
            type="button"
            onClick={() => setAudioMuted((m) => !m)}
            title={audioMuted ? 'Unmute Cabin Audio Meter' : 'Mute Cabin Audio Meter'}
            className="px-2 py-1 rounded-lg bg-neutral-900 border border-white/10 text-[10px] font-bold text-neutral-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            {audioMuted ? (
              <VolumeX className="w-3 h-3 text-neutral-400" />
            ) : (
              <Volume2 className="w-3 h-3 text-cyan-400" />
            )}
            <span className="hidden sm:inline">{audioMuted ? 'Muted' : 'Mic Meter'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            title="Minimize Ring Camera Overlay"
            className="p-1.5 rounded-lg bg-neutral-900 border border-white/10 text-neutral-300 hover:text-white cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Camera Feeds Grid */}
      <div
        className={`grid gap-2 p-2.5 bg-black/70 ${
          layoutMode === 'dual' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* CAM 03: NEARBY OPT-IN RING CAMERA (AUTO-PICKED UP WHEN SOS ACTIVE) */}
        {isSosActive && (layoutMode === 'dual' || layoutMode === 'nearby') && (
          <div
            className={`relative rounded-xl overflow-hidden border-2 border-red-500/80 bg-neutral-950 aspect-[16/9] ${
              layoutMode === 'dual' ? 'sm:col-span-2' : ''
            }`}
          >
            <canvas
              ref={nearbyCanvasRef}
              width={640}
              height={320}
              className="w-full h-full block"
            />
            <div className="absolute top-2 left-2 flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded bg-red-950/90 border border-red-400/60 text-[10px] font-mono text-white">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>
                CAM 03 · NEARBY RING RELAY ({primaryNearbyCam?.distanceFeet ?? 38} FT ·{' '}
                {primaryNearbyCam?.direction ?? 'NE CURB'})
              </span>
            </div>
            <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/80 border border-red-400/50 text-[10px] font-mono tabular-nums text-red-200 font-bold">
              REC {formatElapsed(sosElapsedSec)} · UNTIL SOLVED
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 px-2.5 py-1 rounded bg-black/80 border border-white/10 text-[9px] font-mono text-neutral-100">
              <span className="truncate">
                {primaryNearbyCam?.label || 'Opt-In Nearby Ring Floodlight Pro'} ·{' '}
                {primaryNearbyCam?.partnerType || 'Opt-In Partner'}
              </span>
              <span className="text-red-300 shrink-0 font-bold">CONTINUOUS CLOUD RELAY</span>
            </div>
          </div>
        )}

        {/* CAM 01: Exterior Road / Curb Camera */}
        {(layoutMode === 'dual' || layoutMode === 'exterior') && (
          <div className="relative rounded-xl overflow-hidden border border-cyan-500/30 bg-neutral-950 aspect-[16/10]">
            <canvas
              ref={exteriorCanvasRef}
              width={360}
              height={225}
              className="w-full h-full block"
            />
            <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/70 border border-white/15 text-[10px] font-mono text-white">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>CAM 01 · EXTERIOR CURB / ROAD</span>
            </div>
            <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 border border-white/10 text-[10px] font-mono tabular-nums text-cyan-300">
              {clockStr} · {isMoving ? '34 MPH' : '0 MPH'}
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 px-2 py-1 rounded bg-black/70 border border-white/10 text-[9px] font-mono text-neutral-200">
              <span className="truncate">
                {isMoving ? `→ ${destination}` : `Curb: ${pickup}`}
              </span>
              <span className="text-emerald-300 shrink-0">RING HMAC OK</span>
            </div>
          </div>
        )}

        {/* CAM 02: In-Cabin Interior Safety Camera */}
        {(layoutMode === 'dual' || layoutMode === 'cabin') && (
          <div className="relative rounded-xl overflow-hidden border border-emerald-500/30 bg-neutral-950 aspect-[16/10]">
            <canvas
              ref={cabinCanvasRef}
              width={360}
              height={225}
              className="w-full h-full block"
            />
            <div className="absolute top-2 left-2 flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/70 border border-white/15 text-[10px] font-mono text-white">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>CAM 02 · IN-CABIN SAFETY</span>
            </div>
            <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/70 border border-white/10 text-[10px] font-mono text-emerald-300">
              {driverIdentity.publicName} · {driverIdentity.zoneCode}
            </div>
            <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2 px-2 py-1 rounded bg-black/70 border border-white/10 text-[9px] font-mono text-neutral-200">
              <span className="truncate">{vehicleModel.split('(')[0].trim()} · 0.00% BAC</span>
              <span className="text-cyan-300 shrink-0">
                {isSosActive
                  ? 'SOS AUDIO RELAY'
                  : audioMuted
                  ? 'AUDIO MUTED'
                  : 'LIVE MIC METER'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Latest Nearby Ring Activity Ticker while SOS Active */}
      {isSosActive && latestActivity && (
        <div className="px-3.5 py-2 bg-red-950/35 border-t border-red-500/30 flex items-center justify-between gap-2 text-[11px] text-red-100">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-3.5 h-3.5 text-red-400 shrink-0 animate-pulse" />
            <span className="truncate">{latestActivity.description}</span>
          </div>
          <span className="font-mono text-[10px] text-red-300 shrink-0">
            {activeSosIncident?.nearbyCameras.length || 3} Cams Locked
          </span>
        </div>
      )}

      {/* Bottom Action & Zero-Honeypot Privacy Strip */}
      <div className="px-3.5 py-2 bg-neutral-950/90 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 text-neutral-400">
          <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>
            Zero-Honeypot: Simulated preview — opt-in partner Ring cameras auto-record on SOS
            until solved.
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isSosActive ? (
            <button
              type="button"
              onClick={() => {
                setClipFlagged(true);
                onTriggerSOS();
                window.setTimeout(() => setClipFlagged(false), 5000);
              }}
              className="px-2.5 py-1 rounded-lg bg-red-600/20 hover:bg-red-600/35 border border-red-500/45 text-red-200 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
            >
              {clipFlagged ? (
                <>
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span>Nearby Ring SOS Locked</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="w-3 h-3" />
                  <span>Trigger SOS &amp; Lock Nearby Ring Cam</span>
                </>
              )}
            </button>
          ) : (
            onResolveSosIncident && (
              <button
                type="button"
                onClick={onResolveSosIncident}
                className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/55 text-emerald-200 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                <span>Mark Hazard Solved &amp; Stop REC</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={onOpenRingHub}
            className="px-2.5 py-1 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/35 text-blue-200 font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" />
            <span>Ring Hub</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const RingCamToggleChip: React.FC<{
  isExpanded: boolean;
  isSosRecording?: boolean;
  onClick: () => void;
}> = ({ isExpanded, isSosRecording = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
      isSosRecording
        ? 'bg-red-600/30 border-red-400 text-red-100 animate-pulse'
        : isExpanded
        ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
        : 'bg-neutral-900 border-blue-400/35 text-blue-300 hover:bg-blue-500/15 hover:text-blue-200'
    }`}
  >
    <Video className={`w-3.5 h-3.5 ${isSosRecording ? 'text-red-300' : 'text-cyan-400'}`} />
    <span>
      {isSosRecording
        ? 'SOS Nearby Ring REC'
        : isExpanded
        ? 'Hide Ring Cam HUD'
        : 'Live Ring Cam HUD'}
    </span>
    {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
  </button>
);
