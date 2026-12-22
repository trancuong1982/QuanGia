"""So sổ + ảnh trước/sau cài đè: mã từng mục, tổng tiền, mã băm từng ảnh. Thoát 1 nếu lệch."""
import json, sys, os, hashlib
a, b = sys.argv[1], sys.argv[2]
A = json.load(open(os.path.join(a, "data.json"))); B = json.load(open(os.path.join(b, "data.json")))
bad = []
KEYS = ["assets", "cats", "exps", "rems", "docs", "incs", "custs", "orders", "rcpts", "allocs", "rfOut", "loans", "lpays", "lints", "lpeople"]
for k in KEYS:
    ia = sorted(x.get("id", "") for x in A.get(k, []) if isinstance(x, dict)); ib = sorted(x.get("id", "") for x in B.get(k, []) if isinstance(x, dict))
    if ia != ib: bad.append(f"{k}: mã khác ({len(ia)} → {len(ib)})")
for k, f in [("exps", "amt"), ("incs", "amt"), ("rcpts", "amt"), ("allocs", "amt"), ("orders", "total"), ("loans", "amt"), ("lpays", "tot"), ("lints", "amt")]:
    sa = sum(x.get(f, 0) or 0 for x in A.get(k, [])); sb = sum(x.get(f, 0) or 0 for x in B.get(k, []))
    if sa != sb: bad.append(f"{k}.{f}: tổng {sa} → {sb}")
def docs(p):
    d = os.path.join(p, "docs"); return {f: hashlib.sha256(open(os.path.join(d, f), "rb").read()).hexdigest() for f in sorted(os.listdir(d))}
da, db = docs(a), docs(b)
if da != db: bad.append(f"ảnh/chứng từ lệch: {sorted(set(da) ^ set(db)) or 'mã băm khác'}")
print(f"  So sánh: {sum(len(A.get(k, [])) for k in KEYS)} dòng, {len(da)} ảnh (SHA-256 {', '.join(v[:12] for v in da.values())})")
print("  " + ("ĐẠT – không lệch" if not bad else "TRƯỢT: " + "; ".join(bad)))
sys.exit(1 if bad else 0)
