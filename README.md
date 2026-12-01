# 🛒 Smart Store PRO — Hệ thống Quản lý & Giám sát Cửa hàng Thông minh

Hệ thống IoT toàn diện gồm **3 phần tách biệt rõ ràng** đồng bộ theo thời gian thực qua **Firebase Realtime Database**:

```text
[firmware (ESP32 Wokwi)]  <── HTTPS ──>  [Firebase RTDB]  <── Sync / SSE ──>  [backend (Node.js + Web Admin)]
                                                                                        │
                                                                                   REST API / JWT
                                                                                        ▼
                                                                             [frontend (App Expo Go)]
```

---

## 📂 Cấu trúc Thư mục Dự án

| Thư mục / File | Vai trò | Mô tả |
|---|---|---|
| `backend/` | **Backend & Web Admin** | Node.js + Express — Xác thực JWT, đồng bộ Firebase RTDB, Server-Sent Events (SSE), lưu lịch sử biểu đồ & Web Admin Dashboard tại cổng `5000` |
| `frontend/` | **Frontend Mobile App** | React Native (Expo SDK 58) — Splash, Login/Register, Tổng quan, Điều khiển thiết bị, Lịch sử cảnh báo, Quản lý tài khoản |
| `firmware/` | **Firmware ESP32** | Mã nguồn `sketch.ino`, sơ đồ đấu nối `diagram.json` và `libraries.txt` cho Wokwi / phần cứng ESP32 thật |
| `start.bat` | **Khởi chạy 1-Click** | Tự động bật Backend (`5000`), mở Web Dashboard và bật Expo Metro Bundler (`8081`) trên Windows |
| `package.json` | **Scripts gốc** | Lệnh điều phối `install-all`, `server`, `app`, `build:apk` |

---

## ✨ Tính năng Chính

### 1. Backend (`backend/` — `http://localhost:5000`)
- Đăng nhập & phân quyền JWT (`admin`, `staff`, `driver`), đăng ký tài khoản mới.
- Theo dõi cảm biến realtime (SSE), hiển thị trạng thái `ONLINE/OFFLINE` của ESP32.
- Điều khiển 2 chiều tới ESP32: `autoMode`, `securityMode`, `welcomeChime`, `lightOn`, `fanOn`, `doorOpen`, chỉnh ngưỡng `tempThreshold` / `gasThreshold`, tắt còi khẩn cấp, reset bộ đếm khách.
- Biểu đồ Canvas realtime (Nhiệt độ/Độ ẩm & Gas/Ánh sáng), nhật ký cảnh báo `FIRE_ALERT` / `INTRUDER_ALERT`, Audit Log & trình kiểm thử API.

### 2. Frontend (`frontend/` — React Native Expo Go)
- **SplashScreen** & **LoginScreen**: Đăng nhập bằng ID/SĐT, đăng ký, lưu ID, cấu hình Server IP LAN.
- **HomeScreen**: Banner cảnh báo động 4 cấp + nút tắt còi, 4 thẻ KPI, bộ đếm khách PIR + nút Reset, trạng thái thiết bị & biểu đồ xu hướng.
- **ControlScreen**: Bật/tắt chế độ thông minh, điều khiển Đèn/Quạt/Cửa Servo, chỉnh ngưỡng cảnh báo.
- **AlertsScreen**: Lịch sử cảnh báo cháy/đột nhập (có bộ lọc) & Audit Log.
- **ManagementScreen**: Hồ sơ cá nhân, quản lý thêm/xóa tài khoản (Admin), kiểm tra kết nối Server & đăng xuất.
- **Tự động dự phòng Firebase trực tiếp** nếu điện thoại dùng 4G hoặc khác mạng LAN.

### 3. Firmware (`firmware/` — ESP32 Wokwi)
- **Cảm biến:** Nhiệt độ & Độ ẩm (**DHT22**), Phát hiện người ra vào & đếm khách (**PIR**), Nồng độ khí gas/cháy (**MQ Gas**), Ánh sáng môi trường (**LDR**).
- **Thiết bị chấp hành:** Đóng/mở cửa tự động **Servo SG90 (`0°` / `90°`)**, Đèn cửa hàng, Quạt làm mát, Đèn LED báo động, Còi Buzzer, Màn hình **LCD 16x2 I2C**, Nút nhấn tại quầy.
- **4 Cấp độ Cảnh báo:** Cấp 0 (Bình thường), Cấp 1 (Nhiệt cao), Cấp 2 (Đột nhập ban đêm), Cấp 3 (Cháy / Rò rỉ Gas).

---

## 🔌 Sơ đồ Chân ESP32 (`firmware/diagram.json`)

| Linh kiện | Chân ESP32 | Ghi chú |
|---|---|---|
| DHT22 | `GPIO 15` | Nhiệt độ & độ ẩm |
| PIR Motion | `GPIO 13` | Phát hiện chuyển động / đếm khách |
| Cảm biến Gas MQ | `GPIO 34` | Analog ADC |
| Quang trở LDR | `GPIO 35` | Analog ADC (`DARK_THRESHOLD = 2000`) |
| Servo SG90 | `GPIO 18` | Cửa tự động (`0°` / `90°`) |
| Đèn cửa hàng | `GPIO 26` | LED / Relay |
| Quạt làm mát | `GPIO 27` | LED / Relay |
| LED Báo động | `GPIO 33` | LED đỏ nhấp nháy |
| Còi Buzzer | `GPIO 25` | Loa cảnh báo |
| Nút nhấn | `GPIO 14` | Bấm nhanh tắt còi, giữ 1.5s đổi `AUTO`/`APP` |
| LCD 16x2 I2C | `SDA=21, SCL=22` | Địa chỉ `0x27` |

---

## 🚀 Hướng dẫn Cài đặt & Chạy

### Cách 1: Khởi chạy nhanh bằng 1 click (Windows)
Nhấp đúp vào file **`start.bat`** tại thư mục gốc. Script sẽ tự cài thư viện (nếu thiếu), bật `backend` (`http://localhost:5000`) và `frontend` Expo Metro Bundler (`8081`).

### Cách 2: Chạy thủ công qua Terminal
```bash
# 1. Cài thư viện cho cả Backend và Frontend
npm run install-all

# 2. Tạo file .env cho Backend (nếu chưa có)
cp backend/.env.example backend/.env

# 3. Chạy Backend + Web Dashboard
npm run server

# 4. Ở terminal khác, chạy Frontend Mobile App
npm run app
```

### Tài khoản mặc định
| Vai trò | Tên đăng nhập | Số điện thoại | Mật khẩu |
|---|---|---|---|
| **Admin** | `admin` | `0901000001` | `admin123` |
| **Nhân viên** | `staff01` | `0902000002` | `123456` |

---

## 📦 Đóng gói file APK Android (Tùy chọn)
```bash
cd frontend
npm install -g eas-cli
eas login
eas build -p android --profile preview
```
