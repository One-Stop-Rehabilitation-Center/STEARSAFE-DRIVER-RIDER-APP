// How long STEARSafe keeps each kind of data. Everything not listed here is deleted with the account.
// Michigan law (MCL 257.2113) requires trip records (pickup and drop-off, duration, distance, fee) and
// driver records for at least 1 year; we keep them 13 months, then delete them.
const DAY = 86_400_000;

export const RETENTION = {
  tripRecordDays: 395, // 13 months: legally required trip record, then deleted
  tripDetailsHours: 24, // messages, live location, check-in answers, seat requests: wiped 24 h after the trip ends
  unpaidJobHours: 24, // bookings never paid for
  quoteDays: 1, // price checks
  inviteDaysAfterExpiry: 7, // group and company invite links
  safetyRecordDays: 395, // SOS logs, safety reports, incidents (needed for insurance claims)
  voiceCheckScoreDays: 31, // pass/fail scores only (recordings never leave the phone)
  vehicleAccessLogDays: 90,
  vehicleCommandDays: 30,
  vehicleAlertDays: 90, // urgent alerts sent (what, when, how many people) — no location kept in the record
  insuranceLeadDays: 90, // insurance quote requests
  financialRecordYears: 7, // insurance pool, partner royalties, franchise ledger: no personal data; IRS business records
} as const;

/** Trip-detail fields wiped 24 hours after the trip ends. The legally required record stays. */
export const TRIP_DETAIL_FIELDS = ['messages', 'driverLoc', 'riderReadyAtMs', 'seatRequest', 'lastCheckInAtMs', 'riderAskedForHelpAtMs', 'checkoutUrl', 'meetup', 'flightStatus', 'details.flight', 'poolStops'] as const;

/** When a finished trip's details are wiped and when the whole record is deleted. */
export function tripDeadlines(endedAtMs: number) {
  return { scrubAfterMs: endedAtMs + RETENTION.tripDetailsHours * 3_600_000, purgeAfterMs: endedAtMs + RETENTION.tripRecordDays * DAY };
}

export const daysAgo = (nowMs: number, days: number) => nowMs - days * DAY;
