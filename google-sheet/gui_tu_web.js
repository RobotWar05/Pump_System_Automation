(() => {
  const LINK = 'DÁN_LINK_EXEC_VÀO_ĐÂY', GIAY = 10;
  let cho = [], ban = false;
  clearInterval(window.guiSheet);
  window.guiSheet = setInterval(async () => {
    if (ban) return;
    ban = true;
    try {
      const s = await (await fetch('/api/trang_thai')).json();
      cho.push({ t: Date.now(), s });
      cho = cho.slice(-500);
      const n = cho.length;
      const r = await fetch(LINK, { method: 'POST', body: JSON.stringify(cho) });
      if (await r.text() !== 'ok') throw 'link chưa đúng';
      cho = cho.slice(n);
      console.log('Đã ghi', n, 'dòng');
    } catch (e) { console.warn('Chưa ghi được, sẽ gửi lại:', e); }
    ban = false;
  }, GIAY * 1000);
})();
