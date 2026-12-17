# STEARSafe v2.7 — where each claim of U.S. App. No. 19/767,352 lives in the code

Status: **Patent pending.** This map is for STEARSafe and its patent attorney. It is not legal advice.

| Claim element | Where it is built | Tested by |
| --- | --- | --- |
| **1(a)** capture the operator's voice samples at set intervals | `src/v1/voice/recorder.ts`. The check is required at the start of duty and every 2 hours (`shared/safety/restartHold.ts` `checkDue`, enforced in `server/v1.ts` accept route) | e2e 2, 4 |
| **1(b)** FFT to extract F0 shift, pitch jitter and formant tremor | `shared/safety/voiceFeatures.ts`: radix-2 FFT, F0 via inverse-FFT autocorrelation, jitter, shimmer, F1 tremor, pauses | unit: FFT, F0 at 16/48 kHz, tired vs rested |
| **1(c)** compare with a stored baseline voice profile | `shared/safety/voiceScore.ts` `buildBaseline`, `scoreCheck`. Server re-scores; the phone cannot grade itself | unit + e2e 3, 7 |
| **1(d)** over threshold → relay command to the vehicle's CAN-bus interface to restrict restart upon halt | `server/safety.ts` `applyRestartHoldToVehicles`; `server/vehicles.ts` queues the signed lock when the vehicle parks; `src/v1/guardModule.ts` relays it over Bluetooth; `hardware/guard-module` firmware enforces 0 mph + ignition off | e2e 10–14, 22; firmware compile check |
| **2** 5-minute visual countdown on a head-up display before the command | `src/v1/RestartHoldCountdown.tsx` (mirrored HUD mode, screen kept awake, spoken warnings); timing enforced on the server (`settle`) | unit: countdown; e2e 7–10 |
| **3(a)** intercept ride acceptance telematics from the TNC driver app | `server/v1.ts` accept route records time and GPS of acceptance (`tax.acceptFix`) | e2e 5 |
| **3(b)** mileage and fuel per ride session | `src/v1/tripMeter.ts` (GPS per leg); `shared/safety/scheduleC.ts` `fuelGallons` | e2e 5 |
| **3(c)** sort earnings, tolls and expenses into Schedule C lines | `shared/safety/scheduleC.ts` (IRS rate by date: 72.5¢ Jan–Jun 2026, 76¢ Jul–Dec 2026); `server/safety.ts` `/api/v1/tax/schedule-c`; `src/v1/TaxSummary.tsx` | unit + e2e 6 |
| **4** server allocates priority dispatch and airport queues by verified voice safety scores | `shared/safety/dispatchPriority.ts` (score, tiers A/B/C, first-look delays, DTW queue, `allocateSlots` for AV/fleet units); enforced in `server/v1.ts` accept route | unit + e2e 18–20 |

## Honest limits

- **Voice thresholds need real-world calibration.** Tests use synthetic voices. Before launch, run a pilot that records
  rested and tired drivers, with their consent, to tune `PASS_BELOW` and `FAIL_AT` in `voiceScore.ts`. This is a fatigue
  and impairment *screening* tool, not a medical device or sobriety test, and the app says so.
- **Claim 1(d) needs a Guard module in the vehicle.** Without one, the app still takes the driver off jobs, but it cannot
  block the starter. The module is a reference design that has not been built or certified yet (see `hardware/guard-module/README.md`).
- **Claim 4 "5G V2X".** The phone sends over whatever network it has, 5G where the carrier provides it. The app does not
  control the radio. "Autonomous vehicle dispatch bandwidth" is implemented as `allocateSlots` for whatever AV or fleet
  units a partner registers. No AV partner is connected yet.
- **Privacy.** No audio, voiceprint or face image is stored on the server. The phone sends 8 numbers per check. The
  baseline is the average of those numbers.

## Related application: TEARSafe broadcasting (docket TEARSAFE-SOC-PROV-2026-0901, provisional)

In-ride T.E.A.R.S. Channel TV and TEA Radio are part of the TEARSafe broadcasting provisional, not the claims of 19/767,352.
The rider-facing player is `src/v1/MediaScreen.tsx` (video for riders, and for drivers while parked and waiting; audio only while driving or on a trip). The provisional's
other elements (biometric watermarking, telemetry HUD overlay on streams, mesh relay, 70/30 vaults, prepaid escrow)
belong to the TEARSafe/TEARS Channel apps and are not built into STEARSafe.
