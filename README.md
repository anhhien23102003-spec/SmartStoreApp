# Smart Store — Cửa Hàng Thông Minh với Arduino UNO

Bản môn học được điều chỉnh theo video thiết bị thực tế:
Arduino UNO, DHT11, servo SG90, đầu đọc RC522 kèm thẻ và LCD1602 chân song song.
Không giả định có ESP32, Wi-Fi trên board, cảm biến PIR hay LCD I2C.

## Chức năng đang làm

| Chức năng | Phần cứng / cách hoạt động |
|---|---|
| Mở cửa bằng thẻ | RC522 đọc thẻ đã đăng ký → SG90 mở trong 4 giây rồi tự đóng. |
| Mở/đóng từ app hoặc web | Gửi lệnh qua máy tính và USB; cửa chuyển sang thủ công. |
| Khóa cửa từ xa | Giữ cửa đóng, từ chối thẻ và chặn lệnh mở cửa cho đến khi bỏ khóa. |
| Nhiệt độ và độ ẩm khu bếp | DHT11 đo tại chỗ, vượt ngưỡng đủ thời gian cài đặt → LED, còi, dashboard và lịch sử. |
| Khí gas / khói (tùy chọn) | Module MQ có DO → D8, còi/LED và lịch sử khi vượt ngưỡng; mặc định tắt, cần xác nhận module trước khi đấu. |
| Cảnh báo thẻ bị từ chối | Thẻ chưa đăng ký hoặc quét khi cửa bị khóa → báo động. |
| Đèn quầy | App/web bật tắt LED độc lập với chế độ cửa. |
| LCD1602 | Hiển thị môi trường, cửa, trạng thái đăng ký thẻ và cảnh báo tại mô hình. |

Chưa có PIR nên đã tắt mở cửa theo người và phát hiện người đột nhập.
Cảnh báo thẻ bị từ chối không được gọi là phát hiện trộm.
Quạt, đèn tự bật theo ánh sáng, đếm khách, chuông chào và tính năng ngoài
phạm vi vẫn tắt. Joystick, RTC, remote, động cơ DC/bước và LED ma trận chưa dùng.

## Kết nối

~~~text
UNO + cảm biến -- USB --> Backend trên máy tính <-- Wi-Fi LAN --> App điện thoại
                                   |
                                   +--> Web dashboard
~~~

UNO không cần module Wi-Fi; máy tính làm cầu nối. Để dùng dashboard/app, phải giữ
UNO nối USB và backend chạy. Điện thoại cùng mạng Wi-Fi với máy tính.
Đo môi trường, quét thẻ, servo, LED và còi vẫn chạy tại chỗ khi không có backend,
miễn board có nguồn. Lệnh từ xa không xếp hàng khi USB bị ngắt.

App chỉ kết nối backend. Đã bỏ đăng nhập demo/Firebase trực tiếp để tránh điều
khiển nhầm một hệ thống không nối với UNO. Backend chỉ báo thành công sau khi
board xác nhận lệnh, không giả lập trạng thái thành công khi chưa cắm board.

## Chạy trên Windows

1. Nạp sketch theo [hướng dẫn firmware](firmware/README.md).
2. Cắm UNO bằng dây USB dữ liệu.
3. Cài thư viện và tìm cổng COM:

~~~powershell
cd D:\SmartStoreApp
npm run install-all
npm --prefix backend run ports
Copy-Item backend\.env.example backend\.env
~~~

4. Mở backend/.env, đặt SERIAL_PORT đúng cổng vừa thấy, ví dụ COM3.
   Không mặc định chọn COM3 vì mỗi máy có cổng khác nhau.
5. Đóng Arduino Serial Monitor/Serial Plotter trước khi chạy backend.
6. Chạy hai terminal:

~~~powershell
npm run server
~~~

~~~powershell
npm run app
~~~

Web tại http://localhost:5000. App quét QR Expo; dùng mục Server/Kết nối để đặt
IP LAN của máy tính nếu cần. Cũng có thể dùng start.bat sau khi đã cấu hình COM.

| Tài khoản mẫu | Mật khẩu |
|---|---|
| admin | admin123 |
| staff01 | 123456 |

## Đăng ký thẻ và demo

- Giữ nút D7 tại mô hình 3 giây → LED nháy nhanh, LCD yêu cầu quét thẻ.
- Quét trong 10 giây → lưu một thẻ hợp lệ vào EEPROM; đăng ký lại thay thẻ cũ.
- Thẻ được giữ khi mất nguồn; các lệnh chế độ/ngưỡng dùng giá trị mặc định khi reset.
- Quét thẻ đã lưu khi chế độ thẻ bật và cửa không khóa → mở 4 giây.
- Quét thẻ khác → còi và cảnh báo; thẻ hợp lệ tiếp theo kết thúc cảnh báo từ chối.
- Nếu cảnh báo do cửa bị khóa, bỏ khóa sẽ kết thúc cảnh báo đó.
- Tắt còi không xóa cảnh báo; lần quét bị từ chối mới hoặc sự cố môi trường mới
  sẽ bật còi trở lại.
- Ngưỡng mặc định để demo: nhiệt độ trên 35°C, độ ẩm ngoài 40–75%, liên tục 5 giây.
  Có thể chỉnh theo môi trường thật của lớp học.
- Gas dùng ngõ DO, ngưỡng chỉnh trên module; sau khi bật chờ 60 giây rồi xác nhận
  tín hiệu liên tục 1 giây. Khoảng chờ không thay hiệu chuẩn cảm biến.
  Xem [hướng dẫn gas và cách thử không xả gas](firmware/README.md#cảm-biến-khí-gas--khói-tùy-chọn).
  Firmware cũ vẫn dùng được các chức năng trước; cần nạp bản mới để bật gas.
- Thông báo điện thoại là thông báo cục bộ khi app đang chạy; chưa có dịch vụ
  thông báo từ xa khi đóng app.

## Mã chính

- [Sketch UNO](firmware/SmartStoreUno/SmartStoreUno.ino).
- [Logic cửa và cảnh báo](firmware/SmartStoreUno/StoreLogic.h).
- [Cầu nối USB](backend/services/serialService.js).
- [Cấu hình dùng chung app, backend, web](frontend/src/config/storeProfile.js).
- backend/data/store.json lưu tài khoản, dữ liệu biểu đồ, lịch sử cảnh báo.
- firmware/legacy-esp32 chỉ giữ bản trước để tham khảo, không dùng với UNO.

## Kiểm tra

~~~powershell
npm --prefix backend test
npm --prefix backend run build
npm --prefix frontend run lint
npm --prefix frontend run typecheck
npm --prefix frontend run build
~~~

Tests kiểm tra USB giả lập, xác nhận lệnh, rút dây, dữ liệu lỗi, ngưỡng, API
và tính năng đã tắt. Không ghi Firebase thật hay tác động board thật.
Bộ C++ trong firmware/tests kiểm tra RFID, cửa, khóa, môi trường, mute và bộ đếm
thời gian tràn. Typecheck chạy cấu hình JavaScript hiện có, chưa phải TypeScript nghiêm ngặt.
