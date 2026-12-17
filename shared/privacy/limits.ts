// Daily spending limits on paid Google services, so a bug or abuse can never run up a bill.
// Defaults keep STEARSafe inside Google's free monthly allowances; change them with server settings.
//   Translation: first 500,000 characters a month are free → about 16,000 a day.
export const LIMIT_DEFAULTS = {
  translate_free: 16_000, // characters a day for free uses (trip messages, voice commands)
  translate_pass: 200_000, // characters a day for paid Translator Day Pass users (their $25/day covers it)
  maps: 1_000, // Google Maps calls a day (address lookups + route pricing); set to match your Google plan
  quotes_per_user: 60, // price checks a day per person
  sms: 200, // urgent alert texts a day, all of STEARSafe (Twilio bills per text)
  sms_per_vehicle: 30, // urgent alert texts a day for one vehicle, so a faulty module can't run up a bill
  email: 500, // alert emails a day, all of STEARSafe
  crash_per_user: 3, // crash alerts a day per person (false alarms, abuse)
  export_per_user: 5, // "download my data" files a day per person (each reads many records)
  split_checkouts: 20, // split-fare payment pages opened a day from one network address
  flight_lookups: 500, // flight status lookups a day, all of STEARSafe (FlightAware bills per lookup)
} as const;
export type LimitKind = keyof typeof LIMIT_DEFAULTS;

const ENV: Record<LimitKind, string> = {
  translate_free: 'LIMIT_TRANSLATE_FREE_CHARS_PER_DAY',
  translate_pass: 'LIMIT_TRANSLATE_PASS_CHARS_PER_DAY',
  maps: 'LIMIT_MAPS_CALLS_PER_DAY',
  quotes_per_user: 'LIMIT_QUOTES_PER_USER_PER_DAY',
  sms: 'LIMIT_SMS_PER_DAY',
  sms_per_vehicle: 'LIMIT_SMS_PER_VEHICLE_PER_DAY',
  email: 'LIMIT_EMAIL_PER_DAY',
  crash_per_user: 'LIMIT_CRASH_ALERTS_PER_USER_PER_DAY',
  export_per_user: 'LIMIT_DATA_EXPORTS_PER_USER_PER_DAY',
  split_checkouts: 'LIMIT_SPLIT_CHECKOUTS_PER_DAY',
  flight_lookups: 'LIMIT_FLIGHT_LOOKUPS_PER_DAY',
};

export function limitFor(kind: LimitKind, env: Record<string, string | undefined> = process.env): number {
  const v = Number(env[ENV[kind]]);
  return Number.isFinite(v) && v >= 0 ? Math.floor(v) : LIMIT_DEFAULTS[kind];
}

/** Day key in Detroit time, so limits reset at local midnight. */
export function dayKey(nowMs: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Detroit', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs));
}

/** Would using `amount` more stay within the limit? */
export const fits = (used: number, amount: number, limit: number) => used + amount <= limit;
