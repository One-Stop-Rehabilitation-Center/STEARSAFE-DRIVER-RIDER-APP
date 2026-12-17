# STEARSafe v2.11.0 — Impaired driver's safe way home + automatic crash detection

## Safe way home (Jeanell Land's original design)
When a driver fails the safety check, the car is **never stopped while moving**. Once it's parked with the engine
off, it won't restart for them. Family on the car's alert list is texted right away. The driver then picks:
1. **A trusted person drives the car home.** Only people on the car's alert list with a STEARSafe account. They get
   an urgent text with where the car is. The car unlocks for them only when they are **at the car (within 50 ft)**,
   freshly signed in, and confirm they're **sober and licensed**; they can't if they have their own safety hold.
   Their phone passes the unlock to the Guard module. When they tap "I've parked it", the starter **locks again**
   for the impaired driver, and family is told.
2. **A STEARSafe ride home** from where the car is parked, sent to the safest drivers first (priority dispatch).
3. **Call 911**, with the exact latitude/longitude on screen to read to the dispatcher.
The screen says plainly that driving impaired is a crime and police may be called.

## Automatic crash detection
While a driver is on duty or a rider is on a trip: a hard impact (~4 g) at 20+ mph followed by 10 seconds of
stillness starts a 30-second alarm (sound, vibration, voice). "I'm OK" cancels. If nobody answers, the person's
emergency contacts (saved on their phone) are texted their location — the numbers are used for that one message and
never stored — and the safety team is told. A huge "Call 911" button stays up. "I'm OK" afterwards texts the same
people. Max 3 crash alerts a day per person. Can be turned off in Settings. Phones can't dial 911 without a tap;
automatic 911 data needs RapidSOS.

## Tests
93 unit tests and 17 end-to-end groups pass (6 new safe-way-home/crash checks).
