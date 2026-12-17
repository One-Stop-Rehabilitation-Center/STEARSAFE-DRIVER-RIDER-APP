// Phone ↔ Guard module over Bluetooth (protocol in shared/guard/protocol.ts).
//
// What the phone does while connected:
//   - engine on  → saves a "start" record with the phone's GPS
//   - engine off → saves a "park" record (last known location). If a safety restart hold is on, the server
//                  queues the starter lock right then (patent claim 1: restrict restart upon vehicle halt).
//   - passes any server-signed lock/unlock command to the module, and the module's signed reply back.
//
// iPhone/Android app: @capacitor-community/bluetooth-le.  Browser (Chrome/Edge/Android): Web Bluetooth.
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { call } from './api';
import { currentFix } from './location';
import {
  GUARD_SERVICE,
  GUARD_STATUS,
  GUARD_COMMAND,
  GUARD_RESULT,
  GUARD_CHECKIN,
  encodeCommand,
  encodeClock,
  parseCheckIn,
  parseStatus,
  parseResult,
  eventForTransition,
  type GuardStatus,
  type SignedCommand,
} from '../../shared/guard/protocol';

const enc = new TextEncoder();
const dec = new TextDecoder();
const toView = (s: string) => new DataView(enc.encode(s).buffer);
const toText = (v: DataView) => dec.decode(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));

interface Transport {
  write(char: string, text: string): Promise<void>;
  subscribe(char: string, cb: (text: string) => void): Promise<void>;
  read(char: string): Promise<string>;
  close(): Promise<void>;
}

async function nativeTransport(onDrop: () => void): Promise<Transport> {
  await BleClient.initialize();
  const device = await BleClient.requestDevice({ services: [GUARD_SERVICE] });
  await BleClient.connect(device.deviceId, () => onDrop());
  return {
    write: (c, t) => BleClient.write(device.deviceId, GUARD_SERVICE, c, toView(t)),
    subscribe: (c, cb) => BleClient.startNotifications(device.deviceId, GUARD_SERVICE, c, (v) => cb(toText(v))),
    read: async (c) => toText(await BleClient.read(device.deviceId, GUARD_SERVICE, c)),
    close: () => BleClient.disconnect(device.deviceId),
  };
}

async function webTransport(onDrop: () => void): Promise<Transport> {
  const bt = (navigator as unknown as { bluetooth?: any }).bluetooth;
  if (!bt) throw new Error('This browser cannot use Bluetooth. Use the STEARSafe app, or Chrome on Android or a computer.');
  const device = await bt.requestDevice({ filters: [{ services: [GUARD_SERVICE] }] });
  device.addEventListener('gattserverdisconnected', onDrop);
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService(GUARD_SERVICE);
  const ch = (c: string) => svc.getCharacteristic(c);
  return {
    write: async (c, t) => (await ch(c)).writeValueWithResponse(enc.encode(t)),
    subscribe: async (c, cb) => {
      const x = await ch(c);
      x.addEventListener('characteristicvaluechanged', (e: any) => cb(toText(e.target.value)));
      await x.startNotifications();
    },
    read: async (c) => toText(await (await ch(c)).readValue()),
    close: async () => device.gatt.disconnect(),
  };
}

export interface GuardLink {
  status: () => GuardStatus | null;
  /** Fetches the server-signed pending command (if any) and passes it to the module. */
  sendPending: () => Promise<boolean>;
  disconnect: () => Promise<void>;
}

/** Connects to the vehicle's Guard module and keeps start/park records and commands flowing. */
export async function connectGuard(vehicleId: string, onUpdate: (s: GuardStatus | null, note: string) => void): Promise<GuardLink> {
  let last: GuardStatus | null = null;
  let closed = false;
  const drop = () => {
    if (!closed) onUpdate(null, 'Guard module disconnected.');
  };
  const t = Capacitor.isNativePlatform() ? await nativeTransport(drop) : await webTransport(drop);

  const record = async (type: 'start' | 'park') => {
    const fix = await currentFix().catch(() => null);
    if (!fix) return onUpdate(last, `Could not get GPS for the ${type} record.`);
    const r = await call<{ restartHoldLock?: boolean }>(`/api/v1/vehicles/${vehicleId}/events`, { type, ...fix, speedMph: type === 'park' ? 0 : fix.speedMph, source: 'guard' });
    if (r.restartHoldLock) await sendPending();
    onUpdate(last, type === 'start' ? 'Engine on: start location saved.' : r.restartHoldLock ? 'Parked. Safety restart hold is now locking the starter.' : 'Engine off: parked location saved.');
  };

  const sendPending = async (): Promise<boolean> => {
    const { command } = await call<{ command: SignedCommand | null }>(`/api/v1/vehicles/${vehicleId}/guard/pending`, undefined, 'GET');
    if (!command) return false;
    await t.write(GUARD_COMMAND, encodeCommand(command));
    return true;
  };

  await t.subscribe(GUARD_RESULT, (text) => {
    const r = parseResult(text);
    if (!r) return;
    call(`/api/v1/vehicles/${vehicleId}/guard/confirm`, { commandId: r.commandId, result: r.result, signature: r.signature })
      .then(() => onUpdate(last, r.result === 'failed' ? 'The module could not carry out the command (vehicle running or moving).' : `Guard module confirmed: ${r.result}.`))
      .catch((e) => onUpdate(last, (e as Error).message));
  });

  const onStatus = (text: string) => {
    const s = parseStatus(text);
    if (!s) return;
    const ev = eventForTransition(last, s);
    last = s;
    onUpdate(s, '');
    if (ev) record(ev).catch((e) => onUpdate(last, (e as Error).message));
  };
  await t.subscribe(GUARD_STATUS, onStatus);
  onStatus(await t.read(GUARD_STATUS));
  await sendPending().catch(() => false);

  // Signed check-ins: a module that was unplugged, opened or moved while parked reports it here as soon as
  // this phone reconnects. The phone passes them on unchanged; it cannot fake one.
  const relay = (text: string) => {
    const c = parseCheckIn(text);
    if (!c) return;
    call<{ alerts?: { kind: string; sent: boolean }[] }>('/api/v1/guard/heartbeat', { vehicleId, moduleId: c.moduleId, atMs: c.atMs, ign: c.ign, bat: c.bat, case: c.case, mov: c.mov, sig: c.sig })
      .then((r) => { if (r.alerts?.some((a) => a.sent)) onUpdate(last, 'The Guard module reported tampering. Everyone on the alert list was told.'); })
      .catch(() => undefined);
  };
  try {
    await t.write(GUARD_COMMAND, encodeClock(Date.now()));
    await t.subscribe(GUARD_CHECKIN, relay);
    relay(await t.read(GUARD_CHECKIN));
  } catch {
    /* older module firmware without check-ins */
  }

  return {
    status: () => last,
    sendPending,
    disconnect: async () => {
      closed = true;
      await t.close();
    },
  };
}

/**
 * While a driver is on the road with STEARSafe open: if the car is clearly being driven (15+ mph for two
 * minutes) and the vehicle's Guard module can't be found twice in a row, report "driven without its module".
 * Phone app only: browsers can't scan for Bluetooth devices in the background.
 */
export function watchForMissingModule(vehicleId: string, isLinked: () => boolean): () => void {
  if (!Capacitor.isNativePlatform() || !navigator.geolocation) return () => undefined;
  let fastSinceMs: number | null = null;
  let misses = 0;
  let scanning = false;
  let quietUntilMs = 0;
  let stopped = false;
  const scan = async (): Promise<boolean> => {
    await BleClient.initialize();
    let found = false;
    await BleClient.requestLEScan({ services: [GUARD_SERVICE] }, () => { found = true; });
    await new Promise((r) => setTimeout(r, 15_000));
    await BleClient.stopLEScan().catch(() => undefined);
    return found;
  };
  const id = navigator.geolocation.watchPosition(
    async (pos) => {
      if (stopped || scanning || Date.now() < quietUntilMs) return;
      const mph = (pos.coords.speed ?? 0) * 2.237;
      if (mph < 15 || isLinked()) { fastSinceMs = null; misses = 0; return; }
      fastSinceMs ??= Date.now();
      if (Date.now() - fastSinceMs < 120_000) return;
      scanning = true;
      try {
        if (await scan()) { misses = 0; quietUntilMs = Date.now() + 10 * 60_000; return; }
        misses++;
        if (misses >= 2) {
          await call(`/api/v1/vehicles/${vehicleId}/guard/missing`, { speedMph: Math.round(mph), lat: pos.coords.latitude, lng: pos.coords.longitude }).catch(() => undefined);
          misses = 0;
          quietUntilMs = Date.now() + 30 * 60_000;
        }
      } finally {
        scanning = false;
      }
    },
    () => undefined,
    { enableHighAccuracy: true, maximumAge: 10_000 }
  );
  return () => { stopped = true; navigator.geolocation.clearWatch(id); };
}
