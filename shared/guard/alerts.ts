// Vehicle Guard urgent alerts: who is told, when, and what the message says.
// Kept free of Firebase so it can be tested on its own (tests/vehicleAlerts.test.ts).
//
// Jeanell Land's rules:
//   - When the Guard module is removed, tampered with, or the car moves with the engine off (a tow, a lift
//     onto a flatbed, or a thief), everyone on the vehicle's alert list is told at once: owner, co-owners,
//     group admins, proxies and drivers.
//   - The lender is told when the vehicle is CONFIRMED stolen (the owner reports it, or a police report
//     number is entered), and again when it is recovered. Not for a plain unplug: that could be a mechanic.
//   - Lender privacy: no location while the loan is current. Location only (a) during a confirmed theft,
//     if the owner agreed in the financing contract, or (b) at 60+ days late or with a repossession order.
//   - Never call a move "illegal". A police tow or a lawful repossession looks the same to the car.

export type AlertKind =
  | 'module_unplugged' // module lost vehicle power (its backup battery sent a last message)
  | 'case_opened' // module cover opened
  | 'module_silent' // cellular module stopped checking in
  | 'module_missing' // the driver's phone sees the car being driven, but no Guard module answers
  | 'moved_engine_off' // car moving with the engine off: tow, flatbed, or theft
  | 'module_back' // module checking in normally again
  | 'stolen_reported' // confirmed theft (owner report)
  | 'recovered' // theft report closed
  | 'loan_status' // the lender changed the loan status (owner is always told)
  | 'safety_hold' // driver failed the safety check: the car won't restart once parked
  | 'contact_driving' // a trusted contact is driving the car home for them
  | 'parked_safe'; // the contact parked it; the car is locked again

export type ContactRole = 'co_owner' | 'admin' | 'proxy' | 'driver';
export const CONTACT_ROLES: ContactRole[] = ['co_owner', 'admin', 'proxy', 'driver'];
export const ROLE_LABEL: Record<ContactRole, string> = {
  co_owner: 'Co-owner',
  admin: 'Fleet or family admin',
  proxy: 'Proxy (trusted person)',
  driver: 'Driver',
};

export type LoanStatus = 'current' | 'late_60' | 'repo_order';
export const LOAN_STATUSES: LoanStatus[] = ['current', 'late_60', 'repo_order'];

export const ALERT_RULES = {
  heartbeatEveryMin: 5, // cellular module checks in this often
  silentAfterMin: 15, // three missed check-ins → "module silent"
  quietRepeatMin: 30, // the same alert for the same vehicle is not repeated within this window
  movedMinMeters: 150, // engine off but this far from where it was parked → "moving with the engine off"
  maxContacts: 10, // people on one vehicle's alert list (besides the owner)
  inviteDays: 14,
} as const;

export const URGENT: Record<AlertKind, boolean> = {
  module_unplugged: true,
  case_opened: true,
  module_silent: true,
  module_missing: true,
  moved_engine_off: true,
  stolen_reported: true,
  module_back: false,
  recovered: false,
  loan_status: false,
  safety_hold: true,
  contact_driving: true, // family wants to know right away: texted too
  parked_safe: true,
};

/** Kinds the lender receives (confirmed theft only). */
export function lenderGetsAlert(kind: AlertKind): boolean {
  return kind === 'stolen_reported' || kind === 'recovered';
}

/** May this lender see the vehicle's location right now? */
export function lenderSeesLocation(
  grant: { theftLocationConsent?: boolean; loanStatus?: LoanStatus | null },
  vehicle: { stolen?: boolean }
): { ok: boolean; why: string } {
  if (grant.loanStatus === 'late_60' || grant.loanStatus === 'repo_order') {
    return { ok: true, why: grant.loanStatus === 'repo_order' ? 'repossession order on file' : '60+ days late' };
  }
  if (vehicle.stolen && grant.theftLocationConsent) return { ok: true, why: 'reported stolen; owner agreed in the financing contract' };
  if (vehicle.stolen) return { ok: false, why: 'The vehicle is reported stolen, but the owner has not agreed to share its location with you during a theft. Police have it.' };
  return { ok: false, why: 'Location is private while the loan is current. It opens only at 60+ days late, with a repossession order, or during a confirmed theft if the owner agreed.' };
}

export interface ModuleFlags {
  ignitionOn: boolean;
  onBackupPower: boolean; // vehicle power lost; running on the module's backup battery
  caseOpen: boolean;
  movingEngineOff: boolean; // accelerometer: motion or tilt while ignition is off
}

/** Which alerts a new module status raises, compared with the last one. */
export function alertsFromFlags(prev: Partial<ModuleFlags> | null | undefined, next: ModuleFlags): AlertKind[] {
  const out: AlertKind[] = [];
  if (next.onBackupPower && !prev?.onBackupPower) out.push('module_unplugged');
  if (next.caseOpen && !prev?.caseOpen) out.push('case_opened');
  if (next.movingEngineOff && !next.ignitionOn && !prev?.movingEngineOff) out.push('moved_engine_off');
  return out;
}

/** Distance in meters between two points. */
export function metersBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Engine off, yet the car is now far from where it was parked. */
export function movedWhileParked(parked: { lat: number; lng: number } | null | undefined, now: { lat: number; lng: number } | null | undefined, ignitionOn: boolean): boolean {
  if (ignitionOn || !parked || !now) return false;
  return metersBetween(parked, now) >= ALERT_RULES.movedMinMeters;
}

/** Has a cellular module missed its check-ins? */
export function heartbeatOverdue(lastHeartbeatMs: number | null | undefined, nowMs: number): boolean {
  if (!lastHeartbeatMs) return false; // never checked in: nothing to compare against yet
  return nowMs - lastHeartbeatMs >= ALERT_RULES.silentAfterMin * 60_000;
}

/** Skip an alert we already sent for this vehicle in the last 30 minutes. */
export function quietRepeat(lastSentAtMs: number | null | undefined, nowMs: number): boolean {
  return !!lastSentAtMs && nowMs - lastSentAtMs < ALERT_RULES.quietRepeatMin * 60_000;
}

/** Module check-in signature: HMAC-SHA256(pairing secret, "hb:moduleId:atMs:ign:bat:case:mov"). */
export function heartbeatPayload(moduleId: string, atMs: number, f: ModuleFlags): string {
  return `hb:${moduleId}:${atMs}:${+f.ignitionOn}:${+f.onBackupPower}:${+f.caseOpen}:${+f.movingEngineOff}`;
}

export interface AlertText {
  title: string;
  body: string; // email / push
  sms: string; // one or two segments
}

/** The message for one alert. `mapUrl` is included only for people allowed to see the location. */
export function alertText(
  kind: AlertKind,
  vehicleName: string,
  ctx: { mapUrl?: string | null; policeReport?: string | null; loanStatus?: LoanStatus; forLender?: boolean; who?: string | null } = {}
): AlertText {
  const map = ctx.mapUrl ? ` Last location: ${ctx.mapUrl}` : '';
  const urgent = 'URGENT STEARSafe alert';
  switch (kind) {
    case 'module_unplugged':
      return {
        title: `${urgent}: Guard module unplugged on ${vehicleName}`,
        body: `The Guard module on ${vehicleName} just lost vehicle power. Someone may have removed it. If no one you know is working on the car, check on it now and call police if it is being stolen. Do not confront anyone.${map}`,
        sms: `${urgent}: Guard module on ${vehicleName} was unplugged. Check on the car now. Call police if it's being stolen; don't confront anyone.${map}`,
      };
    case 'case_opened':
      return {
        title: `${urgent}: Guard module opened on ${vehicleName}`,
        body: `The cover of the Guard module on ${vehicleName} was opened. If this wasn't your installer or mechanic, check on the car now.${map}`,
        sms: `${urgent}: Guard module cover opened on ${vehicleName}. If not your installer, check the car now.${map}`,
      };
    case 'module_silent':
      return {
        title: `${urgent}: ${vehicleName} stopped checking in`,
        body: `The Guard module on ${vehicleName} has not checked in for ${ALERT_RULES.silentAfterMin} minutes. It may have been unplugged, or the car may be somewhere without cell signal.${map}`,
        sms: `${urgent}: ${vehicleName}'s Guard module stopped checking in ${ALERT_RULES.silentAfterMin} min ago. It may be unplugged.${map}`,
      };
    case 'module_missing':
      return {
        title: `${urgent}: ${vehicleName} driven without its Guard module`,
        body: `${vehicleName} is being driven, but its Guard module did not answer the driver's phone. The module may have been removed.${map}`,
        sms: `${urgent}: ${vehicleName} is being driven without its Guard module answering. It may have been removed.${map}`,
      };
    case 'moved_engine_off':
      return {
        title: `${urgent}: ${vehicleName} is moving with the engine off`,
        body: `${vehicleName} is moving with the engine off. It may be getting towed, repossessed or stolen. If you didn't expect this, call the police non-emergency line to ask whether it was towed, or 911 if it is being stolen. Do not confront the driver. In Michigan, act quickly: towed cars have short deadlines to reclaim.${map}`,
        sms: `${urgent}: ${vehicleName} is moving with the engine off (tow, repo or theft). Unexpected? Call police non-emergency, or 911 if stolen. Don't confront anyone.${map}`,
      };
    case 'module_back':
      return {
        title: `${vehicleName}: Guard module back online`,
        body: `The Guard module on ${vehicleName} is checking in normally again.`,
        sms: `STEARSafe: ${vehicleName}'s Guard module is back online.`,
      };
    case 'stolen_reported': {
      const report = ctx.policeReport ? ` Police report: ${ctx.policeReport}.` : '';
      return {
        title: `${urgent}: ${vehicleName} reported stolen`,
        body: ctx.forLender
          ? `The owner of ${vehicleName} reported it stolen.${report} ${ctx.mapUrl ? 'The owner agreed to share its location during a theft.' : 'Its location is shared with the owner and police only.'}${map} You'll be told when it is recovered.`
          : `${vehicleName} was reported stolen.${report} Police you've added can see its location. Call 911 if anyone is in danger.${map}`,
        sms: `${urgent}: ${vehicleName} reported stolen.${report}${map}`,
      };
    }
    case 'recovered':
      return {
        title: `${vehicleName} recovered`,
        body: `The stolen report for ${vehicleName} was closed: it has been recovered.${ctx.forLender ? ' Location sharing for the theft has ended.' : ''}`,
        sms: `STEARSafe: ${vehicleName} recovered. Stolen report closed.`,
      };
    case 'safety_hold':
      return {
        title: `${urgent}: safety hold on ${vehicleName}`,
        body: `The driver of ${vehicleName} did not pass STEARSafe's safety check. The car keeps running safely until it is parked, then it will not restart for them. They can choose a trusted contact to drive it, a STEARSafe ride, or 911. You may want to call them.${map}`,
        sms: `${urgent}: driver of ${vehicleName} failed the safety check. Car won't restart once parked. You may want to call them or offer to drive it home.${map}`,
      };
    case 'contact_driving':
      return {
        title: `${vehicleName}: ${ctx.who ?? 'a trusted contact'} is driving it home`,
        body: `${ctx.who ?? 'A trusted contact'} confirmed they are at ${vehicleName}, sober and licensed, and is driving it home. The car will lock again when they park.`,
        sms: `STEARSafe: ${ctx.who ?? 'a trusted contact'} is driving ${vehicleName} home.`,
      };
    case 'parked_safe':
      return {
        title: `${vehicleName} is parked and locked`,
        body: `${ctx.who ?? 'The contact'} parked ${vehicleName}. It is locked again until the driver rests and passes a safety check.${map}`,
        sms: `STEARSafe: ${vehicleName} parked safely and locked.${map}`,
      };
    case 'loan_status': {
      const s = ctx.loanStatus ?? 'current';
      const what =
        s === 'current' ? 'marked your loan current. Location sharing with them is off.'
        : s === 'late_60' ? 'marked your loan 60+ days late. They can now see the vehicle’s location. Contact your lender to resolve it.'
        : 'recorded a repossession order. They can now see the vehicle’s location. Contact your lender or an attorney.';
      return { title: `${vehicleName}: lender update`, body: `Your lender ${what}`, sms: `STEARSafe: your lender ${what}` };
    }
  }
}

/** Checks a contact the owner adds to a vehicle's alert list. */
export function cleanContact(body: any): { name: string; role: ContactRole; phone: string | null; email: string | null } | { error: string } {
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 60) : '';
  const role = CONTACT_ROLES.includes(body?.role) ? (body.role as ContactRole) : null;
  const phone = normalizeUsPhone(body?.phone);
  const emailRaw = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailRaw) ? emailRaw : null;
  if (!name) return { error: 'Enter their name.' };
  if (!role) return { error: 'Choose their role.' };
  if (body?.phone && !phone) return { error: 'Enter a 10-digit US mobile number.' };
  if (body?.email && !email) return { error: 'Enter a valid email address.' };
  if (!phone && !email) return { error: 'Enter a mobile number, an email, or both.' };
  return { name, role, phone, email };
}

/** US numbers only for now, as +1XXXXXXXXXX. */
export function normalizeUsPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? `+1${d}` : null;
}

/** "+13135550123" → "(313) •••-0123" for screens. */
export const maskPhone = (p: string | null) => (p ? `(${p.slice(2, 5)}) •••-${p.slice(-4)}` : null);
export const maskEmail = (e: string | null) => (e ? e.replace(/^(.).*(@.*)$/, '$1•••$2') : null);
