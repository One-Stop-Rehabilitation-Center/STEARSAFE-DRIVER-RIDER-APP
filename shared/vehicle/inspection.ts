// Daily pre-trip vehicle check (old builds' 25-point / 5-photo inspection, done honestly).
// The driver walks around the car and answers each item. A phone photo can't measure tread or oil, so we don't pretend.
// Saved at STEARSafe: only the time and pass/fail (needed to let the driver accept jobs). Photos stay on the phone.
// Commercial (CDL) drivers: federal rules (49 CFR 396.11 / 396.13) also require a written report; the app can download one.

export const INSPECTION_VALID_MS = 24 * 3_600_000;

export type InspectionItem = { key: string; label: string; help: string; seatsOnly?: boolean };
export const INSPECTION_ITEMS: InspectionItem[] = [
  { key: 'tires', label: 'Tires', help: 'No bulges, cords or flat spots; tread not worn to the wear bars (a penny test: Lincoln’s head shouldn’t fully show).' },
  { key: 'lights', label: 'Lights', help: 'Headlights, brake lights, turn signals and hazards all work.' },
  { key: 'brakes', label: 'Brakes', help: 'Pedal feels firm; no grinding or pulling; parking brake holds.' },
  { key: 'glass', label: 'Windshield, windows and mirrors', help: 'No cracks blocking your view; wipers and washer fluid work; mirrors set.' },
  { key: 'dash', label: 'Dashboard warning lights', help: 'No red warning lights (brakes, oil, temperature, airbag, battery) after starting.' },
  { key: 'leaks', label: 'No leaks or smoke', help: 'No puddles under the car, no smoke or burning smell.' },
  { key: 'belts', label: 'Seat belts', help: 'Every seat belt buckles, locks and releases.' },
  { key: 'doors', label: 'Doors and locks', help: 'All doors open from inside and out; child locks set the way you want.' },
  { key: 'clean', label: 'Clean and safe inside', help: 'No loose objects, sharp edges or strong smells; floor clear.' },
  { key: 'kit', label: 'Safety kit', help: 'Phone mount, charger, first-aid kit; for winter, scraper and blanket.' },
  { key: 'seats', label: 'Car seats (if you offer them)', help: 'Not expired, no recalls, installed per the label; harness straps not frayed.', seatsOnly: true },
];

export type InspectionAnswer = 'ok' | 'problem';
export type InspectionResult = { atMs: number; passed: boolean; problems: string[] };

export function itemsFor(offersCarSeats: boolean): InspectionItem[] {
  return INSPECTION_ITEMS.filter((i) => !i.seatsOnly || offersCarSeats);
}

/** Every item must be answered; any "problem" fails the check (the driver fixes it, then checks again). */
export function gradeInspection(answers: Record<string, unknown>, offersCarSeats: boolean, nowMs = Date.now()): InspectionResult | { error: string } {
  const items = itemsFor(offersCarSeats);
  const missing = items.filter((i) => answers[i.key] !== 'ok' && answers[i.key] !== 'problem');
  if (missing.length) return { error: `Please answer: ${missing.map((m) => m.label).join(', ')}.` };
  const problems = items.filter((i) => answers[i.key] === 'problem').map((i) => i.key);
  return { atMs: nowMs, passed: problems.length === 0, problems };
}

export function inspectionCurrent(r: { atMs?: number; passed?: boolean } | null | undefined, nowMs = Date.now()): boolean {
  return !!r && r.passed === true && typeof r.atMs === 'number' && nowMs - r.atMs < INSPECTION_VALID_MS && r.atMs <= nowMs + 60_000;
}

/** Plain-text daily report the driver can keep (CDL drivers: driver vehicle inspection report). */
export function inspectionReport(input: { driverName: string; vehicle: string; odometer?: number | null; result: InspectionResult; offersCarSeats: boolean }): string {
  const lines = [
    'STEARSafe daily vehicle check',
    `Date and time: ${new Date(input.result.atMs).toLocaleString()}`,
    `Driver: ${input.driverName}`,
    `Vehicle: ${input.vehicle}`,
    ...(input.odometer ? [`Odometer: ${input.odometer}`] : []),
    '',
    ...itemsFor(input.offersCarSeats).map((i) => `${input.result.problems.includes(i.key) ? 'PROBLEM' : 'OK     '}  ${i.label}`),
    '',
    input.result.passed ? 'Result: no problems found.' : 'Result: PROBLEMS FOUND — do not drive for STEARSafe until fixed and checked again.',
    '',
    'Driver signature: ______________________',
  ];
  return lines.join('\n');
}
