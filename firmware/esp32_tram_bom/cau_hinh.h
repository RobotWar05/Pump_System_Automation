#pragma once
#include <stdint.h>

// Mật khẩu Wi-Fi của trạm đặt trong mat_khau_rieng.h, file này không đưa lên Git. Mẫu: mat_khau_rieng.h.mau
#if __has_include("mat_khau_rieng.h")
#include "mat_khau_rieng.h"
#endif
#ifndef MAT_KHAU_TRAM
#define MAT_KHAU_TRAM "doimatkhau"
#endif

// Chân ESP32-S3
constexpr int CHAN_TRIG_A = 4, CHAN_ECHO_A = 5;
constexpr int CHAN_TRIG_B = 6, CHAN_ECHO_B = 7;
constexpr int CHAN_FT101 = 8, CHAN_FT102 = 9;
constexpr int CHAN_PHAO_THAP_A = 10, CHAN_PHAO_CAO_A = 11, CHAN_PHAO_DAY_B = 12;
constexpr int CHAN_HS001 = 13;
constexpr int CHAN_SDA = 14, CHAN_SCL = 21;
constexpr int CHAN_ENA = 15, CHAN_ENB = 16;
constexpr int CHAN_RELAY_VAN = 17, CHAN_COI = 18;
constexpr int CHAN_RX_NANO = 1, CHAN_TX_NANO = 2;
constexpr int CHAN_BOOT = 0;  // Nút BOOT trên bo, chỉ giữ sau khi bo đã chạy

constexpr bool RELAY_KICH_CAO = true;
constexpr bool PHAO_DONG_LA_BAO = true;  // Tiếp điểm phao đóng (chân về GND) là đang báo, đảo từng phao được trên web

// Bể và cảm biến
constexpr float CAO_DAU_DO_A_CM = 50, CAO_DAU_DO_B_CM = 50;  // Từ đáy bể tới mặt đầu dò JSN, số ban đầu, sửa được trên web
constexpr float XUNG_MOI_LIT = 5880;                         // YF-S401
constexpr uint8_t DIA_CHI_INA3221 = 0x40;
constexpr float DIEN_TRO_DO_OHM = 0.1f;

// Wi-Fi do ESP32 tự phát: dùng để chọn mạng, hoặc điều khiển khi không có mạng khác. Web ở 192.168.4.1
constexpr const char *WIFI_TEN = "TramBom-Nhom06";
constexpr const char *WIFI_MAT_KHAU = MAT_KHAU_TRAM;  // 8 đến 63 ký tự
constexpr const char *TEN_MIEN = "trambom";  // http://trambom.local

constexpr uint32_t CHO_NANO_MS = 3000;  // Sau thời gian này chưa thấy Nano là chạy không dây
constexpr uint32_t MAT_WEB_MS = 5000;   // Không dây mà web im lâu hơn thì dừng bơm
