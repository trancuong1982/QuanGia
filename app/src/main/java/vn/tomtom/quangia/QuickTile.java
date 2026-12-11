package vn.tomtom.quangia;

import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** Ô nhanh trong bảng kéo thông báo: chạm là mở thẳng form ghi chi phí, từ bất kỳ app nào. */
public class QuickTile extends TileService {
    @Override public void onStartListening() {
        Tile t = getQsTile();
        if (t == null) return;
        t.setState(Tile.STATE_INACTIVE);
        t.setLabel(getString(R.string.tile));
        if (Build.VERSION.SDK_INT >= 29) t.setSubtitle("Quản Gia");
        t.updateTile();
    }

    @Override public void onClick() {
        if (isLocked()) unlockAndRun(this::go); else go();
    }

    @SuppressWarnings("deprecation")
    private void go() {
        Intent i = new Intent(this, MainActivity.class).setAction("vn.tomtom.quangia.TILE")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("open", "newExp");
        if (Build.VERSION.SDK_INT >= 34) {
            startActivityAndCollapse(PendingIntent.getActivity(this, 900, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        } else {
            startActivityAndCollapse(i);
        }
    }
}
