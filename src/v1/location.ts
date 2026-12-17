// One GPS reading from the phone, for Vehicle Guard start and park records.
// In the iPhone/Android app this uses @capacitor/geolocation (asks permission the first time);
// in a browser it uses the browser's location permission.
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

export interface Fix {
  lat: number;
  lng: number;
  accuracyM: number | null;
  speedMph: number | null;
}

const MPS_TO_MPH = 2.236936;

export async function currentFix(): Promise<Fix> {
  if (Capacitor.isNativePlatform()) {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 });
    return {
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      accuracyM: p.coords.accuracy ?? null,
      speedMph: typeof p.coords.speed === 'number' && p.coords.speed >= 0 ? p.coords.speed * MPS_TO_MPH : null,
    };
  }
  if (!('geolocation' in navigator)) throw new Error('This device cannot share its location.');
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracyM: p.coords.accuracy ?? null,
          speedMph: typeof p.coords.speed === 'number' && p.coords.speed >= 0 ? p.coords.speed * MPS_TO_MPH : null,
        }),
      (err) => reject(new Error(err.code === 1 ? 'Location permission is off. Turn it on for STEARSafe in Settings.' : 'Could not get your location. Try again outside or near a window.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  );
}

/** A maps link anyone can open (Apple Maps on iPhone opens it too). */
export function mapsLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}
