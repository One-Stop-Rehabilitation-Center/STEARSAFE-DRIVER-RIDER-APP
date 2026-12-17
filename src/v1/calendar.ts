// "Add to calendar" for scheduled STEARSafe pickups.
// Two options, because phones handle them differently:
//  - Google Calendar link: opens in any browser or the Google Calendar app.
//  - .ics file: Apple Calendar, Outlook and most other calendars.
import { JOB_TYPE_INFO, type Job } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

/** UTC timestamp in calendar format: 20261210T203000Z */
export function calStamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function esc(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function eventParts(job: Job) {
  const start = job.scheduledForMs ?? Date.now();
  const end = start + Math.max(15, job.minutes || 30) * 60 * 1000;
  const title = `STEARSafe ${JOB_TYPE_INFO[job.type].label}`;
  const details = `Pickup: ${job.pickup?.label ?? ''}\nDrop-off: ${job.dropoff?.label ?? ''}\nTrip ID: ${job.id}\nManage it in the STEARSafe app: https://stearsafe.com`;
  return { start, end, title, details, location: job.pickup?.label ?? '' };
}

export function buildIcs(job: Job, nowMs = Date.now()): string {
  const e = eventParts(job);
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//STEARSafe//Trips//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${job.id}@stearsafe.com`,
    `DTSTAMP:${calStamp(nowMs)}`,
    `DTSTART:${calStamp(e.start)}`,
    `DTEND:${calStamp(e.end)}`,
    `SUMMARY:${esc(e.title)}`,
    `LOCATION:${esc(e.location)}`,
    `DESCRIPTION:${esc(e.details)}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(e.title)} in 30 minutes`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function googleCalendarUrl(job: Job): string {
  const e = eventParts(job);
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${calStamp(e.start)}/${calStamp(e.end)}`,
    details: e.details,
    location: e.location,
  });
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

export function downloadIcs(job: Job): void {
  const blob = new Blob([buildIcs(job)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `stearsafe-pickup-${job.id}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
