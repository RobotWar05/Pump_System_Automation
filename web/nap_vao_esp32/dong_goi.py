# Gộp + nén web thành 3 file .gz rồi tạo ảnh LittleFS (nạp vào 0x290000, size 0x160000).
# Chạy tại thư mục gốc: python3 web/nap_vao_esp32/dong_goi.py web <đường dẫn esbuild> web/nap_vao_esp32 (cần pip littlefs-python, npm esbuild)
import re,subprocess,gzip,os,shutil,sys,hashlib
from littlefs import LittleFS
W,ESB,OUT=sys.argv[1:4]
h=open(W+'/index.html',encoding='utf-8').read()
css=re.findall(r'<link rel="stylesheet" href="([^"]+)" />',h); js=re.findall(r'<script src="([^"]+)"></script>',h)
def mini(fs,l):
    t='\n'.join(open(f'{W}/{f}',encoding='utf-8').read() for f in fs)
    return subprocess.run([ESB,'--minify','--charset=utf8','--loader='+l],input=t.encode(),capture_output=True,check=True).stdout
C,J=mini(css,'css'),mini(js,'js')
h=re.sub(r'\s*<link rel="stylesheet" href="[^"]+" />','',h); h=re.sub(r'\s*<script src="[^"]+"></script>','',h)
h=h.replace('</title>','</title>\n<link rel="icon" href="data:,">\n<link rel="stylesheet" href="app.css">',1).replace('</body>','<script src="app.js"></script>\n</body>')
h=re.sub(r'<!--.*?-->','',h,flags=re.S); h=re.sub(r'\n\s*','\n',h)
D=OUT+'/data'; shutil.rmtree(D,ignore_errors=True); os.makedirs(D)
fs=LittleFS(block_size=4096,block_count=0x160000//4096,name_max=64,disk_version=0x00020000)
for n,b in (('index.htm',h.encode()),('index.html',h.encode()),('app.css',C),('app.js',J)):
    z=gzip.compress(b,9,mtime=0); open(f'{D}/{n}.gz','wb').write(z)
    with fs.open(n+'.gz','wb') as f: f.write(z)
    print(n,len(b),'->',len(z))
img=bytes(fs.context.buffer); assert len(img)==0x160000
open(OUT+'/littlefs_web_test13.bin','wb').write(img); print('img',len(img),hashlib.sha256(img).hexdigest())
f2=LittleFS(block_size=4096,block_count=0,mount=False); f2.context.buffer=bytearray(img); f2.mount(); print(f2.listdir('/'),f2.fs_stat() if hasattr(f2,'fs_stat') else '')
