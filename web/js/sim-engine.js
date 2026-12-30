/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3 · BẢN SỬA 21/11/2026)
   File: js/sim-engine.js
   Purpose: Mô phỏng thủy lực vòng kín A ⇄ B + điều khiển theo lưu đồ final (bản xem trước):
            mốc cm (15 bắt đầu / 5 dừng / 18 gọi hỗ trợ / 12 tắt hỗ trợ / 20 phao cao),
            4 cấp 100/150/200/255, giữ cấp 10 s, xét xu hướng 15 s, luân phiên bơm chính,
            cảnh báo vàng (W1–W3) và sự cố đỏ chốt (E1–E8), cảm biến siêu âm có hiệu chuẩn.
            Đây là MÔ PHỎNG cho giao diện; logic chuẩn có test làm ở GĐ1b (P-002).
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const clamp = function (v, min, max) { return Math.max(min, Math.min(max, v)); };
  const LV = [100, 150, 200, 255];
  const up = function (l) { return LV[Math.min(LV.indexOf(l) + 1, LV.length - 1)]; };
  const down = function (l) { return LV[Math.max(LV.indexOf(l) - 1, 0)]; };
  const vn = function (v, d) { return ns.vn(v, d); };
  const BLIND_CM = 20;          // vùng mù JSN (datasheet ~20–25 cm, chưa đo)
  const TREND_EPS = 0.004;      // cm/s — dưới mức này coi là ổn định (tạm)

  const RED_TEXT = {
    E2: "Hai bơm lỗi — dừng, đóng van, hủy quyền chạy",
    E3: "Bể B đầy (LSHH-102) — dừng hai bơm, đóng van",
    E4: "Không có nước ra (FT-102 = 0 quá 10 s) — dừng bơm",
    E5: "Lỗi tín hiệu mức bể A — dừng, đóng van",
    E6: "Mất liên lạc Nano–ESP32 — dừng, đóng van, hủy lệnh",
    E7: "Quá dòng 12 VDC — dừng hai bơm",
    E8: "DỪNG KHẨN — ngắt hai bơm, đóng van hồi"
  };

  const event = function (state, level, msg) {
    ns.addLog(state, level, msg);
    state.lastEvent = msg.split(" — ")[0].split(":")[0].slice(0, 46);
  };

  const pumpQ = function (state, pwm) {
    if (pwm < 100) return 0;
    const C = ns.CFG;
    const r = C.levelRatio[pwm] !== undefined ? C.levelRatio[pwm] : 0.35 + ((pwm - 100) / 155) * 0.65;
    return C.pumpMaxLpm * r * (state.errFlow ? 0.9 : 1);
  };

  // Cảm biến siêu âm: khoảng cách d → mức h theo hiệu chuẩn đang dùng (h = H₀ − k·d + bù lệch)
  const readLevel = function (state, side) {
    if (side === "A" && state.simLtFault) return { d: null, h: null };
    const hTrue = ns.pctToCm(side === "A" ? state.lt101 : state.lt102);
    const m = state.mount[side];
    const cal = state.cfg.cal[side];
    let d = (m.H0 - hTrue) / m.k;
    if (state.errOffset && side === "A") d += 2;
    if (state.errNoise) {
      d += Math.random() * 2 - 1;
      if (Math.random() < 0.01) d += Math.random() < 0.5 ? -8 : 8;
    }
    if (d < BLIND_CM) return { d: d, h: null };
    return { d: d, h: cal.H0 - cal.k * d + cal.off };
  };

  // Bộ lọc: trung vị N mẫu → trung bình trượt T s → vùng chết D cm
  const filterLevel = function (state, side, raw, dtSim) {
    const f = state.cfg.filt;
    const key = side === "A" ? "levelBufA" : "levelBufB";
    const out = side === "A" ? "mA" : "mB";
    if (raw === null) { state[key] = []; state[out] = null; return; }
    const buf = state[key];
    buf.push(raw);
    const nMed = Math.max(1, Math.round(f.median));
    const nAvg = Math.max(1, Math.round(f.avg / Math.max(dtSim, 0.05)));
    if (buf.length > nMed + nAvg) buf.shift();
    const meds = [];
    for (let i = Math.max(0, buf.length - nAvg); i < buf.length; i++) {
      const win = buf.slice(Math.max(0, i - nMed + 1), i + 1).slice().sort(function (a, b) { return a - b; });
      meds.push(win[Math.floor(win.length / 2)]);
    }
    const avg = meds.reduce(function (s, v) { return s + v; }, 0) / meds.length;
    const prev = state[out];
    if (prev === null || prev === undefined || Math.abs(avg - prev) >= f.dead || buf.length < 3) state[out] = avg;
  };

  const trendSlope = function (state) {
    const w = state.cfg.t.trend;
    const b = state.trendBuf;
    if (state.mA !== null) b.push({ t: state.simTime, h: state.mA });
    while (b.length && state.simTime - b[0].t > w) b.shift();
    if (b.length < 2 || b[b.length - 1].t - b[0].t < w * 0.6) return 0;
    return (b[b.length - 1].h - b[0].h) / (b[b.length - 1].t - b[0].t);
  };

  const setLatch = function (state, code) {
    if (state.latch === code) return;
    if (state.latch && state.latch !== code) return; // giữ lỗi đầu tiên cho tới khi xác nhận
    state.latch = code;
    state.runPerm = false;
    event(state, "alarm", code + " · " + RED_TEXT[code] + ". Cần XÁC NHẬN sau khi xử lý.");
  };

  const resetAuto = function (state) {
    const a = state.auto;
    a.mainLevel = 100; a.supportOn = false; a.supportLevel = 100; a.lastChange = state.simTime;
    a.tAbove = 0; a.tBelow = 0; a.tHigh18 = 0; a.tOverload = 0; a.overloadValve = false; a.running = false;
  };

  const autoStep = function (state, dt) {
    const a = state.auto;
    const cfg = state.cfg;
    const h = state.mA;
    const otherOf = function (p) { return p === 1 ? 2 : 1; };
    const ok = function (p) { return p === 1 ? !state.simP1Fault : true; };

    if (!state.runPerm) {
      state.p1Pwm = 0; state.p2Pwm = 0; state.sv101Open = false;
      a.running = false;
      state.fsmState = "AUTO_HOLD";
      state.statusMessage = "Tự động · chờ lệnh CHẠY (chưa có quyền chạy).";
      return;
    }

    // Bơm chính lỗi → bơm kia tiếp quản (S1)
    if (!ok(a.mainPump)) {
      a.mainPump = otherOf(a.mainPump);
      if (a.running) {
        if (a.supportOn) { a.mainLevel = a.supportLevel; a.supportOn = false; } else { a.mainLevel = 255; }
        a.lastChange = state.simTime;
      }
      event(state, "warn", "E1 · Bơm " + otherOf(a.mainPump) + " lỗi — khóa bơm đó, P-10" + a.mainPump + " tiếp quản.");
    }
    const helperOk = ok(otherOf(a.mainPump));
    if (a.supportOn && !helperOk) a.supportOn = false;

    if (!a.running) {
      // Chờ nước: mở van hồi để tạo tải, đủ 15 cm liên tục 15 s mới bơm
      state.p1Pwm = 0; state.p2Pwm = 0;
      if (h >= cfg.th.start) a.tAbove += dt; else a.tAbove = 0;
      if (h >= cfg.th.start && a.tAbove >= cfg.t.start || state.lshh101) {
        a.running = true; a.mainLevel = state.lshh101 ? 255 : 100; a.supportOn = false; a.lastChange = state.simTime;
        a.tAbove = 0; a.tBelow = 0; a.tHigh18 = 0;
        event(state, "info", "Bắt đầu chu kỳ: A ≥ " + cfg.th.start + " cm đủ " + cfg.t.start + " s — P-10" + a.mainPump + " cấp " + a.mainLevel + ".");
      } else {
        state.sv101Open = !state.lshh101 && !a.overloadValve;
        state.fsmState = "AUTO_WAIT";
        state.statusMessage = "Tự động · chờ nước: A " + vn(h, 1) + " / " + cfg.th.start + " cm" +
          (a.tAbove > 0 ? " · đã giữ " + Math.floor(a.tAbove) + "/" + cfg.t.start + " s" : "") + ". Van hồi mở tạo tải.";
        return;
      }
    }

    // Đang bơm
    if (h <= cfg.th.stop || state.lsll101) a.tBelow += dt; else a.tBelow = 0;
    if (a.tBelow >= cfg.t.stop) {
      a.running = false; a.supportOn = false; a.tBelow = 0;
      state.p1Pwm = 0; state.p2Pwm = 0;
      event(state, "info", "I1 · Bể A về " + cfg.th.stop + " cm đủ " + cfg.t.stop + " s — dừng bơm, hết chu kỳ, tự chờ nước.");
      if ((a.rotateDemo || a.runSec >= cfg.t.rotateH * 3600) && ok(otherOf(a.mainPump))) {
        a.mainPump = otherOf(a.mainPump);
        a.runSec = 0;
        event(state, "info", "Luân phiên: đổi bơm chính sang P-10" + a.mainPump + ".");
      }
      state.sv101Open = true;
      state.fsmState = "AUTO_WAIT";
      return;
    }
    a.runSec += dt;
    const slope = trendSlope(state);

    // 18 cm: gọi bơm hỗ trợ (D-017 bật: gọi ngay khi đủ 5 s; tắt: chỉ khi bơm chính đã 255)
    if (h >= cfg.th.support) a.tHigh18 += dt; else a.tHigh18 = 0;
    if (!a.supportOn && helperOk && a.tHigh18 >= 5 && (cfg.rules.d017 || a.mainLevel === 255)) {
      a.supportOn = true; a.supportLevel = 100; a.lastChange = state.simTime;
      event(state, "info", "A ≥ " + cfg.th.support + " cm đủ 5 s — gọi bơm hỗ trợ P-10" + otherOf(a.mainPump) + " cấp 100.");
    }

    // Phao cao A (W1): bơm tốt lên 255 ngay, đóng van hồi
    if (state.lshh101) {
      if (a.mainLevel !== 255) event(state, "warn", "W1 · Phao cao A — đóng van hồi, bơm lên 255.");
      a.mainLevel = 255;
      if (a.supportOn) a.supportLevel = 255;
    } else if (state.simTime - a.lastChange >= cfg.t.hold) {
      // Giữ cấp 10 s rồi xét xu hướng 15 s
      if (slope > TREND_EPS) {
        if (a.mainLevel < 255) { a.mainLevel = up(a.mainLevel); a.lastChange = state.simTime; event(state, "info", "A đang tăng — P-10" + a.mainPump + " tăng lên cấp " + a.mainLevel + "."); }
        else if (a.supportOn && a.supportLevel < 255) { a.supportLevel = up(a.supportLevel); a.lastChange = state.simTime; event(state, "info", "A vẫn tăng — bơm hỗ trợ lên cấp " + a.supportLevel + "."); }
      } else if (slope < -TREND_EPS) {
        if (a.supportOn) {
          if (a.supportLevel > 100) { a.supportLevel = down(a.supportLevel); a.lastChange = state.simTime; event(state, "info", "A đang giảm — bơm hỗ trợ xuống cấp " + a.supportLevel + "."); }
          else if (h <= cfg.th.supportOff) { a.supportOn = false; a.lastChange = state.simTime; event(state, "info", "A ≤ " + cfg.th.supportOff + " cm — tắt bơm hỗ trợ."); }
        } else if (a.mainLevel > 100 && h < cfg.th.start) {
          a.mainLevel = down(a.mainLevel); a.lastChange = state.simTime; event(state, "info", "A đang giảm — P-10" + a.mainPump + " xuống cấp " + a.mainLevel + ".");
        }
      }
    }

    // D-018 quá tải: mọi bơm còn tốt đã 255 mà A vẫn tăng 15 s → đóng van hồi, cảnh báo vàng
    const allMax = a.mainLevel === 255 && (!helperOk || (a.supportOn && a.supportLevel === 255));
    if (cfg.rules.d018 && allMax && slope > TREND_EPS) a.tOverload += dt; else a.tOverload = 0;
    if (a.tOverload >= 15 && !a.overloadValve) { a.overloadValve = true; event(state, "warn", "W2 · Quá tải: hai bơm 255 mà A vẫn tăng 15 s — đóng van hồi, bơm vẫn chạy."); }
    if (a.overloadValve && h <= cfg.th.start && !state.lshh101) { a.overloadValve = false; event(state, "info", "Hết quá tải — mở lại van hồi."); }

    state.sv101Open = !state.lshh101 && !a.overloadValve;
    const mainPwm = a.mainLevel;
    const helpPwm = a.supportOn ? a.supportLevel : 0;
    state.p1Pwm = a.mainPump === 1 ? mainPwm : helpPwm;
    state.p2Pwm = a.mainPump === 2 ? mainPwm : helpPwm;
    if (state.simP1Fault) state.p1Pwm = 0;
    state.fsmState = a.supportOn ? "AUTO_RUN2" : "AUTO_RUN";
    state.statusMessage = "Tự động · P-10" + a.mainPump + " cấp " + a.mainLevel +
      (a.supportOn ? " + hỗ trợ P-10" + otherOf(a.mainPump) + " cấp " + a.supportLevel : "") +
      " · A " + vn(h, 1) + " cm, xu hướng " + (slope > TREND_EPS ? "tăng" : slope < -TREND_EPS ? "giảm" : "ổn định") +
      (state.lshh101 ? " · PHAO CAO A: van hồi đóng" : a.overloadValve ? " · QUÁ TẢI: van hồi đóng" : "") + ".";
  };

  ns.SimEngine = {
    step: function (state, dtReal) {
      const C = ns.CFG;
      const dt = dtReal * (state.speed || C.timeScale);
      state.simTime += dt;
      const hA0 = ns.pctToCm(state.lt101);
      const hB0 = ns.pctToCm(state.lt102);

      // 1. Phao theo mức thật (trừ khi đang giả lập)
      if (!state.forceLshh) state.lshh101 = hA0 >= state.cfg.th.floatHigh ? 1 : 0;
      if (!state.forceLsll) state.lsll101 = hA0 <= 5 ? 1 : 0;
      if (!state.forceLshh102) state.lshh102 = hB0 >= 20 ? 1 : 0;

      // 2. Đo + lọc
      const rA = readLevel(state, "A");
      const rB = readLevel(state, "B");
      state.dA = rA.d; state.dB = rB.d;
      state.rawA = rA.h; state.rawB = rB.h;
      filterLevel(state, "A", rA.h, dt);
      filterLevel(state, "B", rB.h, dt);

      // 3. Sự cố đỏ (chốt tới khi xác nhận)
      if (state.eStop) setLatch(state, "E8");
      else if (state.simUartFault) setLatch(state, "E6");
      else if (state.simOvercurrent) setLatch(state, "E7");
      else if (state.simBothFault) setLatch(state, "E2");
      else if (state.lshh102) setLatch(state, "E3");
      else if (state.mode === "AUTO" && state.runPerm && state.mA === null) setLatch(state, "E5");

      // 4. Lệnh
      if (state.latch) {
        state.p1Pwm = 0; state.p2Pwm = 0; state.sv101Open = false;
        state.manP1Pwm = 0; state.manP2Pwm = 0;
        if (state.auto) state.auto.running = false;
        state.fsmState = "LATCH";
        state.statusMessage = state.latch + " · " + RED_TEXT[state.latch] + ". Xử lý xong bấm XÁC NHẬN, rồi CHẠY.";
      } else if (state.mode === "OFF") {
        state.p1Pwm = 0; state.p2Pwm = 0; state.sv101Open = false;
        state.fsmState = "IDLE";
        state.statusMessage = "Chế độ TẮT — hệ thống nghỉ, được phép sửa cài đặt.";
      } else if (state.mode === "MANUAL") {
        if (state.lsll101 === 1 && (state.manP1Pwm > 0 || state.manP2Pwm > 0)) {
          state.manP1Pwm = 0; state.manP2Pwm = 0;
          event(state, "warn", "Chống chạy khô: phao thấp A tác động — tắt bơm chạy tay.");
        }
        if (state.simP1Fault) state.manP1Pwm = 0;
        state.p1Pwm = state.manP1Pwm;
        state.p2Pwm = state.manP2Pwm;
        state.sv101Open = state.manSvOpen && !state.lshh101;
        state.fsmState = (state.p1Pwm || state.p2Pwm || state.sv101Open) ? "MANUAL_RUN" : "IDLE";
        state.statusMessage = "Bằng tay — P-101: " + (state.p1Pwm ? "cấp " + state.p1Pwm : "tắt") +
          " · P-102: " + (state.p2Pwm ? "cấp " + state.p2Pwm : "tắt") + " · XV-101: " + (state.sv101Open ? "mở" : "đóng") + ". Phao vẫn bảo vệ.";
      } else {
        autoStep(state, dt);
      }

      // 5. Thủy lực (L/phút)
      let q1 = pumpQ(state, state.p1Pwm);
      let q2 = pumpQ(state, state.p2Pwm);
      let qOut = q1 + q2;
      if (q1 > 0 && q2 > 0) qOut *= C.twoPumpFactor / 2;
      if (hA0 < 0.5 || state.simNoFlow) qOut = 0;
      let qRet = 0;
      if (state.sv101Open && hB0 > 0.2) {
        qRet = C.returnCv * (state.hv101Pct / 100) * Math.sqrt(Math.max(C.elevBA + hB0 - hA0, 0));
      }
      const extra = state.simOverload ? 3.2 : (state.extraIn || 0);
      const dA = ((qRet + extra - qOut) / 60) * dt / C.litrePerCm;
      const dB = ((qOut - qRet) / 60) * dt / C.litrePerCm;
      state.lt101 = ns.cmToPct(clamp(hA0 + dA, 0, C.tankHeightCm));
      state.lt102 = ns.cmToPct(clamp(hB0 + dB, 0, C.tankHeightCm));
      state.ft102Lpm = Number(qOut.toFixed(2));
      state.ft101Lpm = Number(qRet.toFixed(2));

      // 6. Không có nước ra (E4)
      const a = state.auto;
      if (!state.latch && (state.p1Pwm > 0 || state.p2Pwm > 0) && state.ft102Lpm < 0.05 && hA0 > 0.5) a.tNoFlow += dt; else a.tNoFlow = 0;
      if (a.tNoFlow >= state.cfg.t.noFlow) setLatch(state, "E4");

      // 7. Dòng điện (mô phỏng)
      state.p1CurrentA = state.p1Pwm > 0 ? Number((0.35 + (state.p1Pwm / 255) * 1.35).toFixed(2)) : 0.0;
      state.p2CurrentA = state.p2Pwm > 0 ? Number((0.35 + (state.p2Pwm / 255) * 1.38).toFixed(2)) : 0.0;
      state.totalCurrentA = state.simOvercurrent ? 4.65 : Number((0.15 + state.p1CurrentA + state.p2CurrentA + (state.sv101Open ? 0.42 : 0)).toFixed(2));
      state.totalPowerW = Number((state.totalCurrentA * 12.0).toFixed(1));
    },

    // ---------------- Lệnh người dùng ----------------
    setMode: function (state, newMode) {
      state.mode = newMode;
      if (newMode === "OFF") {
        state.manP1Pwm = 0; state.manP2Pwm = 0; state.manSvOpen = false;
        resetAuto(state);
        ns.addLog(state, "info", "Chuyển chế độ sang TẮT — được phép sửa cài đặt.");
      } else if (newMode === "AUTO") {
        resetAuto(state);
        ns.addLog(state, "info", "Chuyển sang TỰ ĐỘNG." + (state.runPerm ? "" : " Bấm CHẠY để cấp quyền chạy."));
      } else if (newMode === "MANUAL") {
        state.manP1Pwm = 0; state.manP2Pwm = 0; state.manSvOpen = false;
        ns.addLog(state, "info", "Chuyển sang BẰNG TAY — hai bơm tắt, bật từng bơm bằng nút trên sơ đồ.");
      }
    },

    cmdStart: function (state) {
      if (state.latch) {
        ns.addLog(state, "warn", "Không thể CHẠY: còn sự cố " + state.latch + ". Hãy XÁC NHẬN trước.");
        return;
      }
      if (state.mode === "OFF") state.mode = "AUTO";
      if (state.mode === "AUTO") {
        state.runPerm = true;
        resetAuto(state);
        event(state, "info", "Lệnh CHẠY: cấp quyền chạy tự động — chờ A ≥ " + state.cfg.th.start + " cm đủ " + state.cfg.t.start + " s.");
      } else {
        state.runPerm = true;
        if (state.manP1Pwm === 0 && state.manP2Pwm === 0) state.manP1Pwm = 150;
        ns.addLog(state, "info", "Lệnh CHẠY (bằng tay): P-101 cấp " + state.manP1Pwm + ".");
      }
    },

    cmdStop: function (state) {
      state.runPerm = false;
      state.p1Pwm = 0; state.p2Pwm = 0; state.sv101Open = false;
      state.manP1Pwm = 0; state.manP2Pwm = 0; state.manSvOpen = false;
      resetAuto(state);
      event(state, "info", "Lệnh DỪNG: ngắt hai bơm, đóng van hồi, bỏ quyền chạy.");
    },

    cmdReset: function (state) {
      if (!state.latch) { ns.addLog(state, "info", "XÁC NHẬN: không có sự cố đang chốt."); return; }
      const still = {
        E8: state.eStop ? "nút dừng khẩn vẫn đang nhấn" : "",
        E6: state.simUartFault ? "chưa có lại liên lạc Nano" : "",
        E7: state.simOvercurrent ? "quá dòng vẫn còn" : "",
        E2: state.simBothFault ? "hai bơm vẫn báo lỗi" : "",
        E3: state.lshh102 ? "phao đầy B vẫn tác động" : "",
        E5: state.simLtFault ? "cảm biến mức A vẫn mất tín hiệu" : "",
        E4: state.simNoFlow ? "FT-102 vẫn báo 0" : ""
      }[state.latch];
      if (still) { event(state, "warn", "XÁC NHẬN bị từ chối: " + still + "."); return; }
      event(state, "info", "Đã XÁC NHẬN sự cố " + state.latch + ". Bấm CHẠY để chạy lại.");
      state.latch = null;
      state.lockB = false;
      resetAuto(state);
    },

    cmdToggleEstop: function (state) {
      state.eStop = !state.eStop;
      if (!state.eStop) ns.addLog(state, "info", "Đã nhả DỪNG KHẨN. Cần XÁC NHẬN rồi CHẠY lại.");
    },

    toggleFault: function (state, key) {
      const on = !state[key];
      state[key] = on;
      if (key === "forceLshh") state.lshh101 = on ? 1 : 0;
      if (key === "forceLsll") state.lsll101 = on ? 1 : 0;
      if (key === "forceLshh102") state.lshh102 = on ? 1 : 0;
      const sc = ns.SCENARIOS.find(function (s) { return s.key === key; });
      const label = sc ? sc.name : key;
      const msg = {
        simNetLoss: on ? "I2 · Mất Wi-Fi/dashboard — chỉ báo thông tin, điều khiển tại chỗ vẫn chạy." : "Đã có lại mạng giám sát.",
        simFt101: on ? "W3 · Lỗi lưu lượng hồi FT-101 — cảnh báo vàng, điều khiển giữ nguyên." : "FT-101 đọc lại bình thường.",
        simP1Fault: on ? "E1 · Bơm 1 lỗi — chỉ khóa bơm 1." : "Đã xử lý lỗi bơm 1.",
        simOverload: on ? "Giả lập nước vào A vượt sức hai bơm." : "Bỏ nước vào thêm."
      }[key];
      ns.addLog(state, on ? "warn" : "info", msg || ("Giả lập " + label + (on ? " — BẬT." : " — TẮT.")));
    },

    togglePumpDirect: function (state, pumpIdx) {
      if (state.latch) { ns.addLog(state, "warn", "Đang có sự cố " + state.latch + " — XÁC NHẬN trước khi bật bơm."); return; }
      if (state.mode !== "MANUAL") { state.mode = "MANUAL"; state.manP1Pwm = 0; state.manP2Pwm = 0; state.manSvOpen = false; }
      if (pumpIdx === 1) state.manP1Pwm = state.manP1Pwm > 0 ? 0 : 150;
      else state.manP2Pwm = state.manP2Pwm > 0 ? 0 : 150;
      state.selectedNode = "P-10" + pumpIdx;
      ns.addLog(state, "info", "Bằng tay: P-10" + pumpIdx + " " + ((pumpIdx === 1 ? state.manP1Pwm : state.manP2Pwm) > 0 ? "BẬT cấp 150" : "TẮT") + ".");
    },

    setPumpPwmDirect: function (state, pumpIdx, pwmVal) {
      if (state.latch) return;
      const v = pwmVal < 100 ? 0 : pwmVal;
      if (pumpIdx === 1) state.manP1Pwm = v; else state.manP2Pwm = v;
      state.selectedNode = "P-10" + pumpIdx;
      ns.addLog(state, "info", "Bằng tay: P-10" + pumpIdx + (v ? " cấp " + v : " tắt (núm dưới 100)") + ".");
    },

    toggleValveDirect: function (state) {
      if (state.latch) return;
      if (state.mode !== "MANUAL") { state.mode = "MANUAL"; state.manP1Pwm = 0; state.manP2Pwm = 0; }
      state.manSvOpen = !state.manSvOpen;
      state.selectedNode = "XV-101";
      ns.addLog(state, "info", "Bằng tay: lệnh XV-101 " + (state.manSvOpen ? "MỞ" : "ĐÓNG") + ".");
    },

    applyPreset: function (state, id) {
      ["eStop", "simOvercurrent", "simUartFault", "simNetLoss", "simOverload", "simFt101", "simP1Fault", "simBothFault",
        "simNoFlow", "simLtFault", "forceLshh", "forceLsll", "forceLshh102", "errNoise", "errOffset", "errFlow"].forEach(function (k) { state[k] = false; });
      state.latch = null; state.lockB = false; state.runPerm = true; state.mode = "AUTO";
      state.extraIn = 0; state.hv101Pct = 65; state.auto.rotateDemo = false; state.auto.mainPump = 1;
      state.levelBufA = []; state.levelBufB = []; state.trendBuf = []; state.mA = null; state.mB = null;
      resetAuto(state);
      const set = function (a, b) { state.lt101 = ns.cmToPct(a); state.lt102 = ns.cmToPct(b); };
      const P = {
        V1: function () { set(16, 6.5); state.runPerm = false; },
        V2: function () { set(15.5, 7); state.hv101Pct = 30; },
        V3: function () { set(15.5, 7); state.hv101Pct = 100; },
        V4: function () { set(16, 3); state.extraIn = 1.6; },
        V5: function () { set(17, 4); state.hv101Pct = 30; state.auto.running = true; state.auto.mainLevel = 255; state.auto.supportOn = true; state.auto.supportLevel = 200; },
        V6: function () { set(15.5, 7); state.hv101Pct = 45; state.auto.rotateDemo = true; },
        V7: function () { set(15, 7); state.mode = "MANUAL"; state.manP1Pwm = 150; state.manP2Pwm = 0; state.manSvOpen = false; },
        RESET: function () { set(12, 6); }
      };
      (P[id] || P.RESET)();
      const sc = ns.SCENARIOS.find(function (s) { return s.id === id; });
      event(state, "info", "Kịch bản " + (sc ? sc.name : id) + ": " + (sc ? sc.desc : "") + ".");
    }
  };
})(window.TDHQ);
