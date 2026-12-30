# Web và API

## Ba trang

| Trang | Dùng để |
|---|---|
| Sơ đồ điều khiển | Xem trạng thái, bấm chạy, dừng, xác nhận |
| Biểu đồ & Bảng số liệu | Nhật ký, bảng số, đồ thị, xuất CSV |
| Cài đặt & Hiệu chuẩn | Mức nước, thời gian, phao, ngưỡng dòng, kết nối |

![Biểu đồ và bảng số liệu](anh/web_2_bieu_do.png)

![Cài đặt và hiệu chuẩn](anh/web_3_cai_dat.png)

Ảnh chụp khi web nối với bo giả lập.

## API

| Lệnh | Việc |
|---|---|
| `GET /api/trang_thai` | Toàn bộ trạng thái, dạng JSON |
| `POST /api/lenh?l=<lệnh>` | Gửi lệnh, kèm `toc1`, `toc2` (0 đến 255) nếu đổi tốc độ |
| `GET /api/cai_dat` | Thông số đang dùng và số gốc |
| `POST /api/cai_dat?<tên>=<số>` | Sửa thông số, chỉ nhận khi bơm dừng |
| `GET /api/wifi`, `POST /api/wifi` | Danh sách mạng, đổi mạng |

Các lệnh: `start`, `dung`, `che_do`, `chon1`, `chon2`, `bom1_chay`, `bom1_dung`, `bom2_chay`, `bom2_dung`, `van_mo`, `van_dong`, `xac_nhan`, `doi_quyen`, `coi_keu`, `coi_tat`.

API không có đăng nhập. Ai vào được cùng Wi-Fi là gửi lệnh được, nên đừng mở cổng ra Internet.

## Sửa giao diện

Sửa trong `web/`, rồi đóng gói lại từ thư mục gốc:

```
pip install littlefs-python
npm install esbuild
python3 web/nap_vao_esp32/dong_goi.py web node_modules/.bin/esbuild web/nap_vao_esp32
```

Kiểm thử web với bo giả lập (cần `g++`, Node.js, Playwright), chạy trong `web/kiem_thu`:

```
g++ -std=c++17 -I../../firmware/esp32_tram_bom bo.cpp ../../firmware/esp32_tram_bom/logic_tram_bom.cpp -o bo
BO=./bo node test.js ../nap_vao_esp32/data 8123 tay
```

Từ cuối là bài thử: `tay`, `cai`, `kd`, `pc`, `dt`.

## Ghi lên Google Sheet

1. Tạo Google Sheet, mở **Tiện ích mở rộng → Apps Script**, dán [Ma.gs](../google-sheet/Ma.gs).
2. Chạy hàm `caiDat` một lần để tạo bảng.
3. **Triển khai → Ứng dụng web**, quyền truy cập: bất kỳ ai. Chép link `/exec`.
4. Dán link vào biến `LINK` trong [gui_tu_web.js](../google-sheet/gui_tu_web.js), rồi dán cả đoạn vào Console của trang web trạm.

Cứ 10 giây ghi một dòng, đóng tab thì ngừng ghi. Máy tính và ESP32 phải cùng Wi-Fi có Internet. Link `/exec` cho phép ghi vào bảng, đừng chia sẻ.
