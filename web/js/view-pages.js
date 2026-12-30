/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3)
   File: js/view-pages.js
   Purpose: Hiển thị Trang 2 (Nhật ký + Bảng số liệu căn lề chuẩn) và
            Trang 3 (6 thẻ thông số gom nhóm + cột Kết nối ESP32)
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const setText = function (id, txt) {
    const el = document.getElementById(id);
    if (el && el.textContent !== txt) el.textContent = txt;
  };

  const setWidth = function (id, pct) {
    const el = document.getElementById(id);
    if (el) el.style.width = Math.max(0, Math.min(100, pct)) + "%";
  };

  const setHeight = function (id, pct) {
    const el = document.getElementById(id);
    if (el) el.style.height = Math.max(0, Math.min(100, pct)) + "%";
  };

  const badgeHtml = function (tone, text) {
    const cls = tone === "danger" ? "badge-danger" : (tone === "warn" ? "badge-warn" : (tone === "ok" ? "badge-ok" : (tone === "info" ? "badge-info" : "badge-neutral")));
    return '<span class="badge ' + cls + '">' + text + '</span>';
  };

  ns.ViewPages = {
    render: function (state) {
      const p1On = state.p1Pwm >= 100;
      const p2On = state.p2Pwm >= 100;
      const cmA = ns.pctToCm(state.lt101).toFixed(1);
      const cmB = ns.pctToCm(state.lt102).toFixed(1);

      // 1. TRANG 2 - CỘT TRÁI: Nhật ký hoạt động
      const logList = document.getElementById("event-log-list");
      if (logList) {
        const lf = state.logFilter || "all";
        logList.innerHTML = state.logs
          .filter(function (item) { return lf === "all" || (lf === "warn" ? item.level === "warn" : item.level === "alarm"); })
          .map(function (item) {
            const cls = item.level === "alarm" ? "log-entry alarm" : (item.level === "warn" ? "log-entry warn" : "log-entry");
            const lbl = item.level === "alarm" ? "KHẨN CẤP" : (item.level === "warn" ? "CHÚ Ý" : "SỰ KIỆN");
            return (
              '<div class="' + cls + '">' +
                '<div class="log-meta">' +
                  '<span>' + lbl + '</span>' +
                  '<span class="mono">' + item.time + '</span>' +
                '</div>' +
                '<div class="log-msg">' + item.msg + '</div>' +
              '</div>'
            );
          })
          .join("");
      }

      // 2. TRANG 2 - CỘT GIỮA: Bảng số liệu tức thời & lịch sử
      // Quy ước: Cột chữ căn trái, Cột số căn phải (.t-num) cùng số chữ số thập phân, Cột trạng thái căn giữa (.t-center)
      const summaryBody = document.getElementById("sheet-live-summary");
      if (summaryBody) {
        const th = state.cfg.th;
        const rows = [
          { dev: "TK-101 · Hồ chứa A", param: "Mực nước đo (cm)", val: ns.vn(state.mA, 1),
            badge: state.mA === null ? badgeHtml("danger", "Mất tín hiệu") : state.lshh101 ? badgeHtml("warn", "Phao cao") : state.lsll101 ? badgeHtml("warn", "Phao thấp") : state.mA >= th.support ? badgeHtml("warn", "Trên mốc hỗ trợ") : badgeHtml("info", "Bình thường") },
          { dev: "TK-102 · Bể nguồn B", param: "Mực nước đo (cm)", val: ns.vn(state.mB, 1),
            badge: state.mB === null ? badgeHtml("danger", "Mất tín hiệu") : state.lshh102 ? badgeHtml("danger", "Phao đầy B") : badgeHtml("info", "Ổn định") },
          { dev: "P-101 · Bơm 1", param: "Cấp (lệnh) / Dòng (A)", val: (state.p1Pwm || "tắt") + " / " + ns.vn(state.p1CurrentA, 2),
            badge: state.simP1Fault ? badgeHtml("danger", "Lỗi · khóa") : p1On ? badgeHtml("ok", "Đang chạy") : badgeHtml("neutral", "Đang tắt") },
          { dev: "P-102 · Bơm 2", param: "Cấp (lệnh) / Dòng (A)", val: (state.p2Pwm || "tắt") + " / " + ns.vn(state.p2CurrentA, 2),
            badge: state.simP2Fault ? badgeHtml("danger", "Lỗi · khóa") : p2On ? badgeHtml("ok", "Đang chạy") : badgeHtml("neutral", "Đang tắt") },
          { dev: "FT-102 · Lưu lượng xả", param: "A → B (L/phút)", val: ns.vn(state.ft102Lpm, 1),
            badge: state.ft102Lpm > 0.05 ? badgeHtml("ok", "Có dòng") : badgeHtml("neutral", "Ngừng") },
          { dev: "FT-101 · Lưu lượng hồi", param: "B → A (L/phút)", val: state.simFt101 ? "—" : ns.vn(state.ft101Lpm, 1),
            badge: state.simFt101 ? badgeHtml("warn", "Lỗi cảm biến") : state.sv101Open ? badgeHtml("info", "Van mở") : badgeHtml("neutral", "Van đóng") },
          { dev: "Nguồn 12 VDC", param: state.protocol === "SIM" ? "Dòng / Công suất (A / W)" : "Dòng tổng (A)", val: ns.vn(state.totalCurrentA, 2) + (state.protocol === "SIM" ? " / " + ns.vn(state.totalPowerW, 1) : ""),
            badge: state.simOvercurrent ? badgeHtml("danger", "Quá dòng") : badgeHtml("ok", "An toàn") }
        ];

        if (state.noData) rows.forEach(function (r) { r.val = "—"; r.badge = badgeHtml("neutral", "Chưa có số"); });
        summaryBody.innerHTML = rows
          .map(function (r) {
            return (
              "<tr>" +
                "<td class='t-strong'>" + r.dev + "</td>" +
                "<td class='t-muted'>" + r.param + "</td>" +
                "<td class='t-num'>" + r.val + "</td>" +
                "<td class='t-center'>" + r.badge + "</td>" +
              "</tr>"
            );
          })
          .join("");
      }

      const histBody = document.getElementById("sheet-history-rows");
      if (histBody) {
        histBody.innerHTML = state.sheetRows
          .map(function (r) {
            return (
              "<tr" + (r.ev ? " class='ev-row'" : "") + ">" +
                "<td class='mono'>" + r.time + "</td>" +
                "<td class='t-num'>" + r.a + "</td>" +
                "<td class='t-num'>" + r.b + "</td>" +
                "<td class='t-num'>" + r.ft102 + "</td>" +
                "<td class='t-num'>" + r.ft101 + "</td>" +
                "<td class='t-num'>" + (r.p1 || "–") + "</td>" +
                "<td class='t-num'>" + (r.p2 || "–") + "</td>" +
                "<td>" + r.sv + "</td>" +
                "<td class='ev-cell'>" + (r.ev || "") + "</td>" +
              "</tr>"
            );
          })
          .join("");
      }

      // 3. TRANG 3: diagnostics, parameters and connection preview.
      return; // Trang 3 cũ đã thay bằng js/cai-dat.js (Cài đặt & Hiệu chuẩn)
      setText("p3-th2", state.th2Pump + "% · " + ns.pctToCm(state.th2Pump).toFixed(1) + " cm");
      setText("p3-th1", state.th1Pump + "% · " + ns.pctToCm(state.th1Pump).toFixed(1) + " cm");
      setText("p3-th0", state.thStop + "% · " + ns.pctToCm(state.thStop).toFixed(1) + " cm");
      setText("p3-hv-val", state.hv101Pct + "%");
      const hv = document.getElementById("p3-hv-slider");
      if (hv && document.activeElement !== hv) hv.value = String(state.hv101Pct);
      const esc = function (v) { return String(v).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
      const alarm = Boolean(state.eStop || state.simOvercurrent || state.simUartFault || state.lshh101 || state.lsll101 || state.lshh102 || state.lockB);
      const item = function (tag, name, value, status, group, abnormal, detail) {
        return { tag: tag, name: name, value: value, status: status, group: group, abnormal: Boolean(abnormal), detail: detail };
      };
      const rows = [
        item("LT-101", "Mức nước hồ A", state.lt101.toFixed(1) + "% · " + cmA + " cm", state.lshh101 ? "Mức cao" : state.lsll101 ? "Mức cạn" : "Trong vùng", "level", state.lshh101 || state.lsll101, "JSN-SR04T · Trig/Echo dạng xung thời gian. Mức nước được quy đổi từ khoảng cách; chưa đọc cảm biến thật."),
        item("LT-102", "Mức nước bể B", state.lt102.toFixed(1) + "% · " + cmB + " cm", state.lshh102 ? "Phao đầy B" : "Trong vùng", "level", state.lshh102, "JSN-SR04T · Trig/Echo dạng xung thời gian. Giá trị hiện tại do mô phỏng cung cấp."),
        item("LSHH-101", "Phao cao A", state.lshh101 ? "1 · Tác động" : "0 · Chưa tác động", state.lshh101 ? "A đang cao" : "Bình thường", "level", state.lshh101, "DI: tín hiệu vào số. Đóng nguồn tạo tải khi A cao; phản ứng bơm theo chế độ và điều kiện bảo vệ."),
        item("LSLL-101", "Phao cạn A", state.lsll101 ? "1 · Tác động" : "0 · Chưa tác động", state.lsll101 ? "Khóa chạy bơm" : "Bình thường", "level", state.lsll101, "DI: tín hiệu vào số. Ngăn chạy bơm khi thiếu nước. Vị trí thực tế cần xác minh; mốc trong bản mẫu là mô phỏng."),
        item("LSHH-102", "Phao đầy B", state.lshh102 ? "1 · Tác động" : "0 · Chưa tác động", state.lockB ? "Đang giữ khóa" : "Bình thường", "level", state.lshh102 || state.lockB, "DI: tín hiệu vào số. Khóa bơm khi B đầy; cần xác nhận sau khi điều kiện đầy đã hết."),
        item("P-101", "Bơm 1 · A → B", "PWM " + state.p1Pwm + " · " + Math.round(state.p1Pwm / 255 * 100) + "%", p1On ? "Đang chạy" : "Đang dừng", "pump", state.simOvercurrent, "L298N · lệnh PWM 8 bit. Phần trăm là mức điều khiển, không phải tốc độ thực đo. Các cấp vận hành: TBD-CAL."),
        item("P-102", "Bơm 2 · A → B", "PWM " + state.p2Pwm + " · " + Math.round(state.p2Pwm / 255 * 100) + "%", p2On ? "Đang chạy" : "Đang dừng", "pump", state.simOvercurrent, "L298N · lệnh PWM 8 bit. Hai bơm dùng cùng đường lưu lượng ra; không suy ra lưu lượng riêng từng nhánh từ phép đo chung."),
        item("IT-101", "Dòng điện bơm 1", state.p1CurrentA.toFixed(2) + " A", state.simOvercurrent ? "Quá dòng giả lập" : "Giá trị mô phỏng", "pump", state.simOvercurrent, "Đường đo dòng riêng chưa được xác minh. Hồ sơ có INA219, dashboard linh kiện có phương án INA3221; chưa chốt mạch đo."),
        item("IT-102", "Dòng điện bơm 2", state.p2CurrentA.toFixed(2) + " A", state.simOvercurrent ? "Quá dòng giả lập" : "Giá trị mô phỏng", "pump", state.simOvercurrent, "Giá trị được tính trong mô phỏng; không phải kết quả đo INA219 hoặc INA3221."),
        item("FT-102", "Lưu lượng ra · A → B", state.ft102Lpm.toFixed(1) + " L/phút", state.ft102Lpm > 0.05 ? "Có dòng chảy" : "Không có dòng", "flow", false, "YF-S401 theo hồ sơ · đầu vào đếm xung số. Đo trên đường đẩy chung; không phân biệt riêng từng bơm."),
        item("FT-101", "Lưu lượng hồi · B → A", state.ft101Lpm.toFixed(1) + " L/phút", state.ft101Lpm > 0.05 ? "Đang hồi nước" : "Không có dòng", "flow", false, "YF-S401 theo hồ sơ · đầu vào đếm xung số. Lưu lượng hiện tại do mô phỏng cung cấp."),
        item("XV-101", "Van điện từ hồi", state.sv101Open ? "Lệnh MỞ" : "Lệnh ĐÓNG", "Chưa có phản hồi", "flow", false, "Van thường đóng (NC), điều khiển qua relay. Đây là lệnh cấp/ngắt điện, chưa chứng minh van thật đã mở hoặc đóng kín."),
        item("HV-101", "Van tay chỉnh tải", state.hv101Pct + "% · nhập mô phỏng", "Thao tác cơ khí", "flow", false, "Web không đọc hoặc điều khiển van tay thật. Thanh chỉnh chỉ thay đổi tham số mô phỏng lưu lượng hồi."),
        item("SIM-12V", "Tổng tải 12 V · giá trị tính", state.totalCurrentA.toFixed(2) + " A · " + state.totalPowerW.toFixed(1) + " W", state.simOvercurrent ? "Quá dòng giả lập" : "Giá trị mô phỏng", "pump", state.simOvercurrent, "Dòng/công suất tổng do mô phỏng tính; SIM-12V là nhãn giao diện, không phải mã thiết bị P&ID hoặc cảm biến đã lắp."),
        item("HS-001", "Dừng khẩn tại tủ", state.eStop ? "1 · Đang tác động" : "0 · Chưa tác động", state.eStop ? "Dừng khẩn giả lập" : "Bình thường", "safety", state.eStop, "DI: tiếp điểm phần cứng theo thiết kế. Nút trên web chỉ giả lập; không thay thế nhánh dừng khẩn phần cứng."),
        item("YA-001", "Còi cảnh báo", alarm ? "1 · Lệnh bật" : "0 · Lệnh tắt", alarm ? "Có điều kiện cảnh báo" : "Không có cảnh báo", "safety", alarm, "DO: ngõ ra số cho cảnh báo. Hiển thị lệnh mô phỏng, chưa xác minh còi hoặc đèn vật lý.")
      ];
      // Group related measurements without dropping any of the 16 source signals.
      const groups = [
        [
          { title: "Hồ chứa A", code: "TK-101", tags: ["LT-101", "LSHH-101", "LSLL-101"] },
          { title: "Bể nguồn B", code: "TK-102", tags: ["LT-102", "LSHH-102"] },
          { title: "Đường nước", code: "Xả & hồi", tags: ["FT-102", "FT-101", "XV-101", "HV-101"] }
        ],
        [
          { title: "Bơm thoát", code: "A → B", tags: ["P-101", "IT-101", "P-102", "IT-102"] },
          { title: "Tổng tải", code: "12 V · tính mô phỏng", tags: ["SIM-12V"] },
          { title: "Bảo vệ", code: "Dừng & cảnh báo", tags: ["HS-001", "YA-001"] }
        ]
      ];
      const names = { "LT-101": "Mức nước", "LT-102": "Mức nước", "LSHH-101": "Phao cao", "LSLL-101": "Phao cạn", "LSHH-102": "Phao đầy",
        "P-101": "Bơm 1 · PWM", "P-102": "Bơm 2 · PWM", "IT-101": "Dòng bơm 1", "IT-102": "Dòng bơm 2",
        "FT-102": "Lưu lượng xả", "FT-101": "Lưu lượng hồi", "XV-101": "Van điện từ", "HV-101": "Van tay",
        "SIM-12V": "Dòng / công suất", "HS-001": "Dừng khẩn", "YA-001": "Còi cảnh báo" };
      const byTag = {};
      rows.forEach(function (r) { byTag[r.tag] = r; });
      const abnormal = document.getElementById("io-only-abnormal");
      let shown = 0;
      ["io-sensors-tbody", "io-actuators-tbody"].forEach(function (bodyId, index) {
        const body = document.getElementById(bodyId);
        if (!body) return;
        const visible = groups[index].filter(function (g) {
          return !abnormal || !abnormal.checked || g.tags.some(function (tag) { return byTag[tag].abnormal; });
        });
        const markup = visible.map(function (g) {
          shown += g.tags.length;
          const cells = g.tags.map(function (tag) {
            const r = byTag[tag], open = state.ioDetailTag === tag, id = "io-detail-" + tag;
            return '<div class="io-signal' + (r.abnormal ? ' is-abnormal' : '') + '" data-signal="' + esc(tag) + '">' +
              '<div class="signal-heading"><div><span class="signal-name">' + names[tag] + '</span><span class="signal-code">' + esc(tag) + '</span></div>' +
              '<button type="button" class="io-detail-button" data-io-detail="' + esc(tag) + '" aria-label="' + (open ? "Thu gọn " : "Chi tiết ") + esc(tag) + '" aria-expanded="' + open + '" aria-controls="' + id + '">' + (open ? "−" : "i") + '</button></div>' +
              '<strong class="signal-value">' + esc(r.value) + '</strong><span class="signal-status">' + esc(r.status) + '</span></div>';
          }).join("");
          const selected = g.tags.includes(state.ioDetailTag) ? byTag[state.ioDetailTag] : null;
          const details = g.tags.map(function (tag) {
            const open = selected && selected.tag === tag;
            return '<div class="io-detail-row" id="io-detail-' + esc(tag) + '"' + (open ? '' : ' hidden') + '><strong>' + esc(tag) + '</strong> · ' + esc(byTag[tag].detail) + '</div>';
          }).join("");
          return '<section class="equipment-group"><div class="equipment-heading"><h4>' + g.title + '</h4><span>' + g.code + '</span></div>' +
            '<div class="equipment-metrics count-' + g.tags.length + '">' + cells + '</div>' + details + '</section>';
        }).join("") || '<p class="io-group-empty">Không có nhóm bất thường.</p>';
        if (body._lastMarkup !== markup) {
          const focused = document.activeElement;
          const focusTag = focused && body.contains(focused) && focused.getAttribute("data-io-detail");
          body.innerHTML = markup;
          body._lastMarkup = markup;
          if (focusTag) {
            const restore = body.querySelector('[data-io-detail="' + focusTag + '"]');
            if (restore) restore.focus({ preventScroll: true });
          }
        }
      });
      setText("io-result-count", shown + " / " + rows.length + " tín hiệu");
      const empty = document.getElementById("io-empty");
      if (empty) empty.hidden = shown !== 0;
      const preview = state.connectionPreview || "SIM";
      document.querySelectorAll(".seg-btn[data-proto]").forEach(function (btn) {
        btn.classList.toggle("active", btn.getAttribute("data-proto") === preview);
        btn.setAttribute("aria-pressed", String(btn.getAttribute("data-proto") === preview));
      });
      ["SIM", "HTTP", "MQTT"].forEach(function (proto) {
        const fields = document.getElementById("conn-" + proto.toLowerCase() + "-fields");
        if (fields) fields.hidden = proto !== preview;
      });
      setText("conn-status-pill", "Mô phỏng cục bộ");
      setText("conn-esp", "Chưa kết nối thiết bị");
      setText("conn-nano", state.simUartFault ? "Mô phỏng: mất liên lạc" : "Mô phỏng: bình thường");
      setText("conn-net", state.simNetLoss ? "Mô phỏng: gián đoạn" : "Mô phỏng cục bộ");
      setText("p3-mode-val", state.mode + " · " + state.fsmState);
      const esp = document.getElementById("dot-esp");
      const nano = document.getElementById("dot-nano");
      const net = document.getElementById("dot-net");
      if (esp) esp.className = "conn-dot idle";
      if (nano) nano.className = "conn-dot " + (state.simUartFault ? "bad" : "idle");
      if (net) net.className = "conn-dot " + (state.simNetLoss ? "warn" : "idle");
    }
  };
})(window.TDHQ);
