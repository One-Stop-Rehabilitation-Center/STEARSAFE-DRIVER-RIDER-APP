// Driver health & wellness (Jeanell Land: healthy drivers make a safer community).
// Long hours sitting raise the risk of weight gain, high blood pressure, poor circulation / blood clots and sleep
// problems. STEARSafe helps with reminders and practical food ideas. Everything stays on the driver's phone and is
// NEVER shared with employers, fleets or partners. STEARSafe gives general tips, not medical advice: personal plans
// come from the driver's doctor or a registered dietitian. No calorie targets or strict diets are set by the app.

export const WELLNESS = {
  stretchEveryMin: 90, // circulation: stand, walk and stretch at least every 1–2 hours of sitting
  waterReminderMin: 120,
  dotCardWarnDays: 45, // remind CDL drivers before their DOT medical certificate expires
} as const;

/** Minutes until the next stretch stop, given minutes driven since the last one. */
export function stretchDue(minutesSinceLastStretch: number): { due: boolean; inMin: number } {
  const left = WELLNESS.stretchEveryMin - minutesSinceLastStretch;
  return { due: left <= 0, inMin: Math.max(0, Math.round(left)) };
}

/** A 3-minute routine for any rest stop (circulation, back, neck, wrists). */
export const STRETCH_ROUTINE: { name: string; how: string; seconds: number }[] = [
  { name: 'Walk', how: 'Walk around the car or the lot at an easy pace.', seconds: 60 },
  { name: 'Calf pumps', how: 'Rise up on your toes, then lower. Helps blood flow in your legs.', seconds: 30 },
  { name: 'Hip and hamstring', how: 'Heel on the curb or bumper, leg straight, lean forward gently. Switch legs halfway.', seconds: 30 },
  { name: 'Back and chest', how: 'Hands on lower back, gently arch and look up. Then hug your knees or round your back.', seconds: 30 },
  { name: 'Neck and wrists', how: 'Slow ear-to-shoulder tilts, then circle your wrists both ways.', seconds: 30 },
];
/** For drivers waiting parked between trips. */
export const SEATED_CIRCULATION = 'When parked and waiting: ankle circles and heel-toe pumps, 10 each foot, keep blood moving in your legs.';

export type FoodPlace = 'gas_station' | 'fast_food' | 'packed' | 'truck_stop';
export const FOOD_PLACE_LABEL: Record<FoodPlace, string> = {
  gas_station: 'Gas station / convenience store',
  fast_food: 'Fast food drive-thru',
  truck_stop: 'Truck stop',
  packed: 'Packed from home',
};
/** Practical swaps, the kind of thing a driver can actually buy on a shift. */
export const HEALTHY_PICKS: Record<FoodPlace, { pick: string; instead: string }[]> = {
  gas_station: [
    { pick: 'Unsalted nuts or trail mix (small bag)', instead: 'chips or candy' },
    { pick: 'Cheese stick + an apple or banana', instead: 'a pastry' },
    { pick: 'Hard-boiled eggs or a protein snack pack', instead: 'a hot dog' },
    { pick: 'Plain Greek yogurt', instead: 'a sweetened coffee drink' },
    { pick: 'Water or sparkling water', instead: 'soda or a second energy drink' },
  ],
  fast_food: [
    { pick: 'Grilled chicken sandwich or wrap', instead: 'fried chicken' },
    { pick: 'Side salad, fruit cup or apple slices', instead: 'large fries' },
    { pick: 'Small burger, no extra cheese or bacon', instead: 'a double or triple' },
    { pick: 'Unsweetened iced tea or water', instead: 'a large soda' },
  ],
  truck_stop: [
    { pick: 'Deli turkey or chicken sandwich on whole grain', instead: 'roller-grill food' },
    { pick: 'Salad bar with a lean protein', instead: 'the buffet line twice' },
    { pick: 'Oatmeal or eggs for breakfast', instead: 'biscuits and gravy' },
  ],
  packed: [
    { pick: 'Chicken, rice and vegetables in a container', instead: 'stopping hungry' },
    { pick: 'Peanut butter on whole-grain bread + fruit', instead: 'snacking on sweets' },
    { pick: 'Cut vegetables with hummus', instead: 'chips' },
    { pick: 'A big refillable water bottle', instead: 'buying soda' },
  ],
};
export const FOOD_HABITS = [
  'Eat something every 3–4 hours so you don’t arrive starving at a drive-thru.',
  'Fill half your plate with vegetables or fruit when you can.',
  'Limit energy drinks and caffeine late in a shift: they hurt sleep, and poor sleep makes driving less safe.',
  'Heavy meals can make you drowsy behind the wheel. Lighter meals keep you alert.',
  'Want a personal diet plan? Ask your doctor or a registered dietitian, especially with diabetes, high blood pressure or heart conditions.',
];

/** BMI with the CDC adult categories. Shown privately, with no "diet overhaul" messages. */
export function bmi(weightLb: number, heightIn: number): { value: number; category: string } | null {
  if (!(weightLb > 50 && weightLb < 1000 && heightIn > 48 && heightIn < 96)) return null;
  const value = Math.round(((703 * weightLb) / heightIn ** 2) * 10) / 10;
  const category = value < 18.5 ? 'Underweight' : value < 25 ? 'Healthy weight' : value < 30 ? 'Overweight' : 'Obesity';
  return { value, category };
}
export const BMI_NOTE = 'BMI is a rough screening number, not a diagnosis. Talk with your doctor about what a healthy weight means for you.';

/** Blood pressure reading → AHA category (for the driver's own log). */
export function bpCategory(sys: number, dia: number): { category: string; urgent: boolean } | null {
  if (!(sys >= 60 && sys <= 260 && dia >= 30 && dia <= 160)) return null;
  if (sys > 180 || dia > 120) return { category: 'Very high: if you have chest pain, shortness of breath, weakness or vision changes, call 911. Otherwise contact your doctor today.', urgent: true };
  if (sys >= 140 || dia >= 90) return { category: 'High (stage 2): see your doctor soon.', urgent: false };
  if (sys >= 130 || dia >= 80) return { category: 'High (stage 1): talk with your doctor.', urgent: false };
  if (sys >= 120) return { category: 'Elevated', urgent: false };
  return { category: 'Normal', urgent: false };
}

/** DOT medical certificate (CDL drivers): days left and whether to remind. */
export function dotCardStatus(expiresAtMs: number | null, nowMs: number): { daysLeft: number | null; remind: boolean; expired: boolean } {
  if (!expiresAtMs) return { daysLeft: null, remind: false, expired: false };
  const daysLeft = Math.ceil((expiresAtMs - nowMs) / 86_400_000);
  return { daysLeft, remind: daysLeft <= WELLNESS.dotCardWarnDays, expired: daysLeft < 0 };
}

/** Daily check-in streak (private): days in a row with at least one healthy action. */
export function streak(days: string[], todayKey: string): number {
  const set = new Set(days);
  let n = 0;
  const d = new Date(todayKey + 'T12:00:00Z');
  while (set.has(d.toISOString().slice(0, 10))) { n++; d.setUTCDate(d.getUTCDate() - 1); }
  return n;
}
