package vn.tomtom.quangia;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.media.ExifInterface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends Activity {
    static final int REQ_FILE = 201, REQ_CAM = 202, REQ_VOICE = 203, REQ_BK_SAVE = 204, REQ_BK_OPEN = 205, REQ_CRED = 206, REQ_NOTI = 207, REQ_RESCUE = 208;
    static final long RELOCK_MS = 60_000;

    private WebView web;
    private View lockView;
    private final Handler main = new Handler(Looper.getMainLooper());
    private String fileReq = "";
    private String bkPw = "";
    private boolean locked = false, ownIntent = false, authShowing = false;
    private long stoppedAt = 0;
    private String pendingOpen;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Notify.channel(this);
        Backup.recover(this);      // lần khôi phục trước bị tắt ngang → trả bộ cũ / hoàn tất; không chắc chắn thì giữ nguyên mọi bản (stuck)
        FrameLayout root = new FrameLayout(this);
        try { WebView.enableSlowWholeDocumentDraw(); } catch (Throwable ignored) {}   // để chụp trọn bản đối soát thành ảnh
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);            // để hiện ảnh hồ sơ lưu trong bộ nhớ riêng của app
        s.setAllowContentAccess(false);
        s.setTextZoom(zoom());                 // cỡ chữ: theo máy (mặc định) hoặc anh chọn trong Cài đặt – không cố định 100%
        web.setBackgroundColor(dark() ? 0xFF131820 : 0xFFF4F6FB);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }   // không mở trang web ngoài
        });
        web.addJavascriptInterface(new Bridge(), "Q");
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        lockView = buildLockView();
        lockView.setVisibility(View.GONE);
        root.addView(lockView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        applyBars();
        pendingOpen = getIntent() == null ? null : getIntent().getStringExtra("open");
        web.loadUrl("file:///android_asset/index.html");
        if (lockOn()) lock();
        Updater.dailyAsync(this);
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        String o = i == null ? null : i.getStringExtra("open");
        if (o != null) js("window.openFrom && openFrom(" + JSONObject.quote(o) + ")");
    }

    /** Máy đang ở chế độ tối? */
    boolean sysDark() {
        return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }
    /** Chế độ người dùng chọn: system | light | dark */
    String themeMode() { return Store.prefs(this).getString("theme", "system"); }
    /** Giao diện thực tế đang dùng có tối không */
    boolean dark() {
        String m = themeMode();
        return "dark".equals(m) || ("system".equals(m) && sysDark());
    }

    /** Màu thanh trạng thái & thanh điều hướng theo giao diện */
    @SuppressWarnings("deprecation")
    void applyBars() {
        boolean d = dark();
        int bg = d ? 0xFF131820 : 0xFFF4F6FB;
        android.view.Window w = getWindow();
        w.setStatusBarColor(bg);
        w.setNavigationBarColor(bg);
        w.getDecorView().setBackgroundColor(bg);
        if (web != null) web.setBackgroundColor(bg);
        if (lockView != null) lockView.setBackgroundColor(bg);
        View dv = w.getDecorView();
        int f = dv.getSystemUiVisibility();
        if (d) f &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        else f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        dv.setSystemUiVisibility(f);
    }

    @Override public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        applyBars();
        js("window.onSysTheme && onSysTheme()");
    }

    void js(final String code) {
        main.post(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    void startOwn(Intent i, int req) throws Exception {
        ownIntent = true;
        startActivityForResult(i, req);
    }

    /* ------------------------------ khóa app ------------------------------ */
    boolean lockOn() { return Store.prefs(this).getBoolean("lock", false); }

    View buildLockView() {
        boolean d = dark();
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setBackgroundColor(d ? 0xFF131820 : 0xFFF4F6FB);
        l.setClickable(true);
        TextView t = new TextView(this);
        t.setText("Quản Gia đang khóa");
        t.setTextSize(20);
        t.setTextColor(d ? 0xFFF1F4F9 : 0xFF15243A);
        t.setGravity(Gravity.CENTER);
        TextView t2 = new TextView(this);
        t2.setText("Dùng vân tay, khuôn mặt hoặc mật khẩu máy để mở");
        t2.setTextSize(14);
        t2.setTextColor(d ? 0xFFA7B2C4 : 0xFF5C6880);
        t2.setGravity(Gravity.CENTER);
        t2.setPadding(0, 16, 0, 40);
        Button bt = new Button(this);
        bt.setText("Mở khóa");
        bt.setAllCaps(false);
        bt.setTextColor(d ? 0xFF113B2B : Color.WHITE);
        bt.setBackgroundColor(d ? 0xFF78DDAD : 0xFF08795B);
        bt.setPadding(60, 24, 60, 24);
        bt.setOnClickListener(v -> unlock());
        l.addView(t); l.addView(t2); l.addView(bt);
        return l;
    }

    void lock() {
        locked = true;
        lockView.setVisibility(View.VISIBLE);
        web.setVisibility(View.INVISIBLE);
    }

    void unlocked() {
        locked = false;
        authShowing = false;
        lockView.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
    }

    void unlock() {
        KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        if (km == null || !km.isDeviceSecure()) { unlocked(); return; }   // máy không đặt khóa màn hình → không chặn anh
        if (authShowing) return;
        authShowing = true;
        if (Build.VERSION.SDK_INT >= 28) {
            BiometricPrompt.Builder b = new BiometricPrompt.Builder(this)
                    .setTitle("Mở khóa Quản Gia")
                    .setSubtitle("Vân tay, khuôn mặt hoặc mật khẩu máy");
            if (Build.VERSION.SDK_INT >= 30) {
                b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            } else if (Build.VERSION.SDK_INT == 29) {
                b.setDeviceCredentialAllowed(true);
            } else {
                b.setNegativeButton("Dùng mật khẩu máy", getMainExecutor(), (dlg, w) -> { authShowing = false; credIntent(km); });
            }
            try {
                b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { unlocked(); }
                    @Override public void onAuthenticationError(int code, CharSequence msg) {
                        authShowing = false;
                        // Máy không có cảm biến / chưa cài vân tay → chuyển sang mật khẩu máy
                        if (code == BiometricPrompt.BIOMETRIC_ERROR_HW_NOT_PRESENT || code == BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS
                                || code == BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE) credIntent(km);
                    }
                });
            } catch (Exception e) { authShowing = false; credIntent(km); }
        } else {
            authShowing = false;
            credIntent(km);
        }
    }

    void credIntent(KeyguardManager km) {
        Intent i = km.createConfirmDeviceCredentialIntent("Mở khóa Quản Gia", "Nhập mật khẩu máy");
        if (i == null) { unlocked(); return; }
        try { startOwn(i, REQ_CRED); } catch (Exception e) { unlocked(); }
    }

    /** Cỡ chữ WebView (%): 0 = theo cỡ chữ của máy (giới hạn 85–200), hoặc giá trị anh chọn */
    int zoom() {
        int z = Store.prefs(this).getInt("zoom", 0);
        if (z <= 0) z = Math.round(getResources().getConfiguration().fontScale * 100);
        return Math.max(85, Math.min(200, z));
    }

    @Override protected void onResume() {
        if (web != null) { int z = zoom(); if (web.getSettings().getTextZoom() != z) web.getSettings().setTextZoom(z); }   // đổi cỡ chữ máy khi app đang mở
        super.onResume();
        boolean wasOwn = ownIntent;
        ownIntent = false;
        if (lockOn() && !wasOwn && stoppedAt > 0 && System.currentTimeMillis() - stoppedAt > RELOCK_MS) lock();
        if (locked) main.postDelayed(this::unlock, 250);
        js("window.onResumeApp && onResumeApp()");
    }

    @Override protected void onStop() {
        super.onStop();
        stoppedAt = System.currentTimeMillis();
    }

    @Override public void onBackPressed() {
        if (locked) { moveTaskToBack(true); return; }
        web.evaluateJavascript("window.onBack ? onBack() : false", v -> {
            if (!"true".equals(v)) moveTaskToBack(true);
        });
    }

    /* ------------------------------ kết quả chọn file / camera / giọng nói / sao lưu ------------------------------ */
    @Override protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_CRED) { if (res == RESULT_OK) unlocked(); return; }
        if (req == REQ_VOICE) {
            String text = "";
            if (res == RESULT_OK && data != null) {
                ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) text = r.get(0);
            }
            js("window.onVoice && onVoice(" + JSONObject.quote(text) + ")");
            return;
        }
        if (req == REQ_FILE || req == REQ_CAM) {
            final String id = fileReq;
            if (res != RESULT_OK) { fileCb(id, null, ""); return; }
            final Uri u = req == REQ_CAM ? Files.capUri(this) : (data == null ? null : data.getData());
            if (u == null) { fileCb(id, null, "Không lấy được file"); return; }
            new Thread(() -> {
                try { fileCb(id, importFile(u, req == REQ_CAM), ""); }
                catch (Exception e) { fileCb(id, null, e.getMessage() == null ? "Không lưu được file" : e.getMessage()); }
            }).start();
            return;
        }
        if (req == REQ_RESCUE) {
            if (res != RESULT_OK || data == null || data.getData() == null) return;
            final Uri u = data.getData();
            new Thread(() -> {
                try (java.io.OutputStream o = getContentResolver().openOutputStream(u, "wt")) {
                    int n = Vault.rescueZip(getFilesDir(), o);
                    js("window.toast2 && toast2(" + JSONObject.quote("Đã xuất bản cứu hộ: " + n + " tệp. Giữ file này, KHÔNG xóa app.") + ")");
                } catch (Exception e) { js("window.toast2 && toast2(" + JSONObject.quote("Không xuất được bản cứu hộ") + ")"); }
            }).start();
            return;
        }
        if (req == REQ_BK_SAVE || req == REQ_BK_OPEN) {
            if (res != RESULT_OK || data == null || data.getData() == null) { bkCb("{\"stage\":\"cancel\"}"); return; }
            final Uri u = data.getData();
            if (!BUSY.compareAndSet(false, true)) { bkCb(err("Đang sao lưu/khôi phục – chờ xong")); return; }
            new Thread(() -> {
                try {
                    if (req == REQ_BK_SAVE) {
                        int n = Backup.write(this, u, bkPw);
                        bkPw = "";
                        String name = displayName(u);
                        String where = u.getAuthority() != null && u.getAuthority().contains("google") ? "Google Drive" : "máy";
                        bkCb(new JSONObject().put("stage", "saved").put("name", name).put("where", where).put("files", n).toString());
                    } else {
                        boolean enc = Backup.stage(this, u);
                        bkCb(new JSONObject().put("stage", "picked").put("enc", enc).put("name", displayName(u)).toString());
                    }
                } catch (Exception e) {
                    bkPw = "";
                    bkCb(err(e.getMessage()));
                } finally { BUSY.set(false); }
            }).start();
        }
    }

    /** Một khóa cho mọi giao dịch sao lưu/khôi phục: chặn ghi sổ, nhập ảnh, sao lưu/khôi phục lần 2 khi đang chạy. */
    static final java.util.concurrent.atomic.AtomicBoolean BUSY = new java.util.concurrent.atomic.AtomicBoolean(false);

    static String err(String m) {
        try { return new JSONObject().put("stage", "error").put("msg", m == null ? "Có lỗi" : m).toString(); } catch (Exception e) { return "{\"stage\":\"error\"}"; }
    }

    void bkCb(String json) { js("window.onBackup && onBackup(" + json + ")"); }

    /* ---------- in / xuất bản đối soát ---------- */
    private WebView printView;     // giữ tham chiếu đến khi in xong
    private WebView offView(String html, Runnable onReady) {
        WebView w = new WebView(this);
        w.getSettings().setJavaScriptEnabled(false);
        w.getSettings().setAllowFileAccess(false);
        w.getSettings().setTextZoom(100);                 // bản xuất không phụ thuộc cỡ chữ hệ thống
        w.setBackgroundColor(Color.WHITE);
        w.setWebViewClient(new WebViewClient() {
            boolean fired = false;
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return true; }
            @Override public void onPageFinished(WebView v, String url) { if (fired) return; fired = true; main.postDelayed(onReady, 250); }
        });
        w.loadDataWithBaseURL("about:blank", html, "text/html", "utf-8", null);
        return w;
    }
    void printHtml(String html, String title) {
        printView = offView(html, () -> {
            try {
                android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                String t = title == null || title.isEmpty() ? "QuanGia" : title;
                ownIntent = true;
                pm.print(t, printView.createPrintDocumentAdapter(t), new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
            } catch (Exception e) { Toast.makeText(this, "Máy không hỗ trợ in: " + e.getMessage(), Toast.LENGTH_LONG).show(); }
        });
    }
    void makePdf(String html, String name) {
        final File out = Files.outFile(this, name);
        if (out == null) { js("window.onPdf && onPdf(false," + JSONObject.quote(name) + ",'tên file')"); return; }
        printView = offView(html, () -> {
            android.print.PrintAttributes at = new android.print.PrintAttributes.Builder()
                    .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new android.print.PrintAttributes.Resolution("pdf", "pdf", 300, 300))
                    .setMinMargins(new android.print.PrintAttributes.Margins(400, 400, 400, 400)).build();
            android.print.PdfMaker.write(printView.createPrintDocumentAdapter(name), at, out, (ok, err) -> main.post(() ->
                    js("window.onPdf && onPdf(" + ok + "," + JSONObject.quote(name) + "," + JSONObject.quote(err == null ? "" : err) + ")")));
        });
    }
    /** Ảnh PNG bản nhắc nợ (gửi Zalo): dựng trang ở khổ điện thoại 440px CSS (bố cục thẻ, chữ to),
     *  rồi vẽ ra ảnh rộng 1080px. Bản dài: thu tỷ lệ cho vừa giới hạn chiều cao – không bao giờ cắt mất phần dưới. */
    void makePng(String html, String name) {
        final File out = Files.outFile(this, name);
        if (out == null) { js("window.onPng && onPng(false," + JSONObject.quote(name) + ",'tên file')"); return; }
        final float dens = getResources().getDisplayMetrics().density;
        final int W = Math.round(440 * dens);            // bề rộng view (px thật) = 440px CSS ở mọi máy
        final int OUT_W = 1080, MAX_H = 12000;
        final WebView[] hold = new WebView[1];
        hold[0] = offView(html, () -> {
            WebView w = hold[0];
            try {
                w.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
                w.layout(0, 0, W, Math.max(1, w.getMeasuredHeight()));
                main.postDelayed(() -> {
                    try {
                        w.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
                        int hv = Math.max(w.getMeasuredHeight(), Math.round(w.getContentHeight() * dens));
                        hv = Math.max(200, hv);
                        w.layout(0, 0, W, hv);
                        float k = (float) OUT_W / W;
                        if (hv * k > MAX_H) k = (float) MAX_H / hv;      // quá dài: thu nhỏ cả ảnh, giữ trọn nội dung
                        int bw = Math.max(1, Math.round(W * k)), bh = Math.max(1, Math.round(hv * k));
                        Bitmap bm = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
                        android.graphics.Canvas cv = new android.graphics.Canvas(bm);
                        cv.drawColor(Color.WHITE);
                        cv.scale(k, k);
                        w.draw(cv);
                        try (OutputStream os = new FileOutputStream(out)) { bm.compress(Bitmap.CompressFormat.PNG, 100, os); }
                        bm.recycle();
                        js("window.onPng && onPng(true," + JSONObject.quote(name) + ",'')");
                    } catch (Throwable e) { js("window.onPng && onPng(false," + JSONObject.quote(name) + "," + JSONObject.quote(String.valueOf(e.getMessage())) + ")"); }
                    w.destroy();
                }, 350);
            } catch (Throwable e) { js("window.onPng && onPng(false," + JSONObject.quote(name) + "," + JSONObject.quote(String.valueOf(e.getMessage())) + ")"); }
        });
    }

    void fileCb(String id, JSONObject f, String e) {
        js("window.onFile && onFile(" + JSONObject.quote(id) + "," + (f == null ? "null" : f.toString()) + "," + JSONObject.quote(e) + ")");
    }

    String displayName(Uri u) {
        try (android.database.Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {}
        String s = u.getLastPathSegment();
        return s == null ? "" : s;
    }

    /** Chép file vào thư mục hồ sơ riêng của app. Ảnh được thu nhỏ (cạnh dài ≤ 2000px) và xoay đúng chiều. */
    JSONObject importFile(Uri u, boolean cam) throws Exception {
        if (BUSY.get()) throw new Exception("Đang sao lưu/khôi phục – thử lại sau ít phút");
        String mime = cam ? "image/jpeg" : getContentResolver().getType(u);
        if (mime == null) mime = "";
        String orig = cam ? "Ảnh chụp" : displayName(u);
        String base = "f" + System.currentTimeMillis() + (int) (Math.random() * 900 + 100);
        File out;
        if (mime.startsWith("image/")) {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (InputStream in = getContentResolver().openInputStream(u)) { BitmapFactory.decodeStream(in, null, o); }
            if (o.outWidth <= 0) throw new Exception("Ảnh không đọc được");
            int sc = 1;
            while (Math.max(o.outWidth, o.outHeight) / (sc * 2) >= 2000) sc *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = sc;
            Bitmap bm;
            try (InputStream in = getContentResolver().openInputStream(u)) { bm = BitmapFactory.decodeStream(in, null, o2); }
            if (bm == null) throw new Exception("Ảnh không đọc được");
            int rot = 0;
            try (InputStream in = getContentResolver().openInputStream(u)) {
                int ori = new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL);
                rot = ori == ExifInterface.ORIENTATION_ROTATE_90 ? 90 : ori == ExifInterface.ORIENTATION_ROTATE_180 ? 180 : ori == ExifInterface.ORIENTATION_ROTATE_270 ? 270 : 0;
            } catch (Exception ignored) {}
            float k = Math.min(1f, 2000f / Math.max(bm.getWidth(), bm.getHeight()));
            if (rot != 0 || k < 1f) {
                Matrix m = new Matrix();
                m.postScale(k, k);
                m.postRotate(rot);
                Bitmap b2 = Bitmap.createBitmap(bm, 0, 0, bm.getWidth(), bm.getHeight(), m, true);
                if (b2 != bm) bm.recycle();
                bm = b2;
            }
            out = new File(Store.docsDir(this), base + ".jpg");
            try (OutputStream os = new FileOutputStream(out)) { bm.compress(Bitmap.CompressFormat.JPEG, 85, os); }
            bm.recycle();
            mime = "image/jpeg";
        } else {
            String ext = "pdf".equals(mime.replace("application/", "")) ? "pdf" : "bin";
            if (!"pdf".equals(ext)) {
                String n = orig.toLowerCase(Locale.US);
                int dot = n.lastIndexOf('.');
                if (dot > 0 && n.substring(dot + 1).matches("[a-z0-9]{1,5}")) ext = n.substring(dot + 1);
            }
            out = new File(Store.docsDir(this), base + "." + ext);
            long total = 0;
            try (InputStream in = getContentResolver().openInputStream(u); OutputStream os = new FileOutputStream(out)) {
                if (in == null) throw new Exception("Không đọc được file");
                byte[] buf = new byte[65536];
                int r;
                while ((r = in.read(buf)) > 0) {
                    os.write(buf, 0, r);
                    total += r;
                    if (total > 40_000_000) throw new Exception("File lớn hơn 40 MB");
                }
            } catch (Exception e) { out.delete(); throw e; }
        }
        if (cam) Files.capFile(this).delete();
        return new JSONObject().put("file", out.getName()).put("mime", mime).put("size", out.length()).put("name", orig);
    }

    /* ------------------------------ cầu nối với giao diện ------------------------------ */
    class Bridge {
        @JavascriptInterface public boolean isDark() { return dark(); }
        @JavascriptInterface public boolean sysDark() { return MainActivity.this.sysDark(); }
        @JavascriptInterface public String theme() { return themeMode(); }
        @JavascriptInterface public void setTheme(String m) {
            if (!"light".equals(m) && !"dark".equals(m)) m = "system";
            Store.prefs(MainActivity.this).edit().putString("theme", m).apply();
            main.post(MainActivity.this::applyBars);
        }
        @JavascriptInterface public String version() { return Updater.curName(MainActivity.this); }
        @JavascriptInterface public String load() { return Store.load(MainActivity.this); }
        /** Nguồn lần đọc: main | prev (bản chính hỏng, đang dùng bản trước) | none | broken. */
        @JavascriptInterface public String loadSrc() { return Store.lastSrc; }
        /** Kết quả xử lý khôi phục dở lần trước: none | finished | rolled_back | stuck. Đọc 1 lần. */
        @JavascriptInterface public String recoverState() {
            String r = Store.prefs(MainActivity.this).getString("rs_state", "none");
            if (!"stuck".equals(r)) Store.prefs(MainActivity.this).edit().remove("rs_state").apply();
            return r;
        }
        @JavascriptInterface public boolean busy() { return BUSY.get(); }
        @JavascriptInterface public boolean save(String json) {
            if (BUSY.get()) return false;                 // đang sao lưu/khôi phục: không ghi xen giữa giao dịch
            return Store.save(MainActivity.this, json);
        }
        @JavascriptInterface public String takeOpen() { String o = pendingOpen; pendingOpen = null; return o == null ? "" : o; }
        @JavascriptInterface public void toast(String m) { main.post(() -> Toast.makeText(MainActivity.this, m, Toast.LENGTH_SHORT).show()); }

        @JavascriptInterface public void schedule(String json) {
            new Thread(() -> Notify.schedule(MainActivity.this, json)).start();
        }
        @JavascriptInterface public boolean notifOk() {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        }
        @JavascriptInterface public void askNotif() {
            main.post(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                    ownIntent = true;
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTI);
                } else {
                    try {
                        ownIntent = true;
                        startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
                    } catch (Exception ignored) {}
                }
            });
        }
        @JavascriptInterface public void widget(String json) { new Thread(() -> Widgets.save(MainActivity.this, json)).start(); }
        @JavascriptInterface public String takeDone() { return Notify.takeDone(MainActivity.this); }
        @JavascriptInterface public void requeueDone(String json) {
            try { org.json.JSONArray q = new org.json.JSONArray(json); for (int i = 0; i < q.length(); i++) Notify.addDone(MainActivity.this, q.optString(i)); } catch (Exception ignored) {}
        }
        /** Báo thức đúng giờ (Android 12+ có thể bị tắt) – tắt thì nhắc có thể trễ, giao diện phải báo "Cần bật quyền" */
        @JavascriptInterface public boolean exactOk() {
            if (Build.VERSION.SDK_INT < 31) return true;
            android.app.AlarmManager am = (android.app.AlarmManager) getSystemService(ALARM_SERVICE);
            return am != null && am.canScheduleExactAlarms();
        }
        @JavascriptInterface public void askExact() {
            if (Build.VERSION.SDK_INT < 31) return;
            main.post(() -> { try { ownIntent = true; startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName()))); } catch (Exception ignored) {} });
        }
        @JavascriptInterface public boolean fsOk() {
            if (Build.VERSION.SDK_INT < 34) return true;
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            return nm == null || nm.canUseFullScreenIntent();
        }
        @JavascriptInterface public void askFs() {
            if (Build.VERSION.SDK_INT < 34) return;
            main.post(() -> {
                try { ownIntent = true; startActivity(new Intent(android.provider.Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName()))); }
                catch (Exception e) { toast("Anh vào Cài đặt → Ứng dụng → Quản Gia để cho phép hiện toàn màn hình"); }
            });
        }
        @JavascriptInterface public void testRing() {
            try {
                Notify.show(MainActivity.this, new JSONObject().put("key", "test_ring").put("title", "Chuông báo thử").put("text", "Đây là cách Quản Gia báo vào ngày đến hạn").put("ring", true));
            } catch (Exception ignored) {}
        }
        @JavascriptInterface public void testNotif() { Notify.show(MainActivity.this, "test", "Quản Gia", "Thông báo nhắc việc đang hoạt động."); }

        /* hồ sơ */
        @JavascriptInterface public void pickFile(String req, String kind) {
            main.post(() -> {
                fileReq = req;
                try {
                    if ("camera".equals(kind)) {
                        Uri u = Files.capUri(MainActivity.this);
                        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, u)
                                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startOwn(i, REQ_CAM);
                    } else {
                        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                        if ("image".equals(kind)) i.setType("image/*");
                        else { i.setType("*/*"); i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf"}); }
                        startOwn(i, REQ_FILE);
                    }
                } catch (Exception e) { fileCb(req, null, "camera".equals(kind) ? "Máy không mở được camera" : "Máy không có trình chọn file"); }
            });
        }
        @JavascriptInterface public String fileUrl(String name) {
            File f = Store.doc(MainActivity.this, name);
            return f == null ? "" : Uri.fromFile(f).toString();
        }
        @JavascriptInterface public void openFile(String name, String mime) {
            main.post(() -> {
                File f = Store.doc(MainActivity.this, name);
                if (f == null || !f.isFile()) { toast("Không tìm thấy file"); return; }
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(Files.docUri(MainActivity.this, name), mime == null || mime.isEmpty() ? "*/*" : mime)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { ownIntent = true; startActivity(Intent.createChooser(i, "Mở bằng")); } catch (Exception e) { toast("Máy không có app mở được file này"); }
            });
        }
        /* ---------- Kinh doanh: in / PDF / ảnh / chia sẻ (anh bấm mới gửi, app không tự gửi) ---------- */
        @JavascriptInterface public void printHtml(String html, String title) { main.post(() -> MainActivity.this.printHtml(html, title)); }
        @JavascriptInterface public void makePdf(String html, String name) { main.post(() -> MainActivity.this.makePdf(html, name)); }
        @JavascriptInterface public void makePng(String html, String name) { main.post(() -> MainActivity.this.makePng(html, name)); }
        @JavascriptInterface public void shareFile(String name, String mime) {
            main.post(() -> {
                File f = Files.outFile(MainActivity.this, name);
                if (f == null || !f.isFile()) { toast("Không tìm thấy file vừa tạo"); return; }
                Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, Files.outUri(MainActivity.this, name)).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { ownIntent = true; startActivity(Intent.createChooser(i, "Gửi cho khách qua")); } catch (Exception e) { toast("Máy không có app để chia sẻ"); }
            });
        }
        /** Gửi các chứng từ anh đã chọn từng tệp */
        @JavascriptInterface public void shareFiles(String json) {
            main.post(() -> {
                ArrayList<Uri> us = new ArrayList<>();
                try { org.json.JSONArray a = new org.json.JSONArray(json); for (int k = 0; k < a.length(); k++) { String n = a.getString(k); File f = Store.doc(MainActivity.this, n); if (f != null && f.isFile()) us.add(Files.docUri(MainActivity.this, n)); } } catch (Exception ignored) {}
                if (us.isEmpty()) { toast("Không tìm thấy tệp"); return; }
                Intent i = new Intent(us.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE).setType("*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                if (us.size() == 1) i.putExtra(Intent.EXTRA_STREAM, us.get(0)); else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, us);
                try { ownIntent = true; startActivity(Intent.createChooser(i, "Gửi chứng từ qua")); } catch (Exception e) { toast("Máy không có app để chia sẻ"); }
            });
        }
        @JavascriptInterface public void shareText(String text) {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                try { ownIntent = true; startActivity(Intent.createChooser(i, "Gửi cho khách qua")); } catch (Exception e) { toast("Máy không có app để chia sẻ"); }
            });
        }
        @JavascriptInterface public void copyText(String text) {
            main.post(() -> {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                if (cm != null) cm.setPrimaryClip(android.content.ClipData.newPlainText("Quản Gia", text));
            });
        }
        @JavascriptInterface public long freeSpace() { try { return getFilesDir().getUsableSpace(); } catch (Exception e) { return Long.MAX_VALUE; } }
        @JavascriptInterface public void deleteFile(String name) {
            if (BUSY.get()) return;                          // không xóa tệp giữa giao dịch khôi phục
            File f = Store.doc(MainActivity.this, name);
            if (f != null) f.delete();
        }
        /** Thêm ô "Ghi chi phí" vào bảng kéo thông báo (Android 13+ hỏi trực tiếp; máy cũ trả "manual"). */
        @JavascriptInterface public String addTile() {
            if (Build.VERSION.SDK_INT < 33) return "manual";
            try {
                android.app.StatusBarManager sbm = getSystemService(android.app.StatusBarManager.class);
                if (sbm == null) return "manual";
                sbm.requestAddTileService(new android.content.ComponentName(MainActivity.this, QuickTile.class), getString(R.string.tile),
                        android.graphics.drawable.Icon.createWithResource(MainActivity.this, R.drawable.ic_tile), getMainExecutor(),
                        r -> js("window.onTileResult && onTileResult(" + r + ")"));
                return "asked";
            } catch (Exception e) { return "manual"; }
        }
        /** Ghim nút "Ghi chi phí" ra màn hình chính */
        @JavascriptInterface public String pinShortcut() {
            try {
                android.content.pm.ShortcutManager sm = getSystemService(android.content.pm.ShortcutManager.class);
                if (sm == null || !sm.isRequestPinShortcutSupported()) return "no";
                Intent i = new Intent(MainActivity.this, MainActivity.class).setAction("vn.tomtom.quangia.PIN_newExp").putExtra("open", "newExp");
                android.content.pm.ShortcutInfo si = new android.content.pm.ShortcutInfo.Builder(MainActivity.this, "pin_newExp")
                        .setShortLabel(getString(R.string.sc_exp)).setLongLabel(getString(R.string.sc_exp_long))
                        .setIcon(android.graphics.drawable.Icon.createWithResource(MainActivity.this, R.drawable.sc_plus)).setIntent(i).build();
                return sm.requestPinShortcut(si, null) ? "asked" : "no";
            } catch (Exception e) { return "no"; }
        }
        @JavascriptInterface public void dial(String number) {
            String n = number == null ? "" : number.replaceAll("[^0-9+*#]", "");
            if (n.isEmpty()) return;
            main.post(() -> {
                try { ownIntent = true; startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(n)))); } catch (Exception ignored) {}
            });
        }

        /* giọng nói */
        @JavascriptInterface public void voice() {
            main.post(() -> {
                Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
                        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "vi-VN")
                        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Nói khoản chi hoặc việc cần nhắc")
                        .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                try { startOwn(i, REQ_VOICE); }
                catch (Exception e) { js("window.onVoice && onVoice(null)"); }
            });
        }

        /* khóa app */
        @JavascriptInterface public boolean lockOn() { return MainActivity.this.lockOn(); }
        /** Khi bật khóa app: mặc định che số tiền/tên việc trên widget và màn hình khóa; anh có thể chọn hiện */
        @JavascriptInterface public boolean showPriv() { return Store.prefs(MainActivity.this).getBoolean("w_show", false); }
        @JavascriptInterface public void setShowPriv(boolean on) {
            Store.prefs(MainActivity.this).edit().putBoolean("w_show", on).putBoolean("n_show", on).apply();
            Widgets.updateAll(MainActivity.this);
        }
        @JavascriptInterface public String setLock(boolean on) {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (on && (km == null || !km.isDeviceSecure())) return "Máy chưa đặt khóa màn hình (vân tay/mật khẩu). Anh đặt khóa màn hình trước rồi bật lại.";
            Store.prefs(MainActivity.this).edit().putBoolean("lock", on).apply();
            return "";
        }

        /* sao lưu */
        @JavascriptInterface public void backupSave(String pw) {
            if (BUSY.get()) { bkCb(err("Đang sao lưu/khôi phục – chờ xong")); return; }
            main.post(() -> {
                bkPw = pw == null ? "" : pw;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, Backup.fileName());
                try { startOwn(i, REQ_BK_SAVE); } catch (Exception e) { bkCb(err("Máy không có trình chọn nơi lưu file")); }
            });
        }
        @JavascriptInterface public void backupOpen() {
            if (BUSY.get()) { bkCb(err("Đang sao lưu/khôi phục – chờ xong")); return; }
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startOwn(i, REQ_BK_OPEN); } catch (Exception e) { bkCb(err("Máy không có trình chọn file")); }
            });
        }
        /** Bước 1: giải nén + kiểm, trả dữ liệu để xem trước. Chưa thay gì. */
        @JavascriptInterface public void backupPrepare(String pw) {
            if (!BUSY.compareAndSet(false, true)) { bkCb(err("Đang sao lưu/khôi phục – chờ xong")); return; }
            new Thread(() -> {
                try {
                    JSONObject r = Backup.prepare(MainActivity.this, pw);
                    bkCb(r.put("stage", "preview").toString());
                } catch (Exception e) {
                    String m = e.getMessage();
                    if ("NEED_PW".equals(m)) bkCb("{\"stage\":\"needpw\"}");
                    else if ("BAD_PW".equals(m)) bkCb("{\"stage\":\"badpw\"}");
                    else bkCb(err(m));
                } finally { BUSY.set(false); }
            }).start();
        }
        /** Bước 2: anh đã xem trước + đồng ý → thay nguyên khối. */
        @JavascriptInterface public void backupCommit() {
            if (!BUSY.compareAndSet(false, true)) { bkCb(err("Đang sao lưu/khôi phục – chờ xong")); return; }
            new Thread(() -> {
                try {
                    Backup.commit(MainActivity.this);
                    BUSY.set(false);
                    bkCb("{\"stage\":\"restored\"}");
                } catch (Exception e) {
                    BUSY.set(false);
                    bkCb(err(e.getMessage()));
                }
            }).start();
        }
        /** Xuất bản cứu hộ: nén NGUYÊN TRẠNG mọi tệp dữ liệu (kể cả bản hỏng, bản dở) để chuyên gia/anh cứu sau. Không sửa gì. */
        @JavascriptInterface public void rescueExport() {
            main.post(() -> {
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("application/zip").putExtra(Intent.EXTRA_TITLE, "QuanGia_cuuho_" + System.currentTimeMillis() + ".zip");
                try { startOwn(i, REQ_RESCUE); } catch (Exception ignored) {}
            });
        }
        @JavascriptInterface public void backupDiscard() { if (!BUSY.get()) Backup.discard(MainActivity.this); }
        /** Thế hệ sổ: tăng mỗi lần khôi phục – JS dùng để cách ly nháp của sổ cũ */
        @JavascriptInterface public int zoomPref() { return Store.prefs(MainActivity.this).getInt("zoom", 0); }
        @JavascriptInterface public int zoomNow() { return zoom(); }
        @JavascriptInterface public void setZoom(int z) {
            Store.prefs(MainActivity.this).edit().putInt("zoom", z <= 0 ? 0 : Math.max(85, Math.min(200, z))).apply();
            main.post(() -> { if (web != null) web.getSettings().setTextZoom(zoom()); });
        }
        @JavascriptInterface public long bookGen() { return Notify.gen(MainActivity.this); }
        @JavascriptInterface public int bkFiles() { return Store.prefs(MainActivity.this).getInt("bk_files", -1); }
        @JavascriptInterface public long lastBackup() { return Store.prefs(MainActivity.this).getLong("bk_last", 0); }

        /* cập nhật */
        @JavascriptInterface public String updInfo() { return Updater.info(MainActivity.this); }
        @JavascriptInterface public void updCheck() {
            new Thread(() -> { String r = Updater.check(MainActivity.this); js("window.onUpd && onUpd(" + r + ")"); }).start();
        }
        @JavascriptInterface public void updDownload() { Updater.downloadAsync(MainActivity.this); }
        @JavascriptInterface public String updState() { return Updater.state(); }
        @JavascriptInterface public String updInstall() {
            final String[] r = {""};
            ownIntent = true;
            r[0] = Updater.install(MainActivity.this);
            return r[0];
        }
    }
}
