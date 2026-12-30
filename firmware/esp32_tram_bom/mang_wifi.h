// Wi-Fi của trạm: tự phát mạng riêng để chọn Wi-Fi trên điện thoại, hoặc vào mạng đã lưu.
// Không chặn vòng điều khiển bơm.
#pragma once
#include <WebServer.h>

namespace mang {

enum Kieu : uint8_t { TU_PHAT = 1, DANG_VAO = 2, DA_VAO = 3 };

void batDau(WebServer &web);  // Gọi trong setup(), trước web.begin()
void vong();                  // Gọi mỗi vòng lặp
void xoa();                   // Xóa Wi-Fi đã lưu, phát lại mạng riêng để chọn mạng mới
Kieu kieu();
IPAddress ip();
String json();                // {"kieu":..,"ten":..,"ip":..} cho /api/trang_thai

}  // namespace mang
