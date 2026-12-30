/* TDHQTSX — v1.1.0-test.13 (30/12/2026) — js/canh-bao.js
   Bảng cảnh báo đang có, mở bằng thanh dưới trang 1, và nút còi trên sơ đồ. */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const GOI_Y = {
    "Phao cao A": "Van hồi bị đóng để bể A không tràn.",
    "Qua tai": "Nước vào bể A nhanh hơn bơm rút.",
    "Bom 1 hong": "Bơm chạy mà không thấy nước ra. Kiểm nước trong bể, dây bơm, FT-102.",
    "Bom 2 hong": "Bơm chạy mà không thấy nước ra. Kiểm nước trong bể, dây bơm, FT-102.",
    "Hai bom hong": "Hai bơm đều không ra nước. Kiểm nguồn 12 V và FT-102.",
    "Khong co nuoc ra": "Hai bơm chạy mà không có nước. Kiểm nguồn 12 V và FT-102.",
    "Be B day": "Van hồi tự mở để xả về bể A. Chờ phao B nhả.",
    "A cao va B day": "Cả hai bể đầy, phải xả bớt nước bằng tay.",
    "Loi cam bien muc": "Siêu âm bể A mất sóng hoặc lệch với phao. Xem số đo ở trang Cài đặt.",
    "Mat lien lac Nano": "Kiểm dây D0, D1 và GND giữa hai bo.",
    "Qua dong": "Kiểm bơm kẹt hoặc dây chập.",
    "Dung khan": "Nhả nút HS-001.",
    "Loi do dong": "Có nước ra mà không đo được dòng. Kiểm INA3221.",
    "Loi phan dung chung": "Hai bơm lỗi giống nhau. Kiểm FT-102 và nguồn 12 V.",
    "Van mo xa B": "Van tự đóng khi bể B hạ.",
    "Nghi van hoi khong kin": "Van đã đóng mà FT-101 vẫn thấy nước."
  };
  let S = null, rerender = null, mo = false;

  const nhan = function (s) {
    if (s.dang === false) return "Đã hết, chờ xác nhận";
    if (s.chan) return "Đang chặn bơm";
    return s.chuaXacNhan ? "Chưa xác nhận" : "Chỉ cảnh báo";
  };
  const dat = function (m) { mo = m; rerender(); };

  ns.CanhBao = {
    dangMo: function () { return mo; },
    moDong: function () { dat(!mo); },
    init: function (state, renderAll) {
      S = state; rerender = renderAll;
      $("cb-bang").addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (ev.target.closest("[data-cb-dong]")) dat(false);
        else if (ev.target.closest("[data-cb-xn]")) $("btn-reset").click();
        else if (ev.target.closest("[data-cb-nk]")) ns.switchTab("page-2");
      });
      window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && mo && !S.popoverNode) dat(false); });
      const loa = $("nut-loa");
      const bam = function () {
        const keu = ns.ViewTwin.alarmActive(S);  // Đang kêu thì tắt, đang im thì cho kêu
        if (S.protocol === "SIM") { S.coiTay = !keu; S.coiIm = keu; rerender(); } else ns.ESP.coi(!keu);
      };
      loa.addEventListener("click", bam);
      $("chip-ya").addEventListener("click", bam);  // Điện thoại: icon trên sơ đồ quá nhỏ
      loa.addEventListener("keydown", function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); bam(); } });
    },
    render: function (state) {
      const bang = $("cb-bang"), khung = $("svg-stage");
      if (bang.hidden === mo) bang.hidden = !mo;
      khung.classList.toggle("co-cb", mo);
      if (mo) {
        const a = ns.canhBaoDangCo(state).filter(function (x) { return x.c !== "info"; });
        const gan = state.logs.filter(function (l) { return l.level === "alarm" || l.level === "warn"; }).slice(0, 5);
        const html = '<header><b>Cảnh báo đang có (' + (state.noData ? "–" : a.length) + ')</b><button type="button" class="popover-close" data-cb-dong aria-label="Đóng">×</button></header><div class="cb-ds">' +
          (state.noData ? '<p class="cb-trong">Chưa có số liệu từ ESP32.</p>' : !a.length ? '<p class="cb-trong ok">Không có cảnh báo.</p>' : a.map(function (x) {
            if (!x.sc) return '<div class="cb-o ' + x.c + '"><b>' + x.t + "</b></div>";
            return '<div class="cb-o ' + x.c + '"><b>' + ns.escHtml(ns.ESP.tenSuCo(x.sc.ten)) + "</b><i>" + nhan(x.sc) + "</i><span>" + (GOI_Y[x.sc.ten] || "") + "</span></div>";
          }).join("")) +
          (a.length ? '<button type="button" class="btn btn-sm btn-primary" data-cb-xn>Xác nhận, tắt còi</button>' : "") +
          '<h4>Vừa xảy ra</h4>' + (gan.length ? gan.map(function (l) { return '<div class="cb-nk"><time>' + l.time + "</time><span>" + l.msg + "</span></div>"; }).join("") : '<p class="cb-trong">Chưa có.</p>') +
          '</div><footer><button type="button" class="pa-link" data-cb-nk>Xem nhật ký đầy đủ ›</button></footer>';
        if (bang._h !== html) { bang.innerHTML = html; bang._h = html; }
      }
      const loa = $("nut-loa"), keu = ns.ViewTwin.alarmActive(state);
      loa.classList.toggle("keu", keu);
      loa.classList.toggle("khoa", state.protocol !== "SIM" && !ns.ESP.moi());
      loa.setAttribute("aria-pressed", String(keu));
      const t = !keu ? "Còi đang im. Bấm để cho còi kêu." : state.coiTay ? "Còi đang kêu do bấm nút. Bấm để tắt." : "Còi đang kêu vì có cảnh báo. Bấm để tắt còi, cảnh báo vẫn hiện.";
      const c = $("loa-chu"), ct = state.noData ? "CÒI" : keu ? "CÒI KÊU" : "CÒI IM";
      if (c.textContent !== ct) c.textContent = ct;
      if ($("loa-ghi").textContent !== t) { $("loa-ghi").textContent = t; loa.setAttribute("aria-label", t); }
    }
  };
})(window.TDHQ);
