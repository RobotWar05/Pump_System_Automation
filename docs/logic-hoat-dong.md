# Logic hoạt động

Mô tả theo mã nguồn bản 30/12f, file [logic_tram_bom.cpp](../firmware/esp32_tram_bom/logic_tram_bom.cpp).
Số có dấu * chỉnh được trên web, trang **Cài đặt & Hiệu chuẩn**.

## 1. Chế độ AUTO

```mermaid
flowchart TD
  S([Bấm Chạy]) --> C[Mở van hồi, chờ nước]
  C --> D{A ≥ 15 cm liền 15 giây<br/>hoặc A ≥ 18 cm<br/>hoặc phao cao A báo?}
  D -- Chưa --> C
  D -- Rồi --> E[Chạy bơm chính, tốc độ theo mức A]
  E --> F{A ≥ 18 cm liền 5 giây<br/>hoặc phao cao A báo?}
  F -- Có --> G[Chạy thêm bơm thứ hai]
  F -- Không --> H
  G --> G2{A ≤ 12 cm?}
  G2 -- Chưa --> H
  G2 -- Rồi --> G3[Tắt bơm thứ hai] --> H
  H{A ≤ 5 cm hoặc phao cạn A<br/>liền 5 giây?}
  H -- Chưa --> E
  H -- Rồi --> K[Dừng bơm] --> C
```

| Mốc bể A | Giá trị | Việc xảy ra |
|---|---|---|
| Dừng bơm | 5 cm* | Giữ 5 giây* thì dừng |
| Tắt bơm thứ hai | 12 cm* | |
| Bắt đầu bơm | 15 cm* | Giữ 15 giây* thì chạy |
| Thêm bơm thứ hai | 18 cm* | Giữ 5 giây |
| Phao cao A | 20 cm | Chạy cả hai bơm mức 255, đóng van hồi |

**Tốc độ bơm** (PWM 0 đến 255) nội suy theo mức A: 5 cm là 100, 12 cm là 150, từ 18 cm là 255.

**Thay phiên:** bơm chính chạy đủ 2 giờ* thì đổi. Hai bơm chạy chồng 3 giây cho nước không đứt.

**Van hồi** mở trong lúc hệ thống chạy. Phao cao A báo thì đóng, mở lại khi A xuống 18 cm (15 cm nếu vừa quá tải).

## 2. Chế độ MANUAL

Dùng để thử từng thiết bị.

- Bấm bơm nào bơm đó chạy, bấm lại thì dừng. Tốc độ theo núm hoặc thanh kéo, dưới 100 thì bơm không chạy.
- Van mở, đóng riêng, bấm trên web.
- Bốn sự cố chặn bơm: dừng khẩn, quá dòng, bể B đầy, mất Nano. Sự cố khác chỉ báo và kêu còi.
- Bị cắt vì sự cố thì không tự chạy lại, phải bấm lại.

## 3. Quyền điều khiển

- Bật máy: MANUAL, bơm dừng, quyền ở bảng tại chỗ. Sau 3 giây không thấy Nano thì quyền ở web.
- Đổi quyền: giữ nút ACK trên bảng, hoặc nút quyền trên web, đủ 5 giây.
- **Dừng** và **tắt còi** dùng được ở cả hai nơi, không cần quyền.
- Web giữ quyền ở MANUAL, hoặc chạy không có Nano: web im 5 giây thì dừng hết.

## 4. Sự cố và bảo vệ

| Sự cố | Điều kiện | AUTO | MANUAL | Mức |
|---|---|---|---|---|
| Dừng khẩn | Bấm HS-001 | Dừng bơm, đóng van | Như AUTO | Cao |
| Quá dòng | Dòng tổng trên 1,5 A*, 2 lần đo liền | Dừng bơm, đóng van | Như AUTO | Cao |
| Bể B đầy | Phao đầy B | Dừng bơm, mở van xả B về A | Như AUTO | Cao |
| A cao và B đầy | Hai phao cùng báo | Dừng bơm, đóng van | Như AUTO | Cao |
| Mất Nano | Không có khung tin 0,5 giây | Dừng bơm, đóng van | Như AUTO | Cao |
| Lỗi cảm biến mức | 5 lần đo hỏng liền, hoặc lệch với phao 10 giây | Dừng bơm | Chỉ báo | Cao |
| Bơm hỏng | Chạy một mình, không dòng và không nước 5 giây, hoặc có dòng mà không nước 10 giây* | Khóa bơm, bơm kia vào thay | Chỉ báo | Cao |
| Lỗi phần dùng chung | Bơm vào thay cũng lỗi y hệt | Dừng, nhắc kiểm FT-102 và nguồn 12 V | Không xét | Cao |
| Hai bơm hỏng | Cả hai bơm bị khóa | Dừng | Không xét | Cao |
| Không có nước ra | Hai bơm cùng chạy, 10 giây* không nước | Dừng | Chỉ báo | Cao |
| Quá tải | Phao cao A báo 3 lần trong 10 phút, hoặc báo lâu khi bơm đã hết sức (AUTO 15 giây, MANUAL 5 giây) | Bơm vẫn chạy, đóng van | Chỉ báo | Cao |
| Phao cao A | Mức A tới 20 cm | Hai bơm mức 255, đóng van | Đóng van | Trung bình |
| Van mở xả B | Bấm Dừng khi B đang đầy | Van tự đóng khi B hạ 5 giây | Như AUTO, đóng tay được | Trung bình |
| Van hồi không kín | Van đã đóng mà vẫn có nước hồi | Chỉ báo | Chỉ báo | Trung bình |
| Lỗi đo dòng | Có nước mà không thấy dòng 5 giây | Chỉ báo | Chỉ báo | Trung bình |

Sự cố mức cao thì còi kêu tới khi bấm **Xác nhận**.

**Xóa sự cố:** bơm đã dừng, đang có quyền, lỗi đã hết, rồi bấm Xác nhận. AUTO chỉ chạy lại sau khi xác nhận xong.

**Canh gác:** một tác vụ riêng kiểm mỗi 10 ms. Vòng điều khiển đứng quá 2 giây, hoặc đang đứng mà bấm dừng khẩn, thì tác vụ này tự tắt bơm và van.

## 5. Đèn trên bảng

| Đèn | Sáng liền | Nháy chậm | Nháy nhanh |
|---|---|---|---|
| Xanh | AUTO đang chạy | AUTO đang dừng | |
| Vàng | MANUAL đang chạy | MANUAL đang dừng | |
| Đỏ | Sự cố mức cao, đã xác nhận, chưa hết | Sự cố trung bình | Sự cố mức cao chưa xác nhận |

Xanh và vàng nháy luân phiên: đã dừng, van còn mở để xả bể B.
