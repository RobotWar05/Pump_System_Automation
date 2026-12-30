/* TDHQTSX — v1.1.0-test.13 (30/12/2026) — js/cai-dat-that.js
   Trang 3 khi nối ESP32 thật: đọc và sửa thông số qua /api/cai_dat. ESP32 kiểm lại rồi mới lưu. */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const AUTO = [
    ["mucBatDau", "Bắt đầu bơm khi bể A lên", "cm"], ["choBatDau", "Chờ trước khi bơm", "giây"],
    ["mucThem", "Thêm bơm thứ hai khi lên", "cm"], ["mucBot", "Tắt bơm thứ hai khi xuống", "cm"],
    ["mucDung", "Dừng bơm khi xuống", "cm"], ["choDung", "Chờ trước khi dừng", "giây"], ["doiBom", "Đổi bơm chính sau", "giờ"]
  ];
  const BV = [["quaDong", "Ngắt khi dòng tổng quá", "A"], ["khongNuoc", "Báo không có nước ra sau", "giây"]];
  const PHAO = [["Phao cạn bể A", "lsll101"], ["Phao cao bể A", "lshh101"], ["Phao đầy bể B", "lshh102"]];
  const BE = [["A", "mA"], ["B", "mB"]];
  let S = null, rerender = null;
  let D = null, cu = false, dangDoc = false, lanDoc = 0, dangLuu = false, hoi = -1;
  const sua = {};               // Ô đang sửa, chưa lưu: {khóa: chữ người dùng gõ}
  let tin = null;               // {t, c, den}

  const so = function (t) { t = String(t).trim().replace(",", "."); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : NaN; };
  const chu = function (v) { return String(Math.round(v * 100) / 100).replace(".", ","); };
  const khoang = function (k) { return D.khoang[k] || D.khoang.cao; };
  const hong = function (k) { const v = so(sua[k]), r = khoang(k); return !(v >= r[0] && v <= r[1]); };
  const dangChay = function () { const d = ns.ESP.trangThai().d; return Boolean(d) && (d.chay || d.pwm[0] > 0 || d.pwm[1] > 0); };
  const bao = function (t, c) { tin = { t: t, c: c, den: Date.now() + 8000 }; rerender(); };

  const o = function (k, ten, dv) {
    return '<label class="t3-hang"><span>' + ten + '</span><input class="cd-in" data-t3="' + k + '" inputmode="decimal" autocomplete="off"/><em>' + dv + "</em></label>";
  };
  const dung = function () {
    $("t3-muc").innerHTML = BE.map(function (b, i) {
      return '<section class="t3-be"><div class="t3-dau"><b>Bể ' + b[0] + '</b><strong id="t3-h' + i + '">—</strong></div>' +
        '<div class="t3-hang"><span>Đầu dò đang đo được</span><b class="t3-do" id="t3-d' + i + '">—</b><em>cm</em></div>' +
        o("cao" + b[0], "Đầu dò cách đáy bể", "cm") +
        '<div class="t3-can"><span id="t3-n' + i + '"></span><button type="button" class="btn btn-sm" data-t3-hoi="' + i + '">Bể đang cạn, đặt về 0</button>' +
        '<button type="button" class="btn btn-sm btn-primary" data-t3-can="' + i + '">Đúng, đặt về 0</button><button type="button" class="btn btn-sm" data-t3-thoi>Thôi</button></div></section>';
    }).join("");
    $("t3-auto").innerHTML = AUTO.map(function (x) { return o(x[0], x[1], x[2]); }).join("");
    $("t3-bv").innerHTML = PHAO.map(function (p, i) {
      return '<div class="t3-hang t3-phao"><span>' + p[0] + '</span><b id="t3-p' + i + '">—</b><button type="button" class="btn btn-sm" data-t3-dao="' + i + '">Đảo</button></div>';
    }).join("") + '<p class="t3-ghi">Bể cạn thì chỉ phao cạn bể A phải báo. Phao nào ngược thì bấm Đảo.</p>' +
      BV.map(function (x) { return o(x[0], x[1], x[2]); }).join("");
  };

  const doc = function () {
    if (dangDoc) return;
    dangDoc = true; lanDoc = Date.now();
    ns.ESP.goi("/api/cai_dat").then(function (t) {
      const x = JSON.parse(t);
      if (!x.dang || !x.khoang || !Array.isArray(x.do)) throw new Error("sai");
      D = x; cu = false;
      Object.assign(S.cfg.th, { start: x.dang.mucBatDau, support: x.dang.mucThem, supportOff: x.dang.mucBot, stop: x.dang.mucDung });
    }).catch(function (e) { if (/404/.test(e.message)) cu = true; }).then(function () { dangDoc = false; rerender(); });
  };
  const gui = function (q, xong) {
    if (dangLuu) return;
    dangLuu = true; rerender();
    ns.ESP.goi("/api/cai_dat?" + q, "POST").then(function () { xong(); lanDoc = 0; }, function (e) {
      bao(e.noiDung || "Chưa chắc đã lưu. Xem lại số rồi thử lại.", "bad"); lanDoc = 0;
    }).then(function () { dangLuu = false; rerender(); });
  };

  // Vạch bắt đầu / dừng bơm trên sơ đồ trang 1 theo số đang dùng
  const vach = function (id, cm, chu1, tren) {
    const y = 470 - cm * 8.4;
    $(id).setAttribute("d", "M104 " + y + "H396");
    const t = $(id + "-t");
    t.setAttribute("y", y + (tren ? -16 : 22));
    if (t.textContent !== chu1) t.textContent = chu1;
  };

  ns.CaiDatThat = {
    init: function (state, renderAll) {
      S = state; rerender = renderAll;
      dung();
      const pg = $("page-3");
      pg.addEventListener("input", function (ev) {
        const k = ev.target.getAttribute("data-t3");
        if (!k || !D) return;
        if (so(ev.target.value) === D.dang[k]) delete sua[k]; else sua[k] = ev.target.value;
        tin = null; rerender();
      });
      pg.addEventListener("click", function (ev) {
        const t = ev.target.closest("button");
        if (!t || !D) return;
        if (t.hasAttribute("data-t3-hoi")) { hoi = Number(t.getAttribute("data-t3-hoi")); rerender(); }
        else if (t.hasAttribute("data-t3-thoi")) { hoi = -1; rerender(); }
        else if (t.hasAttribute("data-t3-can")) {
          const i = Number(t.getAttribute("data-t3-can"));
          hoi = -1;
          gui("can=" + "ab"[i], function () { delete sua["cao" + "AB"[i]]; bao("Đã đặt bể " + "AB"[i] + " về 0.", "ok"); });
        } else if (t.hasAttribute("data-t3-dao")) {
          const i = Number(t.getAttribute("data-t3-dao"));
          gui("phaoDao=" + (D.dang.phaoDao ^ (1 << i)), function () { bao("Đã đảo " + PHAO[i][0].toLowerCase().replace("bể a", "bể A").replace("bể b", "bể B") + ".", "ok"); });
        } else if (t.id === "t3-bo") { Object.keys(sua).forEach(function (k) { delete sua[k]; }); tin = null; rerender(); }
        else if (t.id === "t3-goc") {
          AUTO.concat(BV).forEach(function (x) { const k = x[0]; if (D.goc[k] === D.dang[k]) delete sua[k]; else sua[k] = chu(D.goc[k]); });
          if (!Object.keys(sua).length) bao("Đang dùng số gốc rồi.", "ok"); else { tin = null; rerender(); }
        } else if (t.id === "t3-luu") {
          const ks = Object.keys(sua);
          gui(ks.map(function (k) { return k + "=" + so(sua[k]); }).join("&"), function () {
            ks.forEach(function (k) { delete sua[k]; }); bao("Đã lưu vào ESP32.", "ok");
          });
        }
      });
    },

    render: function (state) {
      const dev = state.protocol !== "SIM", kn = ns.ESP.trangThai();
      if (!dev) {
        D = null; cu = false; hoi = -1; tin = null;
        Object.keys(sua).forEach(function (k) { delete sua[k]; });
        vach("mk-bd", 15, "15 cm · bắt đầu bơm", true); vach("mk-dg", 5, "5 cm · dừng bơm", false);
        return;
      }
      const noi = kn.tt === "ok", trang3 = state.activeTab === "page-3";
      if (noi && !cu && !dangLuu && (trang3 ? Date.now() - lanDoc > 900 : !D && Date.now() - lanDoc > 3000)) doc();
      if (D) {
        vach("mk-bd", D.dang.mucBatDau, chu(D.dang.mucBatDau) + " cm · bắt đầu bơm", true);
        vach("mk-dg", D.dang.mucDung, chu(D.dang.mucDung) + " cm · dừng bơm", false);
      }
      if (!trang3) return;
      const dat = function (id, t) { const e = $(id); if (e.textContent !== t) e.textContent = t; };
      const khoa = !noi || !D || cu, chay = dangChay(), n = Object.keys(sua).length;
      document.querySelectorAll("[data-t3]").forEach(function (i) {
        const k = i.getAttribute("data-t3"), coSua = sua[k] !== undefined;
        i.disabled = khoa;
        if (document.activeElement !== i || !coSua) {
          const v = coSua ? sua[k] : D ? chu(D.dang[k]) : "";
          if (document.activeElement !== i && i.value !== v) i.value = v;
        }
        i.classList.toggle("doi", coSua);
        i.classList.toggle("is-bad", Boolean(D) && coSua && hong(k));
        if (D) { const r = khoang(k); i.title = "Từ " + chu(r[0]) + " đến " + chu(r[1]); }
      });
      BE.forEach(function (b, i) {
        const x = D && D.do[i], h = D ? D.dang["cao" + b[0]] : 0, d = x ? x.cm : null;
        dat("t3-h" + i, state[b[1]] === null ? "—" : ns.vn(state[b[1]], 1) + " cm");
        dat("t3-d" + i, d === null ? "—" : ns.vn(d, 1));
        const toi = (hoi === i && d !== null ? d : h) - (D ? D.vungMu : 20), thap = toi < 20;  // Phao cao ở 20 cm
        const e = $("t3-n" + i);
        dat("t3-n" + i, !D ? "" : d === null ? "Siêu âm mất sóng, kiểm dây đầu dò." : !x.on ? "Số đang nhảy, chờ mặt nước yên." :
          hoi === i ? (thap ? "Mới đo được " + ns.vn(d, 1) + " cm. Đầu dò treo cao hơn thế thì sóng đang dội vào thành bể, đừng đặt. Vẫn đặt?" : "Bể " + b[0] + " cạn hẳn rồi chứ?") :
          d > h + 3 ? "Đang đo xa hơn số đặt " + chu(d - h) + " cm. Số đặt sai, đo thước rồi sửa lại." :
          thap ? "Số đặt quá thấp: nước trên " + chu(Math.max(0, Math.round(toi))) + " cm đo sai. Đo thước rồi sửa, nên từ 40 cm." : "Đo đúng tới " + chu(Math.round(toi)) + " cm.");
        e.className = D && (d === null || !x.on || thap || d > h + 3) ? "warn" : "";
        const hop = e.parentElement;
        hop.classList.toggle("hoi", hoi === i);
        hop.querySelectorAll("[data-t3-hoi],[data-t3-can]").forEach(function (q) { q.disabled = khoa || chay || dangLuu || !x || !x.on; q.title = chay ? "Dừng bơm trước" : ""; });
      });
      PHAO.forEach(function (p, i) {
        const v = state[p[1]], e = $("t3-p" + i);
        dat("t3-p" + i, v === null || v === undefined ? "—" : v ? "Đang báo" : "Không báo");
        e.className = v ? "bao" : "";
      });
      document.querySelectorAll("[data-t3-dao]").forEach(function (q) { q.disabled = khoa || chay || dangLuu; q.title = chay ? "Dừng bơm trước" : ""; });
      const sai = D && Object.keys(sua).some(hong);
      if (tin && Date.now() > tin.den) tin = null;
      const l = $("t3-loi");
      const m = !noi ? ["Mất kết nối ESP32.", "bad"] : cu ? ["Firmware trên ESP32 là bản cũ, cần nạp bản 30/12f để sửa số ở đây.", "bad"] : !D ? ["Đang đọc số từ ESP32", ""] :
        tin ? [tin.t, tin.c] : sai ? ["Ô viền đỏ nằm ngoài khoảng cho phép.", "bad"] : chay ? ["Bơm đang chạy. Dừng bơm rồi mới lưu được.", "warn"] :
        n ? [n + " số chưa lưu.", "warn"] : ["Sửa số rồi bấm Lưu. Mất điện ESP32 vẫn nhớ.", ""];
      dat("t3-loi", m[0]); l.className = "t3-loi " + m[1];
      $("t3-luu").disabled = khoa || !n || Boolean(sai) || chay || dangLuu;
      $("t3-bo").disabled = !n || dangLuu;
      $("t3-goc").disabled = khoa || dangLuu;
    }
  };
})(window.TDHQ);
