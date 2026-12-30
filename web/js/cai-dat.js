/* ==========================================================================
   TDHQTSX — V3 · BẢN SỬA 21/11/2026 (lần 2)
   File: js/cai-dat.js
   Purpose: Trang 3 "Cài đặt & Hiệu chuẩn": ngưỡng, thời gian, bộ lọc, luật tạm,
            mô phỏng & kết nối, hiệu chuẩn siêu âm (đổi chiều cao lắp / chỉnh lệch / 2 điểm),
            đối chiếu phao, thay đổi chờ áp dụng + lịch sử. Chỉ sửa được ở chế độ TẮT.
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  let S = null;
  let rerender = null;
  let side = "A";
  let wiz = null;
  const pending = {};
  const history = [];
  const $ = function (id) { return document.getElementById(id); };
  const vn = function (v, d) { return ns.vn(v, d); };
  const num = function (s) { const v = parseFloat(String(s).replace(",", ".")); return isNaN(v) ? null : v; };
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  const get = function (obj, path) { return path.split(".").reduce(function (o, k) { return o === null || o === undefined ? o : o[k]; }, obj); };
  const put = function (obj, path, v) { const k = path.split("."); const last = k.pop(); k.reduce(function (o, x) { return o[x]; }, obj)[last] = v; };
  const has = function (p) { return Object.prototype.hasOwnProperty.call(pending, p); };
  const cur = function (path) { return has(path) ? pending[path] : get(S.cfg, path); };
  const trueH = function () { return ns.pctToCm(side === "A" ? S.lt101 : S.lt102); };
  const curD = function () { return side === "A" ? S.dA : S.dB; };
  const curH = function () { return side === "A" ? S.mA : S.mB; };

  const META = {
    "th.floatHigh": { lab: "Phao cao", desc: "LSHH-101 · cố định theo vị trí lắp phao, chỉ đọc", unit: "cm", mk: "var(--status-danger)", ro: true, d: 1 },
    "th.support": { lab: "Gọi bơm hỗ trợ", desc: "A ≥ mốc đủ 5 s thì bật bơm 2", unit: "cm", mk: "var(--status-warn)", tag: "tạm", min: 6, max: 24, d: 1 },
    "th.start": { lab: "Bắt đầu bơm", desc: "A ≥ mốc đủ thời gian xác nhận", unit: "cm", mk: "var(--status-ok)", min: 6, max: 24, d: 1 },
    "th.supportOff": { lab: "Tắt bơm hỗ trợ", desc: "Khi A giảm về mốc", unit: "cm", mk: "var(--text-muted)", tag: "tạm", min: 3, max: 24, d: 1 },
    "th.stop": { lab: "Dừng bơm", desc: "Trùng phao thấp LSLL-101", unit: "cm", mk: "var(--accent)", min: 2, max: 20, d: 1 },
    "t.start": { lab: "Xác nhận bắt đầu", desc: "A ≥ 15 cm liên tục đủ lâu mới chạy", unit: "s", min: 1, max: 120, d: 0 },
    "t.stop": { lab: "Xác nhận dừng", desc: "A ≤ 5 cm liên tục đủ lâu mới dừng", unit: "s", min: 1, max: 120, d: 0 },
    "t.hold": { lab: "Giữ cấp", desc: "Tối thiểu giữa hai lần đổi cấp bơm", unit: "s", min: 2, max: 120, d: 0 },
    "t.trend": { lab: "Cửa sổ xu hướng", desc: "Khoảng thời gian tính mức tăng / giảm", unit: "s", min: 5, max: 120, d: 0 },
    "t.noFlow": { lab: "Không có nước ra", desc: "Bơm chạy mà FT-102 = 0 quá lâu → dừng", unit: "s", min: 2, max: 120, d: 0 },
    "t.rotateH": { lab: "Luân phiên bơm", desc: "Đổi bơm chính ở cuối chu kỳ khi đủ giờ", unit: "giờ", min: 0.5, max: 24, d: 1 },
    "filt.sample": { lab: "Chu kỳ lấy mẫu", desc: "Khoảng cách giữa hai lần đo siêu âm", unit: "s", tag: "TBD-CAL", min: 0.05, max: 2, d: 2 },
    "filt.median": { lab: "Trung vị", desc: "Loại gai đo bất thường", unit: "mẫu", tag: "tạm", min: 1, max: 15, d: 0 },
    "filt.avg": { lab: "Trung bình trượt", desc: "Làm mượt số đo", unit: "s", tag: "tạm", min: 0.2, max: 10, d: 1 },
    "filt.dead": { lab: "Vùng chết", desc: "Chỉ đổi số khi lệch quá mức này", unit: "cm", tag: "tạm", min: 0, max: 5, d: 1 },
    "filt.noiseErr": { lab: "Ngưỡng nhiễu", desc: "Dao động quá mức → lỗi tín hiệu mức", unit: "cm", tag: "tạm", min: 0.5, max: 10, d: 1 },
    "filt.floatTol": { lab: "Dung sai phao", desc: "Phao lệch siêu âm quá mức → lỗi tín hiệu", unit: "cm", tag: "TBD-CAL", min: 0.5, max: 10, d: 1 },
    "cal.A.H0": { lab: "H₀", desc: "Từ mặt đầu dò tới đáy bể", unit: "cm", tag: "TBD-CAL", min: 20, max: 120, d: 1 },
    "cal.A.k": { lab: "k · hệ số", desc: "Bằng 1 nếu chưa hiệu chuẩn 2 điểm", unit: "", tag: "TBD-CAL", min: 0.8, max: 1.2, d: 3 },
    "cal.A.off": { lab: "Bù lệch", desc: "Cộng thêm vào mức tính được", unit: "cm", tag: "TBD-CAL", min: -10, max: 10, d: 1 }
  };
  ["H0", "k", "off"].forEach(function (k) { META["cal.B." + k] = META["cal.A." + k]; });
  // Bản 4: mô tả ngắn cho dòng trên thước (không bị cắt "…")
  const SHORT = { "th.floatHigh": "LSHH-101 · cố định, chỉ đọc", "th.support": "A ≥ mốc đủ 5 s → bật bơm 2", "th.start": "A ≥ mốc đủ 15 s → chạy", "th.supportOff": "Hỗ trợ ở cấp 100 và A ≤ mốc", "th.stop": "Phao thấp LSLL-101 · đủ 5 s" };
  // Bản 4: mã mục trong kiem-ke-trang3.md (GIỮ K01–K26 · NÂNG CAO K27–K36)
  const KK = { "th.floatHigh": "K01", "th.support": "K02", "th.start": "K03", "th.supportOff": "K04", "th.stop": "K05",
    "t.start": "K06", "t.stop": "K07", "t.hold": "K08", "t.trend": "K09", "t.noFlow": "K10", "t.rotateH": "K11",
    "cal.H0": "K14", "cal.k": "K15", "cal.off": "K16",
    "filt.sample": "K27", "filt.median": "K28", "filt.avg": "K29", "filt.dead": "K30", "filt.noiseErr": "K31", "filt.floatTol": "K32",
    "rules.d017": "K33", "rules.d018": "K34", "rules.d021": "K35", "rules.d022": "K36" };
  const kk = function (path) { const k = KK[path] || KK[path.replace(/^cal\.[AB]\./, "cal.")]; return k ? ' data-kk="' + k + '"' : ""; };
  // Bản 4: một chấm nhỏ cạnh số thay cho chữ "tạm" / "TBD-CAL" ở từng dòng; giải thích một lần ở chân trang
  const dot = function (tag) { return tag ? '<i class="cd4-dot" title="' + tag + ' · chưa đo/hiệu chuẩn — số tạm" aria-label="số tạm (' + tag + ')"></i>' : '<i class="cd4-dot is-none" aria-hidden="true"></i>'; };
  const RULES = [
    ["d017", "D-017 · Quan sát lại 15 s sau đổi cấp", "18 cm thì gọi bơm hỗ trợ ngay"],
    ["d018", "D-018 · Quá tải → đóng van, báo vàng", "Bơm vẫn chạy"],
    ["d021", "D-021 · Quá dòng tổng", "Chưa có ngưỡng nên chưa kích hoạt"],
    ["d022", "D-022 · Tăng dần 1–2 s khi khởi động", "Giảm sốc dòng"]
  ];

  const locked = function () { return S.mode !== "OFF"; };
  const fmt = function (path, v) { const m = META[path]; return v === null || v === undefined ? "—" : vn(v, m && m.d !== undefined ? m.d : 1); };
  const lbl = function (k) {
    if (k.indexOf("rules.") === 0) { const r = RULES.find(function (x) { return "rules." + x[0] === k; }); return r ? r[1].split(" · ")[0] : k; }
    return META[k].lab + (k.indexOf("cal.") === 0 ? " (" + (k.split(".")[1] === "A" ? "LT-101" : "LT-102") + ")" : "");
  };

  const validate = function () {
    const err = {};
    const th = ["stop", "supportOff", "start", "support"].map(function (k) { return cur("th." + k); });
    if (!(th[0] < th[1] && th[1] < th[2] && th[2] < th[3] && th[3] < 20)) {
      err["th.start"] = "Thứ tự phải là dừng < tắt hỗ trợ < bắt đầu < gọi hỗ trợ < 20 (phao cao).";
    }
    Object.keys(pending).forEach(function (p) {
      const m = META[p];
      if (!m || m.ro || typeof pending[p] === "boolean") return;
      const v = pending[p];
      if (v === null || v < m.min || v > m.max) err[p] = "Giá trị phải trong khoảng " + vn(m.min, m.d) + " – " + vn(m.max, m.d) + (m.unit ? " " + m.unit : "") + ".";
    });
    return err;
  };

  const inputHtml = function (path, err, cls) {
    const m = META[path];
    const v = cur(path);
    return m.ro
      ? '<span class="cd-ro">' + fmt(path, v) + "</span>"
      : '<input class="text-input cd-in' + (cls || "") + (has(path) ? " is-changed" : "") + (err[path] ? " is-bad" : "") + '" data-cfg="' + path + '" value="' + fmt(path, v) + '" inputmode="decimal" aria-label="' + esc(m.lab) + '"' + (locked() ? " disabled" : "") + " />";
  };
  const rowHtml = function (path, err, compact) {
    const m = META[path];
    const field = inputHtml(path, err);
    if (compact) {
      return '<div class="cd-row cd4-crow"' + kk(path) + '><span class="cd-lab">' + m.lab + ' <span class="cd-help-i" title="' + esc(m.desc) + '">ⓘ</span></span>' +
        dot(m.tag) + field + '<span class="cd-unit">' + m.unit + "</span>" + (err[path] ? '<span class="cd-err">' + err[path] + "</span>" : "") + "</div>";
    }
    return '<div class="cd-row' + (m.mk ? "" : " no-mk") + '"' + kk(path) + '>' + (m.mk ? '<i class="cd-mk" style="background:' + m.mk + '"></i>' : "") +
      '<span class="cd-lab">' + m.lab + '</span><span class="cd-desc cd4-wrap">' + m.desc + "</span>" +
      dot(m.tag) + field + '<span class="cd-unit">' + m.unit + "</span>" +
      (err[path] ? '<span class="cd-err">' + err[path] + "</span>" : "") + "</div>";
  };
  // Bản 4: thẻ thời gian (lưới 2 × 3)
  const tileHtml = function (path, err) {
    const m = META[path];
    return '<div class="cd4-tile' + (err[path] ? " is-bad" : "") + '"' + kk(path) + '><div class="cd4-tname">' + m.lab + '</div><div class="cd4-tdesc">' + m.desc + "</div>" +
      '<div class="cd4-tval">' + dot(m.tag) + inputHtml(path, err, " cd4-big") + '<span class="cd4-tunit">' + m.unit + "</span></div>" +
      (err[path] ? '<span class="cd-err">' + err[path] + "</span>" : "") + "</div>";
  };

  const fill = function (id, html) {
    const el = $(id);
    const ae = document.activeElement;
    if (!el || (ae && el.contains(ae) && ae.type === "range")) return;
    if (el._h === html) return;
    const keep = ae && el.contains(ae) && ae.getAttribute("data-cfg");
    el.innerHTML = html;
    el._h = html;
    if (keep) { const r = el.querySelector('[data-cfg="' + keep + '"]'); if (r) { r.focus(); const n = r.value.length; r.setSelectionRange(n, n); } }
  };

  const drawTank = function () {
    const H = 250, top = 14, px = H / 25;
    const y = function (cm) { return top + H - cm * px; };
    const h = S.mA === null ? 0 : Math.max(0, Math.min(25, S.mA));
    let s = '<rect class="t-box" x="34" y="' + top + '" width="50" height="' + H + '" rx="4"/>' +
      '<rect class="t-water" x="35" y="' + y(h) + '" width="48" height="' + (h * px) + '"/>';
    [["th.floatHigh", "var(--status-danger)"], ["th.support", "var(--status-warn)"], ["th.start", "var(--status-ok)"], ["th.supportOff", "var(--text-muted)"], ["th.stop", "var(--accent)"]].forEach(function (a) {
      const v = cur(a[0]);
      s += '<line x1="26" x2="92" y1="' + y(v) + '" y2="' + y(v) + '" stroke="' + a[1] + '" stroke-width="3"/><text class="t-txt" x="22" y="' + (y(v) + 4) + '" text-anchor="end">' + vn(v, 0) + "</text>";
    });
    s += '<text class="t-txt" x="59" y="' + (top + H + 16) + '" text-anchor="middle">A ' + vn(S.mA, 1) + " cm</text>";
    const el = $("cd-tank"); if (el && el._h !== s) { el.innerHTML = s; el._h = s; }
  };


  // Thước mốc mức nước: bể vẽ đúng tỉ lệ, mỗi mốc là một dòng đặt đúng độ cao
  const RULER = [["th.floatHigh", "var(--status-danger)"], ["th.support", "var(--status-warn)"], ["th.start", "var(--status-ok)"], ["th.supportOff", "var(--text-muted)"], ["th.stop", "var(--accent)"]];
  const drawRuler = function (err) {
    const box = $("cd-ruler");
    if (!box) return false;
    const H = box.clientHeight, W = box.clientWidth;
    if (H < 200) return true;
    const top = 30, bot = H - 26, px = (bot - top) / 25;
    const y = function (cm) { return bot - cm * px; };
    const h = S.mA === null ? 0 : Math.max(0, Math.min(25, S.mA));
    let g = '<svg width="' + W + '" height="' + H + '">';
    for (let k = 0; k <= 25; k++) {
      const major = k % 5 === 0;
      g += '<line class="r-tick' + (major ? " major" : "") + '" x1="' + (major ? 30 : 36) + '" x2="46" y1="' + y(k) + '" y2="' + y(k) + '"/>';
      if (major) g += '<text class="r-num" x="26" y="' + (y(k) + 4) + '" text-anchor="end">' + k + "</text>";
    }
    g += '<rect class="r-box" x="50" y="' + y(25) + '" width="104" height="' + (25 * px) + '" rx="4"/>' +
      '<rect class="r-water" x="51.5" y="' + y(h) + '" width="101" height="' + (h * px - 1.5) + '"/>' +
      "";
    const nowTxt = '<text class="r-now" x="102" y="' + (Math.min(y(h) + 20, bot - 8)) + '" text-anchor="middle">' + vn(S.mA, 1) + " cm</text>";
    // Vị trí dòng: đặt đúng độ cao, nếu hai mốc quá gần thì giãn ra (tối thiểu 50 px) và vẽ đường nối
    const ROWH = 50, GAP = 56;
    const pos = RULER.map(function (a) { const v = cur(a[0]); return { p: a[0], c: a[1], v: v, yl: y(v), top: y(v) - ROWH / 2 }; })
      .sort(function (m, n) { return m.yl - n.yl; });
    // test.5: các dòng xếp liền nhau (không giãn theo tỉ lệ), khối dòng đặt quanh vùng các mốc
    const maxTop = H - ROWH - 4;
    const span = (pos.length - 1) * GAP;
    const mid = pos.reduce(function (t, r) { return t + r.yl; }, 0) / pos.length;
    const start = Math.max(4, Math.min(maxTop - span, mid - span / 2 - ROWH / 2));
    pos.forEach(function (r, i) { r.top = start + i * GAP; });
    pos.forEach(function (r) {
      const yc = r.top + ROWH / 2;
      g += '<polyline points="44,' + r.yl + ' 176,' + r.yl + ' 196,' + yc + '" fill="none" stroke="' + r.c + '" stroke-width="3"' + (r.p === "th.floatHigh" ? "" : ' stroke-dasharray="8 5"') + "/>";
    });
    g += nowTxt + "</svg>";
    const sv = $("cd-ruler-svg");
    if (sv._h !== g) { sv.innerHTML = g; sv._h = g; }
    const rows = pos.map(function (r) {
      const a = [r.p, r.c], p = a[0], m = META[p], v = cur(p);
      const field = m.ro ? '<span class="cd-ro">' + fmt(p, v) + "</span>"
        : '<input class="text-input cd-in' + (has(p) ? " is-changed" : "") + (err[p] ? " is-bad" : "") + '" data-cfg="' + p + '" value="' + fmt(p, v) + '" inputmode="decimal" aria-label="' + esc(m.lab) + '"' + (locked() ? " disabled" : "") + " />";
      return '<div class="cd-rrow' + (err[p] ? " is-bad" : "") + '"' + kk(p) + ' style="top:' + Math.round(r.top) + 'px;border-left:4px solid ' + a[1] + '"><span class="cd-lab">' + m.lab + "<small>" + (SHORT[p] || m.desc) + "</small></span>" + dot(m.tag) + field + '<span class="cd-unit">' + m.unit + "</span></div>";
    }).join("");
    fill("cd-ruler-rows", rows + '<span hidden>' + H + "</span>");
    const foot = $("cd-ruler-err");
    const msg = err["th.start"] || Object.keys(err).filter(function (k) { return k.indexOf("th.") === 0; }).map(function (k) { return err[k]; })[0] || "";
    foot.className = "cd-ruler-foot" + (msg ? "" : " ok");
    foot.textContent = msg || "Bơm chạy khi A lên tới mốc xanh, dừng ở mốc xanh dương. Nét liền đỏ là phao cao (cố định).";
    return true;
  };

  const drawInstall = function () {
    const H0cal = cur("cal." + side + ".H0");
    const hT = trueH();
    const H0 = S.mount[side].H0;
    const scale = 196 / Math.max(H0, 60);
    const bottom = 210, sensorY = bottom - H0 * scale;
    const tankTop = bottom - 25 * scale;
    const wY = bottom - hT * scale;
    const s =
      '<rect class="i-blind" x="98" y="' + sensorY + '" width="90" height="' + (20 * scale) + '" rx="3"/>' +
      '<text class="t-b" x="194" y="' + (sensorY + 10 * scale + 4) + '">vùng mù ~20 cm</text>' +
      '<rect class="i-box" x="84" y="' + tankTop + '" width="118" height="' + (bottom - tankTop) + '" rx="4"/>' +
      '<rect class="i-water" x="85" y="' + wY + '" width="116" height="' + (bottom - wY - 1) + '"/>' +
      '<rect class="i-sensor" x="129" y="' + (sensorY - 12) + '" width="28" height="12" rx="3"/>' +
      '<line class="i-d" x1="143" x2="143" y1="' + sensorY + '" y2="' + wY + '"/>' +
      '<text class="t-d" x="149" y="' + ((sensorY + wY) / 2 + 4) + '">d ' + vn(curD(), 1) + '</text>' +
      '<line class="i-h" x1="220" x2="220" y1="' + wY + '" y2="' + bottom + '"/><text class="t-h" x="226" y="' + ((wY + bottom) / 2 + 4) + '">h</text>' +
      '<line class="i-h0" x1="60" x2="60" y1="' + sensorY + '" y2="' + bottom + '"/><line class="i-h0" x1="54" x2="66" y1="' + sensorY + '" y2="' + sensorY + '"/><line class="i-h0" x1="54" x2="66" y1="' + bottom + '" y2="' + bottom + '"/>' +
      '<text x="52" y="' + ((sensorY + bottom) / 2 + 4) + '" text-anchor="end">H₀ ' + vn(H0, 0) + '</text>' +
      '<line x1="74" x2="214" y1="' + bottom + '" y2="' + bottom + '" stroke="var(--svg-node-stroke)" stroke-width="2"/>';
    const el = $("cd-install"); if (el && el._h !== s) { el.innerHTML = s; el._h = s; }
    const h = curH();
    $("cd-h").textContent = h === null ? "Mất tín hiệu" : vn(h, 1) + " cm";
    $("cd-d").textContent = vn(curD(), 1) + " cm";
    $("cd-true").textContent = S.protocol !== "SIM" ? "—" : vn(hT, 1) + " cm" + (h !== null && Math.abs(h - hT) >= 0.8 ? " · lệch " + (h - hT > 0 ? "+" : "") + vn(h - hT, 1) : "");
    $("cd-blind").textContent = "h ≤ " + vn(Math.max(0, H0cal - 20), 0) + " cm";
  };

  const watchFloats = function () {
    S.floatSnap = S.floatSnap || {};
    const t = new Date().toTimeString().split(" ")[0];
    if (S._pl !== undefined && S._pl !== null && S.lsll101 !== null && S._pl !== S.lsll101 && S.mA !== null) S.floatSnap.low = { time: t, h: S.mA };
    if (S._ph !== undefined && S._ph !== null && S.lshh101 !== null && S._ph !== S.lshh101 && S.mA !== null) S.floatSnap.high = { time: t, h: S.mA };
    S._pl = S.lsll101; S._ph = S.lshh101;
  };

  const floatRows = function () {
    const f = S.floatSnap || {};
    const tol = cur("filt.floatTol") || 1;
    const row = function (key, name, ref) {
      const r = f[key];
      const dev = r ? r.h - ref : null;
      const tone = dev === null ? "" : Math.abs(dev) <= tol ? "badge-ok" : "badge-warn";
      return "<tr><td><b>" + name + "</b></td><td class='t-num'>" + ref + " cm</td><td class='t-num'>" + (r ? vn(r.h, 1) + " cm" : "—") + "</td>" +
        "<td class='t-num'>" + (r ? '<span class="badge ' + tone + '">' + (dev > 0 ? "+" : "") + vn(dev, 1) + " cm</span>" : "—") + "</td>" +
        "<td>" + (r ? r.time : "Chưa có lần đổi") + "</td>" +
        "<td><button type='button' class='btn btn-sm' data-float='" + key + "'" + (!r || locked() || side !== "A" ? " disabled" : "") + ">Bù lệch</button></td></tr>";
    };
    return side === "A"
      ? row("low", "LSLL-101 · thấp", 5) + row("high", "LSHH-101 · cao", 20)
      : "<tr><td colspan='6'>Bể B chỉ có phao đầy LSHH-102 (20 cm); đối chiếu khi phao đầy tác động.</td></tr>";
  };

  const renderBar = function (err) {
    const keys = Object.keys(pending);
    const lk = locked();
    const lock = $("cd-lock");
    lock.className = "badge " + (lk ? "badge-warn" : "badge-ok");
    lock.textContent = lk ? "Đang " + (S.mode === "AUTO" ? "TỰ ĐỘNG" : "BẰNG TAY") + " · chỉ xem" : "Chế độ TẮT · được sửa";
    $("cd-goto-off").hidden = !lk || S.protocol !== "SIM";
    $("cd-pend-n").textContent = keys.length;
    const items = keys.map(function (k) {
      const a = get(S.cfg, k), b = pending[k];
      return lbl(k) + ": " + (typeof b === "boolean" ? (a ? "bật" : "tắt") + " → " + (b ? "bật" : "tắt") : fmt(k, a) + " → " + fmt(k, b));
    });
    // Bản 4: tóm tắt tối đa 2 mục để không cắt chữ; đủ danh sách ở chú thích khi rê chuột
    const pl = $("cd-pend-list");
    pl.textContent = items.length ? items.slice(0, 2).join(" · ") + (items.length > 2 ? " · và " + (items.length - 2) + " mục khác" : "") : "Chưa có thay đổi";
    pl.title = items.join("\n");
    const bad = Object.keys(err).length;
    $("cd-why").textContent = lk && keys.length ? "Chuyển sang TẮT để áp dụng" : (bad ? "Còn " + bad + " lỗi nhập" : "");
    $("cd-apply").disabled = !keys.length || lk || bad > 0;
    $("cd-cancel").disabled = !keys.length;
    $("cd-hist").textContent = "Lịch sử (" + history.length + ")";
  };

  // ---------------- Hộp hướng dẫn ----------------
  const steps = function (a) { return '<div class="cd-steps">' + a.map(function (s, i) { return '<div class="cd-step"><i>' + (i + 1) + "</i><span>" + s + "</span></div>"; }).join("") + "</div>"; };
  const field = function (id, lab, sub, val, unit) {
    return '<div class="cd-field"><label for="' + id + '">' + lab + (sub ? "<small>" + sub + "</small>" : "") + "</label><span></span>" +
      '<input class="text-input cd-in" id="' + id + '" value="' + val + '" inputmode="decimal"/><span class="cd-unit">' + unit + "</span></div>";
  };
  const pfield = function (id, lab, val, unit) {
    return '<div class="cd-field"><label for="' + id + '">' + lab + '</label><input class="text-input cd-in" id="' + id + '" value="' + val + '" inputmode="decimal"/><span class="cd-unit">' + unit + "</span></div>";
  };
  const result = function (rows, note) {
    return '<div class="cd-result"><h4>KẾT QUẢ SẼ ĐƯA VÀO THAY ĐỔI CHỜ</h4>' + rows.map(function (r) {
      return '<div class="r"><span>' + r[0] + '</span><b class="' + (r[2] ? "chg" : "") + '">' + r[1] + "</b></div>";
    }).join("") + "</div>" + (note || "");
  };
  const empty = function (msg) { return '<div class="cd-result empty">' + msg + "</div>"; };

  const WIZ = {
    move: {
      title: "Đổi chiều cao lắp đầu dò",
      body: function () {
        const H0 = cur("cal." + side + ".H0");
        return '<p class="cd-intro">Dùng khi bạn <b>dời đầu dò lên hoặc xuống</b>, ví dụ hôm nay cách đáy 50 cm, mai đổi sang 60 cm. Chỉ cần đo lại khoảng cách từ đầu dò tới đáy bể.</p>' +
          steps(["Dời đầu dò tới vị trí mới, siết chắc.", "Đo bằng thước từ mặt đầu dò thẳng xuống đáy bể.", "Nhập số đo, xem kết quả rồi bấm “Đưa vào thay đổi chờ”."]) +
          field("wz-h0", "Chiều cao lắp mới H₀", "Đang dùng " + vn(H0, 1) + " cm", vn(H0 + 10, 1), "cm") +
          '<label class="io-check"><input type="checkbox" id="wz-moved" checked/> Mô phỏng: coi như đầu dò đã được dời tới vị trí mới</label><div id="wz-prev"></div>';
      },
      preview: function () {
        const H0n = num($("wz-h0").value), c = S.cfg.cal[side];
        if (H0n === null || H0n < 20 || H0n > 120) return { err: "H₀ phải trong khoảng 20 – 120 cm.", html: empty("Nhập chiều cao lắp mới.") };
        const hT = trueH();
        const dNew = (H0n - hT) / S.mount[side].k;
        const after = H0n - c.k * dNew + c.off;
        const wrong = c.H0 - c.k * dNew + c.off;
        return {
          html: result([["H₀", vn(c.H0, 1) + " → " + vn(H0n, 1) + " cm", true], ["Mức tính được sau khi áp dụng", vn(after, 1) + " cm (mức thật " + vn(hT, 1) + " cm)"], ["Đo tin cậy tới", "h ≤ " + vn(H0n - 20, 0) + " cm"]],
            '<div class="cd-note">Nếu dời đầu dò mà KHÔNG cập nhật H₀, web sẽ đọc sai ' + vn(wrong - hT, 1) + " cm.</div>"),
          apply: function () { pending["cal." + side + ".H0"] = H0n; if ($("wz-moved").checked) S.mount[side].H0 = H0n; }
        };
      }
    },
    offset: {
      title: "Chỉnh lệch 1–2 cm",
      body: function () {
        return '<p class="cd-intro">Dùng khi số trên web <b>lệch mực nước thật khoảng 1–2 cm</b>. Bạn đo mực nước bằng thước, web tự tính bù lệch.</p>' +
          steps(["Để nước đứng yên vài giây.", "Dựng thước sát thành bể, đọc mực nước tính từ đáy.", "Nhập số đọc được, kiểm tra kết quả."]) +
          field("wz-real", "Mực nước đo bằng thước", "Mô phỏng gợi ý mức thật " + vn(trueH(), 1) + " cm", vn(trueH(), 1), "cm") + '<div id="wz-prev"></div>';
      },
      preview: function () {
        const real = num($("wz-real").value), h = curH(), c = S.cfg.cal[side];
        if (real === null) return { err: "Nhập mực nước đo bằng thước.", html: empty("Nhập số đo bằng thước.") };
        if (h === null) return { err: "Cảm biến đang mất tín hiệu.", html: empty("Cảm biến đang mất tín hiệu.") };
        const offN = Math.round((c.off + (real - h)) * 10) / 10;
        const big = Math.abs(real - h) > 3;
        return {
          html: result([["Web đang đọc", vn(h, 1) + " cm"], ["Thước đo được", vn(real, 1) + " cm"], ["Bù lệch", vn(c.off, 1) + " → " + vn(offN, 1) + " cm", true], ["Sau khi áp dụng web sẽ đọc", vn(real, 1) + " cm"]],
            big ? '<div class="cd-note">Lệch hơn 3 cm: nên kiểm lại H₀ hoặc dùng hiệu chuẩn 2 điểm thay vì chỉ bù lệch.</div>' : '<div class="cd-note ok">Lệch nhỏ — bù lệch là đủ.</div>'),
          apply: function () { pending["cal." + side + ".off"] = offN; }
        };
      }
    },
    two: {
      title: "Hiệu chuẩn 2 điểm",
      body: function () {
        const pt = function (n, hv, dv, sim) {
          return '<div class="cd-point"><h4>Điểm ' + n + '<span class="badge badge-neutral" id="wz-st' + n + '">Chưa ghi</span></h4>' +
            pfield("wz-h" + n, "Mực nước (thước)", hv, "cm") + pfield("wz-d" + n, "Khoảng cách siêu âm d", dv, "cm") +
            '<button type="button" class="btn btn-sm" data-getd="' + n + '" style="width:100%;margin-top:8px">Lấy d từ cảm biến ngay bây giờ</button>' + (sim || "") + "</div>";
        };
        return '<p class="cd-intro">Dùng khi <b>không chắc H₀</b> hoặc cảm biến đọc lệch nhiều. Đo ở <b>hai mức nước cách nhau ít nhất 5 cm</b>, web tự tính lại H₀ và k.</p>' +
          steps(["Ghi điểm 1 ở mực nước hiện tại: đọc thước rồi bấm “Lấy d”.", "Đổi mực nước ít nhất 5 cm (bơm đi hoặc cho nước vào).", "Ghi điểm 2 giống bước 1, xem kết quả bên dưới."]) +
          '<div class="cd-points">' + pt(1, vn(trueH(), 1), vn(curD(), 1)) +
          pt(2, "", "", '<button type="button" class="btn btn-sm" data-simshift="-8" style="width:100%;margin-top:6px">Mô phỏng: hạ mực nước 8 cm</button>') + '</div><div id="wz-prev"></div>';
      },
      preview: function () {
        const h1 = num($("wz-h1").value), d1 = num($("wz-d1").value), h2 = num($("wz-h2").value), d2 = num($("wz-d2").value);
        const st = function (n, ok) { const e = $("wz-st" + n); if (e) { e.className = "badge " + (ok ? "badge-ok" : "badge-neutral"); e.textContent = ok ? "Đã ghi" : "Chưa ghi"; } };
        st(1, h1 !== null && d1 !== null); st(2, h2 !== null && d2 !== null);
        if ([h1, d1, h2, d2].some(function (v) { return v === null; })) return { err: "Cần đủ 2 điểm.", html: empty("Nhập đủ điểm 1 và điểm 2 để xem kết quả.") };
        if (Math.abs(h1 - h2) < 5) return { err: "Hai mực nước phải cách nhau ít nhất 5 cm.", html: empty("Hai điểm đang quá gần nhau.") };
        if (d1 === d2) return { err: "Hai giá trị d không được bằng nhau.", html: empty("Hai giá trị d đang bằng nhau.") };
        const k = (h1 - h2) / (d2 - d1), H0 = h1 + k * d1, c = S.cfg.cal[side];
        if (k < 0.8 || k > 1.2) return { err: "k = " + vn(k, 3) + " nằm ngoài 0,8 – 1,2: kiểm tra lại số đo.", html: empty("Kết quả bất thường, chưa dùng được.") };
        const d = curD();
        return {
          html: result([["H₀", vn(c.H0, 1) + " → " + vn(H0, 1) + " cm", Math.abs(H0 - c.H0) >= 0.05], ["k", vn(c.k, 3) + " → " + vn(k, 3), Math.abs(k - c.k) >= 0.0005], ["Bù lệch", vn(c.off, 1) + " → 0,0 cm", c.off !== 0],
            ["Kiểm tra: mức hiện tại theo kết quả mới", (d === null ? "—" : vn(H0 - k * d, 1)) + " cm (mức thật " + vn(trueH(), 1) + " cm)"]],
            Math.abs(H0 - c.H0) < 0.3 && Math.abs(k - c.k) < 0.005 && c.off === 0 ? '<div class="cd-note ok">Kết quả gần như trùng thông số đang dùng: cảm biến đang đo đúng.</div>' : '<div class="cd-note">Thông số sẽ thay đổi; bấm “Đưa vào thay đổi chờ” rồi “Áp dụng”.</div>'),
          apply: function () { pending["cal." + side + ".H0"] = Math.round(H0 * 10) / 10; pending["cal." + side + ".k"] = Math.round(k * 1000) / 1000; pending["cal." + side + ".off"] = 0; }
        };
      }
    }
  };

  const wizRefresh = function () {
    if (!wiz) return null;
    const r = WIZ[wiz].preview();
    $("wz-prev").innerHTML = r.html || "";
    $("cd-wiz-err").textContent = r.err || "";
    $("cd-wiz-ok").disabled = Boolean(r.err);
    return r;
  };
  const openWiz = function (key) {
    wiz = key;
    $("cd-wiz-title").textContent = WIZ[key].title + " · " + (side === "A" ? "LT-101 Bể A" : "LT-102 Bể B");
    $("cd-wiz-body").innerHTML = WIZ[key].body();
    $("cd-modal").hidden = false;
    wizRefresh();
    const first = $("cd-wiz-body").querySelector("input"); if (first) first.focus();
  };
  const closeWiz = function () { wiz = null; $("cd-modal").hidden = true; };

  ns.CaiDat = {
    init: function (state, renderAll) {
      S = state; rerender = renderAll;
      const page = $("page-3");
      if (!page) return;
      page.addEventListener("input", function (ev) {
        const p = ev.target.getAttribute("data-cfg");
        if (!p) return;
        const v = num(ev.target.value);
        if (v !== null && v === get(S.cfg, p)) delete pending[p]; else pending[p] = v;
        rerender();
      });
      page.addEventListener("click", function (ev) {
        const t = ev.target;
        const sb = t.closest("[data-cal-side]");
        if (sb) { side = sb.getAttribute("data-cal-side"); document.querySelectorAll("[data-cal-side]").forEach(function (b) { b.classList.toggle("active", b === sb); }); rerender(); return; }
        const tg = t.closest("[data-rule]");
        if (tg && !tg.disabled) { const p = "rules." + tg.getAttribute("data-rule"); const nv = !cur(p); if (nv === get(S.cfg, p)) delete pending[p]; else pending[p] = nv; rerender(); return; }
        const wz = t.closest("[data-wiz]");
        if (wz && !wz.disabled) { openWiz(wz.getAttribute("data-wiz")); return; }
        const fl = t.closest("[data-float]");
        if (fl && !fl.disabled) { const r = S.floatSnap[fl.getAttribute("data-float")]; const ref = fl.getAttribute("data-float") === "low" ? 5 : 20; pending["cal.A.off"] = Math.round((cur("cal.A.off") - (r.h - ref)) * 10) / 10; rerender(); return; }
        const gd = t.closest("[data-getd]");
        if (gd) {
          const n = gd.getAttribute("data-getd");
          $("wz-d" + n).value = vn(curD(), 1);
          if (!$("wz-h" + n).value) $("wz-h" + n).value = vn(trueH(), 1);
          wizRefresh(); return;
        }
        const sh = t.closest("[data-simshift]");
        if (sh) {
          const key = side === "A" ? "lt101" : "lt102";
          S[key] = ns.cmToPct(Math.max(1, trueH() + Number(sh.getAttribute("data-simshift"))));
          sh.textContent = "Đã hạ nước — chờ 1 giây rồi bấm “Lấy d”";
          return;
        }
        if (t.id === "cd-goto-off") { ns.SimEngine.setMode(S, "OFF"); rerender(); return; }
        if (t.id === "cd-cancel") { Object.keys(pending).forEach(function (k) { delete pending[k]; }); rerender(); return; }
        if (t.id === "cd-apply") {
          const keys = Object.keys(pending);
          const items = keys.map(function (k) { const a = get(S.cfg, k), b = pending[k]; return lbl(k) + ": " + (typeof b === "boolean" ? (b ? "bật" : "tắt") : fmt(k, a) + " → " + fmt(k, b)); });
          keys.forEach(function (k) { put(S.cfg, k, pending[k]); delete pending[k]; });
          history.unshift({ time: new Date().toTimeString().split(" ")[0], items: items });
          ns.addLog(S, "info", "Áp dụng cài đặt: " + items.join(" · ") + ".");
          rerender(); return;
        }
        if (t.id === "cd-hist") { const b = $("cd-histbox"); b.hidden = !b.hidden; b.innerHTML = history.length ? history.map(function (h) { return "<div><strong>" + h.time + "</strong> · " + esc(h.items.join(" · ")) + "</div>"; }).join("") : "<div>Chưa áp dụng thay đổi nào.</div>"; return; }
        if (t.id === "cd-wiz-close" || t.id === "cd-wiz-cancel" || t.id === "cd-modal") { closeWiz(); return; }
        if (t.id === "cd-wiz-ok") { const r = wizRefresh(); if (r && r.apply) { r.apply(); closeWiz(); rerender(); } }
      });
      $("cd-modal").addEventListener("input", wizRefresh);
      $("cd-modal").addEventListener("change", wizRefresh);
      document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && wiz) closeWiz(); });
    },

    render: function (state) {
      S = state;
      watchFloats();
      if (state.activeTab !== "page-3" || state.protocol !== "SIM") return;  // Nối ESP32 thì dùng js/cai-dat-that.js
      const err = validate();
      const lk = locked();
      if (!drawRuler(err)) fill("cd-thr-rows", ["th.floatHigh", "th.support", "th.start", "th.supportOff", "th.stop"].map(function (p) { return rowHtml(p, err); }).join(""));
      fill("cd-time-rows", ["t.start", "t.stop", "t.hold", "t.trend", "t.noFlow", "t.rotateH"].map(function (p) { return tileHtml(p, err); }).join(""));
      fill("cd-filt-rows", ["filt.sample", "filt.median", "filt.avg", "filt.dead", "filt.noiseErr", "filt.floatTol"].map(function (p) { return rowHtml(p, err, true); }).join(""));
      fill("cd-rule-rows", RULES.map(function (r) {
        const p = "rules." + r[0], on = cur(p);
        return '<div class="cd-row tog"' + kk(p) + '><span class="cd-lab">' + r[1] + "<small>" + r[2] + '</small></span><span class="cd-tag">' + (has(p) ? "chờ áp dụng" : "") + "</span>" + dot("tạm") + '<button type="button" class="cd-tog' + (on ? " on" : "") + '" data-rule="' + r[0] + '" aria-pressed="' + on + '" aria-label="' + r[1] + '"' + (lk ? " disabled" : "") + "></button></div>";
      }).join(""));
      // Bản 4: khối Kết nối cũ (3 dòng, có "Mạng giám sát") đã thay bằng js/ban4.js — mục 13
      fill("cd-cal-rows", ["H0", "k", "off"].map(function (k) { return rowHtml("cal." + side + "." + k, err); }).join(""));
      document.querySelectorAll(".cd-act").forEach(function (b) { b.disabled = lk; b.title = lk ? "Chuyển sang TẮT để hiệu chuẩn" : ""; });
      fill("cd-float-rows", floatRows());
      if ($("cd-tank")) drawTank();
      drawInstall();
      renderBar(err);
    }
  };

  document.addEventListener("input", function (ev) {
    if (ev.target && ev.target.id === "cd-hv" && S) { S.hv101Pct = Number(ev.target.value); if (rerender) rerender(); }
  });
})(window.TDHQ);
