// Vehicle Guard rules, kept free of Firebase so they can be tested on their own.
//
// The one rule that never bends (from Jeanell Land's original design, "0 MPH Stationary Safety Mode"):
// a starter lock is accepted only when the vehicle's latest record says the engine is off and it is stopped.
// A running or moving vehicle is never locked. A lock only stops the NEXT start.

import crypto from 'crypto';
import { lenderSeesLocation, type LoanStatus } from '../shared/guard/alerts.ts';

/** Server signature on a Guard module command: HMAC-SHA256(pairing secret, "commandId:action:expiresAtMs"). */
export function signCommand(secret: string, commandId: string, action: string, expiresAtMs: number): string {
  return crypto.createHmac('sha256', secret).update(`${commandId}:${action}:${expiresAtMs}`).digest('hex');
}

/** The module's signature on its reply: HMAC-SHA256(pairing secret, "commandId:result"). */
export function signResult(secret: string, commandId: string, result: string): string {
  return crypto.createHmac('sha256', secret).update(`${commandId}:${result}`).digest('hex');
}

export type VehicleEventType = 'start' | 'park';
export type PartyType = 'insurer' | 'lender' | 'city';

export const PARTY_TYPES: PartyType[] = ['insurer', 'lender', 'city'];

export interface LocationEvent {
  type: VehicleEventType;
  atMs: number;
  lat: number;
  lng: number;
  accuracyM: number | null;
  speedMph: number | null;
}

export interface GuardState {
  paired: boolean;
  tier: 'bt' | 'lte' | null;
}

/** Hours a lender must wait after the written lock notice (Nevada's 48-hour rule, the strictest we build for). */
export const LENDER_NOTICE_HOURS = 48;

const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/; // 17 characters, never I, O or Q

export function normalizeVin(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const vin = raw.toUpperCase().replace(/[\s-]/g, '');
  return VIN_RE.test(vin) ? vin : null;
}

/** Checks a start/park record sent by the owner's phone (or an LTE module). */
export function parseLocationEvent(body: any, nowMs = Date.now()): LocationEvent | { error: string } {
  const type = body?.type;
  if (type !== 'start' && type !== 'park') return { error: 'Event type must be "start" or "park".' };
  const lat = Number(body?.lat);
  const lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return { error: 'A valid GPS location is required.' };
  }
  const acc = Number(body?.accuracyM);
  const spd = body?.speedMph === undefined || body?.speedMph === null ? null : Number(body.speedMph);
  if (spd !== null && (!Number.isFinite(spd) || spd < 0 || spd > 200)) return { error: 'Speed is not valid.' };
  return {
    type,
    atMs: nowMs,
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    accuracyM: Number.isFinite(acc) && acc >= 0 ? Math.round(acc) : null,
    speedMph: spd === null ? null : Math.round(spd * 10) / 10,
  };
}

export type LockCheck = { ok: true } | { ok: false; code: 'no_module' | 'no_record' | 'running' | 'moving' | 'already_locked'; reason: string };

/** Can the starter be locked right now? Stationary-only, and only with a paired Guard module. */
export function canLock(guard: GuardState | undefined, last: LocationEvent | null | undefined, locked: boolean): LockCheck {
  if (!guard?.paired) {
    return { ok: false, code: 'no_module', reason: 'No Guard module is installed and paired with this vehicle, so it cannot be locked yet.' };
  }
  if (locked) return { ok: false, code: 'already_locked', reason: 'This vehicle is already locked.' };
  if (!last) return { ok: false, code: 'no_record', reason: 'There is no record of this vehicle being parked yet.' };
  if (last.type !== 'park') {
    return { ok: false, code: 'running', reason: 'The vehicle is running. Locking is only allowed after the engine is off (Stationary Safety Mode).' };
  }
  if (last.speedMph !== null && last.speedMph > 0) {
    return { ok: false, code: 'moving', reason: `The vehicle is moving (${last.speedMph} mph). Locking is only allowed at 0 mph.` };
  }
  return { ok: true };
}

/** A lender may lock only after a written notice at least 48 hours old, and only under a signed loan disclosure. */
export function lenderMayLock(grant: { allowLock?: boolean; disclosureOnFile?: boolean; lockNoticeAtMs?: number | null }, nowMs = Date.now()): { ok: true } | { ok: false; reason: string } {
  if (!grant.allowLock || !grant.disclosureOnFile) return { ok: false, reason: 'No signed loan disclosure allowing a starter lock is on file for this vehicle.' };
  if (!grant.lockNoticeAtMs) return { ok: false, reason: 'Send the owner the written lock notice first.' };
  const waitedH = (nowMs - grant.lockNoticeAtMs) / 3_600_000;
  if (waitedH < LENDER_NOTICE_HOURS) {
    return { ok: false, reason: `The owner must have ${LENDER_NOTICE_HOURS} hours' notice. ${Math.ceil(LENDER_NOTICE_HOURS - waitedH)} hours left.` };
  }
  return { ok: true };
}

/** What a partner may see, given the owner's grant. Owners always see everything. */
export function partnerView(
  party: PartyType,
  vehicle: { stolen?: boolean; startEvent?: LocationEvent | null; parkEvent?: LocationEvent | null; lastEvent?: LocationEvent | null; liveLoc?: { lat: number; lng: number; atMs: number } | null },
  grant: { scope?: string[]; theftLocationConsent?: boolean; loanStatus?: LoanStatus | null }
) {
  const scope = new Set(grant.scope ?? []);
  const full = () => ({ location: { live: vehicle.liveLoc ?? null, last: vehicle.lastEvent ?? null, lastStart: vehicle.startEvent ?? null, lastPark: vehicle.parkEvent ?? null }, note: '' });
  // City/police only see location while the owner has an open stolen report.
  if (party === 'city') return vehicle.stolen ? full() : { location: null, note: 'Location is shared with agencies only while the owner has an open stolen-vehicle report.' };
  // Lenders: never while the loan is current (Jeanell Land's lender privacy rule).
  if (party === 'lender') {
    const may = lenderSeesLocation(grant, vehicle);
    return may.ok ? { ...full(), note: `Shared because: ${may.why}.` } : { location: null, note: may.why };
  }
  if (!scope.has('location')) return { location: null, note: 'The owner has not shared location with you.' };
  return full();
}
