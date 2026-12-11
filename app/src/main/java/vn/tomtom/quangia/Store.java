package vn.tomtom.quangia;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/** Toàn bộ dữ liệu của app nằm trong 1 file JSON riêng của app (không ai khác đọc được) + thư mục hồ sơ docs/.
 *  Ghi an toàn: ghi ra file tạm rồi đổi tên; luôn giữ 1 bản trước đó (data.prev.json) phòng lỗi. */
public final class Store {
    private Store() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("qg", Context.MODE_PRIVATE); }

    static File dataFile(Context c) { return new File(c.getFilesDir(), "data.json"); }
    static File prevFile(Context c) { return new File(c.getFilesDir(), "data.prev.json"); }
    static File docsDir(Context c) { File d = new File(c.getFilesDir(), "docs"); d.mkdirs(); return d; }

    static synchronized String load(Context c) {
        File f = dataFile(c);
        try {
            if (f.isFile()) return readFile(f);
            if (prevFile(c).isFile()) return readFile(prevFile(c));
        } catch (Exception ignored) {}
        return "";
    }

    static synchronized boolean save(Context c, String json) {
        if (json == null || json.length() < 2 || json.charAt(0) != '{') return false;
        File f = dataFile(c), tmp = new File(c.getFilesDir(), "data.tmp");
        try {
            try (FileOutputStream out = new FileOutputStream(tmp)) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
                out.getFD().sync();
            }
            if (f.isFile()) {
                File p = prevFile(c);
                if (p.exists()) p.delete();
                f.renameTo(p);
            }
            return tmp.renameTo(f);
        } catch (Exception e) {
            tmp.delete();
            return false;
        }
    }

    static String readFile(File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) { return readAll(in, 50_000_000); }
    }

    static String readAll(InputStream in, long max) throws Exception {
        if (in == null) throw new Exception("Không đọc được file");
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n; long total = 0;
        while ((n = in.read(buf)) > 0) {
            bo.write(buf, 0, n);
            total += n;
            if (total > max) throw new Exception("File quá lớn");
        }
        return bo.toString("UTF-8");
    }

    /** Tên file hồ sơ hợp lệ: chỉ chữ, số, dấu gạch và 1 phần mở rộng. */
    static boolean safeName(String n) {
        return n != null && n.matches("[A-Za-z0-9_-]{1,64}\\.[a-z0-9]{1,5}");
    }

    static File doc(Context c, String name) {
        if (!safeName(name)) return null;
        return new File(docsDir(c), name);
    }
}
