#!/bin/bash
# STEARSafe iPhone build, on a Mac with Xcode. Run from the project folder:  bash scripts/ios-setup.sh
# It builds the app, creates or updates the Xcode project, adds the permission messages Apple requires,
# and opens Xcode. Safe to run again after every update.
set -e
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Missing .env: copy .env.example to .env and fill in the VITE_ values first (public values only, never secret keys)."
  exit 1
fi

npm install
npm run build
[ -d ios ] || npx cap add ios
npx cap sync ios

PLIST="ios/App/App/Info.plist"
set_key() { /usr/libexec/PlistBuddy -c "Set :$1 $2" "$PLIST" 2>/dev/null || /usr/libexec/PlistBuddy -c "Add :$1 $3 $2" "$PLIST"; }

# Why STEARSafe asks for each permission (Apple shows these words to the person, and rejects apps without them).
set_key NSLocationWhenInUseUsageDescription "STEARSafe uses your location to find your pickup, guide your driver, share your trip with people you choose, and send your location in an emergency." string
set_key NSMicrophoneUsageDescription "STEARSafe uses the microphone for the driver voice safety check and hands-free voice commands. Audio stays on your phone and is never saved." string
set_key NSSpeechRecognitionUsageDescription "STEARSafe turns your spoken words into text on your phone for the voice safety check and voice commands." string
set_key NSCameraUsageDescription "STEARSafe uses the camera to scan driver and badge QR codes and to take vehicle check photos, which stay on your phone." string
set_key NSPhotoLibraryUsageDescription "STEARSafe lets you choose a photo for your profile or a vehicle check." string
set_key NSBluetoothAlwaysUsageDescription "STEARSafe connects to your STEARSafe Guard module in your car to lock and unlock the starter." string
set_key NSMotionUsageDescription "STEARSafe uses motion sensors to notice a possible crash so it can check that you are OK." string
# Only standard HTTPS encryption: answers Apple's export question so every upload doesn't ask.
set_key ITSAppUsesNonExemptEncryption false bool

echo "Done. Xcode is opening: pick your Team under Signing & Capabilities, then Product > Archive."
npx cap open ios
