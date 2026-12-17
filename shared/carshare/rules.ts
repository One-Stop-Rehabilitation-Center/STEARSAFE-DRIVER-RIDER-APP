// STEARSafe Vehicle Sharing: owners list cars, vans or trucks; verified STEARSafe drivers rent them by the week.
// Restored from the earlier "Vehicle Rental Exchange" (old model: $350 a week), rebuilt on real data and on
// Michigan's Peer-to-Peer Car Sharing Program Act, 2024 PA 223 (MCL 257.2201 and following), in force Oct 17, 2025.
// This is not legal advice; have a Michigan attorney review the agreement before launch.

/** STEARSafe's booking fee, taken from the owner's side of each rental. Set your own. */
export const CARSHARE_FEE_PERCENT = 15;
export const MIN_WEEKLY_CENTS = 10_000; // $100
export const MAX_WEEKLY_CENTS = 200_000; // $2,000
export const MAX_WEEKS = 8;
export const RECALL_CHECK_MAX_AGE_MS = 7 * 24 * 3600_000;
export const CARSHARE_CONSENT_VERSION = '2026-12-10';

export function bookingMoney(weeklyCents: number, weeks: number): { totalCents: number; feeCents: number; ownerCents: number } {
  const totalCents = weeklyCents * weeks;
  const feeCents = Math.round((totalCents * CARSHARE_FEE_PERCENT) / 100);
  return { totalCents, feeCents, ownerCents: totalCents - feeCents };
}

/** MCL 257.2251: what every car sharing program agreement must disclose to the owner and the driver. */
export function carShareDisclosures(o: { supportPhone: string; weeklyCents?: number; programPolicy?: string | null }): string[] {
  const rate = o.weeklyCents ? `$${(o.weeklyCents / 100).toFixed(2)} a week` : 'the weekly rate shown on the listing';
  return [
    'STEARSafe may seek indemnification from the owner or the driver for economic loss STEARSafe suffers because of a breach of this agreement.',
    'The owner’s and the driver’s own auto insurance will not defend or pay claims that STEARSafe makes against them.',
    'The insurance arranged for this rental covers only the car sharing period. After the vehicle is returned (the car sharing termination time), neither the owner nor the driver is covered by it.',
    `Price: ${rate}, plus no other fees. STEARSafe’s ${CARSHARE_FEE_PERCENT}% booking fee is taken from the owner’s share. No insurance or protection package is sold with the rental.`,
    'The owner’s auto insurance may not cover the vehicle while it is shared and may exclude claims that come from sharing it.',
    'Depending on its terms, the owner’s or the driver’s existing auto policy might already provide the coverage required for car sharing.',
    `Emergency, roadside help and customer service: ${o.supportPhone} (24 hours).`,
    o.programPolicy
      ? `Coverage during the rental: ${o.programPolicy}. The driver does not need a personal policy as primary coverage to book.`
      : 'To book, the driver must show a personal auto policy that covers this vehicle during the rental as primary coverage, at Michigan’s required limits.',
    'Driving a shared vehicle in Michigan for more than 30 days may require you to keep security for no-fault benefits under sections 3101 to 3179 of the Insurance Code (MCL 500.3101 to 500.3179). Not keeping it may carry penalties.',
  ];
}

/** MCL 257.2242: notice to an owner whose vehicle has a lien. */
export const LIEN_NOTICE =
  'If this vehicle has a lien (a loan or lease), sharing it, including using it without comprehensive and collision coverage, may break your contract with the lienholder.';

/** MCL 257.2254: recall rules the owner agrees to. */
export const RECALL_RULES = [
  'You may not list a vehicle with an open safety recall until it is repaired.',
  'If you learn of a recall while the vehicle is listed, pause the listing until it is repaired.',
  'If you learn of a recall while a driver has the vehicle, tell STEARSafe right away so the repair can be arranged.',
];

export interface ListingInput {
  vehicleId: string;
  weeklyCents: number;
  area: string;
  notes: string;
  insurer: string;
  policyAllowsSharing: boolean;
  hasLien: boolean;
  recallsRepaired: boolean;
}

const cleanText = (v: unknown, max: number) =>
  typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '';

export function validateListing(raw: unknown): ListingInput | { error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const vehicleId = cleanText(b.vehicleId, 60);
  if (!vehicleId) return { error: 'Choose one of your vehicles.' };
  const weeklyCents = Math.round(Number(b.weeklyCents));
  if (!Number.isFinite(weeklyCents) || weeklyCents < MIN_WEEKLY_CENTS || weeklyCents > MAX_WEEKLY_CENTS) {
    return { error: 'Set a weekly price between $100 and $2,000.' };
  }
  const area = cleanText(b.area, 80);
  if (area.length < 3) return { error: 'Say where the driver picks the vehicle up (for example, “Midtown Detroit”).' };
  const insurer = cleanText(b.insurer, 80);
  if (b.policyAllowsSharing !== true || insurer.length < 2) {
    return { error: 'Confirm your auto insurer and that your policy allows car sharing during rentals.' };
  }
  return {
    vehicleId,
    weeklyCents,
    area,
    notes: cleanText(b.notes, 300),
    insurer,
    policyAllowsSharing: true,
    hasLien: b.hasLien === true,
    recallsRepaired: b.recallsRepaired === true,
  };
}

/** A listing can go live only after a fresh recall check shows no open recalls, or the owner confirms all were repaired. */
export function recallGate(check: { atMs: number; count: number } | null | undefined, repaired: boolean, nowMs = Date.now()): string | null {
  if (!check || nowMs - check.atMs > RECALL_CHECK_MAX_AGE_MS) return 'Run the safety recall check first.';
  if (check.count > 0 && !repaired) return 'This vehicle has safety recalls. Confirm every one has been repaired before listing it.';
  return null;
}

export interface BookingInput {
  listingId: string;
  weeks: number;
  startMs: number;
  licenseNumber: string;
  licenseState: string;
  address: string;
  personalPolicy: string;
}

const US_STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');

/** MCL 257.2252: the program must keep the driver's name, address, license number and where it was issued. */
export function validateBooking(raw: unknown, needsPersonalPolicy: boolean, nowMs = Date.now()): BookingInput | { error: string } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const listingId = cleanText(b.listingId, 60);
  if (!listingId) return { error: 'Choose a vehicle.' };
  const weeks = Math.round(Number(b.weeks));
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > MAX_WEEKS) return { error: `Rent for 1 to ${MAX_WEEKS} weeks.` };
  const startMs = Number(b.startMs);
  if (!Number.isFinite(startMs) || startMs < nowMs - 3600_000 || startMs > nowMs + 60 * 24 * 3600_000) {
    return { error: 'Choose a start date in the next 60 days.' };
  }
  const licenseNumber = cleanText(b.licenseNumber, 20).toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (licenseNumber.length < 5) return { error: 'Enter your driver license number.' };
  const licenseState = cleanText(b.licenseState, 2).toUpperCase();
  if (!US_STATES.includes(licenseState)) return { error: 'Choose the state that issued your license.' };
  const address = cleanText(b.address, 160);
  if (address.length < 8) return { error: 'Enter your home address.' };
  const personalPolicy = cleanText(b.personalPolicy, 80);
  if (needsPersonalPolicy && personalPolicy.length < 4) {
    return { error: 'Enter your auto insurer and policy number. Your policy must cover this vehicle during the rental.' };
  }
  return { listingId, weeks, startMs, licenseNumber, licenseState, address, personalPolicy };
}

/** Booking states, in order. */
export type BookingStatus = 'requested' | 'awaiting_payment' | 'active' | 'returned' | 'declined' | 'cancelled';

/** Reads NHTSA's recall list for a make, model and year (api.nhtsa.gov/recalls/recallsByVehicle). */
export function parseRecalls(json: unknown): { campaign: string; component: string; summary: string }[] {
  const results = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  return results
    .map((r) => r as Record<string, unknown>)
    .map((r) => ({
      campaign: cleanText(r.NHTSACampaignNumber, 20),
      component: cleanText(r.Component, 120),
      summary: cleanText(r.Summary, 400),
    }))
    .filter((r) => r.campaign);
}
