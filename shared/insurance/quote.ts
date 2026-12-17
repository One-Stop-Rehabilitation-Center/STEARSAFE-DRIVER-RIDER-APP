// STEARSafe Insurance: quote requests for vehicle owners, drivers/renters, home owners and renters.
// STEARSafe the app never sells or binds insurance. It passes a quote request, with the person's consent,
// to the licensed agency, which contacts them. The option stays off until the agency is licensed:
//   INSURANCE_AGENCY_NAME     e.g. "STEARSafe Insurance Agency LLC"
//   INSURANCE_AGENCY_LICENSE  the agency's Michigan System ID (DIFS)
//   INSURANCE_PRODUCER_NAME   the Designated Responsible Licensed Producer, e.g. "Jeanell Land"
//   INSURANCE_PRODUCER_NPN    optional National Producer Number
// No SSN, date of birth, driver's license number or bank details are collected here; the agency asks for
// what a carrier needs during the quote, under its own procedures.

export const INSURANCE_LINES = {
  vehicle_owner: { label: 'I own a vehicle I share or rent out', sub: 'Auto coverage that allows car sharing, or commercial auto for a fleet' },
  shared_driver: { label: 'I rent or share vehicles to drive', sub: 'Coverage for the car-sharing period' },
  rideshare_driver: { label: 'I drive for STEARSafe in my own car', sub: 'Rideshare coverage for my personal auto policy' },
  homeowner: { label: 'I own a home', sub: 'Homeowners insurance' },
  renter: { label: 'I rent my home', sub: 'Renters insurance' },
} as const;

export type InsuranceLine = keyof typeof INSURANCE_LINES;

export const CONSENT_VERSION = '2026-12-10';

export function consentText(agencyName: string): string {
  return (
    `I agree that ${agencyName}, a licensed Michigan insurance agency, may contact me by phone or email about the ` +
    `insurance I selected. This is a request for a quote, not a policy: no coverage starts until an insurer issues one. ` +
    `STEARSafe does not sell insurance and shares this request only with that agency.`
  );
}

export type AgencyConfig =
  | { enabled: false }
  | { enabled: true; agencyName: string; agencyLicense: string; producerName: string; producerNpn?: string };

export function agencyConfig(env: Record<string, string | undefined>): AgencyConfig {
  const agencyName = env.INSURANCE_AGENCY_NAME?.trim();
  const agencyLicense = env.INSURANCE_AGENCY_LICENSE?.trim();
  const producerName = env.INSURANCE_PRODUCER_NAME?.trim();
  if (!agencyName || !agencyLicense || !producerName) return { enabled: false };
  const producerNpn = env.INSURANCE_PRODUCER_NPN?.trim() || undefined;
  return { enabled: true, agencyName, agencyLicense, producerName, producerNpn };
}

export type QuoteRequest = {
  lines: InsuranceLine[];
  name: string;
  contact: { method: 'phone' | 'email'; value: string };
  zip: string;
  bestTime?: 'morning' | 'afternoon' | 'evening';
  vehicles?: number; // owners only, rough count
  consent: { accepted: true; version: string };
};

const MI_ZIP = /^4[89]\d{3}$/; // Michigan ZIP codes run 48001–49971

export function validateQuoteRequest(body: unknown): { ok: true; value: QuoteRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Missing request.' };
  const b = body as Record<string, unknown>;
  const lines = Array.isArray(b.lines) ? [...new Set(b.lines.map(String))] : [];
  if (!lines.length) return { ok: false, error: 'Choose at least one kind of insurance.' };
  if (lines.some((l) => !(l in INSURANCE_LINES))) return { ok: false, error: 'Unknown kind of insurance.' };
  const name = String(b.name ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) return { ok: false, error: 'Enter your name.' };
  const c = (b.contact ?? {}) as Record<string, unknown>;
  const method = c.method === 'email' ? 'email' : c.method === 'phone' ? 'phone' : null;
  if (!method) return { ok: false, error: 'Choose phone or email.' };
  let value = String(c.value ?? '').trim();
  if (method === 'phone') {
    const digits = value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
    if (!/^\d{10}$/.test(digits)) return { ok: false, error: 'Enter a 10-digit phone number.' };
    value = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  } else if (!/^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(value)) return { ok: false, error: 'Enter a valid email address.' };
  const zip = String(b.zip ?? '').trim();
  if (!MI_ZIP.test(zip)) return { ok: false, error: 'STEARSafe Insurance serves Michigan. Enter a Michigan ZIP code.' };
  const bestTime = ['morning', 'afternoon', 'evening'].includes(String(b.bestTime)) ? (b.bestTime as QuoteRequest['bestTime']) : undefined;
  const vehiclesRaw = Number(b.vehicles);
  const vehicles = lines.includes('vehicle_owner') && Number.isInteger(vehiclesRaw) && vehiclesRaw > 0 && vehiclesRaw <= 500 ? vehiclesRaw : undefined;
  const consent = (b.consent ?? {}) as Record<string, unknown>;
  if (consent.accepted !== true || consent.version !== CONSENT_VERSION) return { ok: false, error: 'Please agree to be contacted about your quote.' };
  return { ok: true, value: { lines: lines as InsuranceLine[], name, contact: { method, value }, zip, bestTime, vehicles, consent: { accepted: true, version: CONSENT_VERSION } } };
}

/** Limit: at most `max` requests from one account in 24 hours. */
export function underDailyLimit(previousAtMs: number[], nowMs: number, max = 3): boolean {
  return previousAtMs.filter((t) => nowMs - t < 24 * 3600 * 1000).length < max;
}
