# STEARSafe — Phase 2: Real Rideshare

Phase 1 made the app honest and ready to package. Phase 2 turns the demo screens into a working rideshare service. Each step below says which account **you** need to open. I can build the code for each step once that account exists.

## Before any code: legal and insurance (you)
- **Michigan TNC license.** Rideshare companies in Michigan are licensed by MDOT. Confirm the current requirements with MDOT before you take paying rides.
- **Commercial insurance.** TNCs must carry specific coverage for the periods when the app is on, a ride is accepted, and a rider is in the car. Talk to a TNC insurance broker.
- **Business entity.** The app's pages say "STEARSafe Inc." Make sure that company exists and owns the developer accounts.
- **Patent.** You have an application filed, so the app says "Patent Pending." Once it's granted, change that to "Patented" plus the patent number.

## Build steps (in order)

| # | What | Account you open | Roughly |
|---|---|---|---|
| 1 | **Real database & sign-in.** Rider and driver accounts with phone-number login, replacing the in-memory trip list. The project already includes Postgres + Drizzle and Firebase. | Firebase (Auth) + a Postgres host (e.g. Neon, Supabase or Google Cloud SQL) | 1–2 weeks |
| 2 | **Driver onboarding.** License, vehicle, insurance upload, background and driving-record check. | Checkr (or a similar background-check provider) | 1–2 weeks |
| 3 | **Live maps & matching.** Real pickup/drop-off search, nearest-driver dispatch, live car position. | Google Maps Platform (Places, Directions, Maps SDK) | 2–3 weeks |
| 4 | **Payments & driver payouts.** Card/Apple Pay for riders, weekly payouts for drivers, receipts. | Stripe (Connect) | 1–2 weeks |
| 5 | **Push notifications.** Driver arriving, ride started, SOS alerts. | Apple Push key + Firebase Cloud Messaging | 3–5 days |
| 6 | **Automatic SOS texts.** The server sends the location text itself, even if the rider can't press Send, and alerts your safety team. | Twilio (SMS) | 3–5 days |
| 7 | **Real Drive Score.** Computed from trip GPS (hard braking, speeding) instead of random numbers. | — | 1 week |
| 8 | **Ring integration live.** Connect the existing Ring OAuth code to your real partner credentials (`RING_CLIENT_ID`, `RING_CLIENT_SECRET`, `RING_HMAC_SIGNING_KEY`). | Ring partner portal (you have this) | 3–5 days |
| 9 | **Native voice control.** A speech-recognition plugin, since browser speech doesn't work inside iPhone apps. | — | 3–5 days |
| 10 | **Split the extras.** Move TEARS TV / TEA Radio / Studio into their own app (Fire TV and Roku are a natural fit), and remove investor and contract screens from the rider app. | — | 1 week |

Ride-hailing apps can't use Apple's in-app purchase for rides; they use Stripe or a similar processor. That is allowed under Guideline 3.1.3(e) for physical services.

## Suggested launch path
1. Ship Phase 1 + steps 1, 5, 6 as a **"STEARSafe Safety" app**: accounts, SOS that texts automatically, and Ring arrival alerts. It can go live without a TNC license, because nobody is paying for rides yet.
2. Add steps 2–4 and launch rides in one Detroit area once licensing and insurance are in place.
