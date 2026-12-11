package vn.tomtom.quangia;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Thông báo nhắc việc. Giao diện tính sẵn danh sách lần nhắc sắp tới [{key, at, title, text}],
 *  phần này đặt báo thức hệ thống cho từng lần và hiện thông báo khi đến giờ. Khởi động lại máy → đặt lại (BootReceiver). */
public class Notify extends BroadcastReceiver {
    static final String CH = "nhac_viec";
    static final int MAX = 60;

    static void channel(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CH) != null) return;
        NotificationChannel ch = new NotificationChannel(CH, "Nhắc việc & đến hạn", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("Nhắc đóng tiền, đăng kiểm, bảo dưỡng, hết bảo hành…");
        nm.createNotificationChannel(ch);
    }

    static int code(String key) { return 1000 + (key.hashCode() & 0x3FFFFFFF) % 1_000_000; }

    static PendingIntent pi(Context c, String key, String title, String text) {
        Intent i = new Intent(c, Notify.class).setAction("vn.tomtom.quangia.NHAC." + key)
                .putExtra("key", key).putExtra("title", title).putExtra("text", text);
        return PendingIntent.getBroadcast(c, code(key), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Hủy các lần nhắc cũ rồi đặt danh sách mới. Lưu lại để đặt lại sau khi khởi động máy. */
    static synchronized void schedule(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            JSONArray old = new JSONArray(Store.prefs(c).getString("alarms", "[]"));
            for (int i = 0; i < old.length(); i++) {
                JSONObject o = old.getJSONObject(i);
                am.cancel(pi(c, o.optString("key"), o.optString("title"), o.optString("text")));
            }
        } catch (Exception ignored) {}
        JSONArray keep = new JSONArray();
        try {
            JSONArray a = new JSONArray(json == null ? "[]" : json);
            long now = System.currentTimeMillis();
            for (int i = 0; i < a.length() && keep.length() < MAX; i++) {
                JSONObject o = a.getJSONObject(i);
                long at = o.optLong("at");
                String key = o.optString("key");
                if (at <= now || key.isEmpty()) continue;
                PendingIntent p = pi(c, key, o.optString("title"), o.optString("text"));
                boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
                try {
                    if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                    else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                } catch (SecurityException se) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
                }
                keep.put(o);
            }
        } catch (Exception ignored) {}
        Store.prefs(c).edit().putString("alarms", keep.toString()).apply();
    }

    static void reschedule(Context c) {
        schedule(c, Store.prefs(c).getString("alarms", "[]"));
    }

    @Override public void onReceive(Context c, Intent in) {
        String title = in.getStringExtra("title"), text = in.getStringExtra("text"), key = in.getStringExtra("key");
        if (title == null) return;
        show(c, key == null ? "x" : key, title, text == null ? "" : text);
    }

    static void show(Context c, String key, String title, String text) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        channel(c);
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open", "today");
        PendingIntent pi = PendingIntent.getActivity(c, code(key), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CH).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFF0A7D5F)
                .setContentIntent(pi).setAutoCancel(true).build();
        try { nm.notify(code(key), n); } catch (Exception ignored) {}
    }
}
