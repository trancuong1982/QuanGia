package vn.tomtom.quangia;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;
import java.io.InputStream;

/** Toàn bộ dữ liệu của app nằm trong 1 file JSON riêng của app (không ai khác đọc được) + thư mục hồ sơ docs/.
 *  Đọc/ghi an toàn nằm ở Vault (có test JVM); lớp này chỉ nối với Context. */
public final class Store {
    private Store() {}

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("qg", Context.MODE_PRIVATE); }
    static Vault vault(Context c) { return new Vault(c.getFilesDir()); }

    static File docsDir(Context c) { File d = new File(c.getFilesDir(), "docs"); d.mkdirs(); return d; }

    /** Nguồn của lần đọc gần nhất: main | prev | none | broken. */
    static volatile String lastSrc = "main";

    static synchronized String load(Context c) {
        String[] r = vault(c).load();
        lastSrc = r[1];
        return r[0];
    }

    static synchronized boolean save(Context c, String json) {
        if ("broken".equals(lastSrc)) return false;          // sổ hỏng: không ghi đè bằng sổ rỗng – phải xử lý cứu dữ liệu trước
        return vault(c).save(json);
    }

    static String readFile(File f) throws Exception { return Vault.read(f); }

    static String readAll(InputStream in, long max) throws Exception { return new String(Vault.readMax(in, max), "UTF-8"); }

    /** Tên file hồ sơ hợp lệ: chỉ chữ, số, dấu gạch và 1 phần mở rộng. */
    static boolean safeName(String n) { return Vault.safeName(n); }

    static File doc(Context c, String name) {
        if (!safeName(name)) return null;
        return new File(new File(c.getFilesDir(), "docs"), name);   // chỉ đọc đường dẫn – không tự tạo lại thư mục (tránh chen giữa lúc khôi phục)
    }
}
