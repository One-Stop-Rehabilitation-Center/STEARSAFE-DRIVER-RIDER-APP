# STEARSafe v2.12.0 — Quick safety items

1. **Rider pickup PIN.** Every ride and escort gets a 4-digit PIN (never 0000, 1234…). Only the rider sees it. The
   driver can't start the trip until the rider tells them the PIN. Wrong PIN → "this may not be your rider."
   Deleted the moment the ride starts.
2. **Silent SOS** on every active trip (rider and driver): no sound; texts the person's emergency contacts their
   location with "may not be able to talk, don't call".
3. **Safe word.** Pick a word in Settings (kept on the phone only). Said during voice listening → silent SOS.
4. **SOS HELP for people who are deaf or can't speak:** full-screen card to show others ("Please call 911 for
   me"), one-tap Text 911 with location (where text-to-911 is available), and contacts texted.
5. **Speed alerts** for drivers on duty: spoken warning at the posted limit + 5 mph (OpenStreetMap limits; the
   driver's own maximum, default 70, where unknown).
6. **Traffic stop help** for drivers: calm hands-visible steps and the STEARSafe driver code for the officer.
7. **Teen accounts:** in a family group, a parent marks a member as a teen; every ride they book waits for a
   parent's OK.
8. **Never match again:** after a trip, either person can block the other (private), optionally flagged to safety.
9. **Tap-and-reaction safety check** for drivers who can't speak: same holds, tiers and safe way home as the voice check.

Privacy policy (app page) updated to match the website, plus the new items. Emergency-contact numbers used for
silent SOS / safe word / SOS HELP texts are never stored.

Tests: 99 unit tests, all end-to-end groups pass (4 new quick-safety checks).
