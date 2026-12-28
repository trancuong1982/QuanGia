#!/bin/bash
# Chạy bài vẽ thử 3 widget (androidTest) rồi in kết quả + ảnh ghép (base64 PNG) ra log. Dữ liệu giả.
set -u
api=$(adb shell getprop ro.build.version.sdk | tr -d '\r')
adb logcat -G 16M >/dev/null 2>&1; adb logcat -c
gradle connectedDebugAndroidTest --no-daemon -q -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true || echo "[API $api] gradle connectedDebugAndroidTest lỗi"
adb logcat -d -s WTEST:I | sed 's/^.*WTEST: //' | sed "s/^/[API $api] /"
rm -rf wout; mkdir -p wout/wtest
adb pull /sdcard/Android/data/vn.tomtom.quangia/files/wtest wout/ >/dev/null 2>&1; ls wout/wtest | wc -l | sed "s/^/ảnh widget: /"
python3 - "$api" <<'PY'
import sys, os, glob, base64, io
from PIL import Image, ImageDraw
api = sys.argv[1]; fs = sorted(glob.glob('wout/wtest/*.png'))
for mode in ('sang', 'toi'):
    rows = []
    for k in ('quick', 'month', 'due'):
        ims = [(f, Image.open(f)) for f in fs if os.path.basename(f).startswith(k + '_' + mode + '_')]
        if not ims: continue
        h = max(i.height for _, i in ims) + 22; w = sum(i.width for _, i in ims) + 8 * len(ims)
        r = Image.new('RGB', (w, h), '#888'); d = ImageDraw.Draw(r); x = 0
        for f, i in ims: r.paste(i, (x, 22)); d.text((x + 2, 4), os.path.basename(f)[:-4], fill='#fff'); x += i.width + 8
        rows.append(r)
    if not rows: print("[API %s] không có ảnh widget" % api); continue
    W = max(r.width for r in rows); c = Image.new('RGB', (W, sum(r.height for r in rows)), '#888'); y = 0
    for r in rows: c.paste(r, (0, y)); y += r.height
    if c.width > 2400: c = c.resize((2400, int(c.height * 2400 / c.width)))
    b = io.BytesIO(); c.save(b, 'PNG'); print("SHOT %s widgets_%s BEGIN" % (api, mode)); print(base64.b64encode(b.getvalue()).decode()); print("SHOT %s widgets_%s END" % (api, mode))
PY
