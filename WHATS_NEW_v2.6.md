# STEARSafe v2.6: Vehicle Guard

## What it does
- **My vehicles** (Settings > My vehicles): register a vehicle with its VIN after confirming you own or lease it.
  Each VIN can be registered only once.
- **Start and last known location:** "I'm starting it" and "I've parked" save the phone's GPS location. Once a
  Guard module is connected, these record automatically whenever the vehicle starts and parks (see `src/v1/guardModule.ts`).
- **Starter lock, stationary only:** a lock is accepted only when the latest record says the engine is off and
  the vehicle is at 0 mph, Jeanell Land's "Stationary Safety Mode." A running or moving vehicle is never locked.
  The lock applies only after the installed Guard module confirms it with a signed reply, so the app never says
  "locked" when nothing happened. Unlocking requires a fresh sign-in.
- **Sharing the owner controls:** with approved insurers (location), lenders (location, plus a starter lock only
  under a signed loan disclosure, after a written notice and 48 hours) and city or police agencies (location only
  while the owner has an open stolen report).
- **Access log:** the owner sees every partner view and action.
- **Partner portal** (Settings > Partner portal): for staff you approve with `npm run approve-partner`.

## Setup
1. `npm install` (adds `@capacitor/geolocation`), then `npx cap sync`.
2. Redeploy the server.
3. Approve partners only after a signed partner agreement:
   `npm run approve-partner -- staff@insurer.com insurer "Great Lakes Mutual"`

## Still needed
- A hardware partner's Guard module and its Bluetooth protocol, which plugs into `guardModule.ts`.
- A lawyer's review of the lender feature for each state before turning it on there.
