/* Quản Gia – dữ liệu & tính toán (không phụ thuộc giao diện, chạy được cả trong node để kiểm tra) */
(function (root) {
  "use strict";

  /* ---------------- nhóm & danh mục mặc định ---------------- */
  var GROUPS = [
    { id: "xe", name: "Xe", at: "vehicle", color: "#FF9500", icon: "car" },
    { id: "nha", name: "Nhà", at: "house", color: "#34C759", icon: "house" },
    { id: "tb", name: "Thiết bị", at: "device", color: "#007AFF", icon: "device" },
    { id: "hoc", name: "Học phí – Con cái", at: "member", color: "#AF52DE", icon: "cap" },
    { id: "sinh", name: "Sinh hoạt gia đình", at: "", color: "#FF2D55", icon: "basket" },
    { id: "dv", name: "Dịch vụ định kỳ", at: "house", opt: true, color: "#5856D6", icon: "signal" },
    { id: "lon", name: "Mua sắm lớn", at: "", color: "#A2845E", icon: "bag" },
    { id: "khac", name: "Khác", at: "", color: "#8E8E93", icon: "tag" }
  ];
  var DEF_CATS = [
    ["xe", "Xăng/Dầu", { fuel: 1 }], ["xe", "Bảo dưỡng", { odo: 1 }], ["xe", "Sửa chữa", { odo: 1 }], ["xe", "Gửi xe"], ["xe", "Rửa xe"],
    ["xe", "Bảo hiểm"], ["xe", "Đăng kiểm"], ["xe", "Phí đường bộ"], ["xe", "Phụ tùng"],
    ["nha", "Điện"], ["nha", "Nước"], ["nha", "Internet"], ["nha", "Sửa nhà"], ["nha", "Phí quản lý"], ["nha", "Gas"],
    ["tb", "Sửa chữa"], ["tb", "Mua mới"], ["tb", "Phụ kiện"], ["tb", "Vệ sinh, bảo trì"],
    ["hoc", "Học chính"], ["hoc", "Tiếng Anh"], ["hoc", "Nhạc"], ["hoc", "Năng khiếu"], ["hoc", "Học thêm"], ["hoc", "Đồ dùng học tập"],
    ["sinh", "Đi chợ"], ["sinh", "Siêu thị"], ["sinh", "Ăn ngoài"], ["sinh", "Đồ dùng gia đình"], ["sinh", "Hiếu hỉ"],
    ["dv", "Điện thoại"], ["dv", "Netflix"], ["dv", "YouTube, Spotify"], ["dv", "Internet di động"], ["dv", "Truyền hình"], ["dv", "Phần mềm"],
    ["khac", "Khác"],
    ["lon", "Mua nhà, đất"], ["lon", "Mua xe"], ["lon", "Mua thiết bị"], ["lon", "Nội thất"], ["lon", "Phí sang tên, trước bạ"], ["lon", "Mua sắm lớn khác"]
  ];
  var DOC_KINDS = {
    vehicle: ["Cà vẹt", "Đăng kiểm", "Bảo hiểm", "Hóa đơn mua", "Khác"],
    house: ["Sổ hồng", "Hợp đồng mua bán", "Hợp đồng thuê", "Hóa đơn", "Khác"],
    device: ["Hóa đơn mua", "Phiếu bảo hành", "Sổ bảo hành", "Hướng dẫn sử dụng", "Khác"],
    member: ["CCCD", "Giấy khai sinh", "Bằng lái", "Hộ chiếu", "Thẻ BHYT", "Khác"]
  };
  var TYPES = {
    house: { name: "Nhà", many: "Nhà" },
    vehicle: { name: "Xe", many: "Xe" },
    device: { name: "Thiết bị", many: "Thiết bị" },
    member: { name: "Thành viên", many: "Thành viên" }
  };

  function uid(p) { return (p || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }


  /** Kiểm một bộ sổ trước khi dùng (khôi phục / mở app). Không sửa gì.
   *  errs: lỗi chặn (sai kiểu, trùng mã, số tiền không phải số nguyên hữu hạn, tham chiếu hỏng trong công nợ…)
   *  warns: điều cần biết nhưng không chặn (ngày lạ, loại chi đã mất…)  · counts: số liệu để xem trước. */
  var SCHEMA_MAX = 1;
  var ARRS = ["assets", "cats", "exps", "rems", "docs", "trips", "incs", "incTpl", "buys", "budgets", "notes",
    "bizExps", "custs", "orders", "rcpts", "allocs", "rfOut", "stmts", "items", "stockIns", "xfers", "lpeople", "loans", "lpays", "lints"];
  var REQ = ["assets", "cats", "exps", "rems", "docs"];          // sổ Quản Gia luôn có các mục này (kể cả bản 1.0)
  var MONEY = { exps: ["amt"], incs: ["amt"], rcpts: ["amt"], allocs: ["amt"], rfOut: ["amt"], bizExps: ["amt"], loans: ["amt"], lpays: ["tot", "prin", "int"], lints: ["amt"], orders: ["total"] };
  function checkBook(d) {
    try { return checkBook0(d); }
    catch (e) { return { errs: ["Dữ liệu không đọc được (" + String(e && e.message || e).slice(0, 80) + ")"], warns: [], counts: {}, frame: true }; }
  }
  function checkBook0(d) {
    var errs = [], warns = [], counts = {}, A = Array.isArray;
    if (!d || typeof d !== "object" || A(d)) return { errs: ["Không phải sổ Quản Gia"], warns: warns, counts: counts, frame: true };
    if (d.v != null && (typeof d.v !== "number" || !isFinite(d.v))) errs.push("Phiên bản dữ liệu không hợp lệ");
    if ((+d.v || 1) > SCHEMA_MAX) errs.push("Sổ từ phiên bản app mới hơn – cập nhật app trước");
    REQ.forEach(function (k) { if (!A(d[k])) errs.push(d[k] == null ? "Thiếu mục “" + k + "”" : "Mục “" + k + "” sai kiểu"); });
    if (A(d.cats) && !d.cats.length) errs.push("Sổ không có danh mục chi phí nào");
    if (d.set != null && (typeof d.set !== "object" || A(d.set))) errs.push("Phần cài đặt sai kiểu");
    if (d.biz != null && (typeof d.biz !== "object" || A(d.biz))) errs.push("Phần kinh doanh sai kiểu");
    if (errs.length) return { errs: errs, warns: warns, counts: counts, frame: true };   // khung sai: không kiểm tiếp (tránh lỗi dây chuyền)
    ARRS.forEach(function (k) {
      if (d[k] == null) return;
      if (!A(d[k])) { errs.push("Mục “" + k + "” sai kiểu"); return; }
      var seen = {}, dup = 0, noid = 0, bad = 0;
      d[k].forEach(function (x) {
        if (!x || typeof x !== "object" || A(x)) { bad++; return; }
        if (x.id == null || x.id === "") { if (k !== "incTpl") noid++; return; }
        if (seen[x.id]) dup++; seen[x.id] = 1;
      });
      if (bad) { errs.push(bad + " dòng sai kiểu trong “" + k + "”"); counts.__frame = 1; }
      if (dup) errs.push(dup + " mã trùng trong “" + k + "”");
      if (noid) errs.push(noid + " dòng không có mã trong “" + k + "”");
      counts[k] = d[k].length;
    });
    if (errs.length) return { errs: errs, warns: warns, counts: counts, frame: true };
    // số tiền: số nguyên hữu hạn, không âm, không quá giới hạn 1 khoản
    Object.keys(MONEY).forEach(function (k) {
      var n = 0; (d[k] || []).forEach(function (x) { MONEY[k].forEach(function (f) {
        if (x[f] == null || x[f] === "") return;
        var v = x[f];
        if (typeof v !== "number" || !isFinite(v) || v !== Math.round(v) || v < 0 || v > MAX_AMT) n++;
      }); });
      if (n) errs.push(n + " số tiền không hợp lệ trong “" + k + "” (phải là số nguyên đồng, không âm, tối đa 100 tỷ)");
    });
    var badD = 0;
    ["exps", "incs", "orders", "rcpts", "loans", "lpays"].forEach(function (k) { (d[k] || []).forEach(function (x) { if (x.date && !validD(x.date)) badD++; }); });
    if (badD) warns.push(badD + " dòng có ngày không hợp lệ – sẽ hiện ở mục Cần rà soát");
    var ix = function (k) { var m = {}; (d[k] || []).forEach(function (x) { m[x.id] = x; }); return m; };
    var C = ix("cats"), lost = d.exps.filter(function (e) { return e.cat && !C[e.cat]; }).length;
    if (lost) warns.push(lost + " khoản chi thuộc loại đã mất – hiện ở nhóm Khác");
    var AS = ix("assets"), noA = d.exps.filter(function (e) { return e.asset && !AS[e.asset]; }).length + d.docs.filter(function (x) { return x.asset && !AS[x.asset]; }).length;
    if (noA) warns.push(noA + " dòng gắn tài sản không còn – hiện không gắn tài sản");
    // liên kết khách – đơn – phiếu – phân bổ – hoàn
    var O = ix("orders"), R = ix("rcpts"), K = ix("custs"), brk = 0, cross = 0, rfb = 0, ock = 0;
    (d.allocs || []).forEach(function (a) {
      var o = O[a.order], r = R[a.rcpt];
      if (!o || !r) { brk++; return; }
      if ((o.cust || "") !== (r.cust || "")) cross++;
    });
    (d.rfOut || []).forEach(function (f) { if (f.rcpt && !R[f.rcpt]) rfb++; });
    (d.orders || []).concat(d.rcpts || []).forEach(function (x) { if (x.cust && !K[x.cust]) ock++; });
    if (brk) errs.push(brk + " phân bổ trỏ tới đơn/phiếu không tồn tại");
    if (cross) errs.push(cross + " phân bổ áp phiếu thu của khách này vào đơn của khách khác");
    if (rfb) errs.push(rfb + " khoản hoàn trỏ tới phiếu thu không tồn tại");
    if (ock) errs.push(ock + " đơn/phiếu thu trỏ tới khách không tồn tại");
    var L = ix("loans"), lb = 0;
    (d.lpays || []).concat(d.lints || []).forEach(function (p) { if (!L[p.loan]) lb++; });
    if (lb) errs.push(lb + " lần trả/lãi trỏ tới khoản vay không tồn tại");
    // trường bắt buộc + quy tắc từng dòng
    var vd = function (s) { return !!s && validD(s); };
    var need = function (k, f, name) { var n = (d[k] || []).filter(function (x) { return x[f] == null || x[f] === ""; }).length; if (n) errs.push(n + " " + name + " thiếu " + (f === "amt" || f === "total" ? "số tiền" : f === "date" ? "ngày" : f === "kind" ? "loại" : f)); };
    need("exps", "amt", "khoản chi"); need("exps", "date", "khoản chi");
    need("incs", "amt", "khoản thu"); need("incs", "date", "khoản thu"); need("incs", "kind", "khoản thu");
    need("rcpts", "amt", "phiếu thu"); need("rcpts", "date", "phiếu thu"); need("allocs", "amt", "phân bổ"); need("allocs", "eff", "phân bổ");
    need("rfOut", "amt", "khoản hoàn"); need("rfOut", "date", "khoản hoàn"); need("orders", "date", "đơn");
    need("loans", "amt", "khoản vay"); need("loans", "date", "khoản vay"); need("lpays", "date", "lần trả vay"); need("lpays", "tot", "lần trả vay");
    var badItem = 0; (d.orders || []).forEach(function (o) { (o.items || []).forEach(function (it) {
      var q = +it.qty, p = +it.price; if (!(q > 0) || !isFinite(q) || !(p >= 0) || !isFinite(p) || p !== Math.round(p)) badItem++; }); });
    if (badItem) errs.push(badItem + " dòng hàng có số lượng ≤ 0 hoặc đơn giá âm / không hợp lệ");
    // đơn: phải có dòng hàng hoặc tổng tiền > 0; giảm giá / phí giao không âm; điều chỉnh (trả hàng / giảm giá / hủy) đúng trường con
    var oNoVal = 0, oNeg = 0, aBad = 0, aDate = 0, aOver = 0, aAfterCx = 0, aQty = 0, aEx = "";
    var nInt = function (v) { return typeof v === "number" && isFinite(v) && v === Math.round(v) && v >= 0; };
    (d.orders || []).forEach(function (o) {
      if (!o || typeof o !== "object") return;
      var its = Array.isArray(o.items) ? o.items : [];
      if (o.items != null && !Array.isArray(o.items)) { oNoVal++; return; }
      if (!its.length && !(nInt(o.total) && o.total > 0)) { oNoVal++; return; }
      if ((o.disc != null && o.disc !== "" && !nInt(+o.disc)) || (o.ship != null && o.ship !== "" && !nInt(+o.ship))) oNeg++;
      var base = its.length ? its.reduce(function (t, l) { return t + Math.round((+l.qty || 0) * (+l.price || 0)); }, 0) : o.total;
      var g = base - Math.round(+o.disc || 0) + Math.round(+o.ship || 0);
      if (!(g > 0)) { oNoVal++; return; }
      if (o.adjs == null) return;
      if (!Array.isArray(o.adjs)) { aBad++; return; }
      var sum = 0, cx = false, sold = {}, back = {};
      its.forEach(function (l) { if (l.item) sold[l.item] = (sold[l.item] || 0) + (+l.qty || 0); });
      o.adjs.forEach(function (a) {
        var ok = a && typeof a === "object" && (a.kind === "ret" || a.kind === "disc" || a.kind === "cancel") && nInt(a.amt) && (a.kind === "cancel" || a.amt > 0);
        if (!ok) { aBad++; if (!aEx) aEx = (o.code || o.id) + ": điều chỉnh " + (a && a.amt != null ? a.amt : "thiếu số tiền"); return; }
        if (!vd(a.date) || (vd(o.date) && a.date < o.date)) aDate++;
        if (cx) aAfterCx++;
        if (a.kind === "cancel") cx = true;
        sum += a.amt;
        (Array.isArray(a.lines) ? a.lines : []).forEach(function (l) { var q = +l.qty; if (!l.item || !(q > 0) || !sold[l.item]) { aQty++; return; } back[l.item] = (back[l.item] || 0) + q; if (back[l.item] > sold[l.item]) aQty++; });
        if (a.lines != null && !Array.isArray(a.lines)) aBad++;
      });
      if (sum > g) { aOver++; if (!aEx) aEx = (o.code || o.id) + ": giảm " + fmt(sum) + "đ > giá trị " + fmt(g) + "đ"; }
    });
    if (oNoVal) errs.push(oNoVal + " đơn không có dòng hàng và không có tổng tiền (giá trị đơn ≤ 0)");
    if (oNeg) errs.push(oNeg + " đơn có giảm giá / phí giao âm hoặc không hợp lệ");
    if (aBad) errs.push(aBad + " điều chỉnh đơn sai loại hoặc số tiền âm / thiếu (vd. " + aEx + ")");
    if (aDate) errs.push(aDate + " điều chỉnh đơn có ngày không hợp lệ hoặc trước ngày bán");
    if (aAfterCx) errs.push(aAfterCx + " điều chỉnh ghi sau khi đơn đã hủy");
    if (aOver) errs.push(aOver + " đơn có tổng điều chỉnh lớn hơn giá trị đơn (vd. " + aEx + ")");
    if (aQty) errs.push(aQty + " dòng trả hàng không có trong đơn hoặc trả vượt số đã bán");
    var preR = 0, preO = 0, rfX = 0, rfD = 0;
    (d.allocs || []).forEach(function (a) { var o = O[a.order], r = R[a.rcpt]; if (!o || !r) return;
      if (vd(a.eff) && vd(r.date) && a.eff < r.date) preR++;
      if (vd(a.eff) && vd(o.date) && a.eff < o.date) preO++; });
    (d.rfOut || []).forEach(function (f) { var r = R[f.rcpt]; if (!r) return;
      if ((f.cust || "") !== (r.cust || "")) rfX++;
      if (vd(f.date) && vd(r.date) && f.date < r.date) rfD++; });
    if (preR) errs.push(preR + " phân bổ có ngày hiệu lực trước ngày nhận tiền của phiếu");
    if (preO) errs.push(preO + " phân bổ có ngày hiệu lực trước ngày bán của đơn");
    if (rfX) errs.push(rfX + " khoản hoàn gắn khách khác với khách của phiếu thu gốc");
    if (rfD) errs.push(rfD + " khoản hoàn có ngày trước ngày nhận tiền của phiếu");
    var lpBad = 0; (d.lpays || []).forEach(function (p) { var t = +p.tot || 0, pr = +p.prin || 0, it = +p.int || 0; if (t !== pr + it) lpBad++; });
    if (lpBad) errs.push(lpBad + " lần trả vay có tổng khác gốc + lãi (vd. tổng 80k nhưng gốc 20k, lãi 0)");
    var dirBad = (d.loans || []).filter(function (Lx) { return Lx.dir !== "out" && Lx.dir !== "in"; }).length;
    if (dirBad) errs.push(dirBad + " khoản vay không rõ là cho vay hay đi vay");
    // kiểm sâu bằng đúng quy tắc của app (trên bản sao – không sửa dữ liệu đang xem trước)
    if (!errs.length) {
      var cp = JSON.parse(JSON.stringify(d));
      if (window.QB && (cp.rcpts || []).length) {
        QB.ensure(cp); var over = 0, ex = "";
        cp.rcpts.forEach(function (r) { var e = QB.rcptCheck(cp, r); if (e.length) { over++; if (!ex) ex = (r.code || r.id) + ": " + e[0]; } });
        if (over) errs.push(over + " phiếu thu phân bổ/hoàn vượt số tiền phiếu (vd. " + ex + ")");
      }
      if (window.QL && (cp.loans || []).length) {
        QL.ensure(cp); var lv = 0, lx = "";
        var cl = 0, clx = "";
        cp.loans.forEach(function (Lx) {
          var e = QL.check(cp, Lx); if (e.length) { lv++; if (!lx) lx = (Lx.code || Lx.id) + ": " + e[0]; }
          if (Lx.closed && !Lx.void) {
            var cd = vd(Lx.closed.date) ? Lx.closed.date : undefined;
            var pl = Math.max(QL.prinLeft(cp, Lx), cd ? QL.prinLeft(cp, Lx, cd) : 0);
            var il = cd ? QL.intConfirmed(cp, Lx, cd) - QL.intPaid(cp, Lx, cd) : 0;
            if (pl > 0 || il > 0) { cl++; if (!clx) clx = (Lx.code || Lx.id) + " còn " + (pl > 0 ? "gốc " + fmt(pl) + "đ" : "") + (pl > 0 && il > 0 ? ", " : "") + (il > 0 ? "lãi " + fmt(il) + "đ" : "") + (cd ? " tại ngày tất toán " + dmy(cd) : ""); }
          }
        });
        if (lv) errs.push(lv + " khoản vay có số trả vượt gốc/lãi (vd. " + lx + ")");
        if (cl) errs.push(cl + " khoản vay ghi đã tất toán nhưng còn gốc/lãi (vd. " + clx + ")");
      }
    }
    return { errs: errs, warns: warns, counts: counts };
  }
  function emptyData() {
    var cats = DEF_CATS.map(function (c, i) {
      var o = { id: "c" + i, g: c[0], name: c[1] };
      if (c[2]) for (var k in c[2]) o[k] = c[2][k];
      return o;
    });
    return { v: 1, assets: [], cats: cats, exps: [], rems: [], docs: [], trips: [], incs: [], incTpl: [], buys: [], set: {} };
  }

  /* ---------------- ngày tháng ---------------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function ym(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1); }
  function parseD(s) { var p = String(s || "").split("-"); return new Date(+p[0], (+p[1] || 1) - 1, +p[2] || 1); }
  function today() { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  /** Ngày có thật (YYYY-MM-DD): loại 31/11, 30/02, 29/02 năm không nhuận – kiểm ở lớp lưu, không chỉ ở ô nhập */
  function validD(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return false; var d = parseD(s); return ymd(d) === s && +s.slice(0, 4) >= 1900; }
  function addDays(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
  function addMonths(d, n) {
    var day = d.getDate(), x = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(day, last));
    return x;
  }
  function daysBetween(a, b) { return Math.round((parseD(ymd(b)) - parseD(ymd(a))) / 86400000); }
  function ymAdd(s, n) { var p = s.split("-"); var d = new Date(+p[0], +p[1] - 1 + n, 1); return ym(d); }
  function ymDiff(a, b) { var p = a.split("-"), q = b.split("-"); return (+q[0] - +p[0]) * 12 + (+q[1] - +p[1]); }
  function dmy(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1] + "/" + p[0]; }
  function dm(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1]; }
  function myLabel(s) { var p = s.split("-"); return "T" + (+p[1]) + "/" + p[0]; }

  /* ---------------- tiền ---------------- */
  function fmt(n) {
    n = Math.round(+n || 0);
    var neg = n < 0; n = Math.abs(n);
    var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (neg ? "-" : "") + s;
  }
  function fmtShort(n) {
    n = +n || 0;
    var a = Math.abs(n);
    if (a >= 1e9) return trim1(n / 1e9) + " tỷ";
    if (a >= 1e6) return trim1(n / 1e6) + " tr";
    if (a >= 1e3) return Math.round(n / 1e3) + "k";
    return String(Math.round(n));
  }
  function trim1(x) { var s = (Math.round(x * 10) / 10).toFixed(1); return s.replace(/\.0$/, "").replace(".", ","); }
  function num1(x, d) { d = d == null ? 1 : d; var f = Math.pow(10, d); return String(Math.round(x * f) / f).replace(".", ","); }

  /* ---------------- tra cứu ---------------- */
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  function group(id) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i]; return GROUPS[GROUPS.length - 1]; }
  function catOf(D, id) { return byId(D.cats, id) || { id: id, g: "khac", name: "Khác" }; }
  function assetName(D, id) { var a = byId(D.assets, id); return a ? a.name : ""; }

  /* ---------------- phân bổ chi phí nhiều tháng ---------------- */
  /** Giới hạn số tháng một khoản chi được chia – dùng chung cho biểu mẫu (chặn khi nhập) và phần tính. */
  var MAX_MONTHS = 120;
  /** Kiểm tra khoảng tháng: trả "" nếu hợp lệ, hoặc câu báo lỗi. */
  /** Tháng thật: YYYY-MM, tháng 01–12, năm 2000–2100 */
  function validYm(s) { var m = /^(\d{4})-(\d{2})$/.exec(s || ""); return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 2000 && +m[1] <= 2100; }
  function checkPeriod(from, to) {
    if (!/^\d{4}-\d{2}$/.test(from || "") || !/^\d{4}-\d{2}$/.test(to || "")) return "Anh chọn tháng bắt đầu và tháng kết thúc";
    if (!validYm(from) || !validYm(to)) return "Tháng không hợp lệ (tháng phải từ 01 đến 12)";
    var n = ymDiff(from, to) + 1;
    if (n < 1) return "Tháng kết thúc phải từ tháng bắt đầu trở đi";
    if (n > MAX_MONTHS) return "Tối đa " + MAX_MONTHS + " tháng (10 năm) – khoảng anh chọn là " + n + " tháng";
    return "";
  }
  /** Các tháng mà khoản chi được tính vào: [{m:'YYYY-MM', amt}] – chia đều, phần dư cộng vào tháng đầu.
   *  Không tự cắt kỳ: dữ liệu luôn được kiểm tra bằng checkPeriod trước khi lưu. */
  function shares(e) {
    var from = e.from || (e.date || "").slice(0, 7), to = e.to || from;
    var n = ymDiff(from, to) + 1;
    if (!(n >= 1) || n > MAX_MONTHS || !validYm(from)) { n = 1; to = from; }   // dữ liệu cũ hỏng: không lặp khổng lồ – tính 1 tháng, mục Cần rà soát sẽ báo
    var amt = Math.round(+e.amt || 0), each = Math.floor(amt / n), rest = amt - each * n, out = [];
    for (var i = 0; i < n; i++) out.push({ m: ymAdd(from, i), amt: each + (i === 0 ? rest : 0) });
    return out;
  }
  function monthsOf(e) { var f = e.from || (e.date || "").slice(0, 7), t = e.to || f; return ymDiff(f, t) + 1; }

  /** Số tiền của khoản chi tính cho tháng m theo cách xem: 'alloc' (phân bổ) hoặc 'cash' (tiền thực chi). */
  /** Khoản có ngày trả sau hôm nay (dữ liệu cũ) – giữ nguyên nhưng không cộng vào báo cáo, đưa vào Cần rà soát */
  function isFuture(e) { return (e && e.date || "") > ymd(new Date()); }

  /** DÒNG TIỀN THỰC của kỳ – MỘT công thức cho Tổng quan, Sổ Thu–Chi, Lịch tháng, chi tiết ngày.
   *  per = "2026" (năm) | "2026-12" (tháng) | "2026-12-16" (ngày). Theo ngày thực trả / thực nhận; bỏ sổ Kinh doanh, bỏ ngày chưa tới.
   *  Thực thu = thu nhập + lãi nhận · Chi đã trả = chi + lãi trả · Thực chi = chi đã trả − hoàn tiền · Chênh lệch = Thực thu − Thực chi.
   *  Gốc vay / cho vay, chuyển nội bộ: chỉ là tiền, không tính thu – chi. skipBig(e) (tùy chọn): bỏ khoản mua lớn và khoản hoàn của nó. */
  function flow(D, per, skipBig) {
    var r = { inc: 0, spent: 0, refund: 0, est: 0, other: 0, fut: 0, refEst: 0, loanInt: 0, loanIntOut: 0, loanIn: 0, loanOut: 0, badN: 0, badAmt: 0 };
    var td0 = ymd(new Date()), inP = function (d) { return (d || "").slice(0, per.length) === per; };
    // ngày không hợp lệ (vd. 31/02): KHÔNG tính vào bất kỳ tổng nào; đếm riêng để báo "chưa tính – sửa ở Cần rà soát"
    var bad = function (x) { if (validD(x.date)) return false; if (inP(x.date) && x.book !== "biz") { r.badN++; r.badAmt += +x.amt || 0; } return true; };
    (D.incs || []).forEach(function (x) {
      if (bad(x) || !inP(x.date) || x.date > td0 || x.book === "biz") return;
      if (x.kind === "income") r.inc += +x.amt || 0;
      else if (x.kind === "refund") { var e = byId(D.exps, x.ref); if (!(skipBig && e && skipBig(e))) { r.refund += +x.amt || 0; if (e && e.fx && e.fx.est) r.refEst += +x.amt || 0; } }
      else r.other += +x.amt || 0;
    });
    (D.exps || []).forEach(function (e) {
      if (bad(e) || !inP(e.date) || e.book === "biz" || (skipBig && skipBig(e))) return;
      if (isFuture(e)) { r.fut++; return; }
      r.spent += +e.amt || 0; if (e.fx && e.fx.est) r.est += +e.amt || 0;
    });
    if (window.QL && D.loans) { var lf = QL.flows(D, per); r.inc += lf.intIn; r.spent += lf.intOut; r.loanInt = lf.intIn; r.loanIntOut = lf.intOut; r.loanIn = lf.prinIn; r.loanOut = lf.prinOut; }
    r.net = r.spent - r.refund; r.diff = r.inc - r.net;
    r.netEst = r.est - r.refEst; r.netConf = r.net - r.netEst;
    return r;
  }
  function amtIn(e, m, mode) {
    if (isFuture(e)) return 0;
    if (!validD(e.date)) return 0;                        // ngày không hợp lệ: không vào báo cáo cho tới khi sửa (mục Cần rà soát)
    if (e.book === "biz") return 0;                       // chi của sổ Kinh doanh không tính vào sổ Gia đình
    if (mode === "cash") return (e.date || "").slice(0, 7) === m ? (+e.amt || 0) : 0;
    var s = shares(e);
    for (var i = 0; i < s.length; i++) if (s[i].m === m) return s[i].amt;
    return 0;
  }
  function monthTotal(D, m, mode, filter) {
    var t = 0;
    D.exps.forEach(function (e) { if (!filter || filter(e)) t += amtIn(e, m, mode); });
    return t;
  }

  /** "Chủ" của khoản chi trong thống kê theo tài sản: thiết bị thuộc nhà nào thì tính vào nhà đó. */
  function ownerOf(D, e) {
    var a = byId(D.assets, e.asset);
    if (!a) return "";
    if (a.type === "device" && a.house && byId(D.assets, a.house)) return a.house;
    return a.id;
  }

  /* ---------------- xe: km & mức tiêu hao ---------------- */
  function odoReadings(D, vid) {
    var r = [];
    var a = byId(D.assets, vid);
    if (a && +a.odo0 > 0) r.push({ date: a.created ? a.created.slice(0, 10) : "", odo: +a.odo0 });
    D.exps.forEach(function (e) { if (e.asset === vid && +e.odo > 0 && happened(e)) r.push({ date: e.date, odo: +e.odo }); });
    r.sort(function (x, y) { return x.odo - y.odo; });
    return r;
  }
  /** Chỉ số liệu đã phát sinh thật: ngày hợp lệ và không ở tương lai (dữ liệu cũ/nhập lỗi ngày 2099 không được làm km/tiêu hao) */
  function happened(e) { return !!e.date && validD(e.date) && e.date <= ymd(today()); }
  /** Km giảm theo thời gian (thay đồng hồ / nhập nhầm) → báo, không tự sửa */
  function odoIssues(D, vid) {
    var r = D.exps.filter(function (e) { return e.asset === vid && +e.odo > 0 && happened(e); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }), out = [], mx = 0, at = "";
    r.forEach(function (e) { if (+e.odo < mx) out.push({ e: e, prev: mx, at: at }); else { mx = +e.odo; at = e.date; } });
    return out;
  }
  function curOdo(D, vid) { var r = odoReadings(D, vid); return r.length ? r[r.length - 1].odo : 0; }

  /** km/ngày trung bình (dựa trên các lần ghi km trong ~180 ngày gần nhất). */
  function kmPerDay(D, vid) {
    var r = odoReadings(D, vid).filter(function (x) { return x.date; });
    r.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : x.odo - y.odo; });
    if (r.length < 2) return 0;
    var last = r[r.length - 1], first = r[0];
    for (var i = 0; i < r.length; i++) if (daysBetween(parseD(r[i].date), parseD(last.date)) <= 180) { first = r[i]; break; }
    var days = daysBetween(parseD(first.date), parseD(last.date));
    if (days < 3 || last.odo <= first.odo) return 0;
    return (last.odo - first.odo) / days;
  }

  /** Các lần đổ nhiên liệu của xe, kèm mức tiêu hao tính từ lần đổ trước (quãng đường ÷ số lít lần này). */
  function fuelLog(D, vid) {
    var list = D.exps.filter(function (e) { return e.asset === vid && e.fuel && +e.fuel.liters > 0 && happened(e); })
      .slice().sort(function (a, b) { return (+a.odo || 0) - (+b.odo || 0) || (a.date < b.date ? -1 : 1); });
    var prev = null;
    return list.map(function (e) {
      var o = { e: e, dist: 0, liters: +e.fuel.liters, eff: 0 };
      if (prev && +e.odo > +prev.odo) { o.dist = +e.odo - +prev.odo; o.eff = o.dist / o.liters; }
      if (+e.odo > 0) prev = e;
      return o;
    });
  }
  /** Mức tiêu hao trung bình: km/lít (xe máy) hoặc L/100km (ô tô). Trả {kmL, l100, text} hoặc null. */
  function efficiency(D, vid, onlyMonth) {
    var log = fuelLog(D, vid), dist = 0, lit = 0;
    log.forEach(function (o) {
      if (!o.dist) return;
      if (onlyMonth && (o.e.date || "").slice(0, 7) !== onlyMonth) return;
      dist += o.dist; lit += o.liters;
    });
    if (!dist || !lit) return null;
    var a = byId(D.assets, vid), car = a && a.vkind === "car";
    var kmL = dist / lit, l100 = lit * 100 / dist;
    return { kmL: kmL, l100: l100, text: car ? num1(l100) + " L/100km" : num1(kmL, 0) + " km/lít" };
  }

  /* ---------------- âm lịch ---------------- */
  function lunarNext(d, m, from) {
    if (!root.Lunar) return null;
    var y = from.getFullYear();
    for (var k = -1; k < 3; k++) {
      var r = root.Lunar.lunar2Solar(d, m, y + k, 0) || (d === 30 ? root.Lunar.lunar2Solar(29, m, y + k, 0) : null);
      if (r) { var x = new Date(r[2], r[1] - 1, r[0]); if (x >= from) return x; }
    }
    return null;
  }
  function lunarMonthlyNext(d, from) {
    if (!root.Lunar) return null;
    var L = root.Lunar.solar2Lunar(from.getDate(), from.getMonth() + 1, from.getFullYear());
    var m = L.month, y = L.year;
    for (var i = 0; i < 3; i++) {
      var r = root.Lunar.lunar2Solar(d, m, y, 0) || (d === 30 ? root.Lunar.lunar2Solar(29, m, y, 0) : null);
      if (r) { var x = new Date(r[2], r[1] - 1, r[0]); if (x >= from) return x; }
      m++; if (m > 12) { m = 1; y++; }
    }
    return null;
  }
  function lunarStr(date) {
    if (!root.Lunar) return "";
    var L = root.Lunar.solar2Lunar(date.getDate(), date.getMonth() + 1, date.getFullYear());
    return L.day + "/" + L.month + (L.leap ? " nhuận" : "") + " âm lịch";
  }

  /* ---------------- nhắc việc ---------------- */
  var REP = { none: "Một lần", week: "Hằng tuần", month: "Hằng tháng", nmonth: "Mỗi N tháng", year: "Hằng năm", lunarYear: "Hằng năm (âm lịch)", lunarMonth: "Hằng tháng (âm lịch)", km: "Theo km" };

  /** Cộng n tháng nhưng giữ mốc ngày gốc: mốc 31 → 31/01, 28/02 (hoặc 29), 31/03… */
  function addMonthsAnchor(d, n, anchor) {
    var x = new Date(d.getFullYear(), d.getMonth() + n, 1);
    var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
    x.setDate(Math.min(+anchor || d.getDate(), last));
    return x;
  }
  /** Mốc ngày của lịch theo tháng/năm (lịch cũ chưa có mốc thì lấy ngày hạn hiện tại) */
  function anchorOf(r) { return +r.anchor || (r.due ? parseD(r.due).getDate() : 1); }
  function advance(r, fromDate, fromDue) {
    var d = parseD(fromDue || r.due), an = anchorOf(r);
    switch (r.rep) {
      case "week": return addDays(d, 7 * (+r.every || 1));
      case "month": return addMonthsAnchor(d, 1, an);
      case "nmonth": return addMonthsAnchor(d, +r.every || 1, an);
      case "year": return addMonthsAnchor(d, 12, an);
      case "lunarYear": return lunarNext(+r.ld, +r.lm, addDays(fromDate || d, 1));
      case "lunarMonth": return lunarMonthlyNext(+r.ld, addDays(fromDate || d, 1));
      default: return null;
    }
  }

  /** Trạng thái 1 nhắc việc: {due: Date|null, days, kmLeft, est: Date|null, level: 'red'|'amber'|'green', text} */
  function remStatus(D, r, now) {
    now = now || today();
    var o = { r: r, due: null, days: null, kmLeft: null, est: null };
    if (r.rep === "km") {
      var cur = curOdo(D, r.asset), target = (+r.kmLast || 0) + (+r.kmEvery || 0);
      o.kmLeft = target - cur;
      var v = kmPerDay(D, r.asset);
      if (v > 0) o.est = addDays(now, Math.max(0, Math.round(o.kmLeft / v)));
      o.due = o.est;
      o.days = o.est ? daysBetween(now, o.est) : null;
      o.level = o.kmLeft <= 200 ? "red" : o.kmLeft <= 600 ? "amber" : "green";
      o.text = o.kmLeft <= 0 ? "Quá " + fmt(-o.kmLeft) + " km" : "Còn " + fmt(o.kmLeft) + " km";
      o.sub = "Mỗi " + fmt(r.kmEvery) + " km · lần trước " + fmt(r.kmLast) + " km" + (o.est && o.kmLeft > 0 ? " · dự kiến ~" + dm(ymd(o.est)) : "");
      return o;
    }
    var due = r.rep === "lunarYear" && !r.due ? lunarNext(+r.ld, +r.lm, now) : parseD(r.due);
    o.due = due;
    o.days = daysBetween(now, due);
    o.level = o.days <= 7 ? "red" : o.days <= 30 ? "amber" : "green";
    o.text = o.days < 0 ? "Quá " + (-o.days) + " ngày" : o.days === 0 ? "Hôm nay" : o.days === 1 ? "Ngày mai" : o.days <= 60 ? "Còn " + o.days + " ngày" : o.days < 365 ? "Còn " + Math.round(o.days / 30) + " tháng" : dmy(ymd(due));
    o.sub = "Hạn " + dmy(ymd(due)) + (r.rep && r.rep !== "none" ? " · " + (r.rep === "nmonth" ? "mỗi " + r.every + " tháng" : REP[r.rep].toLowerCase()) : "");
    if (r.rep === "lunarYear" || r.rep === "lunarMonth") o.sub = "Ngày " + r.ld + (r.rep === "lunarYear" ? "/" + r.lm : "") + " âm lịch · " + dmy(ymd(due));
    return o;
  }

  /** Mục "ảo" sinh từ dữ liệu: hết bảo hành thiết bị, hết hạn giấy tờ. */
  function virtualItems(D, now) {
    now = now || today();
    var out = [];
    D.assets.forEach(function (a) {
      if (a.type !== "device" || !a.wEnd) return;
      var d = parseD(a.wEnd), days = daysBetween(now, d);
      if (days < -30) return;
      out.push({ kind: "warranty", id: "w" + a.id, asset: a.id, title: "Hết bảo hành · " + a.name, due: d, days: days,
        level: days <= 7 ? "red" : days <= 60 ? "amber" : "green",
        text: days < 0 ? "Đã hết " + (-days) + " ngày" : days <= 60 ? "Còn " + days + " ngày" : "Còn " + Math.round(days / 30) + " tháng",
        sub: "Hạn " + dmy(a.wEnd), before: [30, 7] });
    });
    D.docs.forEach(function (doc) {
      if (!doc.expiry) return;
      var d = parseD(doc.expiry), days = daysBetween(now, d);
      if (days < -30) return;
      var an = assetName(D, doc.asset);
      out.push({ kind: "doc", id: "d" + doc.id, asset: doc.asset, title: "Hết hạn " + doc.title + (an ? " · " + an : ""), due: d, days: days,
        level: days <= 7 ? "red" : days <= 30 ? "amber" : "green",
        text: days < 0 ? "Quá " + (-days) + " ngày" : days <= 60 ? "Còn " + days + " ngày" : "Còn " + Math.round(days / 30) + " tháng",
        sub: "Hạn " + dmy(doc.expiry), before: [30, 7] });
    });
    return out;
  }

  /** Danh sách việc sắp đến hạn (nhắc việc + mục ảo), sắp theo độ gấp. */
  function upcoming(D, horizonDays, now) {
    now = now || today();
    var list = [];
    D.rems.forEach(function (r) {
      if (r.off) return;
      var s = remStatus(D, r, now);
      var near = r.rep === "km" ? (s.kmLeft <= 1000 || (s.days != null && s.days <= horizonDays)) : s.days <= horizonDays;
      if (!near) return;
      list.push({ kind: "rem", id: r.id, asset: r.asset, title: r.title + (r.asset ? " · " + assetName(D, r.asset) : ""),
        due: s.due, days: s.days, level: s.level, text: s.text, sub: s.sub, km: r.rep === "km" });
    });
    virtualItems(D, now).forEach(function (v) { if (v.days <= horizonDays) list.push(v); });
    var rank = { red: 0, amber: 1, green: 2 };
    list.sort(function (a, b) {
      return rank[a.level] - rank[b.level] || (a.days == null ? 9999 : a.days) - (b.days == null ? 9999 : b.days);
    });
    return list;
  }

  /** Các lần thông báo trong 1 năm tới: [{key, at(ms), title, text}] (tối đa 60, gần nhất trước). */

  /** Đọc số tiền gõ/dán vào ô: "850k" → 850000 · "1,5 triệu" → 1500000 · "1tr5" → 1500000 · "2tr500k" → 2500000 · "1.500.000đ" → 1500000.
   *  Chưa chắc chắn thì KHÔNG đoán: trả {ok:false, msg} để ô giữ nguyên nội dung. */
  var UNIT = { "tỷ": 1e9, "ty": 1e9, "tỉ": 1e9, "ti": 1e9, "triệu": 1e6, "trieu": 1e6, "tr": 1e6, "củ": 1e6, "cu": 1e6, "m": 1e6,
    "nghìn": 1e3, "nghin": 1e3, "ngàn": 1e3, "ngan": 1e3, "ng": 1e3, "k": 1e3, "trăm": 100, "tram": 100 };
  function fmtAmt(v) { return fmt(Math.round(v)) + " đ"; }
  function shortHint(v) { return v >= 1e9 ? fmt1(v / 1e9) + " tỷ" : v >= 1e6 ? fmt1(v / 1e6) + "tr" : v >= 1e3 ? fmt1(v / 1e3) + "k" : String(v); }
  function fmt1(x) { return String(Math.round(x * 1000) / 1000).replace(".", ","); }
  /** Giới hạn một khoản: 100 tỷ đồng – dưới Number.MAX_SAFE_INTEGER rất xa nên cộng dồn nhiều năm vẫn chính xác từng đồng. */
  var MAX_AMT = 1e11, TOO_BIG = "Số tiền quá lớn (tối đa 100 tỷ đồng một khoản) – anh kiểm tra lại";
  function parseAmount(raw) {
    var s = String(raw == null ? "" : raw).toLowerCase().replace(/ /g, " ").trim();
    if (!s) return { ok: true, v: 0, empty: true };
    s = s.replace(/\s*(vnđ|vnd|đồng|dong|đ)\s*$/, "").replace(/^\s*(vnđ|vnd|₫)\s*/, "").replace(/₫/g, "").trim();
    s = s.replace(/(tỷ|tỉ|ty|triệu|trieu|tr|củ|cu|nghìn|nghin|ngàn|ngan|k|trăm|tram)\s*(rưỡi|ruoi|rưởi)$/, "$1 5");
    var bad = function (m) { return { ok: false, msg: m || "Chưa hiểu số tiền “" + String(raw).trim() + "”. Anh gõ lại dạng 850000, 850k hoặc 1,5tr" }; };
    if (!s) return bad();
    // chỉ có số (và dấu nhóm nghìn)
    if (/^[\d.,\s]+$/.test(s)) {
      var t = s.replace(/\s+/g, " ");
      if (/^\d+$/.test(t)) { if (t.replace(/^0+/, "").length > 12 || +t > MAX_AMT) return bad(TOO_BIG); return { ok: true, v: +t }; }
      if (/^\d{1,3}([.,\s]\d{3})+$/.test(t) && !/[.,].*[.,]/.test(t.replace(/(\d)([.,])(\d{3})(?=([.,]\d{3})*$)/g, "$1$3")) ) {
        var seps = t.replace(/\d/g, "");
        if (/^(\.+|,+| +)$/.test(seps)) { var dv = t.replace(/\D/g, ""); if (dv.replace(/^0+/, "").length > 12 || +dv > MAX_AMT) return bad(TOO_BIG); return { ok: true, v: +dv }; }
      }
      return bad("“" + String(raw).trim() + "” chưa rõ là bao nhiêu. Nếu là 1,5 triệu anh gõ 1,5tr; nếu là 1.500 đồng anh gõ 1500");
    }
    var re = /(\d+(?:[.,]\d+)*)\s*(tỷ|tỉ|ty|ti|triệu|trieu|tr|củ|cu|nghìn|nghin|ngàn|ngan|ng|k|trăm|tram|m)?(?![a-zà-ỹ])\s*/gy, m, v = 0, last = 0, lastUnit = 0, pos = 0, any = false;
    while (pos < s.length) {
      re.lastIndex = pos;
      m = re.exec(s);
      if (!m || m[0].length === 0) return bad();
      pos = re.lastIndex;
      var numS = m[1], unit = m[2] ? UNIT[m[2]] : 0, n;
      if (/^\d{1,3}([.,]\d{3})+$/.test(numS) && !unit) n = +numS.replace(/[.,]/g, "");
      else if (/^\d{1,3}([.,]\d{3})+$/.test(numS)) {
        // "1.500 triệu": là 1,5 triệu hay 1.500 triệu (1,5 tỷ)? Không đoán.
        var as1 = numS.replace(/[.,]/g, "") * unit, as2 = parseFloat(numS.replace(/[.,]/, "#").replace(/[.,]/g, "").replace("#", ".")) * unit;
        return bad("“" + String(raw).trim() + "” chưa rõ: " + fmtAmt(as2) + " hay " + fmtAmt(as1) + "? Anh gõ “" + shortHint(as2) + "” hoặc “" + shortHint(as1) + "”");
      }
      else if (/^\d+([.,]\d+)?$/.test(numS)) n = +numS.replace(",", ".");
      else return bad();
      if (unit) {
        if (lastUnit && unit >= lastUnit) return bad();      // "2k3tr" – thứ tự đơn vị sai
        v += n * unit; lastUnit = unit; last = unit; any = true;
      } else {
        // số đứng sau đơn vị: "1tr5" = 1,5 triệu · "1 triệu 250" = 1,25 triệu · "2tr500" = 2,5 triệu
        if (!lastUnit || pos < s.length || /[.,]/.test(numS)) return bad();
        var dg = numS.length;
        if (dg > 3 || dg > String(lastUnit).length - 1) return bad();
        v += n * Math.pow(10, Math.round(Math.log10(lastUnit)) - dg);
      }
    }
    if (!any) return bad();
    if (Math.abs(v - Math.round(v)) > 1e-6) return bad("“" + String(raw).trim() + "” ra số lẻ dưới 1 đồng – anh kiểm tra lại");
    v = Math.round(v);
    if (v <= 0) return bad();
    if (!isFinite(v) || v > MAX_AMT) return bad(TOO_BIG);
    return { ok: true, v: v };
  }
  function doneTag(r) { return r.id + "|" + (r.rep === "km" ? "km" + (+r.kmLast || 0) : (r.due || "")); }
  function notifications(D, now) {
    now = now || new Date();
    var t0 = today(), out = [];
    function at(date, hm) {
      var p = String(hm || D.set.notifyAt || "08:00").split(":"), h = parseInt(p[0], 10), mi = parseInt(p[1], 10);
      if (!(h >= 0 && h <= 23)) h = 8;          // 00:30 là giờ hợp lệ (0 giờ), không đổi thành 8 giờ
      if (!(mi >= 0 && mi <= 59)) mi = 0;
      return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, mi).getTime();
    }
    var ringOn = D.set.ring !== "off";
    function push(key, date, hm, title, text, rid, ring) {
      var ms = at(date, hm);
      if (ms > now.getTime() && ms - now.getTime() < 366 * 86400000) out.push({ key: key, at: ms, title: title, text: text, rid: rid || "", ring: !!(ring && ringOn) });
    }
    D.rems.forEach(function (r) {
      if (r.off) return;
      var s = remStatus(D, r, t0), name = r.title + (r.asset ? " · " + assetName(D, r.asset) : "");
      // mã = lịch + kỳ: bấm "Đã xong" trên thông báo 2 lần (hoặc 2 thông báo của cùng kỳ) chỉ được tính 1 lần
      var tag = doneTag(r);
      if (r.rep === "km") {
        if (s.est) push(r.id + "_km", addDays(s.est, -3), null, "Sắp đến: " + name, s.text + (r.note ? " · " + r.note : ""), tag, true);
        return;
      }
      if (!s.due) return;
      (r.before || [7, 1]).forEach(function (b) {
        if (b > 0) push(r.id + "_b" + b, addDays(s.due, -b), null, "Còn " + b + " ngày: " + name, "Hạn " + dmy(ymd(s.due)) + (r.note ? " · " + r.note : ""), tag, false);
      });
      push(r.id + "_d", s.due, r.time, "Hôm nay: " + name, r.note || "Đến hạn hôm nay", tag, true);
    });
    virtualItems(D, t0).forEach(function (v) {
      v.before.forEach(function (b) { push(v.id + "_b" + b, addDays(v.due, -b), null, "Còn " + b + " ngày: " + v.title, v.sub); });
      push(v.id + "_d", v.due, null, v.title, "Đến hạn hôm nay", "", true);
    });
    if (window.QL) QL.notes(D, push, addDays);              // nhắc hạn sổ vay & cho vay
    out.sort(function (a, b) { return a.at - b.at; });
    return out.slice(0, 60);
  }

  /* ---------------- mẫu nhắc gợi ý khi thêm tài sản ---------------- */
  function templates(a) {
    if (a.type === "vehicle") {
      return a.vkind === "car" ? [
        { title: "Thay nhớt", rep: "km", kmEvery: 5000, on: 1 },
        { title: "Bảo dưỡng định kỳ", rep: "km", kmEvery: 10000, on: 1 },
        { title: "Đăng kiểm", rep: "nmonth", every: 12, on: 1 },
        { title: "Bảo hiểm TNDS", rep: "year", on: 1 },
        { title: "Bảo hiểm thân vỏ", rep: "year" },
        { title: "Phí đường bộ", rep: "nmonth", every: 12 }
      ] : [
        { title: "Thay nhớt", rep: "km", kmEvery: 2000, on: 1 },
        { title: "Bảo dưỡng định kỳ", rep: "nmonth", every: 6, on: 1 },
        { title: "Bảo hiểm TNDS", rep: "year", on: 1 }
      ];
    }
    if (a.type === "house") return [
      { title: "Đóng tiền điện", rep: "month", day: 20, on: 1 },
      { title: "Đóng tiền nước", rep: "month", day: 20, on: 1 },
      { title: "Đóng tiền Internet", rep: "month", day: 5 },
      { title: "Vệ sinh máy lạnh", rep: "nmonth", every: 6 }
    ];
    return [];
  }

  /* ---------------- tìm kiếm không dấu ---------------- */
  function norm(s) {
    return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
  }

  root.QG = {
    GROUPS: GROUPS, DOC_KINDS: DOC_KINDS, TYPES: TYPES, REP: REP, MAX_MONTHS: MAX_MONTHS, checkPeriod: checkPeriod,
    uid: uid, emptyData: emptyData, checkBook: checkBook, flow: flow, SCHEMA_MAX: SCHEMA_MAX, validYm: validYm, MAX_AMT: MAX_AMT, pad: pad, ymd: ymd, ym: ym, parseD: parseD, validD: validD, today: today, addDays: addDays, addMonths: addMonths,
    daysBetween: daysBetween, ymAdd: ymAdd, ymDiff: ymDiff, dmy: dmy, dm: dm, myLabel: myLabel,
    fmt: fmt, fmtShort: fmtShort, num1: num1, byId: byId, group: group, catOf: catOf, assetName: assetName,
    shares: shares, monthsOf: monthsOf, amtIn: amtIn, isFuture: isFuture, monthTotal: monthTotal, ownerOf: ownerOf,
    odoReadings: odoReadings, odoIssues: odoIssues, curOdo: curOdo, kmPerDay: kmPerDay, fuelLog: fuelLog, efficiency: efficiency,
    lunarNext: lunarNext, lunarMonthlyNext: lunarMonthlyNext, lunarStr: lunarStr,
    DEF_CATS: DEF_CATS, advance: advance, doneTag: doneTag, parseAmount: parseAmount, anchorOf: anchorOf, addMonthsAnchor: addMonthsAnchor, remStatus: remStatus, virtualItems: virtualItems, upcoming: upcoming, notifications: notifications,
    templates: templates, norm: norm
  };
  if (typeof module !== "undefined") module.exports = root.QG;
})(typeof window !== "undefined" ? window : globalThis);
