# Build STEARSafe for iPhone on your Mac

**One time**
1. Install **Xcode** from the Mac App Store (free, large download). Open it once so it finishes installing. Then Xcode → Settings → Accounts → add your Apple ID (the one on your Apple Developer account).
2. Install **Node.js** (the "LTS" version) from nodejs.org.
3. In **App Store Connect** (appstoreconnect.apple.com) → Apps → **+** → New App: name STEARSafe, bundle ID **com.tearschannel.stearsafe** (create it under Certificates, Identifiers & Profiles if it isn't listed), SKU stearsafe-ios.

**Get the code** (Terminal)
```
cd ~/Desktop
git clone -b claude/stearsafe-v2.16.0 https://github.com/One-Stop-Rehabilitation-Center/STEARSAFE-DRIVER-RIDER-APP.git stearsafe
cd stearsafe
cp .env.example .env
open -e .env
```
In `.env`, fill in only the **VITE_** lines (Firebase web config and `VITE_API_BASE_URL=https://stearsaferiderdriverapp.com`). These are public values. Never put Stripe, Checkr or Ring secret keys in this file: those live only in Cloud Run.

**Build**
```
bash scripts/ios-setup.sh
```
It builds the app, makes the Xcode project, adds the permission messages Apple requires, and opens Xcode.

**In Xcode**
1. Left side: click **App** → **Signing & Capabilities** → Team: your developer account. Bundle Identifier: com.tearschannel.stearsafe.
2. General tab: Version 2.16.0, Build 1 (raise the Build number for every upload).
3. Top bar: choose **Any iOS Device (arm64)**, then **Product → Archive**.
4. When the Organizer window opens: **Distribute App → App Store Connect → Upload**.
5. About 15 minutes later it shows in App Store Connect → TestFlight. Install it on your iPhone with the TestFlight app and test before you submit for review.

**After each update:** `git pull`, then `bash scripts/ios-setup.sh` again, raise the Build number, Archive, Upload.
