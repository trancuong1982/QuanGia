package vn.tomtom.quangia;

import android.content.Context;
import android.net.Uri;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Sao lưu toàn bộ dữ liệu + ảnh/file hồ sơ ra 1 file .qgb (ZIP), tùy chọn mã hóa bằng mật khẩu.
 *  Định dạng: "QGB1" + 1 byte (0 = không mã hóa, 1 = mã hóa)
 *   - 0: phần còn lại là file ZIP (data.json + docs/…)
 *   - 1: salt(16) + iv(16) + ZIP mã hóa AES-256-CTR + HMAC-SHA256(32) của (salt|iv|dữ liệu mã hóa).
 *  Khóa lấy từ mật khẩu bằng PBKDF2 (120.000 vòng). Mất mật khẩu = không mở được bản sao lưu. */
public final class Backup {
    private Backup() {}

    static String fileName() {
        return "QuanGia_saoluu_" + new SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(new Date()) + ".qgb";
    }

    /** Ghi bản sao lưu. Trả số file hồ sơ đã kèm. */
    static int write(Context c, Uri uri, String pw) throws Exception {
        String data = Store.load(c);
        if (data.isEmpty()) throw new Exception("Chưa có dữ liệu để sao lưu");
        int n;
        try (OutputStream raw0 = c.getContentResolver().openOutputStream(uri, "wt")) {
            if (raw0 == null) throw new Exception("Không ghi được file");
            OutputStream raw = new BufferedOutputStream(raw0, 65536);
            boolean enc = pw != null && !pw.isEmpty();
            Qgb.Out qo = Qgb.open(raw, pw);
            OutputStream body = qo.body;
            JSONObject meta = new JSONObject().put("ts", System.currentTimeMillis())
                    .put("ver", Updater.curName(c)).put("device", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
            n = Store.vault(c).writeZip(body, data, meta);
            qo.finish();
            raw.flush();
        }
        // chỉ báo "đã sao lưu" khi đọc lại được file vừa ghi và khớp mã kiểm tra
        verifyWritten(c, uri, pw, data, n);
        Store.prefs(c).edit().putLong("bk_last", System.currentTimeMillis()).putInt("bk_files", n).apply();
        return n;
    }

    /* ------------------------------ khôi phục ------------------------------ */
    static File tmpFile(Context c) { return new File(c.getCacheDir(), "restore.qgb"); }

    /** Chép file người dùng chọn vào bộ nhớ tạm. Trả true nếu file có mật khẩu. */
    static boolean stage(Context c, Uri uri) throws Exception {
        File t = tmpFile(c);
        try (InputStream in = c.getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(t)) {
            if (in == null) throw new Exception("Không đọc được file");
            byte[] buf = new byte[65536];
            int r;
            while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
        }
        try (DataInputStream in = new DataInputStream(new FileInputStream(t))) {
            byte[] m = new byte[4];
            in.readFully(m);
            if (!MessageDigest.isEqual(m, Qgb.MAGIC)) throw new Exception("Đây không phải file sao lưu của Quản Gia (.qgb)");
            int flag = in.read();
            if (flag != 0 && flag != 1) throw new Exception("File sao lưu bị hỏng");
            return flag == 1;
        }
    }

    static InputStream body(File t, String pw) throws Exception { return Qgb.body(t, pw); }

    /** Bước 1: giải nén + kiểm cấu trúc/băm vào thư mục tạm. CHƯA thay gì. Trả thông tin + dữ liệu để JS kiểm nghiệp vụ và xem trước. */
    static JSONObject prepare(Context c, String pw) throws Exception {
        File t = tmpFile(c);
        if (!t.isFile()) throw new Exception("Chưa chọn file sao lưu");
        try (InputStream b = body(t, pw)) {
            JSONObject r = Store.vault(c).stage(b);
            return r.put("data", Store.vault(c).stagedData());
        } catch (Exception e) {
            String m = e.getMessage();
            if ("NEED_PW".equals(m) || "BAD_PW".equals(m)) throw e;
            String why = e instanceof java.io.IOException || m == null ? "File sao lưu bị hỏng hoặc chưa chép đủ" : m;
            throw new Exception(why + " – dữ liệu hiện tại giữ nguyên");
        }
    }

    /** Bước 2 (sau khi anh xác nhận xem trước): thay sổ + hồ sơ nguyên khối, rồi dọn nhắc/hàng đợi của sổ cũ. */
    static void commit(Context c) throws Exception {
        // tăng thế hệ sổ TRƯỚC khi thay: app bị tắt giữa chừng thì lần mở sau vẫn biết nháp / nhắc / "Đã xong" là của sổ cũ
        long g0 = Notify.gen(c);
        Store.prefs(c).edit().putLong("bk_gen", g0 + 1).commit();
        try { Store.vault(c).commit(); }
        catch (Exception e) {
            if (!"stuck".equals(Store.vault(c).recover())) Store.prefs(c).edit().putLong("bk_gen", g0).commit();   // đã trả bộ cũ → giữ thế hệ cũ
            throw e;
        }
        tmpFile(c).delete();
        Notify.resetForNewBook(c, false);
    }

    static void discard(Context c) { Store.vault(c).discardStage(); tmpFile(c).delete(); }

    /** Gọi khi mở app. Trả none | finished | rolled_back | stuck. */
    static String recover(Context c) {
        String r = Store.vault(c).recover();
        if ("finished".equals(r)) Notify.resetForNewBook(c, false);
        Store.prefs(c).edit().putString("rs_state", r).apply();
        return r;
    }

    /** Đọc lại file vừa sao lưu: giải mã/giải nén, so mã kiểm tra sổ và số tệp. */
    static void verifyWritten(Context c, Uri uri, String pw, String data, int n) throws Exception {
        File chk = new File(c.getCacheDir(), "verify.qgb");
        try {
            try (InputStream in = c.getContentResolver().openInputStream(uri); OutputStream out = new FileOutputStream(chk)) {
                if (in == null) throw new Exception("Không đọc lại được file vừa sao lưu");
                byte[] buf = new byte[65536]; int r;
                while ((r = in.read(buf)) > 0) out.write(buf, 0, r);
            }
            String want = Vault.shaHex(data.getBytes(StandardCharsets.UTF_8));
            int files = 0; boolean okData = false;
            try (java.util.zip.ZipInputStream z = new java.util.zip.ZipInputStream(body(chk, pw))) {
                java.util.zip.ZipEntry e; byte[] buf = new byte[65536];
                while ((e = z.getNextEntry()) != null) {
                    if (e.getName().equals("data.json")) okData = Vault.shaHex(Vault.readMax(z, Vault.MAX_DATA)).equals(want);
                    else { if (e.getName().startsWith("docs/")) files++; while (z.read(buf) > 0) { } }
                }
            }
            if (!okData || files != n) throw new Exception("File sao lưu ghi ra không khớp khi đọc lại – chưa sao lưu được, anh thử lại");
        } finally { chk.delete(); }
    }

}
