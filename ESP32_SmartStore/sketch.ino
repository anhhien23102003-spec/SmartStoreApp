#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHTesp.h>

// ── Cấu hình Chân Cảm Biến & LED ─────────────────────────
const int DHT_PIN = 15;     // Chân cảm biến nhiệt độ DHT22
const int LED_PIN = 2;      // Đèn cảnh báo / trạng thái
DHTesp dhtSensor;

// ── Cấu hình WiFi (Wokwi dùng mạng "Wokwi-GUEST", không cần pass) ──
const char* ssid = "Wokwi-GUEST";
const char* password = "";

// ── Cấu hình MQTT Broker công cộng miễn phí ─────────────
const char* mqtt_server = "broker.hivemq.com";
const int mqtt_port = 1883;
const char* topic_sensor = "smartstore/sensor";
const char* topic_command = "smartstore/command";

WiFiClient espClient;
PubSubClient client(espClient);

unsigned long lastSendTime = 0;

void setupWiFi() {
  Serial.print("Connecting to WiFi");
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println("\n✅ WiFi Connected! IP: " + WiFi.localIP().toString());
}

void callback(char* topic, byte* payload, unsigned int length) {
  String message = "";
  for (int i = 0; i < length; i++) {
    message += (char)payload[i];
  }
  Serial.println("📩 [MQTT Recv " + String(topic) + "]: " + message);

  // Điều khiển LED từ xa qua MQTT
  if (message.indexOf("LED_ON") >= 0) {
    digitalWrite(LED_PIN, HIGH);
    Serial.println("💡 Bật đèn cảnh báo Smart Store!");
  } else if (message.indexOf("LED_OFF") >= 0) {
    digitalWrite(LED_PIN, LOW);
    Serial.println("💡 Tắt đèn cảnh báo!");
  }
}

void reconnectMQTT() {
  while (!client.connected()) {
    Serial.print("Đang kết nối MQTT Broker...");
    String clientId = "ESP32_SmartStore_" + String(random(0xffff), HEX);
    
    if (client.connect(clientId.c_str())) {
      Serial.println("✅ Đã kết nối MQTT Broker!");
      client.subscribe(topic_command);
      Serial.println("📡 Đã lắng nghe lệnh điều khiển tại: " + String(topic_command));
    } else {
      Serial.print("❌ Thất bại, rc=");
      Serial.print(client.state());
      Serial.println(" Thử lại sau 3 giây...");
      delay(3000);
    }
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  dhtSensor.setup(DHT_PIN, DHTesp::DHT22);

  setupWiFi();
  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
}

void loop() {
  if (!client.connected()) {
    reconnectMQTT();
  }
  client.loop();

  // Đọc cảm biến và bắn dữ liệu MQTT mỗi 5 giây
  unsigned long now = millis();
  if (now - lastSendTime > 5000) {
    lastSendTime = now;

    TempAndHumidity data = dhtSensor.getTempAndHumidity();
    float temp = data.temperature;
    float hum = data.humidity;

    // Kiểm tra đọc cảm biến
    if (isnan(temp) || isnan(hum)) {
      temp = 28.0;
      hum = 65.0;
    }

    // Đóng gói JSON
    JsonDocument doc;
    doc["device"] = "ESP32_STORE_01";
    doc["temperature"] = serialized(String(temp, 1));
    doc["humidity"] = serialized(String(hum, 1));
    doc["doorStatus"] = (temp > 35.0) ? "OPEN" : "CLOSED";

    char jsonBuffer[256];
    serializeJson(doc, jsonBuffer);

    // Gửi lên MQTT
    client.publish(topic_sensor, jsonBuffer);
    Serial.print("📤 [MQTT Published]: ");
    Serial.println(jsonBuffer);
  }
}
