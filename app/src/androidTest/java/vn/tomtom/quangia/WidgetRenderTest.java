package vn.tomtom.quangia;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.text.Layout;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;

import java.io.File;
import java.io.FileOutputStream;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/**
 * Vẽ thử 3 widget (quick / month / due) bằng đúng mã Widgets.java với DỮ LIỆU GIẢ: sáng/tối × chữ 100%/200% × cỡ tối thiểu/mặc định,
 * số tiền đến hàng trăm tỷ, tên việc dài. Kiểm từng chữ: bị cắt (…) / tràn khung / mất số tiền. Ảnh lưu ra thư mục ngoài của app để kéo về.
 * Chỉ chạy khi kiểm thử (androidTest) – không nằm trong APK phát hành.
 */
public class WidgetRenderTest {
    static final String TAG = "WTEST";

    static JSONObject data() throws Exception {
        Calendar k = Calendar.getInstance();
        JSONObject d = new JSONObject();
        d.put("ym", k.get(Calendar.YEAR) * 100 + k.get(Calendar.MONTH) + 1);
        d.put("total", 123_456_789_012L);
        d.put("prev", 100_000_000_000L);
        d.put("paidS", "120,5 tỷ");   // app gửi dạng rút gọn (QG.fmtShort)
        d.put("ts", System.currentTimeMillis());
        JSONArray g = new JSONArray();
        String[][] gs = {{"Học phí", "#5856D6", "45 tỷ"}, {"Sinh hoạt gia đình", "#FF9500", "38,5 tỷ"}, {"Xe", "#0A84FF", "25 tỷ"}, {"Nhà", "#34C759", "15 tỷ"}};
        long[] vs = {45_000_000_000L, 38_456_789_012L, 25_000_000_000L, 15_000_000_000L};
        for (int i = 0; i < gs.length; i++) g.put(new JSONObject().put("n", gs[i][0]).put("c", gs[i][1]).put("s", gs[i][2]).put("v", vs[i]));
        d.put("groups", g);
        JSONArray ups = new JSONArray();
        String[] names = {"Đóng học phí học kỳ 2 – Bé Na trường Quốc tế", "Gia hạn đăng kiểm xe ô tô 7 chỗ", "Thanh toán tiền điện nước nhà Quận 7", "Bảo hiểm sức khỏe gia đình"};
        String[] lv = {"red", "red", "amber", "green"};
        for (int i = 0; i < names.length; i++) ups.put(new JSONObject().put("t", names[i]).put("txt", i == 0 ? "Quá 3 ngày" : i == 1 ? "Còn 550 km" : "Còn " + (i * 9) + " ngày").put("lv", lv[i]));
        d.put("ups", ups);
        return d;
    }

    static void walk(View v, List<TextView> out) {
        if (v instanceof TextView) out.add((TextView) v);
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) walk(((ViewGroup) v).getChildAt(i), out);
    }

    @Test
    public void render() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File dir = app.getExternalFilesDir("wtest"); dir.mkdirs();
        JSONObject d = data();
        float dens = app.getResources().getDisplayMetrics().density;
        String[] kinds = {"quick", "month", "due"};
        int[][][] sizes = {{{140, 50}, {160, 60}, {250, 110}}, {{180, 110}, {250, 140}, {320, 180}}, {{180, 120}, {250, 140}, {320, 200}}};
        int bad = 0, total = 0;
        for (boolean night : new boolean[]{false, true}) for (float fs : new float[]{1f, 1.3f, 2f}) {
            Configuration cf = new Configuration(app.getResources().getConfiguration());
            cf.uiMode = (cf.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | (night ? Configuration.UI_MODE_NIGHT_YES : Configuration.UI_MODE_NIGHT_NO);
            cf.fontScale = fs;
            Context c = app.createConfigurationContext(cf);
            for (int w = 0; w < kinds.length; w++) for (int[] sz : sizes[w]) {
                RemoteViews rv = w == 0 ? Widgets.quick(c, d) : w == 1 ? Widgets.month(c, d) : Widgets.due(c, d);
                FrameLayout host = new FrameLayout(c);
                View v = rv.apply(c, host);
                int W = Math.round(sz[0] * dens), H = Math.round(sz[1] * dens);
                v.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(H, View.MeasureSpec.EXACTLY));
                v.layout(0, 0, W, H);
                Bitmap bm = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
                new Canvas(bm).drawColor(night ? 0xFF000000 : 0xFFDDE3EA);
                v.draw(new Canvas(bm));
                String name = kinds[w] + "_" + (night ? "toi" : "sang") + "_chu" + Math.round(fs * 100) + "_" + sz[0] + "x" + sz[1];
                try (FileOutputStream o = new FileOutputStream(new File(dir, name + ".png"))) { bm.compress(Bitmap.CompressFormat.PNG, 100, o); }
                // app bị gỡ sau bài kiểm nên ảnh trong thư mục app mất – in thêm ra logcat (base64, chia đoạn) để quy trình ghép lại
                java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream(); bm.compress(Bitmap.CompressFormat.PNG, 100, bo);
                String b64 = android.util.Base64.encodeToString(bo.toByteArray(), android.util.Base64.NO_WRAP);
                for (int i = 0; i < b64.length(); i += 3000) Log.i("WIMG", name + " " + b64.substring(i, Math.min(b64.length(), i + 3000)));
                List<TextView> tv = new ArrayList<>(); walk(v, tv);
                StringBuilder issues = new StringBuilder();
                for (TextView t : tv) {
                    if (t.getVisibility() != View.VISIBLE || t.getText().length() == 0) continue;
                    Layout l = t.getLayout();
                    int[] p = new int[2]; int[] r = new int[2]; t.getLocationInWindow(p); v.getLocationInWindow(r);
                    boolean money = t.getText().toString().matches(".*\\d.*") && (t.getText().toString().contains("đ") || t.getText().toString().contains("tr") || t.getText().toString().contains("%"));
                    if (l != null) for (int i = 0; i < l.getLineCount(); i++) if (l.getEllipsisCount(i) > 0) { issues.append(" [cắt …: ").append(t.getText()).append("]"); break; }
                    if (l != null && l.getHeight() > t.getHeight() - t.getPaddingTop() - t.getPaddingBottom() + 2) issues.append(" [tràn dọc: ").append(t.getText()).append("]");
                    if (l != null && money && l.getLineCount() > 1 && t.getMaxLines() == 1) issues.append(" [số bị bẻ: ").append(t.getText()).append("]");
                    if (t.getBottom() + (p[1] - r[1] - t.getTop()) > H + 1 || t.getHeight() == 0) issues.append(" [ra ngoài khung: ").append(t.getText()).append("]");
                }
                total++;
                String res = issues.length() == 0 ? "OK" : "CHU_Y" + issues;
                if (issues.length() > 0) bad++;
                Log.i(TAG, name + " " + res);
            }
        }
        Log.i(TAG, "TONG " + total + " anh, " + bad + " anh co chu bi cat/tran");
    }
}
