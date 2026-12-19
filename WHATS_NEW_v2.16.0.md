# STEARSafe v2.15.0 — from the line-by-line reading of your old builds (part 1)

Built from the first 25 old files read line by line (your Dec 2 server and app, and the Nov 6 driver files).

## New
- **My car: service, fuel and range** (driver Settings). Service reminders by odometer (oil 5,000 mi — not for EVs; tire rotation 6,000; brake check 12,000; cabin filter 15,000; coolant 45,000), "due soon" 500 miles before, "I just had this done" (can add the cost to tax expenses). Low fuel/charge alert at 25% / 15% with "Find fuel / charging near me". EV: minutes to 80% on fast vs Level 2, charging tips. All kept on the phone.
- **Range check before Accept job**: if the job (to pickup + trip + 10% reserve) won't fit the range the driver entered in the last 12 hours, the app asks "Accept anyway?".
- **Easier to see and hear** (Settings): large text and buttons; how fast the app talks; **noisy car mode** for voice commands (checks the phone's top 3 guesses so commands and the safe word are caught over music, kids or road noise).
- **Your last 30 days of safety checks**: a bar chart under the safety check (pass / asked to rest / not cleared) with a plain tip, e.g. when most tired checks happen between midnight and 5 AM. No audio is stored.
- **Kinder break message**: when a check asks you to rest, the phone vibrates, says "pull over somewhere safe for a 15 minute break", and shows **Find a rest stop near me**.
- **Past trips**: search by place, filter (completed, cancelled, business, service type), date range (7 days, 30 days, this month, this year), and **Book this trip again**.
- **Company accounts**: a personal (non-business) trip billed to a company now needs a manager's OK, like your old build.
- **Download my data** (Settings): a copy of everything STEARSafe keeps for your account. A test proves it can only ever return the signed-in person's own records — never a customer list.

## Fixed (old Ring/Alexa code still inside the server)
- The package "delegate PIN" was shown in the wrong-PIN error and sent to the browser — removed.
- The Ring link page asked for a password it never checked — now it sends people to sign in to the app.
- Alexa no longer claims a breathalyzer reading or an in-cabin camera.

## Privacy
- Your home street address was still the default "scan" address in the older T.E.A.R.S. radio folder — replaced with Campus Martius Park. A STEARSafe test used your zip code — changed.

Tests: 118 unit tests pass, 19 end-to-end checks pass, type-check clean.

## Ring status page (after you shared your live server's output)
- Removed all made-up sample records (deliveries, package PINs, daycare/park businesses, "1 linked account"). The page now shows only real activity.
- Privacy policy link for Ring now defaults to https://stearsafe.com/privacy-policy; terms link can be set with TERMS_URL.

## Ring account linking — rebuilt for Ring certification
Your Ring console said "Unable to deliver authorisation code". The old code could never pass: it didn't keep the tokens, didn't check Ring's nonce, never told Ring the link was done, and its sign-in form accepted any email.
- **Token Exchange URL** now trades Ring's code at oauth.ring.com within seconds, reads the Ring Account ID, and keeps the tokens encrypted.
- **Account Link URL** checks Ring's nonce (HMAC with your signing key, 10-minute limit), then sends the person to sign in to STEARSafe for real.
- After sign-in the app asks "Link your Ring account?" and tells Ring (POST, then PATCH "completed"), as Ring's docs require.
- Full flow tested end to end with Ring's servers simulated.

## STEARSafe Badges (new) — permanent and temporary ID badges, STEARSafe keeps nothing
- **Company badge office** on the company’s own device: add a person with photo and role; permanent or temporary (chosen days and hours); good for 1 day to 1 year; **Turn off** instantly; print cards; encrypted backup to the company’s own storage.
- **Phone badge**: photo, name, role, company, a moving bar and live clock, and a QR code that **changes every 30 seconds** and only works on that worker’s phone. A screenshot or copy fails.
- **Check a badge**: scan with the camera or paste; shows ✓ or ✗ with plain reasons (forged, expired, wrong day or time, screenshot, turned off, company not trusted). Checks the company’s signed “turned off” list if they publish one.
- Background checks and tax forms are never in STEARSafe; they go through the company’s own providers.
- 5 tests of the signing and checking. See BADGES.md.

## More from the line-by-line reading (files 26–34)
- **"I don't feel well"** medical check (trip emergency panel, or say "Hey STEARSafe, I don't feel well / I have chest pain"): pull over safely, 3 questions with 15 seconds each; "I need help" or no answer texts your emergency contacts your location. Call 911 always on screen. STEARSafe never stops a moving car.
- **Daily vehicle check** (driver screen): tires, lights, brakes, glass and mirrors, warning lights, leaks, seat belts, doors, clean inside, safety kit, and car seats if offered. Required once every 24 hours before accepting jobs; any problem must be fixed first. Optional photos stay on the phone. "Download last check report" (CDL drivers: keep it as your written inspection report). STEARSafe saves only the time and pass/fail.
- **My earnings** (driver screen): last 7 or 30 days — total, tips and tip %, trips, daily chart, best day.
- **Download medical trips for taxes** (rider past trips), next to business trips.

## Rider rewards (the low-cost reward system you chose)
- Levels from completed rides in the last 12 months: **Bronze 0–4, Silver 5–14, Gold 15–29, Platinum 30–49, Diamond 50+** (your old build's level names).
- **Silver and up: priority matching** — drivers see your request first (rides for someone who can't drive safely still come first of all).
- **Free translator day passes**: Gold 1, Platinum 2, Diamond 3 every month. Diamond also tries new features first.
- No points bank and no cash credit yet, so rewards cost STEARSafe almost nothing. A small ride credit can be added after the pilot shows your margins.
- Rider screen: "My rewards" card with level, rides, progress to the next level and a "Use a free translator day pass" button. Kept at STEARSafe: only how many free passes were used this month.

## Emergency contacts (your rule)
- **At least 1 emergency contact is required** to book a ride or accept a job; **up to 5**. New: Settings → Emergency contacts (also still in the SOS screen). Kept on the phone only; numbers go to STEARSafe only at the moment of an alert, to text them, and are never stored.

## More from the reading (files 35–40)
- **Suggestion box** in Settings for STEARSafe, T.E.A.R.S. Channel, TEA Radio, TEARSafe, The Jeanell Land Odyssey or anything else. Unpaid and voluntary (no reward offered), sent by the person's own email app (STEARSafe stores nothing).
- **Service reminders by time too** (oil and tires 180 days, brakes and cabin filter 1 year, coolant 2 years) and a **reminder banner** on the driver screen.
- **Body-clock tip** at 2–6 AM and early afternoon under the safety check.
- **Repeat this trip**: reminders to book rides you take often (days, time, 10–60 minutes before); tap the reminder to fill in the booking. Kept on the phone; STEARSafe never books by itself.
- **Report a problem or lost item** on past trips (riders and drivers, 30 days): a lost item reopens messages between rider and driver for 72 hours, without sharing phone numbers; safety and driving reports go to the safety team.
- **Age rules** (from your Dec 2 identity screen): new accounts pick 18+, 13–17, or under 13. **Under 13: no account** (a parent books for them). **13–17: ride only through a parent's family group** (every ride waits for the parent's OK), can't drive or use car sharing, and **never do ID or face checks**. Only the age group is kept, never a birth date, and it can't be changed later to get around the rules.

## Pets, shared rides, split fares, flight tracking (Dec 17)
- **Pet rides:** dog, cat or other small animal; size; carrier or leash; two small pets in carriers. **$5 per ride, $4 of it to the driver** (placeholder: change `PET_FEE` in `shared/trip/rideOptions.ts`). Only drivers who turn on **"I accept pets"** see pet rides. **Service animals are never pets:** always free, and every driver must take them.
- **Shared rides:** "Shared ride: save 20% if we match you." When a driver accepts, the server looks for one more adult going the same way (pickups within 1.5 miles, requested within 10 minutes, no more than 2 extra miles or 35% longer for either rider). Matched: both go to the same driver, **20% comes back to each rider's card**, and the driver earns more for the two. No match: a normal ride at the normal price. Up to 2 people per booking; never with children in car seats, wheelchairs, pets, teens, or anyone either person has blocked. The driver sees the 4 stops in order, and the usual buttons act on the next stop.
- **Split fare:** after paying, the rider picks 2–4 people and sends each friend a link. Friends pay their share through Stripe (no account needed), and **each share comes back to the rider's card**, once. The driver is always paid in full. STEARSafe keeps only the amount and the ride; nothing about the friends. Group-paid rides can't be split. Links work up to 7 days after the ride.
- **Flight tracking for airport pickups:** the rider adds a flight number (for example DL 1234). If the flight is early or late, **the pickup moves with it** (20 minutes after landing, 45 for international flights) and both rider and driver get a notice. Needs a FlightAware AeroAPI key in `FLIGHT_API_KEY`; until then the driver still sees the flight number. Only the flight number is sent to FlightAware, and it's wiped 24 hours after the trip.
- Cancelling never refunds a split share or shared-ride discount twice.
- **Alexa replies fixed:** an earlier edit had cut off the T.E.A.R.S., TEA Radio, trip history and SOS answers. They're back, without the old "98.7 FM" and made-up Drive Score claims.
- **No FCC claims anywhere:** "100.1 FM", "98.7 FM", fake call letters and listener counts are gone from STEARSafe, the old radio app and the Odyssey game (your FCC application is shown as dismissed, not licensed).

## From the reading (files 44–45)
- **Speak for me** (rider, during the trip): tap a phrase or type your own words; the phone says it out loud, or shows it in big letters for the driver. For riders who can't or don't want to speak. Nothing is recorded or sent.
- **High contrast** and **Less motion** in Settings → Easier to see and hear (kept on the phone).
- **Family and guest drivers** (My vehicles): invite someone by a one-use link to lock and unlock your Guard-protected car from their own app. Adults only, up to 5, optional end date. They can't see where the car has been, a failed voice safety check still stops them from unlocking, every action shows in your access log, and you can remove them any time.
- The old "mandatory beneficiary and trustee" form was **not** brought over: STEARSafe holds no money to inherit (driver pay goes straight to the driver's bank), it collected other people's birth dates, addresses and IDs, and it cited a law that doesn't exist.

## Valet mode (Jeanell's design, Dec 17)
- My vehicles → **Valet mode**: pick how long the valet has to park (**25 minutes** by default, 5–120). "Hand to valet" unlocks the car for the valet and starts the timer.
- When time is up **and the car is parked with the engine off**, the starter locks, so nobody can drive it until you tap **"I'm ready for my car (unlock)."** A running or moving car is never locked; the lock only stops the next start.
- The **Guard module keeps the timer itself**, so the lock happens even in a parking garage with no cell signal.
- With the **LTE** Guard module you see **where your car is** until you unlock it, and you're told if valet time runs out while it's still being driven, or if it goes **more than 2 miles** from where you handed it over (joyride; this one also texts you if you set a number).
- With a **Bluetooth-only** module the timed lock still works, but there's no location and you unlock it at the car.
- Firmware updated (`hardware/guard-module`): new "valet" command, signed by the server like every other command. **The LTE part of the firmware (modem and GPS) still needs to be written by your hardware engineer**; the server side is ready (the module checks in every 30 seconds during valet mode and picks up signed commands in the reply).
- Also fixed: an LTE car turned off somewhere new is now recorded as parked there (before, it could look like it was being towed).

## Weather (file 46)
- **Driver screen:** current weather where you are, official National Weather Service warnings, and plain driving tips (ice on bridges, heavy rain and flooding, fog, strong gusts with sooner warnings for trucks and trailers, heat and "never leave a child or pet in the car", cold and electric range).
- **During a trip:** weather at the drop-off for the driver and the rider (a short line when all is fine, a warning box when not).
- Free, no key. The old build's made-up numbers ("road grip 55%", "recommended speed 45 mph", "engaging AWD traction lock", "simulated satellite telemetry") were not brought over, and it no longer asks people to type an API key into the app.
- **Michigan TNC license #5801020317** now shows under Settings (STEARSAFE LLC).

## Community discount (Jeanell, Dec 17)
- Settings → **Community discount: 5% off rides** for seniors, military and veterans, first responders, teachers, nurses and health care workers, public employees, community and nonprofit workers, people with a disability, low-income riders (SNAP, Medicaid, SSI, TANF, WIC), people experiencing homelessness, returning citizens, students and caregivers.
- **On the rider's word:** no proof asked. STEARSafe never asks or saves which group; it only knows the discount is on.
- 5% off the ride fare only (not insurance or extras), up to **$20 off a ride and $100 off a month** per person; not on company-paid rides. **STEARSafe pays for it; the driver is paid on the full fare.** Change the numbers in `shared/trip/communityDiscount.ts`.
- **No tax-credit or donation wording.** The old "give-back to One Stop Rehabilitation" and "donation credits" are not in this app.
- Receipts now list the discount, pet fee, trip insurance and any partial refunds correctly (before, insurance could show up as a "minimum fare adjustment").
- **No card details kept anywhere:** company groups no longer store the card's last 4 digits; STEARSafe keeps only Stripe's reference. A test now fails if any server code saves card digits or a money balance.

## Favorite driver, courtesy items, radar and traffic (Dec 17)
- **Favorite drivers:** after a finished ride, "Save [name] as a favorite driver" (up to 10, removable in Settings). When booking, "Ask [name] first": only that driver sees the request for 2 minutes, then every driver does, so the ride is never held up. Kept on the rider's account; drivers never see who saved them, and the app never receives a driver's account id. A blocked driver can't be a favorite.
- **Complimentary items (driver Settings):** water, mints or gum, sealed snacks, phone chargers, face masks, tissues, umbrella. Only on rides over $10: the driver chooses "Accept with complimentary items" or "Accept without", and the rider sees "Complimentary in your driver's car, just ask: …" only when the driver chose "with". Free only, sealed store-bought food only, offered when asked.
- **Weather card (in Michigan):** links to the National Weather Service Detroit radar and MDOT Mi Drive live traffic.

## Booking fee and who pays the trip insurance (Jeanell's decision, Dec 17)
- **$2.99 booking fee** on every booking, shown as its own line before paying and on the receipt. STEARSafe keeps it; it is never discounted and never comes out of the driver's pay.
- **Trip insurance is split** between rider and driver by default (rider pays the odd cent). Riders see "your half; your driver pays the other half" before paying; drivers see "after $X trip insurance (your half)" on each job.
- **Drivers can pay all of it** (Settings → Trip insurance). On rides paid by card, the rider's half is refunded to them when that driver accepts, once, and it comes out of the driver's pay. Failed refunds are retried by the daily cleanup.
- **Companies pay all of it** on rides billed to a company group; the driver pays none. The driver's drive to the pickup is always the driver's.
- Receipts now also show the pet fee, community discount and refunds correctly on the phone (those fields weren't reaching the app before).
- Tests: tests/fees.test.ts; end-to-end check IS1; fare checks updated for the fee and the split.

## Trip purpose for taxes covers every service (Jeanell: keep it, include deliveries)
- Riders choose what each booking is for (personal, business, medical, school, college, childcare) on rides, freight, courier and escort jobs; the question says "trip" or "delivery" to match.
- Food Hub delivery orders now ask "What is this delivery for?" (personal, business, medical) and carry the answer to the delivery job.
- The yearly business and medical downloads now have a Service column and show the amount actually paid (refunds taken off).

## Privacy sweep (Jeanell, Dec 18: remove anything that could cause harm, liability or fraud)
- Removed the STEARSafe tax ID from the old merchant contract screen and One Stop's tax ID from the family-of-apps card ("EIN on file").
- New guard test (tests/noPrivateData.test.ts) fails if a tax ID, SSN, PTIN, federal registration number, the founder's NPN or home address, or a legal document file ever appears in the app. Same guard added to T.E.A.R.S. and the Odyssey.
- One Stop's EIN (85-3488624) is back on the One Stop donation card: One Stop takes donations through Givebutter to fund its opening (building, staff, programs), its EIN is public by law, and donors need it. The guard test allows that one number only.
