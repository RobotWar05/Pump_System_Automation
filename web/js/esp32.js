/* ==========================================================================
   TDHQTSX — v1.1.0-test.13 (30/12/2026)
   File: js/esp32.js — nạp sau ban5.js, trước app.js.
   Nối web với ESP32 thật: đọc GET /api/trang_thai mỗi 0,5 s, gửi lệnh POST /api/lenh.
   Mất kết nối thì xóa hết số trên màn hình, không giữ số cũ, không trộn số mô phỏng.
   Lệnh chỉ gửi một lần khi người dùng bấm, không tự gửi lại.
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const $ = function (id) { return document.getElementById(id); };
  const CHU_KY = 500, CHO_TOI_DA = 2000, MAT_SAU = 3000;
  const DIA_CHI_MAC_DINH = "192.168.4.1";
  const WIFI = "TramBom-Nhom06";
  const tuBo = /^https?:$/.test(location.protocol);  // Trang được mở qua mạng, tức là từ ESP32

  const TEN_SU_CO = {
    "Phao cao A": "Phao cao bể A", "Qua tai": "Quá tải", "Bom 1 hong": "Bơm 1 hỏng", "Bom 2 hong": "Bơm 2 hỏng",
    "Hai bom hong": "Hai bơm hỏng", "Khong co nuoc ra": "Không có nước ra", "Be B day": "Bể B đầy",
    "A cao va B day": "A cao và B đầy", "Loi cam bien muc": "Lỗi cảm biến mức", "Mat lien lac Nano": "Mất liên lạc Nano",
    "Qua dong": "Quá dòng", "Dung khan": "Dừng khẩn", "Loi do dong": "Lỗi đo dòng", "Loi phan dung chung": "Lỗi phần dùng chung",
    "Van mo xa B": "Van đang mở xả bể B", "Nghi van hoi khong kin": "Nghi van hồi không kín"
  };
  const THONG_BAO = {
    "Van dang xa B, tu dong khi B ha": "Van đang xả B, tự đóng khi B hạ", "Quyen dang o web": "Quyền đang ở web",
    "Quyen dang o bang dieu khien": "Quyền đang ở bảng điều khiển", "Con su co chua xac nhan": "Còn sự cố, chưa chạy được",
    "Hai bom deu khoa": "Hai bơm đều khóa", "Bam Bom 1 hoac Bom 2": "MANUAL: bấm thẳng nút Bơm 1, Bơm 2 hoặc Van",
    "Van num de tang toc": "Bơm đã bật nhưng núm tốc độ trên bảng đang ở mức thấp", "Kiem FT-102 va nguon 12 V": "Kiểm FT-102 và nguồn 12 V",
    "Chua du dieu kien xoa su co": "Chưa đủ điều kiện xóa sự cố", "Quyen: tai cho": "", "Quyen: tu xa (web)": "",
    "Mat web, da dung bom": "Web vừa mất kết nối nên trạm đã dừng bơm", "Khong co bang dieu khien": "Chưa cắm Nano, chỉ điều khiển bằng web"
  };

  let S = null, rerender = null, simLuu = null, hen = null;
  let phien = 0;            // Tăng khi bật/tắt, để bỏ trả lời cũ
  let d = null, truoc = null;
  let tt = "tat";           // tat | cho | ok | mat
  let lanCuoi = 0, gioCuoi = "", batDau = 0, tre = 0, dangGui = false, ghiChu = "", ghiChuDen = 0;
  let bLoi = 0, matDay = false;
  const toc = [150, 150];   // Cấp bơm chọn trên web cho từng bơm
  const daGui = [false, false];  // Đã đặt cấp từ web này chưa, chưa thì hiện theo ESP32

  // Hẹn giờ trong Worker: chuyển sang tab khác thì trình duyệt không làm chậm việc đọc ESP32
  let tho = null, viec = null;
  try {
    tho = new Worker(URL.createObjectURL(new Blob(["let h;onmessage=function(e){clearTimeout(h);if(e.data)h=setTimeout(function(){postMessage(0)},e.data)}"], { type: "text/javascript" })));
    tho.onmessage = function () { const f = viec; viec = null; if (f) f(); };
  } catch (e) { tho = null; }
  const henLai = function (f, ms) { if (tho) { viec = f; tho.postMessage(ms); } else hen = setTimeout(f, ms); };
  const huyHen = function () { viec = null; clearTimeout(hen); if (tho) tho.postMessage(0); };

  const khongDay = function () { return Boolean(d) && d.coDay === false; };  // Firmware cũ không có trường này
  let wifiCuoi = null;  // Mạng của trạm ở lần đọc cuối, để chỉ đường khi mất kết nối
  const setT = function (e, t) { if (e && e.textContent !== t) e.textContent = t; };
  const hms = function () { return new Date().toTimeString().split(" ")[0]; };
  const so = function (v) { return typeof v === "number" && isFinite(v) ? v : null; };
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  ns.escHtml = esc;
  const tenSC = function (t) { return TEN_SU_CO[t] || t; };
  const coSC = function (x, ten) { return Boolean(x) && x.suCo.some(function (s) { return s.ten === ten; }); };
  const thongBao = function () { const t = d ? d.thongBao || "" : ""; return THONG_BAO[t] !== undefined ? THONG_BAO[t] : tenSC(t); };

  const goc = function () {
    if (tuBo) return "";
    const ip = ($("cn-ip") || {}).value, cong = ($("cn-port") || {}).value;
    return "http://" + (/^[\d.]+$/.test((ip || "").trim()) ? ip.trim() : DIA_CHI_MAC_DINH) + (cong && cong.trim() !== "80" ? ":" + cong.trim() : "");
  };

  const goi = function (duong, kieu) {
    const c = new AbortController();
    const h = setTimeout(function () { c.abort(); }, CHO_TOI_DA);
    return fetch(goc() + duong, { method: kieu || "GET", cache: "no-store", signal: c.signal }).then(function (r) {
      return r.text().then(function (t) {
        if (r.ok) return t;
        const e = new Error("HTTP " + r.status);
        if (r.status === 400) e.noiDung = t;  // ESP32 nói lý do từ chối
        throw e;
      });
    }).finally(function () { clearTimeout(h); });
  };

  // Kiểm trả lời đúng là của trạm bơm, thiếu trường chính thì coi như lỗi
  const docJson = function (t) {
    const x = JSON.parse(t);
    if (!x || (x.cheDo !== "auto" && x.cheDo !== "manual") || !Array.isArray(x.pwm) || !Array.isArray(x.suCo) ||
        !Array.isArray(x.bom) || !Array.isArray(x.dong)) throw new Error("Trả lời không đúng định dạng trạm bơm");
    return x;
  };

  // ---------------- Số liệu ESP32 -> trạng thái màn hình ----------------
  const xoaSo = function () {
    Object.assign(S, {
      noData: true, mA: null, mB: null, lt101: null, lt102: null, dA: null, dB: null, p1Pwm: null, p2Pwm: null,
      sv101Open: null, ft101Lpm: null, ft102Lpm: null, p1CurrentA: null, p2CurrentA: null, totalCurrentA: null, totalPowerW: null,
      lshh101: null, lsll101: null, lshh102: null, eStop: false, coi: null, simP1Fault: false, simP2Fault: false,
      simOvercurrent: false, simUartFault: false, latch: null
    });
  };

  const napSo = function (x) {
    const loiMuc = coSC(x, "Loi cam bien muc") && !x.mucAOk;
    // Bản firmware chưa có mucBOk: 0,0 là giá trị ban đầu khi chưa đo được lần nào
    bLoi = x.mucBOk === false ? bLoi + 1 : 0;  // Hỏng 3 lần đọc liền mới báo mất, một lần lỡ thì bỏ qua
    const bHong = x.mucBOk === undefined ? so(x.mucB) === 0 : bLoi >= 3 || (x.mucBOk === false && S.mB === null);
    // Mức ngoài khoảng có thể có trong bể (ví dụ -144 cm do nhiễu) thì coi là mất tín hiệu
    const hopLy = function (v) { return v === null || v < -3 || v > 50 ? null : v < 0 && v > -1 ? 0 : v; };
    const mA = loiMuc ? null : hopLy(so(x.mucA)), mB = bHong ? null : hopLy(so(x.mucB));
    const p = Array.isArray(x.phao) ? x.phao : null;
    const pwm1 = so(x.pwm[0]) || 0, pwm2 = so(x.pwm[1]) || 0;
    Object.assign(S, {
      noData: false,
      mode: x.cheDo === "auto" ? "AUTO" : "MANUAL",
      fsmState: !x.chay ? "AUTO_HOLD" : pwm1 && pwm2 ? "AUTO_RUN2" : pwm1 || pwm2 ? "AUTO_RUN1" : "AUTO_WAIT",
      runPerm: Boolean(x.chay),
      mA: mA, mB: mB, lt101: mA === null ? null : ns.cmToPct(mA), lt102: mB === null ? null : ns.cmToPct(mB),
      ft101Lpm: so(x.luuLuongVao), ft102Lpm: so(x.luuLuongRa),
      p1CurrentA: so(x.dong[0]), p2CurrentA: so(x.dong[1]), totalCurrentA: so(x.dong[2]), totalPowerW: null,
      p1Pwm: pwm1, p2Pwm: pwm2, sv101Open: Boolean(x.van), coi: Boolean(x.coi),
      lsll101: p ? Number(Boolean(p[0])) : null,
      lshh101: p ? Number(Boolean(p[1])) : Number(coSC(x, "Phao cao A")),
      lshh102: p ? Number(Boolean(p[2])) : Number(coSC(x, "Be B day")),
      coiTay: Boolean(x.coiTay),
      eStop: x.hs === undefined ? coSC(x, "Dung khan") : Boolean(x.hs),
      simP1Fault: Boolean(x.bom[0] & 2), simP2Fault: Boolean(x.bom[1] & 2),
      simOvercurrent: coSC(x, "Qua dong")
    });
  };

  // Ghi nhật ký những gì vừa đổi so với lần đọc trước
  const ghiDoi = function (a, b) {
    const log = function (muc, t) { ns.addLog(S, muc, esc(t)); S.lastEvent = S.lastEvent ? S.lastEvent + ", " + esc(t) : esc(t); };
    const cu = a ? a.suCo.map(function (s) { return s.ten; }) : [], moi = b.suCo.map(function (s) { return s.ten; });
    b.suCo.forEach(function (s) { if (cu.indexOf(s.ten) < 0) log(s.muc === 2 ? "alarm" : "warn", tenSC(s.ten)); });
    if (!a) return;
    cu.forEach(function (t) { if (moi.indexOf(t) < 0) log("info", "Hết: " + tenSC(t)); });
    if (a.cheDo !== b.cheDo) log("info", "Chế độ " + b.cheDo.toUpperCase());
    if (a.chay !== b.chay) log("info", b.chay ? "Trạm nhận lệnh CHẠY" : "Trạm DỪNG");
    if (a.quyen !== b.quyen) log("info", b.quyen === "tu_xa" ? "Quyền sang web" : "Quyền về bảng điều khiển");
    [0, 1].forEach(function (i) { if ((a.pwm[i] > 0) !== (b.pwm[i] > 0)) log("info", "Bơm " + (i + 1) + (b.pwm[i] > 0 ? " chạy" : " dừng")); });
    if (a.coi !== b.coi) log("info", b.coi ? (b.coiTay ? "Còi kêu do bấm nút" : "Còi kêu") : "Còi tắt");
    if (a.van !== b.van) log("info", b.van ? "Mở van hồi" : "Đóng van hồi");
  };

  // ---------------- Vòng đọc ----------------
  const docMotLan = function () {
    const p = phien, t0 = performance.now();
    return goi("/api/trang_thai").then(docJson).then(function (x) {
      if (p !== phien) return;
      tre = Math.round(performance.now() - t0);
      if (tt !== "ok") ns.addLog(S, "info", "Đã nối ESP32.");
      tt = "ok"; lanCuoi = Date.now(); gioCuoi = hms();
      truoc = d; d = x; matDay = x.coDay === false;
      if (x.wifi) wifiCuoi = x.wifi;
      napSo(x);
      ghiDoi(truoc, x);
      if (!document.hidden) ns.pushHistory(S);
    }).catch(function () {
      if (p !== phien) return;
      if (tt === "ok" && Date.now() - lanCuoi > MAT_SAU) {
        tt = "mat"; d = null; xoaSo();
        ns.addLog(S, "alarm", matDay ? "Mất kết nối ESP32. Trạm chạy không dây nên sau 5 giây tự dừng bơm." : "Mất kết nối ESP32. Trạm vẫn tự chạy theo chương trình trong bo.");
      } else if (tt === "cho" && Date.now() - batDau > MAT_SAU) tt = "mat";
    }).then(function () {
      if (p !== phien) return;
      rerender();
    });
  };
  const vong = function () {
    const p = phien;
    docMotLan().then(function () { if (p === phien) henLai(vong, CHU_KY); });
  };

  const batDauDoc = function () {
    if (tt !== "tat") return;
    simLuu = structuredClone(S);  // Cất phần mô phỏng, quay lại thì chạy tiếp
    const giu = { activeTab: S.activeTab, theme: S.theme, chartsExpanded: S.chartsExpanded, logFilter: S.logFilter, floatSnap: {}, _pl: undefined, _ph: undefined };
    Object.assign(S, ns.createInitialState(), giu, { protocol: "DEVICE", popoverNode: null, lastEvent: "", statusMessage: "" });
    d = truoc = null; phien++; tt = "cho"; batDau = Date.now(); ghiChu = "";
    xoaSo();
    vong();
    rerender();
  };
  const dungDoc = function () {
    if (tt === "tat") return;
    phien++; huyHen(); tt = "tat"; d = truoc = null;
    const giu = { activeTab: S.activeTab, theme: S.theme, chartsExpanded: S.chartsExpanded, logFilter: S.logFilter };
    Object.assign(S, simLuu, giu, { protocol: "SIM", popoverNode: null, noData: false, coi: null, simP2Fault: false });
    simLuu = null;
    rerender();
  };

  // ---------------- Lệnh ----------------
  const bao = function (t) { ghiChu = t; ghiChuDen = Date.now() + 5000; rerender(); };
  const coQuyen = function () { return Boolean(d) && d.quyen === "tu_xa"; };
  const gui = function (l, them) {
    if (tt !== "ok") { bao("Chưa nối ESP32, lệnh chưa gửi"); return Promise.resolve(false); }
    if (dangGui) return Promise.resolve(false);
    dangGui = true; ghiChu = ""; rerender();
    return goi("/api/lenh?l=" + l + (them || ""), "POST").then(function () {
      // Đợi ESP32 xử lý xong một vòng 100 ms rồi đọc lại, nút mở khóa theo trạng thái thật
      return new Promise(function (r) { setTimeout(r, 200); }).then(docMotLan).then(function () { return true; });
    }).catch(function () {
      bao("Lệnh chưa chắc tới ESP32. Xem trạng thái rồi bấm lại nếu cần");
      return false;
    }).then(function (kq) {
      dangGui = false;
      if (S.popoverNode) ns.ViewTwin.buildPopoverDOM(S);
      rerender();
      return kq;
    });
  };

  // Đổi quyền phải giữ nút 5 giây, thả sớm thì hủy
  let giuTu = 0, giuHen = null;
  const thaNut = function (nhac) {
    if (!giuTu) return;
    clearInterval(giuHen); giuTu = 0;
    if (nhac) bao("Giữ nút đủ 5 giây mới đổi quyền"); else rerender();
  };
  const gan5Giay = function (q) {
    const an = function () {
      if (giuTu || lyDoKhoa("quyen")) return;
      giuTu = performance.now(); rerender();
      giuHen = setInterval(function () {
        if (lyDoKhoa("quyen")) { thaNut(false); return; }
        if (performance.now() - giuTu >= 5000) { thaNut(false); gui("doi_quyen"); } else rerender();
      }, 100);
    };
    q.addEventListener("pointerdown", function (e) { if (e.button === 0) { try { q.setPointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ } an(); } });
    q.addEventListener("pointerup", function () { thaNut(true); });
    q.addEventListener("pointercancel", function () { thaNut(true); });
    q.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    q.addEventListener("keydown", function (e) { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) an(); } });
    q.addEventListener("keyup", function (e) { if (e.key === " " || e.key === "Enter") thaNut(true); });
    q.addEventListener("blur", function () { thaNut(true); });
    window.addEventListener("blur", function () { thaNut(false); });
  };

  const lyDoKhoa = function (nut) {  // Rỗng là bấm được
    if (tt !== "ok") return "Chưa nối ESP32";
    if (dangGui) return "Đang gửi lệnh";
    if (nut === "quyen" && khongDay()) return "Chưa cắm Nano, chỉ điều khiển bằng web";
    if (nut === "dung" || nut === "quyen" || nut === "coi") return "";
    if (nut === "ack" && d.phienBan) return "";  // Firmware từ 30/12: tắt còi được ở mọi quyền
    if (!coQuyen()) return "Quyền đang ở bảng điều khiển. Giữ nút Lấy quyền 5 giây.";
    return "";
  };

  // Vì sao chưa bật được thiết bị. Tắt thì luôn được khi có quyền.
  const lyDoThietBi = function (id, bat) {
    const k = lyDoKhoa("chon");
    if (k) return k;
    if (S.mode !== "MANUAL") return "Đang AUTO, ESP32 tự điều khiển. Chuyển sang MANUAL để bấm tay.";
    if (!ns.ESP.moi()) return "Firmware trên ESP32 là bản cũ, cần nạp bản 30/12f.";
    if (bat === false) return "";
    if (id === "XV-101" && S.lshh101) return "Phao cao bể A đang báo, chưa mở van được.";
    const c = d.suCo.filter(function (s) { return s.chan && !(id === "XV-101" && s.ten === "Be B day"); })[0];
    if (!c) return "";
    return c.dang ? tenSC(c.ten) + " đang chặn. Xử lý xong rồi bấm Xác nhận." : tenSC(c.ten) + " đã hết. Bấm Xác nhận rồi chạy.";
  };

  ns.ESP = {
    init: function (state, renderAll) {
      S = state; rerender = renderAll;
      gan5Giay($("btn-quyen"));
      [["btn-bom1", "P-101"], ["btn-bom2", "P-102"], ["btn-van", "XV-101"]].forEach(function (n) {
        $(n[0]).addEventListener("click", function () { ns.ESP.nutTay(n[1]); });
      });
      document.body.classList.toggle("tu-bo", tuBo);
      if (!tuBo) return;
      // Mở bằng IP hoặc trambom.local tức là đang ở trên bo, vào thẳng thiết bị thật
      const h = location.hostname;
      if (/\.local$/.test(h) || (/^[\d.]+$/.test(h) && h.indexOf("127.") !== 0)) { batDauDoc(); return; }
      // Mở qua địa chỉ khác: chỉ chuyển sang thiết bị thật khi có API trả lời
      goi("/api/trang_thai").then(docJson).then(batDauDoc).catch(function () {});
    },
    nguon: function (dev) { if (dev) batDauDoc(); else dungDoc(); },
    laThat: function () { return tt !== "tat"; },
    trangThai: function () { return { tt: tt, gio: gioCuoi, tre: tre, d: d, wifi: wifiCuoi }; },
    noiLai: function () { return wifiCuoi && wifiCuoi.kieu === 3 ? wifiCuoi.ten : WIFI; },

    // Nút trên thanh lệnh
    cheDo: function (m) { if (d && !lyDoKhoa("che_do") && m !== S.mode && m !== "OFF") gui("che_do"); },
    lenh: function (l) {
      const nut = { start: "start", dung: "dung", xac_nhan: "ack" }[l];
      if (!lyDoKhoa(nut)) gui(l);
    },
    // MANUAL: bấm thiết bị nào thiết bị đó chạy ngay
    chonBom: function (b, pwm) {  // b = 0/1, pwm 0 là dừng
      if (lyDoThietBi(b ? "P-102" : "P-101")) return;
      const chay = Boolean(d.bom[b] & 1);
      if (!pwm) { if (chay) gui("bom" + (b + 1) + "_dung"); return; }
      toc[b] = pwm; daGui[b] = true;
      gui(chay ? "toc" : "bom" + (b + 1) + "_chay", "&toc" + (b + 1) + "=" + pwm);
    },
    van: function (mo) { if (!lyDoThietBi("XV-101", mo)) gui(mo ? "van_mo" : "van_dong"); },
    nutTay: function (id) {  // Nút trên thanh lệnh: bấm bật, bấm lại tắt. Không được thì nói lý do.
      const van = id === "XV-101", b = id === "P-102" ? 1 : 0;
      const dangBat = van ? S.sv101Open : ns.ESP.daChon(b);
      const k = lyDoThietBi(id, !dangBat);
      if (k) { if (!dangGui) bao(k); return; }
      if (van) ns.ESP.van(!dangBat); else ns.ESP.chonBom(b, dangBat ? 0 : toc[b]);
    },
    coi: function (keu) { if (!lyDoKhoa("coi")) gui(keu ? "coi_keu" : "coi_tat"); },
    mucChon: function (b) { return !d || !(d.bom[b] & 1) ? 0 : daGui[b] ? toc[b] : d.pwm[b]; },
    daChon: function (b) { return Boolean(d) && Boolean(d.bom[b] & 1); },
    lyDo: function (nodeId) { return lyDoThietBi(nodeId, nodeId !== "XV-101" || !S.sv101Open); },
    goi: goi,
    tenSuCo: tenSC,
    moi: function () { return Boolean(d) && d.coiTay !== undefined; },  // Firmware từ 30/12d

    nhan: function () {  // Nhãn trạng thái trên cùng
      if (tt === "cho") return { text: "Đang nối", tone: "neutral" };
      if (tt !== "ok") return { text: "Mất kết nối", tone: "danger" };
      const cao = d.suCo.filter(function (s) { return s.muc === 2; })[0];
      if (cao) return { text: tenSC(cao.ten), tone: "danger" };
      return { text: (S.mode === "AUTO" ? "Tự động" : "Bằng tay") + (S.runPerm ? "" : ", dừng"), tone: S.runPerm ? "ok" : "neutral" };
    },
    canhBao: function () {
      if (!d) return [];
      const t = ghiChu && Date.now() < ghiChuDen ? ghiChu : thongBao();
      const a = t ? [{ c: "info", t: esc(t) }] : [];
      return a.concat(d.suCo.map(function (s) { return { c: s.muc === 2 ? "bad" : "warn", t: esc(tenSC(s.ten)) + (s.chuaXacNhan ? " (chưa xác nhận)" : ""), sc: s }; }));
    },

    kiemTra: function () {
      const m = $("cn-test-msg"), t0 = performance.now();
      m.className = "cn-note"; m.textContent = "Đang gọi ESP32…";
      goi("/api/trang_thai").then(docJson).then(function () {
        m.className = "cn-note ok"; m.textContent = "ESP32 trả lời sau " + Math.round(performance.now() - t0) + " ms (" + hms() + ").";
      }).catch(function () {
        m.className = "cn-note bad";
        m.textContent = tuBo ? "ESP32 không trả lời. Kiểm Wi-Fi " + ns.ESP.noiLai() + "." : "Không đọc được. Nối Wi-Fi " + WIFI + " rồi mở http://" + DIA_CHI_MAC_DINH + ".";
      });
    },

    render: function (state) {
      const dev = tt !== "tat";
      document.body.classList.toggle("esp-mat", dev && tt !== "ok");
      const q = $("btn-quyen");
      const dat = function (el, ly, goiY) {
        if (!el) return;
        if (el.disabled !== Boolean(ly)) el.disabled = Boolean(ly);
        const t = ly || goiY || "";
        if ((el.getAttribute("title") || "") !== t) el.setAttribute("title", t);
      };
      if (dev) {
        const con = giuTu ? Math.max(1, 5 - Math.floor((performance.now() - giuTu) / 1000)) : 0;
        $("btn-quyen-t").textContent = con ? "Giữ tiếp: " + con : coQuyen() ? "Trả quyền" : "Lấy quyền";
        q.classList.toggle("dang-giu", Boolean(con));
        q.hidden = khongDay();
        dat(q, lyDoKhoa("quyen"), "Giữ 5 giây để " + (coQuyen() ? "trả quyền về bảng điều khiển" : "web điều khiển thay bảng"));
        const tay = state.mode === "MANUAL";
        $("btn-start").hidden = tay;  // MANUAL bấm thẳng từng thiết bị
        setT($("btn-stop-t"), tay ? "Dừng hết" : "Dừng");
        [["btn-bom1", "P-101", state.p1Pwm > 0 || ns.ESP.daChon(0), "CHẠY", "TẮT"], ["btn-bom2", "P-102", state.p2Pwm > 0 || ns.ESP.daChon(1), "CHẠY", "TẮT"],
          ["btn-van", "XV-101", Boolean(state.sv101Open), "MỞ", "ĐÓNG"]].forEach(function (n) {
          const b = $(n[0]), k = d ? lyDoThietBi(n[1], !n[2]) : "Chưa nối ESP32";
          b.hidden = !tay;
          b.classList.toggle("bat", n[2]);
          b.setAttribute("aria-pressed", String(n[2]));
          b.classList.toggle("khoa", Boolean(k) && !dangGui);  // Vẫn bấm được để xem lý do
          b.title = dangGui ? "" : k;
          setT(b.querySelector("b"), n[2] ? n[3] : n[4]);
        });
        dat($("btn-start"), lyDoKhoa("start"), "Chạy");
        dat($("btn-stop"), lyDoKhoa("dung"), "Dừng bơm và van, bấm được ở mọi quyền");
        dat($("btn-reset"), lyDoKhoa("ack"), "Tắt còi, xóa khóa lỗi khi đủ điều kiện");
        document.querySelectorAll("#fo-card .mode-switch-btn").forEach(function (b) { dat(b, lyDoKhoa("che_do"), ""); });
      }
      if (!dev) {
        $("btn-start").hidden = false; setT($("btn-stop-t"), "Dừng");
        ["btn-bom1", "btn-bom2", "btn-van"].forEach(function (i) { $(i).hidden = true; });
      }
      $("chip-q").hidden = !dev;
      $("chip-q-v").textContent = !d ? "—" : coQuyen() ? "Web" : "Bảng";

      // Thẻ số liệu cho màn hình điện thoại
      const o = function (t, v, x) { return '<div class="m-o' + (x ? " " + x : "") + '"><span>' + t + "</span><b>" + v + "</b></div>"; };
      const f = function (v, n, dv) { return v === null || v === undefined ? "—" : ns.vn(v, n) + " " + dv; };
      const bom = function (pwm, a, loi) { return pwm === null ? "—" : loi ? "Khóa" : pwm > 0 ? "PWM " + pwm + " · " + f(a, 2, "A") : "Dừng"; };
      const html = o("Bể A", f(state.mA, 1, "cm")) + o("Bể B", f(state.mB, 1, "cm")) +
        o("Bơm 1", bom(state.p1Pwm, state.p1CurrentA, state.simP1Fault), state.simP1Fault ? "bad" : state.p1Pwm > 0 ? "on" : "") +
        o("Bơm 2", bom(state.p2Pwm, state.p2CurrentA, state.simP2Fault), state.simP2Fault ? "bad" : state.p2Pwm > 0 ? "on" : "") +
        o("Xả", f(state.ft102Lpm, 1, "L/ph")) + o("Hồi", f(state.ft101Lpm, 1, "L/ph")) +
        o("Van hồi", state.sv101Open === null ? "—" : state.sv101Open ? "Mở" : "Đóng", state.sv101Open ? "on" : "");
      const m = $("m-so");
      if (m && m._h !== html) { m.innerHTML = html; m._h = html; }
    }
  };
})(window.TDHQ);
