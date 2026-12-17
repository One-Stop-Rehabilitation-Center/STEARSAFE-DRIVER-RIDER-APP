// STEARSafe Guard module — reference firmware v1 (ESP32 + CAN transceiver + starter-interrupt relay)
//
// What it does (patent claim 1, last step: "restrict engine restart upon vehicle halt"):
//   - Reads ignition (wired input) and vehicle speed (OBD-II PID 0x0D over the CAN bus).
//   - Accepts LOCK only when the ignition is OFF and speed is 0. A lock only stops the NEXT crank of the starter.
//   - VALET ("valet25"): unlocks for the valet and starts a timer. When the time is up, the module locks itself the
//     first moment the car is parked with the ignition off, even with no phone or cell signal. Never while running.
//   - Never cuts a running engine, fuel, spark, brakes or steering.
//   - The relay contact is NORMALLY CLOSED in the starter-trigger wire: no power to the module = car starts.
//   - Commands must carry the STEARSafe server's HMAC-SHA256 signature; replays are refused.
//
// Bluetooth protocol: see shared/guard/protocol.ts in the app.
// Board: any ESP32 with the Arduino core 3.x. CAN: SN65HVD230 (3.3 V) on CAN_TX/CAN_RX at 500 kbit/s.
// INSTALL ONLY BY A QUALIFIED AUTO-ELECTRICAL INSTALLER. See README.md.

#include <Arduino.h>
#include <Preferences.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLE2902.h>
#include "driver/twai.h"
#include "mbedtls/md.h"

// ── Pins ─────────────────────────────────────────────────────────────────────
static const int PIN_IGN = 34;     // ignition/RUN sense through an optocoupler: HIGH = ignition on
static const int PIN_RELAY = 26;   // drives the relay coil: HIGH = starter trigger interrupted (locked)
static const int PIN_CAN_TX = 21;
static const int PIN_CAN_RX = 22;

// ── BLE UUIDs (must match shared/guard/protocol.ts) ──────────────────────────
#define SVC_UUID "a5e70001-5afe-4a11-9c3e-000000000001"
#define STATUS_UUID "a5e70002-5afe-4a11-9c3e-000000000001"
#define COMMAND_UUID "a5e70003-5afe-4a11-9c3e-000000000001"
#define RESULT_UUID "a5e70004-5afe-4a11-9c3e-000000000001"

Preferences prefs;
String moduleId;
String secretHex;           // pairing secret set by the installer, same as entered in the app
bool locked = false;
bool ignOn = false;
int speedMph = -1;          // -1 = unknown
unsigned long ignOffSinceMs = 0;
unsigned long lastSpeedMs = 0;
bool valetArmed = false;    // valet timer running (lost on power loss: the car then starts normally)
unsigned long valetUntilMs = 0;

BLECharacteristic *statusChar;
BLECharacteristic *resultChar;
String usedIds[16];
int usedNext = 0;

// ── HMAC-SHA256 → lowercase hex ──────────────────────────────────────────────
String hmacHex(const String &msg) {
  unsigned char out[32];
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, (const unsigned char *)secretHex.c_str(), secretHex.length());
  mbedtls_md_hmac_update(&ctx, (const unsigned char *)msg.c_str(), msg.length());
  mbedtls_md_hmac_finish(&ctx, out);
  mbedtls_md_free(&ctx);
  static const char *hex = "0123456789abcdef";
  String s;
  for (int i = 0; i < 32; i++) { s += hex[out[i] >> 4]; s += hex[out[i] & 15]; }
  return s;
}

bool sameConstantTime(const String &a, const String &b) {
  if (a.length() != b.length()) return false;
  uint8_t d = 0;
  for (size_t i = 0; i < a.length(); i++) d |= a[i] ^ b[i];
  return d == 0;
}

// Tiny JSON field reader for the flat objects in this protocol.
String jsonStr(const String &j, const char *key) {
  String k = String("\"") + key + "\":\"";
  int i = j.indexOf(k);
  if (i < 0) return "";
  i += k.length();
  int e = j.indexOf('"', i);
  return e < 0 ? "" : j.substring(i, e);
}
String jsonNum(const String &j, const char *key) {
  String k = String("\"") + key + "\":";
  int i = j.indexOf(k);
  if (i < 0) return "";
  i += k.length();
  int e = i;
  while (e < (int)j.length() && (isDigit(j[e]) || j[e] == '-')) e++;
  return j.substring(i, e);
}

// ── Safety interlock: the ONLY place the relay is changed ────────────────────
bool stationaryAndOff() {
  if (ignOn) return false;
  if (speedMph > 0 && millis() - lastSpeedMs < 3000) return false;
  return millis() - ignOffSinceMs > 2000;  // ignition has been off for 2 s
}

void applyRelay() {
  // Energise (interrupt the starter trigger) only while locked. A running engine does not need the
  // starter trigger, so this can never stop a moving vehicle.
  digitalWrite(PIN_RELAY, locked ? HIGH : LOW);
}

// Seconds left on the valet timer (0 once time is up). Signed math so it can't wrap around.
long valetSecondsLeft() {
  long left = (long)(valetUntilMs - millis());
  return left > 0 ? left / 1000 : 0;
}

void publishStatus() {
  String s = String("{\"v\":1,\"id\":\"") + moduleId + "\",\"ign\":" + (ignOn ? 1 : 0) + ",\"mph\":" +
             (speedMph < 0 ? String("null") : String(speedMph)) + ",\"lock\":" + (locked ? 1 : 0) +
             ",\"valet\":" + (valetArmed ? String(valetSecondsLeft()) : String("null")) + "}";
  statusChar->setValue(s.c_str());
  statusChar->notify();
}

void sendResult(const String &cid, const char *r) {
  String sig = hmacHex(cid + ":" + r);
  String s = String("{\"v\":1,\"cid\":\"") + cid + "\",\"r\":\"" + r + "\",\"sig\":\"" + sig + "\"}";
  resultChar->setValue(s.c_str());
  resultChar->notify();
}

bool alreadyUsed(const String &cid) {
  for (auto &u : usedIds) if (u == cid) return true;
  return false;
}

void handleCommand(const String &j) {
  String cid = jsonStr(j, "cid");
  String a = jsonStr(j, "a");
  String exp = jsonNum(j, "exp");
  String sig = jsonStr(j, "sig");
  int valetMin = a.startsWith("valet") ? a.substring(5).toInt() : 0;
  bool isValet = valetMin >= 5 && valetMin <= 120 && a == String("valet") + valetMin;
  if (cid.length() == 0 || (a != "lock" && a != "unlock" && !isValet) || exp.length() == 0) return;
  if (!sameConstantTime(hmacHex(cid + ":" + a + ":" + exp), sig)) return;  // not from the STEARSafe server
  if (alreadyUsed(cid)) return;                                           // replay
  usedIds[usedNext] = cid;
  usedNext = (usedNext + 1) % 16;

  if (isValet) {
    locked = false;                                                       // the valet can start and park the car
    valetArmed = true;
    valetUntilMs = millis() + (unsigned long)valetMin * 60000UL;
    prefs.putBool("locked", false);
    applyRelay();
    sendResult(cid, "valet");
    publishStatus();
    return;
  }
  if (a == "lock") {
    if (!stationaryAndOff()) { sendResult(cid, "failed"); return; }       // never while running or moving
    locked = true;
  } else {
    locked = false;
  }
  valetArmed = false;                                                     // any owner command ends valet mode
  prefs.putBool("locked", locked);
  applyRelay();
  sendResult(cid, locked ? "locked" : "unlocked");
  publishStatus();
}

// The ESP32 stops advertising when a phone connects; start again when it leaves.
class ServerCallbacks : public BLEServerCallbacks {
  void onDisconnect(BLEServer *) override { BLEDevice::startAdvertising(); }
};

class CommandCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *c) override { handleCommand(String(c->getValue().c_str())); }
};

// ── CAN: ask for vehicle speed (OBD-II mode 01 PID 0D) while the ignition is on ─
void requestSpeed() {
  twai_message_t m = {};
  m.identifier = 0x7DF;
  m.data_length_code = 8;
  uint8_t d[8] = {0x02, 0x01, 0x0D, 0x55, 0x55, 0x55, 0x55, 0x55};
  memcpy(m.data, d, 8);
  twai_transmit(&m, 0);
}

void readCan() {
  twai_message_t m;
  while (twai_receive(&m, 0) == ESP_OK) {
    if (m.identifier >= 0x7E8 && m.identifier <= 0x7EF && m.data[1] == 0x41 && m.data[2] == 0x0D) {
      speedMph = (int)lround(m.data[3] * 0.621371);  // km/h → mph
      lastSpeedMs = millis();
    }
  }
}

// ── Installer provisioning over USB serial: "PAIR <moduleId> <secret>" ───────
void readSerial() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line.startsWith("PAIR ")) {
    int sp = line.indexOf(' ', 5);
    String id = line.substring(5, sp);
    String sec = line.substring(sp + 1);
    if (sp > 5 && sec.length() >= 32) {
      prefs.putString("id", id);
      prefs.putString("secret", sec);
      Serial.println("OK paired. Restarting.");
      delay(200);
      ESP.restart();
    }
    Serial.println("ERR use: PAIR <moduleId> <secret of 32+ characters>");
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_IGN, INPUT);
  pinMode(PIN_RELAY, OUTPUT);
  digitalWrite(PIN_RELAY, LOW);  // start unlocked until we know the ignition state

  prefs.begin("guard", false);
  moduleId = prefs.getString("id", "UNPAIRED");
  secretHex = prefs.getString("secret", "");
  locked = prefs.getBool("locked", false);

  ignOn = digitalRead(PIN_IGN) == HIGH;
  ignOffSinceMs = ignOn ? 0 : millis();
  if (ignOn) locked = false;  // never come up locked with the engine on
  applyRelay();

  twai_general_config_t g = TWAI_GENERAL_CONFIG_DEFAULT((gpio_num_t)PIN_CAN_TX, (gpio_num_t)PIN_CAN_RX, TWAI_MODE_NORMAL);
  twai_timing_config_t t = TWAI_TIMING_CONFIG_500KBITS();
  twai_filter_config_t f = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&g, &t, &f) == ESP_OK) twai_start();

  BLEDevice::init(("STEARSafe Guard " + moduleId).c_str());
  BLEServer *server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  BLEService *svc = server->createService(SVC_UUID);
  statusChar = svc->createCharacteristic(STATUS_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  statusChar->addDescriptor(new BLE2902());
  BLECharacteristic *cmd = svc->createCharacteristic(COMMAND_UUID, BLECharacteristic::PROPERTY_WRITE);
  cmd->setCallbacks(new CommandCallbacks());
  resultChar = svc->createCharacteristic(RESULT_UUID, BLECharacteristic::PROPERTY_NOTIFY);
  resultChar->addDescriptor(new BLE2902());
  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SVC_UUID);
  BLEDevice::startAdvertising();
  publishStatus();
}

unsigned long lastPoll = 0, lastPublish = 0;

void loop() {
  readSerial();
  bool nowIgn = digitalRead(PIN_IGN) == HIGH;
  if (nowIgn != ignOn) {
    ignOn = nowIgn;
    if (!ignOn) { ignOffSinceMs = millis(); speedMph = 0; }
    publishStatus();
  }
  if (ignOn && millis() - lastPoll > 500) { lastPoll = millis(); requestSpeed(); }
  readCan();
  // Belt and braces: if motion is ever seen while the relay is energised, release it.
  if (locked && speedMph > 0 && millis() - lastSpeedMs < 1000) { locked = false; prefs.putBool("locked", false); applyRelay(); }
  // Valet time is up: lock the first moment the car is parked with the ignition off (never while running).
  if (valetArmed && (long)(millis() - valetUntilMs) >= 0 && stationaryAndOff()) {
    valetArmed = false;
    locked = true;
    prefs.putBool("locked", true);
    applyRelay();
    publishStatus();
  }
  if (millis() - lastPublish > 2000) { lastPublish = millis(); publishStatus(); }
  delay(20);
}
