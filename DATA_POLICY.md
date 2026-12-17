# STEARSafe Zero-Honeypot Data Map

"Zero honeypot" here means STEARSafe keeps no central store of sensitive data that would be worth stealing. Below is where each piece of data actually lives in v1.2.

| Data | Where it lives | On STEARSafe servers? |
|---|---|---|
| ID photo, selfie, face measurements | Stripe Identity only (if the user chooses to verify) | **No**. The server rejects any ID image or audio upload and stores only "verified / not verified". (The driver profile photo below is separate.) |
| Voice audio | Never recorded. Commands are converted to text on the device. | **No** |
| Emergency contacts | The rider's phone (`localStorage`) | **No** |
| Driver drive-time / break timer | The driver's phone (`localStorage`) | **No** |
| Speed used for hands-free mode (v2.8.3) | The driver's phone only, in memory; only "on/off" is used | **No** |
| Driver verified flag | The driver's phone (Phase 2: server, as a yes/no flag only) | **No** |
| SOS log (time, GPS if available, route) | Server memory and server log | Yes. It's needed so the team can follow up. |
| Trips (pickup, destination, driver) | Server memory (lost on restart) | Yes |
| Driver profile photo (v2.9) | Server (`users/{id}.photo`, a 320 px JPEG), copied onto each trip the driver accepts | **Yes, by law.** Michigan (MCL 257.2133) requires riders to see the driver's picture before pickup. It is a picture for people to look at. STEARSafe never runs face matching on it, and it is removed from trips when the account is deleted. |
| Trip messages (v2.9) | The trip record, last 40 messages | Yes. Phone numbers and links are removed before saving. |
| Ratings and tips (v2.9) | The trip record; the driver's average | Yes. Low ratings and safety reports go to `safetyReports` for review. |
| Vehicle Sharing renter records (v2.9) | `carShareDriverRecords`, server-only, never readable from the app | **Yes, by law.** Name, address, license number and state (MCL 257.2252), kept 3 years (MCL 257.2243). Never shown to the owner. |

Phase 2 note: a real rideshare service must keep trip records. Michigan's TNC rules and insurers require them. "Zero honeypot" should mean minimal, encrypted trip records with a deletion schedule, and **never** biometrics or ID images. It cannot mean no records at all.

## Voice safety check (v2.7)

- The phone records the driver reading one sentence, analyses it on the device, and deletes the recording immediately.
- Only 8 numbers are sent: average pitch, pitch spread, pitch steadiness (jitter), loudness steadiness (shimmer),
  vowel tremor, share of voiced speech, pause share, and seconds of speech.
- The server stores the baseline (the averages of those numbers) and, for each check, the time, result, score and
  plain-language reasons. No audio, voiceprint or face image is stored anywhere by STEARSafe.
- Check history older than 30 days is not used for the safety score. Drivers can delete their account and all of this
  data from Settings.

## Background checks, ID facts and payouts (v2.8)

- Checkr holds background reports. STEARSafe stores only the status (clear / review / not eligible), the date and Checkr's IDs.
- From the ID check STEARSafe stores only: 19 or older (yes/no), document type, and license expiry date. No birth date is stored.
- Bank account and tax ID details are entered on Stripe's page and held by Stripe. STEARSafe stores only the Stripe account ID.

## Voice commands ("Hey STEARSafe", "OK STEARSafe", "Help STEARSafe")

- Off until the user taps the microphone button. Works only while the app is open on screen.
- The phone's own speech service (Apple on iPhone, Google in Chrome/Android) turns speech into words. STEARSafe receives the words only, never audio, and does not store them.
- "Help STEARSafe" opens SOS. Bookings only fill in the form; the user still confirms the price and pays.

## Languages and translation

- Each user picks a language (Settings). Trip messages are translated for the other person automatically and free; the original is kept with the translation on the trip, as messages already were.
- Voice commands work in the user's language: the recognized words (never audio) are translated to English to be understood, and replies are translated back and spoken.
- Translator Day Pass ($25/day): text is sent to Google Cloud Translation and the result shown and spoken. Nothing is stored.
- "Top 5 local languages": the phone's location is reverse-geocoded once to country/state/county and not stored.

## Road Watch (mounted phone cameras)

- Off until the driver starts it. Uses the back camera (road) and/or front camera (driver), one at a time in the browser.
- Frames are analysed on the phone by Google MediaPipe models and immediately discarded. No video, photo or face data is recorded, stored or uploaded. Only a count of warnings for the current drive is kept, in memory.
- Driver aid only: it never controls the vehicle.

## Bluetooth

- Uses the phone's own Bluetooth connections (car, headphones, controllers). STEARSafe does not scan for, list or store nearby Bluetooth devices, except Vehicle Guard pairing in the native app, which you start yourself.

## Family & company groups

- Stored: group name and type, members' first names and roles, monthly limits and this month's spending, and the last 4 digits of the group card (the card itself stays with Stripe).
- Members see only their own limit and spending; admins see everyone's, plus pickup and drop-off for rides waiting for their OK.
- Invite links are random, work once and expire after 7 days. Leaving a group removes you from it right away.

## Window sign and ride check-in

- Scanning a driver's sign shows anyone the driver's first name and car. The plate and photo are shown only to the rider whose trip it is.
- Ride check-in stores only the time of the rider's answer. "I need help" stores a safety report with the trip, the time and the location, for the STEARSafe safety team. Nothing is listened to or recorded.

## How long data is kept

See shared/privacy/retention.ts and WHATS_NEW_v2.10.1.md. Trip details are wiped 24 hours after a trip; the record Michigan requires (MCL 257.2113) is kept 13 months, then deleted. Location history for vehicles is kept 7 days. Recordings and face images are never stored on the server.

## We never sell the customer list (v2.10.2)

STEARSafe never sells, rents, trades or gives away its customer list or anyone's personal information, to anyone,
for any price: not advertisers, data brokers, automakers, lenders, insurers or partner companies. This is in the
privacy policy (section 4) and the terms (section 8), and binds any future owner of STEARSafe.

How the code keeps the promise:
- No route returns a list of customers, phone numbers or emails to anyone but the person themselves.
  Partners (licensing API, insurers, lenders, agencies) get only vehicles or drivers the person chose to share.
  `tests/noCustomerList.test.ts` fails the build if a partner or admin route starts returning phones or emails.
- Alert-list numbers and emails are used only for urgent vehicle alerts, after the person opens their invite and
  agrees. Leaving or being removed deletes them; the record itself is deleted 30 days later.

## Vehicle Guard urgent alerts (v2.10.2)

| Data | Where | Kept |
|---|---|---|
| Alert list (name, role, phone and/or email, which channels they agreed to) | `alertContacts`, server-only | Until they leave or are removed (then the number/email are deleted at once, the record after 30 days). Unaccepted invites: deleted 7 days after they expire. |
| Owner's alert phone/email | `vehicles/{id}.ownerAlert` | Until changed or the vehicle is removed |
| Alerts sent | `vehicles/{id}/alerts` — kind, time, how many people, how many texts/emails. **No location.** | 90 days |
| Live location | `vehicles/{id}.liveLoc` — only while reported stolen or moving with the engine off | Cleared at the next normal start/park, check-in, or recovery |
| Module check-in | Last check-in time and 4 yes/no flags (engine on, backup power, cover open, moving) | Latest only |

Lenders: no location while the loan is current. Only at 60+ days late, with a repossession order (the lender enters
it; the owner is told), or during a confirmed theft if the owner agreed in the financing contract.

## Safe way home and crash detection (v2.11.0)

| Data | Where | Kept |
|---|---|---|
| Handoff (car, held driver, chosen contact, status, times) | `handoffs`, server-only | 30 days after it ends or expires |
| Crash incident (time, location, speed, impact, how many contacts texted) | `incidents` | 13 months (safety records) — **no phone numbers** |
| Emergency contacts used for crash texts | Stay on the phone; sent for that one message only | Not stored on the server |
| Motion/speed for crash detection | Phone memory only while on duty / on a trip | Never stored |

## Food Safety Hub and trip purpose (v2.13.0)
| Data | Where | Kept |
|---|---|---|
| Vendor business info, license/certificate/policy numbers and expiry dates | `foodVendors` | While listed. **No document images.** |
| Food orders: items, amounts | `foodOrders` | 7 years (tax records), no personal data after 24 h |
| Customer name for the order, delivery spot | `foodOrders` | Wiped 24 h after the order is finished |
| Trip purpose (business/personal) + optional note | the trip record | Same as the trip (13 months) |

## Health & wellness (v2.14.0)
Weight, height, blood pressure, water, stretch times, DOT card date and streak: **only on the phone** (`localStorage`). Never sent to the server, employers, fleets or partners.

## Ride options (Dec 17, 2026)
- **Pets:** kind, size and carrier on the trip record only. **Shared rides:** the order of stops, wiped 24 hours after the trip; riders see only each other's first name.
- **Split fare:** STEARSafe keeps the amount, the ride's id and paid/not paid. Friends pay on Stripe's page; their name and card stay with Stripe. Links are deleted 30 days after they expire.
- **Flight tracking:** only the flight number is sent to FlightAware (AeroAPI) to get the landing time. The number and status are wiped 24 hours after the trip. Add FlightAware to the privacy policy's list of service providers before turning it on.
- **Weather:** the phone asks Open-Meteo (conditions) and the U.S. National Weather Service (official warnings) directly, with a location rounded to about 1 km. STEARSafe's servers never see it. Add both to the privacy policy's list of services.
