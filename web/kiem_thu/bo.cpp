// Bo giả lập: lõi logic thật của firmware 30/12 + JSON giống webTrangThai, thêm mô hình nước đơn giản.
#include "logic_tram_bom.h"
#include "cai_dat.h"
#include <cstdio>
#include <string>
#include <cstring>
#include <chrono>
#include <fstream>
#include <sstream>
#include <map>
#include <poll.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
using namespace tram; using std::string;
TramBom t; DauVao v; DauRa r; float A=16,B=8; bool jsnA=true,jsnB=true,cu=false,nano=true; int nhanh=1; bool day=true; int wifi=1; unsigned lanWeb=0; caidat::CaiDat cd; caidat::KhoangCach kc[2]; float Ht[2]={50,50}; float dongThem=0; bool nuoc=true;
static string f(float x,int n){char b[32];snprintf(b,32,"%.*f",n,x);return b;}
static string b(bool x){return x?"true":"false";}
static int bom(int i){return (t.daChon(i)?1:0)|(t.biKhoa(i)?2:0)|(t.bomChinh()==i?4:0);}
string js(){string s="{\"cheDo\":\"";s+=t.cheDo()==CheDo::Auto?"auto":"manual";s+="\",\"chay\":"+b(t.dangChay());
 s+=",\"quyen\":\""+string(t.quyen()==Quyen::TaiCho?"tai_cho":"tu_xa")+"\",\"mucA\":"+f(t.mucALoc(),1)+",\"mucB\":"+f(v.mucB,1);
 s+=",\"luuLuongVao\":"+f(v.luuLuongVao,2)+",\"luuLuongRa\":"+f(v.luuLuongRa,2)+",\"dong\":["+f(v.dong[0],2)+","+f(v.dong[1],2)+","+f(v.dongTong,2)+"]";
 s+=",\"pwm\":["+std::to_string(r.pwm[0])+","+std::to_string(r.pwm[1])+"],\"bom\":["+std::to_string(bom(0))+","+std::to_string(bom(1))+"]";
 s+=",\"van\":"+b(r.van)+",\"coi\":"+b(r.coi)+",\"suCo\":[";bool d=true;
 for(int i=0;i<SO_SU_CO;i++){if(!t.suCo((SuCo)i)&&!t.chuaXacNhan((SuCo)i))continue;s+=d?"":",";s+="{\"ten\":\""+string(TramBom::tenSuCo((SuCo)i))+"\",\"muc\":"+std::to_string((int)TramBom::mucCua((SuCo)i))+",\"dang\":"+b(t.suCo((SuCo)i))+",\"chan\":"+b(t.dangChan((SuCo)i))+",\"chuaXacNhan\":"+b(t.chuaXacNhan((SuCo)i))+"}";d=false;}
 s+="],\"thongBao\":\""+string(r.thongBao)+"\"";
 if(!cu)s+=",\"mucAOk\":"+b(v.mucAHopLe)+",\"mucBOk\":"+b(v.mucBHopLe)+",\"phao\":["+std::to_string(v.phaoThapA)+","+std::to_string(v.phaoCaoA)+","+std::to_string(v.phaoDayB)+"],\"hs\":"+b(v.dungKhan)+",\"nano\":"+b(v.nanoKetNoi)+",\"coiTay\":"+b(t.coiTay())+",\"coDay\":"+b(t.coDay())+",\"wifi\":{\"kieu\":"+std::to_string(wifi)+",\"ten\":\""+(wifi==3?"Nha <b>A&1":"TramBom-Nhom06")+"\",\"ip\":\""+(wifi==3?"192.168.1.57":"192.168.4.1")+"\"}"+",\"ms\":"+std::to_string(v.ms)+",\"phienBan\":\"3012f\"";
 return s+"}";}
void buoc(){v.ms+=100;v.mucAHopLe=jsnA;v.mucBHopLe=jsnB;for(int i=0;i<2;i++){float d=Ht[i]-(i?B:A);kc[i].nap(i?jsnB:jsnA,d);}
 if(jsnA)v.mucA=cd.cao[0]-(Ht[0]-A);if(jsnB)v.mucB=cd.cao[1]-(Ht[1]-B);v.phaoThapA=(A<=5)!=bool(cd.phaoDao&1);v.phaoCaoA=(A>=20)!=bool(cd.phaoDao&2);v.phaoDayB=(B>=20)!=bool(cd.phaoDao&4);v.coNano=day;v.nanoKetNoi=day&&nano;v.webKetNoi=v.ms-lanWeb<5000;
 float q=0;for(int i=0;i<2;i++){v.dong[i]=r.pwm[i]?0.3f+r.pwm[i]/400.f:0;q+=r.pwm[i]/255.f*2;}
 if(!nuoc)q=0;v.dongTong=v.dong[0]+v.dong[1]+0.1f;if(v.dongTong>1.4f)v.dongTong=1.4f;v.dongTong+=dongThem;v.luuLuongRa=q;v.luuLuongVao=r.van&&B>0.5?0.9f:0;
 float dA=(v.luuLuongVao-q)/60*0.1f/0.5f;A+=dA;B-=dA;if(A<0)A=0;t.capNhat(v,r);v.bang=Lenh();v.web=Lenh();}
string jcd(const caidat::CaiDat&c){string s="{\"caoA\":"+f(c.cao[0],1)+",\"caoB\":"+f(c.cao[1],1)+",\"phaoDao\":"+std::to_string(c.phaoDao);for(auto&m:caidat::DS)s+=",\""+string(m.khoa)+"\":"+f(c.*m.o,2);return s+"}";}
string xem(){string s="{\"dang\":"+jcd(cd)+",\"goc\":"+jcd(caidat::CaiDat())+",\"khoang\":{";for(auto&m:caidat::DS)s+="\""+string(m.khoa)+"\":["+f(m.nho,1)+","+f(m.lon,1)+"],";s+="\"cao\":[20,150]},\"vungMu\":20,\"do\":[";
 for(int i=0;i<2;i++){float d=0;bool on=kc[i].onDinh(d);s+=string(i?",":"")+"{\"cm\":"+(d>0?f(d,1):string("null"))+",\"on\":"+b(on)+"}";}return s+"]}";}
string sua(std::map<string,string>&g){if(t.dangChay()||r.pwm[0]||r.pwm[1])return "Dừng bơm rồi mới lưu được.";caidat::CaiDat c=cd;auto n=[](const string&x){char*e;float v=strtof(x.c_str(),&e);return x.size()&&!*e?v:NAN;};
 for(auto&m:caidat::DS)if(g.count(m.khoa))c.*m.o=n(g[m.khoa]);if(g.count("caoA"))c.cao[0]=n(g["caoA"]);if(g.count("caoB"))c.cao[1]=n(g["caoB"]);if(g.count("phaoDao"))c.phaoDao=atoi(g["phaoDao"].c_str())&7;
 if(g.count("can")){int i=g["can"]=="b";float d;if(!kc[i].onDinh(d))return "Siêu âm đang mất sóng hoặc số nhảy, chưa đặt được.";c.cao[i]=d;}
 const char*l=caidat::kiem(c);if(l)return l;cd=c;t.datThamSo(caidat::thamSo(cd));return "";}
int main(int c,char**a){string goc=a[1];int s=socket(AF_INET,SOCK_STREAM,0),o=1;setsockopt(s,SOL_SOCKET,SO_REUSEADDR,&o,4);sockaddr_in d{};d.sin_family=AF_INET;d.sin_port=htons(atoi(a[2]));d.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
 if(bind(s,(sockaddr*)&d,sizeof d)){perror("bind");return 1;}listen(s,32);auto t0=std::chrono::steady_clock::now();long n=0;
 for(;;){pollfd p{s,POLLIN,0};poll(&p,1,20);long can=std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::steady_clock::now()-t0).count()/100;while(n<can){n++;for(int i=0;i<nhanh;i++)buoc();}
  if(!(p.revents&POLLIN))continue;int k=accept(s,0,0);char h[4096]={0};pollfd q{k,POLLIN,0};if(poll(&q,1,100)<=0){close(k);continue;}read(k,h,4095);string L=h;string m=L.substr(0,L.find(' ')),u=L.substr(m.size()+1);u=u.substr(0,u.find(' '));
  string qs;size_t i=u.find('?');if(i!=string::npos){qs=u.substr(i+1);u=u.substr(0,i);}std::map<string,string>g;std::stringstream ss(qs);string kv;while(getline(ss,kv,'&')){size_t e=kv.find('=');g[kv.substr(0,e)]=kv.substr(e+1);}
  string ct="application/json",body,x;int st=200;
  if(u=="/api/trang_thai"){lanWeb=v.ms;body=js();}
  else if(u=="/api/lenh"&&m=="POST"){Lenh&l=v.web;string w=g["l"];printf("LENH %s\n",qs.c_str());fflush(stdout);l.start|=w=="start";l.dung|=w=="dung";l.doiCheDo|=w=="che_do";l.chonBom[0]|=w=="chon1";l.chonBom[1]|=w=="chon2";if(w=="bom1_chay"||w=="bom1_dung")l.datBom[0]=w=="bom1_chay";if(w=="bom2_chay"||w=="bom2_dung")l.datBom[1]=w=="bom2_chay";if(w=="van_mo"||w=="van_dong")l.datVan=w=="van_mo";if(w=="coi_keu"||w=="coi_tat")l.datCoi=w=="coi_keu";l.xacNhan|=w=="xac_nhan";l.doiQuyen|=w=="doi_quyen";if(g.count("toc1"))l.tocDo[0]=atoi(g["toc1"].c_str());if(g.count("toc2"))l.tocDo[1]=atoi(g["toc2"].c_str());body="ok";}
  else if(u=="/api/cai_dat"&&!cu){lanWeb=v.ms;if(m=="POST"){printf("CAI %s\n",qs.c_str());fflush(stdout);body=sua(g);ct="text/plain; charset=utf-8";if(body.size())st=400;}else body=xem();}
  else if(u=="/gia"){if(g.count("HA"))Ht[0]=atof(g["HA"].c_str());if(g.count("HB"))Ht[1]=atof(g["HB"].c_str());if(g.count("dong"))dongThem=atof(g["dong"].c_str());if(g.count("nuoc"))nuoc=g["nuoc"]=="1";if(g.count("A"))A=atof(g["A"].c_str());if(g.count("B"))B=atof(g["B"].c_str());if(g.count("jsnA"))jsnA=g["jsnA"]=="1";if(g.count("jsnB"))jsnB=g["jsnB"]=="1";if(g.count("nano"))nano=g["nano"]=="1";if(g.count("hs"))v.dungKhan=g["hs"]=="1";if(g.count("day"))day=g["day"]=="1";if(g.count("wifi"))wifi=atoi(g["wifi"].c_str());if(g.count("cu"))cu=g["cu"]=="1";if(g.count("nhanh"))nhanh=atoi(g["nhanh"].c_str());body="ok";}
  else{if(u=="/")u=access((goc+"/index.htm.gz").c_str(),0)==0?"/index.htm":"/index.html";std::ifstream fi(goc+u,std::ios::binary);if(!fi){fi.open(goc+u+".gz",std::ios::binary);if(fi)x="Content-Encoding: gzip\r\n";}if(!fi)st=404;std::stringstream z;z<<fi.rdbuf();body=z.str();ct=u.find(".js")!=string::npos?"application/javascript":u.find(".css")!=string::npos?"text/css":"text/html";}
  string R="HTTP/1.1 "+std::to_string(st)+" X\r\nContent-Type: "+ct+"\r\n"+x+"Connection: close\r\nContent-Length: "+std::to_string(body.size())+"\r\n\r\n"+body;send(k,R.data(),R.size(),MSG_NOSIGNAL);close(k);}}
