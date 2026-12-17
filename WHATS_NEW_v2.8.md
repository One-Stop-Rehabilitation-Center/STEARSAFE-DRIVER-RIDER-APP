# STEARSafe v2.8 — ready to take real money and pay drivers

## New
- **Driver payouts (Stripe Connect).** Drivers add their bank account once, on Stripe's own page. Each completed,
  paid job sends the driver's share automatically. Pay is held until setup is done, and a job is never paid twice.
- **Michigan TNC rules (2016 PA 345).** Drivers must be 19+, hold a valid license, and have a background check and
  driving record from the last 12 months. Vehicles 5+ years old need a yearly mechanic inspection. Drivers missing any
  of these cannot take jobs, and the app shows them a checklist.
- **Checkr background checks.** Drivers start their check from the app. Results arrive by a signed webhook. A "consider"
  result goes to your manual review, never an automatic rejection (FCRA).
- **ID check confirms 19+ and an unexpired driver's license** (Stripe Identity). The birth date itself is not stored.
- **Zero-tolerance reports.** A rider can report an impaired driver from the trip screen. The driver is held off jobs
  until you review it (`scripts/record-driver-checks.ts --clear-zero-tolerance`).
- **Franchise territories.** Jobs that start in a territory credit the operator's share of the platform fee, and
  operators see a monthly dashboard. Use `scripts/add-franchise.ts` to add one. Do not sell franchises until your Franchise
  Disclosure Document and Michigan notice are filed.
- **Nondiscrimination notice** shown to riders at checkout.
- Vehicle year in the driver profile.

## Setup
- Stripe dashboard: turn on Connect (Express accounts).
- Checkr: set `CHECKR_API_KEY`, `CHECKR_PACKAGE` and `CHECKR_INCLUDES_MVR=true` in Cloud Run secrets. Point the Checkr
  webhook at `https://stearsafe.com/api/webhooks/checkr`.
- `npm test` runs 17 unit tests and 37 end-to-end checks.
