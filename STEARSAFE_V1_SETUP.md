# STEARSafe v1: Setup, Launch and App Store Guide

STEARSafe v1 is a **real** app, not a demo. It has accounts, ride and delivery requests, approved drivers, live status, Stripe payments, SOS, the 2-hour driver check, face & ID verification and a driver tax summary. The old demo screens (`src/App.tsx`) are no longer shown.

## What's in v1

| Feature | How it works |
|---|---|
| Sign in | Email + password (Firebase), with password reset |
| One app, two modes | Everyone is a rider. Users who apply to drive get a **Rider ⇄ Driver** toggle. |
| 4 services | 🚗 Safe Ride · 🚛 Long-Haul Freight · 🚨 Escort / Pilot Car · 🩺 Medical Courier, each with its own details (passengers, load weight/trailer, escort position/permit, temperature control/signature) |
| Pricing | Calculated **on the server** from Google Maps driving distance and time. Rates are in `server/pricing.ts`. **Set your own rates before launch.** |
| Payment | Rider pays upfront with Stripe Checkout, and drivers only see a request after payment. Cancelling before pickup issues an automatic full refund. |
| Drivers | Apply in the app → you review them (license, insurance, **Checkr**) → approve with one command → they verify face & ID → go online → accept jobs → Arrived → Start → Complete |
| Safety | SOS during any active job (call 911, text location to contacts) · 2-hour continuous-driving break rule · drivers must pass Stripe Identity before accepting jobs |
| Tax | Driver earnings and trip miles per year, exported as CSV for a tax preparer |
| Privacy | Account deletion in Settings (Apple requires this). No biometrics are stored on your servers. The database denies all app writes; only the server can write. |

## 0. Your domains: one home for each app
| App | Domain | Cloud Run service (us-west1) |
|---|---|---|
| STEARSafe | **stearsafe.com** (+ www) | `remix-remix-s-t-e-a-r-s-afe` |
| T.E.A.R.S. Channel TV & TEA Radio | **tearschannel.online** (+ www) | `t-e-a-r-s-channel-t-e-a-r-adio` |
| Jeanell Land Odyssey | academy.onestoprehabilitationcenters.org | `s-t-e-a-reality-the-jeanell-land-odyssey` |

Everything is hosted on Google Cloud Run. GoDaddy is only where you **registered** the names and manage DNS; no GoDaddy website builder or forwarding. The server sends anyone who visits **stearsaferiderdriverapp.com** or **www.stearsafe.com** to **https://stearsafe.com** automatically, so old links keep working. Keep the old domain mapped (and renewed) for about a year, then you can let it go.

**Point stearsafe.com at Cloud Run:**
1. GoDaddy → stearsafe.com: **remove the Website Builder site** from the domain (Website → Settings → disconnect domain) and turn off any **Forwarding**.
2. Google Cloud → Cloud Run → **Domain mappings → Add mapping** → service `remix-remix-s-t-e-a-r-s-afe` → domain `stearsafe.com`. Verify ownership if asked (TXT record in GoDaddy). Add a second mapping for `www.stearsafe.com`.
3. GoDaddy DNS: replace the `@` **A** record(s) with Google's **A** + **AAAA** records; set `www` to the **CNAME** Google gives (`ghs.googlehosted.com`). **Don't touch MX (email) records.**
4. Wait for the green check in Cloud Run (the https certificate can take up to a day).

**After the move, update these to stearsafe.com:**
- Stripe → Developers → Webhooks: endpoint `https://stearsafe.com/api/v1/stripe/webhook`
- Firebase → Authentication → Settings → **Authorized domains**: add `stearsafe.com`
- Cloud Run variable `PUBLIC_APP_URL=https://stearsafe.com`, and `.env.production`: `VITE_API_BASE_URL=https://stearsafe.com`
- Ring developer portal and Alexa skill: change any redirect/webhook URLs to `https://stearsafe.com/...`
- Google Maps API key restrictions, if you restricted by website

## 1. Firebase (your existing project `gen-lang-client-0931025744`)
1. **Firebase console → Authentication → Sign-in method:** turn on **Email/Password**.
2. **Firestore → Rules:** replace everything with the contents of `firestore.rules` and click **Publish**. *This also closes the public SOS data that was exposed.*
3. **Project settings → Your apps → Add app → Web.** Copy the config into `.env` (`VITE_FIREBASE_*`).
4. **Project settings → Service accounts → Generate new private key.** Paste the whole JSON, on one line, into the **server's** `FIREBASE_SERVICE_ACCOUNT` setting. Never put it in the app or on GitHub.
5. Database: leave `VITE_FIREBASE_DATABASE_ID` and `FIREBASE_DATABASE_ID` blank to use the `(default)` database (create it under **Firestore → Create database** if needed). The old AI Studio database (`ai-studio-remix…`) can be left alone.

## 2. Google Maps
In Google Cloud Console → **APIs & Services**, enable the **Geocoding API** and the **Routes API**. Create an API key, restrict it to those two APIs, and set it as the server's `GOOGLE_MAPS_API_KEY`.

**Cost:** each trip uses one price lookup (up to 2 address lookups + 1 route). The price is saved for 15 minutes and reused when the rider taps Request & pay, so there's no second lookup. Google gives 10,000 free uses a month for each of these services, which works out to about **5,000 free trip quotes a month**. In **Billing → Budgets & alerts**, set a budget alert (for example $10) so you're never surprised.

## 3. Stripe
1. Start in **Test mode**. Put the `sk_test_…` key in `STRIPE_SECRET_KEY`.
2. **Developers → Webhooks → Add endpoint:** `https://YOUR-SITE/api/v1/stripe/webhook`, event **`checkout.session.completed`**. Copy the signing secret (`whsec_…`) into `STRIPE_WEBHOOK_SECRET`.
3. **Identity:** turn on Stripe Identity in the dashboard (it's needed for driver face & ID checks).
4. Test a full trip with card `4242 4242 4242 4242`. When everything works, switch to live keys and create a live webhook.
5. **Driver payouts:** v1 records each driver's earnings (80% by default, set in `PLATFORM_FEE_PERCENT`). Pay drivers from your business account for now. Automatic payouts (Stripe Connect) are the next step.

## 4. Deploy to your existing Cloud Run service (keeps stearsafe.com working)
Your domain is mapped to the Cloud Run service **`remix-remix-s-t-e-a-r-s-afe`** in **us-west1**. Deploy the new code to that same service. **Don't redeploy from AI Studio**, because that would overwrite these changes with the old code.

1. Install the Google Cloud CLI on your Mac (cloud.google.com/sdk), then run `gcloud auth login`.
2. In the project folder, create **`.env.production`** containing only the public `VITE_*` lines from `.env.example`, filled in. These get built into the website. Server secrets never go in this file.
3. In Cloud Run → `remix-remix-s-t-e-a-r-s-afe` → **Edit & deploy new revision → Variables & Secrets**, add every server value: `PUBLIC_APP_URL`, `FIREBASE_SERVICE_ACCOUNT`, `GOOGLE_MAPS_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `IDENTITY_PROVIDER`. Use **Reference a secret** for the Stripe keys and the service account.
4. **Test first without touching the live site:**
   ```bash
   gcloud run deploy remix-remix-s-t-e-a-r-s-afe --source . --region us-west1 --no-traffic --tag v2test
   ```
   Cloud Run prints a test address (`https://v2test---…run.app`). Sign up, request a trip, pay with 4242 4242 4242 4242, approve a test driver and complete the trip there.
5. **When it all works, switch the live domain to the new version:**
   ```bash
   gcloud run services update-traffic remix-remix-s-t-e-a-r-s-afe --region us-west1 --to-tags v2test=100
   ```
   To undo: in Cloud Run → **Revisions**, send 100% back to the previous revision.

## 5. Approve drivers
After you've checked a driver (and their Checkr report is clear):
```bash
npm run approve-driver -- driver@email.com ride,freight,escort,medical_courier
npm run approve-driver -- driver@email.com --suspend
```
**Checkr:** sign up at checkr.com as a business (STEARSafe Inc.). Checkr verifies your business; you don't need the app in the App Store first. Running checks through the app (instead of the Checkr dashboard) is a later step.

## 6. Build the iPhone app (MacBook Air)
```bash
npm install
npm install   # Capacitor and the reminder plugin are already listed in package.json
npx cap add ios        # first time
npm run app:ios        # builds and opens Xcode
```
In Xcode: set your Team under Signing, add the three permission strings from `APP_STORE_GUIDE.md` to `Info.plist`, then **Product → Archive → Distribute**.

## 7. Before you submit to Apple
- [ ] Rates in `server/pricing.ts` are yours.
- [ ] Privacy Policy and Terms mention Stripe (payments + Identity), Google Maps and Firebase. Have your lawyer review them.
- [ ] **Michigan TNC license and commercial insurance.** Apple can ask for proof that you're allowed to operate a rideshare service.
- [ ] Create **two test accounts** for Apple's reviewers: a rider, and an **approved, ID-verified driver**. Put both logins in App Review notes, and tell reviewers they can pay with the Stripe test card if the review build uses test mode.
- [ ] App Privacy: Name, Email, Phone, Precise Location, Payment Info (Stripe), Photos/ID (Stripe Identity, drivers only), all used for App Functionality.

## Not in v1 yet (next steps)
Automatic driver payouts (Stripe Connect) · Checkr inside the app · push notifications · in-app chat · showing the driver's live position on a map · the Nov 6 load-board / escort / NEMT partner screens (to be rebuilt on real data) · TV & Radio (separate apps).
