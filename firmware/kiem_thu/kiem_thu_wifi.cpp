// Thử phần Wi-Fi với mạng giả: g++ -std=c++17 -Igia_lap kiem_thu_wifi.cpp
#include "gia_lap/gia_lap.h"
#include "../esp32_tram_bom/mang_wifi.cpp"
uint32_t gio = 0;
WiFiGia WiFi;
int loi_ = 0;
void kiem(bool dk, const char *ten) { printf("%s %s\n", dk ? "DAT " : "SAI ", ten); if (!dk) loi_++; }
void chay(float giay) { for (uint32_t het = gio + (uint32_t)(giay * 1000); gio < het; gio += 50) { WiFi.chay(); mang::vong(); } }
bool co(WebServer &w, const char *s) { return w.tra.find(s) != std::string::npos; }
int main() {
  WebServer w;
  mang::batDau(w); chay(1);
  kiem(WiFi.ap && DNSServer::bat && mang::kieu() == mang::TU_PHAT, "Lan dau: phat Wi-Fi rieng, tu mo trang chon mang");
  w.host = "captive.apple.com"; kiem(w.goi("404") == 302 && w.chuyen == "http://192.168.4.1/wifi", "Dien thoai hoi mang: chuyen ve trang chon"); w.host = "192.168.4.1";
  w.goi("G/api/wifi"); kiem(co(w, "\"ten\":\"Nha\"") && co(w, "\"khoa\":0"), "Co danh sach mang");
  WiFi.khach = 1;
  kiem(w.goi("P/api/wifi", {{"ten", "Nha"}, {"mk", "123"}}) == 400, "Mat khau ngan: tu choi");
  w.goi("P/api/wifi", {{"ten", "Nha"}, {"mk", "saisaisai"}}); chay(1); kiem(mang::kieu() == mang::DANG_VAO, "Dang vao mang"); chay(21);
  w.goi("G/api/wifi"); kiem(co(w, "sai mật khẩu") && Preferences::o.empty() && WiFi.ap, "Sai mat khau: bao loi, khong luu, van con mang rieng");
  w.goi("P/api/wifi", {{"ten", "La"}, {"mk", "12345678"}}); chay(21); w.goi("G/api/wifi"); kiem(co(w, "Không thấy mạng"), "Khong thay mang: bao dung");
  w.goi("P/api/wifi", {{"ten", "Nha"}, {"mk", "12345678"}}); chay(3); w.goi("G/api/wifi");
  kiem(mang::kieu() == mang::DA_VAO && co(w, "192.168.1.57") && Preferences::o["ten"] == "Nha" && !DNSServer::bat, "Vao duoc: luu mang, hien IP moi");
  kiem(!co(w, "12345678"), "API khong lo mat khau");
  chay(90); kiem(WiFi.ap, "Con dien thoai thi chua tat mang rieng"); WiFi.khach = 0; chay(1); kiem(!WiFi.ap, "Het dien thoai thi tat mang rieng");
  w.tu = IPAddress(192, 168, 1, 57); kiem(w.goi("P/api/wifi", {{"ten", "X"}}) == 403, "May khac trong mang nha khong doi duoc Wi-Fi");
  WiFi.song.erase("Nha"); chay(10); kiem(!WiFi.ap, "Rot mang ngan: cho tu noi"); WiFi.song["Nha"] = "12345678"; chay(5); kiem(mang::kieu() == mang::DA_VAO, "Tu noi lai");
  WiFi.song.erase("Nha"); chay(25); kiem(WiFi.ap && mang::kieu() == mang::TU_PHAT && !DNSServer::bat, "Rot lau: phat lai mang rieng");
  w.tu = IPAddress(192, 168, 4, 1); WiFi.khach = 1; uint32_t n = WiFi.soLanBegin; chay(150); kiem(WiFi.soLanBegin == n, "Dang co nguoi dung mang rieng: khong thu lai lam rot");
  WiFi.khach = 0; WiFi.song["Nha"] = "12345678"; chay(70); kiem(mang::kieu() == mang::DA_VAO, "Mang cu co lai: tu vao");
  mang::xoa(); chay(1); kiem(WiFi.ap && DNSServer::bat && Preferences::o.empty() && mang::kieu() == mang::TU_PHAT, "Giu BOOT: xoa mang cu, cho chon mang moi");
  chay(200); kiem(mang::kieu() == mang::TU_PHAT, "Xoa roi khong tu vao lai mang cu");
  w.goi("P/api/wifi", {{"rieng", "1"}}); chay(1); kiem(WiFi.ap && !DNSServer::bat && Preferences::o["rieng"] == "1", "Chi dung Wi-Fi cua tram");
  w.goi("P/api/wifi", {{"ten", "Mo"}, {"mk", ""}}); chay(3); kiem(mang::kieu() == mang::DA_VAO && Preferences::o.count("rieng") == 0, "Mang khong mat khau: vao duoc");
  WiFi.disconnect(); WiFi.ap = false; mang::dangPhat = false; mang::daVao = false; WiFi.song.erase("Mo"); mang::batDau(w); chay(2); kiem(mang::kieu() == mang::DANG_VAO && !WiFi.ap, "Khoi dong lai: vao mang da luu");
  chay(20); kiem(WiFi.ap, "Khong co mang da luu: phat mang rieng");
  printf("\n%s: %d loi\n", loi_ ? "CON LOI" : "TAT CA DAT", loi_); return loi_;
}
