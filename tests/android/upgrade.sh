#!/bin/bash
# Kiểm cài đè trên máy ảo Android (GitHub Actions). DỮ LIỆU GIẢ trong tests/android/seed – không dùng dữ liệu thật.
# Dùng: upgrade.sh <thư mục apk cũ> <apk mới>. Mỗi chuỗi: cài bản cũ → nạp sổ mẫu + ảnh → mở app → (cài các bản giữa) → cài đè bản mới → so dữ liệu & mã băm ảnh.
set -u
OLD="$1"; NEW="$2"; PKG=vn.tomtom.quangia; FAIL=0
cd "$(dirname "$0")"
api=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
say() { echo "[API $api] $*"; }
step() { echo "  · $(date +%T) $*"; }
A() { timeout 120 adb "$@"; local r=$?; [ $r = 124 ] && { echo "  !! adb $* quá 120s"; adb logcat -d -t 80 | tail -80; }; return $r; }
runas() { A shell "run-as $PKG sh -c '$1'"; }
launch() { step "mở app"; A shell am start -n $PKG/.MainActivity >/dev/null 2>&1; sleep "${1:-10}"; }
stop() { A shell am force-stop $PKG; sleep 1; }
snap() { step "chụp dữ liệu $1"; rm -rf "$1"; mkdir -p "$1/docs"; A exec-out run-as $PKG cat files/data.json > "$1/data.json"
  for f in $(A shell run-as $PKG ls files/docs 2>/dev/null | tr -d '\r'); do A exec-out run-as $PKG cat "files/docs/$f" > "$1/docs/$f"; done; }
chain() {  # $1 tên chuỗi, $2.. các apk cũ theo thứ tự
  local name="$1"; shift
  say "=== Chuỗi $name ==="
  A uninstall $PKG >/dev/null 2>&1
  step "cài $(basename $1)"; A install -g "$1" >/dev/null || { say "FAIL không cài được $1"; FAIL=1; return; }
  launch 8; stop
  step "nạp sổ mẫu"; A push seed /data/local/tmp/qgseed >/dev/null; adb shell chmod -R 755 /data/local/tmp/qgseed
  runas "mkdir -p files/docs && cp /data/local/tmp/qgseed/data.json files/data.json && cp /data/local/tmp/qgseed/docs/* files/docs/ && rm -f files/data.prev.json"
  adb logcat -c; launch 10
  [ -z "$(adb shell pidof $PKG | tr -d '\r')" ] && { step "chưa thấy tiến trình – mở lại 1 lần"; launch 12; }
  if [ -z "$(adb shell pidof $PKG | tr -d '\r')" ] || adb logcat -d | grep -q "FATAL EXCEPTION"; then say "FAIL bản cũ không mở được trên máy ảo này (môi trường) – không kiểm được"; adb logcat -d | grep -i -E "FATAL|quangia|am_proc_died|am_kill|ANR" | tail -25; FAIL=1; return; fi
  stop
  if [ "$name" = "2.15.1-moi" ]; then
    wv=$(adb shell dumpsys package com.google.android.webview 2>/dev/null | tr -d '\r' | awk -F= '/versionName/{print $2; exit}')
    [ -z "$wv" ] && wv=$(adb shell dumpsys package com.android.webview 2>/dev/null | tr -d '\r' | awk -F= '/versionName/{print $2; exit}')
    say "WebView của máy ảo: ${wv:-không rõ}"
    launch 10; shot stable_light; stop
  fi
  snap "out/$name-0"; shift
  for mid in "$@"; do step "cài đè $(basename $mid)"; A install -r -g "$mid" >/dev/null || { say "FAIL cài đè $mid"; FAIL=1; return; }; launch 10; stop; done
  adb logcat -c
  step "cài đè bản mới"; A install -r -g "$NEW" >/dev/null || { say "FAIL cài đè bản mới (chữ ký/phiên bản?)"; FAIL=1; return; }
  launch 14
  if [ -z "$(adb shell pidof $PKG | tr -d '\r')" ]; then say "FAIL app không chạy sau khi cài đè"; adb logcat -d -b main,system,events | grep -i -E "quangia|am_proc_died|am_kill|lowmem|lmkd|Process .* has died|Killing" | tail -40; FAIL=1; fi
  if adb logcat -d | grep -q "FATAL EXCEPTION"; then say "FAIL có lỗi FATAL"; adb logcat -d | grep -A15 "FATAL EXCEPTION" | head -30; FAIL=1; fi
  boot=$(adb logcat -d | grep -o 'QG_BOOT {[^}]*}' | tail -1); say "Mở bản mới: ${boot:-'(không thấy dòng QG_BOOT trong logcat)'}"
  case "$boot" in *'"state":""'*) ;; *) say "FAIL sổ không mở bình thường sau cài đè"; FAIL=1;; esac
  adb logcat -d -b all > "out/$name-logcat.txt" 2>/dev/null
  if [ "$name" = "2.15.1-moi" ]; then
    shot home_light
    if [ "$api" -ge 29 ]; then adb shell cmd uimode night yes >/dev/null 2>&1; stop; launch 10; shot home_dark; adb shell cmd uimode night no >/dev/null 2>&1; fi
  fi
  stop; snap "out/$name-1"
  python3 compare.py "out/$name-0" "out/$name-1" || FAIL=1
  adb exec-out run-as $PKG ls files | tr -d '\r' | tr '\n' ' '; echo
}
shot() {  # ảnh màn hình thật (WebView của máy ảo) – in ra log dạng base64 PNG để đối chiếu sáng/tối
  A exec-out screencap -p > "out/$1.png" 2>/dev/null || return
  echo "SHOT $api $1 BEGIN"; base64 -w0 "out/$1.png"; echo; echo "SHOT $api $1 END"
}
mkdir -p out
chain "2.15.1-moi" "$OLD/v2.15.1.apk"
[ -f "$OLD/v2.16.apk" ] && chain "2.16-moi" "$OLD/v2.16.apk"
[ -f "$OLD/v2.15.apk" ] && chain "2.15-moi" "$OLD/v2.15.apk"
[ $FAIL = 0 ] && say "ĐẠT: dữ liệu và ảnh giữ nguyên qua cài đè" || say "TRƯỢT"
exit $FAIL
