/**
 * STEARSafe two-hour continuous-driving check.
 *
 * Rules:
 *  - The clock runs while the driver is online (taking or driving rides).
 *  - At 1h45m the driver gets a warning.
 *  - At 2h00m of continuous time the driver is blocked from new rides and
 *    must take a 15-minute break. A trip already in progress can be finished.
 *  - Going offline for 15+ minutes counts as the break and resets the clock.
 *    Shorter offline gaps do NOT reset it (no gaming the timer).
 *
 * State lives only on the driver's own phone (zero-honeypot: nothing is sent
 * to a server).
 */

export const CONTINUOUS_LIMIT_MS = 2 * 60 * 60 * 1000;
export const WARNING_AT_MS = CONTINUOUS_LIMIT_MS - 15 * 60 * 1000;
export const REQUIRED_BREAK_MS = 15 * 60 * 1000;

export interface DriveTimeState {
  /** Continuous driving time accumulated before the current online stretch. */
  accumulatedMs: number;
  /** When the current online stretch began, or null if offline. */
  onlineSinceMs: number | null;
  /** When the driver last went offline, or null. */
  offlineSinceMs: number | null;
}

export type DriveTimeStatus =
  | { kind: 'ok'; drivenMs: number; remainingMs: number }
  | { kind: 'warning'; drivenMs: number; remainingMs: number }
  | { kind: 'break_required'; drivenMs: number; breakRemainingMs: number }
  | { kind: 'on_break'; drivenMs: number; breakRemainingMs: number };

export const INITIAL_DRIVE_TIME: DriveTimeState = {
  accumulatedMs: 0,
  onlineSinceMs: null,
  offlineSinceMs: null,
};

export function goOnline(state: DriveTimeState, now: number): DriveTimeState {
  if (state.onlineSinceMs !== null) return state;
  const tookFullBreak =
    state.offlineSinceMs !== null && now - state.offlineSinceMs >= REQUIRED_BREAK_MS;
  return {
    accumulatedMs: tookFullBreak ? 0 : state.accumulatedMs,
    onlineSinceMs: now,
    offlineSinceMs: null,
  };
}

export function goOffline(state: DriveTimeState, now: number): DriveTimeState {
  if (state.onlineSinceMs === null) return state;
  return {
    accumulatedMs: state.accumulatedMs + Math.max(0, now - state.onlineSinceMs),
    onlineSinceMs: null,
    offlineSinceMs: now,
  };
}

export function drivenMs(state: DriveTimeState, now: number): number {
  return state.accumulatedMs + (state.onlineSinceMs !== null ? Math.max(0, now - state.onlineSinceMs) : 0);
}

export function getStatus(state: DriveTimeState, now: number): DriveTimeStatus {
  const driven = drivenMs(state, now);

  if (state.onlineSinceMs === null) {
    // Offline. If they hit the limit, show how much of the break is left.
    const offlineFor = state.offlineSinceMs !== null ? now - state.offlineSinceMs : Infinity;
    if (driven >= CONTINUOUS_LIMIT_MS && offlineFor < REQUIRED_BREAK_MS) {
      return { kind: 'on_break', drivenMs: driven, breakRemainingMs: REQUIRED_BREAK_MS - offlineFor };
    }
    const effective = offlineFor >= REQUIRED_BREAK_MS ? 0 : driven;
    return { kind: 'ok', drivenMs: effective, remainingMs: CONTINUOUS_LIMIT_MS - effective };
  }

  if (driven >= CONTINUOUS_LIMIT_MS) {
    return { kind: 'break_required', drivenMs: driven, breakRemainingMs: REQUIRED_BREAK_MS };
  }
  if (driven >= WARNING_AT_MS) {
    return { kind: 'warning', drivenMs: driven, remainingMs: CONTINUOUS_LIMIT_MS - driven };
  }
  return { kind: 'ok', drivenMs: driven, remainingMs: CONTINUOUS_LIMIT_MS - driven };
}

export function formatDuration(ms: number): string {
  const totalMin = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, '0')}m` : `${m}m`;
}

const STORAGE_KEY = 'stearsafe.driveTime.v1';

export function loadDriveTime(): DriveTimeState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_DRIVE_TIME;
    const p = JSON.parse(raw);
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return {
      accumulatedMs: num(p.accumulatedMs) ?? 0,
      onlineSinceMs: num(p.onlineSinceMs),
      offlineSinceMs: num(p.offlineSinceMs),
    };
  } catch {
    return INITIAL_DRIVE_TIME;
  }
}

export function saveDriveTime(state: DriveTimeState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable; the check still works for this session.
  }
}
