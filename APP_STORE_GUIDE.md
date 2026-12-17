# STEARSafe — iPhone & Android Release Guide

Phase 1 is done in this copy of the code. This guide gets it onto your phone, then into the App Store and Google Play.

---

## What changed in Phase 1

| Area | Before | Now |
|---|---|---|
| SOS | Showed "911 Direct Dispatch: dispatched" and "Live GPS Sent", but nothing was sent. Faked a Detroit location if GPS failed. | Big **Call 911** button (opens the phone dialer). **Text my location** opens Messages with a pre-written text (map link, driver, vehicle, route) for the rider's saved contacts. Says plainly when location isn't available. Contacts are saved on the phone. The server only logs the alert and says so. |
| Face scan / ID check | Animated bar that always said "Biometric Match Verified — 100% Zero-Fraud" without using the camera. Riders couldn't book until it "passed". App started already signed in as a pre-"verified" profile. | Honest "ID verification is coming soon" step; no face data taken; accounts are marked *not yet verified*. Booking needs an account only. App starts signed out. Driver screens, ride stepper, app list and contract text no longer claim FaceMatch or 0.00% BAC checks. |
| Two-hour driving check (v1.2) | Fake "Shift: 3h 42m", fake 0.00% BAC and 98% eye-tracking badges. | Real timer while the driver is online. Warning at 1h45; at 2h new rides are paused until a 15-minute break. Short offline gaps don't reset it, and going online early is blocked. Saved on the driver's phone only. |
| Face & voice verification (v1.2) | Fake scan. | Consent notice, then a real ID + live-selfie check on Stripe Identity's secure page, for riders at sign-up and drivers in the portal. The server refuses any image or audio upload and stores only verified/not verified. Voice verification says "not available yet" until a provider is chosen. |
| Privacy Policy & Terms (v1.2) | Described face-hash storage, breathalyzer locks, eye-tracking and 911 auto-dispatch. | Rewritten to match what the app actually does. |
| Alexa "SOS" | Said it was sharing GPS and calling the priority line. | Tells the person to call 911, then use SOS in the app. |
| FICO | "FICO® Drive Score" everywhere. | "STEARSafe Drive Score". (Internal code names like `ficoDriveScore` are unchanged; users never see them.) |
| Patents | "Patented Transportation & Safety System" | "Patent Pending" everywhere. |
| "World's safest" | In page description and press kit. | Removed. It can't be proven, and Apple rejects claims like that. |
| Old iOS build | A 34 MB old T.E.A.R.S. iPhone build sat in `public/`, so it shipped inside the website and would have shipped inside the app. | Moved out of the app to `_removed_from_app/`. It's still in your GitHub history. |
| Phone app setup | None. | `capacitor.config.json`, build scripts, and server calls that work from inside the app (`src/lib/api.ts` plus CORS in `server.ts`). |

---

## 1. Build the iPhone app (on a Mac)

You need a Mac with Xcode installed, signed in to your Apple developer account.

```bash
# in the project folder
npm install
npm install   # Capacitor and the reminder plugin are already listed in package.json
cp .env.example .env          # then fill in the keys (see below)
npx cap add ios               # first time only
npm run app:ios               # builds, syncs, opens Xcode
```

To switch on face + ID verification, set `IDENTITY_PROVIDER=stripe_identity` and `STRIPE_SECRET_KEY` on the **server** (turn on Identity in your Stripe dashboard first). Never put the Stripe secret key in the app.

In `.env`, set `VITE_API_BASE_URL` to the live server, e.g. `https://stearsafe.com`. The app sends trips, Ring and SOS logs there.

**The live server must be running this new `server.ts`.** It includes the CORS change that lets the app talk to it. Redeploy the server first.

### In Xcode
1. Select the **App** target, then **Signing & Capabilities**: choose your Team. The Bundle ID is `com.tearschannel.stearsafe`.
2. Open `ios/App/App/Info.plist` and add these permission messages. Apple rejects the app without them.

| Key | Text to use |
|---|---|
| `NSLocationWhenInUseUsageDescription` | STEARSafe uses your location to show your ride, to share it with your emergency contacts when you press SOS, and to save where your vehicle started and was last parked (Vehicle Guard). |
| `NSCameraUsageDescription` | STEARSafe uses the camera to scan QR codes for package and driver verification. |
| `NSMicrophoneUsageDescription` | STEARSafe uses the microphone for the driver voice safety check. Your voice is analysed on this phone and the recording is deleted right away; only a few numbers are sent. |
| `NSBluetoothAlwaysUsageDescription` | STEARSafe connects to your installed Guard module over Bluetooth to record when your vehicle starts and parks, and to lock or unlock the starter while the vehicle is parked. |

Android: `@capacitor-community/bluetooth-le` adds its Bluetooth permissions on `npx cap sync`. Add `<uses-permission android:name="android.permission.RECORD_AUDIO" />` to `android/app/src/main/AndroidManifest.xml`.

3. Run it on your own iPhone and test SOS: **Call 911** should open the dialer. Don't actually place the call; hang up before it connects. **Text my location** should open Messages with the text filled in.
4. **Product → Archive**, then **Distribute App → App Store Connect**.

The same steps work for Android: run `npx cap add android`, then `npm run app:android`, which opens Android Studio. Then **Build → Generate Signed App Bundle** and upload it to Google Play Console. The Android package name is the same: `com.tearschannel.stearsafe`.

### Google Play (your existing listing "STEARSafe: Telematics & Rides", `com.tearschannel.stearsafe`)
- The package name in `capacitor.config.json` **must stay** `com.tearschannel.stearsafe`. Play never lets a package name change; a build with any other name is refused.
- Every upload needs a **higher version code** than the last one (Android Studio: `android/app/build.gradle` → `versionCode`). Raise it by 1 for each upload, even after a mistake.
- **App links:** in Play Console → Setup → App signing, copy the **App signing key certificate SHA-256 fingerprint** and paste it into `public/.well-known/assetlinks.json` (replace the old fingerprint), then redeploy the website. Without this, STEARSafe links (invites, driver window signs) open in the browser instead of the app.
- **High protection** (Play Integrity) is on: testers must install from Play (use **Testing → Internal testing**), not from a file you send them.
- Upload to **Internal testing** first. Promote to Production only after you've opened it on your own phone.

**iPhone:** if you already registered `com.stearsafe.rider.driver.portal` in Apple's App Store Connect, keep that one for iPhone: in Xcode set the Bundle Identifier back to it. Apple and Google don't need to match.

---

## 2. App Store listing (paste into App Store Connect)

**Name:** STEARSafe
**Subtitle (30 max):** Safer rides & deliveries
**Category:** Travel (secondary: Navigation)
**Promotional text:** One-tap SOS that calls 911 and texts your live location to the people you trust.

**Description:**
STEARSafe helps riders and drivers stay safe on every trip.

• One-tap SOS: call 911 instantly and text your live location, driver and vehicle to your saved emergency contacts.
• Ring arrival alerts: get notified on your Ring devices when your ride or delivery arrives.
• Package claims: confirm deliveries and report missing or wrong-address packages.
• Trip history with your STEARSafe Drive Score.
• Hands-free voice control and Alexa support.
• Large-text and wheelchair-accessible ride options.

STEARSafe does not replace emergency services. In an emergency, always call 911.

**Keywords (100 max):** rideshare,safety,sos,911,ring,delivery,package,driver,rider,detroit,emergency,location
**Support URL:** https://stearsafe.com
**Privacy Policy URL:** https://stearsafe.com/privacy.html

Screenshots: Apple needs real iPhone screenshots, sized 6.9" (1320×2868) and 6.5" (1242×2688). The ones in `public/screenshots/` are concept art at the wrong size. Take new ones in the iOS Simulator with **File → Save Screen**.

### App Privacy answers (App Store Connect → App Privacy)
- **Precise Location:** collected, used for App Functionality, not linked to identity, not used for tracking.
- **Contacts (phone numbers the user types in):** stored only on the device. If nothing leaves the phone, Apple does not count it as collected.
- **Other User Content (trip pickup/destination):** collected, App Functionality.
- **Sensitive Info / Photos (ID + selfie):** collected by Stripe Identity on STEARSafe's behalf, only when the user chooses to verify. Purpose: App Functionality (identity verification). Linked to identity. Not used for tracking.
- **Tracking:** No.

### Notes for the App Review team
> SOS: during a ride, tap the red SOS button. "Call 911" opens the phone dialer and "Text my location" opens Messages with a pre-filled text to contacts the user saved. The app never contacts emergency services by itself. Ring features use STEARSafe's Ring partner credentials. ID verification opens Stripe Identity in the browser; STEARSafe never receives the images. Drivers: going online starts a 2-hour timer, after which new rides pause for a 15-minute break. Sign-in: [add a demo account here if the review build requires one].

---

## 3. Things Apple will likely flag (fix before you submit)

1. **Demo content.** Rides, drivers and trip history are still samples. Apple rejects apps that show fake data as real (Guidelines 2.1 and 2.3). Phase 2 replaces these with real data.
2. **Extra modules.** TEARS TV, TEA Radio, My Channel Studio, Financial Projections, Commercial Contract and Patent Vault are not part of a rideshare app. Reviewers may find them confusing (Guideline 4.0 Design). Put them in a separate app, or take them out of the rideshare app.
3. **Voice commands.** Browser speech recognition doesn't work inside an iPhone app. Voice control needs a native speech plugin in Phase 2. Until then, don't advertise it in the listing.
4. **Ring proof.** Keep your Ring partnership agreement ready. Apple can ask for proof that you're allowed to use the Ring name (Guideline 5.2).
5. **Privacy Policy.** `public/privacy.html` should match what the app really does now. In particular, it should describe the location text and saved contacts.

## Build the Play Store file with GitHub Actions (no Android Studio needed)
1. Put this project in your GitHub repo (the workflow is `.github/workflows/android-aab.yml`).
2. Your upload key: Play Console → Setup → App signing shows which upload key Google expects. Use the keystore (.jks) file you created for this app. To turn it into text for GitHub, on a Mac run `base64 -i upload.jks | pbcopy`; on Windows PowerShell run `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks")) | Set-Clipboard`. Paste it as the secret ANDROID_KEYSTORE_BASE64. Never paste it in a chat.
3. Add the other secrets and variables listed at the top of the workflow file.
4. GitHub → Actions → "Build Android .aab" → Run workflow → enter a version code higher than your last upload.
5. When it finishes (about 10–15 minutes), download the .aab from the run's "Artifacts" and upload it to Play Console → Testing → Closed testing.
If you lost the upload key, Play Console → App signing → "Request upload key reset".
