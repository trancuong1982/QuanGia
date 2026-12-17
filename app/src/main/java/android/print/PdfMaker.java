package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

import java.io.File;

/** Ghi trang in của WebView thành file PDF ngay trên máy (không qua dịch vụ ngoài).
 *  Dùng lớp callback của android.print; máy nào không cho thì báo lỗi để app chuyển sang In / Lưu PDF. */
public class PdfMaker {
    public interface Cb { void done(boolean ok, String err); }

    public static void write(final PrintDocumentAdapter ad, PrintAttributes attrs, final File out, final Cb cb) {
        try {
            ad.onStart();
            ad.onLayout(null, attrs, null, new PrintDocumentAdapter.LayoutResultCallback() {
                @Override public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                    try {
                        final ParcelFileDescriptor fd = ParcelFileDescriptor.open(out,
                                ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE);
                        ad.onWrite(new PageRange[]{PageRange.ALL_PAGES}, fd, new CancellationSignal(), new PrintDocumentAdapter.WriteResultCallback() {
                            @Override public void onWriteFinished(PageRange[] pages) { close(fd); try { ad.onFinish(); } catch (Throwable ignored) {} cb.done(out.length() > 0, out.length() > 0 ? null : "PDF rỗng"); }
                            @Override public void onWriteFailed(CharSequence e) { close(fd); cb.done(false, String.valueOf(e)); }
                            @Override public void onWriteCancelled() { close(fd); cb.done(false, "đã hủy"); }
                        });
                    } catch (Throwable e) { cb.done(false, e.toString()); }
                }
                @Override public void onLayoutFailed(CharSequence e) { cb.done(false, String.valueOf(e)); }
                @Override public void onLayoutCancelled() { cb.done(false, "đã hủy"); }
            }, null);
        } catch (Throwable e) { cb.done(false, e.toString()); }
    }

    static void close(ParcelFileDescriptor fd) { try { fd.close(); } catch (Exception ignored) {} }
}
