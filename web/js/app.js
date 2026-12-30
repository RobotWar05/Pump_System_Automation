/* ==========================================================================
   TDHQTSX — Giao diện Điều khiển Trạm bơm ESP32 (v3)
   File: js/app.js
   Purpose: Khởi tạo ứng dụng, quản lý Dock kịch bản 3 chế độ (Ghim trái /
            Khung nổi / Thu gọn), tương tác 1 chạm trên sơ đồ P&ID và sự kiện
   ========================================================================== */

window.TDHQ = window.TDHQ || {};

(function (ns) {
  "use strict";

  const state = ns.createInitialState();
  ns.state = state;

  // Khởi tạo trước 40 mẫu (8 giây) để biểu đồ và bảng số liệu có dữ liệu ngay
  for (let i = 0; i < 40; i++) {
    ns.SimEngine.step(state, 0.2);
    ns.pushHistory(state);
  }
  ns.addLog(state, "info", "Khởi động trạm điều khiển bơm ESP32 (bản sửa xem trước · mô phỏng).");
  ns.addLog(state, "info", "Tự động: van hồi mở tạo tải, chờ Bể A lên 15 cm đủ 15 s rồi chạy bơm cấp 100.");

  // ---------------- Trạng thái Dock Kịch bản ----------------
  const dockCfg = {
    mode: "collapsed",   // "dock" | "float" | "collapsed"
    prevMode: "dock",
    dockWidth: 380,
    floatLeft: 18,
    floatTop: 14,
    floatWidth: 380,
    floatHeight: 580
  };

  try {
    const savedDock = JSON.parse(window.localStorage.getItem("tdhq_v3_dock") || "null");
    if (savedDock && typeof savedDock === "object") {
      if (savedDock.mode === "dock" || savedDock.mode === "float" || savedDock.mode === "collapsed") {
        dockCfg.mode = savedDock.mode;
      }
      if (savedDock.prevMode === "dock" || savedDock.prevMode === "float") {
        dockCfg.prevMode = savedDock.prevMode;
      }
      if (typeof savedDock.dockWidth === "number") {
        dockCfg.dockWidth = Math.max(360, Math.min(480, savedDock.dockWidth));
      }
      if (typeof savedDock.floatLeft === "number") dockCfg.floatLeft = Math.max(8, savedDock.floatLeft);
      if (typeof savedDock.floatTop === "number") dockCfg.floatTop = Math.max(8, savedDock.floatTop);
      if (typeof savedDock.floatWidth === "number") dockCfg.floatWidth = Math.max(360, Math.min(500, savedDock.floatWidth));
      if (typeof savedDock.floatHeight === "number") dockCfg.floatHeight = Math.max(240, Math.min(620, savedDock.floatHeight));
    }
  } catch (e) { /* bỏ qua nếu localStorage bị chặn */ }
  // Start each visit with an unobstructed operating schematic.
  dockCfg.mode = "collapsed";

  const saveDockCfg = function () {
    try {
      window.localStorage.setItem("tdhq_v3_dock", JSON.stringify(dockCfg));
    } catch (e) {}
  };

  const applyDockLayout = function () {
    const row = document.getElementById("stage-row");
    const dock = document.getElementById("scn-dock");
    const btnPin = document.getElementById("scn-btn-pin");
    if (!row || !dock) return;

    row.setAttribute("data-dock", dockCfg.mode);
    dock.setAttribute("data-mode", dockCfg.mode);
    // Bản 4: một nút mở duy nhất ở đầu trái thanh nút
    const btnScn = document.getElementById("btn-scn");
    if (btnScn) {
      btnScn.setAttribute("aria-expanded", dockCfg.mode === "collapsed" ? "false" : "true");
      btnScn.classList.toggle("active", dockCfg.mode !== "collapsed");
    }

    if (dockCfg.mode === "dock") {
      dock.style.width = dockCfg.dockWidth + "px";
      dock.style.height = "100%";
      dock.style.left = "";
      dock.style.top = "";
      if (btnPin) {
        btnPin.title = "Nhấc ra thành khung nổi";
        btnPin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v5H5V6h5"/></svg>';
      }
    } else if (dockCfg.mode === "float") {
      dock.style.width = dockCfg.floatWidth + "px";
      dock.style.height = dockCfg.floatHeight + "px";
      dock.style.left = dockCfg.floatLeft + "px";
      dock.style.top = dockCfg.floatTop + "px";
      if (btnPin) {
        btnPin.title = "Ghim về khung bên trái";
        btnPin.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>';
      }
    }
  };

  const buildScenarioDockDOM = function () {
    const body = document.getElementById("scn-body");
    if (!body) return;
    const group = function (key, title, note) {
      const list = ns.SCENARIOS.filter(function (s) { return s.group === key; });
      let h = '<section class="scn-group"><h3 class="scn-group-title"><span>' + title + '</span><span class="scn-lock-note">' + note + '</span></h3><div class="scn-list">';
      list.forEach(function (s) {
        if (key === "op") {
          h += '<button type="button" class="scn-item" data-scn-op="' + s.id + '"><span class="scn-copy"><span class="scn-name">' + s.name + '</span><span class="scn-desc">' + s.desc + '</span></span><span class="scn-action" aria-hidden="true">›</span></button>';
        } else {
          h += '<button type="button" class="scn-item scn-' + key + '" data-scn-fault="' + s.key + '" aria-pressed="false"><span class="scn-copy"><span class="scn-name">' + s.name + '</span><span class="scn-desc">' + s.desc + '</span></span><span class="scn-chip">Tắt</span></button>';
        }
      });
      return h + '</div></section>';
    };
    body.innerHTML =
      '<section class="scn-group"><h3 class="scn-group-title"><span>Tốc độ mô phỏng</span><span class="scn-lock-note">thời gian chạy nhanh</span></h3>' +
      '<div class="seg-bar scn-speed">' + [1, 5, 20].map(function (v) { return '<button type="button" class="seg-btn" data-speed="' + v + '">×' + v + '</button>'; }).join("") + '</div></section>' +
      group("op", "Vận hành", "đặt điều kiện đầu") +
      group("warn", "Cảnh báo vàng", "bật / tắt") +
      group("fault", "Sự cố đỏ", "bật / tắt · tắt rồi XÁC NHẬN") +
      group("err", "Sai số đo", "chạy kèm kịch bản bất kỳ");
  };

  const updateScenarioDockLive = function () {
    const isSim = state.protocol === "SIM";
    document.querySelectorAll("[data-scn-fault]").forEach(function (btn) {
      const key = btn.getAttribute("data-scn-fault");
      const active = Boolean(state[key]);
      btn.disabled = !isSim;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      const chip = btn.querySelector(".scn-chip");
      if (chip) chip.textContent = active ? "Đang bật" : "Tắt";
    });
    document.querySelectorAll("[data-speed]").forEach(function (btn) {
      btn.classList.toggle("active", Number(btn.getAttribute("data-speed")) === state.speed);
    });
  };

  const syncThemeUI = function () {
    document.documentElement.setAttribute("data-theme", state.theme);
    const btnTheme = document.getElementById("btn-theme");
    if (btnTheme) {
      const toDark = state.theme === "light";
      btnTheme.innerHTML = toDark
        ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/></svg>';
      btnTheme.title = toDark ? "Đổi giao diện tối" : "Đổi giao diện sáng";
      btnTheme.setAttribute("aria-label", btnTheme.title);
    }
  };

  const renderAll = function () {
    const stage = document.getElementById("svg-stage");
    if (stage) stage.classList.toggle("has-popover", Boolean(state.popoverNode));
    ns.ViewTwin.render(state);
    ns.ViewPages.render(state);
    ns.ViewTrends.render(state);
    if (ns.CaiDat) ns.CaiDat.render(state);
    if (ns.Ban3) ns.Ban3.render(state);
    if (ns.Ban4) ns.Ban4.render(state);
    if (ns.Ban5) ns.Ban5.render(state);
    ns.ESP.render(state);
    ns.CanhBao.render(state);
    ns.CaiDatThat.render(state);
    updateScenarioDockLive();
  };

  const closePopover = function () {
    const returnNode = state.popoverNode;
    const focusInside = document.activeElement && document.activeElement.closest("#device-popover");
    state.popoverNode = null;
    const pop = document.getElementById("device-popover");
    if (pop) pop.classList.remove("open");
    renderAll();
    if (focusInside && returnNode) {
      const node = document.getElementById("node-" + returnNode);
      if (node) node.focus({ preventScroll: true });
    }
  };
  ns.closePopover = closePopover;

  const openCornerAdjuster = function (nodeId) {
    const tt = document.getElementById("svg-tooltip");
    if (tt) tt.classList.remove("visible");
    state.popoverNode = nodeId;
    ns.ViewTwin.buildPopoverDOM(state);
  };

  const switchTab = function (tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".nav-tab").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === tabId);
    });
    document.querySelectorAll(".page-view").forEach(function (sec) {
      sec.classList.toggle("active", sec.id === tabId);
    });
    renderAll();
  };
  ns.switchTab = switchTab;

  // UI permission only. The existing simulator remains the owner of protection logic.
  ns.getControlBlockReason = function (snapshot, nodeId) {
    if (snapshot.protocol !== "SIM") return ns.ESP.lyDo(nodeId);
    if (snapshot.latch) return "Đang có sự cố " + snapshot.latch + ". XÁC NHẬN trước khi điều khiển.";
    if (snapshot.mode !== "MANUAL") return "Đang ở " + snapshot.mode + ". Chuyển sang MANUAL trước khi điều khiển trực tiếp.";
    if (snapshot.eStop) return "Đang có dừng khẩn mô phỏng. Thiết bị bị khóa.";
    if (snapshot.simOvercurrent) return "Đang có lỗi quá dòng mô phỏng. Thiết bị bị khóa.";
    if (snapshot.simUartFault) return "Mất liên lạc Nano–ESP32 trong mô phỏng. Thiết bị bị khóa.";
    if (nodeId === "P-101" || nodeId === "P-102") {
      if (snapshot.lshh102) return "Bơm bị khóa do phao đầy B. Chờ B hạ rồi xác nhận lỗi.";
      if (nodeId === "P-101" && snapshot.simP1Fault) return "Bơm 1 đang báo lỗi (E1) và bị khóa.";
      if (snapshot.lsll101) return "Phao cạn A tác động. Không cho phép chạy bơm.";
    }
    if (nodeId === "XV-101" && !snapshot.sv101Open && snapshot.lshh101) return "A đang cao. Không cho phép mở van hồi.";
    return "";
  };

  ns.activateDevice = function (nodeId) {
    const controlled = nodeId === "P-101" || nodeId === "P-102" || nodeId === "XV-101";
    if (state.protocol === "SIM" && controlled && !ns.getControlBlockReason(state, nodeId)) {
      if (nodeId === "XV-101") ns.SimEngine.toggleValveDirect(state);
      else ns.SimEngine.togglePumpDirect(state, nodeId === "P-101" ? 1 : 2);
      ns.SimEngine.step(state, 0);
    } else if (nodeId === "HS-001" && state.protocol === "SIM") {
      ns.SimEngine.cmdToggleEstop(state);
      ns.SimEngine.step(state, 0);
    }
    // Sensors and floats open details; fault injection is an explicit action inside it.
    openCornerAdjuster(nodeId);
    renderAll();
  };

  const bindDockEvents = function () {
    const row = document.getElementById("stage-row");
    const dock = document.getElementById("scn-dock");
    const dragHead = document.getElementById("scn-drag");
    const btnPin = document.getElementById("scn-btn-pin");
    const btnCollapse = document.getElementById("scn-btn-collapse");
    const btnTab = document.getElementById("btn-scn"); // Bản 4: nút "Kịch bản" đầu trái thanh nút
    const resizeE = document.getElementById("scn-resize-e");
    const body = document.getElementById("scn-body");

    if (!row || !dock) return;

    // Click kịch bản vận hành hoặc giả lập sự cố
    if (body) {
      body.addEventListener("click", function (ev) {
        const spBtn = ev.target.closest("[data-speed]");
        if (spBtn) { state.speed = Number(spBtn.getAttribute("data-speed")); renderAll(); return; }
        const opBtn = ev.target.closest("[data-scn-op]");
        if (opBtn) {
          ns.SimEngine.applyPreset(state, opBtn.getAttribute("data-scn-op"));
          ns.SimEngine.step(state, 0);
          if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
          renderAll();
          return;
        }
        const faultBtn = ev.target.closest("[data-scn-fault]");
        if (faultBtn && !faultBtn.disabled) {
          ns.SimEngine.toggleFault(state, faultBtn.getAttribute("data-scn-fault"));
          ns.SimEngine.step(state, 0);
          if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
          renderAll();
        }
      });
    }

    // Nút chuyển giữa Ghim trái <-> Khung nổi
    if (btnPin) {
      btnPin.addEventListener("click", function (ev) {
        ev.stopPropagation();
        dockCfg.mode = dockCfg.mode === "dock" ? "float" : "dock";
        dockCfg.prevMode = dockCfg.mode;
        applyDockLayout();
        saveDockCfg();
      });
    }

    // Nút Thu gọn
    if (btnCollapse) {
      btnCollapse.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (dockCfg.mode !== "collapsed") dockCfg.prevMode = dockCfg.mode;
        dockCfg.mode = "collapsed";
        applyDockLayout();
        saveDockCfg();
      });
    }

    // Bản 4: nút "Kịch bản" mở ngăn thành cột trái (từ đỉnh khung) hoặc thu lại
    if (btnTab) {
      btnTab.addEventListener("click", function () {
        if (btnTab.disabled) return;
        dockCfg.mode = dockCfg.mode === "collapsed" ? "dock" : "collapsed";
        applyDockLayout();
        saveDockCfg();
        renderAll();
      });
    }

    // Kéo cạnh phải để resize khi đang ghim bên trái
    let isResizingDock = false;
    if (resizeE) {
      resizeE.addEventListener("mousedown", function (ev) {
        if (dockCfg.mode !== "dock") return;
        isResizingDock = true;
        ev.preventDefault();
        ev.stopPropagation();
      });
    }

    // Kéo thanh tiêu đề để di chuyển khung nổi (hoặc nhấc từ ghim trái ra, hoặc đưa sát mép trái để ghim lại)
    let isDraggingDock = false;
    let startX = 0;
    let startY = 0;
    let offsetX = 0;
    let offsetY = 0;

    if (dragHead) {
      dragHead.addEventListener("mousedown", function (ev) {
        if (ev.target.closest("button")) return;
        if (dockCfg.mode === "dock") return; // Bản 4: ngăn luôn là cột trái, không kéo ra khung nổi
        isDraggingDock = true;
        startX = ev.clientX;
        startY = ev.clientY;
        const rect = dock.getBoundingClientRect();
        offsetX = ev.clientX - rect.left;
        offsetY = ev.clientY - rect.top;
        ev.preventDefault();
      });
    }

    window.addEventListener("mousemove", function (ev) {
      if (isResizingDock) {
        const rowRect = row.getBoundingClientRect();
        const newW = Math.max(360, Math.min(480, ev.clientX - rowRect.left));
        dockCfg.dockWidth = Math.round(newW);
        dock.style.width = dockCfg.dockWidth + "px";
        return;
      }

      if (!isDraggingDock) return;

      const rowRect = row.getBoundingClientRect();
      const dx = Math.abs(ev.clientX - startX);
      const dy = Math.abs(ev.clientY - startY);

      // Nếu đang ở chế độ ghim trái và người dùng kéo ra quá 14px -> tự nhấc thành khung nổi
      if (dockCfg.mode === "dock") {
        if (dx > 14 || dy > 14) {
          dockCfg.mode = "float";
          dockCfg.prevMode = "float";
          offsetX = Math.min(offsetX, dockCfg.floatWidth - 40);
          applyDockLayout();
        } else {
          return;
        }
      }

      let left = ev.clientX - rowRect.left - offsetX;
      let top = ev.clientY - rowRect.top - offsetY;

      left = Math.max(6, Math.min(rowRect.width - dock.offsetWidth - 6, left));
      top = Math.max(6, Math.min(rowRect.height - 80, top));

      dockCfg.floatLeft = Math.round(left);
      dockCfg.floatTop = Math.round(top);
      dock.style.left = dockCfg.floatLeft + "px";
      dock.style.top = dockCfg.floatTop + "px";

      // Hiển thị vạch hút về mép trái nếu kéo sát cạnh trái (< 28px)
      row.classList.toggle("snapping", left < 28);
    });

    window.addEventListener("mouseup", function () {
      if (isResizingDock) {
        isResizingDock = false;
        saveDockCfg();
      }
      if (isDraggingDock) {
        isDraggingDock = false;
        if (row.classList.contains("snapping")) {
          row.classList.remove("snapping");
          dockCfg.mode = "dock";
          dockCfg.prevMode = "dock";
          applyDockLayout();
        } else if (dockCfg.mode === "float") {
          dockCfg.floatWidth = dock.offsetWidth;
          dockCfg.floatHeight = dock.offsetHeight;
        }
        saveDockCfg();
      }
    });
  };

  const bindEvents = function () {
    // 1. Điều hướng 3 trang
    document.querySelectorAll(".nav-tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    // 2. Đổi giao diện Sáng / Tối
    const btnTheme = document.getElementById("btn-theme");
    if (btnTheme) {
      btnTheme.addEventListener("click", function () {
        state.theme = state.theme === "light" ? "dark" : "light";
        try {
          window.localStorage.setItem("tdhq_v3_theme", state.theme);
        } catch (e) {}
        syncThemeUI();
        renderAll();
      });
    }

    // 3. Công tắc AUTO / MANUAL & 4 nút lệnh trung tâm
    document.querySelectorAll(".mode-switch-btn[data-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (state.protocol !== "SIM") { ns.ESP.cheDo(btn.getAttribute("data-mode")); return; }
        ns.SimEngine.setMode(state, btn.getAttribute("data-mode"));
        ns.SimEngine.step(state, 0);
        if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
        renderAll();
      });
    });

    const onClick = function (id, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", function () { fn(); renderAll(); });
    };

    onClick("btn-start", function () {
      if (state.protocol !== "SIM") { ns.ESP.lenh("start"); return; }
      ns.SimEngine.cmdStart(state);
      ns.SimEngine.step(state, 0);
      if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
    });
    onClick("btn-stop", function () {
      if (state.protocol !== "SIM") { ns.ESP.lenh("dung"); return; }
      ns.SimEngine.cmdStop(state);
      ns.SimEngine.step(state, 0);
      if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
    });
    onClick("btn-reset", function () {
      if (state.protocol !== "SIM") { ns.ESP.lenh("xac_nhan"); return; }
      ns.SimEngine.cmdReset(state);
      ns.SimEngine.step(state, 0);
      if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
    });
    onClick("btn-estop", function () {
      if (state.protocol !== "SIM") return;
      ns.SimEngine.cmdToggleEstop(state);
      ns.SimEngine.step(state, 0);
      if (state.popoverNode) ns.ViewTwin.buildPopoverDOM(state);
    });

    // 4. Sơ đồ P&ID: Tooltip + tương tác 1 chạm
    const stage = document.getElementById("svg-stage");
    const tooltip = document.getElementById("svg-tooltip");

    document.querySelectorAll(".svg-node").forEach(function (node) {
      const nodeId = node.getAttribute("data-node");

      node.addEventListener("mouseenter", function () {
        state.hoveredNode = nodeId;
        const info = ns.ViewTwin.getTooltipInfo(state, nodeId);
        document.getElementById("tt-title").textContent = info.title;
        document.getElementById("tt-val").textContent = info.val;
        document.getElementById("tt-hint").textContent = info.hint;
        if (tooltip) tooltip.classList.add("visible");
      });

      node.addEventListener("mousemove", function (ev) {
        if (!stage || !tooltip) return;
        const r = stage.getBoundingClientRect();
        let x = ev.clientX - r.left + 14;
        let y = ev.clientY - r.top - 10;
        const tw = tooltip.offsetWidth || 260;
        const th = tooltip.offsetHeight || 90;
        if (x + tw + 8 > r.width) x = ev.clientX - r.left - tw - 14;
        x = Math.max(8, Math.min(x, r.width - tw - 8));
        y = Math.max(8, Math.min(y, r.height - th - 8));
        tooltip.style.left = Math.round(x) + "px";
        tooltip.style.top = Math.round(y) + "px";
      });

      node.addEventListener("mouseleave", function () {
        state.hoveredNode = null;
        if (tooltip) tooltip.classList.remove("visible");
      });

      const activate = function (ev) {
        ev.stopPropagation();
        ns.activateDevice(nodeId);
      };
      node.setAttribute("aria-label", (ns.NODE_NAMES[nodeId] || nodeId) + " · Xem thông tin");
      node.addEventListener("click", activate);
      node.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          if (!ev.repeat) activate(ev);
        }
      });
    });

    // Hộp tinh chỉnh góc dưới phải
    const popClose = document.getElementById("pop-close");
    if (popClose) {
      popClose.addEventListener("mousedown", function (ev) { ev.stopPropagation(); });
      popClose.addEventListener("click", function (ev) {
        ev.stopPropagation();
        closePopover();
      });
    }

    const dragHandle = document.getElementById("pop-drag-handle");
    const popEl = document.getElementById("device-popover");
    let isDraggingPop = false;
    let dragOffsetX = 0;
    let dragOffsetY = 0;

    if (dragHandle && popEl && stage) {
      dragHandle.addEventListener("mousedown", function (ev) {
        if (ev.target.closest("#pop-close")) return;
        if (ev.target.closest("#pop-home")) return;
        stage.classList.add("popover-moved");
        isDraggingPop = true;
        const popRect = popEl.getBoundingClientRect();
        dragOffsetX = ev.clientX - popRect.left;
        dragOffsetY = ev.clientY - popRect.top;
        ev.preventDefault();
      });

      window.addEventListener("mousemove", function (ev) {
        if (!isDraggingPop) return;
        const stageRect = stage.getBoundingClientRect();
        let newLeft = ev.clientX - stageRect.left - dragOffsetX;
        let newTop = ev.clientY - stageRect.top - dragOffsetY;

        newLeft = Math.max(8, Math.min(stageRect.width - popEl.offsetWidth - 8, newLeft));
        newTop = Math.max(8, Math.min(stageRect.height - popEl.offsetHeight - 8, newTop));

        popEl.style.right = "auto";
        popEl.style.bottom = "auto";
        popEl.style.left = Math.round(newLeft) + "px";
        popEl.style.top = Math.round(newTop) + "px";
      });

      window.addEventListener("mouseup", function () {
        isDraggingPop = false;
      });
    }

    const clampPopover = function () {
      if (!popEl || !stage || !popEl.classList.contains("open")) return;
      const sr = stage.getBoundingClientRect();
      if (sr.width < 24 || sr.height < 24) return;
      if (popEl.offsetWidth > sr.width - 24) popEl.style.width = (sr.width - 24) + "px";
      if (popEl.offsetHeight > sr.height - 24) popEl.style.height = (sr.height - 24) + "px";
      if (stage.classList.contains("popover-moved")) {
        const pr = popEl.getBoundingClientRect();
        popEl.style.left = Math.max(12, Math.min(pr.left - sr.left, sr.width - popEl.offsetWidth - 12)) + "px";
        popEl.style.top = Math.max(12, Math.min(pr.top - sr.top, sr.height - popEl.offsetHeight - 12)) + "px";
      }
    };
    const resetPopover = function () {
      if (!popEl || !stage) return;
      ["left", "top", "right", "bottom", "width", "height"].forEach(function (k) { popEl.style[k] = ""; });
      stage.classList.remove("popover-moved");
      clampPopover();
    };
    const home = document.getElementById("pop-home");
    if (home) home.addEventListener("click", function (ev) { ev.stopPropagation(); resetPopover(); });
    const resize = document.getElementById("pop-resize");
    if (resize && popEl && stage) {
      let sizing = null;
      resize.addEventListener("pointerdown", function (ev) {
        if (ev.button !== 0) return;
        ev.preventDefault(); ev.stopPropagation();
        const sr = stage.getBoundingClientRect();
        const pr = popEl.getBoundingClientRect();
        stage.classList.add("popover-moved");
        popEl.style.left = (pr.left - sr.left) + "px";
        popEl.style.top = (pr.top - sr.top) + "px";
        popEl.style.right = "auto"; popEl.style.bottom = "auto";
        sizing = { x: ev.clientX, y: ev.clientY, w: pr.width, h: pr.height };
        resize.setPointerCapture(ev.pointerId);
      });
      resize.addEventListener("pointermove", function (ev) {
        if (!sizing) return;
        const sr = stage.getBoundingClientRect();
        const pr = popEl.getBoundingClientRect();
        const maxW = Math.max(1, sr.right - pr.left - 12);
        const maxH = Math.max(1, sr.bottom - pr.top - 12);
        popEl.style.width = Math.max(Math.min(290, maxW), Math.min(maxW, sizing.w + ev.clientX - sizing.x)) + "px";
        popEl.style.height = Math.max(Math.min(190, maxH), Math.min(maxH, sizing.h + ev.clientY - sizing.y)) + "px";
      });
      const endSizing = function () { sizing = null; clampPopover(); };
      resize.addEventListener("pointerup", endSizing);
      resize.addEventListener("pointercancel", endSizing);
      resize.addEventListener("lostpointercapture", endSizing);
      resize.addEventListener("keydown", function (ev) {
        const moves = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] };
        if (!moves[ev.key]) return;
        ev.preventDefault();
        popEl.style.width = Math.max(290, popEl.offsetWidth + moves[ev.key][0]) + "px";
        popEl.style.height = Math.max(190, popEl.offsetHeight + moves[ev.key][1]) + "px";
        clampPopover();
      });
      if (typeof ResizeObserver !== "undefined") {
        const observer = new ResizeObserver(clampPopover);
        observer.observe(stage);
        observer.observe(popEl);
      }
    }

    if (popEl) {
      popEl.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const btn = ev.target.closest("[data-pop-action]");
        if (!btn) return;
        const act = btn.getAttribute("data-pop-action");
        if ((act === "set-pwm" || act === "toggle-sv") && ns.getControlBlockReason(state, state.popoverNode)) return;
        if ((act === "set-hv" || act === "set-tank" || act === "toggle-fault") && state.protocol !== "SIM") return;
        if (state.protocol !== "SIM") {
          if (act === "set-pwm") ns.ESP.chonBom(Number(btn.getAttribute("data-pump")) - 1, Number(btn.getAttribute("data-pwm")));
          else if (act === "toggle-sv") ns.ESP.van(!state.sv101Open);
          return;
        }
        if (act === "set-pwm") {
          ns.SimEngine.setPumpPwmDirect(state, Number(btn.getAttribute("data-pump")), Number(btn.getAttribute("data-pwm")));
        } else if (act === "toggle-sv") {
          ns.SimEngine.toggleValveDirect(state);
        } else if (act === "set-hv") {
          state.hv101Pct = Number(btn.getAttribute("data-val"));
        } else if (act === "set-tank") {
          const isA = btn.getAttribute("data-tank") === "A";
          if (isA) state.lt101 = Number(btn.getAttribute("data-val"));
          else state.lt102 = Number(btn.getAttribute("data-val"));
        } else if (act === "toggle-fault") {
          ns.SimEngine.toggleFault(state, btn.getAttribute("data-key"));
        }
        ns.SimEngine.step(state, 0);
        ns.ViewTwin.buildPopoverDOM(state);
        renderAll();
      });

      popEl.addEventListener("input", function (ev) {
        if (ev.target.id === "pop-slider-hv") {
          state.hv101Pct = Number(ev.target.value);
          renderAll();
        } else if (ev.target.id === "pop-slider-tank") {
          const isA = ev.target.getAttribute("data-tank") === "A";
          if (isA) state.lt101 = Number(ev.target.value);
          else state.lt102 = Number(ev.target.value);
          renderAll();
        }
      });
    }

    document.addEventListener("click", function (ev) {
      if (!state.popoverNode) return;
      if (ev.target.closest("#device-popover") || ev.target.closest(".svg-node") || ev.target.closest("#scn-dock")) return;
      closePopover();
    });

    window.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && state.popoverNode) {
        closePopover();
      }
    });

    // 5. Điều khiển Trang 2
    onClick("btn-clear-log", function () {
      state.logs = [];
      ns.addLog(state, "info", "Đã xóa nhật ký hoạt động.");
    });

    onClick("btn-pause-chart", function () {
      state.chartPaused = !state.chartPaused;
      const b = document.getElementById("btn-pause-chart");
      if (b) b.textContent = state.chartPaused ? "Tiếp tục" : "Tạm dừng";
    });

    onClick("btn-expand-charts", function () {
      state.chartsExpanded = !state.chartsExpanded;
      const p2 = document.getElementById("page-2");
      const b = document.getElementById("btn-expand-charts");
      if (p2) p2.classList.toggle("charts-expanded", state.chartsExpanded);
      if (b) b.textContent = state.chartsExpanded ? "Thu gọn biểu đồ" : "Phóng to biểu đồ";
      setTimeout(function () { ns.ViewTrends.render(state); }, 50);
    });

    onClick("btn-export-csv", function () {
      const header = "Thoi_gian;Be_A_cm;Be_B_cm;Xa_L_phut;Hoi_L_phut;Cap_Bom_1;Cap_Bom_2;Van_hoi;Dong_A;Su_kien\n";
      const body = state.sheetRows.map(function (r) {
        return [r.time, r.a, r.b, r.ft102, r.ft101, r.p1, r.p2, r.sv, r.curr, r.ev].join(";");
      }).join("\n");
      const blob = new Blob([header + body], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "tdhqtsx_data.csv";
      a.click();
      URL.revokeObjectURL(url);
      ns.addLog(state, "info", "Đã xuất bảng số liệu ra file CSV.");
    });

    // Both diagnostic groups stay visible on the same page.
    const abnormalFilter = document.getElementById("io-only-abnormal");
    if (abnormalFilter) abnormalFilter.addEventListener("change", renderAll);
    ["io-sensors-tbody", "io-actuators-tbody"].forEach(function (id) {
      const body = document.getElementById(id);
      if (!body) return;
      body.addEventListener("click", function (ev) {
        const btn = ev.target.closest("[data-io-detail]");
        if (!btn) return;
        const tag = btn.getAttribute("data-io-detail");
        state.ioDetailTag = state.ioDetailTag === tag ? null : tag;
        renderAll();
      });
    });

    // 6. Điều khiển Trang 3
    const p3HvSlider = document.getElementById("p3-hv-slider");
    if (p3HvSlider) {
      p3HvSlider.addEventListener("input", function (ev) {
        state.hv101Pct = Number(ev.target.value);
        renderAll();
      });
    }

    document.querySelectorAll(".seg-btn[data-proto]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.connectionPreview = btn.getAttribute("data-proto");
        renderAll();
      });
    });

    onClick("btn-save-conn", function () {
      ns.addLog(state, "info", "Chưa triển khai lưu cấu hình hoặc giao tiếp thiết bị.");
    });
    onClick("btn-ping-esp", function () {
      ns.addLog(state, "info", "Chưa có giao tiếp thiết bị để kiểm tra phản hồi.");
    });

    window.addEventListener("resize", function () {
      clampPopover();
      if (state.activeTab === "page-2") {
        ns.ViewTrends.render(state);
      }
    });
  };

  document.addEventListener("DOMContentLoaded", function () {
    syncThemeUI();
    ns.ViewTwin.init();
    buildScenarioDockDOM();
    applyDockLayout();
    bindDockEvents();
    bindEvents();
    if (ns.CaiDat) ns.CaiDat.init(state, renderAll);
    if (ns.Ban3) ns.Ban3.init(state, renderAll);
    if (ns.Ban4) ns.Ban4.init(state, renderAll);
    if (ns.Ban5) ns.Ban5.init(state, renderAll);
    ns.CanhBao.init(state, renderAll);
    ns.CaiDatThat.init(state, renderAll);
    ns.ESP.init(state, renderAll);
    renderAll();

    setInterval(function () {
      if (state.protocol !== "SIM") return; // js/esp32.js tự đọc và vẽ
      ns.SimEngine.step(state, 0.2);
      ns.pushHistory(state);
      renderAll();
    }, 200);
  });
})(window.TDHQ);
