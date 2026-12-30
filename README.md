# Trạm bơm thoát nước tự động

Mô hình thoát nước hầm mỏ: 2 bể, 2 bơm thay phiên, điều khiển bằng ESP32-S3, giám sát trên web.
Đồ án Tự động hóa quá trình sản xuất, Nhóm 06.

![Màn hình điều khiển](docs/anh/web_1_so_do.png)

## Hệ thống làm gì

- **Bơm tự động theo mức nước.** Bể A dâng thì bơm chạy, dâng tiếp thì tăng tốc và gọi thêm bơm 2, cạn thì dừng.
- **Hai bơm thay phiên** sau mỗi 2 giờ chạy. Bơm đang chạy bị hỏng thì bơm kia vào thay.
- **Bảo vệ:** tràn bể, quá dòng, bơm không ra nước, hỏng cảm biến, mất liên lạc, dừng khẩn.
- **Điều khiển ở hai nơi:** bảng nút tại chỗ hoặc web trên điện thoại, máy tính. Mỗi lúc chỉ một nơi có quyền.
- **Web chạy ngay trên ESP32,** không cần Internet: sơ đồ, biểu đồ, nhật ký, xuất CSV, chỉnh thông số.

## Sơ đồ công nghệ

![Sơ đồ công nghệ](docs/anh/so_do_cong_nghe.png)

Bơm P-101, P-102 đẩy nước từ bể A lên bể B. Van XV-101 cho nước chảy về A, tạo tải để bơm có việc làm.

```mermaid
flowchart LR
  CB[Siêu âm, phao, lưu lượng, dòng điện] --> ESP[ESP32-S3<br/>logic + web]
  NUT[Nút dừng khẩn] --> ESP
  NANO[Arduino Nano<br/>5 nút, 2 núm, 3 đèn, OLED] <-->|UART| ESP
  WEB[Web<br/>điện thoại, máy tính] <-->|Wi-Fi| ESP
  ESP --> L298[L298N] --> BOM[2 bơm]
  ESP --> RL[Relay] --> VAN[Van hồi]
  ESP --> COI[Còi]
```

<img src="docs/anh/mach_dieu_khien.jpg" alt="Mạch điều khiển" width="420">

## Trong repo có gì

| Thư mục | Nội dung |
|---|---|
| [firmware/esp32_tram_bom](firmware/esp32_tram_bom) | Chương trình chính cho ESP32-S3 |
| [firmware/nano_bang_dieu_khien](firmware/nano_bang_dieu_khien) | Bảng nút, đèn, OLED trên Arduino Nano |
| [firmware/kiem_thu](firmware/kiem_thu) | Kiểm thử logic trên máy tính, không cần bo |
| [web](web) | Giao diện web và file nạp vào ESP32 |
| [google-sheet](google-sheet) | Ghi số liệu lên Google Sheet |
| [docs](docs) | Tài liệu |

| Muốn biết | Đọc |
|---|---|
| Khi nào bơm chạy, dừng, báo lỗi | [Logic hoạt động](docs/logic-hoat-dong.md) |
| Dây nào vào chân nào | [Đấu dây](docs/dau-day.md) |
| Nạp chương trình và chạy | [Nạp và chạy](docs/nap-va-chay.md) |
| Web, API, Google Sheet | [Web và API](docs/web-va-api.md) |

Báo cáo Word, slide, bản vẽ và PDF: [Google Drive của nhóm](https://drive.google.com/drive/folders/1gFA9mms5xgJQul_SRgqOVFZQEuf-MOFq).

## Xem thử không cần mạch

- **Web:** tải repo về, mở `web/index.html`, chọn **Mô phỏng**.
- **Logic:** chạy `firmware/kiem_thu/chay.sh` (cần `g++`).

## Phiên bản

| Phần | Bản trong repo | Đã kiểm |
|---|---|---|
| ESP32 | 30/12f | Biên dịch, kiểm thử giả lập. Bản chạy trên mạch là 30/12e |
| Nano | 30/12b | Đang chạy trên mạch |
| Web | v1.1.0-test.13 | Kiểm thử với bo giả lập. Bản chạy trên mạch là test.12 |
