// Family and guest drivers for a Guard-protected car (old build's "App-Only Anti-Theft & Driver Invites").
// The owner invites someone by link; once they accept, they can lock and unlock that car from their own
// STEARSafe app. The owner can remove them any time, and access can end on a date. Adults only.
// Valet "25 MPH" mode from the old build is not offered: the Guard module can't limit speed.

export const FAMILY_DRIVERS = { max: 5, inviteHours: 48, maxDays: 365 } as const;

export type FamilyDriver = { firstName: string; addedAtMs: number; untilMs: number | null };

/** "Until" date from the owner: null (no end) or a time 1 hour to 365 days from now. */
export function cleanUntil(raw: unknown, now: number): number | null | 'bad' {
  if (raw === null || raw === undefined || raw === '') return null;
  const ms = Number(raw);
  if (!Number.isFinite(ms) || ms < now + 3_600_000 || ms > now + FAMILY_DRIVERS.maxDays * 86_400_000) return 'bad';
  return Math.floor(ms);
}

/** Is this person allowed to control the car right now? */
export function canDrive(drivers: Record<string, FamilyDriver> | undefined, uid: string, now: number): boolean {
  const d = drivers?.[uid];
  return !!d && (d.untilMs === null || d.untilMs > now);
}

/** The owner's list, without anyone whose access has ended. */
export function currentDrivers(drivers: Record<string, FamilyDriver> | undefined, now: number): { uid: string; firstName: string; untilMs: number | null }[] {
  return Object.entries(drivers ?? {})
    .filter(([, d]) => d.untilMs === null || d.untilMs > now)
    .map(([uid, d]) => ({ uid, firstName: d.firstName, untilMs: d.untilMs }));
}
