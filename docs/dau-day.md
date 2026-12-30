# Đấu dây

Số chân lấy từ [cau_hinh.h](../firmware/esp32_tram_bom/cau_hinh.h) và [bang_dieu_khien.cpp](../firmware/nano_bang_dieu_khien/bang_dieu_khien.cpp).

## ESP32-S3 (N16R8)

| GPIO | Nối với | Ký hiệu |
|---|---|---|
| 4 / 5 | Siêu âm JSN-SR04T bể A: TRIG / ECHO | LT-101 |
| 6 / 7 | Siêu âm JSN-SR04T bể B: TRIG / ECHO | LT-102 |
| 8 | Lưu lượng YF-S401 đường hồi B → A | FT-101 |
| 9 | Lưu lượng YF-S401 đường bơm A → B | FT-102 |
| 10 | Phao cạn bể A | LSLL-101 |
| 11 | Phao cao bể A | LSHH-101 |
| 12 | Phao đầy bể B | LSHH-102 |
| 13 | Nút dừng khẩn, ấn là nối GND | HS-001 |
| 14 / 21 | I2C SDA / SCL tới INA3221 (địa chỉ 0x40) | |
| 15 | L298N ENA, bơm 1 | P-101 |
| 16 | L298N ENB, bơm 2 | P-102 |
| 17 | Relay van hồi, kích mức cao | XV-101 |
| 18 | Còi | YA-001 |
| 1 | Nhận từ Nano D1, qua chia áp 1 kΩ + 2 kΩ | |
| 2 | Gửi tới Nano D0 | |
| 0 | Nút BOOT có sẵn trên bo | |

- Phao và nút dừng khẩn nối giữa chân và GND, firmware bật điện trở kéo lên. Phao ngược kiểu thì bấm **Đảo** trên web.
- Firmware chỉ điều khiển ENA, ENB. IN1 đến IN4 của L298N đấu cứng theo chiều quay.
- INA3221: kênh 1 nối tiếp dây bơm 1 (IT-101), kênh 2 dây bơm 2 (IT-102), kênh 3 dây nguồn 12 V.

## Arduino Nano

| Chân | Nối với |
|---|---|
| D2 | Nút ACK: bấm là Xác nhận, giữ 5 giây là đổi quyền |
| D3 | Nút bơm 2 |
| D4 | Nút bơm 1 |
| D5 | Nút Start/Stop |
| D6 | Nút Auto/Manual |
| D8 / D9 / D13 | Đèn xanh / vàng / đỏ |
| A0 / A1 | Núm tốc độ bơm 1 / bơm 2 |
| A4 / A5 | OLED SH1106 128×64: SDA / SCL |
| D1 / D0 | UART với ESP32, 115200 |

Nút nối giữa chân và GND.

## Lưu ý

- Mọi khối phải chung GND.
- Chân ESP32-S3 chỉ chịu 3,3 V. Tín hiệu 5 V phải qua chia áp.
- Tháo dây D0, D1 khi nạp Nano.
- Ngắt 12 V trước khi nạp chương trình.
