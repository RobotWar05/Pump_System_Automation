#include "logic_tram_bom.h"
#include <initializer_list>

namespace tram {

namespace {
constexpr int THAP_A = 0, CAO_A = 1, DAY_B = 2;
inline int khac(int b) { return 1 - b; }
}  // namespace

Muc TramBom::mucCua(SuCo s) {
  switch (s) {
    case SC_PHAO_CAO_A: case SC_LOI_DO_DONG: case SC_VAN_XA_B: case SC_VAN_KHONG_KIN:
      return Muc::TrungBinh;
    default:
      return Muc::Cao;
  }
}

const char *TramBom::tenSuCo(SuCo s) {
  static const char *ten[SO_SU_CO] = {
      "Phao cao A", "Qua tai", "Bom 1 hong", "Bom 2 hong", "Hai bom hong",
      "Khong co nuoc ra", "Be B day", "A cao va B day", "Loi cam bien muc",
      "Mat lien lac Nano", "Qua dong", "Dung khan", "Loi do dong",
      "Loi phan dung chung", "Van mo xa B", "Nghi van hoi khong kin"};
  return s < SO_SU_CO ? ten[s] : "";
}

void TramBom::bao(SuCo s) {
  if (!sc_[s].dang && mucCua(s) == Muc::Cao) { sc_[s].chuaXN = true; sc_[s].im = false; }
  sc_[s].dang = true;
}

bool TramBom::coSuCoChuaXN() const {
  for (int i = 0; i < SO_SU_CO; i++)
    if (sc_[i].chuaXN) return true;
  return false;
}

// Manual là để thử thiết bị: chỉ bốn sự cố này chặn bơm, còn lại chỉ báo.
bool TramBom::chanManual(SuCo s) {
  return s == SC_DUNG_KHAN || s == SC_QUA_DONG || s == SC_B_DAY || s == SC_MAT_NANO;
}

bool TramBom::chanAuto(SuCo s) {
  switch (s) {
    case SC_DUNG_KHAN: case SC_MAT_NANO: case SC_LOI_CAM_BIEN: case SC_QUA_DONG: case SC_LOI_CHUNG:
    case SC_HAI_BOM_HONG: case SC_KHONG_NUOC_RA: case SC_B_DAY: case SC_A_CAO_B_DAY: return true;
    default: return false;
  }
}

// Đang không cho bấm chạy: lỗi còn đó, hoặc đã hết mà chưa xác nhận (Auto phải xác nhận mọi sự cố mức cao).
bool TramBom::dangChan(SuCo s) const {
  if (manual()) return chanManual(s) && (sc_[s].dang || sc_[s].chuaXN);
  return sc_[s].chuaXN || (chanAuto(s) && sc_[s].dang);
}

// Các sự cố buộc dừng cả hệ thống.
bool TramBom::dangLoiDungHe() const {
  for (int i = 0; i < SO_SU_CO; i++)
    if (sc_[i].dang && (manual() ? chanManual((SuCo)i) : chanAuto((SuCo)i))) return true;
  return false;
}

// ---------- Vòng chính ----------

void TramBom::capNhat(const DauVao &in, DauRa &out) {
  now_ = in.ms;
  uint32_t dt = now_ - truoc_;
  truoc_ = now_;

  locMuc(in);
  bool tho[3] = {in.phaoThapA, in.phaoCaoA, in.phaoDayB};
  for (int i = 0; i < 3; i++)  // Phao phải giữ yên mới đổi trạng thái.
    if (dPhao_[i].du(tho[i] != phao_[i], now_, ts_.locPhaoMs)) phao_[i] = tho[i];

  if (in.coNano != coNano_) {  // Không dây thì quyền ở web. Cắm Nano vào lúc đang dừng thì quyền về bảng.
    coNano_ = in.coNano;
    if (!coNano_) quyen_ = Quyen::TuXa;
    else if (!chay_) quyen_ = Quyen::TaiCho;
  }

  xuLyLenh(in, in.bang, Nguon::BangDieuKhien);
  xuLyLenh(in, in.web, Nguon::Web);
  kiemBaoVe(in);

  muon_[0] = muon_[1] = 0;
  if (chay_ && !dangLoiDungHe()) {
    if (cheDo_ == CheDo::Auto) chayAuto(in);
    else chayManual();
  } else {  // Dừng thì các đồng hồ chờ tính lại từ đầu, lần chạy sau không dùng thời gian cũ
    for (BoDem *d : {&dBatDau_, &dHoTro_, &dKetThuc_, &dQuaTai_, &dQuaTaiManual_}) d->du(false, now_, 0);
  }

  for (int b = 0; b < 2; b++) {
    if (biKhoa(b)) muon_[b] = 0;
    uint8_t truocDo = (uint8_t)pwm_[b];
    pwm_[b] = doc(truocDo, muon_[b], dt, false);
    if (truocDo == 0 && pwm_[b] > 0) batLuc_[b] = now_;
    if (cheDo_ == CheDo::Auto && b == chinh_ && pwm_[b] > 0) gioChinhMs_ += dt;
  }

  dieuKhienVan(in);

  out.pwm[0] = (uint8_t)pwm_[0];
  out.pwm[1] = (uint8_t)pwm_[1];
  out.van = van_;
  if (!in.webKetNoi) coiTay_ = false;  // Đóng web thì không còn ai tắt còi
  out.coi = coiTay_;
  for (int i = 0; i < SO_SU_CO; i++)
    if (sc_[i].chuaXN && !sc_[i].im) out.coi = true;
  tinhDen(out);
  out.thongBao = thongBao_;
}

// Trung vị 5 lần đo gần nhất, rồi làm trơn khoảng 2,5 s.
void TramBom::locMuc(const DauVao &in) {
  if (!in.mucAMoi) return;
  uint32_t cach = now_ - lanMuc_;
  lanMuc_ = now_;
  if (!in.mucAHopLe) {
    if (jsnLoi_ < 255) jsnLoi_++;
    return;
  }
  jsnLoi_ = 0;
  mau_[viTri_] = in.mucA;
  viTri_ = (viTri_ + 1) % 5;
  if (soMau_ < 5) soMau_++;
  float t[5];
  for (int i = 0; i < soMau_; i++) t[i] = mau_[i];
  for (int i = 1; i < soMau_; i++)
    for (int j = i; j > 0 && t[j] < t[j - 1]; j--) { float x = t[j]; t[j] = t[j - 1]; t[j - 1] = x; }
  float trungVi = t[soMau_ / 2];
  if (!coMuc_) { mucA_ = trungVi; coMuc_ = true; return; }
  float dt = cach > 1000 ? 1000.0f : (float)cach;
  float a = dt / (2500.0f + dt);
  mucA_ += a * (trungVi - mucA_);
}

// ---------- Lệnh ----------

void TramBom::xuLyLenh(const DauVao &in, const Lenh &l, Nguon n) {
  bool coQuyen = (n == Nguon::BangDieuKhien) == (quyen_ == Quyen::TaiCho);

  if (l.doiQuyen && !coNano_) thongBao_ = "Khong co bang dieu khien";
  else if (l.doiQuyen) {  // Giữ nút 5 s trên bảng hoặc web. Không đổi bơm, van.
    quyen_ = quyen_ == Quyen::TaiCho ? Quyen::TuXa : Quyen::TaiCho;
    thongBao_ = quyen_ == Quyen::TaiCho ? "Quyen: tai cho" : "Quyen: tu xa (web)";
    coQuyen = (n == Nguon::BangDieuKhien) == (quyen_ == Quyen::TaiCho);
  }

  if (l.datCoi >= 0) coiTay_ = l.datCoi == 1;
  if (l.datCoi == 0) for (auto &s : sc_) s.im = true;  // Chỉ tắt âm lần này. Sự cố mới vẫn kêu, vẫn phải xác nhận.

  // Lệnh dừng có tác dụng ở mọi nơi. Start chỉ nhận từ nơi đang có quyền.
  if (l.startStop || l.dung || l.start) {
    bool coViec = chay_ || pwm_[0] > 0 || pwm_[1] > 0 || van_;
    if (giuXaB_ && !chay_ && pwm_[0] == 0 && pwm_[1] == 0 && (l.startStop || l.dung)) {
      thongBao_ = "Van dang xa B, tu dong khi B ha";
    } else if (coViec && (l.startStop || l.dung)) {
      dungHet(false);
    } else if (!coViec && (l.startStop || l.start)) {
      if (!coQuyen) thongBao_ = quyen_ == Quyen::TuXa ? "Quyen dang o web" : "Quyen dang o bang dieu khien";
      else batDauChay();
    }
  }

  // Tắt còi được ở mọi nơi, mọi quyền. Xóa sự cố vẫn cần quyền.
  if (l.xacNhan) { coiTay_ = false; for (auto &s : sc_) s.chuaXN = false; }

  if (!coQuyen) return;

  if (l.doiCheDo) {
    cheDo_ = cheDo_ == CheDo::Auto ? CheDo::Manual : CheDo::Auto;
    dungHet(true);
  }
  for (int b = 0; b < 2; b++) {
    if (l.tocDo[b] >= 0) tocDoManual_[b] = (uint8_t)(l.tocDo[b] > 255 ? 255 : l.tocDo[b]);
    if (!manual()) continue;
    if (l.datBom[b] >= 0) lenhBom(b, l.datBom[b] == 1);
    else if (l.chonBom[b]) lenhBom(b, !chon_[b]);
  }
  if (manual() && l.datVan >= 0) lenhVan(l.datVan == 1);
  if (l.xacNhan) xacNhan(in);
}

void TramBom::batDauChay() {
  if (manual()) { thongBao_ = "Bam Bom 1 hoac Bom 2"; return; }  // Manual bấm bơm nào bơm đó chạy.
  if (coSuCoChuaXN() || dangLoiDungHe()) { thongBao_ = "Con su co chua xac nhan"; return; }
  if (khoa_[0] && khoa_[1]) { thongBao_ = "Hai bom deu khoa"; return; }
  chay_ = true;
  chuKy_ = hoTro_ = false;
  thongBao_ = "";
}

// ---------- Manual: bấm thẳng từng thiết bị ----------

bool TramBom::choPhepManual() {
  for (int i = 0; i < SO_SU_CO; i++) {
    if (!dangChan((SuCo)i)) continue;
    thongBao_ = sc_[i].dang ? tenSuCo((SuCo)i) : "Con su co chua xac nhan";
    return false;
  }
  return true;
}

void TramBom::lenhBom(int b, bool chay) {
  if (chay && !choPhepManual()) return;
  chon_[b] = chay;
  chay_ = chon_[0] || chon_[1];
  thongBao_ = chay && tocDoManual_[b] < ts_.pwmMin ? "Van num de tang toc" : "";
}

void TramBom::lenhVan(bool mo) {
  if (!mo) {  // Ở Manual người vận hành được đóng cả khi van đang tự mở xả B.
    lenhVan_ = xaB_ = giuXaB_ = false;
    het(SC_VAN_XA_B);
    thongBao_ = "";
    return;
  }
  if (phao_[CAO_A]) { thongBao_ = tenSuCo(SC_PHAO_CAO_A); return; }
  static const SuCo chan[] = {SC_DUNG_KHAN, SC_QUA_DONG, SC_MAT_NANO};  // Bể B đầy thì vẫn cần mở van để xả.
  for (SuCo s : chan)
    if (dangChan(s)) { thongBao_ = sc_[s].dang ? tenSuCo(s) : "Con su co chua xac nhan"; return; }
  lenhVan_ = true;
  thongBao_ = "";
}

// Bảo vệ cắt bơm: hết lỗi không tự chạy lại, phải bấm lại.
void TramBom::catBom() {
  chay_ = false;
  chon_[0] = chon_[1] = false;
}

// DỪNG: dừng bơm, hủy lệnh chạy. Van đóng, trừ khi đang xả B.
void TramBom::dungHet(bool doiCheDo) {
  chay_ = chuKy_ = hoTro_ = false;
  chongDen_ = tangTocDen_ = 0;
  chon_[0] = chon_[1] = lenhVan_ = false;
  pwm_[0] = pwm_[1] = 0;  // Tắt ngay, để phần kiểm bơm không tính nhầm sang chế độ mới
  if (doiCheDo && !manual())  // Cảnh báo "không có nước ra" của Manual không được chặn Auto. Còi vẫn kêu tới khi xác nhận.
    for (int b = 0; b < 2; b++)
      if (!khoa_[b]) { het(b == 0 ? SC_BOM1_HONG : SC_BOM2_HONG); het(SC_KHONG_NUOC_RA); }
  if (xaB_) { giuXaB_ = true; bao(SC_VAN_XA_B); }
  thongBao_ = "";
}

// ---------- Bảo vệ ----------

void TramBom::kiemBaoVe(const DauVao &in) {
  if (in.dungKhan) { bao(SC_DUNG_KHAN); catBom(); lenhVan_ = xaB_ = giuXaB_ = false; }
  else het(SC_DUNG_KHAN);

  // Liên lạc phải ổn liên tục 2 s mới hết lỗi, tránh còi kêu lại khi chập chờn.
  // Chạy không dây thì không có Nano là bình thường, nhưng mất web thì dừng vì không còn ai điều khiển.
  // Manual bằng web cũng vậy: lỗi chỉ còn báo nên phải có người đang xem.
  if (in.coNano && !in.nanoKetNoi) { bao(SC_MAT_NANO); catBom(); lenhVan_ = false; }
  bool canWeb = !in.coNano || (manual() && quyen_ == Quyen::TuXa);
  if (canWeb && !in.webKetNoi && (chay_ || lenhVan_)) { dungHet(false); thongBao_ = "Mat web, da dung bom"; }
  if (dNanoOn_.du(in.nanoKetNoi, now_, 2000)) het(SC_MAT_NANO);

  // Cảm biến mức đọc hỏng nhiều lần, hoặc phao và cảm biến lệch nhau kéo dài.
  bool lech = coMuc_ && ((phao_[CAO_A] && mucA_ < ts_.mucTatHoTro) || (phao_[THAP_A] && mucA_ > ts_.mucBatDau));
  bool jsnTot = dJsnOn_.du(jsnLoi_ == 0, now_, 3000);  // Đọc tốt liên tục 3 s
  if (jsnLoi_ >= 5 || dLech_.du(lech, now_, 10000)) { bao(SC_LOI_CAM_BIEN); if (!manual()) chay_ = false; }
  else if (jsnTot && !lech) het(SC_LOI_CAM_BIEN);

  bool vuaBat = (pwm_[0] > 0 && now_ - batLuc_[0] < 300) || (pwm_[1] > 0 && now_ - batLuc_[1] < 300);
  if (dQuaDong_.du(in.dongTong > ts_.dongQuaTai && !vuaBat, now_, 100)) {  // Hai lần đo liền, một số đọc lỗi thì bỏ qua
    bao(SC_QUA_DONG); catBom(); lenhVan_ = false;
  }

  // Phao cao A: đóng van hồi; báo 3 lần trong 10 phút thì thành mức cao.
  if (phao_[CAO_A]) {
    bao(SC_PHAO_CAO_A);
    vanDongVaoPhaoCao_ = true;
    lenhVan_ = false;
    if (!phaoCaoTruoc_) {
      lanPhaoCao_[0] = lanPhaoCao_[1]; lanPhaoCao_[1] = lanPhaoCao_[2]; lanPhaoCao_[2] = now_;
      if (lanPhaoCao_[0] && now_ - lanPhaoCao_[0] <= 600000UL) { quaTai_ = true; bao(SC_QUA_TAI); }
    }
  } else {
    het(SC_PHAO_CAO_A);
    float nguong = quaTai_ ? ts_.mucBatDau : ts_.mucMoLaiVan;
    if (mucA_ <= nguong) vanDongVaoPhaoCao_ = false;
    if (quaTai_ && (mucA_ <= ts_.mucBatDau || manual())) { quaTai_ = false; het(SC_QUA_TAI); }
  }
  phaoCaoTruoc_ = phao_[CAO_A];

  // Bể B đầy: dừng bơm, giữ van mở cho B chảy về A.
  if (phao_[DAY_B]) {
    bao(SC_B_DAY);
    catBom();
    if (!phaoBTruoc_) xaB_ = true;
    if (phao_[CAO_A]) { bao(SC_A_CAO_B_DAY); xaB_ = giuXaB_ = false; }
  } else {
    het(SC_B_DAY);
    if (dBHa_.du(true, now_, ts_.giuBHaMs)) { xaB_ = giuXaB_ = false; het(SC_VAN_XA_B); }
  }
  if (phao_[DAY_B]) dBHa_.du(false, now_, 0);
  if (!(phao_[DAY_B] && phao_[CAO_A])) het(SC_A_CAO_B_DAY);
  phaoBTruoc_ = phao_[DAY_B];

  // Van đã đóng đủ lâu mà vẫn có nước hồi: chỉ báo.
  if (dVanKhongKin_.du(!van_ && now_ - vanDongLuc_ > ts_.vanKhongKinMs && in.luuLuongVao > ts_.nuocCo, now_, 5000))
    bao(SC_VAN_KHONG_KIN);
  if (in.luuLuongVao <= ts_.nuocCo) het(SC_VAN_KHONG_KIN);

  kiemBom(in);
}

// Bơm hỏng: hai bằng chứng, dòng điện và nước ra. Auto khóa bơm, Manual chỉ báo.
void TramBom::kiemBom(const DauVao &in) {
  bool coNuoc = in.luuLuongRa > ts_.nuocCo;
  for (int b = 0; b < 2; b++) {
    bool dangBom = pwm_[b] >= ts_.pwmMin && now_ - batLuc_[b] > ts_.boQuaKhoiDongMs && !in.dungKhan;
    bool motMinh = dangBom && pwm_[khac(b)] == 0;
    bool coDong = in.dong[b] > ts_.dongCo;
    uint8_t loai = 0;
    if (dLoi_[b][0].du(motMinh && !coDong && !coNuoc, now_, ts_.khongDongMs)) loai = 1;
    if (dLoi_[b][1].du(motMinh && coDong && !coNuoc, now_, ts_.chayKhoMs)) loai = 2;
    if (dLoi_[b][2].du(motMinh && !coDong && coNuoc, now_, ts_.khongDongMs)) bao(SC_LOI_DO_DONG);
    if (coDong) het(SC_LOI_DO_DONG);
    if (manual()) {
      if (loai) bao(b == 0 ? SC_BOM1_HONG : SC_BOM2_HONG);
      if (motMinh && coNuoc) het(b == 0 ? SC_BOM1_HONG : SC_BOM2_HONG);  // Đã thấy nước ra
      continue;
    }
    if (!loai) continue;

    int k = khac(b);
    if (khoa_[k] && loiBom_[k] == loai) {  // Bơm thay vào lỗi y hệt: lỗi phần dùng chung.
      bao(SC_LOI_CHUNG);
      chay_ = false;
      thongBao_ = "Kiem FT-102 va nguon 12 V";
      continue;
    }
    khoa_[b] = true;
    loiBom_[b] = loai;
    chon_[b] = false;
    pwm_[b] = 0;
    bao(b == 0 ? SC_BOM1_HONG : SC_BOM2_HONG);
    for (auto &d : dLoi_[b]) d.du(false, now_, 0);
    if (cheDo_ == CheDo::Auto && chinh_ == b && !khoa_[k]) {
      if (pwm_[k] == 0) tangTocDen_ = now_ + 10000;  // Bơm đang nghỉ vào thay: chạy 255 khoảng 10 s.
      chinh_ = k;
      hoTro_ = false;
      gioChinhMs_ = 0;
    }
  }

  // Hai bơm cùng chạy mà không có nước ra.
  bool haiBom = pwm_[0] >= ts_.pwmMin && pwm_[1] >= ts_.pwmMin;
  if (dHaiBomKhongNuoc_.du(haiBom && !coNuoc, now_, ts_.khongNuocHaiBomMs)) {
    bao(SC_KHONG_NUOC_RA);
    if (!manual()) chay_ = false;
  }
  if (manual() && coNuoc) het(SC_KHONG_NUOC_RA);
  if (!manual() && khoa_[0] && khoa_[1]) { bao(SC_HAI_BOM_HONG); chay_ = false; }
}

// ---------- Auto ----------

uint8_t TramBom::tocDoTheoMuc(float m) const {
  if (m <= ts_.mucDung) return ts_.pwmMin;
  if (m < ts_.mucTatHoTro)
    return ts_.pwmMin + (uint8_t)((ts_.pwmGiua - ts_.pwmMin) * (m - ts_.mucDung) / (ts_.mucTatHoTro - ts_.mucDung));
  if (m < ts_.mucToiDa)
    return ts_.pwmGiua + (uint8_t)((ts_.pwmMax - ts_.pwmGiua) * (m - ts_.mucTatHoTro) / (ts_.mucToiDa - ts_.mucTatHoTro));
  return ts_.pwmMax;
}

void TramBom::chayAuto(const DauVao &in) {
  (void)in;
  int phu = khac(chinh_);
  if (khoa_[chinh_] && !khoa_[phu]) { chinh_ = phu; phu = khac(chinh_); }
  bool phaoCao = phao_[CAO_A];

  // Thay phiên: bơm chính chạy đủ thời gian thì đổi ngay.
  if (gioChinhMs_ >= ts_.doiBomMs && !khoa_[phu]) {
    if (chuKy_ && !hoTro_ && pwm_[chinh_] > 0) { bomCu_ = chinh_; chongDen_ = now_ + ts_.chongBomMs; }
    chinh_ = phu;
    phu = khac(chinh_);
    gioChinhMs_ = 0;
  }

  if (!chuKy_) {
    bool du15 = dBatDau_.du(mucA_ >= ts_.mucBatDau, now_, ts_.choBatDauMs);
    if (du15 || mucA_ >= ts_.mucToiDa || phaoCao) chuKy_ = true;  // Mức cao thì vào chu kỳ ngay.
    else return;  // Chờ nước.
  }

  if (dKetThuc_.du(phao_[THAP_A] || mucA_ <= ts_.mucDung, now_, ts_.choKetThucMs)) {
    chuKy_ = hoTro_ = false;
    chongDen_ = 0;
    dBatDau_.du(false, now_, 0);
    return;
  }

  uint8_t v = tocDoTheoMuc(mucA_);
  if (phaoCao) v = ts_.pwmMax;

  if (!khoa_[phu]) {
    if (dHoTro_.du(mucA_ >= ts_.mucToiDa, now_, ts_.choHoTroMs) || phaoCao) hoTro_ = true;
    if (mucA_ <= ts_.mucTatHoTro && !phaoCao) hoTro_ = false;
  } else {
    hoTro_ = false;
  }

  muon_[chinh_] = (now_ < tangTocDen_) ? ts_.pwmMax : v;
  muon_[phu] = hoTro_ ? v : 0;
  if (chongDen_ && now_ < chongDen_ && bomCu_ >= 0 && !khoa_[bomCu_]) muon_[bomCu_] = v;  // Chạy chồng khi đổi bơm.
  else chongDen_ = 0;

  // Quá tải: mọi bơm tốt đã 255 mà phao cao A vẫn báo.
  bool hetSuc = true;
  for (int b = 0; b < 2; b++)
    if (!khoa_[b] && pwm_[b] < ts_.pwmMax) hetSuc = false;
  if (dQuaTai_.du(phaoCao && hetSuc, now_, ts_.quaTaiAutoMs)) { quaTai_ = true; bao(SC_QUA_TAI); }
}

// ---------- Manual ----------

void TramBom::chayManual() {
  for (int b = 0; b < 2; b++)
    muon_[b] = (chon_[b] && tocDoManual_[b] >= ts_.pwmMin) ? tocDoManual_[b] : 0;
  // Phao cao A báo lâu: mức cao, còi kêu. Không tự đổi tốc độ, người vận hành tự quyết.
  if (dQuaTaiManual_.du(phao_[CAO_A], now_, ts_.quaTaiManualMs)) { quaTai_ = true; bao(SC_QUA_TAI); }
}

// Tăng dần khi khởi động và khi phải lên 255; lúc chạy thì đổi chậm cho khỏi giật.
uint8_t TramBom::doc(uint8_t hienTai, uint8_t muon, uint32_t dtMs, bool) const {
  if (muon == 0) return 0;
  float toc = (hienTai < ts_.pwmMin || muon == ts_.pwmMax) ? 170.0f : ts_.tangToiDaMoiGiay;
  float buoc = toc * dtMs / 1000.0f;
  if (buoc < 1) buoc = 1;
  float x = hienTai;
  if (x < muon) x = (x + buoc > muon) ? muon : x + buoc;
  else if (x > muon) x = (x - buoc < muon) ? muon : x - buoc;
  return (uint8_t)x;
}

// ---------- Van hồi ----------

void TramBom::dieuKhienVan(const DauVao &in) {
  bool mo;
  if (in.dungKhan || phao_[CAO_A] || (vanDongVaoPhaoCao_ && !manual())) mo = false;
  else if (xaB_) mo = true;  // Xả B không cần lệnh chạy.
  else if (manual()) mo = lenhVan_;
  else mo = chay_ && !quaTai_ && !dangLoiDungHe();
  if (mo && !xaB_ && !manual() && ts_.tiLeMoVan < 100)  // Tạo tải: mở theo chu kỳ.
    mo = (now_ % ts_.chuKyTaiMs()) < ts_.chuKyTaiMs() * ts_.tiLeMoVan / 100;
  if (van_ && !mo) vanDongLuc_ = now_;
  van_ = mo;
}

// ---------- Xác nhận ----------

void TramBom::xacNhan(const DauVao &in) {
  for (auto &s : sc_) s.chuaXN = false;  // Luôn tắt còi.
  bool dung = pwm_[0] == 0 && pwm_[1] == 0;
  if (manual() && !dung) { thongBao_ = ""; return; }  // Đang thử bơm: chỉ tắt còi, cảnh báo còn trong danh sách.
  bool duDieuKien = dung && !in.dungKhan &&
                    (manual() || (!phao_[DAY_B] && jsnLoi_ == 0 && (in.nanoKetNoi || !in.coNano)));
  if (!duDieuKien) { thongBao_ = "Chua du dieu kien xoa su co"; return; }
  khoa_[0] = khoa_[1] = false;
  loiBom_[0] = loiBom_[1] = 0;
  static const SuCo xoa[] = {SC_BOM1_HONG, SC_BOM2_HONG, SC_HAI_BOM_HONG, SC_LOI_CHUNG,
                             SC_KHONG_NUOC_RA, SC_QUA_DONG, SC_LOI_DO_DONG};
  for (SuCo s : xoa) het(s);
  thongBao_ = "";
}

// ---------- Đèn ----------

void TramBom::tinhDen(DauRa &out) const {
  Den che = chay_ ? Den::SangLien : Den::NhayCham;
  out.denXanh = giuXaB_ ? Den::LuanPhien : (cheDo_ == CheDo::Auto ? che : Den::Tat);
  out.denVang = giuXaB_ ? Den::LuanPhien : (cheDo_ == CheDo::Manual ? che : Den::Tat);

  bool caoChuaXN = false, caoDang = false, trungBinh = false;
  for (int i = 0; i < SO_SU_CO; i++) {
    if (sc_[i].chuaXN) caoChuaXN = true;
    if (sc_[i].dang && mucCua((SuCo)i) == Muc::Cao) caoDang = true;
    if (sc_[i].dang && mucCua((SuCo)i) == Muc::TrungBinh) trungBinh = true;
  }
  out.denDo = caoChuaXN ? Den::NhayNhanh : caoDang ? Den::SangLien : trungBinh ? Den::NhayCham : Den::Tat;
}

}  // namespace tram
