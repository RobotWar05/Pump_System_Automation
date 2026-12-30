/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3)
   File: js/view-twin.js
   Purpose: Vẽ sơ đồ P&ID v7 (nước có sóng, thang cm, ống có dòng chảy),
            tooltip, hộp tinh chỉnh và trạng thái thiết bị trên Trang 1
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  const setText = function (id, txt) {
    const el = document.getElementById(id);
    if (el && el.textContent !== txt) el.textContent = txt;
  };

  const pwmToPct = function (pwm) {
    return Math.round((pwm / 255) * 100);
  };

  const cmText = function (pct) {
    return ns.pctToCm(pct).toFixed(1);
  };

  // Hình học vùng nước trong từng bể (đơn vị SVG, khớp clipPath trong index.html)
  const TANKS = {
    A: { id: "water-a", x0: 103, w: 294, bottom: 467, h: 204 },
    B: { id: "water-b", x0: 873, w: 294, bottom: 257, h: 184 }
  };

  const wavePath = function (len, wl, amp, closed) {
    const n = Math.ceil(len / wl);
    let d = "M0 0";
    for (let i = 0; i < n; i++) {
      d += " q " + (wl / 4) + " " + (-amp) + " " + (wl / 2) + " 0 t " + (wl / 2) + " 0";
    }
    if (closed) d += " L " + (n * wl) + " 400 L 0 400 Z";
    return d;
  };

  const mk = function (tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  };

  const buildWater = function (t) {
    const host = document.getElementById(t.id);
    if (!host) return;
    host.appendChild(mk("rect", { class: "tank-water-body", x: t.x0, y: 6, width: t.w, height: 400 }));
    const g = mk("g", { transform: "translate(" + t.x0 + ",0)" });
    g.appendChild(mk("path", { class: "wave wave-2", d: wavePath(t.w + 300, 120, 4, true) }));
    g.appendChild(mk("path", { class: "wave wave-1", d: wavePath(t.w + 160, 80, 5, true) }));
    g.appendChild(mk("path", { class: "wave-crest", d: wavePath(t.w + 160, 80, 5, false) }));
    host.appendChild(g);
  };

  // Thang cm bên trái Bể A: 0..25 cm (vạch nhỏ 1 cm, vạch lớn 5 cm)
  const buildRuler = function () {
    const host = document.getElementById("ruler-a");
    if (!host) return;
    const yBottom = 470;
    const pxPerCm = 210 / ns.CFG.tankHeightCm;
    for (let k = 0; k <= ns.CFG.tankHeightCm; k++) {
      const y = yBottom - k * pxPerCm;
      const major = k % 5 === 0;
      host.appendChild(mk("line", { class: "ruler-tick", x1: major ? 84 : 90, y1: y, x2: 100, y2: y }));
      if (major) {
        const t = mk("text", { class: "svg-text-ruler", x: 78, y: y + 4, "text-anchor": "end" });
        t.textContent = String(k);
        host.appendChild(t);
      }
    }
    const unit = mk("text", { class: "svg-text-ruler", x: 78, y: 245, "text-anchor": "end" });
    unit.textContent = "cm";
    host.appendChild(unit);
  };

  const floatText = function (v) {
    return v === null || v === undefined ? "—" : v ? "TÁC ĐỘNG" : "Bình thường";
  };

  const fsmLabel = function (state) {
    if (state.protocol !== "SIM") return ns.ESP.nhan();
    if (state.eStop) return { text: "DỪNG KHẨN", tone: "danger" };
    if (state.simOvercurrent) return { text: "QUÁ DÒNG", tone: "danger" };
    if (state.simUartFault) return { text: "MẤT LIÊN LẠC NANO", tone: "danger" };
    if (state.latch) return { text: "SỰ CỐ " + state.latch, tone: "danger" };
    if (state.mode === "OFF") return { text: "Tắt", tone: "neutral" };
    if (state.mode === "MANUAL") return { text: "Bằng tay", tone: "warn" };
    if (state.fsmState === "AUTO_HOLD") return { text: "Tự động · chờ lệnh CHẠY", tone: "neutral" };
    if (state.lshh101 || (state.auto && state.auto.overloadValve)) return { text: state.lshh101 ? "Tự động · phao cao A" : "Tự động · quá tải", tone: "warn" };
    if (state.fsmState === "AUTO_WAIT") return { text: "Tự động · chờ nước", tone: "info" };
    if (state.fsmState === "AUTO_RUN2") return { text: "Tự động · 2 bơm", tone: "ok" };
    return { text: "Tự động · 1 bơm", tone: "ok" };
  };

  const TONE_VAR = {
    danger: "var(--status-danger)",
    warn: "var(--status-warn)",
    ok: "var(--status-ok)",
    info: "var(--accent)",
    neutral: "var(--text-secondary)"
  };

  ns.ViewTwin = {
    init: function () {
      buildWater(TANKS.A);
      buildWater(TANKS.B);
      buildRuler();
    },

    getTooltipInfo: function (state, nodeId) {
      const name = ns.NODE_NAMES[nodeId] || nodeId;
      const p1Pct = pwmToPct(state.p1Pwm);
      const p2Pct = pwmToPct(state.p2Pwm);
      const sim = state.protocol === "SIM";
      switch (nodeId) {
        case "TK-101":
          return { title: name, val: "Mực nước đo: " + ns.vn(state.mA, 1) + " cm" + (sim ? " · thật " + ns.vn(ns.pctToCm(state.lt101), 1) + " cm" : ""), hint: sim ? "Nhấp để chỉnh mực nước (mô phỏng)" : "" };
        case "TK-102":
          return { title: name, val: "Mực nước đo: " + ns.vn(state.mB, 1) + " cm" + (sim ? " · thật " + ns.vn(ns.pctToCm(state.lt102), 1) + " cm" : ""), hint: sim ? "Nhấp để chỉnh mực nước (mô phỏng)" : "" };
        case "LT-101":
          return { title: name, val: (sim ? "d = " + ns.vn(state.dA, 1) + " cm → h = " : "Mực nước: ") + ns.vn(state.mA, 1) + " cm", hint: "Siêu âm JSN-SR04T" };
        case "LT-102":
          return { title: name, val: (sim ? "d = " + ns.vn(state.dB, 1) + " cm → h = " : "Mực nước: ") + ns.vn(state.mB, 1) + " cm", hint: "Siêu âm JSN-SR04T" };
        case "P-101":
          return { title: name, val: (state.p1Pwm >= 100 ? "Đang chạy · cấp " + state.p1Pwm : (state.simP1Fault ? "LỖI · đã khóa" : "Đang tắt")) + " · " + ns.vn(state.p1CurrentA, 2) + " A", hint: !sim ? "Nhấp để chạy, đổi cấp bơm" : state.mode === "MANUAL" ? "Nhấp để BẬT / TẮT và xem thông tin" : "Nhấp để xem · chuyển Manual trước khi điều khiển" };
        case "P-102":
          return { title: name, val: (state.p2Pwm >= 100 ? "Đang chạy · cấp " + state.p2Pwm : (state.simP2Fault ? "LỖI · đã khóa" : "Đang tắt")) + " · " + ns.vn(state.p2CurrentA, 2) + " A", hint: !sim ? "Nhấp để chạy, đổi cấp bơm" : state.mode === "MANUAL" ? "Nhấp để BẬT / TẮT và xem thông tin" : "Nhấp để xem · chuyển Manual trước khi điều khiển" };
        case "XV-101":
          return { title: name, val: state.sv101Open === null ? "—" : state.sv101Open ? "Lệnh: MỞ hồi B → A" : "Lệnh: ĐÓNG", hint: !sim ? (state.mode === "MANUAL" ? "Nhấp để mở, đóng van" : "AUTO: ESP32 tự đóng mở") : state.mode === "MANUAL" ? "Nhấp để đổi lệnh · chưa có phản hồi vị trí" : "Nhấp để xem · chuyển Manual trước khi đổi lệnh" };
        case "HV-101":
          return { title: name, val: "Độ mở (nhập tay): " + state.hv101Pct + "%", hint: "Van tay: web không đọc được · nhấp để nhập" };
        case "HV-102A":
        case "HV-102B":
          return { title: name, val: "Van tay — người vận hành thao tác", hint: "Chỉ ký hiệu theo P&ID, web không điều khiển" };
        case "NRV-101":
        case "NRV-102":
          return { title: name, val: "Chỉ cho nước đi A → B", hint: "Chỉ ký hiệu theo P&ID" };
        case "FT-101":
          return { title: name, val: "Lưu lượng: " + ns.vn(state.ft101Lpm, 1) + " L/phút", hint: "Nhánh hồi tự chảy B → A" };
        case "FT-102":
          return { title: name, val: "Lưu lượng: " + ns.vn(state.ft102Lpm, 1) + " L/phút", hint: "Nhánh bơm thoát A → B" };
        case "IT-101":
          return { title: name, val: "Dòng: " + ns.vn(state.p1CurrentA, 2) + " A", hint: "Đo dòng riêng (chưa nghiệm thu phần cứng)" };
        case "IT-102":
          return { title: name, val: "Dòng: " + ns.vn(state.p2CurrentA, 2) + " A", hint: "Đo dòng riêng (chưa nghiệm thu phần cứng)" };
        case "LSHH-101":
          return { title: name, val: floatText(state.lshh101), hint: sim ? "Nhấp để giả lập tác động" : "Chỉ xem" };
        case "LSLL-101":
          return { title: name, val: floatText(state.lsll101), hint: sim ? "Nhấp để giả lập tác động" : "Chỉ xem" };
        case "LSHH-102":
          return { title: name, val: floatText(state.lshh102), hint: sim ? "Nhấp để giả lập tác động" : "Chỉ xem" };
        case "HS-001":
          return { title: name, val: state.eStop ? "ĐÃ NHẤN" : "Bình thường", hint: sim ? "Mô phỏng nút cứng · nhấp để nhấn / nhả" : "Nút cứng tại bảng" };
        case "YA-001":
          return { title: name, val: this.alarmActive(state) ? "ĐANG KÊU" : "Tắt", hint: "Kêu khi có cảnh báo hoặc dừng khẩn" };
        default:
          return { title: name, val: "", hint: "" };
      }
    },

    alarmActive: function (state) {
      if (state.protocol !== "SIM") return Boolean(state.coi);
      const loi = Boolean(state.latch || state.eStop || state.simP1Fault || state.lshh101 || state.lshh102 || state.simFt101 || (state.auto && state.auto.overloadValve));
      if (!loi) state.coiIm = false;
      return Boolean(state.coiTay) || (loi && !state.coiIm);
    },

    buildPopoverDOM: function (state) {
      const pop = document.getElementById("device-popover");
      const body = document.getElementById("pop-body");
      if (!pop || !body) return;

      if (!state.popoverNode) {
        pop.classList.remove("open");
        return;
      }

      pop.classList.add("open");
      const nodeId = state.popoverNode;
      setText("pop-title", ns.NODE_NAMES[nodeId] || nodeId);
      const sim = state.protocol === "SIM";

      if (nodeId === "P-101" || nodeId === "P-102") {
        const isP1 = nodeId === "P-101";
        const pwm = isP1 ? state.p1Pwm : state.p2Pwm;
        const curr = isP1 ? state.p1CurrentA : state.p2CurrentA;
        const isOn = pwm >= 100;
        const chon = sim ? pwm : ns.ESP.mucChon(isP1 ? 0 : 1);
        const pIdx = isP1 ? 1 : 2;
        const steps = [
          { pwm: 0, lbl: "Tắt" },
          { pwm: 100, lbl: "100" },
          { pwm: 150, lbl: "150" },
          { pwm: 200, lbl: "200" },
          { pwm: 255, lbl: "255" }
        ];

        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="sub-info" id="pop-live-text">Lệnh: <strong>' + (pwm === null ? "—" : isOn ? "cấp " + pwm : "Đang tắt") + '</strong></span>' +
            '<span class="badge ' + (isOn ? "badge-ok" : "badge-neutral") + '" id="pop-live-badge">' + ns.vn(curr, 2) + ' A</span>' +
          '</div>' +
          '<div class="input-group">' +
            '<span class="input-label">CẤP BƠM (LỆNH PWM)</span>' +
            '<div class="pwm-grid">' +
              steps.map(function (s) {
                const active = (chon < 100 && s.pwm === 0) || (chon >= 100 && s.pwm === chon);
                return '<button type="button" class="pwm-btn ' + (active ? "active" : "") + '" data-pop-action="set-pwm" data-pump="' + pIdx + '" data-pwm="' + s.pwm + '">' + s.lbl + '</button>';
              }).join("") +
            '</div>' +
          '</div>';
      } else if (nodeId === "XV-101") {
        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="sub-info">Lệnh van:</span>' +
            '<span class="badge ' + (state.sv101Open ? "badge-ok" : "badge-neutral") + '" id="pop-live-badge">' + (state.sv101Open === null ? "—" : state.sv101Open ? "Lệnh MỞ" : "Lệnh ĐÓNG") + '</span>' +
          '</div>' +
          '<div class="sub-info" id="pop-live-text">Lưu lượng hồi: ' + ns.vn(state.ft101Lpm, 1) + ' L/phút</div>' +
          (sim || state.mode === "MANUAL" ? '<button type="button" class="btn btn-sm ' + (state.sv101Open ? "btn-red" : "btn-green") + '" data-pop-action="toggle-sv" style="width:100%">' +
            (state.sv101Open ? "Đóng van XV-101" : "Mở van XV-101") +
          '</button>' : "") +
          '<div class="hint-short">Chưa có phản hồi vị trí van: đây là lệnh, không phải vị trí đã xác minh.</div>';
      } else if (nodeId === "HV-101") {
        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="input-label">ĐỘ MỞ VAN TAY</span>' +
            '<strong class="num" id="pop-live-text">' + state.hv101Pct + '%</strong>' +
          '</div>' +
          '<input type="range" id="pop-slider-hv" min="0" max="100" value="' + state.hv101Pct + '" />' +
          '<div class="pwm-grid cols-4">' +
            [25, 50, 75, 100].map(function (v) {
              return '<button type="button" class="pwm-btn ' + (state.hv101Pct === v ? "active" : "") + '" data-pop-action="set-hv" data-val="' + v + '">' + v + '%</button>';
            }).join("") +
          '</div>' +
          '<div class="hint-short">Nhập tay để mô phỏng. Web không đọc được van tay thật.</div>';
      } else if (sim && (nodeId === "TK-101" || nodeId === "TK-102")) {
        const isA = nodeId === "TK-101";
        const lvl = isA ? state.lt101 : state.lt102;
        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="sub-info">Mực nước:</span>' +
            '<strong class="num" id="pop-live-text">' + lvl.toFixed(1) + '% · ' + cmText(lvl) + ' cm</strong>' +
          '</div>' +
          '<input type="range" id="pop-slider-tank" data-tank="' + (isA ? "A" : "B") + '" min="0" max="100" value="' + Math.round(lvl) + '" />' +
          '<div class="pwm-grid cols-4">' +
            [[20, 5], [48, 12], [60, 15], [72, 18]].map(function (v) {
              return '<button type="button" class="pwm-btn" data-pop-action="set-tank" data-tank="' + (isA ? "A" : "B") + '" data-val="' + v[0] + '">' + v[1] + ' cm</button>';
            }).join("") +
          '</div>' +
          '<div class="hint-short">Chỉnh mực nước chỉ có tác dụng trong mô phỏng.</div>';
      } else if (nodeId === "LSHH-101" || nodeId === "LSLL-101" || nodeId === "LSHH-102") {
        const key = nodeId === "LSHH-101" ? "forceLshh" : (nodeId === "LSLL-101" ? "forceLsll" : "forceLshh102");
        const val = nodeId === "LSHH-101" ? state.lshh101 : (nodeId === "LSLL-101" ? state.lsll101 : state.lshh102);
        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="sub-info">Trạng thái:</span>' +
            '<span class="badge ' + (val ? "badge-danger" : "badge-ok") + '" id="pop-live-badge">' + floatText(val) + '</span>' +
          '</div>' +
          (!sim ? "" : '<button type="button" class="btn btn-sm ' + (state[key] ? "btn-green" : "btn-red") + '" data-pop-action="toggle-fault" data-key="' + key + '" style="width:100%">' +
            (state[key] ? "Nhả giả lập" : "Giả lập tác động") +
          '</button>' +
          '<div class="hint-short">Phao tự đổi trạng thái theo mực nước; nút này ép trạng thái để thử bảo vệ.</div>');
      } else if (nodeId === "FT-101" || nodeId === "FT-102") {
        const isOut = nodeId === "FT-102";
        const flow = isOut ? state.ft102Lpm : state.ft101Lpm;
        body.innerHTML =
          '<div class="ctrl-row">' +
            '<span class="sub-info">Lưu lượng đo:</span>' +
            '<strong class="num" id="pop-live-text">' + ns.vn(flow, 2) + ' L/phút</strong>' +
          '</div>';
      } else {
        const info = this.getTooltipInfo(state, nodeId);
        body.innerHTML = '<div class="sub-info" id="pop-live-text"></div><p class="popover-control-note" id="pop-device-hint"></p>';
        setText("pop-live-text", info.val);
        setText("pop-device-hint", info.hint);
      }
      if (nodeId === "P-101" || nodeId === "P-102" || nodeId === "XV-101") {
        const notice = document.createElement("div");
        notice.id = "pop-control-notice";
        notice.className = "popover-notice";
        body.appendChild(notice);
      }
      this.updateControlAvailability(state);
    },

    updateControlAvailability: function (state) {
      const id = state.popoverNode;
      const reason = ns.getControlBlockReason ? ns.getControlBlockReason(state, id) : "";
      const notice = document.getElementById("pop-control-notice");
      if (notice) {
        notice.textContent = reason || (state.protocol !== "SIM") && (id === "XV-101" ? "Bấm là van đóng, mở ngay." : "Bấm cấp nào bơm chạy ngay cấp đó.") || "MANUAL · Nhấp hình thiết bị để bật/tắt. Giá trị đang được mô phỏng.";
      }
      document.querySelectorAll('#pop-body [data-pop-action="set-pwm"], #pop-body [data-pop-action="toggle-sv"]').forEach(function (btn) {
        btn.disabled = Boolean(reason);
        btn.title = reason;
      });
    },

    updatePopoverLive: function (state) {
      const pop = document.getElementById("device-popover");
      if (!pop) return;
      if (!state.popoverNode) {
        pop.classList.remove("open");
        return;
      }
      const nodeId = state.popoverNode;
      this.updateControlAvailability(state);
      if (nodeId === "P-101" || nodeId === "P-102") {
        const isP1 = nodeId === "P-101";
        const pwm = isP1 ? state.p1Pwm : state.p2Pwm;
        const curr = isP1 ? state.p1CurrentA : state.p2CurrentA;
        const isOn = pwm >= 100;
        const txt = document.getElementById("pop-live-text");
        if (txt) txt.innerHTML = "Lệnh: <strong>" + (pwm === null ? "—" : isOn ? "cấp " + pwm : "Đang tắt") + "</strong>";
        setText("pop-live-badge", ns.vn(curr, 2) + " A");
      } else if (nodeId === "XV-101") {
        setText("pop-live-badge", state.sv101Open === null ? "—" : state.sv101Open ? "Lệnh MỞ" : "Lệnh ĐÓNG");
        setText("pop-live-text", "Lưu lượng hồi: " + ns.vn(state.ft101Lpm, 1) + " L/phút");
      } else if (nodeId === "HV-101") {
        setText("pop-live-text", state.hv101Pct + "%");
      } else if (state.protocol === "SIM" && (nodeId === "TK-101" || nodeId === "TK-102")) {
        const lvl = nodeId === "TK-101" ? state.lt101 : state.lt102;
        setText("pop-live-text", lvl.toFixed(1) + "% · " + cmText(lvl) + " cm");
      } else if (nodeId === "LSHH-101" || nodeId === "LSLL-101" || nodeId === "LSHH-102") {
        const val = nodeId === "LSHH-101" ? state.lshh101 : (nodeId === "LSLL-101" ? state.lsll101 : state.lshh102);
        setText("pop-live-badge", floatText(val));
      } else if (nodeId === "FT-101" || nodeId === "FT-102") {
        const flow = nodeId === "FT-102" ? state.ft102Lpm : state.ft101Lpm;
        setText("pop-live-text", ns.vn(flow, 2) + " L/phút");
      } else {
        const info = this.getTooltipInfo(state, nodeId);
        setText("pop-live-text", info.val);
        setText("pop-device-hint", info.hint);
      }
    },

    render: function (state) {
      // 1. Huy hiệu thanh trên
      const st = fsmLabel(state);
      const statePill = document.getElementById("top-state-pill");
      if (statePill) {
        const cls = st.tone === "danger" ? "badge-danger" : (st.tone === "warn" ? "badge-warn" : (st.tone === "neutral" ? "badge-neutral" : (st.tone === "info" ? "badge-info" : "badge-ok")));
        statePill.className = "badge " + cls;
        statePill.textContent = st.text;
      }

      const linkPill = document.getElementById("top-link-pill");
      if (linkPill) {
        if (state.simUartFault) {
          linkPill.className = "badge badge-danger";
          linkPill.textContent = "Mất liên lạc Nano";
        } else if (state.simNetLoss) {
          linkPill.className = "badge badge-warn";
          linkPill.textContent = "Mất mạng · điều khiển tại chỗ vẫn chạy";
        } else if (state.protocol === "SIM") {
          linkPill.className = "badge badge-info";
          linkPill.textContent = "Mô phỏng cục bộ";
        } else {
          const kn = ns.ESP.trangThai().tt;
          linkPill.className = "badge " + (kn === "ok" ? "badge-ok" : kn === "cho" ? "badge-warn" : "badge-danger");
          linkPill.textContent = kn === "ok" ? "Đã nối ESP32" : kn === "cho" ? "Đang nối ESP32" : "Mất ESP32";
        }
      }

      // 2. Công tắc AUTO / MANUAL và nút dừng khẩn
      document.querySelectorAll(".mode-switch-btn[data-mode]").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-mode") === state.mode);
        btn.setAttribute("aria-pressed", String(btn.getAttribute("data-mode") === state.mode));
      });
      setText("btn-estop-text", state.eStop ? "Nhả khẩn" : "Dừng khẩn");

      // 3. Thẻ trạng thái trong sơ đồ
      setText("fo-state", st.text);
      setText("fo-msg", state.statusMessage);
      const card = document.getElementById("fo-card");
      if (card) card.style.setProperty("--sc-tone", TONE_VAR[st.tone] || TONE_VAR.info);

      // 4. Mực nước + sóng
      const setWater = function (t, pct) {
        const host = document.getElementById(t.id);
        if (!host) return;
        const p = Math.max(0, Math.min(100, pct)) / 100;
        const y = t.bottom - t.h * p;
        host.setAttribute("transform", "translate(0 " + y.toFixed(1) + ")");
        host.style.visibility = p < 0.004 ? "hidden" : "visible";
      };
      setWater(TANKS.A, state.lt101);
      setWater(TANKS.B, state.lt102);
      setText("svg-val-lt101", state.noData ? "—" : state.mA === null ? "MẤT TÍN HIỆU" : ns.vn(state.mA, 1) + " cm");
      setText("svg-sub-lt101", state.noData ? "chưa có số" : state.mA === null ? "kiểm tra cảm biến" : Math.round(ns.cmToPct(state.mA)) + " % · " + ns.vn(state.mA * ns.CFG.litrePerCm, 1) + " L");
      setText("svg-val-lt102", state.noData ? "—" : state.mB === null ? "MẤT TÍN HIỆU" : ns.vn(state.mB, 1) + " cm");
      setText("svg-sub-lt102", state.noData ? "chưa có số" : state.mB === null ? "kiểm tra cảm biến" : Math.round(ns.cmToPct(state.mB)) + " % · " + ns.vn(state.mB * ns.CFG.litrePerCm, 1) + " L");

      [["svg-val-lt101", state.mA], ["svg-val-lt102", state.mB]].forEach(function (x) {
        const el = document.getElementById(x[0]);
        if (el) el.style.fontSize = x[1] === null && !state.noData ? "16px" : "";
      });

      // 5. Dòng chảy trong ống
      const p1On = state.p1Pwm >= 100;
      const p2On = state.p2Pwm >= 100;
      const dischargeOn = state.ft102Lpm > 0.05;
      const returnOn = state.sv101Open && state.ft101Lpm > 0.05;

      const toggleFlow = function (id, active) {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("active", Boolean(active));
      };
      toggleFlow("flow-suction", dischargeOn);
      toggleFlow("flow-p1", dischargeOn && p1On && (state.protocol === "SIM" || !p2On));
      toggleFlow("flow-p2", dischargeOn && p2On && (state.protocol === "SIM" || !p1On));
      toggleFlow("flow-discharge", dischargeOn);
      toggleFlow("flow-return", returnOn);

      // 6. Số đo & trạng thái thiết bị
      setText("svg-val-ft101", state.simFt101 ? "LỖI" : ns.vn(state.ft101Lpm, 1));
      setText("svg-val-ft102", ns.vn(state.ft102Lpm, 1));
      setText("svg-state-hv101", "Mở " + state.hv101Pct + "%");
      setText("svg-state-sv101", state.sv101Open === null ? "—" : state.sv101Open ? "Lệnh MỞ" : "Lệnh ĐÓNG");
      const amp = function (a) { return ns.vn(a, 2) + " A"; };
      setText("svg-state-p1", state.noData ? "—" : p1On ? "PWM " + state.p1Pwm + " · " + amp(state.p1CurrentA) : (state.simP1Fault ? "LỖI · khóa" : "Dừng · " + amp(state.p1CurrentA)));
      setText("svg-state-p2", state.noData ? "—" : p2On ? "PWM " + state.p2Pwm + " · " + amp(state.p2CurrentA) : state.simP2Fault ? "LỖI · khóa" : "Dừng · " + amp(state.p2CurrentA));
      setText("svg-st-lshh101", floatText(state.lshh101));
      setText("svg-st-lsll101", floatText(state.lsll101));
      setText("svg-st-lshh102", floatText(state.lshh102));
      setText("svg-es", state.eStop ? "ĐÃ NHẤN" : "Bình thường");
      const alarmOn = this.alarmActive(state);
      setText("svg-ya", alarmOn ? "ĐANG KÊU" : "Tắt");

      const setNodeClasses = function (nodeId, isOn, isAlarm) {
        const el = document.getElementById("node-" + nodeId);
        if (!el) return;
        el.classList.toggle("is-selected", state.popoverNode === nodeId);
        el.classList.toggle("is-on", Boolean(isOn));
        el.classList.toggle("is-alarm", Boolean(isAlarm));
      };

      setNodeClasses("TK-101", false, state.lshh101 === 1);
      setNodeClasses("TK-102", false, state.lshh102 === 1);
      setNodeClasses("FT-101", returnOn, false);
      setNodeClasses("HV-101", false, false);
      setNodeClasses("XV-101", state.sv101Open, false);
      setNodeClasses("P-101", p1On, state.simOvercurrent || state.simP1Fault);
      setNodeClasses("P-102", p2On, state.simOvercurrent || state.simP2Fault);
      setNodeClasses("FT-102", p1On || p2On, false);
      setNodeClasses("IT-101", p1On, state.simOvercurrent);
      setNodeClasses("IT-102", p2On, state.simOvercurrent);
      setNodeClasses("LSHH-101", false, state.lshh101 === 1);
      setNodeClasses("LSLL-101", false, state.lsll101 === 1);
      setNodeClasses("LSHH-102", false, state.lshh102 === 1);
      setNodeClasses("HS-001", false, state.eStop);
      setNodeClasses("YA-001", false, alarmOn);

      if (state.hoveredNode) {
        const info = this.getTooltipInfo(state, state.hoveredNode);
        setText("tt-title", info.title);
        setText("tt-val", info.val);
        setText("tt-hint", info.hint);
      }

      this.updatePopoverLive(state);
    }
  };
})(window.TDHQ);
