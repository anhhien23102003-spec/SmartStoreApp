# Nạp UNO — Quầy ăn thông minh

## Phần cứng xác nhận từ video

Có Arduino UNO, DHT11 ba chân trên module, SG90, RC522 kèm thẻ, LCD1602 không thấy
mạch I2C phía sau, LED, dây và breadboard. Buzzer là tùy chọn: nếu chưa có,
bỏ chân D5; LED và dashboard vẫn cảnh báo.
Chưa thấy PIR/ESP32; không dùng hai linh kiện này trong firmware hiện tại.

## Bảng chân

| Thiết bị | Chân thiết bị | UNO |
|---|---|---|
| DHT11 | DATA / S | D2 |
| Servo SG90 | Signal, thường dây cam/vàng | D3 |
| LED đèn quầy | Anode qua điện trở 220–330Ω | D4 |
| Buzzer thụ động nhỏ | + | D5 |
| LED cảnh báo | Anode qua điện trở 220–330Ω | D6 |
| Nút nhấn | Một chân | D7; chân còn lại GND |
| Module khí gas / khói (tùy chọn) | DO, mức LOW khi vượt ngưỡng | D8 |
| RC522 | RST | D9 qua chuyển mức 5V → 3,3V |
| RC522 | SDA / SS | D10 qua chuyển mức 5V → 3,3V |
| RC522 | MOSI | D11 qua chuyển mức 5V → 3,3V |
| RC522 | MISO | D12 |
| RC522 | SCK | D13 qua chuyển mức 5V → 3,3V |
| RC522 | 3.3V, GND | 3.3V, GND; IRQ bỏ trống |
| LCD1602 | RS (4), E (6) | A0, A1 |
| LCD1602 | D4 (11), D5 (12), D6 (13), D7 (14) | A2, A3, A4, A5 |

D0/D1 để dành cho USB serial, không đấu thiết bị vào hai chân đó.

DHT11 module dùng VCC 5V và GND; đọc ký hiệu trên module để xác định thứ tự chân.
Servo dùng nguồn 5V phù hợp, không lấy nguồn từ chân tín hiệu hoặc 3.3V; dùng
chung GND với UNO. Nếu servo làm board reset, dùng nguồn 5V riêng và nối chung GND.
Cực âm LED và buzzer nối GND.

LCD: VSS (1) và RW (5) xuống GND, VDD (2) lên 5V. V0 (3) nối chân giữa biến trở
10kΩ, hai chân ngoài biến trở nối 5V/GND để chỉnh tương phản. D0–D3 bỏ trống.
Đèn nền A (15) qua điện trở phù hợp lên 5V, K (16) xuống GND.
LCD là tùy chọn: không nối LCD thì các chức năng còn lại vẫn chạy.

Nếu chưa có nút rời, có thể dùng một phím trên bảng nút 4×4: chỉ nối R1 với D7
và C1 với GND, nhấn phím giao R1/C1; các dây khác để trống.

### Mức điện áp RC522

RC522 dùng nguồn 3.3V. Các đường UNO → RC522 cần chuyển mức tín hiệu vì UNO
phát mức 5V. Có thể dùng bộ chuyển mức phù hợp SPI, hoặc mỗi đường dùng bộ chia
điện trở: UNO → 1kΩ → nút tín hiệu RC522; từ nút đó qua 2kΩ xuống GND.
Cần bốn bộ chia cho SS, SCK, MOSI, RST. Kiểm tra giá trị điện trở thực tế trong kit.

Tham khảo [datasheet NXP](https://www.nxp.com/docs/en/data-sheet/MFRC522.pdf)
và [sơ đồ chân thư viện MFRC522](https://github.com/miguelbalboa/rfid#pin-layout).
So UID thẻ chỉ phục vụ mô hình môn học, không thay khóa an ninh thực tế.

## Nạp bằng Arduino IDE

1. Mở trực tiếp **SmartStoreUno/SmartStoreUno.ino**. File StoreLogic.h đã nằm cùng thư mục.
2. Cài thư viện trong libraries.txt: DHT sensor library (Adafruit), Adafruit Unified Sensor,
   Servo, LiquidCrystal, MFRC522.
3. Chọn board **Arduino Uno** và đúng cổng COM.
4. Verify rồi Upload.
5. Đóng Serial Monitor trước khi chạy backend vì chỉ một chương trình được mở COM.

Firmware đã được biên dịch với board arduino:avr:uno. Chưa thay thế bước thử dây,
nguồn, hướng servo và cảm biến trên board thật.

## Đăng ký thẻ

Giữ nút D7 trong 3 giây rồi thả. Trong 10 giây tiếp theo, quét thẻ muốn lưu.
Firmware lưu UID vào EEPROM, chỉ lưu một thẻ; đăng ký lại sẽ thay thẻ trước.
Đăng ký chỉ lưu thẻ, không tự mở cửa. Nhấc thẻ ra rồi quét lại để thử.

Nhấn nhanh nút khi đang cảnh báo để tắt còi. LED cảnh báo tắt cùng còi; dashboard vẫn báo sự cố.

## Quy tắc cửa và cảnh báo

- Chế độ thẻ: thẻ đã lưu mở cửa 4 giây rồi đóng.
- Thủ công: app/web điều khiển mở/đóng. Quét thẻ không đổi cửa trong chế độ này.
- Khóa từ xa: cửa luôn đóng; không cho mở bằng thẻ hoặc lệnh mở.
- Cảnh báo từ chối được giữ đến khi quét thẻ hợp lệ lúc mở khóa; nếu bật khóa
  trước đó thì bỏ khóa cũng kết thúc cảnh báo.
- Cảnh báo môi trường chờ vượt ngưỡng đủ thời gian; DHT lỗi không tạo giá trị 0 giả.
- Không phát hiện người đột nhập hoặc vật cản vì chưa có PIR/cảm biến chống kẹt.

## USB protocol

115200 baud, một bản tin JSON trên mỗi dòng từ UNO:

- snapshot: sensors và controls; gửi mỗi 2 giây.
- event: HEAT_ALERT, HUMIDITY_ALERT, GAS_ALERT, CARD_DENIED.
- ack: id, ok, controls; chỉ gửi sau khi kiểm tra và áp dụng lệnh hợp lệ.

Backend gửi một dòng tối đa 63 byte để vừa bộ đệm nhận của UNO:

~~~text
SET 12 L=1
SET 13 T=35 N=40 X=75 D=5
~~~

A=autoMode, S=securityMode (khóa), L=lightOn, O=doorOpen,
E=alertsEnabled, M=muteAlarm, G=gasEnabled, T=tempThreshold, N=humidityMin,
X=humidityMax, D=alertDelaySec. Boolean dùng 0/1. Backend chỉ gửi một lệnh tại một
thời điểm và chờ ACK; lệnh mất kết nối không được xếp hàng phát lại.

## Cảm biến khí gas / khói tùy chọn

Bản này chuẩn bị cho **module MQ có VCC, GND, DO**, DO xuống LOW khi vượt
ngưỡng. Chưa xác nhận loại cảm biến thực tế; kiểm tra tên module, điện áp và
chiều tín hiệu DO trước khi đấu. Không đấu cảm biến MQ rời 6 chân theo bảng module.

- DO → D8; GND → GND chung với UNO. AO để trống, không chiếm các chân LCD A0–A5.
- Với **module MQ-2 5V đã xác nhận**, VCC lấy từ nguồn 5V ổn định đủ dòng.
  Heater có thể tiêu thụ tới 950mW (~190mA); cần tính cả tải servo và UNO.
  Khi dùng nguồn riêng, nối chung cực âm; không nối +5V nguồn riêng với đường
  +5V UNO đang được USB cấp nguồn.
- Nếu module báo động ở mức HIGH, đổi GAS_ACTIVE_LOW thành false rồi nạp lại.
- Giám sát mặc định **tắt sau mỗi lần reset**. Nạp bản mới rồi bật trên app/web.
  Firmware cũ vẫn chạy cửa, đèn, DHT; riêng nút gas sẽ khóa và yêu cầu nạp bản mới.
- Mỗi lần bật chờ 60 giây để chặn cảnh báo lúc khởi động. Đây chỉ là khoảng chờ
  cho mô hình, **không phải hiệu chuẩn hoặc bảo đảm cảm biến đã ổn định**.
  MQ-2 của Winsen yêu cầu tiền nung ít nhất 48 giờ trong điều kiện thử chuẩn;
  tuân theo tài liệu đúng cảm biến trước khi chỉnh độ nhạy.
- Sau khoảng chờ, DO phải LOW liên tục 1 giây mới báo GAS_ALERT: còi D5,
  LED D6, LCD và app/web. Hoạt động độc lập với công tắc nhiệt độ/độ ẩm.
  Tắt còi giữ nguyên cảnh báo; hết tín hiệu sẽ xóa cảnh báo và sự cố mới sẽ kêu lại.
- Ngưỡng chỉnh bằng biến trở trên module, không hiển thị ppm hay % gas.
  DO không phát hiện được cảm biến mất nguồn/tuột dây: mức HIGH chỉ có nghĩa
  không nhận tín hiệu vượt ngưỡng, không xác nhận không khí an toàn.

Đây là mô hình môn học, không dùng thay thiết bị báo rò gas được chứng nhận.
Không xả gas để thử. Để kiểm tra đường cảnh báo **không dùng gas**: tắt nguồn,
tháo DO cảm biến khỏi D8, nối D8 qua điện trở 1kΩ xuống GND; bật nguồn và bật
giám sát, chờ 60 giây + 1 giây rồi kiểm tra còi/LED/app và tắt tiếng. Tắt nguồn,
tháo dây giả lập, bật lại và bật giám sát: sau khoảng chờ không có cảnh báo mới.
Phép thử này chỉ kiểm tra code và đường tín hiệu, không kiểm tra độ nhạy cảm biến.

Nguồn: [Winsen MQ-2](https://www.winsen-sensor.com/product/mq-2.html).

## Kiểm tra logic trên máy tính

~~~powershell
g++ -std=c++11 tests/store_logic_test.cpp -o store_logic_test.exe
.\store_logic_test.exe
~~~
