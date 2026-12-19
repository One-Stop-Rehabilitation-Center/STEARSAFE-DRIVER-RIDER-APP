// The STEARSafe family of apps and the links between them.
// The same file is copied into every app (STEARSafe, T.E.A.R.S. Channel, The Jeanell Land Odyssey),
// so each app can open the others at the right place. Change addresses here and copy it again.

export type FamilyAppId = 'stearsafe' | 'tears' | 'odyssey' | 'tearsafe';

export type FamilyApp = {
  id: FamilyAppId;
  name: string;
  tagline: string;
  url: string; // empty while the app is not live
  status: 'live' | 'coming';
};

export const FAMILY: FamilyApp[] = [
  { id: 'stearsafe', name: 'STEARSafe', tagline: 'Safe rides, freight, escorts and medical courier', url: 'https://stearsafe.com', status: 'live' },
  { id: 'tears', name: 'T.E.A.R.S. Channel & TEA Radio', tagline: 'Detroit TV and radio, free', url: 'https://tearschannel.online', status: 'live' },
  { id: 'odyssey', name: 'The Jeanell Land Odyssey', tagline: 'Learning game from One Stop Rehabilitation Center', url: 'https://academy.onestoprehabilitationcenters.org', status: 'live' },
  { id: 'tearsafe', name: 'TEARSafe', tagline: 'Safe social media and live broadcasting', url: '', status: 'coming' },
];

/**
 * One Stop Rehabilitation Center, a 501(c)(3) nonprofit, partners with every company in the family and receives
 * all donations made through any of the apps. Giving opens One Stop's own website in the browser (not an in-app
 * payment), which keeps the apps inside Apple's and Google's store rules until One Stop is approved to take
 * donations in apps (Apple: a Candid Seal of Transparency).
 */
export const ONE_STOP = {
  name: 'One Stop Rehabilitation Center',
  tagline: 'Our nonprofit partner, a 501(c)(3) public charity (EIN 85-3488624). Donations fund One Stop’s opening: its building, staff and programs. Every gift goes to One Stop through Givebutter and is tax-deductible as the law allows.',
  /** From One Stop's IRS determination letter (Letter 947, Dec 23, 2020): 501(c)(3), public charity 509(a)(2), gifts deductible. */
  ein: '85-3488624',
  /** Shown while One Stop is not open yet and has no donation page. */
  openingSoonTagline: 'Our nonprofit partner is opening soon: job training, rides to work, meals, housing help and childcare for Detroit families. Get updates on opening day and how to give.',
  url: 'https://onestoprehabilitationcenters.org',
  contactEmail: 'onestoprehabilitation@gmail.com',
  /**
   * Turn this on only once One Stop has its own live donation page (set giveUrl to it) and its Michigan charitable
   * solicitation registration is in order. Until then the card asks people to sign up for updates instead of giving.
   */
  acceptingGifts: true,
  /** One Stop's donation page on Givebutter (given by Jeanell, Dec 11, 2026). */
  giveUrl: 'https://givebutter.com/Onestoprehabilitationcenters',
};

/** Opens One Stop's donation page, noting which app the donor came from. */
export function giveLink(from?: FamilyAppId, base = ONE_STOP.giveUrl): string {
  return withFrom(base, from);
}

/** What every app's One Stop card shows: "Give" when gifts are open, "Get updates" (One Stop's site, with its sign-up) before. */
export function oneStopCard(from?: FamilyAppId, open = ONE_STOP.acceptingGifts): { title: string; text: string; href: string; cta: string } {
  if (open) return { title: `Give to ${ONE_STOP.name}`, text: ONE_STOP.tagline, href: giveLink(from), cta: 'Give' };
  // One Stop's own site (confirmed by Jeanell) has a "Stay in Touch" sign-up; its Donate button isn't connected yet.
  return {
    title: `${ONE_STOP.name}: opening soon`,
    text: ONE_STOP.openingSoonTagline,
    href: withFrom(ONE_STOP.url, from),
    cta: 'Get updates',
  };
}

/** The feed every app reads for live channels, radio and videos. */
export const TEARS_FEED_URL = 'https://tearschannel.online/api/feed.json';

const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/;

function withFrom(url: string, from?: FamilyAppId): string {
  if (!from) return url;
  const u = new URL(url);
  u.searchParams.set('from', from);
  return u.toString();
}

/** Opens T.E.A.R.S. Channel on a channel or video (by its id in the feed), or on TEA Radio. */
export function tearsLink(target: { play?: string; radio?: boolean } = {}, from?: FamilyAppId, base = FAMILY[1].url): string {
  const u = new URL(base.replace(/\/+$/, '') + '/');
  if (target.play && SAFE_ID.test(target.play)) u.searchParams.set('play', target.play);
  if (from) u.searchParams.set('from', from);
  if (target.radio) u.hash = 'radio';
  return u.toString();
}

/** Opens STEARSafe, optionally on booking a given service. */
export function stearsafeLink(service?: 'ride' | 'freight' | 'escort' | 'medical_courier', from?: FamilyAppId, base = FAMILY[0].url): string {
  const u = new URL(base.replace(/\/+$/, '') + '/');
  if (service) u.searchParams.set('book', service);
  return withFrom(u.toString(), from);
}

export function odysseyLink(from?: FamilyAppId, base = FAMILY[2].url): string {
  return withFrom(base.replace(/\/+$/, '') + '/', from);
}

/** The other live apps, for a "More from our family" menu. */
export function otherApps(current: FamilyAppId): FamilyApp[] {
  return FAMILY.filter((a) => a.id !== current);
}

/** Reads ?play=<id> and #radio from an address, for deep links arriving from another app. */
export function readDeepLink(href: string): { play: string | null; radio: boolean; book: string | null; from: string | null } {
  try {
    const u = new URL(href);
    const play = u.searchParams.get('play');
    const book = u.searchParams.get('book');
    return {
      play: play && SAFE_ID.test(play) ? play : null,
      radio: u.hash === '#radio',
      book: book && ['ride', 'freight', 'escort', 'medical_courier'].includes(book) ? book : null,
      from: u.searchParams.get('from'),
    };
  } catch {
    return { play: null, radio: false, book: null, from: null };
  }
}

/** Minimal shape of the T.E.A.R.S. feed that other apps use. */
export type SharedFeedItem = { id: string; kind: string; title: string; description: string; url: string; streamType: string; thumbnail: string; onAir: boolean; number?: string; now?: string; next?: string };
export type SharedFeed = { network: { name: string; logo: string; youtube?: string }; live: SharedFeedItem[]; radio: SharedFeedItem[]; rows: { title: string; items: SharedFeedItem[] }[] };

/** Checks a downloaded feed and returns only what is safe to show: https media, known kinds. */
export function cleanFeed(raw: unknown): SharedFeed | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SharedFeed>;
  if (!r.network || !Array.isArray(r.live) || !Array.isArray(r.radio)) return null;
  const sameOrigin = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) ? location.origin + '/' : null;
  const okUrl = (u: unknown) => typeof u === 'string' && (u === '' || u.startsWith('https://') || (!!sameOrigin && u.startsWith(sameOrigin)));
  const okItem = (i: SharedFeedItem) => i && typeof i.id === 'string' && typeof i.title === 'string' && okUrl(i.url) && okUrl(i.thumbnail);
  return {
    network: { name: String(r.network.name ?? 'T.E.A.R.S. Channel'), logo: okUrl(r.network.logo) ? String(r.network.logo) : '', youtube: r.network.youtube },
    live: r.live.filter(okItem),
    radio: r.radio.filter(okItem),
    rows: (Array.isArray(r.rows) ? r.rows : []).map((row) => ({ title: String(row.title), items: (row.items ?? []).filter(okItem) })).filter((row) => row.items.length),
  };
}
