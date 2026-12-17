# STEARSafe v2.7 — the patent-pending safety system, working end to end

## For drivers
- **Voice safety check.** Read one sentence aloud. Do it 3 times once, while rested, to set your baseline. Then do it
  at the start of each shift and every 2 hours. The phone analyses your voice itself and deletes the recording; only
  8 numbers are sent.
- **5-minute safety countdown.** If a check shows strong signs of fatigue or impairment, a 5-minute countdown starts,
  with spoken warnings. HUD mode mirrors it for reflection in the windshield. You get one retake.
- **Restart hold.** After the countdown, your vehicle is never stopped while moving. Once you park and turn it off, a
  paired Guard module blocks the next start until you rest 15+ minutes and pass a check.
- **Safety tiers and priority jobs.** Your safety score sets your tier (A, B or C). Tier A gets the first look at
  airport, medical and escort jobs, and the front of the DTW airport queue.
- **Schedule C tax summary.** The app measures real GPS miles from accepting a job to drop-off. It records tolls and
  parking and your own expenses, and sorts everything into Schedule C lines using the IRS rate for the date driven.
  You can export it as a CSV for your tax preparer.

## For vehicle owners
- **Connect to your Guard module over Bluetooth.** Starts and parks record automatically, and lock/unlock commands go
  straight to the module.
- Every command is signed by the STEARSafe server, and every reply is signed by the module.

## For developers
- `npm test` runs the unit tests (15) and the end-to-end route test (22 checks, in-memory database).
- New: `shared/safety/*`, `shared/guard/protocol.ts`, `server/safety.ts`, `hardware/guard-module/`.
- New dependency: `@capacitor-community/bluetooth-le` ^7. Add `NSBluetoothAlwaysUsageDescription` (see APP_STORE_GUIDE.md).
- See `PATENT_CLAIMS_MAP.md` for where each patent claim lives in the code.
