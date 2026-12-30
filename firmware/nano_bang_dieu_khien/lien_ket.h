// Khung UART Nano <-> ESP32: A5 5A | loại | độ dài | dữ liệu | CRC-8.
#pragma once
#include <stdint.h>
#include <string.h>

namespace lienket {

constexpr uint8_t NANO_GUI = 0x11, ESP_GUI = 0x21;
constexpr uint32_t CHU_KY_MS = 100, MAT_KET_NOI_MS = 500;

// Nano -> ESP32. Mỗi nút là một bộ đếm số lần bấm, ESP32 so với lần trước nên không sót lần bấm.
struct __attribute__((packed)) NanoGui {
  uint8_t demCheDo, demStartStop, demChon1, demChon2, demXacNhan, demDoiQuyen;
  uint8_t num1, num2;
};

// ESP32 -> Nano.
struct __attribute__((packed)) EspGui {
  uint8_t cheDo, chay, quyen;      // 0/1
  uint8_t bom1, bom2;              // bit0 đã chọn, bit1 bị khóa, bit2 bơm chính
  uint8_t pwm1, pwm2, van, coi;
  uint8_t denXanh, denVang, denDo; // giá trị tram::Den
  int16_t mucA10, mucB10;          // cm x10
  char thongBao[21];
  // Thêm 30/12, nằm cuối khung: Nano bản cũ chỉ đọc phần trên nên vẫn chạy.
  uint8_t demWifi;                 // đếm ngược giữ BOOT 5..1, 0 là không đếm
  uint8_t wifi;                    // 1 ESP32 tự phát, 2 đang vào mạng, 3 đã vào mạng
  uint8_t ip[4];
};

inline uint8_t crc8(const uint8_t *p, uint8_t n) {
  uint8_t c = 0;
  while (n--) {
    c ^= *p++;
    for (uint8_t i = 0; i < 8; i++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1);
  }
  return c;
}

template <class S>
void gui(S &cong, uint8_t loai, const void *dl, uint8_t n) {
  uint8_t k[52] = {0xA5, 0x5A, loai, n};
  memcpy(k + 4, dl, n);
  k[4 + n] = crc8(k + 2, n + 2);
  cong.write(k, n + 5);
}

// Bộ nhận từng byte, trả true khi có một khung đúng.
struct BoNhan {
  uint8_t loai() const { return buf[0]; }
  const uint8_t *duLieu() const { return buf + 2; }
  uint8_t buf[50], viTri = 0, n = 0;  // buf[0] loại, buf[1] độ dài, buf[2..] dữ liệu
  bool nap(uint8_t b) {
    switch (viTri) {
      case 0: viTri = (b == 0xA5); return false;
      case 1: viTri = (b == 0x5A) ? 2 : 0; return false;
      case 2: buf[0] = b; viTri = 3; return false;
      case 3: n = b; buf[1] = b; viTri = (n <= 47) ? 4 : 0; return false;
      default:
        if (viTri - 4 < n) { buf[2 + viTri - 4] = b; viTri++; return false; }
        viTri = 0;
        return crc8(buf, n + 2) == b;
    }
  }
};

}  // namespace lienket
