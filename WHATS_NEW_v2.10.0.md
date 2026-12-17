# STEARSafe v2.10.0: per-trip insurance and partner licensing

## Per-trip insurance (your earlier build's numbers, as placeholders)
- Every ride, delivery and freight job carries its own insurance, by insurance period:
  - **Rider:** Period 3 (on board): 8¢/mile + 3¢/minute + 45¢, at least $0.75. Shown as its own line before paying and on the receipt.
  - **Driver:** Period 3 for the trip (6¢/mile + 2.5¢/minute + 35¢, at least $0.50) at booking, plus Period 2 for the drive to the pickup (4¢/mile + 1.5¢/minute + 20¢), taken from earnings. Drivers see "your earnings, after $X trip insurance".
  - Night (9 pm–5 am Detroit): ×1.25. Period 1 (waiting) is not charged per trip.
- Every completed trip is written to an **insurance pool** ledger, kept apart from STEARSafe's platform fee (franchise shares no longer count insurance as platform revenue).
- Rates live in one file: `shared/trip/tripInsurance.ts`. Replace them with the insurer's real per-trip rates when you have them.
- Receipts now list fare, car seats and trip insurance separately (this also fixes car seat fees showing as a "minimum fare adjustment" in v2.9.9).

## Partner licensing ("franchise" = companies use STEARSafe components)
- Partners such as Uber, Lyft, taxi and limo fleets, medical-ride, school-transport and delivery companies license the modules they want: driver safety check, Vehicle Guard, Road Watch, rider–driver QR check, car seat rules, per-trip insurance, ride check-in.
- **Fees (old build):** one-time license by fleet size ($20,000 for 1–10 drivers; $50,000 for 11–50; $100,000 for 51–100; $250,000–$500,000 for 101–1,000; $1M+ above), with included units (one unit = one checked trip), and an **8% monthly royalty** on the trips they report.
- **Staff screen** (Settings → Partner licensing): add a company, choose its modules, get its API key (shown once; only a hash is stored), new key, pause or resume, and this month's trips and royalties. Staff = account IDs in `STEARSAFE_ADMIN_UIDS`.
- **Partner API** (header `x-stearsafe-key`): `GET /api/partner/v1/me`, `POST /api/partner/v1/driver-invites`, `GET /api/partner/v1/drivers/{id}/safety`, `POST /api/partner/v1/trips` (returns royalty, per-trip insurance and whether the driver is cleared).
- **Drivers decide:** a company sees a driver's safety status only after the driver taps "Yes, share" on the company's link, and loses it the moment the driver taps "Stop sharing" (Settings → Companies I drive for). Companies never get recordings, location history or trips with other companies.
- The older territory feature is still in the code but only switches on if a territory is set up. It can be removed.
