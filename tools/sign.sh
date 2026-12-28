#!/bin/bash
# Ký APK Quản Gia. KHÔNG có khóa/mật khẩu nào trong kho: khóa lấy từ GitHub Secrets.
#  - Có đủ secrets (khóa mới + khóa cũ):  ký XOAY KHÓA (APK Signature Scheme v3, lineage cũ → mới).
#      Android 9+ nhận khóa mới; Android 8.x vẫn xác minh bằng khóa cũ (v2) – giới hạn của Android 8.
#      Bản đang cài (ký khóa cũ) cài đè được, GIỮ NGUYÊN dữ liệu – không phải gỡ app.
#  - Chưa có secrets: chỉ nhánh rc/* hoặc kiểm thử mới được ký tạm bằng khóa cũ ĐÃ LỘ (lấy từ lịch sử kho) để thử; main bị chặn.
# Dùng: tools/sign.sh <apk vào> <apk ra> <che_do: release|test>
set -euo pipefail
IN="$1"; OUT="$2"; MODE="${3:-release}"
BT=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)
T="${RUNNER_TEMP:-/tmp}/qgsign.$$"; mkdir -p "$T"; trap 'rm -rf "$T"' EXIT
"$BT/zipalign" -f -p 4 "$IN" "$T/a.apk"
if [ -n "${QG_NEW_KS_B64:-}" ] && [ -n "${QG_NEW_KS_PASS:-}" ] && [ -n "${QG_OLD_KS_B64:-}" ] && [ -n "${QG_OLD_KS_PASS:-}" ]; then
  echo "$QG_NEW_KS_B64" | base64 -d > "$T/new.jks"; echo "$QG_OLD_KS_B64" | base64 -d > "$T/old.jks"
  NA="${QG_NEW_ALIAS:-quangia2}"; OA="${QG_OLD_ALIAS:-quangia}"
  # Chuỗi khóa: khóa cũ trao quyền cho khóa mới. Giữ quyền "dữ liệu đã cài" (để cài đè giữ dữ liệu), tắt quyền "quay về khóa cũ"
  # (rollback=false) – Android 9+ không nhận lại APK chỉ ký khóa cũ. (Đã kiểm trên máy ảo bằng khóa thử – xem signing-test.)
  "$BT/apksigner" rotate --out "$T/lineage" \
    --old-signer --ks "$T/old.jks" --ks-key-alias "$OA" --ks-pass env:QG_OLD_KS_PASS --set-installed-data true --set-rollback false \
    --new-signer --ks "$T/new.jks" --ks-key-alias "$NA" --ks-pass env:QG_NEW_KS_PASS
  # --rotation-min-sdk-version 28: khóa mới có hiệu lực từ Android 9 (mặc định của apksigner chỉ từ Android 13)
  "$BT/apksigner" sign --min-sdk-version 26 --rotation-min-sdk-version 28 --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true \
    --ks "$T/old.jks" --ks-key-alias "$OA" --ks-pass env:QG_OLD_KS_PASS \
    --next-signer --ks "$T/new.jks" --ks-key-alias "$NA" --ks-pass env:QG_NEW_KS_PASS \
    --lineage "$T/lineage" --out "$OUT" "$T/a.apk"
  # chặn nhầm khóa: khóa mới phải đúng dấu vân tay anh Cường đã duyệt (thông tin công khai, không phải khóa)
  WANT=8b26a7477585a8a312cd4c8846f0ead6f07f98b52af9871c455b171bcbae90a9
  if [ "${QG_ALLOW_TEST_KEY:-}" != "1" ] && ! "$BT/apksigner" verify --print-certs "$OUT" | grep -qi "certificate SHA-256 digest: $WANT"; then
    echo "Khóa mới trong Secrets KHÔNG khớp dấu vân tay đã duyệt – dừng, không dùng tệp này"; rm -f "$OUT"; exit 1; fi
  echo "KY=xoay-khoa"
elif [ "$MODE" = "test" ]; then
  git rev-parse -q --verify v2.15.1 >/dev/null || git fetch -q --depth=1 origin refs/tags/v2.15.1:refs/tags/v2.15.1
  git show v2.15.1:app/quangia.keystore > "$T/old.jks"     # khóa cũ đã công khai trong lịch sử kho – CHỈ dùng cho bản thử
  QG_P=$(git show v2.15.1:app/build.gradle | sed -n "s/.*storePassword '\(.*\)'.*/\1/p" | head -1)   # mật khẩu cũ: đọc từ lịch sử, không ghi vào kho
  QG_P="$QG_P" "$BT/apksigner" sign --min-sdk-version 26 --v1-signing-enabled false --v2-signing-enabled true --v3-signing-enabled true --ks "$T/old.jks" --ks-key-alias quangia --ks-pass env:QG_P --out "$OUT" "$T/a.apk"
  echo "KY=khoa-cu-da-lo-chi-de-thu"
else
  echo "Chưa có khóa mới trong GitHub Secrets (QG_NEW_KS_B64, QG_NEW_KS_PASS, QG_OLD_KS_B64, QG_OLD_KS_PASS) – KHÔNG ký, KHÔNG phát hành."; exit 1
fi
"$BT/apksigner" verify --verbose --print-certs "$OUT" | grep -E "Verified using|Signer|certificate SHA-256" || true
