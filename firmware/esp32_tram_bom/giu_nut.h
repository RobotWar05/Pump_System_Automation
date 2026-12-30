// Giữ nút 5 giây có đếm ngược 5-4-3-2-1. Dùng chung cho nút BOOT (ESP32) và nút ACK (Nano).
#pragma once
#include <stdint.h>

namespace giunut {

constexpr uint32_t GIU_MS = 5000, NGAN_MS = 1000, HIEN_SAU_MS = 300;
enum KetQua : uint8_t { KHONG, BAM_NGAN, HUY, DU };  // Nhả trước 1 s; nhả giữa chừng; giữ đủ 5 s

struct GiuNut {
  bool daTha = false, an = false, xong = false;  // Nút đang ấn sẵn lúc bật máy thì bỏ qua tới khi nhả
  uint32_t tu = 0;

  KetQua capNhat(bool dangAn, uint32_t now) {
    if (!dangAn) {
      daTha = true;
      if (!an) return KHONG;
      an = false;
      if (xong) return KHONG;
      return now - tu < NGAN_MS ? BAM_NGAN : HUY;
    }
    if (!daTha) return KHONG;
    if (!an) { an = true; xong = false; tu = now; }
    if (xong || now - tu < GIU_MS) return KHONG;
    xong = true;
    return DU;
  }

  // Số đang đếm 5..1, 0 là không đếm.
  uint8_t dem(uint32_t now) const {
    if (!an || xong || now - tu < HIEN_SAU_MS || now - tu >= GIU_MS) return 0;
    return (uint8_t)(5 - (now - tu) / 1000);
  }
};

}  // namespace giunut
