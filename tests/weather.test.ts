import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codeText, drivingAdvice, parseOpenMeteo, parseNwsAlerts, openMeteoUrl, nwsAlertsUrl, type Conditions } from '../shared/weather/weather.ts';

const base: Conditions = { tempF: 60, feelsF: 60, code: 0, windMph: 5, gustMph: 8, precipIn: 0, visibilityMi: 10 };

test('weather codes in plain words', () => {
  assert.equal(codeText(0), 'Clear');
  assert.equal(codeText(66), 'Freezing rain');
  assert.equal(codeText(95), 'Thunderstorm');
});

test('driving tips: ice, heavy rain, fog, wind, heat, EV cold', () => {
  assert.equal(drivingAdvice(base).level, 'ok');
  assert.equal(drivingAdvice({ ...base, tempF: 31, code: 61, precipIn: 0.1 }).level, 'danger');
  assert.match(drivingAdvice({ ...base, tempF: 31, code: 61, precipIn: 0.1 }).tips[0], /Ice/);
  assert.equal(drivingAdvice({ ...base, code: 65 }).level, 'danger');
  assert.equal(drivingAdvice({ ...base, code: 45, visibilityMi: 1 }).level, 'care');
  assert.equal(drivingAdvice({ ...base, gustMph: 35 }, { tall: true }).level, 'care', 'trucks get wind tips sooner');
  assert.equal(drivingAdvice({ ...base, gustMph: 35 }).level, 'ok');
  assert.match(drivingAdvice({ ...base, feelsF: 95 }).tips.join(' '), /child or pet/);
  assert.match(drivingAdvice({ ...base, tempF: 10, feelsF: 0 }, { ev: true }).tips.join(' '), /electric range/);
});

test('weather services get a rounded location only', () => {
  assert.match(openMeteoUrl(42.331427, -83.045754), /latitude=42.33&longitude=-83.05/);
  assert.equal(nwsAlertsUrl(42.331427, -83.045754), 'https://api.weather.gov/alerts/active?point=42.33,-83.05');
});

test('reads Open-Meteo and NWS answers', () => {
  const c = parseOpenMeteo({ current: { temperature_2m: 30.6, apparent_temperature: 22.1, precipitation: 0.02, weather_code: 71, wind_speed_10m: 12, wind_gusts_10m: 25 }, hourly: { visibility: [3218] } });
  assert.deepEqual(c, { tempF: 31, feelsF: 22, code: 71, windMph: 12, gustMph: 25, precipIn: 0.02, visibilityMi: 2 });
  assert.equal(parseOpenMeteo({}), null);
  const a = parseNwsAlerts({ features: [
    { properties: { event: 'Wind Advisory', headline: 'Wind Advisory until 7 PM', severity: 'Moderate', ends: '2026-12-17T19:00:00-05:00' } },
    { properties: { event: 'Winter Storm Warning', headline: 'Winter Storm Warning until 6 AM', severity: 'Severe' } },
    { properties: { event: 'Test Message', status: 'Test' } },
  ] });
  assert.deepEqual(a.map((x) => x.event), ['Winter Storm Warning', 'Wind Advisory']);
});
