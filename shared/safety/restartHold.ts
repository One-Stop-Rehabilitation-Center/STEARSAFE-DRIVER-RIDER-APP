// What happens after a failed voice check (patent claims 1 and 2):
//   1. A 5-minute warning countdown starts on the driver's screen / head-up display (claim 2).
//      The driver may retake the check once during the countdown; a pass cancels the hold.
//   2. When the countdown ends, a "restrict engine restart upon vehicle halt" command is committed (claim 1).
//      The Guard module locks the starter only after the vehicle is parked with the engine off.
//      A moving or running vehicle is NEVER stopped — the current trip ends normally and safely.
//   3. The hold clears when the driver passes a new voice check after resting, or the owner overrides it
//      with a fresh sign-in (logged).
//
// Also here: the rule that a driver must pass a check when going on duty and every 2 hours of driving.

export const COUNTDOWN_MS = 5 * 60 * 1000;
export const MIN_REST_BEFORE_CLEAR_MS = 15 * 60 * 1000;
export const CHECK_EVERY_MS = 2 * 60 * 60 * 1000;

export type RestartHold =
  | { status: 'none' }
  | { status: 'countdown'; startedAtMs: number; reason: string; retakeUsed: boolean }
  | { status: 'active'; sinceMs: number; reason: string };

export const NO_HOLD: RestartHold = { status: 'none' };

export function startCountdown(current: RestartHold | undefined, reason: string, nowMs = Date.now()): RestartHold {
  if (current && current.status !== 'none') return current; // never restarts or shortens a running hold
  return { status: 'countdown', startedAtMs: nowMs, reason, retakeUsed: false };
}

/** Milliseconds left on the countdown (0 when it has ended or there is none). */
export function countdownLeftMs(hold: RestartHold | undefined, nowMs = Date.now()): number {
  if (!hold || hold.status !== 'countdown') return 0;
  return Math.max(0, hold.startedAtMs + COUNTDOWN_MS - nowMs);
}

/**
 * Moves a countdown to "active" once 5 minutes have passed. The server calls this on every request that
 * touches the driver, so the hold commits even if the phone goes offline or the app is closed.
 */
export function settle(hold: RestartHold | undefined, nowMs = Date.now()): { hold: RestartHold; committed: boolean } {
  if (hold && hold.status === 'countdown' && countdownLeftMs(hold, nowMs) === 0) {
    return { hold: { status: 'active', sinceMs: hold.startedAtMs + COUNTDOWN_MS, reason: hold.reason }, committed: true };
  }
  return { hold: hold ?? NO_HOLD, committed: false };
}

/** Applies a new voice-check verdict to the hold. */
export function applyCheck(
  hold: RestartHold | undefined,
  verdict: 'pass' | 'recheck' | 'fail',
  nowMs = Date.now()
): { hold: RestartHold; cancelled: boolean; cleared: boolean; started: boolean; error?: string } {
  const h = settle(hold, nowMs).hold;
  if (h.status === 'countdown') {
    if (h.retakeUsed) return { hold: h, cancelled: false, cleared: false, started: false, error: 'You already retook the check. The countdown continues.' };
    if (verdict === 'pass') return { hold: NO_HOLD, cancelled: true, cleared: false, started: false };
    return { hold: { ...h, retakeUsed: true }, cancelled: false, cleared: false, started: false };
  }
  if (h.status === 'active') {
    if (verdict === 'pass' && nowMs - h.sinceMs >= MIN_REST_BEFORE_CLEAR_MS) return { hold: NO_HOLD, cancelled: false, cleared: true, started: false };
    if (verdict === 'pass') {
      const mins = Math.ceil((MIN_REST_BEFORE_CLEAR_MS - (nowMs - h.sinceMs)) / 60000);
      return { hold: h, cancelled: false, cleared: false, started: false, error: `Please rest ${mins} more minute${mins === 1 ? '' : 's'}, then check again.` };
    }
    return { hold: h, cancelled: false, cleared: false, started: false };
  }
  if (verdict === 'fail') return { hold: startCountdown(h, 'Voice check showed signs of fatigue or impairment.', nowMs), cancelled: false, cleared: false, started: true };
  return { hold: h, cancelled: false, cleared: false, started: false };
}

/**
 * Is a passed voice check needed before the driver takes a job?
 * Needed when there has never been one, the last pass is older than 2 hours, or a hold is open.
 */
export function checkDue(lastPassAtMs: number | null | undefined, hold: RestartHold | undefined, nowMs = Date.now()): { due: boolean; reason: string } {
  const h = settle(hold, nowMs).hold;
  if (h.status !== 'none') return { due: true, reason: 'A safety hold is on. Rest, then pass a voice check.' };
  if (lastPassAtMs == null) return { due: true, reason: 'Pass a voice check to take jobs.' };
  if (nowMs - lastPassAtMs >= CHECK_EVERY_MS) return { due: true, reason: 'It has been 2 hours. Take your voice check before the next job.' };
  return { due: false, reason: '' };
}
