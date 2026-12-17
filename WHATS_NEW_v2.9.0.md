# STEARSafe v2.9.0: features restored from earlier builds

A three-pass audit compared every old build (Oct 11, Oct 14, Oct 31 and Nov 6 2026 AI Studio builds, the GitHub v1.x app,
and every STEARSafe zip from v1.1 to v2.8.7) with this one. These real rider, driver and owner features had been lost in
the rebuild and are back, built on real data with tests.

## Restored
- **Vehicle Sharing** (the "Turo-like" owner rentals from the old Vehicle Rental Exchange). Owners list a vehicle from
  My vehicles; STEARSafe checks federal safety recalls (NHTSA) first; owners confirm insurance that allows sharing;
  approved drivers who pass the voice check rent by the week; owner approves; driver pays (Stripe Checkout); owner is
  paid through Stripe Connect when the vehicle is back. 15% booking fee (`shared/carshare/rules.ts`). Built to Michigan's
  Peer-to-Peer Car Sharing Program Act (2024 PA 223): all 9 required disclosures, lien notice, recall rules, license
  records kept server-only for 3 years. A renter's failed voice check holds the rented car's Guard module, and the hold
  ends with the rental. **Renting stays closed until you set `CARSHARE_ENABLED=true`, once car sharing insurance is in place.**
- **Rate and tip your driver.** 1 to 5 stars, compliments, a safety-problem box. Low ratings and safety reports go to
  `safetyReports`. Tips ($1 to $200) are paid through Stripe Checkout, 100% to the driver, and appear on Schedule C line 1.
- **Trip messages** between rider and driver. No phone numbers are shared; numbers and links typed in are removed.
  While hands-free, drivers get quick replies only, and incoming messages are read aloud.
- **Share my trip** with someone you trust (driver, car, plate, route).
- **Accessibility ride options:** service animal, deaf or hard of hearing, help getting in or out. The driver sees each one.
- **Proof of delivery:** medical courier and freight jobs can't be completed without the name of who received them.
- **Offline notice** and the **Install app** button (website version).

## Required by Michigan law, which the rebuild was missing
- **Driver photo shown to the rider before pickup** (MCL 257.2133). Drivers add it in Settings. Rides can't be accepted
  without one when `ENFORCE_MI_TNC_RULES` is on. It is never used for face matching.
- **Electronic receipt** for every completed trip (MCL 257.2135): origin, destination, time, distance and an itemized fare.

## Fixed
- The "Are you ready to ride STEARSafe?" check now runs only for rides. Courier, freight and escort pickups say
  "You have arrived at the pickup for <customer>." (v2.8.7 had asked a lab "are you ready to ride").
- `DATA_POLICY.md` and `PATENT_CLAIMS_MAP.md` updated (driver photo, messages, ratings, renter records; drivers can watch while parked).

## Tests
- Unit: 41 pass. End-to-end: 58 checks pass, including 42–55 for these features.
