// STEARSafe Driver Privacy Identity & Local State/ZIP-3 Safety Color Code Engine
// Mirrors T.E.A.R.S.afe Social Media privacy rules:
// - NEVER expose driver full first + last name publicly (First Name + Last Initial ONLY)
// - Assign deterministic Color + Number safety code using Local State + last 3 digits of ZIP code

export interface DriverSafetyColor {
  id: string;
  name: string;
  hex: string;
  dotClass: string;
  badgeClass: string;
}

export interface DriverZoneIdentity {
  stateCode: string;
  zipLast3: string;
  zoneCode: string; // e.g., "MI-201"
  colorName: string; // e.g., "COBALT"
  colorHex: string;
  dotClass: string;
  badgeClass: string;
  codeLabel: string; // e.g., "COBALT · MI-201"
}

export interface DriverPublicIdentity extends DriverZoneIdentity {
  publicName: string; // Strictly "FirstName L." (never full last name)
  initials: string; // e.g., "JL"
  compactLabel: string; // e.g., "Jeanell L. · MI-201 (COBALT)"
}

export const US_STATE_OPTIONS: Array<{ code: string; name: string }> = [
  { code: 'MI', name: 'Michigan' },
  { code: 'OH', name: 'Ohio' },
  { code: 'IL', name: 'Illinois' },
  { code: 'IN', name: 'Indiana' },
  { code: 'WI', name: 'Wisconsin' },
  { code: 'MN', name: 'Minnesota' },
  { code: 'GA', name: 'Georgia' },
  { code: 'FL', name: 'Florida' },
  { code: 'TX', name: 'Texas' },
  { code: 'CA', name: 'California' },
  { code: 'NY', name: 'New York' },
  { code: 'PA', name: 'Pennsylvania' },
  { code: 'NC', name: 'North Carolina' },
  { code: 'VA', name: 'Virginia' },
  { code: 'MD', name: 'Maryland' },
  { code: 'DC', name: 'District of Columbia' },
  { code: 'NJ', name: 'New Jersey' },
  { code: 'MA', name: 'Massachusetts' },
  { code: 'TN', name: 'Tennessee' },
  { code: 'MO', name: 'Missouri' },
  { code: 'AZ', name: 'Arizona' },
  { code: 'CO', name: 'Colorado' },
  { code: 'WA', name: 'Washington' },
  { code: 'NV', name: 'Nevada' },
  { code: 'LA', name: 'Louisiana' },
  { code: 'AL', name: 'Alabama' },
  { code: 'KY', name: 'Kentucky' },
  { code: 'SC', name: 'South Carolina' },
  { code: 'OR', name: 'Oregon' },
  { code: 'UT', name: 'Utah' },
  { code: 'OK', name: 'Oklahoma' },
  { code: 'CT', name: 'Connecticut' },
  { code: 'IA', name: 'Iowa' },
  { code: 'KS', name: 'Kansas' },
  { code: 'AR', name: 'Arkansas' },
  { code: 'MS', name: 'Mississippi' },
  { code: 'NE', name: 'Nebraska' },
  { code: 'NM', name: 'New Mexico' },
  { code: 'WV', name: 'West Virginia' },
  { code: 'ID', name: 'Idaho' },
  { code: 'HI', name: 'Hawaii' },
  { code: 'ME', name: 'Maine' },
  { code: 'NH', name: 'New Hampshire' },
  { code: 'RI', name: 'Rhode Island' },
  { code: 'MT', name: 'Montana' },
  { code: 'DE', name: 'Delaware' },
  { code: 'SD', name: 'South Dakota' },
  { code: 'ND', name: 'North Dakota' },
  { code: 'AK', name: 'Alaska' },
  { code: 'VT', name: 'Vermont' },
  { code: 'WY', name: 'Wyoming' },
];

const SAFETY_ZONE_PALETTE: DriverSafetyColor[] = [
  {
    id: 'cobalt',
    name: 'COBALT',
    hex: '#3B82F6',
    dotClass: 'bg-blue-400',
    badgeClass: 'bg-blue-500/15 border-blue-400/45 text-blue-200',
  },
  {
    id: 'emerald',
    name: 'EMERALD',
    hex: '#10B981',
    dotClass: 'bg-emerald-400',
    badgeClass: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200',
  },
  {
    id: 'amber',
    name: 'AMBER',
    hex: '#F59E0B',
    dotClass: 'bg-amber-400',
    badgeClass: 'bg-amber-500/15 border-amber-400/45 text-amber-200',
  },
  {
    id: 'crimson',
    name: 'CRIMSON',
    hex: '#F43F5E',
    dotClass: 'bg-rose-400',
    badgeClass: 'bg-rose-500/15 border-rose-400/45 text-rose-200',
  },
  {
    id: 'violet',
    name: 'VIOLET',
    hex: '#8B5CF6',
    dotClass: 'bg-violet-400',
    badgeClass: 'bg-violet-500/15 border-violet-400/45 text-violet-200',
  },
  {
    id: 'teal',
    name: 'TEAL',
    hex: '#14B8A6',
    dotClass: 'bg-teal-400',
    badgeClass: 'bg-teal-500/15 border-teal-400/45 text-teal-200',
  },
  {
    id: 'coral',
    name: 'CORAL',
    hex: '#F97316',
    dotClass: 'bg-orange-400',
    badgeClass: 'bg-orange-500/15 border-orange-400/45 text-orange-200',
  },
  {
    id: 'cyan',
    name: 'CYAN',
    hex: '#06B6D4',
    dotClass: 'bg-cyan-400',
    badgeClass: 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200',
  },
  {
    id: 'indigo',
    name: 'INDIGO',
    hex: '#6366F1',
    dotClass: 'bg-indigo-400',
    badgeClass: 'bg-indigo-500/15 border-indigo-400/45 text-indigo-200',
  },
  {
    id: 'magenta',
    name: 'MAGENTA',
    hex: '#EC4899',
    dotClass: 'bg-pink-400',
    badgeClass: 'bg-pink-500/15 border-pink-400/45 text-pink-200',
  },
];

/**
 * Strictly masks any driver name to "FirstName L." (First name + Last initial ONLY).
 * Strips parenthetical tags, badges, and full last names for driver safety.
 */
export function formatDriverPublicName(rawName: string | undefined | null): string {
  const cleaned = (rawName || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/·.*$/g, ' ')
    .replace(/[^a-zA-Z\s.'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return 'Verified Driver';

  // Ignore non-name prefix tokens if someone passes "Pilot Marcus Vance"
  const tokens = cleaned
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && !/^(pilot|driver|stearsafe|verified)$/i.test(t));

  if (tokens.length === 0) return 'Verified Driver';

  const rawFirst = tokens[0].replace(/\.+$/, '');
  const firstName =
    rawFirst.charAt(0).toUpperCase() + rawFirst.slice(1).toLowerCase();

  if (tokens.length === 1) {
    return firstName;
  }

  // Always take only the initial of the last name token (never full last name)
  const lastToken = tokens[tokens.length - 1].replace(/[^a-zA-Z]/g, '');
  if (!lastToken) return firstName;

  const lastInitial = lastToken.charAt(0).toUpperCase();
  return `${firstName} ${lastInitial}.`;
}

export function extractZipLast3(zipOrCode?: string | null): string {
  const digits = String(zipOrCode || '').replace(/\D/g, '');
  if (digits.length >= 3) {
    return digits.slice(-3);
  }
  if (digits.length > 0) {
    return digits.padStart(3, '0');
  }
  return '201';
}

export function normalizeStateCode(state?: string | null): string {
  const upper = String(state || 'MI')
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 2);
  return upper.length === 2 ? upper : 'MI';
}

/**
 * Computes a deterministic Safety Color + Number Code from the driver's Local State
 * and the last 3 digits of their ZIP code (e.g., MI + 48201 -> "MI-201", color "COBALT").
 */
export function buildDriverZoneIdentity(
  stateCode?: string | null,
  zipOrLast3?: string | null
): DriverZoneIdentity {
  const st = normalizeStateCode(stateCode);
  const zipLast3 = extractZipLast3(zipOrLast3);
  const num = Number(zipLast3);
  const stateSeed = st.charCodeAt(0) + st.charCodeAt(1);
  // Deterministic color index derived from local state + last 3 ZIP digits
  const colorIdx = (Number.isFinite(num) ? num + stateSeed : stateSeed) % SAFETY_ZONE_PALETTE.length;
  const palette = SAFETY_ZONE_PALETTE[colorIdx];
  const zoneCode = `${st}-${zipLast3}`;

  return {
    stateCode: st,
    zipLast3,
    zoneCode,
    colorName: palette.name,
    colorHex: palette.hex,
    dotClass: palette.dotClass,
    badgeClass: palette.badgeClass,
    codeLabel: `${palette.name} · ${zoneCode}`,
  };
}

export function getDriverInitials(publicName: string): string {
  const parts = publicName.replace(/\./g, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveDriverPublicIdentity(
  rawName: string | undefined | null,
  stateCode?: string | null,
  zipOrLast3?: string | null
): DriverPublicIdentity {
  const publicName = formatDriverPublicName(rawName);
  const zone = buildDriverZoneIdentity(stateCode, zipOrLast3);
  return {
    ...zone,
    publicName,
    initials: getDriverInitials(publicName),
    compactLabel: `${publicName} · ${zone.zoneCode} (${zone.colorName})`,
  };
}
