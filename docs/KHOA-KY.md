# Quản Gia – Chuyển sang khóa ký mới (xoay khóa, giữ nguyên dữ liệu)

Khóa cũ (`quangia.keystore`) từng nằm công khai trong kho nên coi như **đã lộ**. Xóa khỏi kho **không** làm nó an toàn lại
(lịch sử git vẫn còn). Cách xử lý đúng: **xoay khóa** (APK Signature Scheme v3) – khóa cũ ký một lần để trao quyền cho khóa mới;
từ đó Android 9+ chỉ nhận cập nhật ký bằng khóa mới. Bản đang cài **cài đè được, giữ nguyên dữ liệu, không phải gỡ app**.

Không có khóa hay mật khẩu nào trong kho hoặc trong tài liệu này. Khóa mới do **anh tự tạo trên máy mình** và chỉ đưa vào
GitHub Secrets (mã hóa, không ai đọc lại được, kể cả quy trình build chỉ dùng tạm khi ký).

## 1. Tạo khóa mới (trên PC của anh – một lần)
Cần Java (JDK 17, ví dụ Eclipse Temurin). Mở PowerShell trong một thư mục riêng, KHÔNG nằm trong thư mục kho:
```powershell
keytool -genkeypair -keystore quangia2.jks -alias quangia2 -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Quan Gia, O=Tom Tom, C=VN"
```
Nhập một mật khẩu mạnh (≥ 16 ký tự). Ghi mật khẩu vào nơi an toàn (trình quản lý mật khẩu).

**Sao lưu `quangia2.jks` + mật khẩu ở ≥ 2 nơi ngoại tuyến** (USB cất riêng + ổ khác). Mất khóa mới = không bao giờ cập nhật được app nữa.

Lấy dấu vân tay chứng chỉ (công khai, gửi cho Claude để thêm vào danh sách khóa được duyệt của trình cập nhật):
```powershell
keytool -list -v -keystore quangia2.jks -alias quangia2 | Select-String "SHA256"
```

## 2. Đưa khóa vào GitHub Secrets
Kho QuanGia → Settings → Secrets and variables → Actions → New repository secret. Tạo 5 secret:

| Tên | Giá trị |
|---|---|
| `QG_NEW_KS_B64` | kết quả lệnh: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("quangia2.jks"))` |
| `QG_NEW_KS_PASS` | mật khẩu khóa mới |
| `QG_NEW_ALIAS` | `quangia2` |
| `QG_OLD_KS_B64` | base64 của khóa cũ (tệp `quangia.keystore` lấy từ tag v2.15.1) |
| `QG_OLD_KS_PASS` | mật khẩu khóa cũ (đã công khai trong lịch sử kho) |

Khóa cũ vẫn cần một lần nữa để ký "giấy chuyển quyền" và để Android 8.x (không hỗ trợ v3) tiếp tục xác minh.

## 3. Sau khi có secrets
- Bản build tự ký xoay khóa (`tools/sign.sh`): khóa cũ → khóa mới, khóa cũ bị tắt quyền cập nhật trên Android 9+.
- Nhánh main **từ chối phát hành** nếu chưa có khóa mới.
- Quy trình "Kiểm xoay khóa ký" đã chạy bằng khóa thử trên Android 8/9/14/15: cài đè từ 2.15.1 giữ nguyên sổ + ảnh;
  APK chỉ ký khóa cũ bị Android 9+ từ chối.

## 4. Cập nhật trên điện thoại (không gỡ app)
1. Trong Quản Gia 2.15.1: **Cài đặt → Sao lưu ngay**, chép tệp `.qgb` ra PC/Drive, mở thử "Khôi phục → xem trước" để chắc tệp đọc được (không cần khôi phục thật).
2. Tải `QuanGia.apk` 2.16 từ trang phát hành chính thức và **cài đè** (trình cập nhật trong app 2.15.1 chỉ tin khóa cũ nên sẽ báo
   "chữ ký không nằm trong danh sách đã duyệt" – đây là đúng thiết kế an toàn; chỉ lần này cài tay).
3. Mở app, kiểm số liệu tháng, khách/công nợ, ảnh chứng từ. Từ 2.16 trở đi trình cập nhật trong app nhận khóa mới.

## Giới hạn cần biết
- Android 8.x: không có v3 → máy Android 8 vẫn xác minh bằng khóa cũ; rủi ro khóa lộ còn trên Android 8.
- APK phát hành hiện build kiểu debug (debuggable) – ai có máy + cáp + adb có thể đọc dữ liệu app. Đề xuất chuyển sang bản release ở đợt riêng (cần kiểm cài đè lại).
