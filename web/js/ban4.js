/* ==========================================================================
   TDHQTSX — V3 · BẢN SỬA 4 (21/11/2026)
   File: js/ban4.js — nạp sau ban3.js, trước app.js.
   Trang 1: chú thích trạng thái ở huy hiệu thanh đầu trang; khóa nút điều khiển
            khi nguồn dữ liệu là "Thiết bị ESP32" (Q-01).
   Trang 3: khối "Cài đặt nâng cao" thu gọn / mở; khối Kết nối (mục 13):
            nguồn dữ liệu, địa chỉ IP + cổng lưu localStorage, kiểm tra kết nối
            và trạng thái. Gọi API ở js/esp32.js.
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const LS_KEY = "tdhq_v3_esp32";
  const P1_CONTROLS = "#fo-card .mode-switch-btn, #btn-start, #btn-stop, #btn-reset, #btn-estop, #btn-scn";
  let S = null;
  let rerender = null;

  const hms = function () { return new Date().toTimeString().split(" ")[0]; };
  const setText = function (id, t) { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };

  // ---------------- Kiểm tra định dạng IP / cổng ----------------
  const ipError = function (v) {
    if (v === "") return "Nhập địa chỉ IP, ví dụ 192.168.4.1";
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v);
    if (!m) return "IP sai định dạng — cần 4 số cách nhau bằng dấu chấm";
    for (let i = 1; i <= 4; i++) {
      if (Number(m[i]) > 255) return "Mỗi số trong IP phải từ 0 đến 255";
      if (m[i].length > 1 && m[i][0] === "0") return "Không viết số 0 ở đầu (ví dụ 192.168.4.1)";
    }
    return "";
  };
  const portError = function (v) {
    if (!/^\d{1,5}$/.test(v)) return "Cổng phải là số nguyên 1 – 65535";
    const n = Number(v);
    return n >= 1 && n <= 65535 ? "" : "Cổng phải là số nguyên 1 – 65535";
  };
  const showErr = function (inputId, errId, msg) {
    const i = $(inputId), e = $(errId);
    if (i) { i.classList.toggle("is-bad", Boolean(msg)); i.setAttribute("aria-invalid", msg ? "true" : "false"); }
    if (e) e.textContent = msg;
  };
  // Báo ngay khi gõ; ô IP còn trống thì chưa báo (chỉ báo khi bấm Lưu)
  const liveCheck = function () {
    const ip = $("cn-ip").value.trim(), port = $("cn-port").value.trim();
    showErr("cn-ip", "cn-ip-err", ip === "" ? "" : ipError(ip));
    showErr("cn-port", "cn-port-err", portError(port));
  };

  const loadSaved = function () {
    try {
      const raw = window.localStorage.getItem(LS_KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (o && typeof o.ip === "string" && !ipError(o.ip) && !portError(String(o.port))) return o;
    } catch (e) { /* localStorage bị chặn hoặc dữ liệu hỏng: bỏ qua */ }
    return null;
  };

  const save = function () {
    const ip = $("cn-ip").value.trim(), port = $("cn-port").value.trim();
    const e1 = ipError(ip), e2 = portError(port);
    showErr("cn-ip", "cn-ip-err", e1);
    showErr("cn-port", "cn-port-err", e2);
    const note = $("cn-save-note");
    if (e1 || e2) { note.className = "cn-note bad"; note.textContent = "Chưa lưu — sửa ô báo đỏ."; return; }
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify({ ip: ip, port: Number(port), savedAt: hms() }));
      note.className = "cn-note ok";
      note.textContent = "Đã lưu " + ip + ":" + port + " lúc " + hms() + " (chỉ trong trình duyệt này).";
    } catch (e) {
      note.className = "cn-note bad";
      note.textContent = "Trình duyệt chặn lưu (localStorage) — chưa lưu được.";
    }
  };

  // ---------------- Khóa nút trang 1 khi nguồn là Thiết bị ----------------
  const lockPage1 = function (dev) {
    // Nguồn thiết bị: js/esp32.js quyết định nút nào bấm được. Về mô phỏng thì trả nút như cũ.
    if (!dev) document.querySelectorAll(P1_CONTROLS).forEach(function (b) {
      if (b.dataset.t0 === undefined) b.dataset.t0 = b.getAttribute("title") || "";
      if (b.disabled) b.disabled = false;
      if ((b.getAttribute("title") || "") !== b.dataset.t0) b.setAttribute("title", b.dataset.t0);
    });
    const tb = $("fo-card");
    if (tb) tb.classList.toggle("is-locked", dev);
    if (dev) {
      const dock = $("scn-dock");
      if (dock && dock.getAttribute("data-mode") !== "collapsed") { const c = $("scn-btn-collapse"); if (c) c.click(); }
    }
  };

  ns.Ban4 = {
    init: function (state, renderAll) {
      S = state; rerender = renderAll;

      // Khối Cài đặt nâng cao
      const advBtn = $("cd-adv-btn");
      if (advBtn) advBtn.addEventListener("click", function () {
        const card = $("cd-adv"), body = $("cd-adv-body");
        const open = card.getAttribute("data-open") !== "true";
        card.setAttribute("data-open", open ? "true" : "false");
        body.hidden = !open;
        advBtn.setAttribute("aria-expanded", open ? "true" : "false");
        advBtn.textContent = open ? "Thu gọn" : "Mở cài đặt nâng cao";
        rerender();
      });

      // Kết nối
      const saved = loadSaved();
      if (saved) {
        $("cn-ip").value = saved.ip;
        $("cn-port").value = String(saved.port);
        const n = $("cn-save-note");
        n.className = "cn-note ok";
        n.textContent = "Đã lưu " + saved.ip + ":" + saved.port + (saved.savedAt ? " lúc " + saved.savedAt : "") + " (chỉ trong trình duyệt này).";
      }
      ["cn-ip", "cn-port"].forEach(function (id) { $(id).addEventListener("input", liveCheck); });
      $("cn-save").addEventListener("click", save);
      $("cn-test").addEventListener("click", function () { ns.ESP.kiemTra(); });
      document.querySelectorAll("[data-src]").forEach(function (b) {
        b.addEventListener("click", function () {
          ns.ESP.nguon(b.getAttribute("data-src") === "DEVICE");
        });
      });
    },

    render: function (state) {
      S = state;
      const dev = state.protocol !== "SIM";

      // Chú thích của huy hiệu trạng thái (thay khối TRẠNG THÁI cũ)
      const pill = $("top-state-pill");
      if (pill) {
        setText("top-state-tip-h", pill.textContent);
        setText("top-state-tip-t", dev ? (state.noData ? "Chưa nhận được số liệu từ ESP32." : "Số liệu thật từ ESP32.") : (state.statusMessage || "—"));
      }

      lockPage1(dev);

      // Kết nối
      document.querySelectorAll("[data-src]").forEach(function (b) {
        const on = (b.getAttribute("data-src") === "DEVICE") === dev;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
      const badge = $("cn-badge");
      const kn = ns.ESP.trangThai();
      if (badge) {
        badge.className = "badge " + (!dev ? "badge-info" : kn.tt === "ok" ? "badge-ok" : "badge-warn");
        setText("cn-badge", !dev ? "Mô phỏng cục bộ" : kn.tt === "ok" ? "Đã nối" : kn.tt === "cho" ? "Đang nối" : "Mất kết nối");
      }
      setText("cn-src-note", dev ? "Số liệu và lệnh đi thẳng với ESP32." : "Nút điều khiển trang Vận hành dùng được (chỉ tác động mô phỏng).");
      const dotCls = function (id, c) { const e = $(id); if (e && e.className !== "conn-dot " + c) e.className = "conn-dot " + c; };
      if (dev) {
        const ok = kn.tt === "ok";
        const nano = ok && (kn.d.nano !== undefined ? kn.d.nano : !kn.d.suCo.some(function (x) { return x.ten === "Mat lien lac Nano"; }));
        const kd = ok && kn.d.coDay === false;
        setText("cn-esp", ok ? (kn.d.wifi ? kn.d.wifi.ip : "Đã nối") + " · trễ " + kn.tre + " ms" : "Không trả lời");
        setText("cn-nano", ok ? (kd ? "Chưa cắm" : nano ? "Bình thường" : "Mất liên lạc") : "—");
        const wf = ok ? kn.d.wifi : null;
        setText("cn-wifi", !wf ? "—" : wf.kieu === 2 ? "Đang vào " + wf.ten : wf.ten);
        setText("cn-last", kn.gio || "—");
        dotCls("cn-dot-esp", ok ? "ok" : "bad"); dotCls("cn-dot-nano", ok ? (kd ? "idle" : nano ? "ok" : "bad") : "idle"); dotCls("cn-dot-last", ok ? "ok" : "bad"); dotCls("cn-dot-wifi", wf ? "ok" : "idle"); $("cn-doi-wifi").hidden = !wf;
      } else {
        setText("cn-esp", "Không dùng · đang mô phỏng");
        setText("cn-nano", state.simUartFault ? "Mô phỏng · mất liên lạc" : "Mô phỏng · bình thường");
        setText("cn-last", hms() + " · mô phỏng");
        dotCls("cn-dot-esp", "idle"); dotCls("cn-dot-nano", state.simUartFault ? "bad" : "idle"); dotCls("cn-dot-last", "idle"); dotCls("cn-dot-wifi", "idle"); setText("cn-wifi", "—"); $("cn-doi-wifi").hidden = true;
      }
    }
  };
})(window.TDHQ);
