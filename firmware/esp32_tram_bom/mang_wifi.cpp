#include "mang_wifi.h"
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <WiFi.h>
#include <esp_wifi.h>
#include "cau_hinh.h"
#include "trang_wifi.h"

namespace mang {

namespace {
constexpr uint32_t CHO_VAO_MS = 20000;    // Thử vào mạng tối đa
constexpr uint32_t CHO_TU_NOI_MS = 20000; // Rớt mạng quá lâu thì phát lại mạng riêng
constexpr uint32_t THU_LAI_MS = 60000;
constexpr uint32_t GIU_PHAT_MS = 60000;   // Vào mạng xong vẫn phát thêm để điện thoại kịp xem IP

WebServer *w = nullptr;
DNSServer dns;
Preferences nho;

String ten, matKhau;       // Mạng đã lưu
String tenThu, mkThu;      // Mạng đang thử
bool chiPhat = false;      // Người dùng chọn không vào mạng khác
bool dangThu = false, daVao = false, dangPhat = false, dnsBat = false, mdnsBat = false, yeuCauQuet = false;
uint32_t thuLuc = 0, vaoLuc = 0, rotLuc = 0, hetThuLuc = 0;
const char *loi = "";
volatile uint8_t lyDoRot = 0;

String chuoi(const String &s) {  // Tên Wi-Fi do người khác đặt, phải thoát ký tự đặc biệt
  String o = "\"";
  for (size_t i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '"' || c == '\\') { o += '\\'; o += c; }
    else if ((uint8_t)c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); o += b; }
    else o += c;
  }
  return o + "\"";
}

void phat(bool bat) {
  if (bat && !dangPhat) {
    WiFi.mode(WIFI_AP_STA);
    WiFi.softAP(WIFI_TEN, WIFI_MAT_KHAU);
    Serial.printf("Wi-Fi: phat %s, web http://%s\n", WIFI_TEN, WiFi.softAPIP().toString().c_str());
  } else if (!bat && dangPhat) {
    WiFi.mode(WIFI_STA);
    Serial.println("Wi-Fi: ngung phat mang rieng");
  }
  dangPhat = bat;
}

// Điện thoại nối vào là tự mở trang chọn Wi-Fi. Chỉ bật khi chưa chọn mạng nào.
void moCong(bool bat) {
  if (bat && !dnsBat) dns.start(53, "*", WiFi.softAPIP());
  if (!bat && dnsBat) dns.stop();
  dnsBat = bat;
}

void thu(const String &t, const String &mk) {
  tenThu = t;
  mkThu = mk;
  if (WiFi.scanComplete() == WIFI_SCAN_RUNNING) esp_wifi_scan_stop();
  WiFi.scanDelete();
  WiFi.disconnect();
  WiFi.begin(t.c_str(), mk.length() ? mk.c_str() : nullptr);
  dangThu = true;
  daVao = false;
  lyDoRot = 0;
  thuLuc = millis();
  Serial.printf("Wi-Fi: dang vao %s\n", t.c_str());
}

const char *tenLoi() {
  switch (lyDoRot) {
    case WIFI_REASON_NO_AP_FOUND: return "Không thấy mạng này. Lại gần bộ phát rồi thử lại.";
    case WIFI_REASON_AUTH_EXPIRE: case WIFI_REASON_AUTH_FAIL:
    case WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT: case WIFI_REASON_HANDSHAKE_TIMEOUT:
      return "Không vào được, thường là sai mật khẩu.";
    default: return "Không vào được mạng này.";
  }
}

// Chỉ máy đang nối mạng riêng của trạm mới được đổi Wi-Fi.
bool tuMangRieng() { return dangPhat && w->client().localIP() == WiFi.softAPIP(); }

void apiWifi() {
  bool duoc = tuMangRieng();
  if (duoc && w->hasArg("quet") && !dangThu) yeuCauQuet = true;
  int n = WiFi.scanComplete();
  String s = "{\"duocDoi\":" + String(duoc ? "true" : "false") + ",\"dangThu\":" + String(dangThu ? "true" : "false");
  s += ",\"tenThu\":" + chuoi(tenThu) + ",\"loi\":" + chuoi(loi) + ",\"hienTai\":" + json();
  s += ",\"dangQuet\":" + String(yeuCauQuet || n == WIFI_SCAN_RUNNING ? "true" : "false") + ",\"quet\":[";
  for (int i = 0; duoc && i < n && i < 25; i++) {
    if (i) s += ",";
    int k = WiFi.encryptionType(i);
    s += "{\"ten\":" + chuoi(WiFi.SSID(i)) + ",\"song\":" + String(WiFi.RSSI(i));
    s += ",\"khoa\":" + String(k == WIFI_AUTH_OPEN ? 0 : k == WIFI_AUTH_WPA2_ENTERPRISE ? 2 : 1) + "}";
  }
  w->send(200, "application/json", s + "]}");
}

// POST /api/wifi: ten=&mk= để vào mạng, hoặc rieng=1 để chỉ dùng mạng của trạm.
void apiDoi() {
  if (!tuMangRieng()) { w->send(403, "text/plain", "Chi doi duoc khi noi vao Wi-Fi cua tram"); return; }
  if (w->hasArg("rieng")) {
    if (dangThu || daVao) WiFi.disconnect();
    dangThu = daVao = false;
    ten = matKhau = "";
    chiPhat = true;
    loi = "";
    nho.clear();
    nho.putBool("rieng", true);
    moCong(false);
    w->send(200, "text/plain", "ok");
    return;
  }
  String t = w->arg("ten"), mk = w->arg("mk");
  if (!t.length() || t.length() > 32 || mk.length() > 63 || (mk.length() && mk.length() < 8)) {
    w->send(400, "text/plain", "Ten hoac mat khau khong hop le");
    return;
  }
  loi = "";
  w->send(200, "text/plain", "ok");
  thu(t, mk);
}

void khongThay() {
  // Điện thoại tự hỏi trang kiểm tra Internet thì chuyển về trang chọn Wi-Fi.
  if (dnsBat && w->hostHeader() != WiFi.softAPIP().toString()) {
    w->sendHeader("Location", "http://" + WiFi.softAPIP().toString() + "/wifi");
    w->send(302, "text/plain", "");
  } else {
    w->send(404, "text/plain", "Khong co trang nay");
  }
}

void vaoDuoc(uint32_t now) {
  dangThu = false;
  daVao = true;
  vaoLuc = now;
  rotLuc = 0;
  loi = "";
  chiPhat = false;
  WiFi.setAutoReconnect(true);
  if (ten != tenThu || matKhau != mkThu) {  // Vào được rồi mới lưu, nên gõ sai mật khẩu không mất mạng cũ
    ten = tenThu;
    matKhau = mkThu;
    nho.clear();
    nho.putString("ten", ten);
    nho.putString("mk", matKhau);
  }
  moCong(false);
  Serial.printf("Wi-Fi: da vao %s, web http://%s hoac http://%s.local\n", ten.c_str(), WiFi.localIP().toString().c_str(), TEN_MIEN);
}

void thuHong(uint32_t now) {
  dangThu = false;
  hetThuLuc = now;
  loi = tenLoi();
  WiFi.setAutoReconnect(false);
  WiFi.disconnect();
  phat(true);
  moCong(!ten.length() && !chiPhat);
  Serial.printf("Wi-Fi: khong vao duoc %s (ma %u)\n", tenThu.c_str(), lyDoRot);
}
}  // namespace

void batDau(WebServer &web) {
  w = &web;
  nho.begin("trambom", false);
  ten = nho.getString("ten", "");
  matKhau = nho.getString("mk", "");
  chiPhat = nho.getBool("rieng", false);

  WiFi.persistent(false);
  WiFi.setHostname(TEN_MIEN);
  WiFi.setMinSecurity(WIFI_AUTH_WPA_PSK);
  WiFi.onEvent([](arduino_event_id_t, arduino_event_info_t i) {
    uint8_t r = i.wifi_sta_disconnected.reason;
    if (r != WIFI_REASON_ASSOC_LEAVE) lyDoRot = r;
  }, ARDUINO_EVENT_WIFI_STA_DISCONNECTED);

  if (ten.length()) {
    WiFi.mode(WIFI_STA);
    thu(ten, matKhau);
  } else {
    phat(true);
    moCong(!chiPhat);
    yeuCauQuet = !chiPhat;
  }
  WiFi.setSleep(false);

  web.on("/wifi", HTTP_GET, []() { w->sendHeader("Cache-Control", "no-store"); w->send_P(200, "text/html; charset=utf-8", TRANG_WIFI); });
  web.on("/api/wifi", HTTP_GET, apiWifi);
  web.on("/api/wifi", HTTP_POST, apiDoi);
  web.onNotFound(khongThay);
}

void vong() {
  uint32_t now = millis();
  if (dnsBat) dns.processNextRequest();
  if (!mdnsBat) {
    mdnsBat = MDNS.begin(TEN_MIEN);
    if (mdnsBat) MDNS.addService("http", "tcp", 80);
  }

  bool noi = WiFi.status() == WL_CONNECTED;
  if (dangThu) {
    if (noi && now - thuLuc > 300 && WiFi.SSID() == tenThu) vaoDuoc(now);
    else if (now - thuLuc > CHO_VAO_MS) thuHong(now);
    return;
  }
  if (yeuCauQuet) {
    yeuCauQuet = false;
    if (WiFi.scanComplete() != WIFI_SCAN_RUNNING) WiFi.scanNetworks(true);
  }

  if (daVao) {
    if (noi) {
      rotLuc = 0;
      if (dangPhat && now - vaoLuc > GIU_PHAT_MS && WiFi.softAPgetStationNum() == 0) phat(false);
    } else if (!rotLuc) {
      rotLuc = now ? now : 1;
    } else if (now - rotLuc > CHO_TU_NOI_MS) {  // Rớt lâu: phát mạng riêng để vẫn điều khiển được
      daVao = false;
      tenThu = ten;
      thuHong(now);
    }
    return;
  }

  // Có mạng đã lưu mà chưa vào được: thử lại mỗi phút, trừ khi đang có người dùng mạng riêng.
  if (ten.length() && now - hetThuLuc > THU_LAI_MS) {
    hetThuLuc = now;
    if (WiFi.softAPgetStationNum() == 0) thu(ten, matKhau);
  }
}

void xoa() {
  nho.clear();
  ten = matKhau = tenThu = mkThu = "";
  chiPhat = dangThu = daVao = false;
  loi = "";
  WiFi.setAutoReconnect(false);
  WiFi.disconnect();
  phat(true);
  moCong(true);
  yeuCauQuet = true;
  Serial.println("Wi-Fi: da xoa mang cu, cho chon mang moi");
}

Kieu kieu() { return dangThu ? DANG_VAO : daVao ? DA_VAO : TU_PHAT; }
IPAddress ip() { return daVao ? WiFi.localIP() : dangPhat ? WiFi.softAPIP() : IPAddress(0, 0, 0, 0); }

String json() {
  String t = dangThu ? tenThu : daVao ? ten : String(WIFI_TEN);
  return "{\"kieu\":" + String((int)kieu()) + ",\"ten\":" + chuoi(t) + ",\"ip\":\"" + ip().toString() + "\"}";
}

}  // namespace mang
