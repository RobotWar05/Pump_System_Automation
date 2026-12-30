/* ==========================================================================
   TDHQTSX — V3 · BẢN SỬA 3 (21/11/2026)
   File: js/ban3.js
   Purpose: Trang 1 — dải cảnh báo đang có + nút "Kịch bản thử" trong thanh lệnh.
            Trang 2 — chuyển Biểu đồ / Bảng ghi, lọc nhật ký.
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };

  // Danh sách cảnh báo/sự cố ĐANG CÓ (không phải lịch sử)
  const activeAlarms = function (s) {
    if (s.protocol !== "SIM") return ns.ESP.canhBao();
    const a = [];
    if (s.latch) a.push({ c: "bad", t: s.latch + " · " + ({ E2: "Hai bơm lỗi", E3: "Bể B đầy", E4: "Không có nước ra", E5: "Lỗi tín hiệu mức A", E6: "Mất liên lạc Nano", E7: "Quá dòng", E8: "Dừng khẩn" }[s.latch] || "Sự cố") + " — cần XÁC NHẬN" });
    if (s.eStop && s.latch !== "E8") a.push({ c: "bad", t: "Nút dừng khẩn đang nhấn" });
    if (s.simP1Fault) a.push({ c: "bad", t: "E1 · Bơm 1 lỗi, đã khóa" });
    if (s.lshh101) a.push({ c: "warn", t: "W1 · Phao cao bể A" });
    if (s.auto && s.auto.overloadValve) a.push({ c: "warn", t: "W2 · Quá tải, van hồi đóng" });
    if (s.simFt101) a.push({ c: "warn", t: "W3 · Lỗi lưu lượng hồi FT-101" });
    if (s.simNetLoss) a.push({ c: "info", t: "I2 · Mất mạng giám sát (trạm vẫn chạy)" });
    if (s.errNoise || s.errOffset || s.errFlow) a.push({ c: "info", t: "Đang bật sai số đo (kịch bản R)" });
    return a;
  };

  ns.canhBaoDangCo = activeAlarms;

  ns.Ban3 = {
    init: function (state, renderAll) {
      // Bản 4: nút "Kịch bản" do app.js xử lý trực tiếp (một chỗ mở duy nhất)
      const strip = $("p1-alarms");
      if (strip) strip.addEventListener("click", function (ev) {
        if (ev.target.closest("[data-goto-log]")) ns.switchTab("page-2");
        else ns.CanhBao.moDong();
      });
      document.addEventListener("click", function (ev) {
        const v = ev.target.closest("[data-p2view]");
        if (v) {
          $("p2-main").setAttribute("data-view", v.getAttribute("data-p2view"));
          document.querySelectorAll("[data-p2view]").forEach(function (b) { b.classList.toggle("active", b === v); });
          renderAll();
          return;
        }
        const f = ev.target.closest("[data-logf]");
        if (f) {
          state.logFilter = f.getAttribute("data-logf");
          document.querySelectorAll("[data-logf]").forEach(function (b) { b.classList.toggle("active", b === f); });
          renderAll();
        }
      });
    },

    render: function (state) {
      const strip = $("p1-alarms");
      if (!strip || state.activeTab !== "page-1") return;
      const a = activeAlarms(state), kn = ns.ESP.trangThai();
      const worst = a.some(function (x) { return x.c === "bad"; }) ? "bad" : a.some(function (x) { return x.c === "warn"; }) ? "warn" : "";
      const mo = ns.CanhBao.dangMo();
      const html = '<button type="button" class="pa-title" id="pa-mo" aria-expanded="' + mo + '" aria-controls="cb-bang"><i class="pa-mui">' + (mo ? "▾" : "▸") + '</i>Cảnh báo đang có <span class="pa-count ' + worst + '">' + (state.noData ? "–" : a.filter(function (x) { return x.c !== "info"; }).length) + "</span></button>" +
        '<span class="pa-list">' + (a.length ? a.map(function (x) { return '<span class="pa-item ' + x.c + '">' + x.t + "</span>"; }).join("") : state.noData ? '<span class="pa-item bad">Chưa có số liệu từ ESP32</span>' : '<span class="pa-ok">Không có cảnh báo · hệ thống bình thường</span>') + "</span>" +
        (state.protocol !== "SIM"
          ? (kn.tt === "ok" ? '<span class="pa-src sim">Số thật từ ESP32 · ' + kn.gio + "</span>"
            : kn.tt === "cho" ? '<span class="pa-src dev">Đang nối ESP32</span>'
            : '<span class="pa-src dev">Mất kết nối' + (kn.gio ? " · số cuối lúc " + kn.gio : "") + " · nối Wi-Fi " + ns.escHtml(ns.ESP.noiLai()) + "</span>")
          : '<span class="pa-src sim">Nguồn: mô phỏng</span>') +
        '<button type="button" class="pa-link" data-goto-log>Xem nhật ký ›</button>';
      if (strip._h !== html) { strip.innerHTML = html; strip._h = html; }
    }
  };
})(window.TDHQ);
