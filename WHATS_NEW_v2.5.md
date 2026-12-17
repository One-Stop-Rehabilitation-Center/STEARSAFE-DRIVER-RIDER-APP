# STEARSafe v2.5 — what's new

## Scheduled trips
- Riders can choose **As soon as possible** or **Schedule for later** (30 minutes to 30 days ahead) for rides,
  freight, escort and medical courier jobs. The server checks the time too.
- Booked-ahead trips appear under **Your upcoming trips**, so you can book something else meanwhile.
  Drivers see accepted scheduled jobs under **Your upcoming scheduled jobs**, and those don't block new work
  until an hour before pickup.

## Calendar
- Every scheduled trip has **Google Calendar** and **Apple / Outlook** buttons. The calendar entry has the
  pickup, drop-off, trip ID and a 30-minute alert.

## Ride reminders
- In the iPhone/Android app: phone notifications **1 hour and 15 minutes** before pickup, even when the app is
  closed (uses `@capacitor/local-notifications`). Cancelled trips remove their reminders.
  The app asks for notification permission only when someone books ahead.
- In a web browser: a reminder pops up only while the page is open.
- An amber reminder strip at the top of the app shows the next trip within 24 hours, with a countdown.

## Network banner for the other apps
- `shared/stearsafe-ride-status/` has a drop-in banner for TEARSafe, T.E.A.R.S. Channel TV, TEA Radio and the
  Odyssey that shows the person's STEARSafe trip. It requires every app to use the same STEARSafe Firebase
  account. See the README there.

## Removed
- All mentions of the private investor contract are gone from the plan documents. (The contract screen was already
  gone from the app code.)

## After you update
1. `npm install`, then `npm run app:ios` / `npm run app:android`.
2. Redeploy the server so the API accepts scheduled times (same Cloud Run steps as before).
