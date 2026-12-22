package vn.tomtom.quangia;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/** Thông báo nhắc việc.
 *  Giao diện tính sẵn danh sách lần nhắc [{key, at, title, text, rid, ring}], phần này đặt báo thức hệ thống cho từng lần.
 *  - Nhắc thường: hiện nổi trên màn hình + rung + âm báo.
 *  - Chuông báo (ring): đổ chuông lặp lại đến khi anh bấm, hiện toàn màn hình kể cả khi khóa máy.
 *  Nút trên thông báo: "Đã xong" (app tự tính lần nhắc tới) và "Nhắc lại 10 phút". */
public class Notify extends BroadcastReceiver {
    static final String CH = "nhac_viec", CH_RING = "chuong_bao", CH_QUIET = "da_bao";
    static final String A_FIRE = "vn.tomtom.quangia.FIRE", A_DONE = "vn.tomtom.quangia.DONE", A_SNOOZE = "vn.tomtom.quangia.SNOOZE", A_QUIET = "vn.tomtom.quangia.QUIET";
    static final int MAX = 60;
    static final long[] VIB = {0, 500, 300, 500, 300, 800};

    static void channel(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Nhắc việc & đến hạn", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Nhắc trước hạn: đóng tiền, đăng kiểm, bảo dưỡng, hết bảo hành…");
            ch.enableVibration(true);
            ch.setVibrationPattern(VIB);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_QUIET) == null) {
            NotificationChannel ch = new NotificationChannel(CH_QUIET, "Việc đến hạn (đã báo chuông)", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Giữ việc đến hạn trên màn hình sau khi chuông đã kêu, không kêu lại");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CH_RING) == null) {
            NotificationChannel ch = new NotificationChannel(CH_RING, "Chuông báo đến hạn", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Đổ chuông và hiện toàn màn hình vào ngày đến hạn");
            Uri snd = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (snd == null) snd = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            ch.setSound(snd, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ch.enableVibration(true);
            ch.setVibrationPattern(VIB);
            ch.setBypassDnd(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
    }

    static int code(String key) { return 1000 + (key.hashCode() & 0x3FFFFFFF) % 1_000_000; }

    static Intent base(Context c, String action, JSONObject o) {
        return new Intent(c, Notify.class).setAction(action)
                .putExtra("key", o.optString("key")).putExtra("title", o.optString("title")).putExtra("text", o.optString("text"))
                .putExtra("rid", o.optString("rid")).putExtra("ring", o.optBoolean("ring"));
    }
    static JSONObject fromIntent(Intent in) {
        JSONObject o = new JSONObject();
        try {
            o.put("key", in.getStringExtra("key")).put("title", in.getStringExtra("title")).put("text", in.getStringExtra("text"))
                    .put("rid", in.getStringExtra("rid")).put("ring", in.getBooleanExtra("ring", false));
        } catch (Exception ignored) {}
        return o;
    }

    static PendingIntent firePi(Context c, JSONObject o) {
        Intent i = base(c, A_FIRE, o).setData(Uri.parse("quangia://nhac/" + Uri.encode(o.optString("key"))));
        return PendingIntent.getBroadcast(c, code(o.optString("key")), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void setAlarm(Context c, AlarmManager am, long at, PendingIntent p) {
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
            if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        } catch (SecurityException se) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
    }

    /** Hủy các lần nhắc cũ rồi đặt danh sách mới. Lưu lại để đặt lại sau khi khởi động máy. */
    static synchronized void schedule(Context c, String json) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            JSONArray old = new JSONArray(Store.prefs(c).getString("alarms", "[]"));
            for (int i = 0; i < old.length(); i++) am.cancel(firePi(c, old.getJSONObject(i)));
        } catch (Exception ignored) {}
        JSONArray keep = new JSONArray(), all = new JSONArray();
        try {
            JSONArray a = new JSONArray(json == null ? "[]" : json);
            long now = System.currentTimeMillis();
            java.util.List<JSONObject> l = new java.util.ArrayList<>();
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (o.optLong("at") > now && !o.optString("key").isEmpty()) l.add(o); }
            java.util.Collections.sort(l, (x, y) -> Long.compare(x.optLong("at"), y.optLong("at")));
            for (JSONObject o : l) {
                o.put("gen", gen(c));                      // gắn thế hệ sổ: nhắc của sổ cũ không tác động sổ mới sau khôi phục
                all.put(o);
                if (keep.length() < MAX) { setAlarm(c, am, o.optLong("at"), firePi(c, o)); keep.put(o); }
            }
        } catch (Exception ignored) {}
        // Android giới hạn số báo thức: đặt MAX mốc gần nhất; danh sách đủ lưu lại để mỗi lần báo xong tự đặt tiếp – không bỏ nhắc im lặng
        Store.prefs(c).edit().putString("alarms", keep.toString()).putString("alarms_all", all.toString()).apply();
    }

    /** Sau mỗi lần báo: đặt lại cửa sổ MAX mốc kế tiếp từ danh sách đầy đủ. */
    static void refill(Context c) { schedule(c, Store.prefs(c).getString("alarms_all", Store.prefs(c).getString("alarms", "[]"))); }

    static void reschedule(Context c) { refill(c); }

    @Override public void onReceive(Context c, Intent in) {
        String a = in.getAction();
        JSONObject o = fromIntent(in);
        String key = o.optString("key");
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (A_DONE.equals(a)) {
            if (nm != null) nm.cancel(code(key));
            AlarmActivity.close(c);
            if (o.optLong("gen", 0) == gen(c)) addDone(c, o.optString("rid"));   // bấm "Đã xong" trên thông báo của sổ cũ: bỏ qua
            return;
        }
        if (A_SNOOZE.equals(a)) {
            if (nm != null) nm.cancel(code(key));
            AlarmActivity.close(c);
            snooze(c, o, 10);
            return;
        }
        if (A_QUIET.equals(a)) {
            if (nm == null) return;
            boolean still = false;
            for (android.service.notification.StatusBarNotification sb : nm.getActiveNotifications()) if (sb.getId() == code(key)) still = true;
            if (!still) return;                       // anh đã bấm rồi
            nm.cancel(code(key));
            AlarmActivity.close(c);
            try { o.put("ring", false); o.put("quiet", true); } catch (Exception ignored) {}
            show(c, o);
            return;
        }
        if (o.optString("title").isEmpty()) return;
        if (o.has("gen") && o.optLong("gen", 0) != gen(c)) return;              // nhắc của sổ cũ (trước khôi phục)
        show(c, o);
        if (A_FIRE.equals(a)) try { refill(c); } catch (Exception ignored) {}
    }

    /** Bản cho màn chuông toàn màn hình khi bật khóa app: không tên/số tiền, không nút Đã xong. */
    static String safeAlarm(JSONObject o) {
        try { return new JSONObject().put("key", o.optString("key")).put("title", "Quản Gia nhắc việc").put("text", "Mở khóa máy rồi mở app để xem chi tiết").put("gen", o.optLong("gen")).toString(); }
        catch (Exception e) { return "{}"; }
    }

    /** Thế hệ sổ: lấy từ tệp của Vault (nằm trong giao dịch khôi phục). Máy cũ chưa có tệp → chuyển từ cài đặt cũ (bk_gen). */
    static long gen(Context c) {
        Vault v = Store.vault(c);
        long g = v.gen();
        if (g < 0) { g = Store.prefs(c).getLong("bk_gen", 0); try { v.setGen(g); } catch (Exception ignored) {} }
        return g;
    }

    /** Sau khi khôi phục sổ khác: hủy toàn bộ nhắc + thông báo + hàng đợi "Đã xong" của sổ cũ, tăng thế hệ sổ. JS đặt lại nhắc từ sổ mới. */
    static synchronized void resetForNewBook(Context c, boolean bump) {
        schedule(c, "[]");
        SharedPreferences.Editor e = Store.prefs(c).edit().remove("done_q").remove("alarms_all").remove("widget");
        if (bump) try { Store.vault(c).setGen(gen(c) + 1); } catch (Exception ignored) {}
        e.commit();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) try { nm.cancelAll(); } catch (Exception ignored) {}
        try { AlarmActivity.close(c); } catch (Exception ignored) {}
        try { Widgets.updateAll(c); } catch (Exception ignored) {}
    }

    /** Ghi nhận "Đã xong" để giao diện tự tính lần nhắc tới khi mở app. */
    static synchronized void addDone(Context c, String rid) {
        if (rid == null || rid.isEmpty()) return;
        try {
            JSONArray q = new JSONArray(Store.prefs(c).getString("done_q", "[]"));
            for (int i = 0; i < q.length(); i++) if (rid.equals(q.optString(i))) return;   // cùng lịch + cùng kỳ: chỉ giữ 1
            q.put(rid);
            Store.prefs(c).edit().putString("done_q", q.toString()).apply();
        } catch (Exception ignored) {}
    }
    static synchronized String takeDone(Context c) {
        String s = Store.prefs(c).getString("done_q", "[]");
        Store.prefs(c).edit().remove("done_q").apply();
        return s;
    }

    static void snooze(Context c, JSONObject o, int minutes) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        try {
            JSONObject s = new JSONObject(o.toString());
            String k = o.optString("key");
            if (!k.endsWith("_s")) k = k + "_s";
            s.put("key", k);
            setAlarm(c, am, System.currentTimeMillis() + minutes * 60_000L, firePi(c, s));
        } catch (Exception ignored) {}
    }

    static PendingIntent actPi(Context c, String action, JSONObject o, int off) {
        return PendingIntent.getBroadcast(c, code(o.optString("key")) + off, base(c, action, o).setData(Uri.parse("quangia://" + action.hashCode() + "/" + Uri.encode(o.optString("key")))),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void show(Context c, JSONObject o) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        channel(c);
        String key = o.optString("key", "x"), title = o.optString("title"), text = o.optString("text");
        boolean ring = o.optBoolean("ring");
        Intent open = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open", "today");
        PendingIntent pi = PendingIntent.getActivity(c, code(key), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        boolean priv = Store.prefs(c).getBoolean("lock", false) && !Store.prefs(c).getBoolean("n_show", false);
        Notification.Builder b = new Notification.Builder(c, ring ? CH_RING : o.optBoolean("quiet") ? CH_QUIET : CH).setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title).setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setColor(0xFF0A7D5F)
                .setCategory(ring ? Notification.CATEGORY_ALARM : Notification.CATEGORY_REMINDER)
                .setVisibility(priv ? Notification.VISIBILITY_PRIVATE : Notification.VISIBILITY_PUBLIC)
                .setShowWhen(true)
                .setContentIntent(pi).setAutoCancel(true);
        if (priv) b.setPublicVersion(new Notification.Builder(c, ring ? CH_RING : CH).setSmallIcon(R.drawable.ic_stat).setColor(0xFF0A7D5F)
                .setContentTitle("Quản Gia nhắc việc").setContentText("Mở khóa máy để xem chi tiết").build());   // màn hình khóa: không lộ tên/số tiền
        if (o.optBoolean("quiet")) b.setOnlyAlertOnce(true);
        if (!o.optString("rid").isEmpty()) {
            Notification.Action.Builder ab = new Notification.Action.Builder(null, "✓ Đã xong", actPi(c, A_DONE, o, 1));
            if (priv && Build.VERSION.SDK_INT >= 31) ab.setAuthenticationRequired(true);   // bấm từ màn hình khóa phải mở khóa trước
            if (!priv || Build.VERSION.SDK_INT >= 31) b.addAction(ab.build());          // máy cũ không hỗ trợ xác thực: chỉ cho đánh dấu trong app
        }
        b.addAction(new Notification.Action.Builder(null, "Nhắc lại 10 phút", actPi(c, A_SNOOZE, o, 2)).build());
        if (ring) {
            Intent full = new Intent(c, AlarmActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION)
                    .putExtra("json", priv ? safeAlarm(o) : o.toString());
            PendingIntent fpi = PendingIntent.getActivity(c, code(key) + 3, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setFullScreenIntent(fpi, true);
            b.setOngoing(true).setAutoCancel(false);
        }
        try {
            Notification n = b.build();
            if (ring) n.flags |= Notification.FLAG_INSISTENT;   // đổ chuông lặp lại đến khi bấm
            nm.notify(code(key), n);
        } catch (Exception ignored) {}
        if (ring) {   // đổ chuông tối đa 2 phút rồi chuyển thành thông báo thường (vẫn giữ trên màn hình)
            AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            if (am != null) setAlarm(c, am, System.currentTimeMillis() + 120_000L, actPi(c, A_QUIET, o, 4));
        }
    }

    static void show(Context c, String key, String title, String text) {
        try { show(c, new JSONObject().put("key", key).put("title", title).put("text", text)); } catch (Exception ignored) {}
    }
}
