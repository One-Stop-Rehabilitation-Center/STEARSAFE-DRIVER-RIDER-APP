# STEARSafe Family: Five-App Plan

| # | App | Source | Status | Gemini to remove |
|---|---|---|---|---|
| 1 | **STEARSafe** (stearsafe.com): one app with a rider ⇄ driver toggle. Covers rides, long-haul trucking dispatch (LoadBoard), escort drivers, medical couriers / NEMT, home & delivery (Ring, package claims) and the tax portal. | GitHub `stearsafe-driver-rider-app` (v1.2 fixes) + Nov 6 ZIP screens | **v2 built on real data:** Firebase accounts, all 4 services, Stripe payments, approved drivers, SOS, 2-hour check, ID check, tax CSV. Next: setup + test build (see STEARSAFE_V1_SETUP.md). | Done: GitHub version has no Gemini. (Nov 6 ZIP's `GeminiAiSuiteModal` is not used.) |
| 2 | **T.E.A.R.S. Channel TV** (tearschannel.online) (iPhone, Android, Roku, Fire TV, Apple TV) | `Tears-Channel-TEA-Radio` repo + Roku app from the Oct/Nov ZIPs | Not started | `server.ts` (radio-frequency scout), `StearSafeAiAdStudio` ("Refine with Gemini") |
| 3 | **TEA Radio** | `Tears-Channel-TEA-Radio` repo | Not started | Same repo as #2 |
| 4 | **S.T.E.A.Reality: The Jeanell Land Odyssey** (game, run by One Stop Rehabilitation Center, academy.onestoprehabilitationcenters.org) | `JEANELL-LAND-ODYSSEY` repo | **Done in this delivery**: Gemini removed, written mentor answers, no face data, phone-app setup | Done |
| 5 | **STEARSafe Institutions**: banking, insurance, government | Nov 6 ZIP: Finance Lienholder, Insurance, Municipal Law Enforcement, Officer Login, Correctional, State Lottery, Real Estate Deed, Auto Dealer & Credit, Merchant Anti-Fraud, High-Stakes Auth | Not started. These screens are demos; real identity checks would use the same Stripe Identity link as app #1. | Check during the build |
| — | Executive Dashboard (yours, **private**, never in the stores) | Your separate dashboard app | Yours | Holds private investor contracts, the investor deck and patent files, which are removed from every public app |

## Never ship these in a public app
- `ios-certs/stearsafe_ios.key` (in all four ZIPs). Revoke that certificate in your Apple Developer account.
- Private investor contracts, the investor pitch deck, patent dossier, executive briefing and "secret instructions" page.
- Release `.apk` / `.aab` files inside `public/`.

## Shared across all five apps
- One Apple and Google developer account (STEARSafe Inc.), with a separate bundle ID for each app.
- One sign-in system (Phase 2), so a STEARSafe account works in every app.
- One privacy policy and data map (see `DATA_POLICY.md` in app #1), with no biometrics stored on STEARSafe servers.
