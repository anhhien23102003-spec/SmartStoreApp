# 🛒 Smart Store PRO — Hệ thống Cửa hàng Thông minh (IoT + Backend + Mobile App)

Dự án đồ án Lập trình Di động tích hợp 3 tầng hoàn chỉnh:

1. **`SmartStoreApp/`** — Ứng dụng Di động React Native (Expo Go)
2. **`SmartStoreServer/`** — Backend REST API + Firebase Real-time Sync + Web Admin Dashboard
3. **`ESP32_SmartStore/`** — Mã nguồn mô phỏng phần cứng ESP32 (Wokwi)

---

## 🚀 Hướng dẫn chạy nhanh

### 1. Chạy Backend & Web Dashboard (`SmartStoreServer`)
```bash
cd SmartStoreServer
cp .env.example .env
npm install
npm start
```
- Web Admin Dashboard: `http://localhost:5000`
- Tài khoản mặc định: `admin` / `admin123` hoặc `staff01` / `123456`

### 2. Chạy App Di động (`SmartStoreApp`)
```bash
cd SmartStoreApp
npm install
npx expo start
```
Quét mã QR bằng **Expo Go** trên điện thoại.
