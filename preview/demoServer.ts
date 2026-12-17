import { tierFor, nextTier } from '../shared/rewards/tiers';
// Preview only: answers the app's /api calls inside the browser with demo data.
// Fares use STEARSafe's real price list (server/pricing.ts) and taxes its real Schedule C code.
import { tripInsuranceQuote } from '../shared/trip/tripInsurance';
import { store, ts, changed } from './shims/store';
import { quoteCents, driverEarningsCents } from '../server/pricing';
import { buildScheduleC, scheduleCCsv, type TaxTrip } from '../shared/safety/scheduleC';
import { isPriorityJob } from '../shared/safety/dispatchPriority';
import { riderCancelQuote, noShowQuote } from '../shared/trip/cancellation';
import { carShareDisclosures, LIEN_NOTICE, RECALL_RULES, CARSHARE_CONSENT_VERSION, CARSHARE_FEE_PERCENT, bookingMoney } from '../shared/carshare/rules';

const ME = 'jeanell';
// An illustrated stand-in, not a real person.
const DEMO_DRIVER_PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAFAAUADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDi6KKK+jPggooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKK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mdmEwksTLyW4atqL38uBlYFPyp/U+9UKKK86UnJ3Z9NTpxpxUYqyQUUUUiwooooAKKKKACiiigAooooAKKKKACrWnXstjPvj5U8Mh6MKq0UJtO6JnCM4uMldM7u0uYruBZYWyp7dwfQ1NXEadey2M++PlTwyHowrsrWdLm3SaLOxhxkYNejSqqovM+axmDeHldfCyWiiitThCiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKztcvRaWZVSRNKCqY7epz+NKUlFXZpSpurNQjuzI8Q6gZpjbRMREhw/GNzA/wAh/ntWNRRXmTm5u7PrKNGNGChEKKKKk1CiiigAooooAKKKKACiiigAooooAKKKKACiiigArR0XUDZXAWRj9nc/MMZwfUVnUU4ycXdEVacasXCWzPQaKxfDd6Jbf7M5JkjGV91+vt/hW1Xpwkpq6Pk69F0ZuEugUUUVRiFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFFABXFatd/bL55AfkHyp9B/nP410fiC5EGnuobDy/IBx07/p/MVyFceJn9lHuZTQ0dV+iCiiiuU9kKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAms7hrW6jmTkoc49R3H5V3MbrJGrocqwDA+oNcBXTeGLkPavbs3zRnKjj7p/+vn8xXThp2fKeTmtDmgqq3X5G3RRRXaeAFFFFABRRRQAUUUUAFFFFABRRRQAUUUUAFFFIzBVLMQFAySegFAzlvE05kvxEM7Yl6Edzz/LFZFPmkM00kjABnYscdMk0yvLnLmk2fX0KfsqcYdgoooqTUKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKv6HOYNTi67XPlkAdc9P1xVCinF8ruRUgqkHB9T0GiobOb7RaQy5Ul1BO3pnuPzqavVTvqfHyTi2mFFFFBIUUUUAFFFFABRRRQAUUUUAFFFFABVPWJPK0y4bGcrt6+vH9auVk+J3ZdNAU4DyBW9xgn+YFRUdotm+Gjz1orzOUooorzD64KKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigAooooAKKKKACiiigDrfDcnmaYq4x5bFevXv/WtSsDwm7GO5Qn5VKsB7nOf5Ct+vSou8EfK42PJXkvP89QooorQ5Aooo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';
const now = Date.now();
const H = 3_600_000;
const DTW = { label: 'Detroit Metro Airport (DTW)', lat: 42.2124, lng: -83.3534 };
const places = {
  campus: { label: 'Campus Martius, Detroit', lat: 42.3316, lng: -83.0466 },
  henryFord: { label: 'Henry Ford Hospital, W Grand Blvd', lat: 42.3672, lng: -83.0846 },
  eastern: { label: 'Eastern Market, Detroit', lat: 42.3487, lng: -83.0412 },
  dearborn: { label: 'Fairlane Town Center, Dearborn', lat: 42.3184, lng: -83.2215 },
  toledo: { label: 'Port of Toledo, OH', lat: 41.6639, lng: -83.5552 },
  lansing: { label: 'Lansing, MI', lat: 42.7325, lng: -84.5555 },
};

function job(id: string, type: string, status: string, pickup: any, dropoff: any, miles: number, minutes: number, extra: Record<string, any> = {}) {
  const fareCents = quoteCents(type as any, miles, minutes);
  store.jobs[id] = {
    type, status, pickup, dropoff, miles, minutes, fareCents,
    driverEarningsCents: driverEarningsCents(fareCents),
    paymentStatus: 'paid', riderId: 'rider-demo', riderName: 'Tasha W.', driverId: null,
    createdAt: ts(now - 20 * 60_000), requestedAtMs: now - 5 * 60_000,
    priority: isPriorityJob({ type, pickup, dropoff }),
    ...extra,
  };
}

export function seed() {
  store.users[ME] = {
    name: 'Jeanell Land', phone: '(313) 555-0100', email: 'jeanell@stearsafe.com',
    roles: { rider: true, driver: true }, driverStatus: 'approved', identityVerified: true,
    requestedDriverTypes: ['ride', 'medical_courier', 'escort', 'freight'],
    approvedDriverTypes: ['ride', 'medical_courier', 'escort', 'freight'],
    vehicle: { make: 'Ford', model: 'Explorer', color: 'Black', plate: 'STEAR1', year: 2024 },
    franchiseId: 'detroit-west',
  };
  // Open jobs drivers can take
  job('open1', 'ride', 'requested', places.campus, places.eastern, 2.1, 9);
  job('open2', 'medical_courier', 'requested', places.henryFord, places.dearborn, 11.4, 22, { riderName: 'Henry Ford Health lab' });
  job('open3', 'escort', 'requested', places.toledo, places.lansing, 118, 140, { riderName: 'Great Lakes Heavy Haul' });
  job('open4', 'ride', 'requested', places.campus, DTW, 21.3, 28);
  // Jeanell's upcoming scheduled ride (as a rider)
  job('mine1', 'ride', 'requested', places.campus, DTW, 21.3, 28, { riderId: ME, riderName: 'Jeanell Land', scheduledForMs: now + 26 * H, createdAt: ts(now - 2 * H) });
  // Completed driver history for the tax summary
  const done: [string, string, any, any, number, number, number][] = [
    ['d1', 'ride', places.campus, places.eastern, 2.4, 10, 3],
    ['d2', 'ride', places.eastern, DTW, 22, 30, 7],
    ['d3', 'medical_courier', places.henryFord, places.dearborn, 11, 22, 12],
    ['d4', 'escort', places.toledo, places.lansing, 118, 140, 20],
  ];
  for (const [id, type, p, d, mi, min, daysAgo] of done) {
    job(id, type, 'completed', p, d, mi, min, {
      driverId: ME, driverName: 'Jeanell Land', completedAt: ts(now - daysAgo * 24 * H), createdAt: ts(now - daysAgo * 24 * H - H),
      tax: { pickupMiles: 1.8, tripMiles: mi, milesMeasured: true, tollsCents: type === 'escort' ? 450 : 0, parkingCents: type === 'ride' && mi > 20 ? 600 : 0 },
    });
  }
  // Jeanell's past rides as a rider (receipt, rate and tip)
  job('r1', 'ride', 'completed', places.eastern, places.campus, 2.1, 9, {
    riderId: ME, riderName: 'Jeanell', driverId: 'driver-demo', driverName: 'Marcus', driverVehicle: 'Gray 2023 Chevrolet Malibu', driverPlate: 'DMO 4417',
    in_progressAtMs: now - 26 * H, completedAt: ts(now - 26 * H + 11 * 60_000), createdAt: ts(now - 26 * H - 10 * 60_000),
    tax: { tripMiles: 2.3, milesMeasured: true },
  });
  job('r2', 'ride', 'completed', places.campus, places.henryFord, 4.6, 14, {
    riderId: ME, riderName: 'Jeanell', driverId: 'driver-demo2', driverName: 'Dana', driverVehicle: 'White 2022 Toyota Camry', driverPlate: 'DMO 2290',
    in_progressAtMs: now - 6 * 24 * H, completedAt: ts(now - 6 * 24 * H + 16 * 60_000), createdAt: ts(now - 6 * 24 * H - H),
    rating: { stars: 5, compliments: ['Safe driving'], comment: '', atMs: now - 6 * 24 * H }, tip: { cents: 300, status: 'paid' },
    tax: { tripMiles: 4.8, milesMeasured: true },
  });
  store.vehicles.v1 = {
    id: 'v1', nickname: 'Daily driver', make: 'Ford', model: 'Explorer', year: 2024, plate: 'STEAR1', vinLast6: '4K2219',
    guard: { paired: true, tier: 'bt', moduleId: 'GUARD-0042' }, locked: false, lockReason: null, restartHold: null,
    pendingCommandId: null, stolen: false, policeReportNumber: null,
    lastEvent: { type: 'park', atMs: now - 40 * 60_000, lat: 42.3316, lng: -83.0466, accuracyM: 6, speedMph: 0 },
    startEvent: { type: 'start', atMs: now - 70 * 60_000, lat: 42.3672, lng: -83.0846, accuracyM: 8, speedMph: 0 },
    parkEvent: { type: 'park', atMs: now - 40 * 60_000, lat: 42.3316, lng: -83.0466, accuracyM: 6, speedMph: 0 },
    grants: [{ id: 'g1', partnerOrgId: 'p-ins', partnerName: 'Great Lakes Mutual (demo insurer)', partnerType: 'insurer', allowLock: false, createdAtMs: now - 30 * 24 * H }],
    access: [{ who: 'p-ins', whoName: 'Great Lakes Mutual (demo insurer)', action: 'viewed location (stolen report)', atMs: now - 9 * 24 * H }],
  };
}

const safety = {
  hasBaseline: true, baselineSamples: 3, hold: { status: 'none' }, countdownLeftMs: 0,
  due: { due: false, reason: '' }, lastPassAtMs: now - 40 * 60_000, score: 94, tier: 'A', baselineLockedUntilMs: 0,
};
let payoutsSetUp = false;
let inQueue = false;

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function taxTrips(): TaxTrip[] {
  return Object.entries(store.jobs)
    .filter(([, j]) => j.driverId === ME && j.status === 'completed')
    .map(([id, j]) => ({
      id, completedAtMs: j.completedAt.toMillis(), fareCents: j.fareCents, platformFeeCents: j.fareCents - j.driverEarningsCents,
      tipsCents: 0, tollsCents: j.tax.tollsCents, parkingCents: j.tax.parkingCents, pickupMiles: j.tax.pickupMiles, tripMiles: j.tax.tripMiles, milesMeasured: true,
    }));
}
const expenses: { atMs: number; category: any; amountCents: number; businessShare?: number }[] = [
  { atMs: now - 20 * 24 * H, category: 'phone', amountCents: 8500, businessShare: 0.6 },
];

async function route(method: string, url: URL, body: any): Promise<Response> {
  const p = url.pathname;
  // The T.E.A.R.S. feed, as tearschannel.online serves it (sample content; addresses absolute like the real feed).
  if (p === '/api/tears-feed') {
    const abs = (f: string) => new URL(f, window.location.href).toString();
    return ok({
      network: { name: 'T.E.A.R.S. Channel', logo: abs('tears-logo-512.png'), youtube: 'https://www.youtube.com/@T.E.A.R.S.Channel-h3u' },
      live: [
        { id: 'tears-prime', kind: 'live', number: '101', title: 'T.E.A.R.S. Primetime', description: 'Sample live channel', url: abs('tears-preview.mp4'), streamType: 'mp4', thumbnail: abs('tears-logo-512.png'), onAir: true, now: 'Community Hour (sample)' },
        { id: 'real-estate-tv', kind: 'live', number: '102', title: 'T.E.A.R.S. Real Estate & Land', description: 'Sample live channel', url: abs('tears-preview.mp4'), streamType: 'mp4', thumbnail: abs('tears-logo-512.png'), onAir: true, now: 'Lot tours (sample)' },
        { id: 'business-tv', kind: 'live', number: '104', title: 'Business & STEARSafe TV', description: '', url: '', streamType: 'none', thumbnail: abs('tears-logo-512.png'), onAir: false },
      ],
      radio: [{ id: 'tea-radio', kind: 'radio', title: 'TEA Radio', description: 'Sample live station', url: abs('tea-radio-sample.mp3'), streamType: 'mp3', thumbnail: abs('tears-logo-512.png'), onAir: true }],
      rows: [],
    });
  }
  const m = (re: RegExp) => p.match(re);
  await new Promise((r) => setTimeout(r, 250)); // feel like a network call

  {
    const mm = p.match(/^\/api\/v1\/jobs\/([^/]+)\/(driver-location|rider-ready)$/);
    if (mm && store.jobs[mm[1]]) {
      const j = store.jobs[mm[1]];
      if (mm[2] === 'driver-location') j.driverLoc = { lat: body.lat, lng: body.lng, accM: body.accuracy ?? null, atMs: Date.now() };
      else j.riderReadyAtMs = j.riderReadyAtMs || Date.now();
      changed();
      return ok({ ok: true });
    }
  }
  if (p === '/api/v1/rewards') return ok({ rides: 7, tier: tierFor(7), next: nextTier(7), translatorDaysLeft: 0 });
  if (/^\/api\/v1\/jobs\/[^/]+\/split$/.test(p)) return ok({ links: [1, 2].map((i) => ({ id: 's' + i, status: i === 1 ? 'paid' : 'open', link: `#split-${i}`, cents: 1000 })), eachCents: 1000 }, 201);
  if (/^\/api\/v1\/jobs\/[^/]+\/flight$/.test(p)) return ok({ text: 'DL1234 is delayed, now landing 4:35 PM (Terminal McNamara, bags at 7)', flight: { status: 'delayed' } });
  if (p === '/api/v1/driver/pets') return ok({ ok: true, acceptsPets: !!body?.accepts });
  if (p === '/api/v1/safety') return ok(safety);
  if (p === '/api/v1/safety/check' || p === '/api/v1/safety/baseline')
    return ok({ ...safety, result: { verdict: 'pass', points: 95, reasons: [] }, cancelled: false, cleared: false, ok: true });
  if (p === '/api/v1/airport-queue/join') { inQueue = true; return ok({ inQueue: true, position: 1, total: 7 }); }
  if (p === '/api/v1/airport-queue/leave') { inQueue = false; return ok({ ok: true }); }
  if (p === '/api/v1/driver/eligibility') return ok({ enforced: true, eligible: true, reasons: [], renewByMs: now + 300 * 24 * H, background: { status: 'clear' } });
  if (p === '/api/v1/driver/background-check') return ok({ status: 'invited', message: 'Preview: Checkr would open here.' }, 201);
  if (p === '/api/v1/driver/payouts/status') return ok({ setUp: payoutsSetUp, payoutsEnabled: payoutsSetUp, paidNow: 0 });
  if (p === '/api/v1/driver/payouts/setup') { payoutsSetUp = true; return ok({ url: '#payouts-done' }, 201); }

  if (p === '/api/v1/quote') {
    const pickup = body.pickup?.label ? body.pickup : places.campus;
    const dropoff = body.dropoff?.label ? body.dropoff : { label: String(body.dropoff?.label || body.dropoff || 'Detroit') };
    const miles = body.type === 'escort' || body.type === 'freight' ? 120 : 9.6;
    const minutes = Math.round(miles * 2.2);
    const ins = tripInsuranceQuote(miles, minutes, Date.now());
    return ok({ quoteId: 'q1', miles, minutes, fareCents: quoteCents(body.type, miles, minutes), insuranceCents: ins.riderCents, driverInsuranceCents: ins.driverP3Cents, night: ins.night, pickup: { label: pickup.label ?? 'Your location' }, dropoff: { label: dropoff.label ?? String(body.dropoff) } });
  }
  if (p === '/api/v1/jobs' && method === 'POST') {
    const id = 'new' + Math.floor(Math.random() * 1e6);
    job(id, body.type || 'ride', 'requested', places.campus, { label: 'Your destination', lat: 42.35, lng: -83.06 }, 9.6, 21, {
      riderId: ME, riderName: 'Jeanell Land', createdAt: ts(Date.now()), scheduledForMs: body.scheduledForMs ?? null,
    });
    changed();
    return ok({ checkoutUrl: '#paid', jobId: id });
  }
  {
    const t = p.match(/^\/api\/v1\/jobs\/([^/]+)\/(message|rate|tip)$/);
    if (t && store.jobs[t[1]]) {
      const j = store.jobs[t[1]];
      if (t[2] === 'message') {
        const text = String(body.text ?? '').replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/g, '[number removed]').slice(0, 200);
        const from = j.riderId === ME && j.driverId !== ME ? 'rider' : 'driver';
        j.messages = [...(j.messages ?? []), { from, text, atMs: Date.now() }].slice(-40);
        changed();
        // The other side answers in the preview so you can hear it.
        window.setTimeout(() => {
          j.messages = [...j.messages, { from: from === 'rider' ? 'driver' : 'rider', text: from === 'rider' ? 'Got it, see you in a minute.' : 'Okay, coming out now.', atMs: Date.now() }];
          changed();
        }, 2500);
        return ok({ ok: true, text }, 201);
      }
      if (t[2] === 'rate') { j.rating = { stars: body.stars, compliments: body.compliments ?? [], comment: body.comment ?? '', atMs: Date.now() }; changed(); return ok({ ok: true, review: body.stars <= 2 || body.safetyIssue === true }); }
      if (t[2] === 'tip') { j.tip = { cents: body.cents, status: 'paid' }; changed(); return ok({ checkoutUrl: '#tip-paid-in-preview' }, 201); }
    }
  }
  if (p.startsWith('/api/v1/carshare')) return carshare(method, p, body);
  if (p === '/api/v1/profile/photo') { store.users[ME].photo = body.photo; changed(); return ok({ ok: true }); }
  let r = m(/^\/api\/v1\/jobs\/([^/]+)\/(accept|status|report-impaired)$/);
  if (r) {
    const j = store.jobs[r[1]];
    if (!j) return ok({ error: 'Trip not found.' }, 404);
    if (r[2] === 'accept') Object.assign(j, { status: 'accepted', driverId: ME, driverName: 'Jeanell Land', driverVehicle: 'Black Ford Explorer', driverPlate: 'STEAR1', driverPhoto: store.users[ME].photo ?? DEMO_DRIVER_PHOTO, messages: [] });
    if (r[2] === 'accept') j.acceptedAtMs = Date.now();
    if (r[2] === 'status' && (body.status === 'cancelled' || body.status === 'no_show')) {
      const noShow = body.status === 'no_show';
      const q = noShow ? noShowQuote(j, Date.now()) : { allowed: true, ...riderCancelQuote(j, Date.now(), body.reason) };
      if (noShow && !q.allowed) return ok({ error: `Please wait ${Math.ceil(((q as any).waitLeftMs || 0) / 60000)} more minute(s) before marking a no-show.` }, 409);
      const feeCents = j.paymentStatus === 'paid' ? q.feeCents : 0;
      Object.assign(j, { status: 'cancelled', paymentStatus: feeCents > 0 ? 'partially_refunded' : 'refunded', cancellation: { by: noShow ? 'driver_no_show' : 'rider', reason: body.reason ?? null, feeCents, why: (q as any).why ?? 'No-show after 10 minutes.' } });
      changed();
      return ok({ ok: true, feeCents });
    }
    if (r[2] === 'status' && body.status === 'completed' && ['medical_courier', 'freight'].includes(j.type) && !String(body.delivery?.receivedBy ?? '').trim()) return ok({ error: 'Enter the name of the person who received the delivery.' }, 400);
    if (r[2] === 'status') Object.assign(j, { status: body.status, [`${body.status}AtMs`]: Date.now(), ...(body.delivery?.receivedBy ? { delivery: { receivedBy: body.delivery.receivedBy, atMs: Date.now() } } : {}), ...(body.status === 'completed' ? { completedAt: ts(Date.now()), tax: { pickupMiles: 1, tripMiles: j.miles, milesMeasured: true, tollsCents: 0, parkingCents: 0 } } : {}) });
    if (r[2] === 'report-impaired') return ok({ ok: true, message: 'Preview: the driver would be held off STEARSafe until review.' });
    changed();
    return ok({ ok: true });
  }
  if (p === '/api/v1/profile') { Object.assign(store.users[ME], { name: body.name, phone: body.phone, vehicle: body.vehicle ?? store.users[ME].vehicle }); changed(); return ok({ ok: true }); }
  if (p === '/api/v1/tax/expenses') { expenses.push({ atMs: Date.now(), category: body.category, amountCents: body.amountCents, businessShare: body.businessShare }); return ok({ id: 'e' }, 201); }
  if (p === '/api/v1/tax/schedule-c') {
    const year = Number(url.searchParams.get('year')) || new Date().getFullYear();
    const summary = buildScheduleC(year, taxTrips(), expenses, { method: url.searchParams.get('method') === 'actual' ? 'actual' : 'standard', mpg: Number(url.searchParams.get('mpg')) || 25 });
    if (url.searchParams.get('format') === 'csv') return new Response(scheduleCCsv(summary, taxTrips()), { headers: { 'Content-Type': 'text/csv' } });
    return ok({ summary, trips: 4, expenses: expenses.length });
  }
  if (p === '/api/v1/franchise/dashboard') {
    const done = Object.entries(store.jobs).filter(([, j]) => j.status === 'completed');
    const fee = done.reduce((s, [, j]) => s + j.fareCents - j.driverEarningsCents, 0);
    return ok({
      territory: { name: 'Detroit West (demo)', radiusMiles: 10, sharePct: 40 }, month: url.searchParams.get('month'),
      jobs: done.length, byType: {}, grossCents: done.reduce((s, [, j]) => s + j.fareCents, 0), platformFeeCents: fee, franchiseCents: Math.floor(fee * 0.4),
      recent: done.map(([id, j]) => ({ jobId: id, type: j.type, completedAtMs: j.completedAt.toMillis(), fareCents: j.fareCents, franchiseCents: Math.floor((j.fareCents - j.driverEarningsCents) * 0.4) })),
    });
  }
  if (p === '/api/v1/vehicles' && method === 'GET') return ok({ vehicles: Object.values(store.vehicles) });
  if (p === '/api/v1/partners') return ok({ partners: [{ id: 'p-ins', name: 'Great Lakes Mutual (demo insurer)' }, { id: 'p-cu', name: 'Motor City Credit Union (demo)' }] });
  if (p === '/api/v1/partner/vehicles') return ok({ org: { name: 'Demo partner', type: 'insurer' }, vehicles: [] });
  r = m(/^\/api\/v1\/vehicles\/([^/]+)\/(lock|unlock)$/);
  if (r) {
    const v = store.vehicles[r[1]];
    v.locked = r[2] === 'lock';
    v.lockReason = v.locked ? 'owner' : null;
    return ok({ status: 'pending', message: r[2] === 'lock' ? 'Preview: lock sent to the Guard module. It locks only while parked with the engine off.' : 'Unlocked.' });
  }
  if (p === '/api/v1/handoffs/mine') return ok({ handoffs: [] });
  if (p === '/api/v1/safe-home') return ok({ hold: { status: 'none' }, vehicles: [] });
  r = m(/^\/api\/v1\/vehicles\/([^/]+)\/alerts$/);
  if (r) {
    const t = Date.now();
    return ok({
      ownerAlert: { phone: '(313) •••-0100', email: 'j•••@example.com' },
      contacts: [
        { id: 'c1', name: 'Aunt Pat', role: 'proxy', status: 'active', phone: '(313) •••-0111', email: 'p•••@example.com', sms: true, emailOn: true },
        { id: 'c2', name: 'Marcus', role: 'co_owner', status: 'active', phone: '(248) •••-0145', email: null, sms: true, emailOn: false },
        { id: 'c3', name: 'Lee', role: 'driver', status: 'invited', phone: '(313) •••-0122', email: null, sms: false, emailOn: false },
      ],
      recent: [
        { id: 'a2', kind: 'moved_engine_off', atMs: t - 26 * 60_000, people: 3, lenders: 0 },
        { id: 'a1', kind: 'module_unplugged', atMs: t - 3 * 86_400_000, people: 3, lenders: 0 },
      ],
      heartbeat: { lastMs: t - 3 * 60_000, silent: false },
    });
  }
  if (/^\/api\/v1\/vehicles\/[^/]+\/alert-contacts$/.test(p) && method === 'POST') return ok({ id: 'c9', inviteLink: 'https://stearsafe.com/?alertInvite=demo', expiresInDays: 14 });
  if (p.startsWith('/api/v1/vehicles')) return ok({ ok: true, command: null, vehicles: Object.values(store.vehicles) });
  if (p.startsWith('/api/v1/verification') || p.startsWith('/api/verification')) return ok({ status: 'verified' });
  if (p === '/api/v1/sos' || p === '/api/sos/alert') return ok({ ok: true, message: 'Preview: SOS alert. In the real app, call 911 first.' });
  if (p === '/api/v1/account/delete') return ok({ ok: true });
  // Languages (preview: translation is simulated with a language tag; the real app uses Google Cloud Translation).
  if (p === '/api/v1/profile/language') { store.users[ME].language = body.language; return ok({ language: body.language }); }
  if (p === '/api/v1/translate/local') return ok({ where: { country: 'US', state: 'MI', county: 'Wayne County' }, top: ['en', 'ar', 'es', 'bn', 'zh'] });
  if (p === '/api/v1/translate') {
    if (body.purpose === 'pass' && !(demoPassUntil > Date.now())) return ok({ error: 'The conversation translator needs a Translator Day Pass ($25 a day).' }, 402);
    return ok({ text: body.to === 'en' ? String(body.text) : `(${body.to}) ${body.text}`, to: body.to });
  }
  if (p === '/api/v1/translator-pass') return ok({ activeUntilMs: demoPassUntil > Date.now() ? demoPassUntil : null, centsPerDay: 2500 });
  if (p === '/api/v1/translator-pass/checkout') { demoPassUntil = Date.now() + Number(body.days || 1) * 86_400_000; return ok({ url: window.location.href }); }
  if (p.startsWith('/api/v1/verify-driver/')) return ok({ valid: true, firstName: 'Marcus', vehicle: 'Silver Toyota Camry', yourTrip: 'yes', plate: 'STR 4821', photo: null });
  if (p === '/api/v1/partner-links' && method === 'GET') return ok({ links: [{ partnerId: 'p1', partnerName: 'Motor City Medical Rides (demo)', sinceMs: Date.now() - 86400000 * 12 }] });
  if (p.startsWith('/api/v1/admin/')) return ok({ error: 'Staff only.' }, 403);
  if (p === '/api/v1/driver-sign') return ok({ url: 'https://stearsafe.com/?verifyDriver=preview', token: 'preview', expiresInMs: 900000 });
  // Family & company groups (preview: a sample family with one ride waiting for approval).
  if (p === '/api/v1/groups/mine') return ok({ group: demoGroup, pending: demoGroup ? demoPending : [] });
  if (p === '/api/v1/groups' && method === 'POST') {
    demoGroup = { id: 'g1', kind: body.kind === 'company' ? 'company' : 'family', name: String(body.name || 'My family'), myRole: 'owner', cap: body.kind === 'company' && Number(body.employeeCount) >= 50 ? null : body.kind === 'company' ? 49 : 5, hasCard: true, cardLast4: '4242', monthlyLimitCents: 40000, spentThisMonthCents: 11250,
      members: [{ uid: ME, role: 'owner', name: 'Jordan', monthlyLimitCents: null, spentThisMonthCents: 4500 }, { uid: 'k1', role: 'member', name: 'Maya', monthlyLimitCents: 10000, spentThisMonthCents: 6750 }, { uid: 'k2', role: 'admin', name: 'Andre', monthlyLimitCents: null, spentThisMonthCents: 0 }],
      rules: { familyMaxMembers: 5, maxAdmins: 5, approvalOverCents: 5000, approvalTimeoutMin: 15 } };
    demoPending = [{ jobId: 'pj1', riderName: 'Maya', fareCents: 6400, pickup: 'Wayne State University', dropoff: 'DTW Airport', requestedAtMs: Date.now() - 3 * 60_000 }];
    return ok({ group: demoGroup }, 201);
  }
  if (p.startsWith('/api/v1/groups/approvals/')) { demoPending = []; return ok({ ok: true, status: body.approve ? 'requested' : 'cancelled' }); }
  if (p === '/api/v1/groups/invites') return ok({ link: 'https://stearsafe.com/?joinGroup=preview', text: 'Join my STEARSafe group: https://stearsafe.com/?joinGroup=preview', expiresInDays: 7 }, 201);
  if (p === '/api/v1/groups/card') return ok({ url: window.location.href });
  if (p === '/api/v1/groups/limit') { demoGroup.monthlyLimitCents = body.monthlyLimitCents; return ok({ group: demoGroup }); }
  r = m(/^\/api\/v1\/groups\/members\/([^/]+)\/remove$/);
  if (r) { if (r[1] === ME) demoGroup = null; else demoGroup.members = demoGroup.members.filter((x: any) => x.uid !== r![1]); return ok({ ok: true }); }
  r = m(/^\/api\/v1\/groups\/members\/([^/]+)$/);
  if (r) { demoGroup.members = demoGroup.members.map((x: any) => (x.uid === r![1] ? { ...x, ...(body.role ? { role: body.role } : {}), ...('monthlyLimitCents' in body ? { monthlyLimitCents: body.monthlyLimitCents } : {}) } : x)); return ok({ group: demoGroup }); }
  return ok({ ok: true });
}

let demoPassUntil = 0;
let demoGroup: any = null;
let demoPending: any[] = [];

export function installDemoServer() {
  seed();
  const realFetch = window.fetch.bind(window);
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href);
    if (!url.pathname.startsWith('/api/')) return realFetch(input, init);
    let body: any = {};
    try { body = init?.body ? JSON.parse(String(init.body)) : {}; } catch { /* not JSON */ }
    return route((init?.method || 'GET').toUpperCase(), url, body);
  }) as typeof fetch;
  // Downtown Detroit for "use my location" and GPS mileage.
  const pos = { coords: { latitude: 42.3314, longitude: -83.0458, accuracy: 10, speed: 0, altitude: null, altitudeAccuracy: null, heading: null }, timestamp: Date.now() };
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: (ok: PositionCallback) => setTimeout(() => ok(pos as GeolocationPosition), 100), watchPosition: (ok: PositionCallback) => { ok(pos as GeolocationPosition); return 1; }, clearWatch: () => {} },
  });
}

// Preview buttons for the meet-up check (labelled as simulations in the side panel).
export function simulateDriverArrives() {
  store.jobs['sim-pickup'] = {
    type: 'ride', status: 'arrived', pickup: places.campus, dropoff: places.eastern, miles: 2.1, minutes: 9,
    fareCents: quoteCents('ride' as any, 2.1, 9), driverEarningsCents: driverEarningsCents(quoteCents('ride' as any, 2.1, 9)),
    paymentStatus: 'paid', riderId: ME, riderName: 'Jeanell L.', driverId: 'driver-demo', driverName: 'Marcus D.',
    driverVehicle: 'Gray 2023 Chevrolet Malibu', driverPlate: 'DMO 4417', driverPhoto: DEMO_DRIVER_PHOTO, driverRating: 4.9, messages: [], createdAt: ts(Date.now() - 10 * 60_000), requestedAtMs: Date.now() - 10 * 60_000,
    driverLoc: { lat: 42.33142, lng: -83.04578, accM: 4, atMs: Date.now() },
  };
  changed();
}
export function simulateRiderReady(): boolean {
  const j = Object.values(store.jobs).find((x: any) => x.driverId === ME && ['accepted', 'arrived'].includes(x.status)) as any;
  if (!j) return false;
  j.riderReadyAtMs = Date.now();
  changed();
  return true;
}
export function endSimulatedPickup() {
  delete store.jobs['sim-pickup'];
  changed();
}

// ---- Vehicle Sharing (preview) ----
const cs = {
  listings: {
    l1: { id: 'l1', title: '2022 Toyota Camry', weeklyCents: 35000, area: 'Midtown Detroit', notes: 'Clean, non-smoking. Phone mount included.', status: 'listed', hasGuard: true, ownerFirstName: 'Olivia', ownerId: 'owner-demo' },
    l2: { id: 'l2', title: '2021 Honda Odyssey', weeklyCents: 42000, area: 'Dearborn', notes: 'Seats 7. Good for airport runs.', status: 'listed', hasGuard: false, ownerFirstName: 'Andre', ownerId: 'owner-demo2' },
  } as Record<string, any>,
  bookings: {} as Record<string, any>,
  recallChecked: false,
};
function carshare(method: string, p: string, body: any): Response {
  if (p === '/api/v1/carshare/config') {
    return ok({ enabled: true, feePercent: CARSHARE_FEE_PERCENT, consentVersion: CARSHARE_CONSENT_VERSION, disclosures: carShareDisclosures({ supportPhone: '(313) 510-3610' }), needsPersonalPolicy: true, lienNotice: LIEN_NOTICE, recallRules: RECALL_RULES, supportPhone: '(313) 510-3610' });
  }
  if (p === '/api/v1/carshare/listings' && method === 'GET') return ok({ enabled: true, listings: Object.values(cs.listings).filter((l: any) => l.status === 'listed' && l.ownerId !== ME) });
  if (p === '/api/v1/carshare/mine') {
    const all = Object.values(cs.bookings) as any[];
    return ok({ listings: Object.values(cs.listings).filter((l: any) => l.ownerId === ME), asOwner: all.filter((b) => b.ownerId === ME), asRenter: all.filter((b) => b.renterId === ME) });
  }
  if (p === '/api/v1/carshare/recalls') {
    cs.recallChecked = true;
    return ok({ recalls: [{ campaign: '24V-PREVIEW', component: 'SAMPLE: REAR VIEW CAMERA', summary: 'Sample recall shown in the preview.' }] });
  }
  if (p === '/api/v1/carshare/listings' && method === 'POST') {
    if (!cs.recallChecked) return ok({ error: 'Run the safety recall check first.' }, 409);
    if (!body.recallsRepaired) return ok({ error: 'This vehicle has safety recalls. Confirm every one has been repaired before listing it.' }, 409);
    if (!body.policyAllowsSharing || !body.insurer) return ok({ error: 'Confirm your auto insurer and that your policy allows car sharing during rentals.' }, 400);
    const v = store.vehicles[body.vehicleId];
    cs.listings.mine = { id: 'mine', title: [v?.year, v?.make, v?.model].filter(Boolean).join(' '), weeklyCents: body.weeklyCents, area: body.area, notes: body.notes, status: 'listed', hasGuard: !!v?.guard?.paired, ownerFirstName: 'Jeanell', ownerId: ME };
    // A demo driver asks to rent it a moment later.
    window.setTimeout(() => {
      cs.bookings.req1 = { id: 'req1', listingId: 'mine', title: cs.listings.mine.title, area: body.area, weeks: 2, startMs: Date.now() + 86_400_000, endMs: Date.now() + 15 * 86_400_000, ...bookingMoney(body.weeklyCents, 2), status: 'requested', renterFirstName: 'Marcus', ownerFirstName: 'Jeanell', ownerId: ME, renterId: 'driver-demo', payout: null };
    }, 1500);
    return ok({ id: 'mine' });
  }
  let m = p.match(/^\/api\/v1\/carshare\/listings\/([^/]+)\/(pause|resume)$/);
  if (m && cs.listings[m[1]]) { cs.listings[m[1]].status = m[2] === 'pause' ? 'paused' : 'listed'; return ok({ ok: true }); }
  if (p === '/api/v1/carshare/bookings') {
    const l = cs.listings[body.listingId];
    if (!l) return ok({ error: 'This vehicle is no longer available.' }, 409);
    if (!body.licenseNumber || String(body.licenseNumber).length < 5) return ok({ error: 'Enter your driver license number.' }, 400);
    const id = 'b' + Math.floor(Math.random() * 1e6);
    cs.bookings[id] = { id, listingId: l.id, title: l.title, area: l.area, weeks: body.weeks, startMs: body.startMs, endMs: body.startMs + body.weeks * 7 * 86_400_000, ...bookingMoney(l.weeklyCents, body.weeks), status: 'requested', renterFirstName: 'Jeanell', ownerFirstName: l.ownerFirstName, ownerId: l.ownerId, renterId: ME, payout: null };
    window.setTimeout(() => { cs.bookings[id].status = 'awaiting_payment'; cs.bookings[id].checkoutUrl = '#rental-paid-in-preview'; }, 1500);
    return ok({ id }, 201);
  }
  m = p.match(/^\/api\/v1\/carshare\/bookings\/([^/]+)\/(approve|decline|cancel|return)$/);
  if (m && cs.bookings[m[1]]) {
    const b = cs.bookings[m[1]];
    b.status = { approve: 'active', decline: 'declined', cancel: 'cancelled', return: 'returned' }[m[2] as 'approve'];
    if (m[2] === 'approve' && cs.listings[b.listingId]) cs.listings[b.listingId].status = 'rented';
    if (m[2] === 'return' && cs.listings[b.listingId]) cs.listings[b.listingId].status = 'paused';
    return ok({ ok: true });
  }
  return ok({ ok: true });
}

