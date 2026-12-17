// Private "How's your ride?" check-in on the rider's phone during a trip.
// Silent (no sound), the driver isn't told, and nothing is recorded but the rider's tap.
export const CHECK_IN = { firstAfterMin: 5, everyMin: 20 } as const;

/** True when a check-in should be showing: 5 minutes into the trip, then every 20 minutes after the last answer. */
export function checkInDue(startedAtMs: number | undefined, lastAnswerAtMs: number | null, nowMs: number): boolean {
  if (startedAtMs == null) return false;
  if (nowMs - startedAtMs < CHECK_IN.firstAfterMin * 60_000) return false;
  return lastAnswerAtMs === null || nowMs - lastAnswerAtMs >= CHECK_IN.everyMin * 60_000;
}
