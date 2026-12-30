/* ==========================================================================
   TDHQTSX — v1.1.0-test.7 (12/12/2026)
   File: js/ban5.js — nạp sau ban4.js, trước app.js.
   Trang 1: thước cm trong Bể B; ô HS-001 / YA-001 trên thanh lệnh.
   Trang 3: ba tab con (Mốc mức & thời gian · Hiệu chuẩn · Kết nối); dòng báo khóa.
   Không đổi logic, ngưỡng hay mô phỏng.
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const SVG_NS = "http://www.w3.org/2000/svg";
  const setText = function (id, t) { const e = $(id); if (e && e.textContent !== t) e.textContent = t; };
  const mk = function (tag, attrs, txt) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (txt !== undefined) el.textContent = txt;
    return el;
  };

  // Thước cm vẽ trong lòng Bể B (cùng tỉ lệ với vùng nước: đáy 257, cao 184 = 25 cm)
  const buildRulerB = function () {
    const host = $("ruler-b");
    if (!host || host.childNodes.length) return;
    const H = (ns.CFG && ns.CFG.tankHeightCm) || 25;
    const bottom = 257, px = 184 / H;
    for (let k = 0; k <= H; k++) {
      const y = bottom - k * px;
      const major = k % 5 === 0;
      host.appendChild(mk("line", { class: "ruler-tick", x1: 873, y1: y, x2: major ? 887 : 880, y2: y }));
      if (major && k > 0 && k < H) host.appendChild(mk("text", { class: "svg-text-ruler rb-num", x: 892, y: y + 5 }, String(k)));
    }
  };

  const setSub = function (n) {
    const sec = $("page-3");
    if (!sec) return;
    sec.setAttribute("data-sub", n);
    document.querySelectorAll(".p5-tab").forEach(function (b) {
      const on = b.getAttribute("data-sub") === n;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
  };

  // Google Sheet: link lưu trong trình duyệt (localStorage), mở ở tab mới
  const GS_KEY = "tdhq_gsheet_url";
  const gsOk = function (u) { return /^https:\/\/docs\.google\.com\/spreadsheets\//.test(u); };
  const gsGet = function () { try { const u = localStorage.getItem(GS_KEY) || ""; return gsOk(u) ? u : ""; } catch (e) { return ""; } };
  const gsNote = function (msg, cls) { const n = $("gs-note"); if (n) { n.className = "cn-note" + (cls ? " " + cls : ""); n.textContent = msg; } };
  const gsOpen = function () {
    const u = gsGet();
    if (u) { window.open(u, "_blank", "noopener"); return; }
    if (ns.switchTab) ns.switchTab("page-3");
    setSub("3");
    const i = $("gs-url"); if (i) i.focus();
    gsNote("Chưa có link. Dán link Google Sheet vào ô trên rồi bấm Lưu link.", "warn");
  };


  // Chú thích nổi khi rê chuột (thay cho chữ mô tả dài)
  let tipEl = null, tipFor = null;
  const tipShow = function (t) {
    if (!tipEl) { tipEl = document.createElement("div"); tipEl.id = "tip5"; tipEl.setAttribute("role", "tooltip"); document.body.appendChild(tipEl); }
    tipFor = t;
    tipEl.textContent = t.getAttribute("data-tip");
    tipEl.style.display = "block";
    const r = t.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    let x = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    let y = r.bottom + 8;
    if (y + h > window.innerHeight - 8) y = r.top - h - 8;
    tipEl.style.left = x + "px"; tipEl.style.top = y + "px";
  };
  const tipHide = function () { if (tipEl) tipEl.style.display = "none"; tipFor = null; };
  const tipBind = function () {
    document.addEventListener("mouseover", function (e) {
      const t = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (!t) { if (tipFor) tipHide(); return; }
      if (t !== tipFor) tipShow(t);
    });
    document.addEventListener("focusin", function (e) { const t = e.target.closest && e.target.closest("[data-tip]"); if (t) tipShow(t); });
    document.addEventListener("focusout", tipHide);
    document.addEventListener("scroll", tipHide, true);
  };
  const addTip = function (el, txt, icon) {
    if (!el || !txt) return;
    if (el.getAttribute("data-tip") !== txt) el.setAttribute("data-tip", txt);
    if (icon) el.classList.add("tipi");
  };
  // Trang 3: chuyển chữ mô tả vào chú thích nổi
  const tipify = function () {
    const pg = $("page-3");
    if (!pg) return;
    pg.querySelectorAll(".cd-lab").forEach(function (lab) {
      const sm = lab.querySelector("small");
      const first = lab.firstChild;
      let tip = sm ? sm.textContent : "";
      if (first && first.nodeType === 3) {
        const m = /^(D-\d+) · (.+)$/.exec(first.nodeValue.trim());
        if (m) { first.nodeValue = m[2]; tip = m[1] + (tip ? " · " + tip : ""); }
      }
      const hi = lab.querySelector(".cd-help-i");
      if (hi) { tip = hi.getAttribute("title") || hi.getAttribute("data-t") || tip; if (hi.title) { hi.setAttribute("data-t", hi.title); hi.removeAttribute("title"); } }
      const row = lab.parentElement;
      const desc = row && row.querySelector(".cd-desc");
      if (desc) tip = desc.textContent;
      addTip(lab, tip, true);
    });
    pg.querySelectorAll(".cd4-tile").forEach(function (t) {
      const n = t.querySelector(".cd4-tname"), d = t.querySelector(".cd4-tdesc");
      if (n && d) addTip(n, d.textContent, true);
    });
    pg.querySelectorAll(".cd-subhead .cd-help-i").forEach(function (hi) {
      if (hi.title) { addTip(hi.parentElement, hi.title, true); hi.removeAttribute("title"); }
    });
    pg.querySelectorAll(".cd-act").forEach(function (b) {
      const sp = b.querySelector(".cd-act-t > span");
      if (sp) addTip(b, sp.textContent, false);
    });
    const mini = pg.querySelector(".cd-cal-read .cd-mini");
    addTip(mini, "Công thức: h = H₀ − k · d + bù lệch. d là khoảng cách siêu âm đo được.", true);
    pg.querySelectorAll(".cd4-dot[title]").forEach(function (d) { d.setAttribute("data-tip", d.title); d.removeAttribute("title"); });
    const pl = $("cd-pend-list");
    if (pl && pl.title) { pl.setAttribute("data-tip", pl.title); pl.removeAttribute("title"); }
    const sn = $("cn-save-note");
    if (sn) sn.hidden = sn.textContent.trim() === "Chưa lưu địa chỉ nào.";
  };

  ns.Ban5 = {
    init: function (state, renderAll) {
      buildRulerB();
      tipBind();
      const saved = gsGet();
      if (saved) { $("gs-url").value = saved; gsNote("Đã lưu link. Icon Google Sheet góc phải trên mở bảng tính này.", "ok"); }
      $("btn-gsheet").addEventListener("click", gsOpen);
      $("gs-open").addEventListener("click", gsOpen);
      $("gs-save").addEventListener("click", function () {
        const u = $("gs-url").value.trim();
        if (!gsOk(u)) { gsNote("Link chưa đúng. Link Google Sheet bắt đầu bằng https://docs.google.com/spreadsheets/", "bad"); return; }
        try { localStorage.setItem(GS_KEY, u); gsNote("Đã lưu link. Icon Google Sheet góc phải trên mở bảng tính này.", "ok"); }
        catch (e) { gsNote("Trình duyệt chặn lưu, chưa lưu được.", "bad"); }
      });
      document.querySelectorAll(".p5-tab").forEach(function (b) {
        b.addEventListener("click", function () { setSub(b.getAttribute("data-sub")); renderAll(); });
      });
    },

    render: function (state) {
      // Ô HS-001 / YA-001
      const hs = $("chip-hs"), ya = $("chip-ya");
      const alarm = ns.ViewTwin && ns.ViewTwin.alarmActive ? ns.ViewTwin.alarmActive(state) : false;
      setText("chip-hs-v", state.noData ? "—" : state.eStop ? "ĐANG NHẤN" : "Bình thường");
      setText("chip-ya-v", state.noData ? "—" : alarm ? "ĐANG KÊU" : "Im");
      if (hs) hs.classList.toggle("is-alarm", Boolean(state.eStop));
      if (ya) ya.classList.toggle("is-alarm", Boolean(alarm));

      // Nguồn dữ liệu: mô phỏng hay thiết bị thật
      const dev = state.protocol !== "SIM";
      document.body.classList.toggle("src-device", dev);
      setText("src-banner-h", dev ? "THIẾT BỊ THẬT" : "MÔ PHỎNG");
      setText("src-banner-t", dev ? "Số liệu từ ESP32" : "Số liệu giả lập trong trình duyệt · thử sự cố bằng nút Kịch bản");
      // Thanh trên: nhãn ngắn, chi tiết khi rê chuột
      const sp = $("top-state-pill");
      if (sp) {
        const full = sp.textContent;
        const short = full.split(" · ")[0];
        if (full !== short) sp.textContent = short;
        sp.title = "";
      }
      const lp = $("top-link-pill");
      if (lp) {
        const full = lp.textContent;
        const map = { "Mô phỏng cục bộ": "Mô phỏng", "Mất liên lạc Nano": "Mất Nano" };
        const short = map[full] || (full.indexOf("Mất mạng") === 0 ? "Mất mạng" : full);
        if (full !== short) lp.textContent = short;
        lp.removeAttribute("title"); lp.setAttribute("data-tip", full === "Mô phỏng cục bộ" ? "Số liệu giả lập ngay trong trình duyệt, chưa nối ESP32." : full);
      }
      const cb = $("cn-badge");
      if (cb && cb.textContent === "Mô phỏng cục bộ") cb.textContent = "Mô phỏng";
      const gsb = $("btn-gsheet"); if (gsb) gsb.classList.toggle("has-link", Boolean(gsGet()));

      // Trang 3: chữ mô tả → chú thích nổi; 3 bước sửa số
      tipify();
      const lockB = $("cd-lock");
      if (lockB) { const t = lockB.textContent.split(" · ")[0]; if (t !== lockB.textContent) lockB.textContent = t; }
      const lkd = state.mode !== "OFF";
      const nPend = Number(($("cd-pend-n") || {}).textContent || 0);
      const cur = lkd ? 1 : (nPend ? 3 : 2);
      [1, 2, 3].forEach(function (k) {
        const li = $("p7-s" + k); if (!li) return;
        li.classList.toggle("is-cur", k === cur);
        li.classList.toggle("is-done", k < cur);
      });

      // Dòng báo khóa trang 3
      const lk = state.mode !== "OFF";
      setText("p5-lock-msg", lk ? "Muốn sửa số: chuyển sang TẮT (bơm sẽ dừng)." : "Sửa số xong bấm Áp dụng ở thanh dưới.");
      const box = $("p5-lock");
      if (box) box.classList.toggle("is-locked", lk);
    }
  };
})(window.TDHQ);
