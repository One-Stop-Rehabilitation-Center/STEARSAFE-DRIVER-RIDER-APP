// Turns on hands-free mode automatically for drivers during an active ride or while the vehicle moves.
// Location stays on the phone: only the on/off result is used, nothing is sent to the server.
import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { decideHandsFree, speedFrom, ACTIVE_RIDE_STATUSES, type Fix, type HandsFreeState } from '../../shared/safety/handsFree';
import type { Job } from './types';

export function useHandsFree(opts: { isDriver: boolean; driverMode: boolean; driverJobs: Job[]; speak?: (t: string) => void }): HandsFreeState {
  const { isDriver, driverMode, driverJobs, speak } = opts;
  const hasActiveRide = driverJobs.some((j) => ACTIVE_RIDE_STATUSES.includes(j.status));
  const [speed, setSpeed] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const lastFix = useRef<Fix | null>(null);
  const lastMovingAt = useRef<number | null>(null);
  const wasOn = useRef(false);

  // Watch speed only for drivers in driver mode (saves battery otherwise).
  useEffect(() => {
    if (!isDriver || !driverMode) return;
    let id: string | number | null = null;
    let stopped = false;
    const onFix = (lat: number, lng: number, accuracyM: number | null, speedMps: number | null) => {
      const cur: Fix = { lat, lng, atMs: Date.now(), accuracyM, speedMps };
      const s = speedFrom(lastFix.current, cur);
      lastFix.current = cur;
      setSpeed(s);
    };
    (async () => {
      try {
        if (Capacitor.isNativePlatform()) {
          const w = await Geolocation.watchPosition({ enableHighAccuracy: true }, (p) => {
            if (p) onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? null, p.coords.speed ?? null);
          });
          if (stopped) await Geolocation.clearWatch({ id: w });
          else id = w;
        } else if ('geolocation' in navigator) {
          id = navigator.geolocation.watchPosition(
            (p) => onFix(p.coords.latitude, p.coords.longitude, p.coords.accuracy ?? null, p.coords.speed ?? null),
            () => undefined,
            { enableHighAccuracy: true, maximumAge: 5000 }
          );
        }
      } catch {
        /* location off: hands-free still follows active rides */
      }
    })();
    return () => {
      stopped = true;
      if (typeof id === 'string') void Geolocation.clearWatch({ id });
      else if (typeof id === 'number') navigator.geolocation.clearWatch(id);
    };
  }, [isDriver, driverMode]);

  // Re-check every 5 s so the "stopped for a while" rule can switch it off.
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 5000);
    return () => window.clearInterval(t);
  }, []);

  const state = decideHandsFree({ isDriver, driverMode, hasActiveRide, speedMps: speed, nowMs: Date.now(), lastMovingAtMs: lastMovingAt.current });
  lastMovingAt.current = state.lastMovingAtMs;
  void tick;

  useEffect(() => {
    if (state.on && !wasOn.current) speak?.('Hands-free mode on.');
    if (!state.on && wasOn.current) speak?.('Hands-free mode off.');
    wasOn.current = state.on;
  }, [state.on, speak]);

  return state;
}
