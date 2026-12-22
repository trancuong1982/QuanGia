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
 *  - Tải: chỉ đúng link kho/tag chính thức; chuyển hướng trong máy chủ tải của GitHub; kiểm dung lượng, SHA-256 (GitHub cấp),
 *    gói, phiên bản, khóa ký đã duyệt và nối tiếp bản đang cài (UpdRules).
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

    static boolean trusted(String url) { return UpdRules.hostOk(url); }

    /** Kiểm tra (chạy nền). Trả JSON trạng thái. Lỗi kiểm tra KHÁC "đã mới nhất": giữ lý do, không báo có bản mới. */
    static synchronized String check(Context c) {
        try {
            UpdRules.Rel x = UpdRules.parse(new JSONObject(httpGet(API)));
            SharedPreferences.Editor e = sp(c).edit().putLong("upd_ts", System.currentTimeMillis());
            if (!x.ok) e.putString("upd_ver", "").putString("upd_url", "").putString("upd_sha", "").putLong("upd_size", 0).putString("upd_err", x.err);
            else e.putString("upd_ver", x.ver).putString("upd_notes", x.notes).putString("upd_url", x.url)
                    .putString("upd_sha", x.sha).putLong("upd_size", x.size).putString("upd_err", "");
            e.apply();
        } catch (Exception e) {
            sp(c).edit().putString("upd_err", "Không kiểm tra được (kiểm tra kết nối mạng)").apply();
        }
        return info(c);
    }

    static boolean available(Context c) {
        String v = sp(c).getString("upd_ver", "");
        return !v.isEmpty() && sp(c).getString("upd_err", "").isEmpty() && cmp(v, curName(c)) > 0
                && sp(c).getString("upd_url", "").equals(UpdRules.expectedUrl("v" + v)) && sp(c).getString("upd_sha", "").length() == 64;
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
                long want = sp(a).getLong("upd_size", 0), got = 0;
                java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
                try (InputStream in = con.getInputStream(); FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        if (got + n > want) throw new Exception("Tệp tải về lớn hơn khai báo");
                        out.write(buf, 0, n); md.update(buf, 0, n);
                        got += n;
                        if (want > 0) progress = (int) Math.min(99, got * 100 / want);
                    }
                    out.getFD().sync();
                }
                con.disconnect();
                String why = check(a, tmp, got, hex(md.digest()));
                if (!why.isEmpty()) throw new Exception(why);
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

    static String hex(byte[] h) { StringBuilder b = new StringBuilder(); for (byte x : h) b.append(String.format("%02x", x)); return b.toString(); }

    /** SHA-256 chứng chỉ ký: [0] = khóa hiện tại của tệp, [1] = lịch sử khóa (lineage), [2] = khóa của bản đang cài. */
    @SuppressWarnings("deprecation")
    static java.util.List<java.util.Set<String>> signers(Context c, PackageInfo apk) throws Exception {
        java.util.Set<String> cur = new java.util.HashSet<>(), hist = new java.util.HashSet<>(), inst = new java.util.HashSet<>();
        java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
        PackageInfo me;
        if (Build.VERSION.SDK_INT >= 28) {
            me = c.getPackageManager().getPackageInfo(c.getPackageName(), android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
            if (apk.signingInfo != null) {
                if (apk.signingInfo.hasMultipleSigners()) for (android.content.pm.Signature s : apk.signingInfo.getApkContentsSigners()) cur.add(hex(md.digest(s.toByteArray())));
                else {
                    android.content.pm.Signature[] h = apk.signingInfo.getSigningCertificateHistory();
                    if (h != null && h.length > 0) { cur.add(hex(md.digest(h[h.length - 1].toByteArray()))); for (android.content.pm.Signature s : h) hist.add(hex(md.digest(s.toByteArray()))); }
                }
            }
            if (me.signingInfo != null) {
                android.content.pm.Signature[] h = me.signingInfo.hasMultipleSigners() ? me.signingInfo.getApkContentsSigners() : me.signingInfo.getSigningCertificateHistory();
                if (h != null && h.length > 0) inst.add(hex(md.digest(h[h.length - 1].toByteArray())));
            }
        } else {
            me = c.getPackageManager().getPackageInfo(c.getPackageName(), android.content.pm.PackageManager.GET_SIGNATURES);
            if (apk.signatures != null) for (android.content.pm.Signature s : apk.signatures) cur.add(hex(md.digest(s.toByteArray())));
            if (me.signatures != null) for (android.content.pm.Signature s : me.signatures) inst.add(hex(md.digest(s.toByteArray())));
            hist.addAll(cur);
        }
        return java.util.Arrays.asList(cur, hist, inst);
    }

    /** Kiểm toàn bộ tệp cài theo UpdRules. Trả "" nếu đạt. */
    @SuppressWarnings("deprecation")
    static String check(Context a, File f, long got, String sha) {
        try {
            int fl = Build.VERSION.SDK_INT >= 28 ? android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES : android.content.pm.PackageManager.GET_SIGNATURES;
            PackageInfo pi = a.getPackageManager().getPackageArchiveInfo(f.getPath(), fl);
            if (pi == null) return "Tệp tải về không phải gói cài Android hợp lệ";
            long nc = Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            java.util.List<java.util.Set<String>> s = signers(a, pi);
            return UpdRules.verify(pi.packageName, a.getPackageName(), nc, curCode(a), pi.versionName, sp(a).getString("upd_ver", ""),
                    got, sp(a).getLong("upd_size", -1), sha, sp(a).getString("upd_sha", ""), s.get(0), s.get(1), s.get(2));
        } catch (Exception e) { return "Không kiểm tra được tệp cài"; }
    }

    static String fileSha(File f) throws Exception {
        java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(f)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        return hex(md.digest());
    }

    /** Mở trình cài. Trả "ok", "perm" (cần cho phép cài app không xác định) hoặc lỗi. Kiểm lại tệp ngay trước khi mở trình cài. */
    static String install(MainActivity act) {
        File f = apkFile(act);
        if (!f.exists()) return "Chưa có file cài";
        try {
            String why = check(act, f, f.length(), fileSha(f));
            if (!why.isEmpty()) { f.delete(); return why; }
        } catch (Exception e) { f.delete(); return "Không kiểm tra được tệp cài"; }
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
