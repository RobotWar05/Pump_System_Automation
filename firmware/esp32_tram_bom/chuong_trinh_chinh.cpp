// Trạm bơm thoát nước – bộ điều khiển chính ESP32-S3.
// Vòng 100 ms: đọc cảm biến -> lõi logic -> xuất bơm, van, còi -> gửi trạng thái cho Nano và web.
// Cần Arduino-ESP32 bản 3.x. Giao diện web nạp vào LittleFS.
#include <Arduino.h>
#include <Wire.h>
#include <WebServer.h>
#include <LittleFS.h>
#include <Preferences.h>
#include "cai_dat.h"
#include "cau_hinh.h"
#include "giu_nut.h"
#include "lien_ket.h"
#include "logic_tram_bom.h"
#include "mang_wifi.h"

using namespace tram;

TramBom tramBom;
DauVao vao;
DauRa ra;
WebServer web(80);
lienket::BoNhan boNhan;
lienket::NanoGui nanoTruoc{};
bool coNanoTruoc = false;
uint32_t lanNhanNano = 0, lanWeb = 0;
uint8_t soKhungNano = 0;  // Đủ 3 khung đúng thì coi là có dây Nano, giữ tới khi khởi động lại
giunut::GiuNut nutBoot;
caidat::CaiDat cd;            // Thông số đang dùng, sửa trên web
caidat::KhoangCach khoangCach[2];  // Số thô, hiện ở trang 3
caidat::KhoangCach trongBe[2];     // Chỉ những lần đo nằm trong chiều cao bể, dùng để tính mức
Preferences nhoCaiDat;
uint8_t demWifi = 0;      // Đếm ngược giữ BOOT 5..1

// ---------- Cảm biến đo bằng ngắt, không chặn vòng lặp ----------

volatile uint32_t echoBatDau[2], echoDoDai[2];
volatile bool echoMoi[2];
volatile uint32_t demXung[2], xungCuoi[2];
constexpr uint32_t XUNG_SAT_NHAU_US = 800;  // YF-S401 tối đa 6 L/phút là 1700 us một xung, sát hơn là nhiễu

void IRAM_ATTR ngatEcho(int i, int chan) {
  if (digitalRead(chan)) echoBatDau[i] = micros();
  else { echoDoDai[i] = micros() - echoBatDau[i]; echoMoi[i] = true; }
}
void IRAM_ATTR ngatEchoA() { ngatEcho(0, CHAN_ECHO_A); }
void IRAM_ATTR ngatEchoB() { ngatEcho(1, CHAN_ECHO_B); }
void IRAM_ATTR ngatXung(int i) {
  uint32_t t = micros();
  if (t - xungCuoi[i] < XUNG_SAT_NHAU_US) return;
  xungCuoi[i] = t;
  demXung[i] = demXung[i] + 1;
}
void IRAM_ATTR ngatFT101() { ngatXung(0); }
void IRAM_ATTR ngatFT102() { ngatXung(1); }

// Đọc mức: dùng kết quả lần phát trước, rồi phát xung mới. Trả false nếu không có hồi âm.
// Mỗi vòng chỉ một đầu dò phát: hai cái phát cùng lúc thì cái này nghe nhầm sóng của cái kia.
bool docMuc(int i, float caoDauDo, float &muc) {
  bool co = echoMoi[i];
  uint32_t us = echoDoDai[i];
  echoMoi[i] = false;
  int trig = i == 0 ? CHAN_TRIG_A : CHAN_TRIG_B;
  digitalWrite(trig, HIGH);
  delayMicroseconds(12);
  digitalWrite(trig, LOW);
  co = co && us >= 1000 && us <= 25000;  // Ngoài 17–430 cm là đọc hỏng
  float d = us / 58.0f;
  khoangCach[i].nap(co, d);
  float m = caoDauDo - d;
  co = co && m >= -3 && m <= caoDauDo;  // Ngoài chiều cao bể là đọc hỏng
  trongBe[i].nap(co, d);
  if (co) muc = m;
  return co;
}

caidat::TrungBinhXung tbLuuLuong[2];
caidat::LocHien locLuuLuong[2];
float luuLuongHien[2] = {0, 0};  // Đã lọc, hiện trên web
float luuLuong(int i, uint32_t dtMs) {
  noInterrupts();
  uint32_t n = demXung[i];
  demXung[i] = 0;
  interrupts();
  luuLuongHien[i] = locLuuLuong[i].nap(dtMs ? n * 60000.0f / XUNG_MOI_LIT / dtMs : 0);
  return tbLuuLuong[i].nap(n, dtMs) * 60000.0f / XUNG_MOI_LIT;  // L/phút
}

float dongINA(uint8_t kenh) {  // Kênh 1..3, trả về A
  Wire.beginTransmission(DIA_CHI_INA3221);
  Wire.write(uint8_t(kenh * 2 - 1));  // Thanh ghi điện áp shunt: 0x01, 0x03, 0x05
  if (Wire.endTransmission(false) != 0 || Wire.requestFrom(DIA_CHI_INA3221, (uint8_t)2) != 2) return 0;
  int16_t v = (int16_t)((Wire.read() << 8) | Wire.read());
  return fabsf((v >> 3) * 40e-6f / DIEN_TRO_DO_OHM);  // Dây đo đấu ngược thì số âm, vẫn phải bảo vệ được
}

bool phao(int i, int chan) {
  bool bao = (digitalRead(chan) == LOW) == PHAO_DONG_LA_BAO;
  return bao != bool(cd.phaoDao >> i & 1);
}

// ---------- Cài đặt lưu trong NVS ----------

constexpr uint8_t BAN_CAI_DAT = 1;  // Đổi cấu trúc CaiDat thì tăng số này

void docCaiDat() {
  nhoCaiDat.begin("tramcd", false);
  caidat::CaiDat c;
  if (nhoCaiDat.getUChar("ban", 0) == BAN_CAI_DAT && nhoCaiDat.getBytesLength("cd") == sizeof c &&
      nhoCaiDat.getBytes("cd", &c, sizeof c) == sizeof c && !caidat::kiem(c))
    cd = c;
  tramBom.datThamSo(caidat::thamSo(cd));
}

bool luuCaiDat(const caidat::CaiDat &c) {
  if (nhoCaiDat.putBytes("cd", &c, sizeof c) != sizeof c || !nhoCaiDat.putUChar("ban", BAN_CAI_DAT)) return false;
  cd = c;
  tramBom.datThamSo(caidat::thamSo(cd));
  return true;
}

// ---------- Nano ----------

void nhanNano() {
  while (Serial1.available()) {
    if (!boNhan.nap(Serial1.read()) || boNhan.loai() != lienket::NANO_GUI) continue;
    lienket::NanoGui m;
    memcpy(&m, boNhan.duLieu(), sizeof m);
    Lenh &l = vao.bang;
    // Nano vừa khởi động lại thì bộ đếm về 0, không được hiểu là vừa bấm nút.
    if (coNanoTruoc && millis() - lanNhanNano < lienket::MAT_KET_NOI_MS) {
      l.doiCheDo |= m.demCheDo != nanoTruoc.demCheDo;
      l.startStop |= m.demStartStop != nanoTruoc.demStartStop;
      l.chonBom[0] |= m.demChon1 != nanoTruoc.demChon1;
      l.chonBom[1] |= m.demChon2 != nanoTruoc.demChon2;
      l.xacNhan |= m.demXacNhan != nanoTruoc.demXacNhan;
      l.doiQuyen |= m.demDoiQuyen != nanoTruoc.demDoiQuyen;
    }
    l.tocDo[0] = m.num1;
    l.tocDo[1] = m.num2;
    nanoTruoc = m;
    coNanoTruoc = true;
    lanNhanNano = millis();
    if (soKhungNano < 3) soKhungNano++;
  }
}

uint8_t trangThaiBom(int b) {
  return (tramBom.daChon(b) ? 1 : 0) | (tramBom.biKhoa(b) ? 2 : 0) | (tramBom.bomChinh() == b ? 4 : 0);
}

void guiNano() {
  lienket::EspGui g{};
  g.cheDo = (uint8_t)tramBom.cheDo();
  g.chay = tramBom.dangChay();
  g.quyen = (uint8_t)tramBom.quyen();
  g.bom1 = trangThaiBom(0);
  g.bom2 = trangThaiBom(1);
  g.pwm1 = ra.pwm[0];
  g.pwm2 = ra.pwm[1];
  g.van = ra.van;
  g.coi = ra.coi;
  g.denXanh = (uint8_t)ra.denXanh;
  g.denVang = (uint8_t)ra.denVang;
  g.denDo = (uint8_t)ra.denDo;
  g.mucA10 = (int16_t)(tramBom.mucALoc() * 10);
  g.mucB10 = (int16_t)(vao.mucB * 10);
  const char *tb = ra.thongBao;
  for (int i = 0; i < SO_SU_CO && !*tb; i++)
    if (tramBom.suCo((SuCo)i)) tb = TramBom::tenSuCo((SuCo)i);
  strncpy(g.thongBao, tb, sizeof g.thongBao - 1);
  g.demWifi = demWifi;
  g.wifi = mang::kieu();
  IPAddress ip = mang::ip();
  for (int i = 0; i < 4; i++) g.ip[i] = ip[i];
  lienket::gui(Serial1, lienket::ESP_GUI, &g, sizeof g);
}

// ---------- Web ----------

void webTrangThai() {
  lanWeb = millis();
  String s = "{\"cheDo\":\"";
  s += tramBom.cheDo() == CheDo::Auto ? "auto" : "manual";
  s += "\",\"chay\":" + String(tramBom.dangChay() ? "true" : "false");
  s += ",\"quyen\":\"" + String(tramBom.quyen() == Quyen::TaiCho ? "tai_cho" : "tu_xa") + "\"";
  s += ",\"mucA\":" + String(tramBom.mucALoc(), 1) + ",\"mucB\":" + String(vao.mucB, 1);
  s += ",\"luuLuongVao\":" + String(luuLuongHien[0], 2) + ",\"luuLuongRa\":" + String(luuLuongHien[1], 2);
  s += ",\"dong\":[" + String(vao.dong[0], 2) + "," + String(vao.dong[1], 2) + "," + String(vao.dongTong, 2) + "]";
  s += ",\"pwm\":[" + String(ra.pwm[0]) + "," + String(ra.pwm[1]) + "]";
  s += ",\"bom\":[" + String(trangThaiBom(0)) + "," + String(trangThaiBom(1)) + "]";
  s += ",\"van\":" + String(ra.van ? "true" : "false") + ",\"coi\":" + String(ra.coi ? "true" : "false");
  s += ",\"suCo\":[";
  bool dau = true;
  for (int i = 0; i < SO_SU_CO; i++) {
    if (!tramBom.suCo((SuCo)i) && !tramBom.chuaXacNhan((SuCo)i)) continue;
    s += dau ? "" : ",";
    s += "{\"ten\":\"" + String(TramBom::tenSuCo((SuCo)i)) + "\",\"muc\":" + String((int)TramBom::mucCua((SuCo)i));
    s += ",\"dang\":" + String(tramBom.suCo((SuCo)i) ? "true" : "false");
    s += ",\"chan\":" + String(tramBom.dangChan((SuCo)i) ? "true" : "false");
    s += ",\"chuaXacNhan\":" + String(tramBom.chuaXacNhan((SuCo)i) ? "true" : "false") + "}";
    dau = false;
  }
  s += "],\"thongBao\":\"" + String(ra.thongBao) + "\"";
  s += ",\"mucAOk\":" + String(vao.mucAHopLe ? "true" : "false") + ",\"mucBOk\":" + String(vao.mucBHopLe ? "true" : "false");
  s += ",\"phao\":[" + String(vao.phaoThapA) + "," + String(vao.phaoCaoA) + "," + String(vao.phaoDayB) + "]";
  s += ",\"hs\":" + String(vao.dungKhan ? "true" : "false") + ",\"nano\":" + String(vao.nanoKetNoi ? "true" : "false");
  s += ",\"coiTay\":" + String(tramBom.coiTay() ? "true" : "false");
  s += ",\"coDay\":" + String(tramBom.coDay() ? "true" : "false") + ",\"demWifi\":" + String(demWifi) + ",\"wifi\":" + mang::json();
  s += ",\"ms\":" + String(millis()) + ",\"phienBan\":\"3012f\"}";
  web.send(200, "application/json", s);
}

// POST /api/lenh?l=start|dung|che_do|chon1|chon2|bom1_chay|bom1_dung|bom2_chay|bom2_dung|van_mo|van_dong|
//   xac_nhan|doi_quyen|coi_keu|coi_tat&toc1=&toc2=
void webLenh() {
  lanWeb = millis();
  Lenh &l = vao.web;
  String c = web.arg("l");
  l.start |= c == "start";
  l.dung |= c == "dung";
  l.doiCheDo |= c == "che_do";
  l.chonBom[0] |= c == "chon1";
  l.chonBom[1] |= c == "chon2";
  if (c == "bom1_chay" || c == "bom1_dung") l.datBom[0] = c == "bom1_chay";
  if (c == "bom2_chay" || c == "bom2_dung") l.datBom[1] = c == "bom2_chay";
  if (c == "van_mo" || c == "van_dong") l.datVan = c == "van_mo";
  if (c == "coi_keu" || c == "coi_tat") l.datCoi = c == "coi_keu";
  l.xacNhan |= c == "xac_nhan";
  l.doiQuyen |= c == "doi_quyen";
  if (web.hasArg("toc1")) l.tocDo[0] = web.arg("toc1").toInt();
  if (web.hasArg("toc2")) l.tocDo[1] = web.arg("toc2").toInt();
  web.send(200, "text/plain", "ok");
}

// GET /api/cai_dat: thông số đang dùng, số mặc định, khoảng cách siêu âm đang đo.
float docSo(const String &t) {  // Chữ hoặc ô trống thành NAN để bị từ chối, không thành 0
  char *het;
  float v = strtof(t.c_str(), &het);
  return t.length() && !*het ? v : NAN;
}

String jsonCaiDat(const caidat::CaiDat &c) {
  String s = "{\"caoA\":" + String(c.cao[0], 1) + ",\"caoB\":" + String(c.cao[1], 1) + ",\"phaoDao\":" + String(c.phaoDao);
  for (const caidat::Muc &m : caidat::DS) s += ",\"" + String(m.khoa) + "\":" + String(c.*m.o, 2);
  return s + "}";
}

void webXemCaiDat() {
  lanWeb = millis();
  String s = "{\"dang\":" + jsonCaiDat(cd) + ",\"goc\":" + jsonCaiDat(caidat::CaiDat()) + ",\"khoang\":{";
  for (const caidat::Muc &m : caidat::DS)
    s += "\"" + String(m.khoa) + "\":[" + String(m.nho, 1) + "," + String(m.lon, 1) + "],";
  s += "\"cao\":[20,150]},\"vungMu\":" + String(caidat::VUNG_MU_CM, 0) + ",\"do\":[";
  for (int i = 0; i < 2; i++) {
    float d = 0;
    bool on = khoangCach[i].onDinh(d);
    s += String(i ? "," : "") + "{\"cm\":" + (d > 0 ? String(d, 1) : String("null")) + ",\"on\":" + (on ? "true" : "false") + "}";
  }
  web.send(200, "application/json", s + "]}");
}

// POST /api/cai_dat: gửi trường nào sửa trường đó. can=a|b đặt mức 0 khi bể cạn.
void webSuaCaiDat() {
  lanWeb = millis();
  auto loi = [](const char *t) { web.send(400, "text/plain; charset=utf-8", t); };
  if (tramBom.dangChay() || ra.pwm[0] || ra.pwm[1]) return loi("Dừng bơm rồi mới lưu được.");
  caidat::CaiDat c = cd;
  for (const caidat::Muc &m : caidat::DS)
    if (web.hasArg(m.khoa)) c.*m.o = docSo(web.arg(m.khoa));
  if (web.hasArg("caoA")) c.cao[0] = docSo(web.arg("caoA"));
  if (web.hasArg("caoB")) c.cao[1] = docSo(web.arg("caoB"));
  if (web.hasArg("phaoDao")) c.phaoDao = web.arg("phaoDao").toInt() & 7;
  if (web.hasArg("can")) {
    int i = web.arg("can") == "b" ? 1 : 0;
    float d;
    if (!khoangCach[i].onDinh(d)) return loi("Siêu âm đang mất sóng hoặc số nhảy, chưa đặt được.");
    c.cao[i] = d;
  }
  const char *l = caidat::kiem(c);
  if (l) return loi(l);
  if (!luuCaiDat(c)) return loi("ESP32 không ghi được bộ nhớ, số cũ vẫn dùng.");
  Serial.printf("Cai dat: A %.1f B %.1f cm, moc %.1f %.1f %.1f %.1f, phao dao %u\n", cd.cao[0], cd.cao[1], cd.mucDung,
                cd.mucBot, cd.mucBatDau, cd.mucThem, cd.phaoDao);
  web.send(200, "text/plain", "ok");
}

// ---------- Nút BOOT: giữ 5 giây để xóa Wi-Fi cũ ----------

// Trả true khi còi cần bíp. Có dây thì đếm ngược trên OLED, không dây thì bíp từng giây.
bool docBoot(uint32_t now) {
  static uint8_t demTruoc = 0, bipDai = 0;
  if (nutBoot.capNhat(digitalRead(CHAN_BOOT) == LOW, now) == giunut::DU) {
    mang::xoa();
    bipDai = 6;
  }
  demWifi = nutBoot.dem(now);
  bool bip = demWifi && demWifi != demTruoc;
  demTruoc = demWifi;
  if (bipDai) { bipDai--; bip = true; }
  return bip && !(tramBom.coDay() && vao.nanoKetNoi);
}

// ---------- Xuất ----------

volatile uint32_t lanDieuKhien = 0;  // Lần cuối vòng chính xuất ra bơm, van
volatile bool khanChot = false;      // Đã bấm dừng khẩn, chờ vòng chính xử lý

void xuat(const DauRa &o) {
  ledcWrite(CHAN_ENA, o.pwm[0]);
  ledcWrite(CHAN_ENB, o.pwm[1]);
  digitalWrite(CHAN_RELAY_VAN, o.van == RELAY_KICH_CAO ? HIGH : LOW);
  digitalWrite(CHAN_COI, o.coi ? HIGH : LOW);
  lanDieuKhien = millis();
}

// ---------- Canh gác ----------
// Gửi trang web cho máy bắt sóng yếu có thể giữ vòng chính tới 10 giây. Lúc đó tác vụ này vẫn nghe nút dừng khẩn
// và tự cắt bơm, van khi vòng chính đứng quá 2 giây.
void canhGac() {
  static uint8_t an = 0;
  an = digitalRead(CHAN_HS001) == LOW ? (an < 2 ? an + 1 : 2) : 0;
  if (an == 2) khanChot = true;
  uint32_t dung = millis() - lanDieuKhien;
  if (dung > 2000 || (khanChot && dung > 300)) {
    ledcWrite(CHAN_ENA, 0);
    ledcWrite(CHAN_ENB, 0);
    digitalWrite(CHAN_RELAY_VAN, RELAY_KICH_CAO ? LOW : HIGH);
  }
}
void tacVuCanhGac(void *) {
  for (;;) { canhGac(); vTaskDelay(pdMS_TO_TICKS(10)); }
}

// Mỗi giây in một dòng trạng thái ra cổng Serial (115200) để kiểm tra khi nạp.
void inTrangThai() {
  Serial.printf("[%lus] %s %s %s web:%d IP:%s | Nano:%d | A:%s%.1f B:%s%.1f | phao TA:%d CA:%d DB:%d | HS:%d | I:%.2f %.2f %.2f | pwm:%d %d van:%d coi:%d | su co:",
                (unsigned long)(millis() / 1000), tramBom.cheDo() == CheDo::Auto ? "AUTO" : "MANUAL",
                tramBom.dangChay() ? "CHAY" : "DUNG", tramBom.coDay() ? "co day" : "khong day", vao.webKetNoi,
                mang::ip().toString().c_str(), vao.nanoKetNoi, vao.mucAHopLe ? "" : "loi/", vao.mucA,
                vao.mucBHopLe ? "" : "loi/", vao.mucB, vao.phaoThapA, vao.phaoCaoA, vao.phaoDayB, vao.dungKhan,
                vao.dong[0], vao.dong[1], vao.dongTong, ra.pwm[0], ra.pwm[1], ra.van, ra.coi);
  for (int i = 0; i < SO_SU_CO; i++)
    if (tramBom.suCo((SuCo)i)) Serial.printf(" [%s]", TramBom::tenSuCo((SuCo)i));
  Serial.println();
}

void setup() {
  // Tắt hết đầu ra trước tiên.
  pinMode(CHAN_ENA, OUTPUT); digitalWrite(CHAN_ENA, LOW);
  pinMode(CHAN_ENB, OUTPUT); digitalWrite(CHAN_ENB, LOW);
  pinMode(CHAN_RELAY_VAN, OUTPUT); digitalWrite(CHAN_RELAY_VAN, RELAY_KICH_CAO ? LOW : HIGH);
  pinMode(CHAN_COI, OUTPUT); digitalWrite(CHAN_COI, LOW);
  ledcAttach(CHAN_ENA, 20000, 8);
  ledcAttach(CHAN_ENB, 20000, 8);

  pinMode(CHAN_TRIG_A, OUTPUT); pinMode(CHAN_TRIG_B, OUTPUT);
  pinMode(CHAN_ECHO_A, INPUT_PULLDOWN); pinMode(CHAN_ECHO_B, INPUT_PULLDOWN);  // Chưa nối JSN thì chân không thả nổi
  attachInterrupt(CHAN_ECHO_A, ngatEchoA, CHANGE);
  attachInterrupt(CHAN_ECHO_B, ngatEchoB, CHANGE);
  pinMode(CHAN_FT101, INPUT_PULLUP); pinMode(CHAN_FT102, INPUT_PULLUP);
  attachInterrupt(CHAN_FT101, ngatFT101, RISING);
  attachInterrupt(CHAN_FT102, ngatFT102, RISING);
  for (int c : {CHAN_PHAO_THAP_A, CHAN_PHAO_CAO_A, CHAN_PHAO_DAY_B, CHAN_HS001, CHAN_BOOT}) pinMode(c, INPUT_PULLUP);

  Wire.begin(CHAN_SDA, CHAN_SCL);
  Serial.begin(115200);
  Serial1.begin(115200, SERIAL_8N1, CHAN_RX_NANO, CHAN_TX_NANO);
  Serial.println("Tram bom Nhom06 - firmware chinh 30/12f - khoi dong");

  docCaiDat();
  mang::batDau(web);
  LittleFS.begin(true);
  web.on("/api/trang_thai", HTTP_GET, webTrangThai);
  web.on("/api/lenh", HTTP_POST, webLenh);
  web.on("/api/cai_dat", HTTP_GET, webXemCaiDat);
  web.on("/api/cai_dat", HTTP_POST, webSuaCaiDat);
  web.serveStatic("/", LittleFS, "/", "no-cache");  // Giao diện web nạp vào LittleFS
  web.begin();
  lanDieuKhien = millis();
  xTaskCreate(tacVuCanhGac, "canh_gac", 3072, nullptr, 5, nullptr);
}

void loop() {
  static uint32_t truoc = 0;
  nhanNano();
  web.handleClient();
  mang::vong();
  nhanNano();  // Gửi trang web lâu thì đọc Nano ngay, tránh báo mất liên lạc giả

  uint32_t now = millis();
  if (now - truoc < lienket::CHU_KY_MS) return;
  uint32_t dt = now - truoc;
  truoc = now;

  vao.ms = now;
  static bool luotB = false;
  vao.mucAMoi = !luotB;
  if (!luotB) {
    vao.mucAHopLe = docMuc(0, cd.cao[0], vao.mucA);
  } else {
    float d, tho;
    docMuc(1, cd.cao[1], tho);
    vao.mucBHopLe = trongBe[1].gan(d, 3);  // Ít nhất 3 trong 5 lần đo gần nhất phải dùng được
    if (vao.mucBHopLe) vao.mucB = cd.cao[1] - d;
  }
  luotB = !luotB;
  vao.phaoThapA = phao(0, CHAN_PHAO_THAP_A);
  vao.phaoCaoA = phao(1, CHAN_PHAO_CAO_A);
  vao.phaoDayB = phao(2, CHAN_PHAO_DAY_B);
  vao.luuLuongVao = luuLuong(0, dt);
  vao.luuLuongRa = luuLuong(1, dt);
  vao.dong[0] = dongINA(1);
  vao.dong[1] = dongINA(2);
  vao.dongTong = dongINA(3);
  vao.dungKhan = khanChot || digitalRead(CHAN_HS001) == LOW;
  khanChot = false;
  bool coDay = soKhungNano >= 3;
  vao.coNano = coDay || now < CHO_NANO_MS;
  vao.nanoKetNoi = coDay ? now - lanNhanNano < lienket::MAT_KET_NOI_MS : now < CHO_NANO_MS;
  vao.webKetNoi = now - lanWeb < MAT_WEB_MS;

  tramBom.capNhat(vao, ra);
  DauRa thuc = ra;
  if (docBoot(now)) thuc.coi = !ra.coi;  // Còi đang kêu thì bíp là ngắt một nhịp
  xuat(thuc);
  guiNano();
  static uint8_t demIn = 0;
  if (++demIn >= 10) { demIn = 0; inTrangThai(); }

  vao.bang = Lenh();  // Mỗi lần bấm chỉ dùng một vòng
  vao.web = Lenh();
}
