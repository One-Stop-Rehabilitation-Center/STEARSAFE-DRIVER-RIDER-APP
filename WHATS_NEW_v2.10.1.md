# STEARSafe v2.10.1: keep only what's needed, and never an unexpected bill

## Automatic privacy cleanup
- **24 hours after a trip:** trip messages, live location, check-in answers, car seat requests and payment links are wiped. The trip record Michigan requires (pickup and drop-off, time, distance, fare, driver and vehicle) stays.
- **13 months after a trip:** the whole trip record is deleted (Michigan requires at least 1 year).
- **Never paid:** bookings deleted after 24 hours. Old price checks after 1 day; expired invite links 7 days after they expire; airport queue spots after 4 hours; insurance quote requests after 90 days.
- **Safety records** (SOS logs, safety reports, incidents): kept 13 months for insurance claims, then deleted.
- **Voice check scores** (pass/fail numbers only; recordings never leave the phone): 31 days. **Vehicle location history:** 7 days. **Vehicle access and command logs:** 90 and 30 days.
- **Money records with no personal data** (insurance pool, partner royalties, franchise ledger): 7 years, as IRS business records.
- Runs on its own at most every 6 hours using normal app traffic, so no paid scheduler. Staff can run it now from Settings → Staff.

## Daily spending limits on paid Google services
- Free translation (trip messages, voice commands): 16,000 characters a day, which keeps you inside Google's 500,000 free characters a month. Past it, people see the original words until midnight.
- Translator Day Pass: 200,000 characters a day (the $25 pass covers it).
- Google Maps (address lookups and route pricing): 1,000 calls a day. Set this to match your Google plan.
- Price checks: 60 a day per person, so one account can't run up Maps costs.
- Change any limit with server settings: `LIMIT_TRANSLATE_FREE_CHARS_PER_DAY`, `LIMIT_TRANSLATE_PASS_CHARS_PER_DAY`, `LIMIT_MAPS_CALLS_PER_DAY`, `LIMIT_QUOTES_PER_USER_PER_DAY`.
- Staff screen shows today's usage against each limit.

## Groups: per-ride limits (from your original rules)
- Admins can set a per-ride limit for each member. A ride over it goes to an admin for approval instead of being refused (like rides over $50). Monthly limits still stop rides once the month's budget is used.
