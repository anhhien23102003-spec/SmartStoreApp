# Hướng dẫn chạy mô phỏng ESP32 Smart Store trên Wokwi (Không cần mạch thật)

### Cách 1: Chạy trực tiếp trên trình duyệt
1. Truy cập: [https://wokwi.com/projects/new/esp32](https://wokwi.com/projects/new/esp32)
2. Copy toàn bộ nội dung file `sketch.ino` dán vào tab code.
3. Trong tab **Library Manager** (biểu tượng quyển sách bên trái), bấm dấu `+` và tìm thêm:
   - `PubSubClient`
   - `ArduinoJson`
   - `DHT sensor library for ESPx`
4. Bấm nút **Play (▶️)** để bắt đầu mô phỏng.
5. Xem log ở màn hình Serial Monitor bên dưới:
   - ESP32 sẽ tự kết nối mạng `Wokwi-GUEST` và kết nối tới MQTT Broker `broker.hivemq.com`.
   - Mỗi 5 giây sẽ tự bắn thông số nhiệt độ & độ ẩm lên topic `smartstore/sensor`.

### Kiểm tra nhận tin:
- Mở Server Backend trong thư mục `SmartStoreServer`, bạn sẽ thấy Server tự động in ra dữ liệu nhận được từ ESP32 Wokwi!
