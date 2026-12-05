#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHTesp.h>
#include <ESP32Servo.h>
#include <LiquidCrystal_I2C.h>
#include "StoreLogic.h"

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const String FIREBASE_URL = "https://arduino-realtime-db-26944-default-rtdb.firebaseio.com";
const char* PROFILE_ID = "self-service-v1";

#define DHT_PIN 15
#define PIR_PIN 13
#define SERVO_PIN 18
#define LIGHT_PIN 26
#define ALARM_LED_PIN 33
#define BUZZER_PIN 25
#define BUTTON_PIN 14
// Old fan output is held LOW. Gas, LDR, counting and welcome chime are disabled.
#define UNUSED_FAN_PIN 27

DHTesp dht;
Servo doorServo;
LiquidCrystal_I2C lcd(0x27, 16, 2);
WiFiClientSecure secureClient;
StoreControls controls;
StoreState state;
float currentTemp = NAN, currentHum = NAN;
bool environmentValid = false, buzzerActive = false, buttonPressed = false;
int currentDoorAngle = -1;
unsigned long lastRead = 0, lastSync = 0, lastWifiRetry = 0, buttonStart = 0;

bool beginRequest(HTTPClient& http, const String& path) {
  http.setTimeout(2000);
  http.setConnectTimeout(2000);
  if (!http.begin(secureClient, FIREBASE_URL + path)) return false;
  http.addHeader("Content-Type", "application/json");
  return true;
}

void logEvent(const char* event, const String& detail) {
  HTTPClient http;
  if (!beginRequest(http, "/smart_store/history.json")) return;
  JsonDocument doc;
  doc["event"] = event;
  doc["detail"] = detail;
  doc["uptimeSec"] = millis() / 1000;
  String payload;
  serializeJson(doc, payload);
  http.POST(payload);
  http.end();
}

void fillControls(JsonDocument& doc) {
  doc["autoMode"] = controls.autoMode;
  doc["securityMode"] = controls.securityMode;
  doc["lightOn"] = controls.lightOn;
  doc["doorOpen"] = controls.doorOpen;
  doc["alertsEnabled"] = controls.alertsEnabled;
  doc["muteAlarm"] = false;
  doc["tempThreshold"] = controls.tempThreshold;
  doc["humidityMin"] = controls.humidityMin;
  doc["humidityMax"] = controls.humidityMax;
  doc["alertDelaySec"] = controls.alertDelaySec;
}

void fetchControls() {
  HTTPClient http;
  if (!beginRequest(http, "/smart_store/controls.json")) return;
  int code = http.GET();
  if (code != 200) { http.end(); return; }
  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, http.getString());
  http.end();
  if (error) return;
  if (doc.isNull()) {
    // Initialize an empty database only; preserve saved controls on reboot.
    JsonDocument defaults;
    fillControls(defaults);
    String payload;
    serializeJson(defaults, payload);
    HTTPClient init;
    if (beginRequest(init, "/smart_store/controls.json")) { init.PATCH(payload); init.end(); }
    return;
  }
  controls.autoMode = doc["autoMode"] | true;
  controls.securityMode = doc["securityMode"] | false;
  controls.lightOn = doc["lightOn"] | false;
  controls.doorOpen = doc["doorOpen"] | false;
  controls.alertsEnabled = doc["alertsEnabled"] | true;
  float threshold = doc["tempThreshold"] | 35.0f;
  if (isfinite(threshold) && threshold >= 10 && threshold <= 60) controls.tempThreshold = threshold;
  float low = doc["humidityMin"] | 40.0f;
  float high = doc["humidityMax"] | 80.0f;
  if (isfinite(low) && isfinite(high) && low >= 0 && high <= 100 && low < high) {
    controls.humidityMin = low;
    controls.humidityMax = high;
  }
  float wait = doc["alertDelaySec"] | 5.0f;
  if (isfinite(wait) && wait >= 1 && wait <= 60) controls.alertDelaySec = wait;
  if (controls.securityMode) controls.doorOpen = false;
  if (doc["muteAlarm"] | false) {
    if (state.alarmLevel > 0) state.alarmMuted = true;
    HTTPClient ack;
    if (beginRequest(ack, "/smart_store/controls.json")) {
      ack.PATCH("{\"muteAlarm\":false}");
      ack.end();
    }
  }
}

void pushSensors() {
  JsonDocument doc;
  doc["profileId"] = PROFILE_ID;
  doc["environmentValid"] = environmentValid;
  if (environmentValid) {
    doc["temperature"] = round(currentTemp * 10) / 10.0;
    doc["humidity"] = round(currentHum * 10) / 10.0;
  } else {
    doc["temperature"] = nullptr;
    doc["humidity"] = nullptr;
  }
  doc["heatAlert"] = state.heatAlert;
  doc["humidityAlert"] = state.humidityAlert;
  doc["intruderAlert"] = state.intruderAlert;
  doc["alarmLevel"] = state.alarmLevel;
  doc["alarmMuted"] = state.alarmMuted;
  doc["autoMode"] = controls.autoMode;
  doc["securityMode"] = controls.securityMode;
  doc["lightState"] = controls.lightOn;
  doc["doorOpen"] = state.doorOpen;
  doc["uptimeSec"] = millis() / 1000;
  String payload;
  serializeJson(doc, payload);
  HTTPClient http;
  if (beginRequest(http, "/smart_store/sensors.json")) {
    // Replace the snapshot so stale gas/counter fields disappear.
    int code = http.PUT(payload);
    Serial.printf("Sync [%d] | Alarm:%d | T:%.1f H:%.1f | Door:%d\n",
                  code, state.alarmLevel, currentTemp, currentHum, state.doorOpen);
    http.end();
  }
}

void applyOutputs() {
  int angle = state.doorOpen ? 90 : 0;
  if (angle != currentDoorAngle) { doorServo.write(angle); currentDoorAngle = angle; }
  digitalWrite(LIGHT_PIN, controls.lightOn ? HIGH : LOW);
  digitalWrite(UNUSED_FAN_PIN, LOW);
  unsigned long now = millis();
  digitalWrite(ALARM_LED_PIN, state.alarmLevel > 0 && (now / 250) % 2 == 0 ? HIGH : LOW);
  bool beep = state.alarmLevel > 0 && !state.alarmMuted && now % 1000 < 200;
  if (beep && !buzzerActive) { tone(BUZZER_PIN, state.intruderAlert ? 2000 : 1400); buzzerActive = true; }
  if (!beep && buzzerActive) { noTone(BUZZER_PIN); digitalWrite(BUZZER_PIN, LOW); buzzerActive = false; }
}

void updateDisplay() {
  lcd.setCursor(0, 0);
  if (!environmentValid) lcd.print("Loi cam bien DHT ");
  else lcd.printf("T:%4.1f H:%4.1f%% ", currentTemp, currentHum);
  lcd.setCursor(0, 1);
  if (state.intruderAlert) lcd.print("CANH BAO DOT NHAP");
  else if (state.heatAlert && state.humidityAlert) lcd.print("NHIET + AM LOI   ");
  else if (state.heatAlert) lcd.print("NHIET DO CAO    ");
  else if (state.humidityAlert) lcd.print("DO AM BAT THUONG ");
  else if (controls.securityMode) lcd.print("BAO VE: DANG BAT ");
  else lcd.print(controls.autoMode ? "CUA: TU DONG    " : "CUA: THU CONG   ");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIR_PIN, INPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LIGHT_PIN, OUTPUT);
  pinMode(UNUSED_FAN_PIN, OUTPUT);
  pinMode(ALARM_LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(LIGHT_PIN, LOW);
  digitalWrite(UNUSED_FAN_PIN, LOW);
  digitalWrite(ALARM_LED_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);
  dht.setup(DHT_PIN, DHTesp::DHT22);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 500, 2400);
  doorServo.write(0);
  currentDoorAngle = 0;
  lcd.init();
  lcd.backlight();
  lcd.print("Quay an thong minh");
  secureClient.setInsecure();
  secureClient.setHandshakeTimeout(3);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
}

void loop() {
  unsigned long now = millis();
  if (WiFi.status() != WL_CONNECTED && now - lastWifiRetry >= 12000) {
    lastWifiRetry = now;
    WiFi.begin(WIFI_SSID, WIFI_PASS);
  }
  bool syncDue = now - lastSync >= 3000 && WiFi.status() == WL_CONNECTED;
  if (syncDue) { lastSync = now; fetchControls(); }
  now = millis();
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  if (pressed && !buttonPressed) buttonStart = now;
  if (!pressed && buttonPressed && now - buttonStart >= 50 && state.alarmLevel > 0) state.alarmMuted = true;
  buttonPressed = pressed;

  if (now - lastRead >= 2000) {
    lastRead = now;
    TempAndHumidity env = dht.getTempAndHumidity();
    environmentValid = isfinite(env.temperature) && isfinite(env.humidity) && env.humidity >= 0 && env.humidity <= 100;
    currentTemp = environmentValid ? env.temperature : NAN;
    currentHum = environmentValid ? env.humidity : NAN;
  }
  state.update(controls, now, digitalRead(PIR_PIN) == HIGH, environmentValid, currentTemp, currentHum);
  applyOutputs();
  updateDisplay();
  if (syncDue) {
    if (state.heatAlert && !state.sentHeat) logEvent("HEAT_ALERT", "Nhiet do khu bep cao: " + String(currentTemp, 1) + " C");
    if (state.humidityAlert && !state.sentHumidity) logEvent("HUMIDITY_ALERT", "Do am ngoai khoang cho phep: " + String(currentHum, 1) + "%");
    if (state.intruderAlert && !state.sentIntruder) logEvent("INTRUDER_ALERT", "Phat hien chuyen dong khi dang bat chong trom");
    state.sentHeat = state.heatAlert;
    state.sentHumidity = state.humidityAlert;
    state.sentIntruder = state.intruderAlert;
    pushSensors();
  }
  delay(30);
}
