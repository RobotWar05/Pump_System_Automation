# Nạp và chạy

## 1. Đặt mật khẩu Wi-Fi của trạm

Trong `firmware/esp32_tram_bom`, chép `mat_khau_rieng.h.mau` thành `mat_khau_rieng.h` rồi sửa mật khẩu (8 đến 63 ký tự).
File này nằm trong `.gitignore`, không bị đưa lên Git. Không tạo file thì mật khẩu là `doimatkhau`.

## 2. Nạp ESP32-S3

Ngắt 12 V, chỉ cắm USB. Dùng Arduino IDE với gói **esp32** của Espressif bản 3.x.

| Mục | Chọn |
|---|---|
| Board | ESP32S3 Dev Module |
| Flash Size | 16MB |
| Partition Scheme | Default 4MB with spiffs |
| USB CDC On Boot | Enabled |

Mở `firmware/esp32_tram_bom/esp32_tram_bom.ino` rồi nạp.

## 3. Nạp giao diện web

Web nằm ở vùng nhớ riêng, nạp bằng esptool:

```
esptool --chip esp32s3 -p COMx write-flash 0x290000 web/nap_vao_esp32/littlefs_web_test13.bin
```

Không dùng `erase-flash`: sẽ mất Wi-Fi và thông số đã lưu.

## 4. Nạp Nano

Cài thư viện **U8g2**, mở `firmware/nano_bang_dieu_khien/nano_bang_dieu_khien.ino` rồi nạp. Có sẵn file `.hex` cùng thư mục.

## 5. Kết nối

1. Nối điện thoại vào Wi-Fi `TramBom-Nhom06`. Trang chọn Wi-Fi tự mở.
2. Chọn Wi-Fi nhà, hoặc dùng luôn mạng của trạm.
3. Mở `http://trambom.local`, hoặc IP hiện trên OLED. Dùng mạng của trạm thì mở `http://192.168.4.1`.

Đổi Wi-Fi: giữ nút BOOT trên ESP32 đủ 5 giây lúc bo đang chạy.

## 6. Hiệu chuẩn lần đầu

Vào trang **Cài đặt & Hiệu chuẩn**, bơm phải đang dừng:

1. Đo thước từ đáy bể tới mặt đầu dò siêu âm, nhập cho từng bể. Đầu dò phải cách mặt nước trên 20 cm.
2. Để bể cạn, chỉ phao cạn bể A được báo. Phao nào ngược thì bấm **Đảo**.
3. Bấm **Lưu vào ESP32**.
4. Thử từng bơm và van ở MANUAL trước, sau đó mới chạy AUTO.

Lưu lượng lệch: hứng nước 60 giây, so với số trên web, sửa `XUNG_MOI_LIT` trong `cau_hinh.h`.

## Kiểm thử trên máy tính

```
firmware/kiem_thu/chay.sh
```

Chạy 4 bài: logic, Wi-Fi, chương trình chính với phần cứng giả, và bấm nút ngẫu nhiên. Dòng cuối mỗi bài phải là `TAT CA DAT`.
