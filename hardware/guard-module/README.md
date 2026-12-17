# STEARSafe Guard module (reference design v1)

The Guard module carries out the last step of patent claim 1 (U.S. App. No. 19/767,352):
**restrict engine restart upon vehicle halt.** The phone app talks to it over Bluetooth. Newer vehicles
already have a CAN bus and an OBD-II port. This module also lets older vehicles take part.

## What it does and never does

| Does | Never does |
| --- | --- |
| Reads ignition on/off from a wired input | Turn off a running engine |
| Reads speed from the CAN bus (OBD-II PID 0x0D) | Touch fuel, spark, brakes or steering |
| Interrupts the **starter trigger wire** so the next crank is blocked, only when ignition is off and speed is 0 | Lock while the ignition is on or the vehicle is moving |
| Signs every reply to the STEARSafe server | Accept a command without the server's signature, or the same command twice |

The relay contact is **normally closed**. If the module loses power, the vehicle starts normally.

That fail-safe also means **unplugging the module defeats the lock**, so the module reports tampering
(v2.10.2, design change for the next board revision):

| Detects | How | Reported as |
| --- | --- | --- |
| Unplugged / power cut | Vehicle 12 V sense drops; a small backup cell (LiPo or 1–5 F supercapacitor) keeps the board alive for a last message | `bat: 1` → "Guard module unplugged" |
| Cover opened | Normally-closed tamper switch under the lid | `case: 1` → "Guard module cover opened" |
| Moving with the engine off (tow, flatbed, thief) | Accelerometer (e.g. LIS3DH) sees motion or tilt while ignition is off; LTE units also compare GPS with the parked spot (150 m+) | `mov: 1` → "moving with the engine off" |
| Stopped checking in (LTE) | Server expects a check-in every 5 minutes; alert after 15 minutes of silence | "stopped checking in" |
| Driven without its module | The driver's phone sees 15+ mph for 2 minutes but can't find the module twice | "driven without its Guard module" |

Every check-in is signed: `HMAC-SHA256(secret, "hb:<moduleId>:<atMs>:<ign>:<bat>:<case>:<mov>")`, sent on BLE
characteristic `…0005` (protocol in `shared/guard/protocol.ts`) or, for LTE units, straight to
`POST /api/v1/guard/heartbeat`. A tamper flag stays in the module's flash until the server accepts it, so a
**Bluetooth-only** module reports a removal the next time any phone reconnects. Only the **LTE** module can alert
while nobody's phone is nearby: recommend LTE for theft protection.

## Parts (about $25–40 in single units)

- ESP32 development board (Bluetooth LE built in)
- SN65HVD230 3.3 V CAN transceiver, wired to the OBD-II port's CAN-H (pin 6) and CAN-L (pin 14)
- Automotive relay (12 V coil, rated for the starter-trigger current) driven by a transistor or relay module
- Optocoupler for the ignition/RUN sense input
- 12 V → 5 V automotive buck converter, inline fuse
- Tamper add-ons (about $6–12): backup cell or supercapacitor with charge circuit, lid tamper switch, LIS3DH accelerometer
- LTE tier: LTE-M/NB-IoT modem with GPS (e.g. SIM7080G) and a data plan

## Firmware

`stearsafe_guard/stearsafe_guard.ino`. Build it with the Arduino IDE or `arduino-cli`, using the ESP32 core 3.x.
Pins are at the top of the file.

**Pairing:** the installer connects USB and sends `PAIR <moduleId> <secret>`. The secret must be 32+ random
characters. The vehicle owner enters the same module ID and secret in STEARSafe under
My vehicles → Installer: pair a Guard module.

## Install and test

1. **Professional installation only.** Use a licensed auto-electrical installer who follows the vehicle maker's wiring
   diagram. Wiring into a starter circuit wrongly can disable a vehicle or cause a fire.
2. Bench-test first: confirm a lock is **refused** with ignition on and with speed above 0.
3. In the vehicle, with the ignition off, lock from the app. The starter must not crank, and all other systems must work.
   Then unlock and confirm it starts.
4. Pull the module's fuse and confirm the vehicle starts (fail-safe check).

## Status

This is a reference design. It compiles, and its protocol matches the app and server tests. It has **not** been built,
installed in a vehicle or certified. Before selling it, a hardware partner needs to:

- complete FCC Part 15 certification for the radio (or use a pre-certified ESP32 module),
- run automotive EMC and temperature testing,
- check each state's rules on starter-interrupt devices, and get product liability insurance.

Many 2018+ vehicles (for example Stellantis, with its Secure Gateway) block CAN *writes*. This design only *reads* speed
and interrupts the starter trigger with a relay, so it does not depend on CAN writes.
