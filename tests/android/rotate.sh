#!/bin/bash
# Kiểm XOAY KHÓA bằng KHÓA THỬ (sinh tạm trong CI, không dùng phát hành) + dữ liệu giả:
#  1) cài Stable 2.15.1 (khóa cũ) + sổ mẫu và ảnh → 2) cài đè bản xoay khóa → dữ liệu/ảnh phải giữ nguyên, app chạy
#  3) thử cài đè một APK chỉ ký bằng khóa cũ (versionCode cao hơn) → Android 9+ phải TỪ CHỐI (khóa cũ hết quyền cập nhật)
# Dùng: rotate.sh <apk 2.15.1> <apk xoay khóa> <apk chỉ khóa cũ, vc cao>
set -u
OLD="$1"; ROT="$2"; EVIL="$3"; PKG=vn.tomtom.quangia; FAIL=0
cd "$(dirname "$0")"
api=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
say() { echo "[API $api] $*"; }
snap() { rm -rf "$1"; mkdir -p "$1/docs"; timeout 60 adb exec-out run-as $PKG cat files/data.json > "$1/data.json"
  for f in $(timeout 30 adb shell run-as $PKG ls files/docs | tr -d '\r'); do timeout 60 adb exec-out run-as $PKG cat "files/docs/$f" > "$1/docs/$f"; done; }
mkdir -p out
adb uninstall $PKG >/dev/null 2>&1
adb install -g "$OLD" >/dev/null || { say "FAIL cài 2.15.1"; exit 1; }
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 8; adb shell am force-stop $PKG
adb push seed /data/local/tmp/qgseed >/dev/null; adb shell chmod -R 755 /data/local/tmp/qgseed
adb shell "run-as $PKG sh -c 'mkdir -p files/docs && cp /data/local/tmp/qgseed/data.json files/data.json && cp /data/local/tmp/qgseed/docs/* files/docs/'"
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 10; adb shell am force-stop $PKG
snap out/r0
say "Chữ ký trước: $(adb shell dumpsys package $PKG | tr -d '\r' | grep -m3 -E 'signatures=|apkSigningVersion|past signatures' | tr '\n' ' ')"
r=$(adb install -r -g "$ROT" 2>&1 | tr '\n' ' '); say "Cài đè bản xoay khóa: $r"
case "$r" in *Success*) ;; *) say "FAIL không cài đè được bản xoay khóa"; exit 1;; esac
adb logcat -c; adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 14
[ -n "$(adb shell pidof $PKG | tr -d '\r')" ] || { say "FAIL app không chạy sau xoay khóa"; adb logcat -d | grep -i -E "FATAL|am_kill.*quangia" | head -5; FAIL=1; }
boot=$(adb logcat -d | grep -o 'QG_BOOT {[^}]*}' | tail -1); say "Mở bản xoay khóa: ${boot:-không thấy QG_BOOT}"
adb shell am force-stop $PKG; snap out/r1
python3 compare.py out/r0 out/r1 || FAIL=1
say "Chữ ký sau: $(adb shell dumpsys package $PKG | tr -d '\r' | grep -m3 -E 'signatures=|apkSigningVersion|past signatures' | tr '\n' ' ')"
e=$(adb install -r -g "$EVIL" 2>&1 | tr '\n' ' '); say "Thử cài đè APK chỉ ký khóa cũ (vc cao hơn): $e"
case "$e" in
  *Success*) if [ "$api" -ge 28 ]; then say "FAIL Android $api vẫn nhận APK chỉ ký khóa cũ"; FAIL=1; else say "GHI CHÚ Android 8.x không hỗ trợ xoay khóa (v3) – khóa cũ vẫn cập nhật được trên máy Android 8"; fi;;
  *) if [ "$api" -ge 28 ]; then say "ĐẠT Android $api từ chối APK chỉ ký khóa cũ"; else say "Android $api từ chối: $e"; fi;;
esac
[ $FAIL = 0 ] && say "ĐẠT: xoay khóa giữ nguyên dữ liệu và ảnh" || say "TRƯỢT"
exit $FAIL
