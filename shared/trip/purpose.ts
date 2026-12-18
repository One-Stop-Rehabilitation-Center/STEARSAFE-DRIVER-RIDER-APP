// Trip purpose (from Jeanell Land's original build): STEARSafe asks whether a trip is business or personal and
// suggests an answer from the destination. Business trips go on the rider's tax list; company-group rides default
// to business. The rider always confirms or changes the suggestion.

export type TripPurpose = 'personal' | 'business' | 'medical' | 'school' | 'education' | 'childcare';
export const PURPOSES: TripPurpose[] = ['personal', 'business', 'medical', 'school', 'education', 'childcare'];
export const PURPOSE_LABEL: Record<TripPurpose, string> = {
  personal: 'Personal',
  business: 'Business',
  medical: 'Medical appointment',
  school: 'School (K–12)',
  education: 'College / library',
  childcare: 'Daycare / childcare',
};

const RULES: [RegExp, TripPurpose][] = [
  [/\b(day\s?care|child\s?care|early learning|preschool|pre-k|head start|nursery|toddler|kids club|youth center)\b/i, 'childcare'],
  [/\b(elementary|middle school|high school|k-12|academy|charter school|prep school|public school|school)\b/i, 'school'],
  [/\b(university|college|campus|library|community college|wayne state|wcccd|institute of technology)\b/i, 'education'],
  [/\b(hospital|clinic|medical|urgent care|health center|dental|dentist|pharmacy|dialysis|rehab|therapy|doctor|physician|henry ford|dmc|beaumont|corewell|ascension|va medical)\b/i, 'medical'],
  [/\b(office|headquarters|hq|corporate|tech hub|business center|coworking|conference|convention|industrial park|plant|warehouse|tower|financial|bank|airport)\b/i, 'business'],
];

/** Suggested purpose for a destination (rider confirms). */
export function suggestPurpose(destination: string, opts: { companyGroup?: boolean } = {}): TripPurpose {
  if (opts.companyGroup) return 'business';
  for (const [re, p] of RULES) if (re.test(destination || '')) return p;
  return 'personal';
}

export function cleanPurpose(raw: unknown): TripPurpose {
  return PURPOSES.includes(raw as TripPurpose) ? (raw as TripPurpose) : 'personal';
}

/** CSV of business trips for the rider's taxes (IRS: keep date, places, purpose, amount). */
/** CSV of one purpose's trips for taxes: business (work travel) or medical (rides to care can count as medical expenses — ask your tax preparer). */
// Covers every STEARSafe service (rides, freight, courier, escort, food delivery): the Service column says which.
// Amount = what was charged, plus tip, minus anything refunded (split fare, shared ride, driver-paid insurance).
export function businessTripsCsv(trips: { completedAtMs?: number; service?: string; from: string; to: string; miles: number; fareCents: number; refundedCents?: number; purpose?: string; note?: string }[], purpose: 'business' | 'medical' = 'business'): string {
  const q = (s: string) => `"${String(s).replace(/"/g, '""')}"`;
  const rows = trips
    .filter((t) => t.purpose === purpose)
    .sort((a, b) => (a.completedAtMs ?? 0) - (b.completedAtMs ?? 0))
    .map((t) => [new Date(t.completedAtMs ?? 0).toISOString().slice(0, 10), q(t.service ?? 'Ride'), q(t.from), q(t.to), t.miles.toFixed(1), (Math.max(0, t.fareCents - (t.refundedCents ?? 0)) / 100).toFixed(2), q(t.note ?? '')].join(','));
  return [`Date,Service,From,To,Miles,Amount (USD),${purpose === 'medical' ? 'Medical' : 'Business'} purpose note`, ...rows].join('\n');
}
