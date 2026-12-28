#!/bin/bash
# Đo hiệu năng cùng máy ảo, cùng sổ mẫu giả: bản Stable cũ rồi bản mới cài đè (cùng dữ liệu).
# Khởi động lạnh/ấm (TotalTime của am start -W, 10 lần, lấy trung vị), RAM (PSS sau 15 giây), CPU khi để yên 5 phút.
# Dùng: perf.sh <apk cũ> <apk mới>
set -u
OLD="$1"; NEW="$2"; PKG=vn.tomtom.quangia; ACT=$PKG/.MainActivity
cd "$(dirname "$0")"
med() { sort -n | awk '{a[NR]=$1} END{print (NR%2)?a[(NR+1)/2]:int((a[NR/2]+a[NR/2+1])/2)}'; }
st() { timeout 60 adb shell am start -W -n $ACT 2>/dev/null | tr -d '\r' | awk -F': ' '/TotalTime/{print $2}'; }
measure() {
  local tag="$1" c=() w=()
  for i in 1 2 3; do adb shell am force-stop $PKG; sleep 2; st >/dev/null; sleep 4; done   # khởi động mồi (bỏ, tránh lệch do lần chạy đầu)
  for i in $(seq 1 10); do adb shell am force-stop $PKG; sleep 2; c+=("$(st)"); sleep 4; done
  for i in $(seq 1 10); do adb shell input keyevent KEYCODE_HOME; sleep 2; w+=("$(st)"); sleep 2; done
  adb shell am force-stop $PKG; sleep 2; st >/dev/null; sleep 15
  pss=$(adb shell dumpsys meminfo $PKG | tr -d '\r' | awk '/TOTAL PSS:|TOTAL:/{for(i=1;i<=NF;i++) if($i ~ /^[0-9]+$/){print $i; exit}}')
  pid=$(adb shell pidof $PKG | tr -d '\r'); t0=$(adb shell cat /proc/$pid/stat | awk '{print $14+$15}')
  adb shell input keyevent KEYCODE_HOME; sleep 300
  t1=$(adb shell cat /proc/$pid/stat 2>/dev/null | awk '{print $14+$15}')
  echo "PERF $tag cold_p50_ms=$(printf '%s\n' "${c[@]}" | med) warm_p50_ms=$(printf '%s\n' "${w[@]}" | med) pss_kb=$pss idle5m_cpu_ticks=$(( ${t1:-0} - ${t0:-0} )) cold=[${c[*]}] warm=[${w[*]}]"
}
fresh() {  # cài mới hoàn toàn 1 bản + nạp sổ mẫu giả
  adb uninstall $PKG >/dev/null 2>&1
  adb install -g "$1" >/dev/null || { echo "FAIL cài $1"; exit 1; }
  adb shell am start -W -n $ACT >/dev/null 2>&1; sleep 8; adb shell am force-stop $PKG
  adb shell "run-as $PKG sh -c 'mkdir -p files/docs && cp /data/local/tmp/qgseed/data.json files/data.json && cp /data/local/tmp/qgseed/docs/* files/docs/'"
}
adb push seed /data/local/tmp/qgseed >/dev/null; adb shell chmod -R 755 /data/local/tmp/qgseed
# lượt 1: Stable rồi cài đè RC (đường cập nhật thật); lượt 2: đảo thứ tự, cài mới từng bản – để loại lệch do thứ tự đo
fresh "$OLD"; measure "cu_luot1"
adb install -r -g "$NEW" >/dev/null || { echo "FAIL cài đè bản mới"; exit 1; }
measure "moi_luot1"
fresh "$NEW"; measure "moi_luot2"
fresh "$OLD"; measure "cu_luot2"
for f in "$OLD" "$NEW"; do echo "APK $(basename $f) $(stat -c %s $f) byte"; done
