package vn.tomtom.quangia;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Cập nhật app từ trang phát hành GitHub (kho công khai, không cần đăng nhập, không gửi dữ liệu người dùng).
 *  - Kiểm tra: GET api.github.com/repos/.../releases/latest → so phiên bản với bản đang cài.
 *  - Tải: chỉ chấp nhận link HTTPS thuộc github.com / *.githubusercontent.com; kiểm tra gói đúng tên & bản mới hơn.
 *  - Cài: mở trình cài của Android (người dùng bấm "Cài đặt"); Android tự kiểm tra chữ ký trùng bản đang cài. */
public final class Updater {
    private Updater() {}
    static final String API = "https://api.github.com/repos/trancuong1982/QuanGia/releases/latest";
    static final String CH = "app_update";
    static final int NOTI_ID = 7401;
    static final long DAY = 20 * 3600_000L;

    static volatile int progress = -1;      // -1 chưa tải · 0..100 đang tải · 101 xong · -2 lỗi
    static volatile String error = "";

    static SharedPreferences sp(Context c) { return Store.prefs(c); }

    static String curName(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
    }
    static long curCode(Context c) {
        try {
            PackageInfo pi = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
        } catch (Exception e) { return 0; }
    }

    /** So sánh "3.10" > "3.9". */
    static int cmp(String a, String b) {
        String[] x = a.replaceAll("[^0-9.]", "").split("\\."), y = b.replaceAll("[^0-9.]", "").split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0, q = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    static boolean trusted(String url) {
        try {
            URL u = new URL(url);
            String h = u.getHost().toLowerCase(java.util.Locale.US);
            return "https".equals(u.getProtocol()) && (h.equals("github.com") || h.endsWith(".githubusercontent.com"));
        } catch (Exception e) { return false; }
    }

    /** Kiểm tra (chạy nền). Trả JSON trạng thái. */
    static synchronized String check(Context c) {
        try {
            JSONObject r = new JSONObject(httpGet(API));
            String tag = r.optString("tag_name", "").replaceFirst("^v", "");
            String notes = r.optString("body", "");
            String url = "";
            JSONArray as = r.optJSONArray("assets");
            if (as != null) for (int i = 0; i < as.length(); i++) {
                JSONObject a = as.getJSONObject(i);
                if (a.optString("name").endsWith(".apk")) { url = a.optString("browser_download_url"); break; }
            }
            sp(c).edit().putString("upd_ver", tag).putString("upd_notes", notes).putString("upd_url", url)
                    .putLong("upd_ts", System.currentTimeMillis()).putString("upd_err", "").apply();
        } catch (Exception e) {
            sp(c).edit().putString("upd_err", "Không kiểm tra được (kiểm tra kết nối mạng)").apply();
        }
        return info(c);
    }

    static boolean available(Context c) {
        String v = sp(c).getString("upd_ver", "");
        return !v.isEmpty() && cmp(v, curName(c)) > 0 && trusted(sp(c).getString("upd_url", ""));
    }

    static String info(Context c) {
        try {
            return new JSONObject().put("cur", curName(c)).put("code", curCode(c)).put("latest", sp(c).getString("upd_ver", ""))
                    .put("notes", cleanNotes(sp(c).getString("upd_notes", ""))).put("available", available(c))
                    .put("ts", sp(c).getLong("upd_ts", 0)).put("err", sp(c).getString("upd_err", "")).toString();
        } catch (Exception e) { return "{}"; }
    }

    static String cleanNotes(String s) {
        StringBuilder b = new StringBuilder();
        for (String l : s.split("\\r?\\n")) {
            String t = l.trim();
            if (t.isEmpty() || t.startsWith("Co-Authored-By") || t.startsWith("Claude-Session") || t.startsWith("Bản build tự động")) continue;
            b.append(t).append('\n');
        }
        return b.toString().trim();
    }

    /** Gọi định kỳ (0h, mở app): kiểm tra tối đa 1 lần/~ngày; có bản mới thì báo 1 lần cho mỗi phiên bản. */
    static void dailyAsync(Context c) {
        Context a = c.getApplicationContext();
        if (System.currentTimeMillis() - sp(a).getLong("upd_ts", 0) < DAY) { notifyIfNew(a); return; }
        new Thread(() -> { check(a); notifyIfNew(a); }).start();
    }

    static void notifyIfNew(Context c) {
        if (!available(c)) return;
        String v = sp(c).getString("upd_ver", "");
        if (v.equals(sp(c).getString("upd_notified", ""))) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return;
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Cập nhật ứng dụng", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Báo khi có phiên bản Quản Gia mới");
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open", "update").setData(Uri.parse("quangia://update/" + v));
        PendingIntent pi = PendingIntent.getActivity(c, 95, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String n = cleanNotes(sp(c).getString("upd_notes", ""));
        Notification.Builder b = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("Có Quản Gia " + v + " mới").setContentText(n.isEmpty() ? "Chạm để cập nhật" : n.split("\n")[0])
                .setStyle(new Notification.BigTextStyle().bigText(n.isEmpty() ? "Chạm để cập nhật" : n))
                .setContentIntent(pi).setAutoCancel(true);
        try {
            nm.notify(NOTI_ID, b.build());
            sp(c).edit().putString("upd_notified", v).apply();
        } catch (Exception ignored) {}
    }

    static File apkFile(Context c) {
        File d = new File(c.getCacheDir(), "update");
        d.mkdirs();
        return new File(d, "QuanGia.apk");
    }

    /** Tải file cài (chạy nền). */
    static void downloadAsync(Context c) {
        if (progress >= 0 && progress <= 100) return;
        Context a = c.getApplicationContext();
        progress = 0; error = "";
        new Thread(() -> {
            File f = apkFile(a), tmp = new File(f.getPath() + ".part");
            try {
                String url = sp(a).getString("upd_url", "");
                if (!trusted(url)) throw new Exception("Nguồn tải không hợp lệ");
                HttpURLConnection con = null;
                for (int hop = 0; hop < 5; hop++) {          // tự theo chuyển hướng, chỉ trong github
                    con = (HttpURLConnection) new URL(url).openConnection();
                    con.setInstanceFollowRedirects(false);
                    con.setConnectTimeout(10000); con.setReadTimeout(20000);
                    con.setRequestProperty("User-Agent", "QuanGia-Android/1.0");
                    int code = con.getResponseCode();
                    if (code / 100 == 3) {
                        url = con.getHeaderField("Location"); con.disconnect();
                        if (url == null || !trusted(url)) throw new Exception("Nguồn tải không hợp lệ");
                        continue;
                    }
                    if (code != 200) throw new Exception("HTTP " + code);
                    break;
                }
                long total = con.getContentLengthLong(), got = 0;
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        got += n;
                        if (total > 0) progress = (int) Math.min(99, got * 100 / total);
                    }
                }
                con.disconnect();
                // Kiểm tra gói: đúng tên app & bản mới hơn bản đang cài
                PackageInfo pi = a.getPackageManager().getPackageArchiveInfo(tmp.getPath(), 0);
                if (pi == null || !a.getPackageName().equals(pi.packageName)) throw new Exception("File tải về không phải Quản Gia");
                long nc = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
                if (nc <= curCode(a)) throw new Exception("Bản tải về không mới hơn bản đang cài");
                if (f.exists()) f.delete();
                if (!tmp.renameTo(f)) throw new Exception("Không lưu được file");
                progress = 101;
            } catch (Exception e) {
                tmp.delete();
                error = e.getMessage() == null ? "Lỗi tải" : e.getMessage();
                progress = -2;
            }
        }).start();
    }

    /** Mở trình cài. Trả "ok", "perm" (cần cho phép cài app không xác định) hoặc lỗi. */
    static String install(MainActivity act) {
        File f = apkFile(act);
        if (!f.exists()) return "Chưa có file cài";
        if (!act.getPackageManager().canRequestPackageInstalls()) {
            try {
                act.startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName())));
            } catch (Exception ignored) {}
            return "perm";
        }
        Uri u = androidx_uri(act, f);
        Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        act.startActivity(i);
        return "ok";
    }

    static Uri androidx_uri(Context c, File f) { return Files.apkUri(c); }

    static String httpGet(String url) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(10000); con.setReadTimeout(15000);
        con.setRequestProperty("User-Agent", "QuanGia-Android/1.0");
        con.setRequestProperty("Accept", "application/vnd.github+json");
        try (InputStream in = con.getInputStream()) {
            if (con.getResponseCode() != 200) throw new Exception("HTTP " + con.getResponseCode());
            return Store.readAll(in, 2_000_000);
        } finally { con.disconnect(); }
    }

    static String state() {
        try { return new JSONObject().put("p", progress).put("err", error).toString(); } catch (Exception e) { return "{}"; }
    }
}
