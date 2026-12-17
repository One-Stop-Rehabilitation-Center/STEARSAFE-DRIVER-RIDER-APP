// The driver's window sign: a QR code a rider scans with their phone camera to check
// "Is this a real STEARSafe driver, and is it MY driver?" The code changes every 10 minutes,
// so a photo of someone else's sign stops working.
export const SIGN_TTL_MS = 15 * 60_000; // each code is accepted for 15 minutes
export const SIGN_REFRESH_MS = 10 * 60_000; // the driver's screen makes a new one every 10

export type SignCheck =
  | { valid: false; why: string }
  | {
      valid: true;
      firstName: string;
      vehicle: string;
      // Only for a signed-in rider with a current trip:
      yourTrip?: 'yes' | 'no';
      plate?: string;
      photo?: string | null;
    };

/** What a rider sees after scanning, in plain words. */
export function signMessage(c: SignCheck): { tone: 'good' | 'warn' | 'bad'; title: string; detail: string } {
  if (!c.valid) return { tone: 'bad', title: 'Not a valid STEARSafe sign', detail: `${c.why} Don’t get in. If you feel unsafe, call 911.` };
  if (c.yourTrip === 'no') return { tone: 'bad', title: 'This is NOT your driver', detail: `This is ${c.firstName}, a STEARSafe driver, but not the driver on your trip. Don’t get in. Check your trip screen for your driver’s car and plate.` };
  if (c.yourTrip === 'yes') return { tone: 'good', title: `This is your driver, ${c.firstName}`, detail: `${c.vehicle}${c.plate ? `, plate ${c.plate}` : ''}. Check the photo, the car and the plate match before you get in.` };
  return { tone: 'warn', title: `${c.firstName} is an approved STEARSafe driver`, detail: `${c.vehicle}. Sign in to STEARSafe to check whether this is the driver on your trip. If you didn’t book this ride in the app, don’t get in.` };
}
