# STEARSafe v2.9.8: safety and comfort, from the older builds

- **Driver window sign (QR):** Driver mode → **My window sign**. Riders scan it with their phone camera (no app needed) and see:
  - green "This is your driver, Ann" with the plate and photo, if it matches their trip;
  - red "This is NOT your driver. Don't get in.", if they have a trip with someone else;
  - "Approved STEARSafe driver" with first name and car, for anyone not signed in (no plate or photo).
  The code changes every 10 minutes and expires after 15, so a photo of someone's sign stops working. Set `DRIVER_SIGN_SECRET` on the server (any long random text) so signs keep working across restarts.
- **"How's your ride?"** 5 minutes into a ride, then every 20 minutes, a quiet card asks the rider. No sound, and the driver isn't told. "I need help" alerts the STEARSafe safety team with the location and shows Call 911 and Text my emergency contacts. Nothing is listened to or recorded.
- **Booking needs:** walker, cane or folding wheelchair; bringing a child car seat (drivers see a note).
- **Cabin temperature:** cool, normal or warm, shown to the driver with the other ride preferences.

Already in the app (found in the older builds, no change needed): emergency contacts with one-tap texting from SOS; a required 15-minute break after 2 hours online (stricter than the old 3-hour suggestion).
