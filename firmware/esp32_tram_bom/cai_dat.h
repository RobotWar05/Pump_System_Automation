// Thông số chỉnh được trên web, lưu trong ESP32 (NVS), mất điện không mất.
// Thuần C++, không gọi phần cứng.
#pragma once
#include <math.h>
#include "cau_hinh.h"
#include "logic_tram_bom.h"

namespace caidat {

constexpr float VUNG_MU_CM = 20;  // JSN-SR04T: vật gần hơn mức này đo không đúng

struct CaiDat {
  float cao[2] = {CAO_DAU_DO_A_CM, CAO_DAU_DO_B_CM};  // Đầu dò cách đáy bể, cm
  float mucBatDau = 15, mucThem = 18, mucBot = 12, mucDung = 5;  // cm
  float choBatDau = 15, choDung = 5, khongNuoc = 10;  // giây
  float doiBom = 2;                                   // giờ
  float quaDong = 1.5f;                               // A, INA3221 với điện trở 0,1 ôm đo tối đa 1,63 A
  uint8_t phaoDao = 0;                                // bit0 thấp A, bit1 cao A, bit2 đầy B: đảo so với PHAO_DONG_LA_BAO
};

struct Muc { const char *khoa; float CaiDat::*o; float nho, lon; };
constexpr Muc DS[] = {
    {"mucBatDau", &CaiDat::mucBatDau, 2, 19.5f}, {"mucThem", &CaiDat::mucThem, 2, 19.5f},
    {"mucBot", &CaiDat::mucBot, 2, 19.5f},       {"mucDung", &CaiDat::mucDung, 1, 19.5f},
    {"choBatDau", &CaiDat::choBatDau, 0, 120},   {"choDung", &CaiDat::choDung, 0, 60},
    {"khongNuoc", &CaiDat::khongNuoc, 5, 60},    {"doiBom", &CaiDat::doiBom, 0.1f, 24},
    {"quaDong", &CaiDat::quaDong, 0.3f, 1.6f}};

inline bool trong(float v, float nho, float lon) { return !isnan(v) && v >= nho && v <= lon; }

// Trả nullptr nếu dùng được, ngược lại là câu báo lỗi hiện trên web.
inline const char *kiem(const CaiDat &c) {
  for (const Muc &m : DS)
    if (!trong(c.*m.o, m.nho, m.lon)) return "Có số nằm ngoài khoảng cho phép.";
  for (float h : c.cao)
    if (!trong(h, 20, 150)) return "Đầu dò phải cách đáy bể 20 đến 150 cm.";
  if (!(c.mucDung + 1 <= c.mucBot && c.mucBot + 1 <= c.mucBatDau && c.mucBatDau + 1 <= c.mucThem))
    return "Các mốc phải tăng dần, cách nhau ít nhất 1 cm: dừng bơm, tắt bơm 2, bắt đầu bơm, thêm bơm 2.";
  return nullptr;
}

inline tram::ThamSo thamSo(const CaiDat &c) {
  tram::ThamSo t;
  t.mucDung = c.mucDung;
  t.mucTatHoTro = c.mucBot;
  t.mucBatDau = c.mucBatDau;
  t.mucToiDa = t.mucMoLaiVan = c.mucThem;
  t.choBatDauMs = c.choBatDau * 1000;
  t.choKetThucMs = c.choDung * 1000;
  t.chayKhoMs = t.khongNuocHaiBomMs = c.khongNuoc * 1000;
  t.doiBomMs = c.doiBom * 3600000.0f;
  t.dongQuaTai = c.quaDong;
  return t;
}

// Khoảng cách siêu âm thô, giữ 15 lần gần nhất để đặt mức 0 khi bể cạn.
struct KhoangCach {
  static constexpr int N = 15;
  float so[N] = {0};
  uint8_t dem = 0, viTri = 0;
  void nap(bool duoc, float cm) {
    so[viTri] = duoc ? cm : NAN;
    viTri = (viTri + 1) % N;
    if (dem < N) dem++;
  }
  // Trung vị các lần đo được trong 5 lần gần nhất, để số hiện trên web không nhảy.
  bool gan(float &cm, int itNhat = 1) const {
    float t[5];
    int n = 0;
    for (int k = 1; k <= 5 && k <= dem; k++) {
      float v = so[(viTri + N - k) % N];
      if (isnan(v)) continue;
      int j = n++;
      for (; j > 0 && t[j - 1] > v; j--) t[j] = t[j - 1];
      t[j] = v;
    }
    if (n < itNhat) return false;
    cm = t[n / 2];
    return true;
  }
  // Trung vị. Trả false nếu thiếu số hoặc số đang nhảy quá 1 cm.
  bool onDinh(float &cm) const {
    float t[N];
    int n = 0;
    for (int i = 0; i < dem; i++)
      if (!isnan(so[i])) {
        int j = n++;
        for (; j > 0 && t[j - 1] > so[i]; j--) t[j] = t[j - 1];
        t[j] = so[i];
      }
    if (n < 10) return false;
    cm = t[n / 2];
    return t[n - 2] - t[1] <= 1.0f;  // Bỏ một số lớn nhất và một số nhỏ nhất
  }
};

// Xung lưu lượng trung bình trong 1 giây gần nhất. Đếm từng 0,1 giây thì lệch 1 xung là số nhảy 0,1 L/phút.
struct TrungBinhXung {
  static constexpr int N = 10;
  uint32_t xung[N] = {0}, ms[N] = {0};
  uint8_t viTri = 0;
  float nap(uint32_t n, uint32_t dtMs) {  // Trả xung mỗi ms
    xung[viTri] = n;
    ms[viTri] = dtMs;
    viTri = (viTri + 1) % N;
    uint32_t tx = 0, tm = 0;
    for (int i = 0; i < N; i++) { tx += xung[i]; tm += ms[i]; }
    return tm ? (float)tx / tm : 0;
  }
};

// Số lưu lượng để xem: 5 giây gần nhất, bỏ 1/5 số cao nhất và 1/5 số thấp nhất rồi lấy trung bình.
// Xung nhiễu từng cụm lúc bơm đóng cắt bị bỏ. Logic bảo vệ không dùng số này vì chậm hơn.
struct LocHien {
  static constexpr int N = 50;
  float so[N] = {0};
  uint8_t viTri = 0;
  float nap(float v) {
    so[viTri] = v;
    viTri = (viTri + 1) % N;
    float t[N], tong = 0;
    for (int i = 0; i < N; i++) {
      int j = i;
      for (; j > 0 && t[j - 1] > so[i]; j--) t[j] = t[j - 1];
      t[j] = so[i];
    }
    for (int i = N / 5; i < N - N / 5; i++) tong += t[i];
    return tong / (N - N / 5 * 2);
  }
};

}  // namespace caidat
