// Chạy thử lõi logic trên máy tính với mô hình bể đơn giản.
#include <cstdio>
#include "../esp32_tram_bom/cai_dat.h"
#include "../esp32_tram_bom/giu_nut.h"
#include "../esp32_tram_bom/logic_tram_bom.h"  // g++ -std=c++17 kiem_thu.cpp ../esp32_tram_bom/logic_tram_bom.cpp
using namespace tram;

struct MoHinh {
  float A = 6, B = 0;            // lít
  float themVaoA = 0, hoiLpm = 0.4f;
  bool bom1Hong = false;
  float mucA() const { return A / 0.5f; }
  float mucB() const { return B / 0.5f; }
  void buoc(const DauRa &o, DauVao &in, float dt) {
    float q[2];
    for (int b = 0; b < 2; b++) q[b] = (o.pwm[b] > 60 && !(b == 0 && bom1Hong)) ? 2.5f * (o.pwm[b] - 60) / 195 : 0;
    float ra = (A > 0.3f) ? q[0] + q[1] : 0;
    float hoi = (o.van && B > 0.2f) ? hoiLpm : 0;
    A += (hoi + themVaoA - ra) * dt / 60; B += (ra - hoi) * dt / 60;
    in.mucA = mucA(); in.mucB = mucB();
    in.phaoThapA = mucA() <= 5; in.phaoCaoA = mucA() >= 20; in.phaoDayB = mucB() >= 20;
    in.luuLuongRa = ra; in.luuLuongVao = hoi;
    for (int b = 0; b < 2; b++) in.dong[b] = o.pwm[b] ? 0.6f : 0;
    in.dongTong = in.dong[0] + in.dong[1];
  }
};

int loi = 0;
void kiem(bool dk, const char *ten) { printf("%s %s\n", dk ? "DAT " : "SAI ", ten); if (!dk) loi++; }

struct Phien {
  TramBom t; MoHinh m; DauVao in; DauRa out; uint32_t ms = 0;
  void chay(float giay, Lenh bang = Lenh(), Lenh web = Lenh()) {
    for (float s = 0; s < giay; s += 0.1f) {
      ms += 100; in.ms = ms; in.bang = (s == 0) ? bang : Lenh(); in.web = (s == 0) ? web : Lenh();
      t.capNhat(in, out); m.buoc(out, in, 0.1f);
    }
  }
};
Lenh bam(void (*f)(Lenh &)) { Lenh l; f(l); return l; }

int main() {
  {  // 1. Auto: chu kỳ thường
    Phien p; p.m.A = 6; p.m.B = 5.5f; p.chay(1);
    p.chay(0.5f, bam([](Lenh &l) { l.doiCheDo = true; }));
    kiem(p.t.cheDo() == CheDo::Auto && !p.t.dangChay(), "Doi sang Auto thi o DUNG");
    p.chay(0.5f, bam([](Lenh &l) { l.startStop = true; }));
    kiem(p.t.dangChay() && p.out.van && p.out.pwm[0] == 0, "Start Auto: van mo, cho nuoc");
    bool daBom = false, hetChuKy = false;
    for (int i = 0; i < 1200 && !hetChuKy; i++) { p.chay(1); if (p.out.pwm[0] > 0) daBom = true; if (daBom && p.out.pwm[0] == 0) hetChuKy = true; }
    kiem(daBom, "A len 15 cm thi bom chinh chay");
    kiem(hetChuKy && p.m.mucA() < 6.5f, "A ve 5 cm thi het chu ky");
    p.chay(0.5f, bam([](Lenh &l) { l.startStop = true; }));
    kiem(!p.t.dangChay() && !p.out.van, "Cho nuoc ma bam Start/Stop la DUNG");
  }
  {  // 2. Nước vào nhiều: gọi bơm hỗ trợ
    Phien p; p.m.A = 8; p.m.B = 4; p.m.themVaoA = 3.5f;
    p.chay(0.2f, bam([](Lenh &l) { l.doiCheDo = true; }));
    p.chay(0.2f, bam([](Lenh &l) { l.startStop = true; }));
    bool hoTro = false;
    for (int i = 0; i < 600 && !hoTro; i++) { p.chay(1); hoTro = p.out.pwm[0] > 0 && p.out.pwm[1] > 0; }
    kiem(hoTro, "Nuoc vao nhieu: goi bom ho tro");
  }
  {  // 3. Manual: chưa chọn bơm thì từ chối Start
    Phien p; p.chay(1, bam([](Lenh &l) { l.startStop = true; }));
    kiem(!p.t.dangChay(), "Manual: Start khong co tac dung, nhac bam bom");
    p.t.capNhat(p.in, p.out); printf("     thong bao: %s\n", p.out.thongBao);
    p.chay(3, bam([](Lenh &l) { l.chonBom[0] = true; l.tocDo[0] = 200; }));
    kiem(p.out.pwm[0] > 150 && p.out.pwm[1] == 0 && !p.out.van, "Manual: bam bom 1 la chay ngay, van khong tu mo");
    p.in.dungKhan = true; p.chay(0.3f);
    kiem(p.out.pwm[0] == 0 && !p.out.van && p.out.coi, "HS-001: dung bom, dong van, coi keu");
    p.in.dungKhan = false; p.chay(0.3f);
    kiem(!p.t.dangChay(), "Nha HS-001 khong tu chay lai");
  }
  {  // 4. Bể B đầy: van giữ mở để xả, bấm Start/Stop không đóng van
    Phien p; p.m.A = 4; p.m.B = 10.5f;
    p.chay(0.4f, bam([](Lenh &l) { l.chonBom[0] = true; l.tocDo[0] = 255; }));
    p.m.B = 10.6f; p.chay(4);
    kiem(p.t.suCo(SC_B_DAY) && p.out.pwm[0] == 0 && p.out.van && p.out.coi, "B day: dung bom, van mo xa B");
    p.chay(0.5f, bam([](Lenh &l) { l.startStop = true; }));
    kiem(p.out.van && p.out.denXanh == Den::LuanPhien, "Bam DUNG: van van mo, den nhay luan phien");
    p.chay(0.5f, bam([](Lenh &l) { l.startStop = true; }));
    kiem(p.out.van, "Bam them lan nua: khong doi gi");
    p.chay(240);
    kiem(!p.out.van && !p.t.suCo(SC_B_DAY), "B ha, giu yen 5 s thi van tu dong");
    p.chay(0.2f, bam([](Lenh &l) { l.xacNhan = true; }));
    p.chay(0.5f, bam([](Lenh &l) { l.chonBom[0] = true; }));
    kiem(p.t.dangChay(), "Xac nhan roi bam bom lai duoc");
  }
  {  // 5. Bơm chính hỏng (có dòng, không nước): bơm kia thay
    Phien p; p.m.A = 9; p.m.B = 3; p.m.bom1Hong = true;
    p.chay(0.2f, bam([](Lenh &l) { l.doiCheDo = true; }));
    p.chay(0.2f, bam([](Lenh &l) { l.startStop = true; }));
    p.m.A = 8; p.chay(60);
    kiem(p.t.biKhoa(0) && p.t.bomChinh() == 1 && p.out.pwm[1] > 0, "Bom 1 chay kho: khoa bom 1, bom 2 thay");
    kiem(p.out.coi && p.out.denDo == Den::NhayNhanh, "Coi keu, den do nhay nhanh");
  }
  {  // 6. Quyền từ xa: bảng điều khiển không Start được nhưng vẫn dừng được
    Phien p;
    p.chay(0.2f, Lenh(), bam([](Lenh &l) { l.doiQuyen = true; }));
    p.chay(0.2f, bam([](Lenh &l) { l.chonBom[0] = true; l.tocDo[0] = 200; }));
    kiem(!p.t.dangChay(), "Quyen o web: bang dieu khien khong bat bom duoc");
    p.chay(2, Lenh(), bam([](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; }));
    kiem(p.t.dangChay(), "Web bat bom duoc");
    p.chay(0.2f, bam([](Lenh &l) { l.startStop = true; }));
    kiem(!p.t.dangChay(), "Bang dieu khien van dung duoc");
  }
  {  // 7. Còi: ACK tắt được ở mọi quyền; cảm biến chập chờn không làm còi kêu lại
    Phien p;
    p.chay(0.2f, Lenh(), bam([](Lenh &l) { l.doiQuyen = true; }));  // quyền sang web
    p.in.mucAHopLe = false; p.chay(1);
    kiem(p.out.coi, "Mat cam bien muc: coi keu");
    p.chay(0.2f, bam([](Lenh &l) { l.xacNhan = true; }));
    kiem(!p.out.coi, "Quyen o web: ACK tren bang van tat coi");
    p.in.mucAHopLe = true; p.chay(0.5f); p.in.mucAHopLe = false; p.chay(1);
    kiem(!p.out.coi, "Cam bien chap chon (<3 s): coi khong keu lai");
    p.in.nanoKetNoi = false; p.chay(1);
    p.chay(0.2f, bam([](Lenh &l) { l.xacNhan = true; }));
    p.in.nanoKetNoi = true; p.chay(0.5f); p.in.nanoKetNoi = false; p.chay(1);
    kiem(!p.out.coi, "Nano chap chon (<2 s): coi khong keu lai");
  }
  {  // 8. Không dây Nano: điều khiển bằng web, mất web thì dừng
    Phien p; p.m.A = 6; p.m.B = 3; p.in.webKetNoi = false; p.chay(3);
    p.in.coNano = p.in.nanoKetNoi = false; p.chay(5);
    kiem(!p.out.coi && !p.t.suCo(SC_MAT_NANO), "Khong day: khong hu coi vi thieu Nano");
    kiem(p.t.quyen() == Quyen::TuXa, "Khong day: quyen o web");
    p.in.webKetNoi = true;
    p.chay(3, Lenh(), bam([](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; }));
    kiem(p.out.pwm[0] > 150, "Khong day: web chay duoc bom");
    p.chay(0.2f, Lenh(), bam([](Lenh &l) { l.doiQuyen = true; }));
    kiem(p.t.quyen() == Quyen::TuXa && p.out.pwm[0] > 150, "Khong day: khong tra quyen ve bang duoc");
    p.in.webKetNoi = false; p.chay(0.3f);
    kiem(p.out.pwm[0] == 0 && !p.out.van && !p.out.coi, "Mat web: dung bom, dong van, khong hu coi");
    p.in.webKetNoi = true; p.chay(3);
    kiem(!p.t.dangChay(), "Web noi lai khong tu chay");
    p.chay(2, Lenh(), bam([](Lenh &l) { l.datBom[0] = 1; }));
    kiem(p.t.dangChay(), "Bam bom lai duoc");
    p.in.coNano = p.in.nanoKetNoi = true; p.chay(1);
    kiem(p.t.dangChay() && p.t.quyen() == Quyen::TuXa, "Cam Nano luc dang chay: bom khong giat, quyen van o web");
    p.in.webKetNoi = false; p.chay(1);
    kiem(!p.t.dangChay() && !p.out.coi, "Co day, Manual bang web: mat web thi dung");
    p.in.webKetNoi = true; p.chay(0.2f, Lenh(), bam([](Lenh &l) { l.doiCheDo = true; }));
    p.chay(1, Lenh(), bam([](Lenh &l) { l.start = true; }));
    p.in.webKetNoi = false; p.chay(1);
    kiem(p.t.dangChay(), "Co day, Auto: mat web van chay");
    p.in.nanoKetNoi = false; p.chay(1);
    kiem(p.out.pwm[0] == 0 && p.out.coi, "Dang chay ma dut day Nano: dung bom, hu coi");
  }
  {  // 9. Không dây: dừng khẩn và xóa sự cố vẫn đúng; cắm Nano lúc dừng thì quyền về bảng
    Phien p; p.m.A = 6; p.in.coNano = p.in.nanoKetNoi = false; p.chay(1);
    p.in.dungKhan = true; p.chay(0.5f); kiem(p.out.coi, "Khong day: dung khan van hu coi");
    p.in.dungKhan = false; p.chay(0.3f, Lenh(), bam([](Lenh &l) { l.xacNhan = true; }));
    p.chay(1, Lenh(), bam([](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; }));
    kiem(p.t.dangChay(), "Khong day: xac nhan tren web roi chay lai duoc");
    p.chay(1, Lenh(), bam([](Lenh &l) { l.dung = true; }));
    p.in.coNano = p.in.nanoKetNoi = true; p.chay(0.3f);
    kiem(p.t.quyen() == Quyen::TaiCho, "Cam Nano luc dang dung: quyen ve bang");
  }
  {  // 10. Không dây, bể B đầy: vẫn xả rồi tự đóng dù mất web
    Phien p; p.m.A = 4; p.m.B = 10.6f; p.in.coNano = p.in.nanoKetNoi = false; p.chay(4);
    p.in.webKetNoi = false; p.chay(1); kiem(p.out.van, "Khong day, B day, mat web: van van mo xa B");
    p.chay(240); kiem(!p.out.van, "B ha thi van tu dong");
  }
  {  // 11. Giữ nút 5 giây
    using namespace giunut;
    GiuNut n; int du = 0, huy = 0, ngan = 0; uint8_t thay[5] = {0}; int k = 0; uint8_t cu = 0;
    auto giu = [&](uint32_t &t, uint32_t dai) {
      for (uint32_t c = t + dai; t < c; t += 100) {
        KetQua r = n.capNhat(true, t); du += r == DU; uint8_t d = n.dem(t);
        if (d && d != cu && k < 5) thay[k++] = d;
        cu = d;
      }
      KetQua r = n.capNhat(false, t); huy += r == HUY; ngan += r == BAM_NGAN; t += 100;
    };
    uint32_t t = 0;
    giu(t, 8000); kiem(!du && !huy && !ngan, "Nut dang an san luc bat may: bo qua");
    giu(t, 300); kiem(ngan == 1 && !du, "Bam ngan");
    k = 0; giu(t, 4900); kiem(huy == 1 && !du, "Tha o 4,9 s: huy");
    k = 0; giu(t, 9000);
    kiem(du == 1 && huy == 1 && ngan == 1, "Giu qua 5 s: thuc hien dung mot lan");
    kiem(thay[0] == 5 && thay[1] == 4 && thay[2] == 3 && thay[3] == 2 && thay[4] == 1, "Dem dung 5-4-3-2-1");
    t = 0xFFFFFFFFu - 2000; n = GiuNut(); n.capNhat(false, t); du = 0;
    for (int i = 0; i < 60; i++, t += 100) du += n.capNhat(true, t) == DU;
    kiem(du == 1, "Dong ho tran so van dem dung");
  }
  // ---- Bản 30/12c: Manual để thử thiết bị ----
  auto web = [](Phien &p, float giay, void (*f)(Lenh &)) { p.chay(giay, Lenh(), bam(f)); };
  auto sangWeb = [](Phien &p) { p.chay(0.2f, Lenh(), bam([](Lenh &l) { l.doiQuyen = true; })); };
  {  // 12. Bật tắt từng thiết bị, không cần Start
    Phien p; p.m.A = 6; p.m.B = 4; sangWeb(p);
    web(p, 1, [](Lenh &l) { l.datVan = 1; });
    kiem(p.out.van && p.out.pwm[0] == 0 && !p.t.dangChay(), "Mo rieng van, bom khong chay");
    web(p, 3, [](Lenh &l) { l.datBom[1] = 1; l.tocDo[1] = 150; });
    kiem(p.out.pwm[1] == 150 && p.out.pwm[0] == 0 && p.out.van, "Bat bom 2, van giu nguyen");
    web(p, 3, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; });
    web(p, 1, [](Lenh &l) { l.datBom[1] = 0; });
    kiem(p.out.pwm[0] >= 120 && p.out.pwm[1] == 0, "Tat bom 2, bom 1 van chay");
    web(p, 1, [](Lenh &l) { l.datVan = 0; });
    kiem(!p.out.van && p.out.pwm[0] >= 120, "Dong van, bom van chay");
    web(p, 1, [](Lenh &l) { l.datVan = 1; }); web(p, 0.5f, [](Lenh &l) { l.dung = true; });
    kiem(!p.out.van && p.out.pwm[0] == 0, "Dung: tat het bom va van");
    web(p, 1, [](Lenh &l) { l.datVan = 1; }); web(p, 0.5f, [](Lenh &l) { l.doiCheDo = true; });
    kiem(!p.out.van && p.t.cheDo() == CheDo::Auto, "Doi sang Auto: van dong, khong tu chay");
    web(p, 0.5f, [](Lenh &l) { l.datVan = 1; l.datBom[0] = 1; });
    kiem(!p.out.van && !p.out.pwm[0], "Auto: khong nhan lenh tung thiet bi");
  }
  {  // 13. Manual: hỏng siêu âm chỉ báo
    Phien p; p.m.A = 8; p.m.B = 2; sangWeb(p);
    p.in.mucAHopLe = false; p.chay(1); kiem(p.out.coi, "Manual, mat sieu am: coi keu");
    web(p, 3, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; });
    kiem(p.out.pwm[0] >= 120 && p.t.suCo(SC_LOI_CAM_BIEN) && !p.t.dangChan(SC_LOI_CAM_BIEN), "Van chay duoc bom, canh bao con trong danh sach");
    web(p, 3, [](Lenh &l) { l.xacNhan = true; });
    kiem(!p.out.coi && p.out.pwm[0] >= 120 && p.t.suCo(SC_LOI_CAM_BIEN) && !*p.out.thongBao, "Xac nhan: het coi, bom chay tiep, canh bao con");
    web(p, 0.5f, [](Lenh &l) { l.doiCheDo = true; }); web(p, 1, [](Lenh &l) { l.start = true; });
    kiem(!p.t.dangChay() && p.t.dangChan(SC_LOI_CAM_BIEN), "Sang Auto: loi sieu am van chan");
  }
  {  // 14. Manual: không có nước ra chỉ báo, xác nhận xong chạy tiếp
    Phien p; p.m.A = 8; p.m.B = 2; p.m.bom1Hong = true; sangWeb(p);
    web(p, 20, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; });
    kiem(p.t.suCo(SC_BOM1_HONG) && p.out.coi && p.out.pwm[0] >= 120 && !p.t.biKhoa(0), "Khong co nuoc ra: bao, khong khoa bom");
    web(p, 60, [](Lenh &l) { l.xacNhan = true; });
    kiem(!p.out.coi && p.out.pwm[0] >= 120 && p.t.suCo(SC_BOM1_HONG), "Xac nhan: chay tiep, coi khong keu lai");
    p.m.bom1Hong = false; p.chay(3); kiem(!p.t.suCo(SC_BOM1_HONG), "Co nuoc ra: tu het canh bao");
    p.m.bom1Hong = true; p.chay(20); web(p, 1, [](Lenh &l) { l.xacNhan = true; });
    web(p, 0.5f, [](Lenh &l) { l.doiCheDo = true; }); p.m.A = 8; web(p, 5, [](Lenh &l) { l.start = true; });
    kiem(p.t.dangChay() && !p.t.suCo(SC_BOM1_HONG), "Canh bao cua Manual khong khoa Auto");
  }
  {  // 15. Bốn thứ vẫn chặn, hết lỗi không tự chạy lại
    struct { const char *ten; void (*gay)(Phien &, bool); SuCo sc; } ds[] = {
        {"Dung khan", [](Phien &p, bool g) { p.in.dungKhan = g; }, SC_DUNG_KHAN},
        {"Mat Nano", [](Phien &p, bool g) { p.in.nanoKetNoi = !g; }, SC_MAT_NANO},
        {"Be B day", [](Phien &p, bool g) { p.m.B = g ? 10.8f : 2; }, SC_B_DAY}};
    for (auto &d : ds) {
      Phien p; p.m.A = 8; p.m.B = 2; sangWeb(p);
      web(p, 0.5f, [](Lenh &l) { l.datVan = 1; });
      web(p, 3, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; });
      d.gay(p, true); p.chay(3);
      bool cat = p.out.pwm[0] == 0 && p.out.coi && p.t.dangChan(d.sc);
      web(p, 1, [](Lenh &l) { l.datBom[0] = 1; }); bool tuChoi = p.out.pwm[0] == 0 && *p.out.thongBao;
      d.gay(p, false); p.chay(10); bool khongTuChay = p.out.pwm[0] == 0;
      web(p, 1, [](Lenh &l) { l.datBom[0] = 1; }); bool phaiXN = p.out.pwm[0] == 0;
      web(p, 1, [](Lenh &l) { l.xacNhan = true; }); web(p, 3, [](Lenh &l) { l.datBom[0] = 1; });
      printf("     %s: %d%d%d%d%d\n", d.ten, cat, tuChoi, khongTuChay, phaiXN, p.out.pwm[0] >= 120);
      kiem(cat && tuChoi && khongTuChay && phaiXN && p.out.pwm[0] >= 120, "Manual: dung bom, xac nhan xong bam lai moi chay");
    }
    Phien p; p.m.A = 8; p.m.B = 2; sangWeb(p); p.in.mucAHopLe = false; p.chay(1);
    web(p, 3, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; });
    auto dong2 = [&] { p.in.dongTong = 2; p.in.ms += 100; p.t.capNhat(p.in, p.out); p.ms += 100; p.in.dongTong = 0; };
    dong2(); p.chay(0.3f); kiem(p.out.pwm[0] >= 120 && !p.t.suCo(SC_QUA_DONG), "Mot so do dong bi loi: khong cat oan");
    dong2(); dong2(); p.chay(0.3f);
    kiem(p.out.pwm[0] == 0 && p.t.suCo(SC_QUA_DONG), "Manual, qua dong: cat bom");
    web(p, 1, [](Lenh &l) { l.xacNhan = true; }); web(p, 3, [](Lenh &l) { l.datBom[0] = 1; });
    kiem(p.out.pwm[0] >= 120, "Xac nhan qua dong duoc du sieu am dang hong");
  }
  {  // 16. Phao cao A: đóng van, không tự mở lại; bơm vẫn chạy
    Phien p; p.m.A = 9.9f; p.m.B = 5; sangWeb(p);
    web(p, 2, [](Lenh &l) { l.datVan = 1; }); kiem(p.out.van, "Van dang mo");
    p.m.A = 10.2f; p.chay(3); kiem(!p.out.van && p.t.suCo(SC_PHAO_CAO_A), "Phao cao A: dong van");
    web(p, 0.5f, [](Lenh &l) { l.datVan = 1; }); kiem(!p.out.van && *p.out.thongBao, "Phao con bao: khong mo duoc van, co noi ly do");
    web(p, 3, [](Lenh &l) { l.datBom[0] = 1; l.tocDo[0] = 200; }); kiem(p.out.pwm[0] >= 120, "Bom van chay de rut nuoc");
    p.m.A = 9.7f; p.chay(3); kiem(!p.out.van, "Phao nha: van khong tu mo");
    web(p, 0.5f, [](Lenh &l) { l.datVan = 1; }); kiem(p.out.van, "Bam lai thi mo");
  }
  {  // 17. B đầy: van tự mở xả, Manual đóng được
    Phien p; p.m.A = 4; p.m.B = 10.6f; sangWeb(p); p.chay(4); kiem(p.out.van, "B day: van tu mo xa");
    web(p, 1, [](Lenh &l) { l.datVan = 0; }); kiem(!p.out.van, "Manual: dong duoc van dang xa");
    web(p, 1, [](Lenh &l) { l.datVan = 1; }); kiem(p.out.van, "B day van mo lai duoc van de xa");
  }
  {  // 18. Nút còi: im thì bấm là kêu, đang kêu thì bấm là tắt
    { Phien p; web(p, 3, [](Lenh &l) { l.datCoi = 1; }); kiem(p.out.coi && p.t.coiTay() && p.t.quyen() == Quyen::TaiCho, "Coi im: bam la keu, khong can quyen");
      web(p, 1, [](Lenh &l) { l.datCoi = 0; }); kiem(!p.out.coi, "Bam lai la tat");
      web(p, 1, [](Lenh &l) { l.datCoi = 1; }); web(p, 1, [](Lenh &l) { l.xacNhan = true; }); kiem(!p.out.coi, "Xac nhan cung tat coi bam tay");
      web(p, 1, [](Lenh &l) { l.datCoi = 1; }); p.in.webKetNoi = false; p.chay(0.5f); p.in.webKetNoi = true; p.chay(1); kiem(!p.out.coi, "Mat web: coi bam tay tu tat, khong keu lai"); }
    { Phien p; p.m.A = 9; p.m.B = 4; p.chay(0.2f, bam([](Lenh &l) { l.doiCheDo = true; })); p.chay(3, bam([](Lenh &l) { l.startStop = true; }));
      uint8_t v = p.out.pwm[0]; web(p, 1, [](Lenh &l) { l.datCoi = 1; }); kiem(p.out.coi && p.t.dangChay() && p.out.pwm[0] >= v, "Auto: bam coi khong anh huong bom"); }
    Phien p; p.in.mucAHopLe = false; p.chay(1);
    web(p, 0.5f, [](Lenh &l) { l.datCoi = 0; });
    kiem(!p.out.coi && p.t.chuaXacNhan(SC_LOI_CAM_BIEN) && p.out.denDo == Den::NhayNhanh, "Tat tieng: im coi, canh bao va den giu nguyen");
    p.in.dungKhan = true; p.chay(0.5f); kiem(p.out.coi && p.t.suCo(SC_DUNG_KHAN), "Su co moi: coi keu lai");
    web(p, 0.5f, [](Lenh &l) { l.datCoi = 0; }); p.chay(5); kiem(!p.out.coi, "Loi cu con do: khong tu keu lai");
    p.in.dungKhan = false; p.chay(1); p.in.dungKhan = true; p.chay(0.5f); kiem(p.out.coi, "Nhan dung khan lan nua: keu lai");
  }
  {  // 19. Cài đặt
    using namespace caidat;
    CaiDat c; ThamSo a, b = thamSo(c);
    kiem(!kiem(c), "So mac dinh hop le");
    kiem(a.mucDung == b.mucDung && a.mucTatHoTro == b.mucTatHoTro && a.mucBatDau == b.mucBatDau && a.mucToiDa == b.mucToiDa && a.mucMoLaiVan == b.mucMoLaiVan &&
         a.choBatDauMs == b.choBatDauMs && a.choKetThucMs == b.choKetThucMs && a.chayKhoMs == b.chayKhoMs && a.khongNuocHaiBomMs == b.khongNuocHaiBomMs && a.doiBomMs == b.doiBomMs && a.dongQuaTai == b.dongQuaTai,
         "Chua chinh gi: Auto giu dung so cu");
    c.mucDung = 12; kiem(kiem(c), "Moc nguoc thu tu: tu choi"); c = CaiDat(); c.mucThem = NAN; kiem(kiem(c), "NaN: tu choi");
    c = CaiDat(); c.cao[1] = 5; kiem(kiem(c), "Dau do 5 cm: tu choi"); c = CaiDat(); c.quaDong = 2; kiem(kiem(c), "Qua dong 2 A: tu choi");
    KhoangCach k; float d = 0; for (int i = 0; i < 9; i++) k.nap(true, 27.7f); kiem(!k.onDinh(d), "Chua du so: chua dat 0");
    for (int i = 0; i < 15; i++) k.nap(i != 7, i == 3 ? 90 : 27.7f + (i % 2) * 0.3f); kiem(k.onDinh(d) && d > 27.6f && d < 28.1f, "Mot so nhay la, mot lan mat: van lay dung");
    for (int i = 0; i < 15; i++) k.nap(true, i % 2 ? 27 : 50); kiem(!k.onDinh(d), "So nhay lung tung: tu choi");
    for (int i = 0; i < 15; i++) k.nap(false, 0); kiem(!k.onDinh(d), "Mat song: tu choi");
    Phien p; c = CaiDat(); c.mucBatDau = 9; c.mucThem = 14; c.mucBot = 7; c.choBatDau = 2; p.t.datThamSo(thamSo(c));
    p.m.A = 5; p.m.B = 3; p.chay(0.2f, bam([](Lenh &l) { l.doiCheDo = true; })); p.chay(8, bam([](Lenh &l) { l.startStop = true; }));
    kiem(p.out.pwm[0] > 0, "Doi moc thanh 9 cm, cho 2 s: Auto bom theo so moi");
  }
  {  // 20. Đồng hồ chờ không giữ thời gian cũ khi dừng
    Phien p; p.m.A = 8; p.m.B = 5; p.chay(1); p.chay(0.2f, bam([](Lenh &l) { l.doiCheDo = true; }));
    p.chay(10, bam([](Lenh &l) { l.startStop = true; })); p.chay(20, bam([](Lenh &l) { l.startStop = true; }));
    p.chay(5, bam([](Lenh &l) { l.startStop = true; })); kiem(p.t.dangChay() && !p.out.pwm[0], "Dung roi Start lai: van cho du 15 giay");
    p.chay(12); kiem(p.out.pwm[0] > 0, "Du 15 giay thi bom");
  }
  {  // 21. Lỗi đo dòng: xác nhận lúc bơm dừng thì xóa
    Phien p; p.m.A = 8; p.m.B = 2; p.chay(0.2f, bam([](Lenh &l) { l.chonBom[0] = true; l.tocDo[0] = 200; }));
    for (int i = 0; i < 120; i++) { p.chay(0.1f); p.in.dong[0] = 0; p.in.ms += 1; p.t.capNhat(p.in, p.out); }
    kiem(p.t.suCo(SC_LOI_DO_DONG) && p.out.pwm[0] >= 120 && !p.out.coi, "Co nuoc ma khong do duoc dong: chi bao, khong keu");
    p.chay(1, bam([](Lenh &l) { l.startStop = true; })); p.chay(1, bam([](Lenh &l) { l.xacNhan = true; })); kiem(!p.t.suCo(SC_LOI_DO_DONG), "Dung bom roi xac nhan: xoa canh bao do dong");
  }
  printf("\n%s: %d loi\n", loi ? "CON LOI" : "TAT CA DAT", loi);
  return loi;
}
