// Bluetooth for the STEARSafe family of apps (one file, copied identically into each app).
//
// - Car stereos, headphones and speakers: sound, voice prompts and the microphone already go through whatever Bluetooth
//   device the phone is connected to. On top of that, Media Session shows what's playing on the car display / lock screen
//   and lets steering-wheel, headset and remote buttons play, pause and skip.
// - Bluetooth game controllers, TV remotes and keyboards: the D-pad / left stick move between buttons, A selects,
//   B goes back, Start plays or pauses (standard gamepad layout).
// - Bluetooth Low Energy devices (STEARSafe Vehicle Guard) use the separate BLE plugin in the native app.

export type NowPlaying = { title: string; artist?: string; album?: string; artworkUrl?: string };
export type MediaHandlers = Partial<Record<'play' | 'pause' | 'nexttrack' | 'previoustrack' | 'stop', () => void>>;

/** Shows what's playing on car displays / lock screens and wires steering-wheel and headset buttons. Returns a cleanup. */
export function setNowPlaying(info: NowPlaying | null, handlers: MediaHandlers = {}): () => void {
  const ms = typeof navigator !== 'undefined' ? (navigator as Navigator & { mediaSession?: MediaSession }).mediaSession : undefined;
  if (!ms) return () => {};
  try {
    const M = (globalThis as unknown as { MediaMetadata?: new (i: MediaMetadataInit) => MediaMetadata }).MediaMetadata;
    ms.metadata = info && M ? new M({ title: info.title, artist: info.artist ?? '', album: info.album ?? '', artwork: info.artworkUrl ? [{ src: info.artworkUrl, sizes: '512x512', type: 'image/png' }] : [] }) : null;
  } catch { /* older browsers */ }
  const actions = Object.keys(handlers) as (keyof MediaHandlers)[];
  for (const a of actions) {
    try { ms.setActionHandler(a as MediaSessionAction, handlers[a] ?? null); } catch { /* action not supported */ }
  }
  return () => {
    for (const a of actions) { try { ms.setActionHandler(a as MediaSessionAction, null); } catch { /* ignore */ } }
  };
}

/** Standard gamepad button numbers → keyboard keys the apps already understand. */
export const GAMEPAD_KEYS: Record<number, string> = {
  12: 'ArrowUp',
  13: 'ArrowDown',
  14: 'ArrowLeft',
  15: 'ArrowRight',
  0: 'Enter', // A / Cross
  1: 'Escape', // B / Circle
  9: 'MediaPlayPause', // Start / Options
};

/** Which keys to send for one controller reading (buttons pressed now that weren't pressed before, plus the left stick). */
export function gamepadKeys(pressed: boolean[], prevPressed: boolean[], axes: readonly number[], stickWasCentered: boolean): { keys: string[]; stickCentered: boolean } {
  const keys: string[] = [];
  for (const [i, key] of Object.entries(GAMEPAD_KEYS)) {
    const n = Number(i);
    if (pressed[n] && !prevPressed[n]) keys.push(key);
  }
  const x = axes[0] ?? 0, y = axes[1] ?? 0;
  const centered = Math.abs(x) < 0.5 && Math.abs(y) < 0.5;
  if (!centered && stickWasCentered) keys.push(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : (y > 0 ? 'ArrowDown' : 'ArrowUp'));
  return { keys, stickCentered: centered };
}

/** Turns Bluetooth controller / remote input into the arrow, Enter and Escape keys the apps already handle. */
export function installGamepadNav(): () => void {
  if (typeof window === 'undefined' || !('getGamepads' in navigator)) return () => {};
  let raf = 0;
  const prev = new Map<number, boolean[]>();
  const centered = new Map<number, boolean>();
  const send = (key: string) => {
    const target = (document.activeElement as HTMLElement | null) ?? document.body;
    if (key === 'Enter' && target && target !== document.body && typeof target.click === 'function') { target.click(); return; }
    const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(ev);
    // If the app has no arrow-key handling of its own, step through buttons and links in page order.
    if (!ev.defaultPrevented && key.startsWith('Arrow')) {
      const all = Array.from(document.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter((el) => el.offsetParent !== null);
      if (!all.length) return;
      const i = all.indexOf(document.activeElement as HTMLElement);
      const next = all[i < 0 ? 0 : Math.min(all.length - 1, Math.max(0, i + (key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1)))];
      next.focus();
      next.scrollIntoView({ block: 'nearest' });
    }
  };
  const poll = () => {
    for (const gp of navigator.getGamepads()) {
      if (!gp) continue;
      const pressed = gp.buttons.map((b) => b.pressed);
      const r = gamepadKeys(pressed, prev.get(gp.index) ?? [], gp.axes, centered.get(gp.index) ?? true);
      prev.set(gp.index, pressed);
      centered.set(gp.index, r.stickCentered);
      r.keys.forEach(send);
    }
    raf = requestAnimationFrame(poll);
  };
  const onConnect = () => { if (!raf) raf = requestAnimationFrame(poll); };
  const onDisconnect = () => { if (!navigator.getGamepads().some(Boolean)) { cancelAnimationFrame(raf); raf = 0; } };
  window.addEventListener('gamepadconnected', onConnect);
  window.addEventListener('gamepaddisconnected', onDisconnect);
  if (navigator.getGamepads().some(Boolean)) onConnect();
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('gamepadconnected', onConnect);
    window.removeEventListener('gamepaddisconnected', onDisconnect);
  };
}
