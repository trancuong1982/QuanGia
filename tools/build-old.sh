#!/bin/bash
# Dựng lại APK Stable 2.15.1 từ đúng tag v2.15.1 (mã + khóa cũ trong tag) để kiểm cài đè – bản phát hành v2.15.1 trên GitHub đã bị gỡ.
# Dùng: tools/build-old.sh <thư mục ra>
set -euo pipefail
OUT="$1"; mkdir -p "$OUT"
git rev-parse -q --verify v2.15.1 >/dev/null || git fetch -q --depth=1 origin refs/tags/v2.15.1:refs/tags/v2.15.1
rm -rf /tmp/qg-old && git worktree add -f /tmp/qg-old v2.15.1 >/dev/null 2>&1 || git worktree add -f /tmp/qg-old v2.15.1
(cd /tmp/qg-old && gradle assembleDebug --no-daemon -q)
cp /tmp/qg-old/app/build/outputs/apk/debug/app-debug.apk "$OUT/v2.15.1.apk"
curl -fsSL -o "$OUT/v2.16.apk" "https://github.com/trancuong1982/QuanGia/releases/download/v2.16/QuanGia.apk" || echo "không tải được v2.16"
curl -fsSL -o "$OUT/v2.15.apk" "https://github.com/trancuong1982/QuanGia/releases/download/v2.15/QuanGia.apk" || echo "không tải được v2.15"
ls -la "$OUT"
