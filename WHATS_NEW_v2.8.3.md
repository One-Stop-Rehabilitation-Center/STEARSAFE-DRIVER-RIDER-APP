# STEARSafe v2.8.3: automatic hands-free mode for drivers

- **Turns on automatically** whenever a driver has an active ride (accepted, arrived, in progress) or the car is moving at about 5 mph or faster in driver mode. It stays on through short stops such as red lights, and turns off 45 seconds after the car stops if no ride is active.
- **While it's on:**
  - A green "Hands-free mode on" bar shows the reason.
  - The app says "Hands-free mode on" out loud.
  - T.E.A.R.S. Channel video is locked; TEA Radio audio still works.
  - Settings, profile editing, Vehicles, Partner and Franchise screens close and stay closed until the driver is parked.
  - SOS always works.
- **Passengers aren't affected:** a driver riding in someone else's car in rider mode is not locked, because the moving rule applies only in driver mode.
- **Privacy:** speed is worked out on the phone from GPS and kept in memory only; nothing about it is sent to the server.
- **Code:** `shared/safety/handsFree.ts` holds the rules and `src/v1/useHandsFree.ts` reads the location. Tests are in `tests/handsFree.test.ts` (5 tests).
- **Not done yet:** voice commands (for example "play TEA Radio" or "I've arrived"). Speech recognition differs between iPhone and Android and needs testing on real phones.
