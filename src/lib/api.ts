/**
 * Builds the URL for a STEARSafe server call.
 *
 * - On the website, calls stay relative ("/api/...") and go to the same server.
 * - Inside the iPhone/Android app (Capacitor), the page is loaded from the phone
 *   itself, so calls must go to the live server. Set VITE_API_BASE_URL in .env
 *   (for example https://stearsafe.com) before building the app.
 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ?? '';

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const protocol = window.location.protocol;
  return protocol === 'capacitor:' || protocol === 'ionic:' || (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() === true;
}

export function apiUrl(path: string): string {
  if (!isNativeApp() || !API_BASE) return path;
  return `${API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}
