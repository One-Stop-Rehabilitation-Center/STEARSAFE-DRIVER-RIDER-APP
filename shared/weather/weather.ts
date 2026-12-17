// Weather for drivers and riders (old build's "Active Ride Weather" widget, done honestly).
// Conditions: Open-Meteo (free, no key). Official warnings: the U.S. National Weather Service (api.weather.gov).
// The phone asks them directly with a rounded location (about 1 km), so STEARSafe's servers never see it.
// No made-up "road grip %" or "recommended speed": only real conditions and plain safety tips.

export type Conditions = {
  tempF: number;
  feelsF: number;
  code: number;
  windMph: number;
  gustMph: number;
  precipIn: number;
  visibilityMi: number | null;
};

export type WeatherAlert = { event: string; headline: string; severity: string; endsAtMs: number | null };

/** WMO weather codes (used by Open-Meteo) in plain words. */
export function codeText(code: number): string {
  if (code === 0) return 'Clear';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Cloudy';
  if (code === 45 || code === 48) return code === 48 ? 'Freezing fog' : 'Fog';
  if (code >= 51 && code <= 55) return 'Drizzle';
  if (code === 56 || code === 57) return 'Freezing drizzle';
  if (code >= 61 && code <= 65) return code === 65 ? 'Heavy rain' : 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code >= 71 && code <= 75) return code === 75 ? 'Heavy snow' : 'Snow';
  if (code === 77) return 'Snow grains';
  if (code >= 80 && code <= 82) return code === 82 ? 'Violent rain showers' : 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return code === 95 ? 'Thunderstorm' : 'Thunderstorm with hail';
  return 'Unknown';
}

const FREEZING = new Set([48, 56, 57, 66, 67]);
const SNOW = new Set([71, 73, 75, 77, 85, 86]);
const HEAVY = new Set([65, 82, 75, 86, 95, 96, 99]);

export type Advice = { level: 'ok' | 'care' | 'danger'; tips: string[] };

/** Plain driving tips from the conditions. `ev` adds battery-range tips; `tall` (trucks, vans) adds wind tips. */
export function drivingAdvice(c: Conditions, opts: { ev?: boolean; tall?: boolean } = {}): Advice {
  const tips: string[] = [];
  let level: Advice['level'] = 'ok';
  const raise = (l: Advice['level']) => { if (l === 'danger' || (l === 'care' && level === 'ok')) level = l; };
  const wetOrIcy = c.precipIn > 0 || c.code >= 51;
  if (FREEZING.has(c.code) || (c.tempF <= 34 && wetOrIcy)) {
    raise('danger');
    tips.push('Ice is likely, especially on bridges, overpasses and ramps. Slow down and leave extra room to stop.');
  } else if (SNOW.has(c.code)) {
    raise('care');
    tips.push('Snow: brake early and gently, and leave extra room.');
  } else if (c.tempF <= 34) {
    raise('care');
    tips.push('Near freezing: watch for black ice on bridges and shaded spots.');
  }
  if (HEAVY.has(c.code)) {
    raise('danger');
    tips.push(c.code >= 95 ? 'Thunderstorm: if you can, wait it out. Never drive through flooded roads.' : 'Heavy rain: slow down to avoid hydroplaning, and never drive through standing water.');
  } else if (c.code >= 51 && !SNOW.has(c.code) && !FREEZING.has(c.code)) {
    raise('care');
    tips.push('Wet roads: slow down and turn your headlights on.');
  }
  if (c.visibilityMi !== null && c.visibilityMi < 0.5) {
    raise('danger');
    tips.push('Very low visibility: use low beams, slow down, and pull well off the road if you can’t see.');
  } else if (c.code === 45 || c.code === 48 || (c.visibilityMi !== null && c.visibilityMi < 2)) {
    raise('care');
    tips.push('Fog: use low beams and leave extra room.');
  }
  if (c.gustMph >= 50) {
    raise('danger');
    tips.push('Very strong wind gusts: keep both hands on the wheel and watch for fallen limbs and power lines.');
  } else if (c.gustMph >= (opts.tall ? 30 : 40)) {
    raise('care');
    tips.push(opts.tall ? 'Strong crosswinds: tall vehicles and trailers can be pushed. Slow down on open highway and bridges.' : 'Strong wind gusts: keep both hands on the wheel.');
  }
  if (c.feelsF >= 90) {
    raise('care');
    tips.push('Heat: drink water, and never leave a child or pet in the car, even for a minute.');
  }
  if (opts.ev && c.tempF <= 20) tips.push('Cold cuts electric range. Warm the car while it’s plugged in and keep more charge in reserve.');
  else if (opts.ev && c.tempF >= 95) tips.push('Heat uses extra battery for cooling. Keep more charge in reserve.');
  return { level, tips };
}

/** Rounded to 2 decimal places (about 1 km), so the weather services never get an exact location. */
export const roughly = (n: number) => Math.round(n * 100) / 100;

export function openMeteoUrl(lat: number, lng: number): string {
  const q = new URLSearchParams({
    latitude: String(roughly(lat)),
    longitude: String(roughly(lng)),
    current: 'temperature_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_gusts_10m',
    hourly: 'visibility',
    forecast_hours: '1',
    temperature_unit: 'fahrenheit',
    wind_speed_unit: 'mph',
    precipitation_unit: 'inch',
    timezone: 'auto',
  });
  return `https://api.open-meteo.com/v1/forecast?${q}`;
}

/** Reads Open-Meteo's answer. Null if it's missing what we need. */
export function parseOpenMeteo(j: unknown): Conditions | null {
  const o = j as { current?: Record<string, number>; hourly?: { visibility?: number[] } };
  const c = o?.current;
  if (!c || !Number.isFinite(c.temperature_2m) || !Number.isFinite(c.weather_code)) return null;
  const visM = o.hourly?.visibility?.[0];
  return {
    tempF: Math.round(c.temperature_2m),
    feelsF: Math.round(Number.isFinite(c.apparent_temperature) ? c.apparent_temperature : c.temperature_2m),
    code: c.weather_code,
    windMph: Math.round(c.wind_speed_10m || 0),
    gustMph: Math.round(c.wind_gusts_10m || c.wind_speed_10m || 0),
    precipIn: Number(c.precipitation) || 0,
    visibilityMi: Number.isFinite(visM) ? Math.round(((visM as number) / 1609.34) * 10) / 10 : null,
  };
}

export const nwsAlertsUrl = (lat: number, lng: number) => `https://api.weather.gov/alerts/active?point=${roughly(lat)},${roughly(lng)}`;

/** Official warnings that matter for driving, most serious first. */
export function parseNwsAlerts(j: unknown): WeatherAlert[] {
  const feats = (j as { features?: { properties?: Record<string, string> }[] })?.features ?? [];
  const rank: Record<string, number> = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  return feats
    .map((f) => f.properties ?? {})
    .filter((p) => p.event && p.status !== 'Test')
    .map((p) => ({ event: p.event, headline: p.headline || p.event, severity: p.severity || 'Unknown', endsAtMs: Date.parse(p.ends || p.expires || '') || null }))
    .sort((a, b) => (rank[a.severity] ?? 5) - (rank[b.severity] ?? 5))
    .slice(0, 3);
}
