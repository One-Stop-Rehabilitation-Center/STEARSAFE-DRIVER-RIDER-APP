// Repeat rides (old build's recurring trip reminders: "Daily work commute, weekdays 7:30, remind me 15 minutes early").
// Kept on the phone only. STEARSafe never books on its own: the reminder asks the rider to book.

export type Routine = { id: string; label: string; type: string; pickup: string; dropoff: string; time: string; days: number[]; leadMin: number; on: boolean };

export const MAX_ROUTINES = 10;
export const LEAD_CHOICES = [10, 15, 30, 45, 60];

/** Pickup times (ms) for this routine in the next `days` days, after `nowMs`. Uses the phone's local time. */
export function nextPickups(r: Routine, nowMs = Date.now(), days = 7): number[] {
  if (!r.on || !/^\d{2}:\d{2}$/.test(r.time)) return [];
  const [h, m] = r.time.split(':').map(Number);
  const out: number[] = [];
  const start = new Date(nowMs);
  for (let i = 0; i <= days; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i, h, m, 0, 0);
    if (r.days.includes(d.getDay()) && d.getTime() > nowMs) out.push(d.getTime());
  }
  return out;
}

/** The routine whose reminder time has come and whose pickup hasn't passed (to show "Book it now"). */
export function dueNow(routines: Routine[], nowMs = Date.now()): { routine: Routine; pickupMs: number } | null {
  for (const r of routines) {
    const next = nextPickups(r, nowMs - 1, 1)[0];
    if (next && next - r.leadMin * 60_000 <= nowMs && next > nowMs) return { routine: r, pickupMs: next };
  }
  return null;
}

export function daysText(days: number[]): string {
  const s = [...days].sort().join(',');
  if (s === '1,2,3,4,5') return 'Weekdays';
  if (s === '0,6') return 'Weekends';
  if (s === '0,1,2,3,4,5,6') return 'Every day';
  return days.slice().sort().map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(' ');
}
