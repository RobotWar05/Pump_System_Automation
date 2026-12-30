// Lõi logic trạm bơm: chế độ, chu kỳ Auto, Manual, van hồi, bảo vệ.
// Thuần C++, không gọi phần cứng. Mỗi vòng lặp: nạp DauVao, gọi capNhat(), đọc DauRa.
#pragma once
#include <stdint.h>

namespace tram {

enum class CheDo : uint8_t { Manual, Auto };
enum class Quyen : uint8_t { TaiCho, TuXa };
enum class Nguon : uint8_t { BangDieuKhien, Web };
enum class Den : uint8_t { Tat, SangLien, NhayCham, NhayNhanh, LuanPhien };
enum class Muc : uint8_t { Thap, TrungBinh, Cao };

// Danh sách sự cố, đánh số theo bảng sự cố của đặc tả.
enum SuCo : uint8_t {
  SC_PHAO_CAO_A = 0,  // #3
  SC_QUA_TAI,         // #4
  SC_BOM1_HONG,       // #6
  SC_BOM2_HONG,       // #6
  SC_HAI_BOM_HONG,    // #7
  SC_KHONG_NUOC_RA,   // #8
  SC_B_DAY,           // #9
  SC_A_CAO_B_DAY,     // #10
  SC_LOI_CAM_BIEN,    // #11
  SC_MAT_NANO,        // #12
  SC_QUA_DONG,        // #13
  SC_DUNG_KHAN,       // #14
  SC_LOI_DO_DONG,     // #16
  SC_LOI_CHUNG,       // #17
  SC_VAN_XA_B,        // #18
  SC_VAN_KHONG_KIN,   // #19
  SO_SU_CO
};

// Lệnh từ bảng điều khiển hoặc web. Mỗi trường là một lần bấm trong vòng này.
struct Lenh {
  bool doiCheDo = false;
  bool startStop = false;  // Bảng điều khiển: một nút.
  bool start = false;      // Web: nút riêng.
  bool dung = false;       // Web: nút riêng, luôn có hiệu lực.
  bool chonBom[2] = {false, false};
  bool xacNhan = false;
  bool doiQuyen = false;   // Giữ nút 5 s, trên bảng hoặc trên web.
  int8_t datBom[2] = {-1, -1};  // Web, Manual: 1 chạy, 0 dừng, -1 không đổi.
  int8_t datVan = -1;           // Web, Manual: 1 mở, 0 đóng, -1 không đổi.
  int8_t datCoi = -1;           // Web: 1 cho còi kêu, 0 tắt còi. Không cần quyền.
  int16_t tocDo[2] = {-1, -1};  // Núm hoặc thanh kéo, 0–255; -1 là không đổi.
};

struct DauVao {
  uint32_t ms = 0;
  float mucA = 0, mucB = 0;   // cm, chưa lọc
  bool mucAHopLe = true, mucBHopLe = true;
  bool mucAMoi = true;         // Vòng này có số đo mới của bể A. Hai đầu dò phát lệch nhau nên số mới cách vòng
  bool phaoThapA = false, phaoCaoA = false, phaoDayB = false;  // true = đang báo
  float luuLuongVao = 0, luuLuongRa = 0;  // L/phút (FT-101, FT-102)
  float dong[2] = {0, 0};      // A, từng bơm
  float dongTong = 0;          // A
  bool dungKhan = false;       // HS-001 đang ấn hoặc đã chốt
  bool nanoKetNoi = true;
  bool coNano = true;          // false: chạy không dây, bật máy lên đã không có Nano
  bool webKetNoi = true;       // Có trang web đang mở và còn đọc trạng thái
  Lenh bang, web;
};

struct DauRa {
  uint8_t pwm[2] = {0, 0};
  bool van = false;
  bool coi = false;
  Den denXanh = Den::Tat, denVang = Den::Tat, denDo = Den::Tat;
  const char *thongBao = "";  // Lý do từ chối hoặc gợi ý, hiện trên OLED và web
};

struct ThamSo {
  float mucDung = 5, mucTatHoTro = 12, mucBatDau = 15, mucToiDa = 18, mucMoLaiVan = 18;
  uint8_t pwmMin = 100, pwmGiua = 150, pwmMax = 255;
  uint32_t choBatDauMs = 15000, choHoTroMs = 5000, choKetThucMs = 5000;
  uint32_t quaTaiAutoMs = 15000, quaTaiManualMs = 5000;
  uint32_t doiBomMs = 2UL * 3600UL * 1000UL, chongBomMs = 3000;
  uint32_t locPhaoMs = 1500, giuBHaMs = 5000;
  uint32_t boQuaKhoiDongMs = 3000, khongDongMs = 5000, chayKhoMs = 10000, khongNuocHaiBomMs = 10000;
  uint32_t vanKhongKinMs = 3000;
  float dongCo = 0.15f, dongQuaTai = 1.5f, nuocCo = 0.3f;  // A, A, L/phút
  uint8_t tangToiDaMoiGiay = 20;
  uint8_t tiLeMoVan = 100;  // % thời gian mở trong chu kỳ tạo tải
  uint32_t chuKyTaoTaiMs = 10000;
  uint32_t chuKyTaiMs() const { return chuKyTaoTaiMs; }
};

class TramBom {
 public:
  explicit TramBom(const ThamSo &ts = ThamSo()) : ts_(ts) {}
  void capNhat(const DauVao &in, DauRa &out);
  void datThamSo(const ThamSo &ts) { ts_ = ts; }

  // Trạng thái để hiển thị.
  CheDo cheDo() const { return cheDo_; }
  Quyen quyen() const { return quyen_; }
  bool dangChay() const { return chay_; }
  bool coDay() const { return coNano_; }
  bool daChon(int b) const { return chon_[b]; }
  bool biKhoa(int b) const { return khoa_[b] && cheDo_ == CheDo::Auto; }  // Manual không khóa bơm
  bool coiTay() const { return coiTay_; }  // Còi đang kêu do bấm nút trên web
  bool dangChan(SuCo s) const;  // Sự cố này đang không cho bơm chạy ở chế độ hiện tại
  int bomChinh() const { return chinh_; }
  float mucALoc() const { return mucA_; }
  bool suCo(SuCo s) const { return sc_[s].dang; }
  bool chuaXacNhan(SuCo s) const { return sc_[s].chuaXN; }
  static Muc mucCua(SuCo s);
  static const char *tenSuCo(SuCo s);

 private:
  struct TrangThaiSuCo { bool dang = false, chuaXN = false, im = false; };  // im: đã bấm tắt còi, chưa xác nhận
  struct BoDem {  // Đếm thời gian một điều kiện đúng liên tục.
    uint32_t tu = 0; bool on = false;
    bool du(bool dk, uint32_t now, uint32_t ms) {
      if (!dk) { on = false; return false; }
      if (!on) { on = true; tu = now; }
      return now - tu >= ms;
    }
  };

  void locMuc(const DauVao &in);
  void xuLyLenh(const DauVao &in, const Lenh &l, Nguon n);
  void batDauChay();
  void lenhBom(int b, bool chay);
  void lenhVan(bool mo);
  bool choPhepManual();
  bool manual() const { return cheDo_ == CheDo::Manual; }
  void catBom();
  void dungHet(bool doiCheDo);
  void kiemBaoVe(const DauVao &in);
  void kiemBom(const DauVao &in);
  void chayAuto(const DauVao &in);
  void chayManual();
  void dieuKhienVan(const DauVao &in);
  void bao(SuCo s);
  static bool chanManual(SuCo s);
  static bool chanAuto(SuCo s);
  bool dangLoiDungHe() const;
  void het(SuCo s) { sc_[s].dang = false; }
  void xacNhan(const DauVao &in);
  bool coSuCoChuaXN() const;
  uint8_t tocDoTheoMuc(float muc) const;
  uint8_t doc(uint8_t hienTai, uint8_t muon, uint32_t dtMs, bool khoiDong) const;
  void tinhDen(DauRa &out) const;

  ThamSo ts_;
  uint32_t now_ = 0, truoc_ = 0;
  CheDo cheDo_ = CheDo::Manual;
  Quyen quyen_ = Quyen::TaiCho;
  bool coNano_ = true;
  bool chay_ = false;
  bool chon_[2] = {false, false};  // Manual: bơm đang được lệnh chạy
  bool lenhVan_ = false;           // Manual: van đang được lệnh mở
  bool coiTay_ = false;            // Còi kêu do bấm nút trên web
  bool khoa_[2] = {false, false};
  uint8_t loiBom_[2] = {0, 0};  // 1: không dòng, không nước; 2: có dòng, không nước
  uint8_t tocDoManual_[2] = {0, 0};
  uint8_t muon_[2] = {0, 0};    // tốc độ mong muốn
  float pwm_[2] = {0, 0};       // tốc độ đang xuất (đã giới hạn dốc)
  uint32_t batLuc_[2] = {0, 0};
  int chinh_ = 0;
  bool chuKy_ = false, hoTro_ = false;
  uint32_t gioChinhMs_ = 0, chongDen_ = 0;
  int bomCu_ = -1;
  bool quaTai_ = false, vanDongVaoPhaoCao_ = false;
  bool xaB_ = false, giuXaB_ = false;
  bool van_ = false;
  uint32_t lanPhaoCao_[3] = {0, 0, 0};
  bool phaoCaoTruoc_ = false, phaoBTruoc_ = false;
  uint32_t vanDongLuc_ = 0, tangTocDen_ = 0;
  const char *thongBao_ = "";
  float mau_[5] = {0}; uint8_t soMau_ = 0, viTri_ = 0;
  float mucA_ = 0; bool coMuc_ = false;
  uint32_t lanMuc_ = 0;
  uint8_t jsnLoi_ = 0;
  TrangThaiSuCo sc_[SO_SU_CO];
  BoDem dBatDau_, dHoTro_, dKetThuc_, dQuaTai_, dQuaTaiManual_, dHaiBomKhongNuoc_;
  BoDem dPhao_[3], dBHa_, dVanKhongKin_, dLech_, dQuaDong_, dLoi_[2][3], dNanoOn_, dJsnOn_;
  bool phao_[3] = {false, false, false};
};

}  // namespace tram
