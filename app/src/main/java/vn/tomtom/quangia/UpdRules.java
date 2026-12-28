package vn.tomtom.quangia;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.URL;
import java.util.Collection;
import java.util.Locale;
import java.util.Set;

/** Quy tắc tin cậy khi cập nhật (không phụ thuộc Android – có test JVM).
 *  Chỉ nhận: đúng kho/tag chính thức, tệp tên đúng "QuanGia.apk", có SHA-256 do GitHub cấp (trường "digest"),
 *  chuyển hướng chỉ trong máy chủ tải của GitHub; sau khi tải: đủ dung lượng, đúng băm, đúng gói/phiên bản,
 *  khóa ký nằm trong danh sách đã duyệt VÀ nối tiếp khóa đang cài (hoặc trùng khóa đang cài). */
public final class UpdRules {
    private UpdRules() {}
    static final String REPO = "trancuong1982/QuanGia";
    static final String ASSET = "QuanGia.apk";
    /** SHA-256 chứng chỉ ký đã duyệt (chữ thường, không dấu ':'). Khóa mới (nếu anh duyệt thay khóa) sẽ thêm vào đây. */
    static final Set<String> APPROVED_SIGNERS = new java.util.HashSet<>(java.util.Arrays.asList(
            "4e9ac6d4f12655f41d1d93b4bda617250bdfaddfc963515025b22509e728c24b",    // khóa cũ (đã lộ) – chỉ còn để nối chuỗi xoay khóa
            "8b26a7477585a8a312cd4c8846f0ead6f07f98b52af9871c455b171bcbae90a9"));  // khóa mới 2.16 (anh Cường tạo 28/12/2026)

    /** Kết quả đọc metadata bản phát hành. ok=false thì err là lý do (không phải "đã mới nhất"). */
    static final class Rel {
        boolean ok; String err = "", ver = "", url = "", sha = "", notes = ""; long size;
    }

    static Rel parse(JSONObject r) {
        Rel x = new Rel();
        try {
            if (r.optBoolean("draft") || r.optBoolean("prerelease")) { x.err = "Bản phát hành chưa chính thức"; return x; }
            String tag = r.optString("tag_name", "");
            if (!tag.matches("v\\d{1,3}(\\.\\d{1,3}){1,3}")) { x.err = "Tên phiên bản không hợp lệ"; return x; }
            JSONArray as = r.optJSONArray("assets");
            JSONObject hit = null; int n = 0;
            if (as != null) for (int i = 0; i < as.length(); i++) {
                JSONObject a = as.getJSONObject(i);
                if (ASSET.equals(a.optString("name"))) { hit = a; n++; }
            }
            if (n != 1) { x.err = "Bản phát hành không có đúng 1 tệp " + ASSET; return x; }
            String url = hit.optString("browser_download_url", "");
            if (!url.equals(expectedUrl(tag))) { x.err = "Link tải không thuộc kho chính thức"; return x; }
            String dg = hit.optString("digest", "").toLowerCase(Locale.US);
            if (!dg.matches("sha256:[0-9a-f]{64}")) { x.err = "Bản phát hành thiếu mã kiểm tra SHA-256 – không cập nhật tự động"; return x; }
            long size = hit.optLong("size", 0);
            if (size < 10_000 || size > 200_000_000) { x.err = "Dung lượng tệp cài bất thường"; return x; }
            x.ver = tag.substring(1); x.url = url; x.sha = dg.substring(7); x.size = size; x.notes = r.optString("body", ""); x.ok = true;
        } catch (Exception e) { x.err = "Dữ liệu bản phát hành không đọc được"; }
        return x;
    }

    static String expectedUrl(String tag) { return "https://github.com/" + REPO + "/releases/download/" + tag + "/" + ASSET; }

    /** Máy chủ được phép theo chuyển hướng khi tải. */
    static boolean hostOk(String url) {
        try {
            URL u = new URL(url);
            String h = u.getHost().toLowerCase(Locale.US);
            return "https".equals(u.getProtocol()) && u.getPort() == -1
                    && (h.equals("github.com") || h.equals("objects.githubusercontent.com") || h.equals("release-assets.githubusercontent.com"));
        } catch (Exception e) { return false; }
    }

    /** Kiểm tệp đã tải. Trả "" nếu đạt, ngược lại lý do. */
    static String verify(String pkg, String wantPkg, long code, long curCode, String verName, String wantVer,
                         long got, long wantSize, String sha, String wantSha,
                         Collection<String> apkSigners, Collection<String> apkHistory, Collection<String> installed) {
        if (got != wantSize) return "Tệp tải về không đủ (" + got + "/" + wantSize + " byte)";
        if (!wantSha.equalsIgnoreCase(sha)) return "Mã kiểm tra SHA-256 không khớp – tệp có thể bị hỏng hoặc bị thay";
        if (!wantPkg.equals(pkg)) return "Tệp tải về không phải Quản Gia";
        if (!wantVer.equals(verName)) return "Phiên bản trong tệp (" + verName + ") khác bản phát hành (" + wantVer + ")";
        if (code <= curCode) return "Bản tải về không mới hơn bản đang cài";
        if (apkSigners == null || apkSigners.size() != 1) return "Không đọc được chữ ký tệp cài";
        String s = apkSigners.iterator().next();
        if (!APPROVED_SIGNERS.contains(s)) return "Chữ ký tệp cài không nằm trong danh sách đã duyệt";
        if (installed == null || installed.isEmpty()) return "Không đọc được chữ ký bản đang cài";
        boolean chain = false;
        for (String i : installed) if (i.equals(s) || (apkHistory != null && apkHistory.contains(i))) chain = true;
        if (!chain) return "Chữ ký tệp cài không nối tiếp bản đang cài";
        return "";
    }
}
