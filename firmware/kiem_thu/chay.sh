#!/bin/sh
# Chạy cả 4 bài kiểm thử trên máy tính, chỉ cần g++. Không cần bo mạch.
set -e
cd "$(dirname "$0")"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
F=../esp32_tram_bom
g++ -std=c++17 kiem_thu.cpp $F/logic_tram_bom.cpp -o "$T/logic" && "$T/logic"
g++ -std=c++17 -Igia_lap kiem_thu_wifi.cpp -o "$T/wifi" && "$T/wifi"
g++ -std=c++17 -Igia_lap kiem_thu_chinh.cpp -o "$T/chinh" && "$T/chinh"
g++ -std=c++17 -O2 -I$F kiem_thu_ngau_nhien.cpp $F/logic_tram_bom.cpp -o "$T/ngau_nhien" && "$T/ngau_nhien"
