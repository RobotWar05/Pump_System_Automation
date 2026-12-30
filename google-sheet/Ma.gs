// TRẠM BƠM NHÓM 06: nhận số liệu từ web ESP32, ghi vào Google Sheet
const TEN_SHEET = 'Số liệu';
const COT = ['Thời gian', 'Chế độ', 'Hệ thống', 'Mức bể A (cm)', 'Mức bể B (cm)',
  'FT-101 vào (L/phút)', 'FT-102 ra (L/phút)', 'Bơm 1 (%)', 'Bơm 2 (%)',
  'Dòng bơm 1 (A)', 'Dòng bơm 2 (A)', 'Dòng tổng (A)', 'Van hồi', 'Sự cố'];

// Chạy hàm này MỘT LẦN: tạo bảng, tô màu, ghi 1 dòng thử
function caiDat() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
  const sh = ss.getSheetByName(TEN_SHEET) || ss.insertSheet(TEN_SHEET);
  const n = COT.length, dong = sh.getMaxRows() - 1;
  sh.getRange(1, 1, 1, n).setValues([COT]).setBackground('#1F4E78').setFontColor('#FFFFFF')
    .setFontWeight('bold').setWrap(true).setHorizontalAlignment('center').setVerticalAlignment('middle');
  sh.setFrozenRows(1);
  sh.getRange(2, 1, dong, n).setHorizontalAlignment('center');
  sh.getRange(2, 1, dong, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
  sh.getRange(2, 4, dong, 4).setNumberFormat('0.0');
  sh.getRange(2, 10, dong, 3).setNumberFormat('0.00');
  sh.setColumnWidth(1, 150).setColumnWidths(2, n - 2, 85).setColumnWidth(n, 260);

  // Màu: đỏ = có sự cố, xanh lá = đang chạy, vàng = van mở
  const mau = (cot, ct, nen, chu) => SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(ct).setBackground(nen).setFontColor(chu)
    .setRanges([sh.getRange(2, cot, dong, 1)]).build();
  sh.setConditionalFormatRules([
    mau(n, '=LEN($N2)>0', '#F8CBAD', '#9C0006'),
    mau(3, '=$C2="Chạy"', '#C6EFCE', '#006100'),
    mau(13, '=$M2="Mở"', '#FFEB9C', '#7F6000')
  ]);
  ghi([{ t: Date.now(), s: { cheDo: 'manual', suCo: [{ ten: 'DÒNG THỬ, xóa được', dang: true }] } }]);
}

// Web ESP32 gửi số liệu vào đây
function doPost(e) {
  const khoa = LockService.getScriptLock();
  khoa.waitLock(20000);
  try {
    ghi(JSON.parse(e.postData.contents));
    return ContentService.createTextOutput('ok');
  } finally {
    khoa.releaseLock();
  }
}

// Mở link bằng trình duyệt để kiểm tra
function doGet() {
  return ContentService.createTextOutput('Trạm bơm: link chạy tốt');
}

function ghi(ds) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TEN_SHEET);
  const so = v => typeof v === 'number' ? v : '';
  const pt = v => typeof v === 'number' ? Math.round(v / 2.55) : '';
  const bang = ds.map(({ t, s }) => {
    const i = s.dong || [], p = s.pwm || [];
    return [new Date(t), s.cheDo === 'auto' ? 'AUTO' : 'MANUAL', s.chay || p[0] || p[1] ? 'Chạy' : 'Dừng',
      s.mucAOk ? so(s.mucA) : '', s.mucBOk ? so(s.mucB) : '',   // cảm biến lỗi thì để trống
      so(s.luuLuongVao), so(s.luuLuongRa), pt(p[0]), pt(p[1]),
      so(i[0]), so(i[1]), so(i[2]), s.van ? 'Mở' : 'Đóng',
      (s.suCo || []).filter(x => x.dang !== false).map(x => String(x.ten).replace(/^[=+\-@]+/, '')).join(', ')];
  });
  if (!bang.length) return;
  const dau = sh.getLastRow() + 1, thieu = dau + bang.length - 1 - sh.getMaxRows();
  if (thieu > 0) sh.insertRowsAfter(sh.getMaxRows(), thieu + 1000);   // hết dòng thì tự thêm
  sh.getRange(dau, 1, bang.length, COT.length).setValues(bang);
}
