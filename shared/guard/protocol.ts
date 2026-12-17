// STEARSafe Guard module Bluetooth Low Energy protocol, version 1.
// Shared by the app (src/v1/guardModule.ts) and documented for the module firmware (hardware/guard-module).
//
// GATT service  a5e70001-5afe-4a11-9c3e-000000000001
//   STATUS  …0002  read + notify  {"v":1,"id":"<moduleId>","ign":0|1,"mph":<number|null>,"lock":0|1}
//   COMMAND …0003  write          {"v":1,"cid":"<commandId>","a":"lock"|"unlock","exp":<ms>,"sig":"<hex>"}
//   RESULT  …0004  notify         {"v":1,"cid":"<commandId>","r":"locked"|"unlocked"|"failed","sig":"<hex>"}
//   CHECKIN …0005  read + notify  {"v":1,"id":"<moduleId>","at":<ms>,"ign":0|1,"bat":0|1,"case":0|1,"mov":0|1,"sig":"<hex>"}
//     bat  = running on the module's backup battery (vehicle power cut: unplugged)
//     case = cover opened;  mov = motion or tilt while the ignition is off (tow, flatbed, theft)
//     A tamper flag is kept in the module's memory until the server has received it, so a Bluetooth
//     module reports a removal as soon as any phone reconnects. The phone sets the module's clock first by
//     writing {"v":1,"t":<ms>} to COMMAND. The LTE module sends the same check-in straight to the server
//     every 5 minutes (and at once on any tamper).
//
// COMMAND sig = HMAC-SHA256(pairingSecret, "cid:a:exp")   — made by the STEARSafe server, checked by the module.
// RESULT  sig = HMAC-SHA256(pairingSecret, "cid:r")       — made by the module, checked by the server.
// CHECKIN sig = HMAC-SHA256(pairingSecret, "hb:id:at:ign:bat:case:mov") — made by the module, checked by the server.
// The phone only carries messages; it cannot forge either one.
//
// Safety rules the module enforces in its own hardware logic, whatever a command says:
//   - "lock" only blocks the NEXT crank of the starter. It is refused while ignition is on or speed > 0.
//   - The starter-interrupt relay is wired normally-closed: if the module loses power, the vehicle starts.
//   - The module never touches fuel, spark, brakes, steering or a running engine.

export const GUARD_SERVICE = 'a5e70001-5afe-4a11-9c3e-000000000001';
export const GUARD_STATUS = 'a5e70002-5afe-4a11-9c3e-000000000001';
export const GUARD_COMMAND = 'a5e70003-5afe-4a11-9c3e-000000000001';
export const GUARD_RESULT = 'a5e70004-5afe-4a11-9c3e-000000000001';
export const GUARD_CHECKIN = 'a5e70005-5afe-4a11-9c3e-000000000001';

/** A signed module check-in, passed by the phone to POST /api/v1/guard/heartbeat unchanged. */
export interface GuardCheckIn {
  moduleId: string;
  atMs: number;
  ign: 0 | 1;
  bat: 0 | 1;
  case: 0 | 1;
  mov: 0 | 1;
  sig: string;
}

const bit = (x: unknown): 0 | 1 => (x === 1 ? 1 : 0);

export function parseCheckIn(text: string): GuardCheckIn | null {
  try {
    const o = JSON.parse(text);
    if (o?.v !== 1 || typeof o.id !== 'string' || !Number.isFinite(o.at) || typeof o.sig !== 'string') return null;
    return { moduleId: o.id, atMs: o.at, ign: bit(o.ign), bat: bit(o.bat), case: bit(o.case), mov: bit(o.mov), sig: o.sig };
  } catch {
    return null;
  }
}

export const encodeClock = (ms: number) => JSON.stringify({ v: 1, t: ms });

export interface GuardStatus {
  moduleId: string;
  ignitionOn: boolean;
  speedMph: number | null;
  locked: boolean;
}

export interface GuardResult {
  commandId: string;
  /** 'valet': the module unlocked and started its valet timer (it locks itself when time is up and the car is parked). */
  result: 'locked' | 'unlocked' | 'failed' | 'valet';
  signature: string;
}

export interface SignedCommand {
  commandId: string;
  /** 'valet25' = valet mode for 25 minutes. */
  action: 'lock' | 'unlock' | `valet${number}`;
  expiresAtMs: number;
  signature: string;
}

export function encodeCommand(c: SignedCommand): string {
  return JSON.stringify({ v: 1, cid: c.commandId, a: c.action, exp: c.expiresAtMs, sig: c.signature });
}

export function parseStatus(text: string): GuardStatus | null {
  try {
    const o = JSON.parse(text);
    if (o?.v !== 1 || typeof o.id !== 'string') return null;
    const mph = typeof o.mph === 'number' && Number.isFinite(o.mph) && o.mph >= 0 ? o.mph : null;
    return { moduleId: o.id, ignitionOn: o.ign === 1, speedMph: mph, locked: o.lock === 1 };
  } catch {
    return null;
  }
}

export function parseResult(text: string): GuardResult | null {
  try {
    const o = JSON.parse(text);
    if (o?.v !== 1 || typeof o.cid !== 'string' || !['locked', 'unlocked', 'failed', 'valet'].includes(o.r) || typeof o.sig !== 'string') return null;
    return { commandId: o.cid, result: o.r, signature: o.sig };
  } catch {
    return null;
  }
}

/** Ignition change → which location record to save: engine on = "start", engine off at 0 mph = "park". */
export function eventForTransition(prev: GuardStatus | null, next: GuardStatus): 'start' | 'park' | null {
  if (!prev) return next.ignitionOn ? 'start' : null;
  if (!prev.ignitionOn && next.ignitionOn) return 'start';
  if (prev.ignitionOn && !next.ignitionOn && (next.speedMph === null || next.speedMph === 0)) return 'park';
  return null;
}
