#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHTesp.h>
#include <ESP32Servo.h>
#include <LiquidCrystal_I2C.h>

// --- CẤU HÌNH MẠNG & FIREBASE ---
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASS = "";
const String FIREBASE_URL = "https://arduino-realtime-db-26944-default-rtdb.firebaseio.com";

// --- ĐỊNH NGHĨA CHÂN GPIO ---
#define DHT_PIN       15
#define PIR_PIN       13
#define GAS_PIN       34
#define LDR_PIN       35
#define SERVO_PIN     18
#define LIGHT_PIN     26
#define FAN_PIN       27
#define ALARM_LED_PIN 33
#define BUZZER_PIN    25
#define BUTTON_PIN    14

// --- NGƯỠNG CẢNH BÁO ---
float tempThreshold = 30.0;
int gasThreshold    = 2500;
const int DARK_THRESHOLD = 2000;
const unsigned long DOOR_HOLD_MS = 4000;

DHTesp dht;
Servo doorServo;
LiquidCrystal_I2C lcd(0x27, 16, 2);
WiFiClientSecure secureClient;

// --- BIẾN ĐIỀU KHIỂN TỪ APP / CLOUD ---
bool autoMode       = true;
bool securityMode   = false;
bool cmdLight       = false;
bool cmdFan         = false;
bool cmdDoor        = false;
bool welcomeChime   = true;
bool controlsInited = false;

// --- BIẾN TRẠNG THÁI CẢM BIẾN & CẢNH BÁO ---
float currentTemp      = 25.0;
float currentHum       = 60.0;
int customerCount      = 0;
int currentDoorAngle   = -1;
int alarmLevel         = 0;
bool alarmMuted        = false;
bool buzzerActive      = false;
bool lastMotion        = false;
bool lastFireState     = false;
bool lastIntruderState = false;
bool lcdBacklightState = true;

// --- BIẾN ĐỊNH THỜI NON-BLOCKING ---
unsigned long lastSyncTime     = 0;
unsigned long lastWifiRetry    = 0;
unsigned long lastMotionTime   = 0;
unsigned long chimeStartTime   = 0;
unsigned long lastHeatBeepTime = 0;
unsigned long heatBeepEndTime  = 0;
unsigned long lastSirenStep    = 0;
unsigned long btnPressStart    = 0;
bool btnHandledLong            = false;
int sirenFreq                  = 800;
int sirenDir                   = 50;

void playToneSafe(int freq) {
  tone(BUZZER_PIN, freq);
  buzzerActive = true;
}

void stopToneSafe() {
  if (buzzerActive) {
    noTone(BUZZER_PIN);
    digitalWrite(BUZZER_PIN, LOW);
    buzzerActive = false;
  }
}

void setDoorAngle(int angle) {
  if (angle != currentDoorAngle) {
    doorServo.write(angle);
    currentDoorAngle = angle;
  }
}

void setLcdBacklight(bool on) {
  if (on != lcdBacklightState) {
    if (on) lcd.backlight();
    else lcd.noBacklight();
    lcdBacklightState = on;
  }
}

void logEventToCloud(const String& eventType, const String& detail) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(2500);
  if (http.begin(secureClient, FIREBASE_URL + "/smart_store/history.json")) {
    http.addHeader("Content-Type", "application/json");
    JsonDocument doc;
    doc["event"]     = eventType;
    doc["detail"]    = detail;
    doc["uptimeSec"] = millis() / 1000;

    String payload;
    serializeJson(doc, payload);
    http.POST(payload);
    http.end();
  }
}

void initDefaultControls() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(2500);
  if (http.begin(secureClient, FIREBASE_URL + "/smart_store/controls.json")) {
    http.addHeader("Content-Type", "application/json");
    JsonDocument doc;
    doc["autoMode"]      = true;
    doc["securityMode"]  = false;
    doc["lightOn"]       = false;
    doc["fanOn"]         = false;
    doc["doorOpen"]      = false;
    doc["welcomeChime"]  = true;
    doc["muteAlarm"]     = false;
    doc["resetCounter"]  = false;
    doc["tempThreshold"] = tempThreshold;
    doc["gasThreshold"]  = gasThreshold;

    String payload;
    serializeJson(doc, payload);
    http.PUT(payload);
    http.end();
    controlsInited = true;
  }
}

void fetchControlsFromCloud() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(2500);
  if (http.begin(secureClient, FIREBASE_URL + "/smart_store/controls.json")) {
    int code = http.GET();
    if (code == 200) {
      JsonDocument doc;
      DeserializationError err = deserializeJson(doc, http.getString());
      if (!err) {
        if (doc.isNull() && !controlsInited) {
          http.end();
          initDefaultControls();
          return;
        }
        autoMode      = doc["autoMode"]      | true;
        securityMode  = doc["securityMode"]  | false;
        cmdLight      = doc["lightOn"]       | false;
        cmdFan        = doc["fanOn"]         | false;
        cmdDoor       = doc["doorOpen"]      | false;
        welcomeChime  = doc["welcomeChime"]  | true;
        tempThreshold = doc["tempThreshold"] | 30.0;
        gasThreshold  = doc["gasThreshold"]  | 2500;

        bool remoteMute = doc["muteAlarm"]    | false;
        bool resetCmd   = doc["resetCounter"] | false;

        if (remoteMute && alarmLevel >= 2) {
          alarmMuted = true;
        }
        if (resetCmd) {
          customerCount = 0;
        }

        if (remoteMute || resetCmd) {
          http.end();
          HTTPClient patchHttp;
          patchHttp.setTimeout(2000);
          if (patchHttp.begin(secureClient, FIREBASE_URL + "/smart_store/controls.json")) {
            patchHttp.addHeader("Content-Type", "application/json");
            patchHttp.PATCH("{\"muteAlarm\":false,\"resetCounter\":false}");
            patchHttp.end();
          }
          return;
        }
      }
    }
    http.end();
  }
}

void pushSensorsToCloud(float temp, float hum, int gas, int light, int lightPct, bool fire, bool intruder, bool lightOut, bool fanOut) {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.setTimeout(2500);
  if (http.begin(secureClient, FIREBASE_URL + "/smart_store/sensors.json")) {
    http.addHeader("Content-Type", "application/json");

    JsonDocument doc;
    doc["temperature"]   = round(temp * 10) / 10.0;
    doc["humidity"]      = round(hum * 10) / 10.0;
    doc["gasLevel"]      = gas;
    doc["lightLevel"]    = light;
    doc["lightPercent"]  = lightPct;
    doc["customerCount"] = customerCount;
    doc["alarmLevel"]    = alarmLevel;
    doc["alarmMuted"]    = alarmMuted;
    doc["fireAlert"]     = fire;
    doc["intruderAlert"] = intruder;
    doc["autoMode"]      = autoMode;
    doc["securityMode"]  = securityMode;
    doc["lightState"]    = lightOut;
    doc["fanState"]      = fanOut;
    doc["doorOpen"]      = (currentDoorAngle == 90);
    doc["uptimeSec"]     = millis() / 1000;

    String payload;
    serializeJson(doc, payload);
    int code = http.PATCH(payload);
    Serial.printf("Sync [%d] | Lv:%d | T:%.1fC H:%.0f%% | Gas:%d | Sang:%d%% | Khach:%d\n",
                  code, alarmLevel, temp, hum, gas, lightPct, customerCount);
    http.end();
  }
}

void handleLocalButton() {
  bool pressed = (digitalRead(BUTTON_PIN) == LOW);
  unsigned long now = millis();

  if (pressed) {
    if (btnPressStart == 0) {
      btnPressStart = now;
      btnHandledLong = false;
    } else if (!btnHandledLong && (now - btnPressStart >= 1500)) {
      btnHandledLong = true;
      autoMode = !autoMode;
      playToneSafe(autoMode ? 1500 : 900);
      delay(80);
      stopToneSafe();
      Serial.println(autoMode ? ">> Chuyen sang che do AUTO" : ">> Chuyen sang che do THU CONG (APP)");
    }
  } else {
    if (btnPressStart > 0 && !btnHandledLong && (now - btnPressStart >= 50)) {
      if (alarmLevel >= 2 && !alarmMuted) {
        alarmMuted = true;
        stopToneSafe();
        Serial.println(">> Da tat coi bao dong tai quay!");
      }
    }
    btnPressStart = 0;
  }
}

void updateSoundAndLights(bool baseLight, bool baseFan, bool& finalLight, bool& finalFan) {
  unsigned long now = millis();
  finalLight = baseLight;
  finalFan   = baseFan;

  // CẤP 3: CHÁY / GAS (Còi hú cứu hỏa + Nháy toàn bộ đèn)
  if (alarmLevel == 3) {
    bool flash = ((now / 180) % 2) == 0;
    digitalWrite(ALARM_LED_PIN, flash ? HIGH : LOW);
    finalLight = flash;
    finalFan   = true;
    setLcdBacklight(flash);

    if (!alarmMuted) {
      if (now - lastSirenStep >= 30) {
        lastSirenStep = now;
        sirenFreq += sirenDir;
        if (sirenFreq >= 1800 || sirenFreq <= 800) sirenDir = -sirenDir;
        playToneSafe(sirenFreq);
      }
    } else {
      stopToneSafe();
    }
    return;
  }

  // CẤP 2: ĐỘT NHẬP BAN ĐÊM (3 hồi còi gấp + Nháy đèn)
  if (alarmLevel == 2) {
    bool flash = ((now / 220) % 2) == 0;
    digitalWrite(ALARM_LED_PIN, flash ? HIGH : LOW);
    finalLight = flash;
    setLcdBacklight(flash);

    if (!alarmMuted) {
      unsigned long cycle = now % 900;
      bool beep = (cycle < 120) || (cycle >= 200 && cycle < 320) || (cycle >= 400 && cycle < 520);
      if (beep) playToneSafe(2000);
      else stopToneSafe();
    } else {
      stopToneSafe();
    }
    return;
  }

  // Trở về bình thường -> Tắt đèn báo động đỏ & bật sáng ổn định nền LCD
  setLcdBacklight(true);
  digitalWrite(ALARM_LED_PIN, LOW);

  // CẤP 1: NHIỆT ĐỘ CAO (Bíp ngắn 120ms mỗi 10 giây)
  if (alarmLevel == 1) {
    finalFan = true;
    if (now - lastHeatBeepTime >= 10000) {
      lastHeatBeepTime = now;
      heatBeepEndTime  = now + 120;
    }
    if (now < heatBeepEndTime) {
      playToneSafe(1400);
    } else {
      stopToneSafe();
    }
    return;
  }

  // CẤP 0: CHUÔNG CHÀO KHÁCH (Chỉ kêu 180ms khi có khách bước vào)
  if (chimeStartTime > 0) {
    unsigned long elapsed = now - chimeStartTime;
    if (elapsed < 90) {
      playToneSafe(1047);
    } else if (elapsed < 180) {
      playToneSafe(1319);
    } else {
      stopToneSafe();
      chimeStartTime = 0;
    }
  } else {
    stopToneSafe();
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(PIR_PIN, INPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LIGHT_PIN, OUTPUT);
  pinMode(FAN_PIN, OUTPUT);
  pinMode(ALARM_LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(BUZZER_PIN, LOW);

  dht.setup(DHT_PIN, DHTesp::DHT22);

  // Cấp Timer 2 & 3 cho Servo để Timer 0 & 1 rảnh cho còi Buzzer
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);
  doorServo.setPeriodHertz(50);
  doorServo.attach(SERVO_PIN, 500, 2400);
  setDoorAngle(0);

  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Smart Store PRO");
  lcd.setCursor(0, 1);
  lcd.print("Ket noi WiFi...");

  // Tiếng bíp tự kiểm tra loa lúc bật nguồn (ngắt dứt điểm sau 100ms)
  digitalWrite(ALARM_LED_PIN, HIGH);
  playToneSafe(1200);
  delay(100);
  stopToneSafe();
  digitalWrite(ALARM_LED_PIN, LOW);

  secureClient.setInsecure();
  secureClient.setHandshakeTimeout(5);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASS, 6);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 7000) {
    delay(200);
    Serial.print(".");
  }

  lcd.clear();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.print("\nWiFi Connected! IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("\nChay che do Offline - Tu dong thu lai WiFi sau 12s...");
  }
}

void loop() {
  unsigned long now = millis();

  if (WiFi.status() != WL_CONNECTED && now - lastWifiRetry >= 12000) {
    lastWifiRetry = now;
    WiFi.begin(WIFI_SSID, WIFI_PASS, 6);
  }

  handleLocalButton();

  int gasVal   = analogRead(GAS_PIN);
  int lightVal = analogRead(LDR_PIN);
  int lightPct = map(constrain(lightVal, 32, 4063), 4063, 32, 0, 100);
  bool motion  = (digitalRead(PIR_PIN) == HIGH);

  if (motion) {
    lastMotionTime = now;
    if (!lastMotion && !securityMode) {
      customerCount++;
      if (welcomeChime && alarmLevel < 2) {
        chimeStartTime = now;
      }
    }
  }
  lastMotion = motion;

  bool fireAlert     = (gasVal > gasThreshold);
  bool intruderAlert = (securityMode && motion);
  bool heatAlert     = (currentTemp > tempThreshold);

  int newAlarmLevel = 0;
  if (fireAlert)          newAlarmLevel = 3;
  else if (intruderAlert) newAlarmLevel = 2;
  else if (heatAlert)     newAlarmLevel = 1;

  if (newAlarmLevel > alarmLevel || newAlarmLevel < 2) {
    alarmMuted = false;
  }
  alarmLevel = newAlarmLevel;

  bool baseLight = autoMode ? (lightVal > DARK_THRESHOLD) : cmdLight;
  bool baseFan   = autoMode ? heatAlert : cmdFan;

  if (fireAlert) {
    setDoorAngle(90);
  } else if (securityMode) {
    setDoorAngle(0);
  } else if (autoMode) {
    bool keepDoorOpen = motion || (lastMotionTime > 0 && (now - lastMotionTime < DOOR_HOLD_MS));
    setDoorAngle(keepDoorOpen ? 90 : 0);
  } else {
    setDoorAngle(cmdDoor ? 90 : 0);
  }

  bool finalLight = false;
  bool finalFan   = false;
  updateSoundAndLights(baseLight, baseFan, finalLight, finalFan);

  digitalWrite(LIGHT_PIN, finalLight ? HIGH : LOW);
  digitalWrite(FAN_PIN, finalFan ? HIGH : LOW);

  lcd.setCursor(0, 0);
  if (alarmLevel == 3) {
    lcd.print(alarmMuted ? "CHAY! (DA TAT COI)" : "!! CANH BAO CHAY !!");
  } else if (alarmLevel == 2) {
    lcd.print(alarmMuted ? "DOT NHAP!(TAT COI)" : "!! CO DOT NHAP !!");
  } else if (alarmLevel == 1 && ((now / 1500) % 2 == 0)) {
    lcd.printf("NHIET CAO:%.1fC ", currentTemp);
  } else {
    lcd.printf("T:%.1fC H:%.0f%%   ", currentTemp, currentHum);
  }

  lcd.setCursor(0, 1);
  char wifiIcon = (WiFi.status() == WL_CONNECTED) ? 'W' : 'X';
  char secIcon  = securityMode ? 'S' : ' ';
  lcd.printf("Kh:%-3d %s%c[%c]", customerCount, autoMode ? "AUTO" : "APP ", secIcon, wifiIcon);

  if (now - lastSyncTime >= 3000) {
    lastSyncTime = now;

    TempAndHumidity env = dht.getTempAndHumidity();
    if (!isnan(env.temperature)) currentTemp = env.temperature;
    if (!isnan(env.humidity))    currentHum  = env.humidity;

    if (fireAlert && !lastFireState) {
      logEventToCloud("FIRE_ALERT", "Canh bao chay/Gas vuot nguong: " + String(gasVal));
    }
    if (intruderAlert && !lastIntruderState) {
      logEventToCloud("INTRUDER_ALERT", "Phat hien dot nhap khi dang bat bao ve");
    }
    lastFireState     = fireAlert;
    lastIntruderState = intruderAlert;

    fetchControlsFromCloud();
    pushSensorsToCloud(currentTemp, currentHum, gasVal, lightVal, lightPct, fireAlert, intruderAlert, finalLight, finalFan);
  }

  delay(30);
}
