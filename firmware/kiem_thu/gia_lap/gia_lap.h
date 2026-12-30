// Wi-Fi, DNS, NVS và WebServer giả để thử mang_wifi.cpp trên máy tính.
#pragma once
#include <cstdarg>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <cstdlib>
#include <functional>
#include <map>
#include <string>
#include <vector>
#define PROGMEM
extern uint32_t gio; inline uint32_t millis() { return gio; }
struct String : std::string {
  String() {} String(const char *s) : std::string(s) {} String(const std::string &s) : std::string(s) {}
  explicit String(int v) : std::string(std::to_string(v)) {} explicit String(unsigned v) : std::string(std::to_string(v)) {} explicit String(unsigned long v) : std::string(std::to_string(v)) {}
  String(float v, int n) { char b[32]; snprintf(b, 32, "%.*f", n, v); assign(b); } int toInt() const { return atoi(c_str()); }
  String &operator+=(const char *s) { append(s); return *this; } String &operator+=(char c) { push_back(c); return *this; }
  String &operator+=(const String &s) { append(s); return *this; }
};
inline String operator+(const String &a, const String &b) { return String((std::string)a + (std::string)b); }
inline String operator+(const String &a, const char *b) { return String((std::string)a + b); }
inline String operator+(const char *a, const String &b) { return String(a + (std::string)b); }
struct IPAddress { uint8_t b[4]; IPAddress(int a = 0, int c = 0, int d = 0, int e = 0) : b{(uint8_t)a, (uint8_t)c, (uint8_t)d, (uint8_t)e} {}
  uint8_t operator[](int i) const { return b[i]; } bool operator==(const IPAddress &o) const { return !memcmp(b, o.b, 4); }
  String toString() const { char s[20]; snprintf(s, 20, "%u.%u.%u.%u", b[0], b[1], b[2], b[3]); return s; } };
struct { void begin(int) {} void printf(const char *, ...) {} void println(const char * = "") {} } inline Serial;
enum { WIFI_STA = 1, WIFI_AP_STA = 3, WL_CONNECTED = 3, WL_DISCONNECTED = 6, WIFI_SCAN_RUNNING = -1, WIFI_AUTH_OPEN = 0, WIFI_AUTH_WPA_PSK = 2, WIFI_AUTH_WPA2_ENTERPRISE = 5,
  WIFI_REASON_AUTH_EXPIRE = 2, WIFI_REASON_ASSOC_LEAVE = 8, WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT = 15, WIFI_REASON_NO_AP_FOUND = 201, WIFI_REASON_AUTH_FAIL = 202, WIFI_REASON_HANDSHAKE_TIMEOUT = 204 };
typedef int arduino_event_id_t; struct arduino_event_info_t { struct { uint8_t reason; } wifi_sta_disconnected; }; enum { ARDUINO_EVENT_WIFI_STA_DISCONNECTED = 1 };
struct WiFiGia {
  std::map<std::string, std::string> song{{"Nha", "12345678"}, {"Mo", ""}};  // Mạng đang phát quanh đây
  std::string ssid, pass; bool muon = false, tuNoi = true, ap = false; int khach = 0, trangThai = WL_DISCONNECTED, quet = -2; uint32_t xongLuc = 0, soLanBegin = 0;
  std::function<void(arduino_event_id_t, arduino_event_info_t)> ev;
  void chay() {  // Sóng thật: vào mạng mất 2 s
    bool dung = song.count(ssid) && song[ssid] == pass;
    if (trangThai == WL_CONNECTED && !song.count(ssid)) { trangThai = WL_DISCONNECTED; muon = tuNoi; xongLuc = gio + 2000; }
    if (muon && gio >= xongLuc && trangThai != WL_CONNECTED) {
      if (dung) trangThai = WL_CONNECTED;
      else { arduino_event_info_t i{{(uint8_t)(song.count(ssid) ? 15 : 201)}}; ev(1, i); xongLuc = gio + 2000; }
    }
  }
  void mode(int m) { if (m == WIFI_STA) { ap = false; khach = 0; } } void softAP(const char *, const char *) { ap = true; } IPAddress softAPIP() { return {192, 168, 4, 1}; }
  IPAddress localIP() { return trangThai == WL_CONNECTED ? IPAddress(192, 168, 1, 57) : IPAddress(); }
  int softAPgetStationNum() { return khach; } void disconnect() { muon = false; trangThai = WL_DISCONNECTED; }
  void begin(const char *s, const char *p) { ssid = s; pass = p ? p : ""; muon = true; trangThai = WL_DISCONNECTED; xongLuc = gio + 2000; soLanBegin++; }
  int status() { return trangThai; } String SSID() { return ssid; } String SSID(int i) { auto it = song.begin(); std::advance(it, i); return it->first; }
  int RSSI(int) { return -50; } int encryptionType(int i) { return song[SSID(i)].empty() ? 0 : 3; }
  int scanComplete() { return quet; } void scanNetworks(bool) { quet = song.size(); } void scanDelete() { quet = -2; }
  void persistent(bool) {} void setHostname(const char *) {} void setMinSecurity(int) {} void setSleep(bool) {} void setAutoReconnect(bool b) { tuNoi = b; }
  template <class F> void onEvent(F f, int) { ev = f; }
};
extern WiFiGia WiFi;
struct DNSServer { static inline bool bat = false; void start(int, const char *, IPAddress) { bat = true; } void stop() { bat = false; } void processNextRequest() {} };
struct { bool begin(const char *) { return true; } void addService(const char *, const char *, int) {} } inline MDNS;
struct Preferences { static inline std::map<std::string, std::string> o; void begin(const char *, bool) {} void clear() { o.clear(); }
  String getString(const char *k, const char *d) { return o.count(k) ? String(o[k]) : String(d); } void putString(const char *k, const String &v) { o[k] = v; }
  bool getBool(const char *k, bool d) { return o.count(k) ? o[k] == "1" : d; } void putBool(const char *k, bool v) { o[k] = v ? "1" : "0"; }
  uint8_t getUChar(const char *k, uint8_t d) { return o.count(k) ? o[k][0] : d; } size_t putUChar(const char *k, uint8_t v) { o[k] = std::string(1, (char)v); return 1; }
  size_t getBytesLength(const char *k) { return o.count(k) ? o[k].size() : 0; } size_t getBytes(const char *k, void *p, size_t n) { memcpy(p, o[k].data(), n); return n; }
  size_t putBytes(const char *k, const void *p, size_t n) { o[k] = std::string((const char *)p, n); return n; } };
enum { HTTP_GET, HTTP_POST };
struct KhachGia { IPAddress ip; IPAddress localIP() { return ip; } };
struct WebServer { WebServer(int = 80) {} void handleClient() {} void begin() {} template <class T> void serveStatic(const char *, T &, const char *, const char *) {}
  std::map<std::string, std::function<void()>> h; std::map<std::string, std::string> a; IPAddress tu{192, 168, 4, 1}; int ma = 0; std::string tra, host = "192.168.4.1", chuyen;
  void on(const char *u, int m, std::function<void()> f) { h[(m ? "P" : "G") + std::string(u)] = f; } void onNotFound(std::function<void()> f) { h["404"] = f; }
  KhachGia client() { return {tu}; } bool hasArg(const char *k) { return a.count(k); } String arg(const char *k) { return a.count(k) ? String(a[k]) : String(""); } String hostHeader() { return host; }
  void sendHeader(const char *k, const String &v) { if (!strcmp(k, "Location")) chuyen = v; } void send(int m, const char *, const String &s) { ma = m; tra = s; } void send_P(int m, const char *, const char *s) { ma = m; tra = s; }
  int goi(const char *k, std::map<std::string, std::string> x = {}) { a = x; chuyen = ""; h[k](); return ma; } };
