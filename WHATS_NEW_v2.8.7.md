# STEARSafe v2.8.7 — "Are you ready to ride STEARSafe?"

## Meet-up check
- On the way to pickup (status accepted or arrived), the driver's phone shares its position with the server every 5 seconds at most. Only the assigned driver can send it, and it is **deleted the moment the trip starts or ends**.
- The rider's phone compares its own GPS with the driver's. When they are within six feet (allowing for GPS error), the rider is asked out loud and on screen: **"Are you ready to ride STEARSafe?"** The prompt also shows the car to check against. The rider's own position never leaves the rider's phone.
- The rider can also tap **"I'm at the car"** at any time. "Not yet" waits a minute before asking again.
- When the rider says yes, the driver hears and sees: **"Tasha is ready to ride STEARSafe. Tasha is depending on you to keep them safe."** On arrival the driver hears "You have arrived. Your rider is Tasha." Only first names are used.
- New server routes: `POST /api/v1/jobs/:id/driver-location` (driver only) and `POST /api/v1/jobs/:id/rider-ready` (rider only).

## Fix
- The job reader dropped the new driver-location and rider-ready fields, so the prompt could never have fired. Fixed in `src/v1/data.ts`.

## Welcome screen
- New line: "Created by a Detroit Motor City native to be the safest rideshare and driver app in the world."

## Limits to know
- Phone GPS is usually accurate to 3–10 meters (10–30 feet), worse between tall buildings downtown. "Six feet" therefore means "as close as the phones can tell". The rider can always tap "I'm at the car". A true six-foot check needs Bluetooth between the two phones (the Guard module, or a native Bluetooth plugin), which is the next step.

## Tests
- Unit: 31 pass (meet-up: 4 new). End-to-end: checks 38–41 added (driver-only location, rider-only "ready", location deleted when the trip starts, no location after pickup).
