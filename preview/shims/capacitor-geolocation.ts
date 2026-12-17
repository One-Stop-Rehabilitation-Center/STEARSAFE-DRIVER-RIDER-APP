// Preview: always downtown Detroit.
const pos = { coords: { latitude: 42.3314, longitude: -83.0458, accuracy: 10, speed: 0 } };
export const Geolocation = {
  getCurrentPosition: async () => pos,
  watchPosition: async (_o: unknown, cb: (p: typeof pos) => void) => { cb(pos); return 'preview-watch'; },
  clearWatch: async () => {},
  checkPermissions: async () => ({ location: 'granted' }),
  requestPermissions: async () => ({ location: 'granted' }),
};
