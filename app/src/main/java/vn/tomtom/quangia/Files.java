package vn.tomtom.quangia;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Provider tối giản (không cần thư viện AndroidX):
 *  - /doc/<tên>  : đọc 1 file hồ sơ (để mở PDF bằng app khác, chỉ khi anh bấm "Mở")
 *  - /cap/photo.jpg : chỗ app Camera ghi ảnh chụp (đọc + ghi)
 *  - /QuanGia.apk : bản cập nhật đã tải */
public class Files extends ContentProvider {
    static String auth(Context c) { return c.getPackageName() + ".files"; }
    static Uri docUri(Context c, String name) { return Uri.parse("content://" + auth(c) + "/doc/" + name); }
    static Uri capUri(Context c) { return Uri.parse("content://" + auth(c) + "/cap/photo.jpg"); }
    static Uri outUri(Context c, String name) { return Uri.parse("content://" + auth(c) + "/out/" + name); }
    /** Bản xuất gửi khách (PDF/ảnh đối soát) – thư mục tạm riêng của app, chỉ mở khi anh bấm Chia sẻ */
    static File outDir(Context c) { File d = new File(c.getCacheDir(), "out"); d.mkdirs(); return d; }
    static File outFile(Context c, String name) {
        if (name == null || name.isEmpty() || name.contains("/") || name.contains("..") || name.length() > 120) return null;
        return new File(outDir(c), name);
    }
    static Uri apkUri(Context c) { return Uri.parse("content://" + auth(c) + "/QuanGia.apk"); }

    static File capFile(Context c) {
        File d = new File(c.getCacheDir(), "cap");
        d.mkdirs();
        return new File(d, "photo.jpg");
    }

    @Override public boolean onCreate() { return true; }

    File fileOf(Uri uri) {
        String p = uri.getPath();
        if (p == null) return null;
        if ("/QuanGia.apk".equals(p)) return Updater.apkFile(getContext());
        if ("/cap/photo.jpg".equals(p)) return capFile(getContext());
        if (p.startsWith("/out/")) {
            File f = outFile(getContext(), p.substring(5));
            return f != null && f.isFile() ? f : null;
        }
        if (p.startsWith("/doc/")) {
            File f = Store.doc(getContext(), p.substring(5));
            return f != null && f.isFile() ? f : null;
        }
        return null;
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        String p = uri.getPath();
        if ("/cap/photo.jpg".equals(p)) {
            File f = capFile(getContext());
            int m = mode.contains("w") ? ParcelFileDescriptor.MODE_READ_WRITE | ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE
                    : ParcelFileDescriptor.MODE_READ_ONLY;
            return ParcelFileDescriptor.open(f, m);
        }
        File f = fileOf(uri);
        if (!"r".equals(mode) || f == null) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public String getType(Uri uri) {
        String p = uri.getPath() == null ? "" : uri.getPath().toLowerCase(java.util.Locale.US);
        if (p.endsWith(".apk")) return "application/vnd.android.package-archive";
        if (p.endsWith(".pdf")) return "application/pdf";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        return "application/octet-stream";
    }

    @Override public Cursor query(Uri uri, String[] proj, String s, String[] a, String o) {
        File f = fileOf(uri);
        MatrixCursor m = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
        if (f != null) m.addRow(new Object[]{f.getName(), f.length()});
        return m;
    }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
