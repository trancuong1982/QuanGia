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
            int nd = 0; long nb = 0;
            if (docs != null) for (File f : docs) if (f.isFile() && Store.safeName(f.getName())) { nd++; nb += f.length(); }
            JSONObject meta = new JSONObject().put("app", "QuanGia").put("v", 1).put("ts", System.currentTimeMillis())
                    .put("docs", nd).put("docBytes", nb)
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
        // 1. Giải nén ra thư mục tạm (cùng ổ với dữ liệu thật) – chưa đụng tới dữ liệu đang dùng
        File base = c.getFilesDir();
        File stage = new File(base, "restore_docs");
        deleteTree(stage);
        if (!stage.mkdirs()) throw new Exception("Không tạo được thư mục tạm");
        String data = null, meta = "{}";
        int got = 0; long gotBytes = 0;
        try {
            try (ZipInputStream zip = new ZipInputStream(body)) {
                ZipEntry e;
                byte[] buf = new byte[65536];
                while ((e = zip.getNextEntry()) != null) {
                    String name = e.getName();
                    if ("data.json".equals(name)) data = Store.readAll(zip, 50_000_000);
                    else if ("meta.json".equals(name)) meta = Store.readAll(zip, 100_000);
                    else if (name.startsWith("docs/") && Store.safeName(name.substring(5))) {
                        File f = new File(stage, name.substring(5));
                        long w = 0;
                        try (FileOutputStream o = new FileOutputStream(f)) {
                            int r;
                            while ((r = zip.read(buf)) > 0) { o.write(buf, 0, r); w += r; }   // ZipInputStream tự kiểm CRC từng tệp
                            o.getFD().sync();
                        }
                        got++; gotBytes += w;
                    }
                }
            }
            // 2. Kiểm tra đủ sổ + đủ tệp trước khi thay
            if (data == null || !data.startsWith("{")) throw new Exception("Bản sao lưu không có dữ liệu");
            new JSONObject(data);   // phải đọc được
            JSONObject m = new JSONObject(meta);
            if (m.has("docs") && (m.optInt("docs") != got || m.optLong("docBytes") != gotBytes))
                throw new Exception("Bản sao lưu thiếu ảnh/chứng từ (" + got + "/" + m.optInt("docs") + " tệp)");
        } catch (Exception ex) {
            deleteTree(stage);
            String why = ex instanceof IOException || ex.getMessage() == null ? "File sao lưu bị hỏng hoặc chưa chép đủ" : ex.getMessage();
            throw new Exception(why + " – dữ liệu hiện tại giữ nguyên");
        }
        // tệp mà sổ có nhắc tới nhưng bản sao lưu không có (vd. đã thiếu từ máy cũ) – báo cho anh biết, không chặn
        int missing = 0;
        java.util.regex.Matcher mm = java.util.regex.Pattern.compile("\"(?:file|photo)\":\"([A-Za-z0-9_-]{1,64}\\.[a-z0-9]{1,5})\"").matcher(data);
        java.util.HashSet<String> seen = new java.util.HashSet<>();
        while (mm.find()) if (seen.add(mm.group(1)) && !new File(stage, mm.group(1)).isFile()) missing++;
        // 3. Thay: đổi tên cả thư mục (nhanh, nguyên khối); lỗi ở bước nào cũng trả lại bộ cũ
        commit(c, stage, data);
        t.delete();
        return new JSONObject(meta).put("got", got).put("missing", missing);
    }

    static File docsDirRaw(Context c) { return new File(c.getFilesDir(), "docs"); }
    static File oldDir(Context c) { return new File(c.getFilesDir(), "docs_old"); }
    static File marker(Context c) { return new File(c.getFilesDir(), "restore.pending"); }

    static void commit(Context c, File stage, String data) throws Exception {
        File docs = docsDirRaw(c), old = oldDir(c), mk = marker(c);
        deleteTree(old);
        try (FileOutputStream o = new FileOutputStream(mk)) { o.write(sha(data).getBytes(StandardCharsets.UTF_8)); o.getFD().sync(); }
        if (docs.exists() && !docs.renameTo(old)) { mk.delete(); deleteTree(stage); throw new Exception("Không thay được thư mục hồ sơ – dữ liệu hiện tại giữ nguyên"); }
        if (!stage.renameTo(docs)) { old.renameTo(docs); mk.delete(); deleteTree(stage); throw new Exception("Không thay được thư mục hồ sơ – dữ liệu hiện tại giữ nguyên"); }
        if (!Store.save(c, data)) {
            deleteTree(docs); old.renameTo(docs); mk.delete();
            throw new Exception("Không ghi được dữ liệu – dữ liệu hiện tại giữ nguyên");
        }
        mk.delete();          // mốc hoàn tất
        deleteTree(old);
    }

    /** Gọi khi mở app: nếu lần khôi phục trước bị tắt ngang, đưa về trạng thái nhất quán (sổ và tệp cùng một bộ). */
    static void recover(Context c) {
        try {
            deleteTree(new File(c.getFilesDir(), "restore_docs"));
            File mk = marker(c);
            if (!mk.isFile()) return;
            String want = Store.readFile(mk).trim(), cur = Store.load(c);
            File docs = docsDirRaw(c), old = oldDir(c);
            if (!cur.isEmpty() && sha(cur).equals(want)) deleteTree(old);          // sổ mới đã ghi xong → giữ bộ mới
            else if (old.isDirectory()) { deleteTree(docs); old.renameTo(docs); }  // chưa ghi xong → trả bộ cũ
            mk.delete();
        } catch (Exception ignored) {}
    }

    static String sha(String s) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8));
        StringBuilder b = new StringBuilder();
        for (byte x : h) b.append(String.format("%02x", x));
        return b.toString();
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
