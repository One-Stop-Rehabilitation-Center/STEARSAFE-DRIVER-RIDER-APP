import React, { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { JOB_TYPE_INFO, STATUS_TEXT, whenText, type Job } from './types';

const LIVE = ['requested', 'accepted', 'arrived', 'in_progress'];

/** The next trip to remind about: a live trip now, or a scheduled one within 24 hours. */
export function nextReminderJob(jobs: Job[], now = Date.now()): Job | null {
  const live = jobs.filter((j) => LIVE.includes(j.status));
  const soon = live
    .filter((j) => j.scheduledForMs && j.scheduledForMs - now <= 24 * 60 * 60 * 1000)
    .sort((a, b) => (a.scheduledForMs ?? 0) - (b.scheduledForMs ?? 0));
  return live.find((j) => !j.scheduledForMs && j.status !== 'requested') || soon[0] || null;
}

export function countdownText(ms: number, now = Date.now()): string {
  const min = Math.round((ms - now) / 60000);
  if (min <= 0) return 'now';
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `in ${h} hr${m ? ` ${m} min` : ''}`;
}

/** Reminder strip shown at the top of STEARSafe. The same idea is packaged for the other apps in shared/. */
export const UpcomingRideBanner: React.FC<{ jobs: Job[] }> = ({ jobs }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  const job = nextReminderJob(jobs, now);
  if (!job) return null;
  const info = JOB_TYPE_INFO[job.type];
  return (
    <div role="status" className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/40 text-sm flex items-center gap-3">
      <CalendarClock className="w-5 h-5 text-amber-300 shrink-0" />
      <div>
        <div className="font-bold">
          {info.emoji} {info.label}{' '}
          {job.scheduledForMs ? `${countdownText(job.scheduledForMs, now)} · ${whenText(job.scheduledForMs)}` : `· ${STATUS_TEXT[job.status]}`}
        </div>
        <div className="text-xs text-neutral-300">{job.pickup?.label}</div>
      </div>
    </div>
  );
};
