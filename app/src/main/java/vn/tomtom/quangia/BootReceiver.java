package vn.tomtom.quangia;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Sau khi khởi động lại máy / cập nhật app / đổi giờ: đặt lại các lần nhắc đã lưu. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        Notify.reschedule(c);
        Widgets.updateAll(c);
    }
}
