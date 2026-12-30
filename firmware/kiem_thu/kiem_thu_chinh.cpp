// Chạy nguyên chương trình chính với phần cứng giả: g++ -std=c++17 -Igia_lap kiem_thu_chinh.cpp
// Mô hình siêu âm: hai đầu dò phát cách nhau dưới 10 ms thì nghe nhầm sóng của nhau (đi thẳng, đo ra NHAM cm).
#include "gia_lap/gia_lap.h"
#define IRAM_ATTR
#define HIGH 1
#define LOW 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define INPUT_PULLDOWN 3
#define CHANGE 1
#define RISING 2
#define SERIAL_8N1 0
uint32_t gio = 0, gioUs = 0; WiFiGia WiFi;
int chan[64]; uint32_t phatLuc[2]; bool choDoi[2]; float that[2] = {45, 42}; bool mat[2]; constexpr float NHAM = 26;
int soLanPhatTrung = 0;
uint32_t micros() { return gio * 1000 + gioUs; }
void delayMicroseconds(int u) { gioUs += u; } void pinMode(int, int) {} int digitalRead(int c) { return chan[c]; }
void noInterrupts() {} void interrupts() {} void ledcAttach(int, int, int) {} void ledcWrite(int c, int v) { chan[c] = v; }
void (*ngat[64])(); void attachInterrupt(int c, void (*f)(), int) { ngat[c] = f; }
void digitalWrite(int c, int v) {
  int i = c == 4 ? 0 : c == 6 ? 1 : -1;
  if (i >= 0 && chan[c] && !v) { phatLuc[i] = micros(); choDoi[i] = true; }
  chan[c] = v;
}
struct { void begin(int, int) {} void beginTransmission(int) {} void write(uint8_t) {} int endTransmission(bool) { return 0; } int requestFrom(uint8_t, uint8_t) { return 2; } int read() { cao = !cao; return cao ? (tho >> 8) & 255 : tho & 255; } int16_t tho = 0; bool cao = false; } Wire;
void xTaskCreate(void (*)(void *), const char *, int, void *, int, void *) {} int pdMS_TO_TICKS(int x) { return x; } void vTaskDelay(int) {}
struct { void begin(int, int, int, int) {} int available() { return 0; } int read() { return 0; } void write(const uint8_t *, int) {} } Serial1;
struct { void begin(bool) {} } LittleFS;
#include "../esp32_tram_bom/mang_wifi.cpp"
#include "../esp32_tram_bom/chuong_trinh_chinh.cpp"
#include "../esp32_tram_bom/logic_tram_bom.cpp"
int loi_ = 0; void kiem(bool dk, const char *ten) { printf("%s %s\n", dk ? "DAT " : "SAI ", ten); if (!dk) loi_++; }
void hoiAm() {
  if (choDoi[0] && choDoi[1] && abs((int)(phatLuc[0] - phatLuc[1])) < 10000) soLanPhatTrung++;
  bool trung = choDoi[0] && choDoi[1] && abs((int)(phatLuc[0] - phatLuc[1])) < 10000;
  for (int i = 0; i < 2; i++) {
    if (!choDoi[i]) continue;
    choDoi[i] = false;
    if (mat[i]) continue;
    float d = trung && NHAM < that[i] ? NHAM : that[i];
    int echo = i ? CHAN_ECHO_B : CHAN_ECHO_A; uint32_t g = gioUs;
    chan[echo] = 1; ngat[echo](); gioUs += (uint32_t)(d * 58); chan[echo] = 0; ngat[echo](); gioUs = g;
  }
  gioUs = 0;
}
void chay(float s) { for (uint32_t het = gio + (uint32_t)(s * 1000); gio < het; gio += 10) { lanWeb = millis(); loop(); hoiAm(); } }
int main() {
  for (int c : {10, 11, 12, 13, 0}) chan[c] = 1;
  setup(); chay(8);
  printf("     do duoc A %.1f B %.1f cm, phat trung %d lan\n", cd.cao[0] - tramBom.mucALoc(), cd.cao[1] - vao.mucB, soLanPhatTrung);
  kiem(!soLanPhatTrung, "Hai dau do khong bao gio phat cung luc");
  kiem(fabs(tramBom.mucALoc() - 5) < 0.2 && fabs(vao.mucB - 8) < 0.2, "Moi be do dung khoang cach cua minh");
  kiem(!tramBom.suCo(SC_LOI_CAM_BIEN) && !ra.coi, "Khong bao loi cam bien gia");
  that[0] = 40; chay(15); kiem(fabs(tramBom.mucALoc() - 10) < 0.3 && fabs(vao.mucB - 8) < 0.2, "Nuoc A len: chi so A doi");
  mat[1] = true; chay(2); kiem(!vao.mucBHopLe && vao.mucAHopLe && !tramBom.suCo(SC_LOI_CAM_BIEN), "Mat dau do B: A van do"); mat[1] = false;
  mat[0] = true; chay(0.7f); bool som = tramBom.suCo(SC_LOI_CAM_BIEN); chay(1); kiem(!som && tramBom.suCo(SC_LOI_CAM_BIEN) && ra.coi, "Mat dau do A: 5 lan do hong (1 giay) thi bao, coi keu"); mat[0] = false;
  chay(6); kiem(!tramBom.suCo(SC_LOI_CAM_BIEN), "Co lai: het loi");
  web.goi("P/api/cai_dat", {{"can", "a"}}); kiem(web.ma == 200 && fabs(cd.cao[0] - 40) < 0.2, "Dat ve 0 theo so do that");
  cd.cao[0] = 27.7f; that[0] = 45; chay(3); kiem(tramBom.suCo(SC_LOI_CAM_BIEN), "So dat 27,7 ma do that 45: bao loi cam bien");
  web.goi("P/api/cai_dat", {{"caoA", "50"}, {"phaoDao", "1"}}); chay(6); kiem(web.ma == 200 && !tramBom.suCo(SC_LOI_CAM_BIEN) && vao.phaoThapA, "Sua lai 50: het loi, dao phao co tac dung");
  caidat::CaiDat luu = cd; cd = caidat::CaiDat(); docCaiDat(); kiem(cd.cao[0] == luu.cao[0] && cd.phaoDao == 1, "Khoi dong lai: cai dat con nguyen");
  web.goi("P/api/lenh", {{"l", "coi_keu"}}); chay(0.3f); bool k = chan[CHAN_COI]; web.goi("P/api/lenh", {{"l", "coi_tat"}}); chay(0.3f); kiem(k && !chan[CHAN_COI], "Nut coi: GPIO18 len roi xuong");
  float lonNhat = 0;  // 1 L/phut = 98 xung/giay, tuc 1 xung moi 10 ms
  for (int i = 0; i < 100; i++) { ngat[CHAN_FT101](); chay(0.01f); lonNhat = fmax(lonNhat, vao.luuLuongVao); }
  kiem(!ra.pwm[0] && !ra.van && vao.luuLuongVao > 0.9f && lonNhat < 1.2f, "Luu luong do lien tuc khi bom, van tat");
  // Bơm thật cỡ 1,5 L/phút là 147 xung/giây, nhịp lệch: số hiện không được nhảy quá 0,05
  float nho = 9, lon = 0; double toi = 0;
  for (int i = 0; i < 600; i++) { for (toi += 1.47 * (i % 3 == 0 ? 0.7 : 1.15); toi >= 1; toi -= 1) { gioUs += 3000; ngat[CHAN_FT102](); } gioUs = 0; chay(0.01f); if (i > 150) { nho = fmin(nho, vao.luuLuongRa); lon = fmax(lon, vao.luuLuongRa); } }
  printf("     luu luong %.2f den %.2f L/phut\n", nho, lon);
  kiem(nho > 1.4f && lon < 1.6f && lon - nho < 0.05f, "Nuoc chay deu thi so luu luong dung yen");
  // Nước 1,5 L/phút, thêm cụm xung nhiễu 0,1 giây mỗi 0,9 giây: số hiện trên web vẫn quanh 1,5
  float hNho = 9, hLon = 0; toi = 0;
  for (int i = 0; i < 1500; i++) {
    for (toi += 1.47; toi >= 1; toi -= 1) { gioUs += 3000; ngat[CHAN_FT102](); }
    if (i % 90 < 10) for (int k = 0; k < 6; k++) { gioUs += 900; ngat[CHAN_FT102](); }
    gioUs = 0; chay(0.01f); if (i > 600) { hNho = fmin(hNho, luuLuongHien[1]); hLon = fmax(hLon, luuLuongHien[1]); }
  }
  printf("     co nhieu, so hien %.2f den %.2f L/phut\n", hNho, hLon);
  kiem(hNho > 1.4f && hLon < 1.65f, "Cum nhieu khong lam so hien nhay");
  chay(5); kiem(luuLuongHien[1] == 0, "Nuoc ngung: so hien ve 0 trong 5 giay");
  // Số đo trên bơm thật 31/12, bơm 1 chạy 255: số cũ nhảy 1,63 đến 3,37
  const float that60[] = {2.76,3.06,2.76,2.35,2.96,1.94,1.94,2.24,2.65,2.35,2.86,2.45,2.55,2.55,2.14,2.14,2.24,3.06,2.96,1.84,2.76,2.04,2.65,2.14,3.37,2.45,2.45,2.24,2.86,3.06,3.27,2.24,2.55,2.24,2.04,3.06,3.16,2.63,2.55,2.65,1.94,2.76,2.14,1.94,1.63,1.63,1.94,2.35,1.73,2.45,2.35,2.45,2.76,2.14,2.65,2.35,2.35,2.65,2.24,2.45};
  caidat::LocHien lh; float a = 9, b = 0; for (int i = 0; i < 600; i++) { float x = lh.nap(that60[i * 2 / 3 % 60]); if (i > 60) { a = fmin(a, x); b = fmax(b, x); } }
  printf("     so that sau loc %.2f den %.2f L/phut\n", a, b); kiem(b - a < 0.6f, "So do tren bom that: loc xong dao dong duoi 0,6");
  for (int i = 0; i < 50; i++) { gioUs += 50; ngat[CHAN_FT102](); } gioUs = 0; chay(0.1f); kiem(vao.luuLuongRa < 1.7f, "Nhieu 20 kHz khong bi dem thanh nuoc");
  chay(1.5f); kiem(vao.luuLuongRa == 0, "Nuoc ngung: ve 0 trong 1,5 giay");
  // Bể B đúng như trên bo thật 31/12: số đặt 30,7, đo lúc 25,7 lúc 62,8, 65,3, 123,8
  web.goi("P/api/cai_dat", {{"caoB", "30.7"}}); that[1] = 25.7f; chay(3); float thap = 99; int sai = 0;
  const float day[] = {62.8f, 65.3f, 25.7f, 123.8f, 65.3f, 65.3f, 25.7f, 45};
  for (int i = 0; i < 400; i++) { that[1] = day[i / 2 % 8]; chay(0.1f); thap = fmin(thap, vao.mucB); if (vao.mucBHopLe && fabs(vao.mucB - 5) > 0.3f) sai++; }
  kiem(thap > 4.5f && !sai, "Be B do lung tung: khong hien so am");
  that[1] = 65.3f; chay(2); kiem(!vao.mucBHopLe, "Be B do ngoai chieu cao be: bao mat so");
  web.goi("P/api/cai_dat", {{"caoA", "50"}, {"caoB", "50"}, {"phaoDao", "0"}}); that[0] = 40; that[1] = 42; chay(6);
  auto batBom = [&] { web.goi("P/api/lenh", {{"l", "xac_nhan"}}); chay(0.3f); web.goi("P/api/lenh", {{"l", "bom1_chay"}, {"toc1", "200"}}); chay(3); return chan[CHAN_ENA] >= 100; };
  bool chay1 = batBom(); for (int i = 0; i < 185; i++) { gio += 10; canhGac(); } bool con = chan[CHAN_ENA] >= 100; for (int i = 0; i < 20; i++) { gio += 10; canhGac(); }
  kiem(chay1 && con && !chan[CHAN_ENA], "Vong chinh ket 2 giay: canh gac tu cat bom");
  chay(2); kiem(chan[CHAN_ENA] >= 100, "Het ket: bom chay tiep");
  gio += 400; chan[CHAN_HS001] = 0; canhGac(); gio += 10; canhGac(); bool cat = !chan[CHAN_ENA]; chan[CHAN_HS001] = 1; chay(0.3f);
  kiem(cat && !chan[CHAN_ENA] && chan[CHAN_COI] && tramBom.chuaXacNhan(SC_DUNG_KHAN), "Bam dung khan luc vong chinh ket: cat ngay, van nho la da bam");
  chay1 = batBom(); Wire.tho = -(int16_t)(0.16f / 40e-6f) * 8; chay(0.5f); Wire.tho = 0; kiem(chay1 && !chan[CHAN_ENA] && tramBom.suCo(SC_QUA_DONG), "Day do dong dau nguoc: van cat qua dong");
  web.goi("G/api/trang_thai"); kiem(web.tra.find("3012f") != std::string::npos && web.tra.find(":nan") == std::string::npos, "JSON trang thai");
  printf("\n%s: %d loi\n", loi_ ? "CON LOI" : "TAT CA DAT", loi_); return loi_;
}
