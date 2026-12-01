# Firmware ESP32 — Smart Store PRO (Wokwi & Phần cứng thật)

## Sơ đồ kết nối chân GPIO

| Linh kiện | Chân ESP32 | Chức năng |
|---|---|---|
| **DHT22** | `GPIO 15` | Đo nhiệt độ & độ ẩm |
| **PIR Motion** | `GPIO 13` | Phát hiện người ra vào / đột nhập |
| **MQ Gas** | `GPIO 34` (ADC) | Đo nồng độ khí Gas / khói cháy |
| **LDR Light** | `GPIO 35` (ADC) | Đo cường độ ánh sáng môi trường |
| **Servo SG90** | `GPIO 18` | Đóng/mở cửa tự động (`0°` / `90°`) |
| **Đèn cửa hàng** | `GPIO 26` | LED/Relay chiếu sáng |
| **Quạt làm mát** | `GPIO 27` | LED/Relay quạt thông gió |
| **Đèn báo động** | `GPIO 33` | LED đỏ nhấp nháy cảnh báo |
| **Còi Buzzer** | `GPIO 25` | Loa cảnh báo / chuông chào khách |
| **Nút nhấn quầy** | `GPIO 14` | Bấm nhanh: tắt còi; Giữ 1.5s: đổi `AUTO`/`APP` |
| **LCD 16x2 I2C** | `SDA=21, SCL=22` | Hiển thị thông số tại quầy (`0x27`) |

## Cách chạy trên Wokwi
1. Mở [wokwi.com/projects/new/esp32](https://wokwi.com/projects/new/esp32).
2. Nạp nội dung `sketch.ino`, `diagram.json` và thư viện trong `libraries.txt`.
3. Bấm **Play (▶️)** — ESP32 tự động đồng bộ realtime với Firebase RTDB.
