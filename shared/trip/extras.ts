import { PURPOSE_LABEL, cleanPurpose } from './purpose.ts';
// Trip extras restored from the earlier STEARSafe builds, rebuilt on real data:
//   - trip messages between rider and driver (presets work hands-free),
//   - rating and tipping the driver after the trip (tips are 100% the driver's and flow into Schedule C),
//   - the Michigan electronic receipt (MCL 257.2135: origin, destination, time, distance, itemized fee),
//   - the driver's photo shown to the rider (MCL 257.2133),
//   - proof of delivery for medical courier and freight jobs.
// Pure functions only, so the server, the app and the tests share them.

export const MESSAGE_STATUSES = ['accepted', 'arrived', 'in_progress'];
export const MAX_MESSAGE_CHARS = 200;
export const MAX_MESSAGES_KEPT = 40;

export const RIDER_PRESETS = ['I’m on my way out.', 'I’m at the pickup spot.', 'Please wait 2 minutes.', 'I’m wearing a red coat.', 'Where are you?'];
export const DRIVER_PRESETS = ['I’m here.', 'Running 2 minutes late.', 'Traffic is heavy, on my way.', 'I’m at the main entrance.', 'I can’t find you, please call or text.'];

export interface TripMessage {
  from: 'rider' | 'driver';
  text: string;
  atMs: number;
  /** Writer's language, and the text translated for the other person (when their languages differ). */
  lang?: string;
  translated?: { lang: string; text: string };
}

/** Trims, removes control characters and phone numbers/links (keeps contact inside the app). */
export function cleanMessage(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let t = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  t = t.replace(/https?:\/\/\S+/gi, '[link removed]');
  t = t.replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, '[number removed]');
  return t.slice(0, MAX_MESSAGE_CHARS);
}

/** While driving (hands-free), a driver may send only the preset messages. */
export function driverMayType(handsFreeOn: boolean): boolean {
  return !handsFreeOn;
}

export function appendMessage(list: TripMessage[] | undefined, m: TripMessage): TripMessage[] {
  return [...(list || []), m].slice(-MAX_MESSAGES_KEPT);
}

// ---------- Rating and tip ----------

export const COMPLIMENTS = ['Safe driving', 'Friendly', 'On time', 'Clean car', 'Great conversation', 'Helped with bags'];
export const TIP_CHOICES_CENTS = [200, 500, 1000];
export const TIP_MIN_CENTS = 100;
export const TIP_MAX_CENTS = 20000;
export const TIP_WINDOW_MS = 30 * 24 * 3600_000;
export const RATE_WINDOW_MS = 30 * 24 * 3600_000;

export interface RatingInput {
  stars: number;
  compliments: string[];
  comment: string;
  safetyIssue: boolean;
}

export function validateRating(raw: unknown): RatingInput | { error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const stars = Number(b.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: 'Choose 1 to 5 stars.' };
  const compliments = Array.isArray(b.compliments) ? b.compliments.filter((c): c is string => typeof c === 'string' && COMPLIMENTS.includes(c)) : [];
  const comment = (cleanMessage(b.comment) ?? '').slice(0, 500);
  return { stars, compliments: [...new Set(compliments)], comment, safetyIssue: b.safetyIssue === true };
}

/** A low rating or a flagged safety issue goes to the safety team for review. */
export function needsSafetyReview(r: RatingInput): boolean {
  return r.safetyIssue || r.stars <= 2;
}

export function validateTip(raw: unknown): number | { error: string } {
  const cents = Math.round(Number(raw));
  if (!Number.isFinite(cents) || cents < TIP_MIN_CENTS) return { error: 'The smallest tip is $1.00.' };
  if (cents > TIP_MAX_CENTS) return { error: 'The largest tip is $200.00.' };
  return cents;
}

export function averageRating(sum: number | undefined, count: number | undefined): number | null {
  if (!count) return null;
  return Math.round(((sum || 0) / count) * 10) / 10;
}

// ---------- Michigan electronic receipt (MCL 257.2135) ----------

export interface ReceiptJob {
  id: string;
  type: string;
  pickup: { label: string };
  dropoff: { label: string };
  miles: number;
  minutes: number;
  fareCents: number;
  /** Parts of fareCents that are not the ride fare itself (set on jobs from v2.9.9 / v2.10). */
  seatFeeCents?: number;
  insuranceCents?: number;
  petFeeCents?: number;
  /** STEARSafe booking fee (from v2.17). */
  bookingFeeCents?: number;
  /** The rider's insurance share that the driver chose to pay (refunded to the rider). */
  coveredByDriverCents?: number;
  /** Community discount taken off the fare. */
  discountCents?: number;
  /** Partly refunded already (split fare shares, shared-ride discount). */
  refundedCents?: number;
  paymentStatus: string;
  in_progressAtMs?: number;
  completedAtMs?: number;
  tripMiles?: number;
  milesMeasured?: boolean;
  tipCents?: number;
  driverName?: string;
  driverVehicle?: string;
  driverPlate?: string;
  purpose?: string;
}

export interface Rate {
  label: string;
  baseCents: number;
  perMileCents: number;
  perMinuteCents: number;
  minimumCents: number;
}

export interface Receipt {
  number: string;
  service: string;
  from: string;
  to: string;
  startedAtMs: number | null;
  endedAtMs: number | null;
  minutes: number;
  miles: number;
  milesNote: string;
  lines: { label: string; cents: number }[];
  totalCents: number;
  driver: string;
  purpose: string;
}

/** The fare is fixed at booking; the itemization shows how that fare was built. */
export function buildReceipt(job: ReceiptJob, rate: Rate): Receipt {
  const actualMin =
    job.in_progressAtMs && job.completedAtMs && job.completedAtMs > job.in_progressAtMs
      ? Math.round((job.completedAtMs - job.in_progressAtMs) / 60000)
      : job.minutes;
  const measured = job.milesMeasured === true && typeof job.tripMiles === 'number' && job.tripMiles > 0;
  const miles = Math.round((measured ? job.tripMiles! : job.miles) * 10) / 10;
  const base = rate.baseCents;
  const dist = Math.round(job.miles * rate.perMileCents);
  const time = Math.round(job.minutes * rate.perMinuteCents);
  const lines: { label: string; cents: number }[] = [{ label: 'Base fare', cents: base }];
  if (dist) lines.push({ label: `Distance (${job.miles} mi × $${(rate.perMileCents / 100).toFixed(2)})`, cents: dist });
  if (time) lines.push({ label: `Time (${job.minutes} min × $${(rate.perMinuteCents / 100).toFixed(2)})`, cents: time });
  const built = base + dist + time;
  const fareOnly = job.fareCents - (job.seatFeeCents ?? 0) - (job.insuranceCents ?? 0) - (job.petFeeCents ?? 0) - (job.bookingFeeCents ?? 0) + (job.discountCents ?? 0);
  if (fareOnly > built) lines.push({ label: `Minimum fare adjustment (${rate.label} minimum $${(rate.minimumCents / 100).toFixed(2)})`, cents: fareOnly - built });
  else if (fareOnly < built) lines.push({ label: 'Rounding', cents: fareOnly - built });
  if (job.discountCents) lines.push({ label: 'Community discount', cents: -job.discountCents });
  if (job.seatFeeCents) lines.push({ label: 'Car seats from your driver', cents: job.seatFeeCents });
  if (job.petFeeCents) lines.push({ label: 'Pet', cents: job.petFeeCents });
  if (job.bookingFeeCents) lines.push({ label: 'Booking fee (pays for STEARSafe safety checks)', cents: job.bookingFeeCents });
  if (job.insuranceCents) lines.push({ label: 'Trip insurance, your share (covers you while on board)', cents: job.insuranceCents });
  const covered = job.coveredByDriverCents ?? 0;
  if (covered && job.paymentStatus !== 'refunded') lines.push({ label: 'Trip insurance paid by your driver (refunded to your card)', cents: -covered });
  if (job.tipCents) lines.push({ label: 'Tip (100% to your driver)', cents: job.tipCents });
  if (job.paymentStatus === 'refunded') lines.push({ label: 'Refund', cents: -job.fareCents });
  else if ((job.refundedCents ?? 0) - covered > 0) lines.push({ label: 'Refunded to your card (split fare / shared ride)', cents: -((job.refundedCents ?? 0) - covered) });
  const totalCents = lines.reduce((s, l) => s + l.cents, 0);
  return {
    number: job.id.slice(-8).toUpperCase(),
    service: rate.label,
    from: job.pickup.label,
    to: job.dropoff.label,
    startedAtMs: job.in_progressAtMs ?? null,
    endedAtMs: job.completedAtMs ?? null,
    minutes: actualMin,
    miles,
    milesNote: measured ? 'measured by GPS' : 'route estimate',
    lines,
    totalCents,
    driver: [job.driverName, job.driverVehicle, job.driverPlate].filter(Boolean).join(' · '),
    purpose: PURPOSE_LABEL[cleanPurpose(job.purpose)],
  };
}

export function receiptText(r: Receipt): string {
  const usd = (c: number) => `${c < 0 ? '-' : ''}$${(Math.abs(c) / 100).toFixed(2)}`;
  const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString('en-US', { timeZone: 'America/Detroit' }) : '—');
  return [
    `STEARSafe receipt #${r.number}`,
    `${r.service} · ${r.purpose} trip`,
    `From: ${r.from}`,
    `To: ${r.to}`,
    `Started: ${when(r.startedAtMs)}`,
    `Ended: ${when(r.endedAtMs)}`,
    `Time: ${r.minutes} min · Distance: ${r.miles} mi (${r.milesNote})`,
    ...r.lines.map((l) => `${l.label}: ${usd(l.cents)}`),
    `Total: ${usd(r.totalCents)}`,
    r.driver ? `Driver: ${r.driver}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// ---------- Driver photo (MCL 257.2133) ----------

export const PHOTO_MAX_BYTES = 120_000;

/** Accepts only a small JPEG data URL (the app shrinks the picture to 320 px first). */
export function validatePhoto(raw: unknown): string | { error: string } {
  if (typeof raw !== 'string' || !raw.startsWith('data:image/jpeg;base64,')) return { error: 'Please choose a JPEG photo.' };
  const b64 = raw.slice('data:image/jpeg;base64,'.length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { error: 'That photo could not be read.' };
  const bytes = Math.floor((b64.length * 3) / 4);
  if (bytes > PHOTO_MAX_BYTES) return { error: 'That photo is too large. Please try again.' };
  if (!b64.startsWith('/9j/')) return { error: 'That photo could not be read.' }; // JPEG files start with FF D8 FF
  return raw;
}

// ---------- Proof of delivery ----------

export const DELIVERY_TYPES = ['medical_courier', 'freight'];

export function validateDelivery(type: string, raw: unknown): { receivedBy: string } | null | { error: string } {
  if (!DELIVERY_TYPES.includes(type)) return null;
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = cleanMessage(b.receivedBy);
  if (!name || name.length < 2) return { error: 'Enter the name of the person who received the delivery.' };
  return { receivedBy: name.slice(0, 80) };
}

// ---------- Ride accessibility options ----------

export const ACCESS_OPTIONS = [
  { key: 'serviceAnimal', label: 'Traveling with a service animal', driverNote: 'Service animal riding (drivers must accept service animals)' },
  { key: 'deafOrHoH', label: 'I’m deaf or hard of hearing', driverNote: 'Rider is deaf or hard of hearing: use trip messages, not calls' },
  { key: 'needsHelp', label: 'I need help getting in or out', driverNote: 'Rider needs help getting in or out of the car' },
  { key: 'walker', label: 'I use a walker, cane or folding wheelchair', driverNote: 'Rider has a walker, cane or folding wheelchair: leave trunk or back-seat room' },
] as const;

// ---- Report a problem after a trip (old build: issueReported / refund request) ----
export const REPORT_KINDS = [
  { key: 'lost_item', label: 'I left something in the car' },
  { key: 'safety', label: 'I felt unsafe' },
  { key: 'driving', label: 'Unsafe driving' },
  { key: 'charge', label: 'Wrong charge' },
  { key: 'other', label: 'Something else' },
] as const;
export type ReportKind = (typeof REPORT_KINDS)[number]['key'];
export const REPORT_WINDOW_MS = 30 * 24 * 3600_000;
/** A lost-item report reopens rider ⇄ driver messages for 72 hours so they can arrange a return. */
export const LOST_ITEM_MESSAGES_MS = 72 * 3600_000;

export function cleanReport(raw: unknown): { kind: ReportKind; note: string } | { error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const kind = REPORT_KINDS.find((k) => k.key === r.kind)?.key;
  if (!kind) return { error: 'Pick what happened.' };
  const note = String(r.note ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 500);
  if (note.length < 3) return { error: 'Tell us a little about it.' };
  return { kind, note };
}

/** Messages are allowed during the trip, or for 72 hours after a lost-item report. */
export function messagesOpen(job: { status: string; lostItemUntilMs?: number | null }, nowMs = Date.now()): boolean {
  return MESSAGE_STATUSES.includes(job.status) || (typeof job.lostItemUntilMs === 'number' && job.lostItemUntilMs > nowMs);
}
