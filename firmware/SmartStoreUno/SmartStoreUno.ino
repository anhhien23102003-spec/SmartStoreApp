#include <SPI.h>
#include <MFRC522.h>
#include <DHT.h>
#include <Servo.h>
#include <LiquidCrystal.h>
#include <EEPROM.h>
#include "StoreLogic.h"

// Hardware confirmed from the user's 77-second video: UNO, DHT11, RC522,
// SG90 and a parallel LCD1602. USB serial is the dashboard connection.
const uint8_t DHT_PIN = 2, SERVO_PIN = 3, LIGHT_PIN = 4, BUZZER_PIN = 5;
const uint8_t ALARM_LED_PIN = 6, BUTTON_PIN = 7, RFID_RST = 9, RFID_SS = 10;
const uint8_t GAS_PIN = 8;
const bool GAS_ACTIVE_LOW = true; // Verify DO polarity on the actual module.
DHT dht(DHT_PIN, DHT11);
Servo door;
MFRC522 reader(RFID_SS, RFID_RST);
LiquidCrystal lcd(A0, A1, A2, A3, A4, A5); // RS,E,D4,D5,D6,D7
StoreControls controls;
StoreState state;
GasInput gasInput;
bool gasDetected = false;
float temperature = NAN, humidity = NAN;
bool environmentValid = false, rfidReady = false, learningCard = false, buzzerOn = false;
uint8_t allowedUid[10], allowedSize = 0;
char lastCardUid[21] = "", commandBuffer[64];
uint8_t commandLength = 0;
bool dropCommand = false, buttonDown = false, longHandled = false;
uint32_t lastRead = 0, lastSnapshot = 0, lastDisplay = 0, pressedAt = 0, learningAt = 0;
int lastAngle = -1;

void printBool(bool value) { Serial.print(value ? F("true") : F("false")); }

void printControls() {
  Serial.print(F("{\"autoMode\":")); printBool(controls.autoMode);
  Serial.print(F(",\"securityMode\":")); printBool(controls.securityMode);
  Serial.print(F(",\"lightOn\":")); printBool(controls.lightOn);
  Serial.print(F(",\"doorOpen\":")); printBool(controls.doorOpen);
  Serial.print(F(",\"alertsEnabled\":")); printBool(controls.alertsEnabled);
  Serial.print(F(",\"gasEnabled\":")); printBool(controls.gasEnabled);
  Serial.print(F(",\"muteAlarm\":false,\"tempThreshold\":")); Serial.print(controls.tempThreshold, 1);
  Serial.print(F(",\"humidityMin\":")); Serial.print(controls.humidityMin, 1);
  Serial.print(F(",\"humidityMax\":")); Serial.print(controls.humidityMax, 1);
  Serial.print(F(",\"alertDelaySec\":")); Serial.print(controls.alertDelaySec, 1);
  Serial.print('}');
}

void snapshot() {
  Serial.print(F("{\"type\":\"snapshot\",\"sensors\":{\"profileId\":\"self-service-uno-v1\",\"temperature\":"));
  if (environmentValid) Serial.print(temperature, 1); else Serial.print(F("null"));
  Serial.print(F(",\"humidity\":"));
  if (environmentValid) Serial.print(humidity, 1); else Serial.print(F("null"));
  Serial.print(F(",\"environmentValid\":")); printBool(environmentValid);
  Serial.print(F(",\"heatAlert\":")); printBool(state.heatAlert);
  Serial.print(F(",\"humidityAlert\":")); printBool(state.humidityAlert);
  Serial.print(F(",\"gasSupported\":true,\"gasReady\":")); printBool(gasInput.ready);
  Serial.print(F(",\"gasDetected\":"));
  if (gasInput.ready) printBool(gasDetected); else Serial.print(F("null"));
  Serial.print(F(",\"gasAlert\":")); printBool(state.gasAlert);
  Serial.print(F(",\"accessDenied\":")); printBool(state.accessDenied);
  Serial.print(F(",\"alarmLevel\":")); Serial.print(state.alarmLevel);
  Serial.print(F(",\"alarmMuted\":")); printBool(state.alarmMuted);
  Serial.print(F(",\"autoMode\":")); printBool(controls.autoMode);
  Serial.print(F(",\"securityMode\":")); printBool(controls.securityMode);
  Serial.print(F(",\"lightState\":")); printBool(controls.lightOn);
  Serial.print(F(",\"doorOpen\":")); printBool(state.doorOpen);
  Serial.print(F(",\"rfidReady\":")); printBool(rfidReady);
  Serial.print(F(",\"cardEnrolled\":")); printBool(allowedSize > 0);
  Serial.print(F(",\"learningCard\":")); printBool(learningCard);
  Serial.print(F(",\"lastCardUid\":\"")); Serial.print(lastCardUid);
  Serial.print(F("\",\"uptimeSec\":")); Serial.print(millis() / 1000);
  Serial.print(F("},\"controls\":")); printControls(); Serial.println('}');
}

void logEvent(const __FlashStringHelper* event, const __FlashStringHelper* detail) {
  Serial.print(F("{\"type\":\"event\",\"event\":\"")); Serial.print(event);
  Serial.print(F("\",\"detail\":\"")); Serial.print(detail);
  Serial.print(F("\",\"uptimeSec\":")); Serial.print(millis() / 1000); Serial.println('}');
}

void acknowledge(uint32_t id, bool ok) {
  Serial.print(F("{\"type\":\"ack\",\"id\":")); Serial.print(id);
  Serial.print(F(",\"ok\":")); printBool(ok);
  Serial.print(F(",\"controls\":")); printControls(); Serial.println('}');
}

bool applyValue(StoreControls& next, const char* key, const char* value, bool& mute, bool& manualDoor) {
  char* end;
  float number = strtod(value, &end);
  if (!*value || *end || !isfinite(number)) return false;
  bool boolean = number == 0 || number == 1;
  if (!strcmp(key, "A") && boolean) next.autoMode = number;
  else if (!strcmp(key, "S") && boolean) next.securityMode = number;
  else if (!strcmp(key, "L") && boolean) next.lightOn = number;
  else if (!strcmp(key, "O") && boolean) { next.doorOpen = number; manualDoor = true; }
  else if (!strcmp(key, "E") && boolean) next.alertsEnabled = number;
  else if (!strcmp(key, "G") && boolean) next.gasEnabled = number;
  else if (!strcmp(key, "M") && boolean) mute = number;
  else if (!strcmp(key, "T") && number >= 10 && number <= 50) next.tempThreshold = number;
  else if (!strcmp(key, "N") && number >= 0 && number <= 100) next.humidityMin = number;
  else if (!strcmp(key, "X") && number >= 0 && number <= 100) next.humidityMax = number;
  else if (!strcmp(key, "D") && number >= 1 && number <= 60) next.alertDelaySec = number;
  else return false;
  return true;
}

void handleCommand() {
  char* context;
  char* token = strtok_r(commandBuffer, " ", &context);
  if (!token || strcmp(token, "SET")) return;
  token = strtok_r(NULL, " ", &context);
  if (!token) return;
  char* idEnd;
  uint32_t id = strtoul(token, &idEnd, 10);
  if (*idEnd || !id) return;
  StoreControls next = controls;
  bool valid = true, mute = false, manualDoor = false, hasValues = false;
  while ((token = strtok_r(NULL, " ", &context))) {
    hasValues = true;
    char* equals = strchr(token, '=');
    if (!equals) { valid = false; break; }
    *equals = 0;
    if (!applyValue(next, token, equals + 1, mute, manualDoor)) { valid = false; break; }
  }
  valid = valid && hasValues && next.humidityMin < next.humidityMax;
  if (next.securityMode && manualDoor && next.doorOpen) valid = false;
  if (!valid) { acknowledge(id, false); return; }
  if (next.securityMode) next.doorOpen = false;
  else if (manualDoor) next.autoMode = false;
  controls = next;
  if (mute && state.alarmLevel > 0) state.alarmMuted = true;
  gasInput.update(controls.gasEnabled, millis());
  state.update(controls, millis(), environmentValid, temperature, humidity, gasInput.ready, gasDetected);
  acknowledge(id, true);
}

void readCommands() {
  while (Serial.available()) {
    char value = Serial.read();
    if (value == '\n') {
      if (!dropCommand && commandLength) { commandBuffer[commandLength] = 0; handleCommand(); }
      commandLength = 0; dropCommand = false;
    } else if (value != '\r' && !dropCommand) {
      if (commandLength < sizeof(commandBuffer) - 1) commandBuffer[commandLength++] = value;
      else { commandLength = 0; dropCommand = true; }
    }
  }
}

void readButton(uint32_t now) {
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  if (pressed && !buttonDown) { pressedAt = now; longHandled = false; }
  if (pressed && !longHandled && uint32_t(now - pressedAt) >= 3000) {
    longHandled = true; learningCard = true; learningAt = now;
  }
  if (!pressed && buttonDown && !longHandled && uint32_t(now - pressedAt) >= 40) {
    if (state.alarmLevel > 0) state.alarmMuted = true;
  }
  buttonDown = pressed;
  if (learningCard && uint32_t(now - learningAt) >= 10000) learningCard = false;
}

void readCard(uint32_t now) {
  if (!rfidReady || !reader.PICC_IsNewCardPresent() || !reader.PICC_ReadCardSerial()) return;
  const char hex[] = "0123456789ABCDEF";
  for (uint8_t i = 0; i < reader.uid.size; i++) {
    lastCardUid[i * 2] = hex[reader.uid.uidByte[i] >> 4];
    lastCardUid[i * 2 + 1] = hex[reader.uid.uidByte[i] & 15];
  }
  lastCardUid[reader.uid.size * 2] = 0;
  if (learningCard) {
    allowedSize = reader.uid.size;
    EEPROM.update(0, 0); // Invalidate while writing.
    EEPROM.update(1, allowedSize);
    for (uint8_t i = 0; i < allowedSize; i++) { allowedUid[i] = reader.uid.uidByte[i]; EEPROM.update(i + 2, allowedUid[i]); }
    EEPROM.update(0, 0x53);
    learningCard = false;
  } else {
    bool authorized = allowedSize > 0 && reader.uid.size == allowedSize;
    for (uint8_t i = 0; authorized && i < allowedSize; i++) authorized = reader.uid.uidByte[i] == allowedUid[i];
    state.scanCard(controls, now, authorized);
    if ((!authorized || controls.securityMode) && (controls.autoMode || controls.securityMode)) {
      logEvent(F("CARD_DENIED"), F("The khong duoc phep hoac cua dang khoa"));
    }
  }
  reader.PICC_HaltA(); reader.PCD_StopCrypto1();
}

void outputs(uint32_t now) {
  int angle = state.doorOpen ? 90 : 0;
  if (angle != lastAngle) { door.write(angle); lastAngle = angle; }
  digitalWrite(LIGHT_PIN, controls.lightOn ? HIGH : LOW);
  bool alarmActive = state.alarmLevel > 0 && !state.alarmMuted;  // LED chỉ sáng khi còi đang báo
  digitalWrite(ALARM_LED_PIN, learningCard ? ((now / 100) % 2) : (alarmActive && (now / 250) % 2 == 0));
  bool beep = alarmActive && now % 1000 < 200;
  if (beep && !buzzerOn) { tone(BUZZER_PIN, state.gasAlert || state.accessDenied ? 2000 : 1400); buzzerOn = true; }
  if (!beep && buzzerOn) { noTone(BUZZER_PIN); buzzerOn = false; }
}

void displayStatus() {
  lcd.setCursor(0, 0); lcd.print(F("                ")); lcd.setCursor(0, 0);
  if (!environmentValid) lcd.print(F("DHT11: CHO / LOI"));
  else { lcd.print(temperature, 0); lcd.print(F("C  AM:")); lcd.print(humidity, 0); lcd.print('%'); }
  lcd.setCursor(0, 1); lcd.print(F("                ")); lcd.setCursor(0, 1);
  if (learningCard) lcd.print(F("QUET THE DE LUU"));
  else if (state.gasAlert) lcd.print(F("CANH BAO KHI GAS"));
  else if (state.accessDenied) lcd.print(F("THE BI TU CHOI"));
  else if (state.heatAlert || state.humidityAlert) lcd.print(F("CANH BAO MOI TRG"));
  else if (!rfidReady) lcd.print(F("KIEM TRA RC522"));
  else if (!allowedSize) lcd.print(F("GIU NUT 3S: THE"));
  else if (controls.securityMode) lcd.print(F("CUA DANG KHOA"));
  else lcd.print(controls.autoMode ? F("CUA: QUET THE") : F("CUA: THU CONG"));
}

void setup() {
  Serial.begin(115200);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(GAS_PIN, INPUT_PULLUP);
  pinMode(LIGHT_PIN, OUTPUT); pinMode(ALARM_LED_PIN, OUTPUT); pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(LIGHT_PIN, LOW); digitalWrite(ALARM_LED_PIN, LOW); digitalWrite(BUZZER_PIN, LOW);
  door.attach(SERVO_PIN); door.write(0); lastAngle = 0;
  dht.begin(); lcd.begin(16, 2); SPI.begin(); reader.PCD_Init();
  uint8_t version = reader.PCD_ReadRegister(MFRC522::VersionReg);
  rfidReady = version != 0 && version != 0xff;
  uint8_t savedSize = EEPROM.read(1);
  if (EEPROM.read(0) == 0x53 && (savedSize == 4 || savedSize == 7 || savedSize == 10)) {
    allowedSize = savedSize;
    for (uint8_t i = 0; i < allowedSize; i++) allowedUid[i] = EEPROM.read(i + 2);
  }
}

void loop() {
  uint32_t now = millis();
  readCommands(); readButton(now); readCard(now);
  if (uint32_t(now - lastRead) >= 2000) {
    lastRead = now;
    temperature = dht.readTemperature(); humidity = dht.readHumidity();
    environmentValid = isfinite(temperature) && isfinite(humidity) && humidity >= 0 && humidity <= 100;
  }
  gasInput.update(controls.gasEnabled, now);
  gasDetected = digitalRead(GAS_PIN) == (GAS_ACTIVE_LOW ? LOW : HIGH);
  state.update(controls, now, environmentValid, temperature, humidity, gasInput.ready, gasDetected);
  outputs(now);
  if (state.heatAlert && !state.sentHeat) { logEvent(F("HEAT_ALERT"), F("Nhiet do khu bep vuot nguong")); state.sentHeat = true; }
  if (state.humidityAlert && !state.sentHumidity) { logEvent(F("HUMIDITY_ALERT"), F("Do am ngoai khoang cho phep")); state.sentHumidity = true; }
  if (state.gasAlert && !state.sentGas) { logEvent(F("GAS_ALERT"), F("Tin hieu khi gas / khoi vuot nguong module")); state.sentGas = true; }
  if (uint32_t(now - lastSnapshot) >= 2000) { lastSnapshot = now; snapshot(); }
  if (uint32_t(now - lastDisplay) >= 300) { lastDisplay = now; displayStatus(); }
}
