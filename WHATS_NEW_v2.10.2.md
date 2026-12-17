# STEARSafe v2.10.2 — Vehicle Guard urgent alerts, lender privacy, never-sell promise

## Urgent alerts ("like an AMBER alert" — as close as a private company can get)
When the Guard module is **unplugged**, its **cover is opened**, the car **moves with the engine off** (tow,
flatbed, repossession or theft), a cellular module **stops checking in** for 15 minutes, or the car is **driven
without its module answering**, STEARSafe alerts at once:
- the owner (app notification always; text and email if they add them),
- everyone on the vehicle's **alert list**: co-owners, family or fleet admins, proxies and drivers (up to 10).
Messages include a map link. The same alert isn't repeated within 30 minutes. Tow alerts say "moving with the
engine off (tow, repo or theft)" — never "illegal" — and tell people to call police, not confront anyone.

**Consent first.** The owner adds a person and shares an invite link; nothing is sent to that person until they open
it and agree to texts and/or email. Every email has a one-tap stop link (texts: reply STOP). Leaving deletes their
number and email.

**Real Amber/Wireless Emergency Alerts** are sent only by government agencies. STEARSafe uses high-priority phone
notifications ("time-sensitive" on iPhone now; Critical Alerts after Apple approves — set APNS_CRITICAL_ALERTS=true),
plus text and email.

## Lender
- Told when the owner reports the vehicle **stolen** (with police report number) and when it's **recovered**.
  Not told about unplugs or tows (could be a mechanic).
- **No location while the loan is current.** Location only at 60+ days late, with a repossession order (lender
  enters it; owner is told), or during a confirmed theft if the owner agreed in the financing contract.
- Fixed: older lender shares could see location at any time. Now they can't.

## Never sell the customer list
Privacy policy §4 and terms §8: STEARSafe never sells, rents, trades or gives away its customer list, and any future
owner must keep the promise. A test fails the build if a partner or staff route ever returns phone numbers or emails.

## Module hardware (next board revision)
Backup cell + lid switch + accelerometer, signed check-ins (BLE characteristic …0005; LTE straight to the server).
Bluetooth-only modules report tampering when a phone reconnects; only LTE alerts with no phone nearby.

## Costs and setup
- App notifications: free. Texts: Twilio (~$0.0083 per segment + carrier fees; 10DLC registration required).
  Email: Resend (or swap the provider in server/notify.ts). Daily caps: 200 texts, 30 per vehicle, 500 emails.
- Optional: a Cloud Scheduler job every 5 minutes → POST /api/v1/guard/watchdog with header x-watchdog-key
  (GUARD_WATCHDOG_KEY), so "stopped checking in" alerts arrive even at night with no app traffic.
