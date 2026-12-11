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
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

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
    static final byte[] MAGIC = {'Q', 'G', 'B', '1'};

    static String fileName() {
        return "QuanGia_saoluu_" + new SimpleDateFormat("yyyyMMdd_HHmm", Locale.US).format(new Date()) + ".qgb";
    }

    static byte[][] keys(String pw, byte[] salt) throws Exception {
        SecretKeyFactory f = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
        byte[] k = f.generateSecret(new PBEKeySpec(pw.toCharArray(), salt, 120_000, 512)).getEncoded();
        byte[] a = new byte[32], m = new byte[32];
        System.arraycopy(k, 0, a, 0, 32);
        System.arraycopy(k, 32, m, 0, 32);
        return new byte[][]{a, m};
    }

    /** Luồng ghi đồng thời cập nhật HMAC trên dữ liệu đã mã hóa. */
    static final class MacOut extends FilterOutputStream {
        final Mac mac;
        MacOut(OutputStream o, Mac m) { super(o); mac = m; }
        @Override public void write(int b) throws IOException { mac.update((byte) b); out.write(b); }
        @Override public void write(byte[] b, int off, int len) throws IOException { mac.update(b, off, len); out.write(b, off, len); }
        @Override public void close() throws IOException { flush(); }   // không đóng luồng gốc – còn ghi HMAC
    }

    /** Ghi bản sao lưu. Trả số file hồ sơ đã kèm. */
    static int write(Context c, Uri uri, String pw) throws Exception {
        String data = Store.load(c);
        if (data.isEmpty()) throw new Exception("Chưa có dữ liệu để sao lưu");
        File[] docs = Store.docsDir(c).listFiles();
        int n = 0;
        try (OutputStream raw0 = c.getContentResolver().openOutputStream(uri, "wt")) {
            if (raw0 == null) throw new Exception("Không ghi được file");
            OutputStream raw = new BufferedOutputStream(raw0, 65536);
            raw.write(MAGIC);
            boolean enc = pw != null && !pw.isEmpty();
            raw.write(enc ? 1 : 0);
            Mac mac = null;
            OutputStream body = raw;
            if (enc) {
                byte[] salt = new byte[16], iv = new byte[16];
                SecureRandom r = new SecureRandom(); r.nextBytes(salt); r.nextBytes(iv);
                byte[][] k = keys(pw, salt);
                mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(k[1], "HmacSHA256"));
                mac.update(salt); mac.update(iv);
                raw.write(salt); raw.write(iv);
                Cipher ci = Cipher.getInstance("AES/CTR/NoPadding");
                ci.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k[0], "AES"), new IvParameterSpec(iv));
                body = new CipherOutputStream(new MacOut(raw, mac), ci);
            }
            ZipOutputStream zip = new ZipOutputStream(body);
            JSONObject meta = new JSONObject().put("app", "QuanGia").put("v", 1).put("ts", System.currentTimeMillis())
                    .put("ver", Updater.curName(c)).put("device", android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
            zip.putNextEntry(new ZipEntry("meta.json"));
            zip.write(meta.toString().getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry("data.json"));
            zip.write(data.getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            byte[] buf = new byte[65536];
            if (docs != null) for (File f : docs) {
                if (!f.isFile() || !Store.safeName(f.getName())) continue;
                zip.putNextEntry(new ZipEntry("docs/" + f.getName()));
                try (InputStream in = new FileInputStream(f)) {
                    int r;
                    while ((r = in.read(buf)) > 0) zip.write(buf, 0, r);
                }
                zip.closeEntry();
                n++;
            }
            zip.finish();
            if (enc) {
                body.close();                // CipherOutputStream → xả nốt; MacOut không đóng raw
                raw.write(mac.doFinal());
            }
            raw.flush();
        }
        Store.prefs(c).edit().putLong("bk_last", System.currentTimeMillis()).apply();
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
            if (!MessageDigest.isEqual(m, MAGIC)) throw new Exception("Đây không phải file sao lưu của Quản Gia (.qgb)");
            int flag = in.read();
            if (flag != 0 && flag != 1) throw new Exception("File sao lưu bị hỏng");
            return flag == 1;
        }
    }

    /** Giải nén bản sao lưu đã chép vào thư mục tạm, kiểm tra rồi thay dữ liệu hiện tại. */
    static JSONObject restore(Context c, String pw) throws Exception {
        File t = tmpFile(c);
        if (!t.isFile()) throw new Exception("Chưa chọn file sao lưu");
        long len = t.length();
        InputStream body;
        DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(t), 65536));
        in.skipBytes(4);
        int flag = in.read();
        if (flag == 1) {
            if (pw == null || pw.isEmpty()) { in.close(); throw new Exception("NEED_PW"); }
            byte[] salt = new byte[16], iv = new byte[16];
            in.readFully(salt); in.readFully(iv);
            byte[][] k = keys(pw, salt);
            long ctLen = len - 5 - 32 - 32;
            if (ctLen <= 0) { in.close(); throw new Exception("File sao lưu bị hỏng"); }
            // Lượt 1: kiểm tra HMAC (sai mật khẩu hoặc file hỏng thì dừng, không đụng dữ liệu hiện tại)
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(k[1], "HmacSHA256"));
            mac.update(salt); mac.update(iv);
            byte[] buf = new byte[65536];
            long left = ctLen;
            while (left > 0) {
                int r = in.read(buf, 0, (int) Math.min(buf.length, left));
                if (r < 0) break;
                mac.update(buf, 0, r);
                left -= r;
            }
            byte[] tag = new byte[32];
            in.readFully(tag);
            in.close();
            if (!MessageDigest.isEqual(tag, mac.doFinal())) throw new Exception("BAD_PW");
            // Lượt 2: giải mã
            DataInputStream in2 = new DataInputStream(new BufferedInputStream(new FileInputStream(t), 65536));
            in2.skipBytes(5 + 32);
            Cipher ci = Cipher.getInstance("AES/CTR/NoPadding");
            ci.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k[0], "AES"), new IvParameterSpec(iv));
            body = new CipherInputStream(new Limited(in2, ctLen), ci);
        } else {
            body = in;
        }
        File stageDir = new File(c.getCacheDir(), "restore");
        deleteTree(stageDir);
        File sDocs = new File(stageDir, "docs");
        sDocs.mkdirs();
        String data = null, meta = "{}";
        try (ZipInputStream zip = new ZipInputStream(body)) {
            ZipEntry e;
            byte[] buf = new byte[65536];
            while ((e = zip.getNextEntry()) != null) {
                String name = e.getName();
                if ("data.json".equals(name)) data = Store.readAll(zip, 50_000_000);
                else if ("meta.json".equals(name)) meta = Store.readAll(zip, 100_000);
                else if (name.startsWith("docs/") && Store.safeName(name.substring(5))) {
                    try (OutputStream o = new FileOutputStream(new File(sDocs, name.substring(5)))) {
                        int r;
                        while ((r = zip.read(buf)) > 0) o.write(buf, 0, r);
                    }
                }
            }
        }
        if (data == null || !data.startsWith("{")) throw new Exception("Bản sao lưu không có dữ liệu");
        new JSONObject(data);   // phải đọc được
        // Thay dữ liệu
        File docs = Store.docsDir(c);
        File[] olds = docs.listFiles();
        if (olds != null) for (File f : olds) f.delete();
        File[] news = sDocs.listFiles();
        if (news != null) for (File f : news) f.renameTo(new File(docs, f.getName()));
        if (!Store.save(c, data)) throw new Exception("Không ghi được dữ liệu");
        deleteTree(stageDir);
        t.delete();
        return new JSONObject(meta);
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File x : k) deleteTree(x);
        f.delete();
    }

    /** Chỉ đọc tối đa n byte (bỏ phần HMAC ở cuối). */
    static final class Limited extends InputStream {
        final InputStream in; long left;
        Limited(InputStream in, long n) { this.in = in; left = n; }
        @Override public int read() throws IOException {
            if (left <= 0) return -1;
            int b = in.read();
            if (b >= 0) left--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (left <= 0) return -1;
            int r = in.read(b, off, (int) Math.min(len, left));
            if (r > 0) left -= r;
            return r;
        }
        @Override public void close() throws IOException { in.close(); }
    }
}
