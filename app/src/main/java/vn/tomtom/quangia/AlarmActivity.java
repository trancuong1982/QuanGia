package vn.tomtom.quangia;

import android.app.Activity;
import android.app.KeyguardManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.Calendar;

/** Màn hình chuông báo toàn màn hình (hiện cả khi khóa máy) vào ngày đến hạn.
 *  Âm thanh do thông báo kênh "Chuông báo" phát; bấm Đã xong / Nhắc lại sẽ tắt chuông. */
public class AlarmActivity extends Activity {
    static final String ACTION_CLOSE = "vn.tomtom.quangia.AL_CLOSE";
    static final String[] THU = {"Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"};
    private final BroadcastReceiver closer = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { finish(); } };
    private JSONObject o;

    static void close(Context c) { c.sendBroadcast(new Intent(ACTION_CLOSE).setPackage(c.getPackageName())); }

    float dp(float v) { return TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    TextView tv(String s, float sp, int style, int color) {
        TextView t = new TextView(this);
        t.setText(s); t.setTextSize(sp); t.setTextColor(color); t.setGravity(Gravity.CENTER);
        t.setTypeface(Typeface.create("sans-serif", style));
        return t;
    }

    Button btn(String s, int bg, int fg) {
        Button b = new Button(this);
        b.setText(s); b.setAllCaps(false); b.setTextColor(fg); b.setTextSize(17); b.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable g = new GradientDrawable(); g.setColor(bg); g.setCornerRadius(dp(18)); b.setBackground(g);
        b.setPadding((int) dp(12), (int) dp(14), (int) dp(12), (int) dp(14));
        b.setStateListAnimator(null);
        return b;
    }

    @Override protected void onCreate(Bundle s) {
        super.onCreate(s);
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(0xFF06402F);
        getWindow().setNavigationBarColor(0xFF0A5A44);

        try { o = new JSONObject(getIntent().getStringExtra("json")); } catch (Exception e) { o = new JSONObject(); }
        String title = o.optString("title", "Quản Gia"), text = o.optString("text", "");

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, new int[]{0xFF06402F, 0xFF0A5A44, 0xFF0E7C5E}));
        int pad = (int) dp(24);
        root.setPadding(pad, (int) dp(56), pad, (int) dp(32));

        Calendar k = Calendar.getInstance();
        root.addView(tv(THU[k.get(Calendar.DAY_OF_WEEK) - 1] + ", " + k.get(Calendar.DAY_OF_MONTH) + " tháng " + (k.get(Calendar.MONTH) + 1), 16, Typeface.NORMAL, 0xD9FFFFFF));
        root.addView(tv(String.format(java.util.Locale.US, "%02d:%02d", k.get(Calendar.HOUR_OF_DAY), k.get(Calendar.MINUTE)), 72, Typeface.NORMAL, Color.WHITE));

        TextView ic = tv("🔔", 48, Typeface.NORMAL, Color.WHITE);
        GradientDrawable c = new GradientDrawable(); c.setShape(GradientDrawable.OVAL); c.setColor(0xFFFFB300); c.setStroke((int) dp(10), 0x40FFB300);
        ic.setBackground(c);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams((int) dp(120), (int) dp(120));
        lp.topMargin = (int) dp(28); lp.bottomMargin = (int) dp(24);
        root.addView(ic, lp);

        TextView k1 = tv("NHẮC VIỆC", 13, Typeface.BOLD, 0xFFFFD36B); k1.setLetterSpacing(.15f); root.addView(k1);
        TextView nm = tv(title, 26, Typeface.BOLD, Color.WHITE); nm.setPadding(0, (int) dp(8), 0, 0); root.addView(nm);
        if (!text.isEmpty()) { TextView d = tv(text, 16, Typeface.NORMAL, 0xE6FFFFFF); d.setPadding(0, (int) dp(8), 0, 0); root.addView(d); }

        View sp = new View(this);
        root.addView(sp, new LinearLayout.LayoutParams(1, 0, 1f));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        Button bs = btn("Nhắc lại 10 phút", 0x33FFFFFF, Color.WHITE);
        Button bo = btn("Mở app", 0x33FFFFFF, Color.WHITE);
        row.addView(bs, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
        LinearLayout.LayoutParams p2 = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        p2.leftMargin = (int) dp(12);
        row.addView(bo, p2);
        root.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        Button done = btn(o.optString("rid").isEmpty() ? "Tắt chuông" : "✓  Đã xong", Color.WHITE, 0xFF0A5A44);
        done.setTextSize(19);
        LinearLayout.LayoutParams p3 = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) dp(64));
        p3.topMargin = (int) dp(14);
        root.addView(done, p3);

        bs.setOnClickListener(v -> { stopRing(); Notify.snooze(this, o, 10); finish(); });
        done.setOnClickListener(v -> { stopRing(); if (o.optLong("gen", 0) == Notify.gen(this)) Notify.addDone(this, o.optString("rid")); finish(); });
        bo.setOnClickListener(v -> {
            stopRing();
            startActivity(new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP).putExtra("open", "today"));
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) km.requestDismissKeyguard(this, null);
            finish();
        });

        setContentView(root);
        IntentFilter f = new IntentFilter(ACTION_CLOSE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED); else registerReceiver(closer, f);
    }

    void stopRing() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(Notify.code(o.optString("key", "x")));
    }

    @Override public void onBackPressed() { /* chọn Đã xong hoặc Nhắc lại */ }

    @Override protected void onDestroy() { try { unregisterReceiver(closer); } catch (Exception ignored) {} super.onDestroy(); }
}
