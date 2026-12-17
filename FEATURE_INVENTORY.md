# STEARSafe feature inventory (master list)

Compiled Dec 11, 2026 from Jeanell's earlier builds (Oct–Nov 2026 assistant spec and screens), her patent filings and her messages, compared against the working app (src/v1 + server). Keep this list current so nothing is dropped again.

## Working in the app (v2.9.5)
- Rides, medical courier, freight, escort/pilot car; book now or schedule; upfront price; Stripe payment; receipts
- Verified drivers: background check, driver photo, two-hour driving limit, voice fatigue check with restart hold
- SOS (911 + live location text), share-my-trip, meet-up check, trip messages
- Voice commands: Hey / OK / Help STEARSafe (while the app is open), in the user's language
- Ride preferences: silent / low / moderate / chatty, music choices, text-only
- Automatic translation of trip messages (free); Translator Day Pass ($25/day) with top 5 local languages
- Accessibility: wheelchair, service animal, deaf or hard of hearing, needs help
- Ratings, tips (100% to driver), driver payouts, tax summary (Schedule C)
- Cancellation policy (more lenient than Uber/Lyft, higher fee)
- Vehicle sharing, insurance quotes, franchise territories, partner portal
- T.E.A.R.S. Channel & TEA Radio; Give to One Stop
- Flight and Airbnb search links by voice (not booking)
- Per-trip insurance by period (rider Period 3 on the price; driver Period 3 + Period 2 from earnings; insurance pool ledger)
- Partner licensing: companies (Uber, Lyft, fleets, medical, school, delivery) license safety modules; driver consent; 8% royalty; API keys
- Driver window sign (QR) riders scan to check it's their driver
- Private "How's your ride?" check-in with quiet help button
- Walker/cane/folding wheelchair needs; cabin temperature preference
- Child car seats required: family brings one or driver supplies it ($10, $5 to driver); surprise child at pickup; buckle-in check before start
- Emergency contacts (SOS one-tap text) and required break after 2 hours online (already existed)
- Family & company groups: one card, up to 5 admins, admin OK for rides over $50 (15-min expiry), group and personal monthly limits, invite links
- Bluetooth: car display / steering-wheel buttons for TEA Radio, headset button to talk, controllers and remotes (all three apps)
- Road Watch: mounted phone watches the road (people, cyclists, animals, closing fast on the car ahead) and the driver (drowsy, looking away); spoken warnings; on-device, nothing recorded

## In earlier builds but NOT in the working app yet
| Feature (from earlier spec) | Notes before building |
|---|---|
| Split ride fee with group members | |
| Flights: status, booking, cancel with $50 fee | Needs a licensed booking partner (e.g. InteleTravel advisor link or a flight API) |
| Food & package delivery, DoorDash / Uber Eats / Grubhub / Spark / Amazon integrations, 25% upcharge on outside services | Needs partner APIs/agreements |
| Wheelchair rides +25% upcharge | **Do not build as written:** the ADA does not allow extra charges for wheelchair accessibility. |
| Rewards ($5 for every 10 rides) | |
| Request a previous 5-star driver; driver "special requests" setting | |
| Driver music/station preferences shown to riders; local radio stations | |
| Airport/event insights, flight delays, ideal departure time | |
| Arrival/delay alerts to contacts by text; calls from the app | |
| Bitcoin payment (with fee shown) | |
| School / daycare tax tagging of rides | |
| Support portal: trip issues, refund requests | |
| B2B affiliate contracts (15–25% commissions) | |
| New drivers: only $15+ jobs for first 30 days; $5 minimum fare top-up | |
| Privacy zones (blur exact addresses) | |
| Secret SOS word / always-listening wake word when the app is closed | Needs the store apps (Siri / Google Assistant shortcuts); not possible in a web app |

## Found in the older builds (Aug 26 – Dec 2, 2026), not yet in this app

Checked 13 older zips (about 300 files not in this app). Worth building, after the list above:

| Feature | Older file |
|---|---|
| Recurring rides (work, school, medical appointments) | RecurringTripReminderModal |
| Easy mode: large text, high contrast, no motion, screens read aloud | AccessibilityHubModal |
| Courier proof of delivery: drop-off photo + package QR/barcode scan | CourierDropoffVerificationDesk |
| Vehicle photos (dashboard, front, back, both sides) + reminder before the inspection expires | VehicleFivePhotoSafetyScannerModal, VehicleInspection25PointReminderModal |
| Driver earnings: weekly summary, 30-day trend, tips vs. fares, mileage export | WeeklyEarningsSummaryTab, Driver30DayEarningsTrendChart, DriverDataExportModal |
| Driver weekly consistency bonus | DriverWeeklyBonusModal |
| Rider referral credit (one level only) | ReferralPortalModal |
| Gift cards (via Stripe) | PreloadAndGiftCardModal |
| Weather alerts on long trips; nearby fuel / EV chargers | ActiveRideWeatherWidget, FuelProximityToastNotification, EVChargingStationMap |
| Two-step sign-in (authenticator app) | TotpMfaModal |
| Suggestions box | UserSuggestionsAndBountyModal |
| New driver walkthrough | DriverOnboardingTourModal |

Deliberately left out:
- Engine cut-off from voice or "slurred speech" analysis (CAN-bus lockdown): only parked vehicles are ever locked.
- Face/voice biometrics for payments, lottery, marriage, prisons, deeds, dealers and anti-theft: no face or voice data on the server.
- AI medical exams; "nearby risky driver" radar; campus lockdown; restraining-order enforcement: medical and legal claims, and surveillance of other people.
- Business portals (patents, press, investors, tax prep, insurance brokerage, wealth/credit/health, real estate): they belong outside the rider app, and some need licenses.
- Founder gateway with PINs written in the code; the private Vince Smith contract; a private Gemini link; "zero liability" and "$1,000,000 coverage" promises.
- Multi-level referral chains and a 5% "kickback" wallet that holds customers' money.
- Dashboards filled with made-up numbers (leaderboards, telemetry, fatigue heat maps).

## Jeanell's to-do (outside the code)

- [ ] **RapidSOS:** apply as a Tech Partner (developer.rapidsos.com → Tech Partners → "How to become a tech partner", or rapidsos.com → Book your demo → Business: app). Ask for: sending the driver's/car's exact location to 911 from STEARSafe's SOS and impaired-driver screens.
- [ ] Set `DRIVER_SIGN_SECRET` and `GOOGLE_TRANSLATE_API_KEY` on the server.
- [ ] 990-N for One Stop due May 15, 2027.
- [ ] Full patent filings due by Sep 1, 2027.

## Next builds (agreed)

1. Impaired driver, safe way home: car stays locked once parked → one-tap 911 with exact location (automatic with RapidSOS later), a contact drives the car (one-time unlock), or a STEARSafe ride home.
2. Printed STEARSafe emblems with each driver's own permanent QR (revocable), alongside the 10-minute phone code.
3. **STEARSafe Food Safety Hub** (badge: "STEARSafe Verified Vendor"): a separate app for food and ice cream trucks: large QR placard, compliance checks, menu and stock, prepaid orders. Customers see where the truck is now, when it reaches their stop (live arrival time on its route), or where to pick up from a parked truck; they get a text or alert when it's close or the order is ready. (Older build had MobileVendorIceCreamSafetyModal: placard, background check, plates, insurance, health permit.)
   - Prices (starting points): $199/year per truck; $75/year per extra driver or helper; $99 first year for founding vendors; 5% on prepaid pickup; 15% on STEARSafe delivery + customer delivery fee (driver gets 80% of it + all tips).
   - Later: same badge for restaurants delivered by STEARSafe (food service license, certified food safety manager, latest inspection), plus tamper-evident sealed bags and hot/cold bags on every STEARSafe food delivery.
   - One menu and stock system for all three kinds of seller: food trucks, restaurants and grocery stores. Each updates items, prices, photos, allergens and "sold out" from their phone, and customers order through STEARSafe. Grocery adds a Michigan food establishment license check, item substitutions, and cold-chain delivery. Alcohol and tobacco stay off until the licensing is sorted out.

## Full re-read of the older builds (all 222 screens + data files), Dec 12

Missed in my first pass. Older file in brackets.

### Safety
1. **Teen accounts (13–17):** a parent with ID creates and approves the account; pickup PIN; parent watches the trip live; only top-rated drivers who opt in. [IdentityRegistrationModal, UserTrainingOnboardingModal "Escort PIN", AppSuite #1013 Juvenile Safe Escort Transit]
2. **Silent safe word:** say a secret phrase (or "Hey STEARSafe, silent alert") and SOS goes out with GPS to contacts and the safety team, with nothing showing on screen. [VoiceCommandsModal, TearSafePrivateGroupsSection]
3. **Rescue ride:** if a trip has a safety problem, the nearest top-rated driver is sent to pick the rider up and finish the trip; rider refunded; the first driver's pay held for review. [NearbyRiskyDriverAlertModal]
4. **Never match again:** rating under 4 stars blocks that rider–driver pair for good; drivers can choose "preferred riders only"; private notes about past trips. [experienceNotesEngine]
5. **Traffic-stop code for police:** driver shows a QR that proves STEARSafe status, insurance and background check. [DriverQrScanner]
6. **Family kept informed** in emergencies and impaired-driver cases: where the car is, who is picking it up, EMS status. [FleetOwnerSafetyAlertsModal]
7. **Trusted second person** who can lock the car or account if the owner can't. [AccountBeneficiaryAndRiderVerificationModal]
8. **Pre-trip safety summary** for the rider: driver passed the voice check X minutes ago, inspection current, Vehicle Guard on. [TripReliabilitySummary]
9. **Screen locks to voice + big buttons while the car is moving.** [HandsFreeDrivingOverlay]
10. **Automatic refund** when GPS shows a big unexplained detour. [StearSafeSupportHub]
11. Voice commands: background-noise filtering, slang/accent dictionary, alerts that cut through road noise, alertness sounds on long drives. [noiseCancellationEngine, accentSlangDictionary, spatialAudioAlert, FatigueSoundscapeControlModal]

### Medical rides (One Stop)
12. **NEMT ride types:** wheelchair van with ramp, stretcher van, bariatric lift, senior shuttle; hospitals and clinics book for patients (discharges, therapy). [HealthcareNemtPartnersModal, DriverMedicalScheduling]

### Drivers
13. Background-check fee $30–$45 paid by the applicant, refunded as a welcome bonus after 10–15 safe trips (courier / standard / clinical tiers). [driverVettingReimbursementEngine]
14. Elite drivers (4.9★+): better pay split and weekly bonus priority; vehicle reliability credit. [DriverPerformance30DayWidget, DriverLeaderboardModal]
15. Rule: cars without Vehicle Guard do deliveries only; with it, rides too. [VehicleDeviceCompatibilityModal]
16. Offline route saved for dead zones. [OfflineMapSyncModal]
17. Driver academy before the first trip, including child-escort rules; 5-star etiquette guide. [UserTrainingOnboardingModal, FiveStarDriverGuideWidget]

### Riders
18. Driver match options: 5.0★ drivers only; music-taste matching from TEA Radio favorites. [RiderPreferencesAndTierSubscriptionsModal, RadioControlWidget]
19. Tag trips for taxes: medical, commute, business. [TripTaxNoteEditor]

### Emblems / business
20. Headrest card QR inside the car (verify driver, SOS, tip) with the window emblem; safety decal shop. [StearSafeEmblemMarketingPortal, RevenueExpansionPortalModal]
21. Partner mechanics/dealers with discounts; "driver food truck pit stops" (ties to Food Safety Hub). [LocalPartnersFinder]
22. Revenue ideas from the old builds: $2.50 "Safety & Anti-DUI Escort" fee; Vehicle Guard anti-theft subscription ($29.99–$34.99/mo). [RevenueExpansionPortalModal]

### Found on checks 2 and 3 (logic, data and server files)
23. Vehicle Guard compatible-vehicle list by make (GM, Hyundai/Kia, Stellantis…). [compatibleVehiclesData]
24. 25-point inspection checklist (brakes, steering, lights…) with a printable report. [inspectionReportPdf]
25. Receipt reader that sorts maintenance receipts into Schedule C lines. [scheduleCDeductionService]
26. Ring cameras: package custody, delivery claims, business sign-up (needs a Ring partner agreement). [dec-2 server: /api/ring/*]
27. Alexa skill: "Alexa, ask STEARSafe…" (needs an Amazon developer account). [dec-2 server: /api/alexa/webhook]
28. Live emergency beacon that police can open during an SOS. [firebase-blueprint: SafetyBeacon]
29. App Store without a Mac: Ionic Appflow cloud builds. [README_APP_STORE_EASY.md]

## Three more checks (Dec 12): main app files, the original STEARSafe rules, file-by-file accounting

### Your original STEARSafe rules (aug-26 build, src/types.ts SYSTEM_INSTRUCTION; same in later builds)
Not yet built:
30. **Rider 4-digit PIN at pickup:** the driver enters the rider's PIN before starting the trip. [DriverSupportAiModal]
31. **Emergency can't be cancelled** until the dispatcher confirms help arrived; identity shared with responders. Deaf or mute riders get a big **"SOS HELP"** button that tells dispatch they can't hear or speak. (Automatic dispatch needs RapidSOS.)
32. **Trip purpose on every booking:** Personal, Business, Childcare, School, Daycare, Education; monthly statements (24 months) and yearly summaries (7 years). ⚠️ conflicts with deleting trip records after 13 months: see decisions below.
33. **Ride pool:** share with another rider going the same way for 30% off.
34. **Pet rides:** pets muzzled or crated; owner says "accompanied" or "unattended"; $150 cleaning hold; $15 liability fee per ride or proof of own coverage. **Pet portal:** grooming, vet visits, emergency care, food and supplies.
35. **Blind riders:** spoken pickup and arrival cues; driver told to help with guided entry.
36. **Language matching:** prefer a driver who speaks one of the rider's languages.
37. **Restaurant reservations** ($5 non-refundable booking fee) and **hotel/Airbnb bookings** ($15 processing fee).
38. **Overflow partner rides:** when Uber or Lyft can't find a driver, they send the ride to STEARSafe at their rate +25%.
39. **Rewards detail:** $5 for every 10 rides if those 10 cost $75–$100, plus $5 for each extra $100.
40. **Drivers opt in to "Special Requests"** from past riders and see their history with that rider (trips, distance, total paid, tips).
41. **Change delivery items** until the driver starts the pickup.
42. **Voice extras:** "I'm ready to STEARSafe"; call or text a contact; "notify [name] of my ETA"; play a playlist.
43. **Ideal booking time** suggestions from traffic, events and flight schedules.
44. **T.E.A.R.S. subscription:** free for anyone who uses STEARSafe at least once a month; otherwise $7.99/month or $79.99/year.
45. Masks ($3 each: $2 app, $1 driver) and health screening questions (COVID-era rule).

### Driver rules (DriverSupportAiModal)
46. **Speed alerts:** no warning up to 5 mph over the limit; above that, warnings and rating impact; alert when driving much slower than traffic.
47. **Cabin noise level** (decibels only, no audio saved) to spot distress.
48. **Minors:** parent PIN and live parent map; first-aid–certified drivers get +20% priority on school runs.
49. **Payouts every Monday 8 am;** instant cash-out for $0.50; **$150 bonus for 50 compliant trips** a week.

### From the main app files and the remaining screens
50. **Detroit–Windsor cross-border rides and freight** for drivers with a passport and FAST/NEXUS card. [CrossBorderDriverPassModal]
51. **Safety check for drivers who can't speak:** a tap-and-reflex puzzle instead of the voice check. [DriverCognitiveVerificationModal]
52. **Self-driving cars:** owners can put them on STEARSafe; riders can choose human or self-driving. [AutonomousVehicleOwnerPortal, RiderVehicleSelectionModal]
53. **Business checks for partners and vendors:** EIN letter and state certificate of good standing. [BusinessComplianceUpload]
54. **Company fleets can't track drivers off-shift** without the driver's written opt-in. [CorporateFleetTelemetryGovernanceModal]
55. Lenders as partners (starter lock on financed cars when parked) — needs a lawyer first. [FinanceLienholderPortalModal]
    **Lender privacy rule (built v2.10.2):** no location while the loan is current; only at 60+ days late, a repossession order, or a confirmed theft with the owner's consent. Lender told of confirmed theft and recovery.
56. Always-on location sharing with family (with time limits). [ShareLiveLocationModal]
57. Truck stops, scales and showers for freight drivers. [SplitRouteMap]
58. Optional driver wellness (water, breaks, health plan). [DriverWellnessRemindersModal, DriverHealthAndSafeRecordModal]

### Older numbers that differ from what we've decided since (kept as decided unless you say otherwise)
- Cancellation: old 15% → now $5–$10 by trip length and distance driven.
- Child with no car seat: old $15 cancel fee ($10 app, $5 driver) → now the $5–$10 no-show fee, all to the driver.
- Wheelchair +25% and outside-provider +25%: ADA forbids charging extra for a wheelchair; the outside-provider +25% fits the overflow-partner idea (item 38).
- Bitcoin: rider +5%, drivers paid in Bitcoin with a 2% fee: needs a money-transmitter/legal review first.
- Emergency recording: the old rules recorded cabin audio during SOS; with "no audio on the server", recording can stay on the phone only.

### Every older screen file is accounted for
All 222 screens were sorted: built in today's app, on this list (with the file named), or left out for the reasons at the top (biometrics on servers, surveillance, medical or legal claims, business portals, made-up numbers). Tool screens (menus, date pickers, loading skeletons) need no feature of their own.

## Missed in earlier passes, found Dec 13

59. **Automaker (OEM) contracts.** STEARSafe built into new cars at the factory (GM, Ford, Tesla, Toyota, Stellantis): $150–$250 per car built + $5–$8/month per connected car (old plan: 80% STEARSafe / 20% automaker). [UserAiBusinessPlanSection "oem_sales" tab, B2BSaasRoyaltyLicensingPortal "OEM_SDK" tab]
60. **Consumer plan for everyday owners, families and teen drivers:** $19.99–$29.99/month per vehicle. [UserAiBusinessPlanSection]
61. **Illegal / predatory tow defense:** "Hey STEARSafe, report unauthorized tow"; car moving with the engine off. [VoiceCommandsHubModal] — **built v2.10.2** as the "moving with the engine off" alert (never labeled illegal).
62. **Dealer test-drive check-in** and title/lien binding at the dealership. [AutoDealerAndCreditBiometricsModal] (fits the automaker pitch; no face data stored)
63. **Never sell the customer list** (Jeanell, Dec 13) — **built v2.10.2**: privacy policy §4, terms §8, test `noCustomerList.test.ts`.
64. **Urgent tamper alerts** (Jeanell, Dec 13) — **built v2.10.2**: Guard module unplugged, cover opened, moving with the engine off, cellular module silent, driven without its module → owner, co-owners, admins, proxies, drivers by app, text and email.
65. **Impaired driver's safe way home** — **built v2.11.0** (contact drives with at-the-car unlock, priority ride home, 911 with location, family told, re-lock at park).
66. **Automatic crash detection** — **built v2.11.0** (30-second countdown, contacts texted, 911 button).
67. **Quick safety items** — **built v2.12.0**: pickup PIN, silent SOS, safe word, SOS HELP (deaf/mute), speed alerts, traffic stop help, teen accounts, never match again, tap check.
68. **Business or personal trip purpose** (missed earlier; Jeanell caught it Dec 13) — **built v2.13.0**.
69. **STEARSafe Food Safety Hub** — **built v1.0** as its own app + server API in v2.13.0.
70. **Driver health & wellness** (stretch/circulation, water, healthy food picks, private BMI/BP log, DOT card reminder) — **built v2.14.0**, private, no employer sharing.

See **MASTER_CHECKLIST.md** for every old screen and its status.
