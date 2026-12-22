package vn.tomtom.quangia;

import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/** Vỏ tệp .qgb (không phụ thuộc Android – có test JVM).
 *  "QGB1" + 1 byte (0 = không mã hóa, 1 = mã hóa)
 *   - 0: phần còn lại là ZIP
 *   - 1: salt(16) + iv(16) + ZIP mã hóa AES-256-CTR + HMAC-SHA256(32) của (salt|iv|dữ liệu mã hóa); khóa PBKDF2 120.000 vòng. */
public final class Qgb {
    private Qgb() {}
    static final byte[] MAGIC = {'Q', 'G', 'B', '1'};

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

    /** Luồng ghi phần thân (ZIP). Gọi finish() sau khi ZIP xong. */
    static final class Out {
        OutputStream body; OutputStream raw; Mac mac; boolean enc;
        void finish() throws IOException {
            if (enc) { body.close(); raw.write(mac.doFinal()); }     // CipherOutputStream xả nốt; MacOut không đóng raw
            raw.flush();
        }
    }

    static Out open(OutputStream raw, String pw) throws Exception {
        Out o = new Out(); o.raw = raw; o.body = raw;
        raw.write(MAGIC);
        o.enc = pw != null && !pw.isEmpty();
        raw.write(o.enc ? 1 : 0);
        if (o.enc) {
            byte[] salt = new byte[16], iv = new byte[16];
            SecureRandom r = new SecureRandom(); r.nextBytes(salt); r.nextBytes(iv);
            byte[][] k = keys(pw, salt);
            o.mac = Mac.getInstance("HmacSHA256");
            o.mac.init(new SecretKeySpec(k[1], "HmacSHA256"));
            o.mac.update(salt); o.mac.update(iv);
            raw.write(salt); raw.write(iv);
            Cipher ci = Cipher.getInstance("AES/CTR/NoPadding");
            ci.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k[0], "AES"), new IvParameterSpec(iv));
            o.body = new CipherOutputStream(new MacOut(raw, o.mac), ci);
        }
        return o;
    }

    /** Mở luồng nội dung ZIP của tệp .qgb (kiểm HMAC trước khi giải mã). NEED_PW / BAD_PW khi cần. */
    static InputStream body(File t, String pw) throws Exception {
        long len = t.length();
        DataInputStream in = new DataInputStream(new BufferedInputStream(new FileInputStream(t), 65536));
        byte[] m = new byte[4];
        in.readFully(m);
        if (!MessageDigest.isEqual(m, MAGIC)) { in.close(); throw new Exception("Đây không phải file sao lưu của Quản Gia (.qgb)"); }
        int flag = in.read();
        if (flag == 0) return in;
        if (flag != 1) { in.close(); throw new Exception("File sao lưu bị hỏng"); }
        if (pw == null || pw.isEmpty()) { in.close(); throw new Exception("NEED_PW"); }
        byte[] salt = new byte[16], iv = new byte[16];
        in.readFully(salt); in.readFully(iv);
        byte[][] k = keys(pw, salt);
        long ctLen = len - 5 - 32 - 32;
        if (ctLen <= 0) { in.close(); throw new Exception("File sao lưu bị hỏng"); }
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(k[1], "HmacSHA256"));
        mac.update(salt); mac.update(iv);
        byte[] buf = new byte[65536];
        long left = ctLen;
        while (left > 0) {
            int r = in.read(buf, 0, (int) Math.min(buf.length, left));
            if (r < 0) { in.close(); throw new Exception("File sao lưu bị hỏng hoặc chưa chép đủ"); }
            mac.update(buf, 0, r);
            left -= r;
        }
        byte[] tag = new byte[32];
        in.readFully(tag);
        in.close();
        if (!MessageDigest.isEqual(tag, mac.doFinal())) throw new Exception("BAD_PW");
        DataInputStream in2 = new DataInputStream(new BufferedInputStream(new FileInputStream(t), 65536));
        in2.skipBytes(5 + 32);
        Cipher ci = Cipher.getInstance("AES/CTR/NoPadding");
        ci.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k[0], "AES"), new IvParameterSpec(iv));
        return new CipherInputStream(new Limited(in2, ctLen), ci);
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
