/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3)
   File: js/view-trends.js
   Purpose: Vẽ 3 biểu đồ lưới vuông sắc nét trên Trang 2 (lấy màu từ CSS token
            để đảm bảo độ tương phản cao ở cả giao diện sáng và tối)
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const drawSquareGridChart = function (canvasId, seriesList, yMin, yMax, palette, opt) {
    opt = opt || {};
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(rect.width * dpr) || canvas.height !== Math.floor(rect.height * dpr)) {
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
    }

    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    ctx.clearRect(0, 0, w, h);

    const padL = 40;
    const padR = 14;
    const padT = 24;
    const padB = 18;
    const plotW = Math.max(10, w - padL - padR);
    const plotH = Math.max(10, h - padT - padB);

    // 1. Lưới vuông chuẩn (24px x 24px)
    const cellSize = 24;
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;

    for (let x = padL; x <= padL + plotW; x += cellSize) {
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
    }

    const ticks = opt.ticks || [0, 0.25, 0.5, 0.75, 1].map(function (r) { return yMin + r * (yMax - yMin); });
    const yOf = function (v) { return padT + plotH - ((v - yMin) / (yMax - yMin)) * plotH; };
    ticks.forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(padL, yOf(v));
      ctx.lineTo(padL + plotW, yOf(v));
      ctx.stroke();
    });

    // Khung bao vùng vẽ
    ctx.strokeStyle = palette.frame;
    ctx.lineWidth = 1.3;
    ctx.strokeRect(padL, padT, plotW, plotH);

    // Nhãn trục Y (4 khoảng chia khớp đường lưới ngang)
    ctx.fillStyle = palette.text;
    ctx.font = '700 11.5px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ticks.forEach(function (v) {
      ctx.fillText(Number(v).toFixed(0), padL - 6, yOf(v));
    });

    // Nét đứt các mốc điều khiển
    (opt.marks || []).forEach(function (m) {
      ctx.save();
      ctx.strokeStyle = m.color || palette.frame;
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(padL, yOf(m.v));
      ctx.lineTo(padL + plotW, yOf(m.v));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = m.color || palette.text;
      ctx.textAlign = "left";
      ctx.font = '700 11px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
      ctx.fillText(m.label, padL + 6, yOf(m.v) - 7);
      ctx.restore();
    });

    // 2. Đường cong dữ liệu tương phản cao
    seriesList.forEach(function (s) {
      let data = s.data;
      if (!data || data.length < 2) return;

      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 2.6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();

      const maxPts = opt.maxPts || 600;
      if (data.length > maxPts) data = data.slice(-maxPts);
      let started = false;
      let prevY = 0;
      for (let i = 0; i < data.length; i++) {
        if (data[i] === null || isNaN(data[i])) { started = false; continue; }
        const x = padL + ((i + Math.max(0, maxPts - data.length)) / (maxPts - 1)) * plotW;
        const clamped = Math.max(yMin, Math.min(yMax, data[i]));
        const y = padT + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH;
        if (!started) { ctx.moveTo(x, y); started = true; }
        else if (s.step) { ctx.lineTo(x, prevY); ctx.lineTo(x, y); }
        else ctx.lineTo(x, y);
        prevY = y;
      }
      ctx.stroke();
      ctx.setLineDash([]);
    });

    // Nhãn trục thời gian (mô phỏng 600 mẫu × 0,2 s = 2 phút; ESP32 240 mẫu × 0,5 s = 2 phút)
    ctx.fillStyle = palette.text;
    ctx.font = '600 11px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = "top";
    [["−2 phút", 0, "left"], ["−1 phút", 0.5, "center"], ["bây giờ", 1, "right"]].forEach(function (x) {
      ctx.textAlign = x[2];
      ctx.fillText(x[0], padL + x[1] * plotW, padT + plotH + 4);
    });
    ctx.textBaseline = "middle";

    // 3. Chú giải phía trên
    let legendX = padL;
    ctx.textAlign = "left";
    seriesList.forEach(function (s) {
      ctx.fillStyle = s.color;
      ctx.fillRect(legendX, s.dash ? 9 : 6, 12, s.dash ? 3 : 8);
      ctx.fillStyle = palette.text;
      ctx.fillText(s.label, legendX + 16, 10);
      legendX += ctx.measureText(s.label).width + 36;
    });

    ctx.restore();
  };

  ns.ViewTrends = {
    render: function (state) {
      const badgeLevel = document.getElementById("chart-badge-level");
      if (badgeLevel) {
        badgeLevel.textContent = "Bể A: " + ns.vn(state.mA, 1) + " cm · Bể B: " + ns.vn(state.mB, 1) + " cm";
      }

      const badgeFlow = document.getElementById("chart-badge-flow");
      if (badgeFlow) {
        badgeFlow.textContent = "Xả: " + ns.vn(state.ft102Lpm, 1) + " · Hồi: " + (state.simFt101 ? "lỗi" : ns.vn(state.ft101Lpm, 1)) + " L/phút";
      }

      const badgePwm = document.getElementById("chart-badge-pwm");
      if (badgePwm) {
        badgePwm.textContent = state.noData ? "—" : "Cấp: " + (state.p1Pwm || "tắt") + " / " + (state.p2Pwm || "tắt");
      }

      if (state.activeTab !== "page-2") return;

      const cs = getComputedStyle(document.documentElement);
      const palette = {
        a: cs.getPropertyValue("--chart-a").trim() || "#0369a1",
        b: cs.getPropertyValue("--chart-b").trim() || "#047857",
        c: cs.getPropertyValue("--chart-c").trim() || "#b45309",
        d: cs.getPropertyValue("--chart-d").trim() || "#6d28d9",
        grid: cs.getPropertyValue("--chart-grid").trim() || "rgba(80,100,130,0.22)",
        frame: cs.getPropertyValue("--chart-frame").trim() || "rgba(60,80,110,0.55)",
        text: cs.getPropertyValue("--chart-text").trim() || "#2b3f5f"
      };

      const th = state.cfg.th;
      const maxPts = state.protocol === "SIM" ? 600 : 240;
      drawSquareGridChart("canvas-levels", [
        { label: "Bể A (cm)", data: state.history.lt101, color: palette.a, width: 3 },
        { label: "Bể B (cm)", data: state.history.lt102, color: palette.b }
      ], 0, 25, palette, { maxPts: maxPts, ticks: [0, 5, 10, 15, 20, 25], marks: [
        { v: th.floatHigh, label: th.floatHigh + " phao cao", color: cs.getPropertyValue("--status-danger").trim() },
        { v: th.support, label: th.support + " gọi hỗ trợ" },
        { v: th.start, label: th.start + " bắt đầu" },
        { v: th.supportOff, label: th.supportOff + " tắt hỗ trợ" },
        { v: th.stop, label: th.stop + " dừng" }
      ] });

      drawSquareGridChart("canvas-flows", [
        { label: "Xả A → B · FT-102", data: state.history.ft102, color: palette.text },
        { label: "Hồi B → A · FT-101", data: state.history.ft101, color: palette.a, dash: [7, 5], width: 2.2 }
      ], 0, 4, palette, { maxPts: maxPts, ticks: [0, 1, 2, 3, 4] });

      drawSquareGridChart("canvas-pumps", [
        { label: "Bơm 1", data: state.history.p1Pwm, color: palette.c, step: true },
        { label: "Bơm 2", data: state.history.p2Pwm, color: palette.d, step: true, width: 2.2 }
      ], 0, 255, palette, { maxPts: maxPts, ticks: [0, 100, 150, 200, 255] });
    }
  };
})(window.TDHQ);
