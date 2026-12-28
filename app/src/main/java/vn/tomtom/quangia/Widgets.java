package vn.tomtom.quangia;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Widget màn hình chính. Giao diện app tính sẵn số liệu (tổng chi tháng, việc sắp hạn) và gửi sang;
 *  widget chỉ hiển thị, số ngày còn lại được tính lại mỗi lần cập nhật (vài giờ/lần và khi mở app). */
public final class Widgets {
    private Widgets() {}

    public static class Month extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updateAll(c); }
    }
    public static class Due extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updateAll(c); }
    }
    public static class Quick extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { updateAll(c); }
    }

    static void save(Context c, String json) {
        Store.prefs(c).edit().putString("widget", json == null ? "{}" : json).apply();
        updateAll(c);
    }

    static JSONObject data(Context c) {
        try { return new JSONObject(Store.prefs(c).getString("widget", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static PendingIntent open(Context c, String what, int req) {
        Intent i = new Intent(c, MainActivity.class).setAction("vn.tomtom.quangia.W_" + what)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open", what);
        return PendingIntent.getActivity(c, 500 + req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String fmt(long n) {
        String s = String.valueOf(Math.abs(n));
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            if (i > 0 && (s.length() - i) % 3 == 0) b.append('.');
            b.append(s.charAt(i));
        }
        return (n < 0 ? "-" : "") + b;
    }

    static int curYm() { Calendar k = Calendar.getInstance(); return k.get(Calendar.YEAR) * 100 + k.get(Calendar.MONTH) + 1; }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return;
        JSONObject d = data(c);
        try {
            int[] a = m.getAppWidgetIds(new ComponentName(c, Month.class));
            if (a.length > 0) { RemoteViews v = month(c, d); for (int id : a) m.updateAppWidget(id, v); }
            int[] b = m.getAppWidgetIds(new ComponentName(c, Due.class));
            if (b.length > 0) { RemoteViews v = due(c, d); for (int id : b) m.updateAppWidget(id, v); }
            int[] q = m.getAppWidgetIds(new ComponentName(c, Quick.class));
            if (q.length > 0) { RemoteViews v = quick(c, d); for (int id : q) m.updateAppWidget(id, v); }
        } catch (Exception ignored) {}
    }

    /** Số liệu tháng còn đúng không (widget được cập nhật trong tháng hiện tại). */
    static boolean fresh(JSONObject d) { return d.optInt("ym") == curYm(); }

    /** Bật khóa app và chưa chọn "hiện số trên widget" → che số tiền, tên việc. */
    static boolean hidden(Context c) { return Store.prefs(c).getBoolean("lock", false) && !Store.prefs(c).getBoolean("w_show", false); }

    static String stamp(JSONObject d) {
        long ts = d.optLong("ts", 0);
        return ts <= 0 ? "" : "Cập nhật " + new java.text.SimpleDateFormat("HH:mm dd/MM", java.util.Locale.US).format(new java.util.Date(ts));
    }

    static RemoteViews month(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_month);
        boolean ok = fresh(d);
        int mo = Calendar.getInstance().get(Calendar.MONTH) + 1;
        v.setTextViewText(R.id.w_label, "CHI PHÍ THÁNG " + mo);
        boolean hide = hidden(c);
        if (hide) ok = false;
        v.setTextViewText(R.id.w_total, hide ? "••• đ" : ok ? fmt(d.optLong("total")) + " đ" : "—");   // chưa cập nhật: KHÔNG hiện 0đ như số thật
        long prev = d.optLong("prev");
        String upto = d.optString("upto", "");
        if (ok && !upto.isEmpty()) {
            // tháng đang chạy: không so % với cả tháng trước (dễ hiểu nhầm là tiết kiệm)
            v.setViewVisibility(R.id.w_pct, View.VISIBLE);
            v.setTextViewText(R.id.w_pct, upto);
            v.setTextColor(R.id.w_pct, c.getColor(R.color.w_gray));
            v.setInt(R.id.w_pct, "setBackgroundResource", R.drawable.w_b_gray);
        } else if (ok && prev > 0) {
            long p = Math.round((d.optLong("total") - prev) * 100.0 / prev);
            v.setViewVisibility(R.id.w_pct, View.VISIBLE);
            v.setTextViewText(R.id.w_pct, (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + Math.abs(p) + "%");
            v.setTextColor(R.id.w_pct, c.getColor(p > 0 ? R.color.w_red : R.color.w_green));
            v.setInt(R.id.w_pct, "setBackgroundResource", p > 0 ? R.drawable.w_b_red : R.drawable.w_b_green);
        } else v.setViewVisibility(R.id.w_pct, View.GONE);
        JSONArray g = ok ? d.optJSONArray("groups") : null;
        v.setImageViewBitmap(R.id.w_bar, bar(g, d.optLong("total")));
        SpannableStringBuilder sb = new SpannableStringBuilder();
        if (ok) sb.append("Đã trả ").append(d.optString("paidS", "0"));
        if (g != null) for (int i = 0; i < Math.min(2, g.length()); i++) {
            JSONObject o = g.optJSONObject(i);
            if (o == null) continue;
            if (sb.length() > 0) sb.append("   ");
            int st = sb.length();
            sb.append("● ");
            sb.setSpan(new ForegroundColorSpan(color(o.optString("c"))), st, sb.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            sb.append(o.optString("n")).append(" ").append(o.optString("s"));
        }
        if (hide) sb.append("Đang khóa – mở Quản Gia để xem");
        else if (!ok) sb.append("Chưa cập nhật – mở Quản Gia");
        else { String st = stamp(d); if (!st.isEmpty()) sb.append("   ").append(st); }
        v.setTextViewText(R.id.w_legend, sb);
        v.setOnClickPendingIntent(R.id.w_root, open(c, "stats", 1));
        v.setOnClickPendingIntent(R.id.w_add, open(c, "newExp", 2));
        v.setOnClickPendingIntent(R.id.w_mic, open(c, "voice", 3));
        v.setOnClickPendingIntent(R.id.w_rem, open(c, "newRem", 4));
        return v;
    }

    static int color(String hex) { try { return Color.parseColor(hex); } catch (Exception e) { return 0xFF8E8E93; } }

    static Bitmap bar(JSONArray g, long total) {
        int w = 600, h = 14;
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(0x268E8E93);
        cv.drawRoundRect(new RectF(0, 0, w, h), h / 2f, h / 2f, p);
        if (g == null || total <= 0) return b;
        float x = 0;
        cv.save();
        android.graphics.Path clip = new android.graphics.Path();
        clip.addRoundRect(new RectF(0, 0, w, h), h / 2f, h / 2f, android.graphics.Path.Direction.CW);
        cv.clipPath(clip);
        for (int i = 0; i < g.length(); i++) {
            JSONObject o = g.optJSONObject(i);
            if (o == null) continue;
            float ww = (float) (o.optLong("v") * 1.0 / total * w);
            p.setColor(color(o.optString("c")));
            cv.drawRect(x, 0, Math.min(w, x + ww - 3), h, p);
            x += ww;
        }
        cv.restore();
        return b;
    }

    static final int[] ROWS = {R.id.r1, R.id.r2, R.id.r3, R.id.r4};
    static final int[] DOTS = {R.id.r1_dot, R.id.r2_dot, R.id.r3_dot, R.id.r4_dot};
    static final int[] TS = {R.id.r1_t, R.id.r2_t, R.id.r3_t, R.id.r4_t};
    static final int[] BS = {R.id.r1_b, R.id.r2_b, R.id.r3_b, R.id.r4_b};

    static RemoteViews due(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_due);
        float fs = c.getResources().getConfiguration().fontScale;
        v.setTextViewTextSize(R.id.w_dlabel, android.util.TypedValue.COMPLEX_UNIT_DIP, Math.min(11f * fs, 13f));
        JSONArray ups = d.optJSONArray("ups");
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, 0); t.set(Calendar.MINUTE, 0); t.set(Calendar.SECOND, 0); t.set(Calendar.MILLISECOND, 0);
        long today = t.getTimeInMillis();
        int n = 0;
        if (hidden(c)) ups = null;                              // khóa app: không lộ tên việc/số tiền trên màn hình chính
        if (ups != null) for (int i = 0; i < ups.length() && n < ROWS.length; i++) {
            JSONObject o = ups.optJSONObject(i);
            if (o == null) continue;
            String txt = o.optString("txt"), lv = o.optString("lv", "green"), due = o.optString("due");
            if (!due.isEmpty()) {
                try {
                    String[] p = due.split("-");
                    Calendar k = Calendar.getInstance();
                    k.set(Integer.parseInt(p[0]), Integer.parseInt(p[1]) - 1, Integer.parseInt(p[2]), 0, 0, 0);
                    k.set(Calendar.MILLISECOND, 0);
                    long days = Math.round((k.getTimeInMillis() - today) / 86400000.0);
                    if (days < -30) continue;
                    txt = days < 0 ? "Quá " + (-days) + " ngày" : days == 0 ? "Hôm nay" : days == 1 ? "Ngày mai" : days <= 60 ? "Còn " + days + " ngày" : "Còn " + Math.round(days / 30.0) + " tháng";
                    lv = days <= 7 ? "red" : days <= 30 ? "amber" : "green";
                } catch (Exception ignored) {}
            }
            v.setViewVisibility(ROWS[n], View.VISIBLE);
            // chữ hệ thống lớn: phóng theo cỡ chữ máy nhưng có trần, để 4 dòng việc không chồng lên nhau trong khung widget
            v.setTextViewTextSize(TS[n], android.util.TypedValue.COMPLEX_UNIT_DIP, Math.min(14f * fs, 16f));
            v.setTextViewTextSize(BS[n], android.util.TypedValue.COMPLEX_UNIT_DIP, Math.min(11.5f * fs, 13f));
            v.setTextViewText(TS[n], o.optString("t"));
            v.setTextViewText(BS[n], txt);
            int col = c.getColor("red".equals(lv) ? R.color.w_red : "amber".equals(lv) ? R.color.w_amber : R.color.w_green);
            v.setTextColor(BS[n], col);
            v.setInt(BS[n], "setBackgroundResource", "red".equals(lv) ? R.drawable.w_b_red : "amber".equals(lv) ? R.drawable.w_b_amber : R.drawable.w_b_green);
            v.setImageViewResource(DOTS[n], "red".equals(lv) ? R.drawable.w_dot_red : "amber".equals(lv) ? R.drawable.w_dot_amber : R.drawable.w_dot_green);
            n++;
        }
        for (int i = n; i < ROWS.length; i++) v.setViewVisibility(ROWS[i], View.GONE);
        v.setViewVisibility(R.id.w_empty, n == 0 ? View.VISIBLE : View.GONE);
        if (hidden(c)) v.setTextViewText(R.id.w_empty, "Đang khóa – mở Quản Gia để xem");
        v.setOnClickPendingIntent(R.id.w_root, open(c, "due", 5));
        v.setOnClickPendingIntent(R.id.w_add, open(c, "newRem", 6));
        return v;
    }

    static RemoteViews quick(Context c, JSONObject d) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_quick);
        int mo = Calendar.getInstance().get(Calendar.MONTH) + 1;
        v.setTextViewText(R.id.w_label, "Chi phí T" + mo);
        long tot = d.optLong("total");
        v.setTextViewText(R.id.w_total, hidden(c) ? "•••" : !fresh(d) ? "—" : tot >= 1_000_000_000 ? String.format(java.util.Locale.US, "%.1f tỷ", tot / 1e9).replace('.', ',').replace(",0 tỷ", " tỷ") : tot >= 1_000_000 ? String.format(java.util.Locale.US, "%.1f tr", tot / 1e6).replace('.', ',').replace(",0 tr", " tr") : fmt(tot) + " đ");
        v.setOnClickPendingIntent(R.id.w_open, open(c, "stats", 7));
        v.setOnClickPendingIntent(R.id.w_root, open(c, "stats", 7));
        v.setOnClickPendingIntent(R.id.w_add, open(c, "newExp", 8));
        v.setOnClickPendingIntent(R.id.w_mic, open(c, "voice", 9));
        return v;
    }
}
