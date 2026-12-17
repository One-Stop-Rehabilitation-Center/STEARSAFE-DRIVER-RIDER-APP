// Road Watch: mount the phone, and its cameras watch the road and the driver and warn out loud.
// Driver aid only. Runs on the phone; nothing is recorded or uploaded.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Eye, Loader2 } from 'lucide-react';
import { assessRoad, assessDriver, mountStatus, AlertGate, ALERT_TEXT, type AlertKind, type RoadState, type FaceSample } from '../../shared/safety/roadWatch';
import { loadRoadDetector, loadFaceReader, type RoadDetector, type FaceReader } from './roadwatch/vision';

type Mode = 'road' | 'driver' | 'both';

export const RoadWatchLauncher: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button onClick={onOpen} className="w-full p-4 rounded-2xl bg-neutral-900 border border-white/10 text-left flex items-center gap-3">
    <Eye className="w-6 h-6 text-cyan-300 shrink-0" />
    <span>
      <span className="block font-bold">Road Watch</span>
      <span className="block text-xs text-neutral-400">Mount your phone. It watches the road and you, and warns out loud. Nothing is recorded.</span>
    </span>
  </button>
);

function say(text: string) {
  try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } catch { /* no speech */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* no vibration */ }
}

export const RoadWatchScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const [mode, setMode] = useState<Mode>('both');
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mount, setMount] = useState<'ok' | 'flat' | 'loose' | 'unknown'>('unknown');
  const [now, setNow] = useState<{ cam: 'road' | 'driver'; alert: AlertKind | null; speedMph: number | null; counts: Record<string, number> }>({ cam: 'road', alert: null, speedMph: null, counts: {} });
  const video = useRef<HTMLVideoElement | null>(null);
  const stop = useRef<() => void>(() => {});

  // Mount check from the accelerometer while this screen is open.
  useEffect(() => {
    const samples: { x: number; y: number; z: number }[] = [];
    const on = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      samples.push({ x: a.x, y: a.y, z: a.z });
      if (samples.length > 60) samples.shift();
      if (samples.length % 10 === 0) setMount(mountStatus(samples));
    };
    window.addEventListener('devicemotion', on);
    return () => window.removeEventListener('devicemotion', on);
  }, []);

  useEffect(() => () => stop.current(), []);

  const start = async () => {
    setError(null);
    setLoading(true);
    // iPhone asks permission for motion sensors.
    try { const D = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> }; if (D.requestPermission) await D.requestPermission(); } catch { /* ignore */ }
    let road: RoadDetector | null = null;
    let face: FaceReader | null = null;
    try {
      if (mode !== 'driver') road = await loadRoadDetector();
      if (mode !== 'road') face = await loadFaceReader();
    } catch {
      setLoading(false);
      setError('Road Watch couldn’t load its vision model. Check your internet connection and try again (it downloads once, about 10 MB).');
      return;
    }
    let stream: MediaStream | null = null;
    let cam: 'road' | 'driver' = mode === 'driver' ? 'driver' : 'road';
    let stopped = false;
    let speedMph: number | null = null;
    const watchId = navigator.geolocation?.watchPosition((p) => { speedMph = typeof p.coords.speed === 'number' && p.coords.speed >= 0 ? p.coords.speed * 2.23694 : null; }, () => {}, { enableHighAccuracy: true });
    const gate = new AlertGate();
    let roadState: RoadState = { leadHeight: null, atMs: null };
    const faces: FaceSample[] = [];
    const counts: Record<string, number> = {};
    let switchAt = 0;

    const open = async (which: 'road' | 'driver') => {
      stream?.getTracks().forEach((t) => t.stop());
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: which === 'road' ? 'environment' : 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      if (video.current) { video.current.srcObject = stream; await video.current.play().catch(() => {}); }
      roadState = { leadHeight: null, atMs: null };
    };
    try {
      await open(cam);
    } catch {
      setLoading(false);
      setError('Camera permission is off. Turn on the camera for STEARSafe in Settings.');
      return;
    }

    let last = 0;
    const loop = async () => {
      if (stopped) return;
      const t = performance.now();
      // "Both": most phones can use only one camera at a time in the browser, so Road Watch switches every 4 seconds.
      if (mode === 'both' && t >= switchAt) {
        cam = cam === 'road' ? 'driver' : 'road';
        switchAt = t + 4000;
        try { await open(cam); } catch { /* keep the current camera */ }
      }
      const v = video.current;
      if (v && v.readyState >= 2 && t - last >= 150) {
        last = t;
        let alerts: AlertKind[] = [];
        if (cam === 'road' && road) {
          const r = assessRoad(road.detect(v, t), roadState, t, speedMph);
          roadState = r.state;
          alerts = r.alerts;
        } else if (cam === 'driver' && face) {
          const f = face.read(v, t);
          faces.push({ atMs: t, ...f });
          while (faces.length && t - faces[0].atMs > 30_000) faces.shift();
          alerts = assessDriver(faces, t, speedMph);
        }
        const fresh = gate.pass(alerts, Date.now());
        for (const a of fresh) { counts[a] = (counts[a] ?? 0) + 1; say(ALERT_TEXT[a]); }
        setNow({ cam, alert: fresh[0] ?? null, speedMph, counts: { ...counts } });
      }
      requestAnimationFrame(() => void loop());
    };
    stop.current = () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
      if (watchId !== undefined) navigator.geolocation?.clearWatch(watchId);
      road?.close();
      face?.close();
      setRunning(false);
    };
    setLoading(false);
    setRunning(true);
    say('Road Watch is on.');
    void loop();
  };

  const mountText = { ok: 'Mounted and steady', flat: 'Phone is lying flat. Stand it upright in a mount facing the road.', loose: 'Mount is shaking. Tighten it.', unknown: 'Checking the mount…' }[mount];

  return (
    <div className="space-y-4">
      <button onClick={() => { stop.current(); onBack(); }} className="min-h-[44px] flex items-center gap-2 text-sm text-neutral-300"><ArrowLeft className="w-4 h-4" /> Back</button>
      <h2 className="text-xl font-black">Road Watch</h2>
      {!running && (
        <>
          <ol className="list-decimal pl-5 text-sm text-neutral-300 space-y-1">
            <li>Park. Put your phone in a dashboard or windshield mount, upright, with the back camera facing the road.</li>
            <li>Choose what to watch, then tap Start. Keep the phone plugged in on long drives.</li>
          </ol>
          <p className={`text-sm ${mount === 'ok' ? 'text-emerald-300' : 'text-amber-200'}`}>{mountText}</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Cameras">
            {([['road', 'Road (back camera)'], ['driver', 'Driver (front camera)'], ['both', 'Both (switches)']] as const).map(([k, label]) => (
              <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`min-h-[48px] rounded-xl text-xs font-bold ${mode === k ? 'bg-cyan-500 text-neutral-950' : 'bg-neutral-900 text-neutral-300'}`}>{label}</button>
            ))}
          </div>
          <button onClick={() => void start()} disabled={loading} className="w-full min-h-[52px] rounded-xl bg-cyan-500 text-neutral-950 font-bold flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-5 h-5 animate-spin" />} {loading ? 'Loading…' : 'Start Road Watch'}
          </button>
        </>
      )}
      <video ref={video} playsInline muted className={running ? 'w-full rounded-2xl bg-black aspect-video object-cover' : 'hidden'} />
      {running && (
        <div className="space-y-2">
          <div className={`p-4 rounded-2xl text-center text-lg font-black ${now.alert ? 'bg-red-600 text-white' : 'bg-emerald-900/60 text-emerald-100'}`} role="status" aria-live="assertive">
            {now.alert ? ALERT_TEXT[now.alert] : `Watching the ${now.cam === 'road' ? 'road' : 'driver'}`}
          </div>
          <p className="text-xs text-neutral-400 text-center">{now.speedMph !== null ? `${Math.round(now.speedMph)} mph · ` : ''}Warnings this drive: {Object.values(now.counts).reduce((a, b) => a + b, 0)}</p>
          <button onClick={() => stop.current()} className="w-full min-h-[48px] rounded-xl bg-neutral-800 font-bold">Stop Road Watch</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      <p className="text-xs text-neutral-500">Road Watch is a driver aid. It can miss things and never controls your vehicle. Keep your eyes on the road. Video stays on your phone and is never recorded or sent anywhere.</p>
    </div>
  );
};
