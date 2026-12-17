// STEARSafe Food Safety Hub: the rules behind the "STEARSafe Verified Vendor" badge, vendor fees and orders.
// Shared by the STEARSafe server (server/foodhub.ts) and the Food Safety Hub app (an identical copy lives in
// stearsafe-food-safety-hub/shared/rules.ts; tests check they match). No Firebase here.
//
// Jeanell Land's design: ice-cream and food trucks first, then restaurants and grocery stores. Vendors show a
// large QR placard; the public scans it to see the menu and stock, prepay, see when the truck arrives or where to
// pick up, and have STEARSafe deliver for people who don't drive. Vendors renew every year. Only compliant
// vendors get the badge, so families learn to look for "STEARSafe Verified Vendor".
// All prices are placeholders from Jeanell's proposal: change them here.

export type VendorKind = 'ice_cream_truck' | 'food_truck' | 'food_cart' | 'restaurant' | 'grocery';
export const VENDOR_KINDS: VendorKind[] = ['ice_cream_truck', 'food_truck', 'food_cart', 'restaurant', 'grocery'];
export const KIND_LABEL: Record<VendorKind, string> = {
  ice_cream_truck: 'Ice cream truck',
  food_truck: 'Food truck',
  food_cart: 'Food cart / stand',
  restaurant: 'Restaurant',
  grocery: 'Grocery store',
};
export const MOBILE_KINDS: VendorKind[] = ['ice_cream_truck', 'food_truck', 'food_cart'];

export const FEES = {
  annualCents: 19_900, // Verified Vendor badge, per year
  foundingAnnualCents: 9_900, // first year for founding vendors
  foundingUntilMs: Date.UTC(2027, 6, 1), // founding price ends June 30, 2027 (Detroit launch window)
  foundingMaxVendors: 100,
  extraDriverCents: 7_500, // per extra truck driver, per year
  pickupFeePct: 5, // platform fee on prepaid pickup orders (paid by the vendor out of the order)
  deliveryFeePct: 15, // platform fee on delivered orders (paid by the vendor out of the order)
  serviceFeeCents: 49, // small fee the customer pays per prepaid order
  expiringSoonDays: 30,
} as const;

/** What a vendor must have on file. Numbers and expiry dates only: STEARSafe never stores document images. */
export interface ComplianceItem {
  key: string;
  label: string;
  why: string;
  appliesTo: VendorKind[];
  needsNumber: boolean;
  needsExpiry: boolean;
  optional?: boolean;
}
export const COMPLIANCE: ComplianceItem[] = [
  { key: 'food_license', label: 'Food establishment license', why: 'Michigan Food Law: mobile food establishments and STFUs are licensed by MDARD or the local health department (Detroit Health Department in Detroit). Restaurants and groceries need a food establishment license.', appliesTo: VENDOR_KINDS, needsNumber: true, needsExpiry: true },
  { key: 'commissary', label: 'Commissary or base of operations agreement', why: 'Mobile food establishments must operate from a licensed commissary for water, waste and cleaning.', appliesTo: MOBILE_KINDS, needsNumber: false, needsExpiry: true },
  { key: 'food_safety_manager', label: 'Certified food safety manager', why: 'Michigan law (MCL 289.2129) requires a certified food safety manager for most food establishments.', appliesTo: VENDOR_KINDS, needsNumber: true, needsExpiry: true },
  { key: 'city_license', label: 'City business / vending license', why: 'Cities license vendors and set where trucks may park and sell (Detroit: Business License Center).', appliesTo: VENDOR_KINDS, needsNumber: true, needsExpiry: true },
  { key: 'auto_insurance', label: 'Commercial auto insurance', why: 'Required for vehicles used in business.', appliesTo: MOBILE_KINDS, needsNumber: true, needsExpiry: true },
  { key: 'liability_insurance', label: 'General liability insurance', why: 'Most cities and event organizers require it.', appliesTo: VENDOR_KINDS, needsNumber: true, needsExpiry: true },
  { key: 'fire_inspection', label: 'Fire safety inspection (propane / cooking equipment)', why: 'Required where the truck or cart uses propane or open-flame cooking.', appliesTo: MOBILE_KINDS, needsNumber: false, needsExpiry: true, optional: true },
  { key: 'driver_checks', label: 'Driver background checks', why: 'Every person who drives the truck passes a STEARSafe background check (same as STEARSafe drivers).', appliesTo: MOBILE_KINDS, needsNumber: false, needsExpiry: false },
];
export const itemsFor = (kind: VendorKind) => COMPLIANCE.filter((c) => c.appliesTo.includes(kind));

export interface OnFile {
  number?: string | null;
  expiresAtMs?: number | null;
  verifiedAtMs?: number | null; // STEARSafe staff confirmed it (with the issuer, or by seeing the document)
  notApplicable?: boolean; // optional items only (e.g. no propane on board)
}

export type BadgeState = 'verified' | 'expiring_soon' | 'lapsed' | 'pending' | 'unpaid';

/** Is this vendor a STEARSafe Verified Vendor right now? */
export function badgeFor(v: { kind: VendorKind; compliance: Record<string, OnFile>; paidThroughMs: number | null }, nowMs: number): { state: BadgeState; missing: string[]; expiring: string[] } {
  const missing: string[] = [];
  const expiring: string[] = [];
  let lapsed = false;
  for (const item of itemsFor(v.kind)) {
    const f = v.compliance[item.key];
    if (item.optional && f?.notApplicable) continue;
    if (!f || !f.verifiedAtMs || (item.needsNumber && !f.number) || (item.needsExpiry && !f.expiresAtMs)) {
      missing.push(item.label);
      continue;
    }
    if (item.needsExpiry && f.expiresAtMs! <= nowMs) { lapsed = true; missing.push(`${item.label} (expired)`); continue; }
    if (item.needsExpiry && f.expiresAtMs! - nowMs < FEES.expiringSoonDays * 86_400_000) expiring.push(item.label);
  }
  if (!v.paidThroughMs || v.paidThroughMs <= nowMs) return { state: v.paidThroughMs ? 'lapsed' : 'unpaid', missing, expiring };
  if (lapsed) return { state: 'lapsed', missing, expiring };
  if (missing.length) return { state: 'pending', missing, expiring };
  return { state: expiring.length ? 'expiring_soon' : 'verified', missing, expiring };
}
export const isVerified = (s: BadgeState) => s === 'verified' || s === 'expiring_soon';
export const BADGE_TEXT: Record<BadgeState, string> = {
  verified: 'STEARSafe Verified Vendor',
  expiring_soon: 'STEARSafe Verified Vendor',
  lapsed: 'Verification lapsed',
  pending: 'Verification in progress',
  unpaid: 'Not yet verified',
};

/** Annual fee for a vendor joining or renewing now. */
export function annualFeeCents(nowMs: number, vendorsSoFar: number, extraDrivers: number, isFirstYear: boolean): number {
  const founding = isFirstYear && nowMs < FEES.foundingUntilMs && vendorsSoFar < FEES.foundingMaxVendors;
  return (founding ? FEES.foundingAnnualCents : FEES.annualCents) + Math.max(0, Math.min(20, extraDrivers)) * FEES.extraDriverCents;
}
/** One year from whichever is later: now, or the current paid-through date (renewing early keeps the time). */
export function nextPaidThrough(paidThroughMs: number | null, nowMs: number): number {
  const from = Math.max(nowMs, paidThroughMs ?? 0);
  const d = new Date(from);
  return Date.UTC(d.getUTCFullYear() + 1, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes());
}

/** Menu items: alcohol, tobacco, vapes and cannabis are not sold through the Hub. */
const BLOCKED = /\b(beer|wine|liquor|vodka|whiskey|whisky|rum|tequila|gin|seltzer\s*(hard)?|hard\s*seltzer|alcohol|cigar|cigarette|tobacco|vape|vaping|nicotine|e-?cig|juul|cannabis|marijuana|thc|cbd|edible)s?\b/i;
export interface MenuItem { id: string; name: string; priceCents: number; inStock: number | null; allergens?: string; photo?: string | null }
export function cleanMenuItem(b: any, id: string): MenuItem | { error: string } {
  const name = typeof b?.name === 'string' ? b.name.replace(/[\u0000-\u001F<>]/g, '').trim().slice(0, 60) : '';
  const priceCents = Math.round(Number(b?.priceCents));
  if (!name) return { error: 'Give the item a name.' };
  const soft = (t: string) => t.replace(/\b(root|ginger|birch)\s+beer\b/gi, ''); // root beer floats are fine
  if (BLOCKED.test(soft(name)) || BLOCKED.test(soft(String(b?.allergens ?? '')))) return { error: 'Alcohol, tobacco, vapes and cannabis can’t be sold through the Food Safety Hub.' };
  if (!Number.isFinite(priceCents) || priceCents < 25 || priceCents > 50_000) return { error: 'Price must be between $0.25 and $500.' };
  const stock = b?.inStock === null || b?.inStock === undefined || b?.inStock === '' ? null : Math.round(Number(b.inStock));
  if (stock !== null && (!Number.isFinite(stock) || stock < 0 || stock > 10_000)) return { error: 'Stock must be a number from 0 to 10,000, or empty for "always available".' };
  const allergens = typeof b?.allergens === 'string' ? b.allergens.replace(/[\u0000-\u001F<>]/g, '').trim().slice(0, 120) : '';
  return { id, name, priceCents, inStock: stock, ...(allergens ? { allergens } : {}) };
}

export type Fulfillment = 'pickup' | 'delivery';
export interface OrderLine { itemId: string; qty: number }
/** Prices an order from the vendor's menu (never from the phone). */
export function priceOrder(menu: MenuItem[], lines: OrderLine[], fulfillment: Fulfillment, deliveryFeeCents = 0):
  | { error: string }
  | { items: { itemId: string; name: string; qty: number; priceCents: number }[]; subtotalCents: number; serviceFeeCents: number; deliveryFeeCents: number; totalCents: number; platformFeeCents: number; vendorCents: number } {
  if (!Array.isArray(lines) || lines.length === 0) return { error: 'Your order is empty.' };
  const items: { itemId: string; name: string; qty: number; priceCents: number }[] = [];
  for (const l of lines.slice(0, 30)) {
    const m = menu.find((x) => x.id === l?.itemId);
    const qty = Math.round(Number(l?.qty));
    if (!m) return { error: 'An item is no longer on the menu.' };
    if (!Number.isFinite(qty) || qty < 1 || qty > 50) return { error: 'Choose a quantity from 1 to 50.' };
    if (m.inStock !== null && m.inStock < qty) return { error: `Only ${m.inStock} ${m.name} left.` };
    items.push({ itemId: m.id, name: m.name, qty, priceCents: m.priceCents });
  }
  const subtotalCents = items.reduce((s, i) => s + i.priceCents * i.qty, 0);
  const pct = fulfillment === 'delivery' ? FEES.deliveryFeePct : FEES.pickupFeePct;
  const platformFeeCents = Math.round((subtotalCents * pct) / 100);
  const d = fulfillment === 'delivery' ? deliveryFeeCents : 0;
  return { items, subtotalCents, serviceFeeCents: FEES.serviceFeeCents, deliveryFeeCents: d, totalCents: subtotalCents + FEES.serviceFeeCents + d, platformFeeCents, vendorCents: subtotalCents - platformFeeCents };
}

/** URL-safe vendor name for the placard link. */
export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'vendor';
}

/** Rough arrival time for a truck heading to a stop: straight-line distance at city speed (20 mph). */
export function etaMinutes(from: { lat: number; lng: number }, to: { lat: number; lng: number }): number {
  const R = 3958.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(rad(to.lat - from.lat) / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.sin(rad(to.lng - from.lng) / 2) ** 2;
  const miles = 2 * R * Math.asin(Math.sqrt(h)) * 1.3; // roads aren't straight
  return Math.max(1, Math.round((miles / 20) * 60));
}

export const ORDER_FLOW: Record<string, string[]> = {
  paid: ['accepted', 'refused'],
  accepted: ['ready'],
  ready: ['picked_up', 'out_for_delivery'],
  out_for_delivery: ['delivered'],
};
