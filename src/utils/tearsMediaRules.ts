/**
 * T.E.A.R.S. Channel & TEA Radio — Honest Advertising, Price Blocker, Shout-Outs & Schedule Rules
 *
 * Rules enforced:
 * 1. Zero prices anywhere on ad packages. Any dollar amount typed into an ad package is flagged and blocked.
 * 2. Ad requests open in the advertiser's own email client addressed to support@tearschannel.online.
 * 3. Meeting booking button stays hidden until TEARSAFE_MEETING_PORTAL_URL is configured; until then,
 *    the form tells advertisers we will reply to set up the meeting.
 * 4. Community shout-outs are free, max 280 characters, block links and phone numbers, and require approval before airing.
 * 5. Program guide hides empty schedules (all channels start empty until real show times are added).
 */

export type AdPackageId = 'spot_30s' | 'spot_60s' | 'title_sponsor' | 'custom';
export type AdChannelTarget = 'tv' | 'radio' | 'both';

export interface AdPackageOption {
  id: AdPackageId;
  label: string;
  summary: string;
}

export interface AdQuoteRequest {
  packageId: AdPackageId;
  customPackageName?: string;
  businessName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  channel: AdChannelTarget;
  meetingTimes: string;
  notes?: string;
}

export interface ChannelScheduleSlot {
  id: string;
  channelId: 'tears_tv' | 'tea_radio' | 'creator_cinema';
  channelName: string;
  showTitle: string;
  host: string;
  startTime: string;
  endTime: string;
}

/**
 * Set this URL once the TEARSafe meeting booking portal is live.
 * When empty, no "Schedule a meeting" button is shown and the form notes we will reply by email.
 */
export const TEARSAFE_MEETING_PORTAL_URL = '';

export const TEARS_AD_CONTACT_EMAIL = 'support@tearschannel.online';

export const AD_PACKAGE_OPTIONS: AdPackageOption[] = [
  {
    id: 'spot_30s',
    label: '30-Second Spot',
    summary: 'Short commercial placement across T.E.A.R.S. Channel TV, TEA Radio, or both.',
  },
  {
    id: 'spot_60s',
    label: '60-Second Spot',
    summary: 'Full-length featured spotlight for Detroit businesses and community announcements.',
  },
  {
    id: 'title_sponsor',
    label: 'Title Sponsor',
    summary: 'Featured show or segment sponsorship with on-air mention and community recognition.',
  },
  {
    id: 'custom',
    label: 'Custom Campaign',
    summary: 'Tailored multi-channel sponsorship package designed during a direct consultation.',
  },
];

/**
 * All three channel schedules are empty right now; the program guide stays hidden
 * until real show times are published.
 */
export const CHANNEL_PROGRAM_SCHEDULES: Record<
  'tears_tv' | 'tea_radio' | 'creator_cinema',
  ChannelScheduleSlot[]
> = {
  tears_tv: [],
  tea_radio: [],
  creator_cinema: [],
};

/**
 * Blocks dollar amounts / currency pricing from appearing inside any ad package text.
 */
export function hasBlockedDollarPrice(text: string): boolean {
  const value = String(text || '');
  if (!value.trim()) return false;
  // Matches $10, $1,250.00, USD 50, 50 dollars, 25 bucks, etc.
  const pricePatterns = [
    /\$\s*\d/,
    /\b(?:usd|us\$)\s*\d/i,
    /\b\d+(?:[.,]\d+)?\s*(?:dollars?|bucks|usd)\b/i,
    /\b(?:per\s+(?:spot|month|week|day|airing))\s*[:=-]?\s*\$?\d/i,
  ];
  return pricePatterns.some((rx) => rx.test(value));
}

/**
 * Filters ad packages so any package containing a dollar amount is blocked from rendering.
 */
export function getSafeAdPackages(packages: AdPackageOption[] = AD_PACKAGE_OPTIONS): AdPackageOption[] {
  return packages.filter(
    (pkg) => !hasBlockedDollarPrice(pkg.label) && !hasBlockedDollarPrice(pkg.summary)
  );
}

/**
 * Validates free community shout-outs:
 * - Required, <= 280 characters
 * - No links/URLs/domains
 * - No phone numbers (7+ digits with or without separators)
 */
export function validateShoutoutText(raw: string): { ok: boolean; error?: string; cleaned: string } {
  const cleaned = String(raw || '').trim();
  if (!cleaned) {
    return { ok: false, error: 'Write a short shout-out message first.', cleaned };
  }
  if (cleaned.length > 280) {
    return {
      ok: false,
      error: `Shout-outs are limited to 280 characters (currently ${cleaned.length}).`,
      cleaned,
    };
  }

  // Block links (http://, https://, www., or domain.tld like example.com)
  const linkPattern =
    /(?:https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|org|net|io|co|gov|edu|tv|fm|me|app|online|shop|biz|info)\b)/i;
  if (linkPattern.test(cleaned)) {
    return {
      ok: false,
      error: 'Links and website addresses are not allowed in community shout-outs.',
      cleaned,
    };
  }

  // Block phone numbers (7+ digits across a phone-like sequence)
  const phonePattern = /(?:\+?\d[\d\s().-]{5,}\d)/;
  const phoneMatch = cleaned.match(phonePattern);
  if (phoneMatch && phoneMatch[0].replace(/\D/g, '').length >= 7) {
    return {
      ok: false,
      error: 'Phone numbers are not allowed in community shout-outs.',
      cleaned,
    };
  }

  return { ok: true, cleaned };
}

/**
 * Builds a pre-filled mailto: URL addressed to support@tearschannel.online.
 * Rejects any ad package label containing a dollar price.
 */
export function buildAdRequestMailto(request: AdQuoteRequest): {
  ok: boolean;
  error?: string;
  mailtoUrl?: string;
  subject?: string;
  body?: string;
} {
  const selectedPkg = AD_PACKAGE_OPTIONS.find((p) => p.id === request.packageId);
  const pkgLabel =
    request.packageId === 'custom' && request.customPackageName?.trim()
      ? `Custom: ${request.customPackageName.trim()}`
      : selectedPkg?.label || 'Custom Campaign';

  if (
    hasBlockedDollarPrice(pkgLabel) ||
    hasBlockedDollarPrice(request.customPackageName || '') ||
    hasBlockedDollarPrice(request.notes || '')
  ) {
    return {
      ok: false,
      error:
        'Content check blocked: dollar amounts are not allowed in T.E.A.R.S. ad packages. Remove any price figures and we will discuss custom terms directly in our meeting.',
    };
  }

  if (!request.businessName.trim() || !request.contactName.trim() || !request.contactEmail.trim()) {
    return {
      ok: false,
      error: 'Please enter your business name, contact name, and email address.',
    };
  }

  const channelLabel =
    request.channel === 'tv'
      ? 'T.E.A.R.S. Channel TV'
      : request.channel === 'radio'
      ? 'TEA Radio'
      : 'Both (T.E.A.R.S. Channel TV & TEA Radio)';

  const subject = `T.E.A.R.S. Advertising Inquiry — ${pkgLabel} (${request.businessName.trim()})`;
  const lines = [
    'Hello T.E.A.R.S. Channel Team,',
    '',
    'I would like to request information and schedule a conversation about advertising:',
    '',
    `Package Interest: ${pkgLabel}`,
    `Channel: ${channelLabel}`,
    `Business Name: ${request.businessName.trim()}`,
    `Contact Name: ${request.contactName.trim()}`,
    `Contact Email: ${request.contactEmail.trim()}`,
    `Contact Phone: ${request.contactPhone.trim() || 'Not provided'}`,
    `Good Meeting Times: ${request.meetingTimes.trim() || 'Flexible — please reply with options'}`,
  ];

  if (request.notes?.trim()) {
    lines.push('', `Additional Notes: ${request.notes.trim()}`);
  }

  lines.push('', 'Sent via T.E.A.R.S. Channel / STEARSafe App');

  const body = lines.join('\n');
  const mailtoUrl = `mailto:${TEARS_AD_CONTACT_EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  return { ok: true, mailtoUrl, subject, body };
}
