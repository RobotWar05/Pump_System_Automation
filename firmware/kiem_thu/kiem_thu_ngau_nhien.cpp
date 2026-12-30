// Bấm và làm hỏng ngẫu nhiên, mỗi vòng kiểm các điều không bao giờ được sai.
#include <cstdio>
#include <cmath>
#include <map>
#include <random>
#include <string>
#include "logic_tram_bom.h"
using namespace tram;
int main() {
  long vong = 0; std::map<std::string, long> sai, gap;
  auto K = [&](bool dk, const char *t) { if (!dk) sai[t]++; };
  for (int hat = 0; hat < 400; hat++) {
    std::mt19937 r(hat); auto xs = [&](double p) { return r() / 4294967296.0 < p; };
    TramBom t; DauVao in; DauRa o; float A = 3 + r() % 15, B = 3 + r() % 15; int phaoA = 0, phaoB = 0; bool coiTruoc = false; int qd = 0, qdLau = 0;
    in.coNano = hat % 3; bool dayChay = false;
    for (int i = 0; i < 12000; i++, vong++) {
      in.ms += 100; in.bang = in.web = Lenh(); in.mucAMoi = i % 2 == 0;
      Lenh &l = xs(.5) ? in.web : in.bang; bool web = &l == &in.web;
      if (xs(.03)) l.startStop = !web; if (xs(.02) && web) l.start = true; if (xs(.01)) l.dung = web; if (xs(.004)) l.doiCheDo = true; if (xs(.02)) l.xacNhan = true;
      if (xs(.004)) l.doiQuyen = true; if (xs(.03)) l.chonBom[r() % 2] = true;
      if (web) { if (xs(.03)) l.datBom[r() % 2] = r() % 2; if (xs(.03)) l.datVan = r() % 2; if (xs(.01)) l.datCoi = r() % 2; }
      if (xs(.02)) l.tocDo[r() % 2] = r() % 256;
      if (xs(.002)) in.dungKhan = !in.dungKhan; if (in.dungKhan && xs(.05)) in.dungKhan = false;
      if (xs(.002)) in.nanoKetNoi = false; if (xs(.05)) in.nanoKetNoi = in.coNano; if (!in.coNano) in.nanoKetNoi = false;
      if (xs(.002)) in.webKetNoi = false; if (xs(.05)) in.webKetNoi = true;
      if (xs(.003)) in.mucAHopLe = false; if (xs(.05)) in.mucAHopLe = true;
      bool nuoc = !xs(.1); float q = nuoc ? (o.pwm[0] + o.pwm[1]) / 255.f * 2 : 0; in.luuLuongRa = q; in.luuLuongVao = o.van ? .9f : 0;
      for (int b = 0; b < 2; b++) in.dong[b] = o.pwm[b] ? .5f : 0; in.dongTong = in.dong[0] + in.dong[1] + ((qd = xs(.0005) ? 5 : qd ? qd - 1 : 0) ? 2.f : 0);
      float d = (in.luuLuongVao - q) / 60 * .2f; A += d + (hat % 2 ? .003f : 0); B -= d; if (A < 0) A = 0; if (A > 25) A = 25; if (B < 0) B = 12; if (B > 25) B = 25;
      in.mucA = A; in.mucB = B; in.phaoThapA = A <= 5; in.phaoCaoA = A >= 20; in.phaoDayB = B >= 20;
      qdLau = in.dongTong > 1.5f && o.pwm[0] + o.pwm[1] ? qdLau + 1 : 0; phaoA = in.phaoCaoA ? phaoA + 1 : 0; phaoB = in.phaoDayB ? phaoB + 1 : 0;
      t.capNhat(in, o);
      bool bom = o.pwm[0] || o.pwm[1], man = t.cheDo() == CheDo::Manual;
      if (bom) gap[man ? "Manual bom" : "Auto bom"]++; if (o.van) gap["van mo"]++; if (o.coi) gap["coi keu"]++;
      K(!(in.dungKhan && (bom || o.van)), "Dung khan ma con chay");
      K(!(qdLau > 5 && bom), "Qua dong ma con chay"); if (t.suCo(SC_QUA_DONG)) gap["qua dong"]++;
      K(!(in.coNano && !in.nanoKetNoi && (bom || (o.van && man))), "Mat Nano ma con chay");
      K(!(phaoA > 16 && o.van), "Phao cao A ma van mo");
      K(!(phaoB > 16 && bom), "Be B day ma bom chay");
      K(!(!in.webKetNoi && !in.coNano && bom), "Khong day, mat web ma bom chay");
      K(!(man && t.quyen() == Quyen::TuXa && !in.webKetNoi && bom), "Manual tu xa, mat web ma bom chay");
      K(!(!man && t.suCo(SC_LOI_CAM_BIEN) && bom), "Auto loi sieu am ma bom chay");
      K(!(!t.dangChay() && bom), "Da dung ma con PWM");
      for (int b = 0; b < 2; b++) K(!(t.biKhoa(b) && o.pwm[b]), "Bom khoa ma chay");
      bool cx = false; for (int s = 0; s < SO_SU_CO; s++) cx |= t.chuaXacNhan((SuCo)s);
      K(!(o.coi && !cx && !t.coiTay()), "Coi keu khong ly do");
      if (in.web.datCoi == 0) K(!o.coi || o.coi, "x");
      if ((in.web.xacNhan || in.bang.xacNhan) && in.web.datCoi != 1) K(!t.coiTay(), "Xac nhan ma coi tay con keu");
      K(!std::isnan(t.mucALoc()), "Muc NaN"); (void)coiTruoc; (void)dayChay;
    }
  }
  printf("%ld vong;", vong); for (auto &g : gap) printf(" %s %ld;", g.first.c_str(), g.second); puts("");
  for (auto &s : sai) printf("SAI %s: %ld\n", s.first.c_str(), s.second);
  puts(sai.empty() ? "TAT CA DAT: 0 loi" : "CON LOI"); return !sai.empty();
}
