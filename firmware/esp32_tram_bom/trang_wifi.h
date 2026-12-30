// Trang chọn Wi-Fi, mở ở http://192.168.4.1/wifi. Nằm trong chương trình nên không cần ảnh web LittleFS.
#pragma once
#include <Arduino.h>

const char TRANG_WIFI[] PROGMEM = R"HTML(<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Chọn Wi-Fi cho trạm bơm</title><link rel="icon" href="data:,">
<style>
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;font:17px/1.45 system-ui,sans-serif;color:#111;background:#eef1f4}
main{max-width:460px;margin:0 auto;padding:18px 14px 40px}
h1{font-size:22px;margin:4px 0 2px}p{margin:6px 0}
section{background:#fff;border:1px solid #c9d1d9;border-radius:10px;padding:14px;margin-top:14px}
.dau{display:flex;justify-content:space-between;align-items:center}
button{font:inherit;font-weight:700;min-height:46px;border-radius:8px;border:1px solid #8b98a5;background:#fff;color:#111;padding:0 14px}
button.chinh{background:#0b5cad;border-color:#0b5cad;color:#fff;width:100%}button:disabled{opacity:.5}
#ds button{display:flex;justify-content:space-between;gap:10px;align-items:center;width:100%;margin-top:8px;text-align:left}
#ds .t{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ds .s{font-weight:400;flex:none;font-size:15px}
#ds .chon{border:2px solid #0b5cad;background:#e8f1fb}
label{display:block;font-weight:700;margin-top:12px}
input[type=text],input[type=password]{font:inherit;width:100%;height:46px;padding:0 12px;border:1px solid #8b98a5;border-radius:8px;margin-top:4px}
label.hien{font-weight:400;display:flex;gap:8px;align-items:center;margin:10px 0 12px}label.hien input{width:20px;height:20px}
.ip{display:block;font-size:24px;font-weight:800;color:#0b5cad;margin:6px 0;word-break:break-all}
.loi{color:#b3140c;font-weight:700}
</style></head><body><main>
<h1>Chọn Wi-Fi cho trạm bơm</h1><p id="nay"></p>
<section id="kq" hidden></section>
<section id="chon" hidden>
<div class="dau"><b>Mạng quanh đây</b><button id="quet" type="button">Quét lại</button></div>
<div id="ds"></div><p id="ghi"></p>
<form id="f"><label>Tên Wi-Fi<input id="ten" type="text" maxlength="32" autocapitalize="off" autocorrect="off" spellcheck="false" required></label>
<label>Mật khẩu<input id="mk" type="password" maxlength="63" autocomplete="off"></label>
<label class="hien"><input id="hien" type="checkbox">Hiện mật khẩu</label>
<p class="loi" id="loi" role="alert"></p><button class="chinh" id="noi">Kết nối</button></form>
</section>
<section id="rieng" hidden><b>Không vào mạng nào</b><p>Dùng luôn Wi-Fi của trạm để điều khiển.</p><button id="brieng" type="button">Chỉ dùng Wi-Fi của trạm</button></section>
<section><a href="/">Mở trang điều khiển</a></section>
</main><script>
var $=function(i){return document.getElementById(i)},dang=null,hong=0,nen="";
function hienMang(l,quet){var k=JSON.stringify(l)+quet;if(k===nen)return;nen=k;var d=$("ds"),co={};d.textContent="";
 l.sort(function(a,b){return b.song-a.song}).forEach(function(m){if(!m.ten||co[m.ten])return;co[m.ten]=1;
  var b=document.createElement("button"),t=document.createElement("span"),s=document.createElement("span");b.type="button";t.className="t";s.className="s";
  t.textContent=m.ten;s.textContent=m.khoa===2?"không dùng được":(m.song>-60?"mạnh":m.song>-75?"vừa":"yếu")+(m.khoa?"":", không mật khẩu");
  b.disabled=m.khoa===2;b.onclick=function(){$("ten").value=m.ten;[].forEach.call(d.children,function(x){x.className=""});b.className="chon";$("mk").focus()};
  b.append(t,s);d.append(b)});
 $("ghi").textContent=quet?"Đang quét…":d.children.length?"Chỉ hiện mạng 2,4 GHz.":"Chưa thấy mạng nào. Bấm Quét lại.";}
function ve(x){var h=x.hienTai;$("chon").hidden=$("rieng").hidden=!x.duocDoi;
 $("nay").textContent=!x.duocDoi?"Đang ở Wi-Fi "+h.ten+", IP "+h.ip+". Muốn đổi: giữ nút BOOT trên ESP32 5 giây.":h.kieu===3?"Đang ở Wi-Fi "+h.ten+".":"";
 hienMang(x.quet,x.dangQuet);$("noi").disabled=x.dangThu;$("noi").textContent=x.dangThu?"Đang kết nối…":"Kết nối";
 $("loi").textContent=x.dangThu?"":x.loi;
 if(h.kieu===3&&x.duocDoi){var q=$("kq");q.hidden=false;q.textContent="";var a=document.createElement("b"),b=document.createElement("span"),c=document.createElement("p");
  a.textContent="Trạm đã vào Wi-Fi "+h.ten;b.className="ip";b.textContent="http://"+h.ip;c.textContent="Nối điện thoại vào Wi-Fi "+h.ten+" rồi mở địa chỉ trên, hoặc http://trambom.local";q.append(a,b,c);dang=null}
 else if(!dang)$("kq").hidden=true;}
function doc(q){return fetch("/api/wifi"+(q||""),{cache:"no-store"}).then(function(r){return r.json()}).then(function(x){hong=0;ve(x)}).catch(function(){
 if(dang&&++hong>=4){$("kq").hidden=false;$("kq").textContent="Điện thoại vừa rời Wi-Fi của trạm. Nối điện thoại vào Wi-Fi "+dang+" rồi mở http://trambom.local. Không mở được thì nối lại Wi-Fi của trạm, trang này sẽ báo kết quả."}})}
function gui(b){return fetch("/api/wifi",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:b})}
$("quet").onclick=function(){doc("?quet=1")};
$("hien").onchange=function(){$("mk").type=this.checked?"text":"password"};
$("f").onsubmit=function(e){e.preventDefault();var t=$("ten").value,m=$("mk").value;
 if(m&&m.length<8){$("loi").textContent="Mật khẩu phải từ 8 ký tự.";return}
 $("noi").disabled=true;$("noi").textContent="Đang kết nối…";$("loi").textContent="";dang=t;hong=0;
 gui("ten="+encodeURIComponent(t)+"&mk="+encodeURIComponent(m)).then(function(r){if(!r.ok){dang=null;$("loi").textContent="Tên hoặc mật khẩu không hợp lệ."}}).catch(function(){})};
$("brieng").onclick=function(){gui("rieng=1").then(function(r){if(r.ok)location.href="/"})};
(function lap(){doc().then(function(){setTimeout(lap,1500)})})();
</script></body></html>)HTML";
