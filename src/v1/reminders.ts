// Ride reminders for scheduled pickups.
// On the iPhone/Android app these are real phone notifications (they show even when the app is closed),
// using the @capacitor/local-notifications plugin. In a web browser they only show while the page is open,
// so the in-app banner (UpcomingRideBanner) is the main reminder there.
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { JOB_TYPE_INFO, whenText, type Job } from './types';
import { routineReminders } from './RecurringRides';

const REMIND_BEFORE_MIN = [60, 15];
const LIVE = ['requested', 'accepted', 'arrived', 'in_progress'];

/** Stable positive 31-bit id for each (trip, reminder) pair. */
export function reminderId(jobId: string, minutesBefore: number): number {
  let h = 7;
  for (const c of `${jobId}:${minutesBefore}`) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 2147483000 || 1;
}

export interface PlannedReminder {
  id: number;
  atMs: number;
  title: string;
  body: string;
}

/** Which reminders should exist right now for these trips (pure, so it can be tested). */
export function planReminders(jobs: Job[], now = Date.now()): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  for (const j of jobs) {
    if (!j.scheduledForMs || !LIVE.includes(j.status)) continue;
    for (const m of REMIND_BEFORE_MIN) {
      const atMs = j.scheduledForMs - m * 60 * 1000;
      if (atMs <= now) continue;
      out.push({
        id: reminderId(j.id, m),
        atMs,
        title: `${JOB_TYPE_INFO[j.type].label} in ${m === 60 ? '1 hour' : `${m} minutes`}`,
        body: `Pickup ${whenText(j.scheduledForMs)} at ${j.pickup?.label ?? 'your pickup spot'}.`,
      });
    }
  }
  return out;
}

const webTimers = new Map<number, ReturnType<typeof setTimeout>>();
const KNOWN_KEY = 'stearsafe.reminderIds';

function loadKnown(): number[] {
  try {
    return JSON.parse(localStorage.getItem(KNOWN_KEY) || '[]');
  } catch {
    return [];
  }
}
function saveKnown(ids: number[]) {
  try {
    localStorage.setItem(KNOWN_KEY, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

/** Make the phone's scheduled reminders match the trips (adds new ones, removes cancelled ones). */
export async function syncReminders(jobs: Job[]): Promise<void> {
  // Trip reminders plus repeat-ride reminders ("time to book your 7:30 ride"), all on this phone.
  const plan = [...planReminders(jobs), ...routineReminders()];
  const wanted = new Set(plan.map((p) => p.id));

  if (Capacitor.isNativePlatform()) {
    try {
      const stale = loadKnown().filter((id) => !wanted.has(id));
      if (stale.length) await LocalNotifications.cancel({ notifications: stale.map((id) => ({ id })) });
      if (plan.length) {
        const perm = await LocalNotifications.checkPermissions();
        const ok = perm.display === 'granted' || (await LocalNotifications.requestPermissions()).display === 'granted';
        if (!ok) return;
        await LocalNotifications.schedule({
          notifications: plan.map((p) => ({ id: p.id, title: p.title, body: p.body, schedule: { at: new Date(p.atMs), allowWhileIdle: true } })),
        });
      }
      saveKnown([...wanted]);
    } catch (err) {
      console.warn('[reminders] could not schedule', err);
    }
    return;
  }

  // Web: timers while the page is open (only within the next 24 hours).
  for (const [id, t] of webTimers) {
    if (!wanted.has(id)) {
      clearTimeout(t);
      webTimers.delete(id);
    }
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  for (const p of plan) {
    const wait = p.atMs - Date.now();
    if (webTimers.has(p.id) || wait > 24 * 60 * 60 * 1000) continue;
    webTimers.set(
      p.id,
      setTimeout(() => {
        webTimers.delete(p.id);
        try {
          new Notification(p.title, { body: p.body });
        } catch {
          /* ignore */
        }
      }, wait)
    );
  }
}

/** Ask for permission once, when the rider books ahead (not on first launch). */
export async function askForReminderPermission(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.requestPermissions();
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  } catch {
    /* ignore */
  }
}
