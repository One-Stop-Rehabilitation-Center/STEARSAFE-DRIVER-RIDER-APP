// Sends urgent alerts by app notification, email and text. Each channel is optional: if its settings are
// missing it is skipped, never an error. Every paid channel goes through the daily limits (server/usage.ts).
//
//   App notification (free):  Firebase Cloud Messaging. Phones register a token at POST /api/v1/push-token.
//   Email:  RESEND_API_KEY + ALERT_FROM_EMAIL (e.g. "STEARSafe Alerts <alerts@stearsafe.com>").
//   Text:   TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN + TWILIO_MESSAGING_SERVICE_SID (a registered 10DLC
//           campaign is required for US texting). Twilio handles STOP / HELP replies itself.
// Secrets live only in Cloud Run → Variables & Secrets. Nothing here logs a phone number or email.
import { firebase } from './v1.ts';
import { consume } from './usage.ts';
import type { AlertText } from '../shared/guard/alerts.ts';

export interface Recipient {
  uid?: string | null; // STEARSafe account: gets app notifications
  phone?: string | null; // +1XXXXXXXXXX, only if they agreed to texts
  email?: string | null; // only if they agreed to email
  stopUrl?: string | null; // one-tap "stop these alerts" link for emails
}

export interface SendResult {
  push: number;
  email: number;
  sms: number;
  skipped: string[];
}

async function pushTo(uids: string[], msg: AlertText, data: Record<string, string>, urgent: boolean): Promise<number> {
  const fb = firebase();
  if (!fb || uids.length === 0) return 0;
  const tokens: string[] = [];
  for (const uid of [...new Set(uids)]) {
    const t = (await fb.db.collection('users').doc(uid).get()).data()?.pushTokens;
    if (Array.isArray(t)) tokens.push(...t.filter((x) => typeof x === 'string').slice(-5));
  }
  if (tokens.length === 0) return 0;
  try {
    const { getMessaging } = await import('firebase-admin/messaging');
    const r = await getMessaging(fb.app).sendEachForMulticast({
      tokens,
      notification: { title: msg.title, body: msg.body.slice(0, 400) },
      data,
      android: { priority: 'high', notification: { channelId: urgent ? 'urgent_vehicle' : 'vehicle', sound: 'default' } },
      // Critical alerts (sound through Do Not Disturb) need Apple's approval for STEARSafe. Until then: time-sensitive.
      apns: {
        headers: { 'apns-priority': '10' },
        payload: {
          aps: {
            sound: urgent && process.env.APNS_CRITICAL_ALERTS === 'true' ? { critical: 1, name: 'default', volume: 1 } : 'default',
            'interruption-level': urgent ? (process.env.APNS_CRITICAL_ALERTS === 'true' ? 'critical' : 'time-sensitive') : 'active',
          },
        },
      },
    });
    return r.successCount;
  } catch {
    return 0;
  }
}

async function emailTo(to: string, msg: AlertText, stopUrl?: string | null): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  const from = process.env.ALERT_FROM_EMAIL?.trim();
  if (!key || !from) return false;
  if (!(await consume('email', 1))) return false;
  const stop = stopUrl ? `\n\nStop these alerts: ${stopUrl}` : '';
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject: msg.title, text: `${msg.body}${stop}\n\n— STEARSafe Vehicle Guard` }),
  }).catch(() => null);
  return !!r?.ok;
}

async function smsTo(to: string, msg: AlertText, vehicleScope: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const service = process.env.TWILIO_MESSAGING_SERVICE_SID?.trim();
  if (!sid || !token || !service) return false;
  if (!(await consume('sms_per_vehicle', 1, vehicleScope))) return false;
  if (!(await consume('sms', 1))) return false;
  const form = new URLSearchParams({ To: to, MessagingServiceSid: service, Body: `${msg.sms} Reply STOP to end.`.slice(0, 320) });
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  }).catch(() => null);
  return !!r?.ok;
}

/**
 * Sends one alert to everyone listed. Each person may get a different text (the lender's has no map
 * unless they may see the location), so recipients come grouped with their own message.
 */
export async function sendAlert(
  groups: { msg: AlertText; to: Recipient[] }[],
  opts: { urgent: boolean; vehicleId: string; kind: string }
): Promise<SendResult> {
  const out: SendResult = { push: 0, email: 0, sms: 0, skipped: [] };
  for (const g of groups) {
    out.push += await pushTo(g.to.map((r) => r.uid).filter(Boolean) as string[], g.msg, { kind: opts.kind, vehicleId: opts.vehicleId }, opts.urgent);
    const emails = new Set<string>();
    const phones = new Set<string>();
    for (const r of g.to) {
      if (r.email && !emails.has(r.email)) {
        emails.add(r.email);
        if (await emailTo(r.email, g.msg, r.stopUrl)) out.email++;
        else out.skipped.push('email');
      }
      // Texts only for urgent alerts: the cost is worth it when a car may be leaving.
      if (r.phone && opts.urgent && !phones.has(r.phone)) {
        phones.add(r.phone);
        if (await smsTo(r.phone, g.msg, opts.vehicleId)) out.sms++;
        else out.skipped.push('sms');
      }
    }
  }
  return out;
}
