// Bảng điều khiển tại chỗ – Arduino Nano.
// Đọc 5 nút, 2 núm, gửi cho ESP32; nhận trạng thái để hiện OLED và đèn. Nano không tự điều khiển bơm.
// Cần thư viện U8g2.
#include <Arduino.h>
#include <U8g2lib.h>
#include "giu_nut.h"
#include "lien_ket.h"

constexpr uint8_t NUT_ACK = 2, NUT_CHON2 = 3, NUT_CHON1 = 4, NUT_START_STOP = 5, NUT_CHE_DO = 6;
constexpr uint8_t DEN_XANH = 8, DEN_VANG = 9, DEN_DO = 13;
constexpr uint8_t NUM1 = A0, NUM2 = A1;
constexpr uint16_t CHONG_DOI_MS = 30;

enum Den : uint8_t { TAT, SANG_LIEN, NHAY_CHAM, NHAY_NHANH, LUAN_PHIEN };

U8G2_SH1106_128X64_NONAME_1_HW_I2C oled(U8G2_R0, U8X8_PIN_NONE);
lienket::NanoGui gui{};
lienket::EspGui tt{};
lienket::BoNhan boNhan;
giunut::GiuNut giuAck;
uint32_t lanNhan = 0;

struct Nut {
  uint8_t chan;
  bool dangAn = false, tho = false;
  uint32_t doiLuc = 0;
  Nut(uint8_t c) : chan(c) {}
  // Trả 1 khi vừa ấn, 2 khi vừa nhả (sau chống dội).
  uint8_t doc(uint32_t now) {
    bool r = digitalRead(chan) == LOW;
    if (r != tho) { tho = r; doiLuc = now; }
    if (r == dangAn || now - doiLuc < CHONG_DOI_MS) return 0;
    dangAn = r;
    return r ? 1 : 2;
  }
};
Nut nut[] = {Nut(NUT_CHE_DO), Nut(NUT_START_STOP), Nut(NUT_CHON1), Nut(NUT_CHON2), Nut(NUT_ACK)};

void docNut(uint32_t now) {
  if (nut[0].doc(now) == 1) gui.demCheDo++;
  if (nut[1].doc(now) == 1) gui.demStartStop++;
  if (nut[2].doc(now) == 1) gui.demChon1++;
  if (nut[3].doc(now) == 1) gui.demChon2++;
  // ACK: bấm ngắn là Xác nhận, giữ đủ 5 s là đổi quyền, thả giữa chừng thì hủy.
  nut[4].doc(now);
  giunut::KetQua k = giuAck.capNhat(nut[4].dangAn, now);
  if (k == giunut::BAM_NGAN) gui.demXacNhan++;
  if (k == giunut::DU) gui.demDoiQuyen++;
  gui.num1 = analogRead(NUM1) >> 2;
  gui.num2 = analogRead(NUM2) >> 2;
}

bool sang(uint8_t kieu, uint32_t now, bool dauTien) {
  switch (kieu) {
    case SANG_LIEN: return true;
    case NHAY_CHAM: return (now / 500) % 2;
    case NHAY_NHANH: return (now / 167) % 2;
    case LUAN_PHIEN: return ((now / 500) % 2) == dauTien;
    default: return false;
  }
}

void capNhatDen(uint32_t now, bool ketNoi) {
  if (!ketNoi) {  // Mất liên lạc: tắt xanh, vàng; đỏ nháy nhanh.
    digitalWrite(DEN_XANH, LOW);
    digitalWrite(DEN_VANG, LOW);
    digitalWrite(DEN_DO, sang(NHAY_NHANH, now, true));
    return;
  }
  digitalWrite(DEN_XANH, sang(tt.denXanh, now, true));
  digitalWrite(DEN_VANG, sang(tt.denVang, now, false));
  digitalWrite(DEN_DO, sang(tt.denDo, now, true));
}

void dongBom(char *s, uint8_t i, uint8_t b, uint8_t pwm) {
  const char *t = (b & 2) ? "KHOA" : pwm ? "CHAY" : (b & 1) ? "da chon" : "nghi";
  snprintf(s, 22, "Bom %u%s %-7s %3u", i, (b & 4) ? "*" : " ", t, pwm);
}

// Đọc nút, nhận và gửi UART. Gọi cả trong lúc vẽ OLED để không sót nút hay khung.
void phucVu() {
  static uint32_t lanGui = 0;
  uint32_t now = millis();
  docNut(now);
  while (Serial.available())
    if (boNhan.nap(Serial.read()) && boNhan.loai() == lienket::ESP_GUI) {
      uint8_t n = boNhan.duLieu()[-1];
      memset(&tt, 0, sizeof tt);  // ESP32 bản cũ gửi khung ngắn hơn, phần thiếu để 0
      memcpy(&tt, boNhan.duLieu(), n < sizeof tt ? n : sizeof tt);
      tt.thongBao[sizeof tt.thongBao - 1] = 0;
      lanNhan = now;
    }
  if (now - lanGui >= lienket::CHU_KY_MS) { lanGui = now; lienket::gui(Serial, lienket::NANO_GUI, &gui, sizeof gui); }
}

// Màn hình đếm ngược khi giữ ACK (đổi quyền) hoặc giữ BOOT trên ESP32 (đổi Wi-Fi).
void veDemNguoc(uint8_t so, bool wifi) {
  char c[2] = {(char)('0' + so), 0};
  oled.firstPage();
  do {
    oled.setFont(u8g2_font_6x10_tf);
    oled.drawStr(0, 10, wifi ? "XOA WI-FI CU" : "DOI QUYEN BANG/WEB");
    oled.drawStr(0, 63, "Tha ra la huy");
    oled.setFont(u8g2_font_logisoso32_tn);
    oled.drawStr(54, 50, c);
    phucVu();
  } while (oled.nextPage());
}

// Dòng cuối: thông báo và địa chỉ web luân phiên mỗi 2,5 s.
void dongCuoi(char *s) {
  bool luot = (millis() / 2500) % 2;
  if (tt.thongBao[0] && luot) strcpy(s, tt.thongBao);
  else if (tt.wifi == 2) strcpy_P(s, PSTR("Dang vao Wi-Fi..."));
  else if (tt.wifi == 1 && !tt.thongBao[0] && luot) strcpy_P(s, PSTR("Wi-Fi TramBom-Nhom06"));
  else if (tt.wifi) snprintf_P(s, 22, PSTR("Web %u.%u.%u.%u"), tt.ip[0], tt.ip[1], tt.ip[2], tt.ip[3]);
  else strcpy(s, tt.thongBao);
}

void veOled(bool ketNoi) {
  char d[6][22];
  if (!ketNoi) {
    strcpy(d[0], "MAT LIEN LAC ESP32");
    strcpy(d[1], "Bom da dung");
    d[2][0] = d[3][0] = d[4][0] = d[5][0] = 0;
  } else {
    snprintf(d[0], 22, "%s %s %s", tt.cheDo ? "AUTO" : "MANUAL", tt.chay ? "CHAY" : "DUNG", tt.quyen ? "TU XA" : "TAI CHO");
    snprintf(d[1], 22, "A %d.%dcm  B %d.%dcm", tt.mucA10 / 10, abs(tt.mucA10 % 10), tt.mucB10 / 10, abs(tt.mucB10 % 10));
    dongBom(d[2], 1, tt.bom1, tt.pwm1);
    dongBom(d[3], 2, tt.bom2, tt.pwm2);
    snprintf(d[4], 22, "Van %s", tt.van ? "MO" : "DONG");
    dongCuoi(d[5]);
  }
  oled.firstPage();
  do {
    oled.setFont(u8g2_font_6x10_tf);
    for (uint8_t i = 0; i < 5; i++) oled.drawStr(0, 10 + i * 11, d[i]);
    oled.drawStr(0, 63, d[5]);
    phucVu();
  } while (oled.nextPage());
}

void setup() {
  for (Nut &n : nut) pinMode(n.chan, INPUT_PULLUP);
  pinMode(DEN_XANH, OUTPUT);
  pinMode(DEN_VANG, OUTPUT);
  pinMode(DEN_DO, OUTPUT);
  Serial.begin(115200);
  oled.begin();
}

void loop() {
  static uint32_t lanVe = 0;
  static uint8_t demCu = 0;
  phucVu();
  uint32_t now = millis();
  bool ketNoi = now - lanNhan < lienket::MAT_KET_NOI_MS;
  capNhatDen(now, ketNoi);

  uint8_t demAck = giuAck.dem(now), demBoot = ketNoi ? tt.demWifi : 0;
  if (!ketNoi) demAck = 0;  // ESP32 không nghe thì giữ ACK không có tác dụng
  uint8_t dem = demAck ? demAck : demBoot;
  if (dem != demCu || now - lanVe >= 250) {
    demCu = dem;
    lanVe = now;
    if (dem) veDemNguoc(dem, !demAck);
    else veOled(ketNoi);
  }
}
