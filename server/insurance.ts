// STEARSafe Insurance routes. The app only collects a consented quote request for the licensed agency.
// The option is off (503) until INSURANCE_AGENCY_NAME, INSURANCE_AGENCY_LICENSE and INSURANCE_PRODUCER_NAME are set.
import type { Express, Request, Response } from 'express';
import { firebase, send, requireUser } from './v1.ts';
import { agencyConfig, consentText, validateQuoteRequest, underDailyLimit, CONSENT_VERSION, INSURANCE_LINES } from '../shared/insurance/quote.ts';

export function registerInsuranceRoutes(app: Express) {
  // Public: is the option on, and who is the licensed agency (shown on the screen).
  app.get('/api/v1/insurance/config', (_req: Request, res: Response) => {
    const cfg = agencyConfig(process.env);
    if (!cfg.enabled) return send(res, 200, { enabled: false, lines: INSURANCE_LINES });
    send(res, 200, { ...cfg, lines: INSURANCE_LINES, consentVersion: CONSENT_VERSION, consentText: consentText(cfg.agencyName) });
  });

  // Signed-in user: send a quote request to the agency.
  app.post('/api/v1/insurance/quote-request', async (req: Request, res: Response) => {
    const cfg = agencyConfig(process.env);
    if (!cfg.enabled) return send(res, 503, { error: 'STEARSafe Insurance opens once the agency license is in place.' });
    const user = await requireUser(req, res);
    if (!user) return;
    const v = validateQuoteRequest(req.body);
    if (!v.ok) return send(res, 400, { error: v.error });
    const { db } = firebase()!;
    const now = Date.now();
    const recent = await db.collection('insuranceQuoteRequests').where('uid', '==', user.uid).get();
    const times = recent.docs.map((d: { data(): { createdAtMs?: number } }) => d.data().createdAtMs ?? 0);
    if (!underDailyLimit(times, now)) return send(res, 429, { error: 'You’ve sent several requests today. The agency will contact you soon.' });
    const ref = await db.collection('insuranceQuoteRequests').add({
      uid: user.uid,
      ...v.value,
      consent: { ...v.value.consent, text: consentText(cfg.agencyName), atMs: now },
      agency: { name: cfg.agencyName, license: cfg.agencyLicense },
      status: 'new',
      createdAtMs: now,
    });
    send(res, 200, { ok: true, id: ref.id, message: `${cfg.agencyName} will contact you by ${v.value.contact.method}.` });
  });
}
