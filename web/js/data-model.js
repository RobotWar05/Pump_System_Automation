/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3 · BẢN SỬA 21/11/2026)
   File: js/data-model.js
   Purpose: Hằng số mô phỏng, tên thiết bị theo P&ID v7, bộ kịch bản theo lưu đồ final,
            trạng thái ban đầu, lịch sử, nhật ký, hàng bảng số liệu.
   Ghi chú: mọi số chưa đo là TBD-CAL; đây là bản xem trước, logic thật làm ở GĐ1 (P-002).
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  /* Bể chế tạo 25 × 20 × 25 cm (D-009) → 0,5 L/cm, 12,5 L/bể. Phao: thấp A 5 cm, cao A 20 cm, đầy B 20 cm. */
  ns.CFG = {
    tankHeightCm: 25,
    litrePerCm: 0.5,
    tankVolumeL: 12.5,
    floatHighPct: 80,   // 20 cm
    floatLowPct: 20,    // 5 cm
    levels: [100, 150, 200, 255],
    levelRatio: { 100: 0.35, 150: 0.60, 200: 0.80, 255: 1.00 }, // TBD-CAL
    pumpMaxLpm: 2.0,    // TBD-CAL
    twoPumpFactor: 1.7, // TBD-CAL
    elevBA: 30,         // B cao hơn A (cm) — TBD-CAL
    returnCv: 0.2087,   // chọn để hồi max = 0,7 × bơm max khi B 20, A 5 — TBD-CAL
    timeScale: 5        // tốc độ mô phỏng mặc định ×5
  };

  ns.pctToCm = function (pct) {
    return (pct / 100) * ns.CFG.tankHeightCm;
  };
  ns.cmToPct = function (cm) {
    return (cm / ns.CFG.tankHeightCm) * 100;
  };
  ns.vn = function (v, d) {
    if (v === null || v === undefined || isNaN(v)) return "—";
    return Number(v).toFixed(d).replace(".", ",");
  };

  ns.NODE_NAMES = {
    "TK-101": "TK-101 · Hồ chứa A",
    "TK-102": "TK-102 · Bể nguồn B",
    "LT-101": "LT-101 · Đo mực Bể A",
    "LT-102": "LT-102 · Đo mực Bể B",
    "LSHH-101": "LSHH-101 · Phao cao A",
    "LSLL-101": "LSLL-101 · Phao cạn A",
    "LSHH-102": "LSHH-102 · Phao đầy B",
    "P-101": "P-101 · Bơm 1",
    "P-102": "P-102 · Bơm 2",
    "XV-101": "XV-101 · Van điện từ hồi (NC)",
    "HV-101": "HV-101 · Van tay hồi",
    "HV-102A": "HV-102A · Van tay nhánh bơm 1",
    "HV-102B": "HV-102B · Van tay nhánh bơm 2",
    "NRV-101": "NRV-101 · Van một chiều",
    "NRV-102": "NRV-102 · Van một chiều",
    "FT-101": "FT-101 · Lưu lượng hồi",
    "FT-102": "FT-102 · Lưu lượng xả",
    "IT-101": "IT-101 · Đo dòng bơm 1",
    "IT-102": "IT-102 · Đo dòng bơm 2",
    "HS-001": "HS-001 · Dừng khẩn",
    "YA-001": "YA-001 · Còi báo"
  };

  /* Bộ kịch bản theo lưu đồ final (log web-control 17/11 #2).
     group: op = đặt điều kiện đầu · warn/fault = bật/tắt sự cố · err = công tắc sai số đo. */
  ns.SCENARIOS = [
    { id: "V1", group: "op", name: "V1 · Khởi động an toàn", desc: "A 16 cm · chờ bấm CHẠY, đủ 15 s mới bơm" },
    { id: "V2", group: "op", name: "V2 · Chu kỳ 1 bơm", desc: "Hồi ít · bơm cấp 100 về 5 cm rồi dừng" },
    { id: "V3", group: "op", name: "V3 · Giữ cân bằng", desc: "Hồi nhiều · hồi ≈ bơm, A giữ 10–18 cm" },
    { id: "V4", group: "op", name: "V4 · Tăng cấp + hỗ trợ", desc: "Nước vào nhiều · 100→150→200→255 rồi gọi bơm 2" },
    { id: "V5", group: "op", name: "V5 · Giảm tải", desc: "Đang 2 bơm · giảm cấp, tắt hỗ trợ ở 12 cm" },
    { id: "V6", group: "op", name: "V6 · Luân phiên bơm chính", desc: "Rút ngắn: đổi bơm chính sau mỗi chu kỳ" },
    { id: "V7", group: "op", name: "V7 · Thủ công 4 cấp", desc: "MANUAL · Bơm 1 cấp 150, đổi cấp bằng nút bơm" },
    { id: "RESET", group: "op", name: "Về mặc định", desc: "A 12 cm · B 6 cm · AUTO · xóa lỗi" },

    { id: "C1", group: "warn", name: "C1 · Phao cao A", desc: "Đóng van hồi, bơm lên 255 · vàng", key: "forceLshh" },
    { id: "C2", group: "warn", name: "C2 · Quá tải", desc: "Nước vào vượt 2 bơm 255 · đóng van, vàng", key: "simOverload" },
    { id: "C3", group: "warn", name: "C3 · Lỗi FT-101", desc: "Chỉ báo vàng, điều khiển giữ nguyên", key: "simFt101" },
    { id: "C4", group: "warn", name: "C4 · Mất Wi-Fi", desc: "Thông tin · điều khiển tại chỗ vẫn chạy", key: "simNetLoss" },

    { id: "S1", group: "fault", name: "S1 · Một bơm lỗi", desc: "Khóa bơm 1 · bơm 2 tiếp quản 255", key: "simP1Fault" },
    { id: "S2", group: "fault", name: "S2 · Hai bơm lỗi", desc: "Dừng hết, đóng van, hủy quyền chạy", key: "simBothFault" },
    { id: "S3", group: "fault", name: "S3 · Bể B đầy", desc: "Phao đầy B · dừng, khóa đến khi xác nhận", key: "forceLshh102" },
    { id: "S4", group: "fault", name: "S4 · Không có nước ra", desc: "FT-102 = 0 khi bơm chạy · dừng sau 10 s", key: "simNoFlow" },
    { id: "S5", group: "fault", name: "S5 · Lỗi tín hiệu mức", desc: "Mất JSN bể A · dừng, đóng van", key: "simLtFault" },
    { id: "S6", group: "fault", name: "S6 · Mất Nano", desc: "Dừng, đóng van, hủy lệnh", key: "simUartFault" },
    { id: "S7", group: "fault", name: "S7 · Quá dòng", desc: "Ngưỡng TBD-CAL · dừng hai bơm", key: "simOvercurrent" },
    { id: "S8", group: "fault", name: "S8 · Dừng khẩn", desc: "Ngắt ngay · chờ xác nhận + CHẠY", key: "eStop" },

    { id: "R1", group: "err", name: "R1 · Nhiễu cảm biến", desc: "±1 cm và gai 8 cm (1 %)", key: "errNoise" },
    { id: "R2", group: "err", name: "R2 · Lắp lệch +2 cm", desc: "Chưa hiệu chuẩn · đọc thấp 2 cm", key: "errOffset" },
    { id: "R3", group: "err", name: "R3 · Lưu lượng bơm −10 %", desc: "Bơm yếu hơn danh định", key: "errFlow" }
  ];

  ns.defaultSettings = function () {
    return {
      th: { floatHigh: 20, support: 18, start: 15, supportOff: 12, stop: 5 },
      t: { start: 15, stop: 5, hold: 10, trend: 15, noFlow: 10, rotateH: 2 },
      filt: { median: 5, avg: 2, dead: 1, floatTol: null, sample: 0.2, noiseErr: 2 },
      rules: { d017: true, d018: true, d021: false, d022: true },
      cal: { A: { H0: 50, k: 1, off: 0 }, B: { H0: 50, k: 1, off: 0 } }
    };
  };

  ns.createInitialState = function () {
    let theme = "light";
    try {
      const saved = window.localStorage.getItem("tdhq_v3_theme");
      if (saved === "dark" || saved === "light") theme = saved;
    } catch (e) { /* localStorage không khả dụng: dùng mặc định */ }

    return {
      activeTab: "page-1",
      selectedNode: null,
      popoverNode: null,
      hoveredNode: null,
      theme: theme,
      chartPaused: false,
      chartsExpanded: false,
      tickCount: 0,
      simTime: 0,
      speed: ns.CFG.timeScale,

      protocol: "SIM",
      espEndpoint: "http://192.168.1.120/api/status",
      mqttBroker: "ws://192.168.1.10:9001/tdhqtsx",
      espOnline: true,

      // Chế độ & trạng thái
      mode: "AUTO",
      fsmState: "AUTO_WAIT",
      runPerm: true,
      latch: null,            // mã lỗi đỏ đang chốt (E2…E8)
      statusMessage: "Tự động · chờ nước lên 15 cm",

      // Mực nước thật (%) — dùng cho hình nước trong bể
      lt101: 48.0,
      lt102: 24.0,
      // Mực nước đo được sau bộ lọc (cm) — dùng để điều khiển và hiển thị số
      mA: 12.0,
      mB: 6.0,

      // Cài đặt đang dùng (trang 3)
      cfg: ns.defaultSettings(),
      // Vị trí lắp thật (mô phỏng) — khác cfg.cal khi người dùng dời đầu dò mà chưa hiệu chuẩn
      mount: { A: { H0: 50, k: 1 }, B: { H0: 50, k: 1 } },

      // Điều khiển tự động
      auto: { mainPump: 1, mainLevel: 100, supportOn: false, supportLevel: 100, lastChange: 0,
              tAbove: 0, tBelow: 0, tHigh18: 0, tOverload: 0, tNoFlow: 0, runSec: 0, overloadValve: false, rotateDemo: false },
      p1Pwm: 0,
      p2Pwm: 0,
      sv101Open: true,
      hv101Pct: 65,

      manP1Pwm: 0,
      manP2Pwm: 0,
      manSvOpen: false,

      ft101Lpm: 0.0,
      ft102Lpm: 0.0,
      p1CurrentA: 0.0,
      p2CurrentA: 0.0,
      totalCurrentA: 0.15,
      totalPowerW: 1.8,

      lshh101: 0,
      lsll101: 0,
      lshh102: 0,
      lockB: false,
      forceLshh: false,
      forceLsll: false,
      forceLshh102: false,
      eStop: false,
      simOvercurrent: false,
      simUartFault: false,
      simNetLoss: false,
      simOverload: false,
      simFt101: false,
      simP1Fault: false,
      simBothFault: false,
      simNoFlow: false,
      simLtFault: false,
      errNoise: false,
      errOffset: false,
      errFlow: false,

      levelBufA: [],
      levelBufB: [],
      trendBuf: [],

      history: { maxLen: 600, lt101: [], lt102: [], ft101: [], ft102: [], p1Pwm: [], p2Pwm: [], currentA: [] },
      sheetRows: [],
      logs: []
    };
  };

  ns.addLog = function (state, level, msg) {
    const now = new Date();
    const timeStr = now.toTimeString().split(" ")[0];
    state.logs.unshift({ time: timeStr, level: level, msg: msg });
    if (state.logs.length > 60) state.logs.pop();
  };

  ns.pushHistory = function (state) {
    if (state.chartPaused) return;
    const h = state.history;
    const push = function (arr, val) {
      arr.push(val);
      if (arr.length > h.maxLen) arr.shift();
    };
    push(h.lt101, Number(state.mA === null ? NaN : state.mA.toFixed(2)));
    push(h.lt102, Number(state.mB === null ? NaN : state.mB.toFixed(2)));
    push(h.ft101, state.simFt101 || state.ft101Lpm === null ? NaN : Number(state.ft101Lpm.toFixed(2)));
    push(h.ft102, state.ft102Lpm === null ? NaN : Number(state.ft102Lpm.toFixed(2)));
    push(h.p1Pwm, state.p1Pwm);
    push(h.p2Pwm, state.p2Pwm);
    push(h.currentA, state.totalCurrentA === null ? NaN : Number(state.totalCurrentA.toFixed(2)));

    state.tickCount = (state.tickCount || 0) + 1;
    if (state.tickCount % (state.protocol === "SIM" ? 5 : 2) === 0) {
      const now = new Date();
      const timeStr = now.toTimeString().split(" ")[0];
      state.sheetRows.unshift({
        time: timeStr,
        a: ns.vn(state.mA, 1),
        b: ns.vn(state.mB, 1),
        ft102: ns.vn(state.ft102Lpm, 2),
        ft101: state.simFt101 ? "—" : ns.vn(state.ft101Lpm, 2),
        p1: state.p1Pwm,
        p2: state.p2Pwm,
        sv: state.sv101Open ? "Mở" : "Đóng",
        curr: ns.vn(state.totalCurrentA, 2),
        ev: state.lastEvent || ""
      });
      state.lastEvent = "";
      if (state.sheetRows.length > 40) state.sheetRows.pop();
    }
  };
})(window.TDHQ);
