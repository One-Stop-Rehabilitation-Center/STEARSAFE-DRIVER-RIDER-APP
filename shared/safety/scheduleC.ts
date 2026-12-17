// Real-time TNC tax sorting (patent claim 3):
//   (a) the moment a driver accepts a job, the server records the acceptance with time and place;
//   (b) the phone measures the miles actually driven (pickup leg + trip) and the fuel used;
//   (c) earnings, tolls and costs are sorted into IRS Schedule C lines.
// A record-keeping aid for the driver and their tax preparer, not tax advice.

/** IRS business standard mileage rates, cents per mile, by the date the miles were driven. */
export const MILEAGE_RATES: { fromIso: string; cents: number; source: string }[] = [
  { fromIso: '2025-01-01', cents: 70, source: 'IRS IR-2024-312' },
  { fromIso: '2026-01-01', cents: 72.5, source: 'IRS Notice 2026-10' },
  { fromIso: '2026-07-01', cents: 76, source: 'IRS Announcement 2026-11' },
];

export function mileageRateCents(atMs: number): number {
  const iso = new Date(atMs).toISOString().slice(0, 10);
  let rate = MILEAGE_RATES[0].cents;
  for (const r of MILEAGE_RATES) if (iso >= r.fromIso) rate = r.cents;
  return rate;
}

export interface TaxTrip {
  id: string;
  completedAtMs: number;
  /** What the rider paid. */
  fareCents: number;
  /** STEARSafe's fee (fare − driver earnings). */
  platformFeeCents: number;
  tipsCents: number;
  tollsCents: number;
  parkingCents: number;
  /** Miles from accepting the job to pickup (deadhead). */
  pickupMiles: number;
  /** Miles from pickup to drop-off. */
  tripMiles: number;
  /** true when the miles came from the phone's GPS, false when estimated from the route. */
  milesMeasured: boolean;
}

export type ExpenseCategory = 'phone' | 'fuel' | 'repairs' | 'insurance' | 'supplies' | 'car_wash' | 'other';

export interface TaxExpense {
  atMs: number;
  category: ExpenseCategory;
  amountCents: number;
  /** For the phone bill: the share used for driving, 0–1. */
  businessShare?: number;
  note?: string;
}

export interface ScheduleCLine {
  line: string;
  label: string;
  cents: number;
}

export interface ScheduleCSummary {
  year: number;
  method: 'standard' | 'actual';
  lines: ScheduleCLine[];
  businessMiles: number;
  measuredMiles: number;
  fuelGallons: number;
  netProfitCents: number;
  notes: string[];
}

/** Estimated fuel for a trip, gallons, from the vehicle's combined MPG. */
export function fuelGallons(miles: number, mpg: number): number {
  return mpg > 0 ? Math.round((miles / mpg) * 100) / 100 : 0;
}

/**
 * Sorts a year of trips and expenses into Schedule C lines.
 * Standard mileage method: line 9 = miles × the IRS rate for the date driven, plus tolls and parking.
 * (Fuel, repairs and insurance are then NOT deducted separately; they are inside the rate.)
 * Actual method: fuel, repairs and insurance go to their own lines instead.
 */
export function buildScheduleC(year: number, trips: TaxTrip[], expenses: TaxExpense[], opts: { method: 'standard' | 'actual'; mpg: number }): ScheduleCSummary {
  const inYear = (ms: number) => new Date(ms).getUTCFullYear() === year;
  const t = trips.filter((x) => inYear(x.completedAtMs));
  const e = expenses.filter((x) => inYear(x.atMs));
  const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

  const gross = sum(t.map((x) => x.fareCents + x.tipsCents));
  const fees = sum(t.map((x) => x.platformFeeCents));
  const tollsParking = sum(t.map((x) => x.tollsCents + x.parkingCents));
  const miles = sum(t.map((x) => x.pickupMiles + x.tripMiles));
  const measured = sum(t.filter((x) => x.milesMeasured).map((x) => x.pickupMiles + x.tripMiles));
  const mileageCents = Math.round(sum(t.map((x) => (x.pickupMiles + x.tripMiles) * mileageRateCents(x.completedAtMs))));
  const exp = (c: ExpenseCategory) => sum(e.filter((x) => x.category === c).map((x) => Math.round(x.amountCents * (c === 'phone' ? x.businessShare ?? 0 : 1))));

  const lines: ScheduleCLine[] = [
    { line: '1', label: 'Gross receipts (fares and tips)', cents: gross },
    { line: '10', label: 'Commissions and fees (STEARSafe fee)', cents: fees },
  ];
  if (opts.method === 'standard') {
    lines.push({ line: '9', label: 'Car and truck expenses (standard mileage + tolls and parking)', cents: mileageCents + tollsParking });
  } else {
    lines.push({ line: '9', label: 'Car and truck expenses (fuel, car wash, tolls and parking)', cents: exp('fuel') + exp('car_wash') + tollsParking });
    lines.push({ line: '15', label: 'Insurance (other than health)', cents: exp('insurance') });
    lines.push({ line: '21', label: 'Repairs and maintenance', cents: exp('repairs') });
  }
  lines.push({ line: '22', label: 'Supplies', cents: exp('supplies') });
  lines.push({ line: '25', label: 'Utilities (business share of phone)', cents: exp('phone') });
  lines.push({ line: '27a', label: 'Other expenses', cents: exp('other') });

  const totalExpenses = sum(lines.filter((l) => l.line !== '1').map((l) => l.cents));
  const notes = [
    'Line 9 standard mileage uses the IRS rate for the date each mile was driven (2026: 72.5¢ to June 30, 76¢ from July 1).',
    'To use the standard mileage rate for a car you own, you must choose it in the first year you use the car for business.',
    'Miles include the drive from accepting a job to the pickup. Keep your own log of other business miles.',
  ];
  if (measured < miles) notes.push(`${Math.round(miles - measured)} miles were estimated from the route because GPS was off.`);
  return {
    year,
    method: opts.method,
    lines,
    businessMiles: Math.round(miles * 10) / 10,
    measuredMiles: Math.round(measured * 10) / 10,
    fuelGallons: fuelGallons(miles, opts.mpg),
    netProfitCents: gross - totalExpenses,
    notes,
  };
}

const csvCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;

/** One row per trip plus the Schedule C totals, for the driver's tax preparer. */
export function scheduleCCsv(summary: ScheduleCSummary, trips: TaxTrip[]): string {
  const rows: (string | number)[][] = [
    ['Date', 'Job ID', 'Fare + tips (USD)', 'STEARSafe fee (USD)', 'Tolls + parking (USD)', 'Pickup miles', 'Trip miles', 'Miles source', 'IRS rate (cents/mile)'],
  ];
  for (const x of trips.filter((tr) => new Date(tr.completedAtMs).getUTCFullYear() === summary.year)) {
    rows.push([
      new Date(x.completedAtMs).toISOString().slice(0, 10),
      x.id,
      ((x.fareCents + x.tipsCents) / 100).toFixed(2),
      (x.platformFeeCents / 100).toFixed(2),
      ((x.tollsCents + x.parkingCents) / 100).toFixed(2),
      x.pickupMiles.toFixed(1),
      x.tripMiles.toFixed(1),
      x.milesMeasured ? 'GPS' : 'route estimate',
      mileageRateCents(x.completedAtMs),
    ]);
  }
  rows.push([]);
  rows.push([`Schedule C summary ${summary.year} (${summary.method} mileage method)`]);
  for (const l of summary.lines) rows.push([`Line ${l.line}`, l.label, (l.cents / 100).toFixed(2)]);
  rows.push(['Net profit', '', (summary.netProfitCents / 100).toFixed(2)]);
  rows.push(['Business miles', '', summary.businessMiles]);
  rows.push([]);
  for (const n of summary.notes) rows.push([n]);
  rows.push(['Record-keeping aid, not tax advice.']);
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}
