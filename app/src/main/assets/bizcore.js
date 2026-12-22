/* Quản Gia – lõi KINH DOANH (không giao diện): khách, đơn, phiếu thu, phân bổ, công nợ, đối soát, VietQR, kho.
   Nguyên tắc: không sai tiền · truy được từng lần trả · mỗi phiếu thu ghi dòng tiền đúng MỘT lần.
   - Đơn (orders) tạo công nợ; Phiếu thu (rcpts) là tiền thực nhận; Phân bổ (allocs) nối phiếu ↔ đơn.
   - Phân bổ có ngày hiệu lực eff và ngày kết thúc end → sửa phân bổ không đổi dòng tiền, giữ lịch sử,
     số dư tại một ngày trong quá khứ luôn tính lại đúng như lúc đó. */
(function (root) {
  "use strict";
  var QG = root.QG || (typeof require !== "undefined" ? require("./core.js") : null);

  function ensure(D) {
    if (!D.biz) D.biz = { on: false };
    if (!D.biz.seq) D.biz.seq = {};
    if (!Array.isArray(D.biz.accts)) D.biz.accts = [];
    ["custs", "orders", "rcpts", "allocs", "rfOut", "stmts", "items", "stockIns", "xfers"].forEach(function (k) { if (!Array.isArray(D[k])) D[k] = []; });
    return D;
  }
  var PFX = { kh: "KH", dh: "DH", pt: "PT", ds: "DS", hh: "HH", pn: "PN", tr: "TR" };
  /** Mã tự cấp, không trùng mã đã có (kể cả mã nhập tay) */
  function nextCode(D, k, list) {
    ensure(D);
    var n = +D.biz.seq[k] || 0, code, taken = {};
    (list || []).forEach(function (x) { if (x.code) taken[String(x.code).toUpperCase()] = 1; });
    do { n++; code = PFX[k] + ("000" + n).slice(-4); } while (taken[code]);
    D.biz.seq[k] = n;
    return code;
  }
  function byId(a, id) { for (var i = 0; i < (a || []).length; i++) if (a[i].id === id) return a[i]; return null; }
  function today() { return QG.ymd(new Date()); }
  function prevDay(d) { var x = QG.parseD(d); x.setDate(x.getDate() - 1); return QG.ymd(x); }
  var r0 = function (v) { return Math.round(+v || 0); };

  /* ---------------- đơn hàng ---------------- */
  /** Giá trị gốc của đơn: theo dòng hàng (nếu có) hoặc tổng nhập nhanh; − giảm giá + phí giao */
  function gross(o) {
    var base = (o.items && o.items.length) ? o.items.reduce(function (t, l) { return t + r0((+l.qty || 0) * (+l.price || 0)); }, 0) : r0(o.total);
    return Math.max(0, base - r0(o.disc) + r0(o.ship));
  }
  function adjSum(o, X) { return (o.adjs || []).reduce(function (t, a) { return t + (!X || a.date <= X ? r0(a.amt) : 0); }, 0); }
  /** Giá trị sau điều chỉnh tại ngày X (đơn chưa phát sinh tại X → 0) */
  function value(o, X) { X = X || "9999-12-31"; if (o.date > X) return 0; return Math.max(0, gross(o) - adjSum(o, X)); }
  /** "Tính lại sau điều chỉnh": coi phiếu đã hủy như chưa từng có (chỉ để xem, không ghi đè số đã chốt) */
  var RESTATE = false;
  function restated(fn) { var o = RESTATE; RESTATE = true; try { return fn(); } finally { RESTATE = o; } }
  function voidEff(r) { return r && r.void ? (r.void.eff || r.void.date) : ""; }
  /** Phiếu còn hiệu lực tại ngày X: đã nhận trước/đúng X và chưa bị hủy tính đến X (hủy có ngày hiệu lực riêng) */
  function rcptLive(r, X) {
    X = X || "9999-12-31";
    if (!r || r.date > X) return false;
    if (!r.void) return true;
    return RESTATE ? false : voidEff(r) > X;
  }
  function allocLive(D, a, X) {
    X = X || "9999-12-31";
    return a.eff <= X && (!a.end || a.end > X) && rcptLive(byId(D.rcpts, a.rcpt), X);
  }
  function paid(D, o, X) { return D.allocs.reduce(function (t, a) { return t + (a.order === o.id && allocLive(D, a, X) ? r0(a.amt) : 0); }, 0); }
  /** Số dư đơn: dương = khách còn nợ; âm = đã thu dư (Cần hoàn) */
  function bal(D, o, X) { return value(o, X) - paid(D, o, X); }
  function cancelled(o, X) { return (o.adjs || []).some(function (a) { return a.kind === "cancel" && (!X || a.date <= X); }); }
  function moneyStatus(D, o, X) {
    var v = value(o, X), p = paid(D, o, X), b = v - p;
    if (b < 0) return { k: "refund", t: "Cần hoàn " + QG.fmt(-b) + "đ" };
    if (cancelled(o, X)) return { k: "cancel", t: "Đã hủy" };
    if (v === 0 && p === 0 && !gross(o)) return { k: "paid", t: "Đã trả" };
    if (b === 0) return { k: "paid", t: "Đã trả" };
    if (p > 0) return { k: "part", t: "Trả một phần" };
    return { k: "unpaid", t: "Chưa trả" };
  }
  function dueStatus(D, o, X) {
    X = X || today();
    if (bal(D, o, X) <= 0) return null;
    if (!o.due) return { k: "none", t: "Chưa hẹn" };
    var days = QG.daysBetween(QG.parseD(X), QG.parseD(o.due));
    if (days < 0) return { k: "late", t: "Quá hạn " + (-days) + " ngày", days: days };
    if (days <= 3) return { k: "soon", t: days === 0 ? "Đến hạn hôm nay" : "Sắp đến hạn (" + days + " ngày)", days: days };
    return { k: "ok", t: "Hẹn " + QG.dmy(o.due), days: days };
  }

  /* ---------------- phiếu thu & phân bổ ---------------- */
  function rcptAlloc(D, r, X, exceptOrder) { return D.allocs.reduce(function (t, a) { return t + (a.rcpt === r.id && a.order !== exceptOrder && allocLive(D, a, X) ? r0(a.amt) : 0); }, 0); }
  function rcptRefunded(D, r, X) { return D.rfOut.reduce(function (t, f) { return t + (f.rcpt === r.id && f.date <= (X || "9999-12-31") ? r0(f.amt) : 0); }, 0); }
  /** Tiền của phiếu chưa phân bổ (tiền trả trước) */
  /** Số tiền của phiếu tại ngày X: số gốc + các phiếu điều chỉnh có hiệu lực đến X (kỳ đã chốt không sửa ngược) */
  function amtAt(r, X) { var a = r0(r.amt); (r.adjs || []).forEach(function (j) { if (RESTATE || !X || j.eff <= X) a += r0(j.delta); }); return a; }
  /** Số tối đa phiếu r có thể phân bổ từ ngày X (= tiền phiếu sau điều chỉnh − đã hoàn), lấy mức thấp nhất ở mọi mốc từ X trở đi. Không âm.
   *  Dùng chung cho màn hình, kiểm tra và báo cáo (preview = validation). */
  function rcptAvail(D, r, X) {
    X = X || today();
    if (!rcptLive(r, X)) return 0;
    var ms = {}; ms[X] = 1;
    (r.adjs || []).forEach(function (j) { if (j.eff > X) ms[j.eff] = 1; });
    D.rfOut.forEach(function (f) { if (f.rcpt === r.id && f.date > X) ms[f.date] = 1; });
    var m = null;
    Object.keys(ms).forEach(function (Y) { var v = amtAt(r, Y) - rcptRefunded(D, r, Y); if (m === null || v < m) m = v; });
    return Math.max(0, m || 0);
  }
  function rcptFree(D, r, X) { return rcptLive(r, X) ? amtAt(r, X) - rcptAlloc(D, r, X) - rcptRefunded(D, r, X) : 0; }
  /** Kiểm phiếu tại MỌI mốc có thay đổi (ngày nhận, điều chỉnh, phân bổ bắt đầu/kết thúc, hoàn tiền, hủy):
   *  số tiền phiếu > 0 và đã phân bổ + đã hoàn ≤ số tiền phiếu. Trả về danh sách lỗi ([] = đúng). */
  function rcptCheck(D, r) {
    var ms = {}, errs = [];
    ms[r.date] = 1;
    (r.adjs || []).forEach(function (j) { ms[j.eff] = 1; });
    D.allocs.forEach(function (a) { if (a.rcpt === r.id) { ms[a.eff] = 1; if (a.end) ms[a.end] = 1; } });
    D.rfOut.forEach(function (x) { if (x.rcpt === r.id) ms[x.date] = 1; });
    Object.keys(ms).sort().forEach(function (X) {
      if (errs.length || X < r.date || !rcptLive(r, X)) return;
      var amt = amtAt(r, X), used = rcptAlloc(D, r, X) + rcptRefunded(D, r, X);
      if (amt <= 0) errs.push("Số tiền phiếu " + (r.code || "") + " tại ngày " + QG.dmy(X) + " sẽ thành " + QG.fmt(amt) + "đ – không hợp lệ");
      else if (used > amt) errs.push("Tại ngày " + QG.dmy(X) + " phiếu " + (r.code || "") + " đã phân bổ/hoàn " + QG.fmt(used) + "đ – vượt số tiền phiếu " + QG.fmt(amt) + "đ");
    });
    return errs;
  }
  /** Ngày hiệu lực sớm nhất được phép cho thao tác mới trên phiếu: sau mốc chốt kỳ, không trước lần điều chỉnh / phân bổ đã ghi */
  function rcptFloor(D, r) {
    var m = r.date;
    (r.adjs || []).forEach(function (j) { if (j.eff > m) m = j.eff; });
    D.allocs.forEach(function (a) { if (a.rcpt === r.id && a.eff > m) m = a.eff; });
    return m;
  }
  /* ======== Sửa / xóa đơn trực tiếp (chỉ trong kỳ chưa chốt) ======== */
  function monthStart() { return today().slice(0, 8) + "01"; }
  /** Bản đối soát / nhắc nợ ĐÃ PHÁT HÀNH (người dùng bấm Phát hành) – bất biến, khóa ngay cả khi phát hành cùng ngày.
   *  Bản xem trước (đang soạn) không lưu vào D.stmts nên không khóa gì. Dữ liệu cũ không có cờ = đã phát hành. */
  function issued(s) { return s && s.issued !== false; }
  function sentIn(D, cust, id, key, code) {
    return (D.stmts || []).filter(function (s) { return issued(s) && s.cust === cust && s.data && (s.data[key] || []).some(function (r) { return r.id === id || (code && r.code === code); }); })[0] || null;
  }
  /** Lý do KHÔNG sửa / xóa trực tiếp được đơn ([] = được). Đơn thuộc kỳ đã chốt → dùng Giảm giá / Trả hàng / Hủy đơn. */
  function orderLock(D, o) {
    var why = [], ms = monthStart();
    if (o.date < ms) why.push("đơn ngày " + QG.dmy(o.date) + " thuộc tháng đã chốt");
    var st = sentIn(D, o.cust, o.id, "rows", o.code); if (st) why.push("đơn đã nằm trong bản đã phát hành " + st.code);
    if (D.allocs.some(function (a) { return a.order === o.id && a.eff < ms; })) why.push("đơn có tiền thu trong tháng đã chốt");
    if (D.rfOut.some(function (x) { return x.order === o.id; })) why.push("đơn đã có lần hoàn tiền cho khách");
    return why;
  }
  /** Lý do KHÔNG xóa hẳn được đơn: mọi lý do khóa sửa + đơn đã có trả hàng / giảm giá / hủy (xóa sẽ xóa cả lịch sử và làm sai tồn).
   *  Dùng CHUNG cho menu đơn, hộp xác nhận, delOrder và Xóa hẳn khách. Sửa ghi chú vẫn theo orderLock (không cấm chỉ vì có phiếu trả). */
  function delLock(D, o) {
    var why = orderLock(D, o).slice(), as = o.adjs || [];
    if (as.some(function (a) { return (a.lines || []).length; })) why.push("đơn đã có phiếu trả hàng" + (as.some(function (a) { return (a.lines || []).some(function (l) { return l.recvDate === null; }); }) ? " (hàng đang chờ về)" : ""));
    else if (as.some(function (a) { return a.kind === "cancel"; })) why.push("đơn đã hủy – giữ lịch sử");
    else if (as.length) why.push("đơn đã có giảm giá sau bán");
    return why;
  }
  /** Phiếu thu "kèm đơn": chỉ áp cho đúng đơn này, không dư, không điều chỉnh, trong kỳ chưa chốt → xóa đơn thì xóa luôn được */
  function rcptsOnlyFor(D, o) {
    var ms = monthStart();
    var ids = D.allocs.filter(function (a) { return a.order === o.id; }).map(function (a) { return a.rcpt; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
    return ids.map(function (id) { return QG.byId(D.rcpts, id); }).filter(function (r) {
      return r && !r.void && !(r.adjs || []).length && r.date >= ms && !sentIn(D, r.cust, r.id, "rcpts", r.code) &&
        !D.allocs.some(function (a) { return a.rcpt === r.id && a.order !== o.id; }) && !D.rfOut.some(function (x) { return x.rcpt === r.id; }) && rcptFree(D, r) === 0;
    });
  }
  /** Sửa thẳng đơn. ch: date, total, items, disc, ship, desc, due, invNo, note, warranty, files. */
  function editOrder(D, o, ch) {
    var why = orderLock(D, o); if (why.length) return { ok: false, errs: ["Không sửa trực tiếp được: " + why.join("; ") + ". Dùng Giảm giá / Trả hàng / Hủy đơn để giữ đúng số đã chốt."] };
    var errs = [], date = ch.date || o.date;
    if (!QG.validD(date) || date > today()) errs.push("Ngày bán không hợp lệ hoặc chưa tới");
    if (date < monthStart()) errs.push("Không chuyển đơn vào tháng đã chốt");
    var firstPay = D.allocs.filter(function (a) { return a.order === o.id; }).reduce(function (m, a) { return !m || a.eff < m ? a.eff : m; }, "");
    if (firstPay && date > firstPay) errs.push("Đơn đã có tiền thu từ " + QG.dmy(firstPay) + " – ngày bán không được sau ngày đó");
    if ((o.adjs || []).length) {                                   // lịch sử trả hàng / giảm giá dựa trên đúng các dòng hàng & ngày bán này
      var sig = function (x) { return JSON.stringify({ d: x.date, t: x.items && x.items.length ? 0 : r0(x.total), i: (x.items || []).map(function (l) { return [l.item || "", l.name || "", +l.qty || 0, r0(l.price)]; }), ds: r0(x.disc), sh: r0(x.ship) }); };
      if (sig({ date: date, total: ch.total, items: ch.items, disc: ch.disc, ship: ch.ship }) !== sig(o))
        return { ok: false, lock: "adj", errs: ["Đơn đã có " + (o.adjs.some(function (a) { return (a.lines || []).length; }) ? "phiếu trả hàng" : "giảm giá / hủy") + " – không sửa trực tiếp mã hàng, số lượng, giá hoặc ngày bán (sẽ làm sai lịch sử trả và tồn kho). Sai hàng thì dùng Điều chỉnh: Trả hàng / Giảm giá, có lịch sử."] };
    }
    var tmp = { total: ch.total, items: ch.items, disc: ch.disc, ship: ch.ship }, g = gross(tmp);
    if (!(g > 0)) errs.push("Nhập tổng tiền");
    var amtChange = g !== gross(o);
    if (amtChange && (o.adjs || []).length) errs.push("Đơn đã có giảm giá / trả hàng / hủy – không đổi số tiền gốc nữa; dùng thêm điều chỉnh");
    var pd = paid(D, o);
    if (g - adjSum(o) < pd) errs.push("Đơn đã thu " + QG.fmt(pd) + "đ – số tiền mới không được thấp hơn");
    if (ch.due && ch.due < date) errs.push("Hạn trả trước ngày bán");
    if (errs.length) return { ok: false, errs: errs };
    var before = QG.fmt(value(o)) + "đ", oldDate = o.date;
    o.date = date; o.total = ch.items && ch.items.length ? 0 : r0(ch.total); o.items = ch.items || []; o.disc = r0(ch.disc); o.ship = r0(ch.ship);
    ["desc", "due", "invNo", "note", "warranty"].forEach(function (k) { if (ch[k] !== undefined) o[k] = String(ch[k] || "").trim(); });
    if (ch.files) o.files = ch.files.slice();
    var msg = [amtChange ? "số tiền " + before + " → " + QG.fmt(value(o)) + "đ" : "", oldDate !== date ? "ngày " + QG.dmy(oldDate) + " → " + QG.dmy(date) : ""].filter(Boolean).join(", ");
    (o.log = o.log || []).push({ ts: Date.now(), date: today(), kind: "edit", text: "Sửa đơn" + (msg ? ": " + msg : "") });
    return { ok: true };
  }
  /** Xóa hẳn đơn (nhập nhầm). Tiền đã nhận cho đơn: phiếu kèm đơn → xóa theo (nếu dropR); phiếu khác → thành tiền trả trước. */
  function delOrder(D, o, dropR) {
    var why = delLock(D, o); if (why.length) return { ok: false, lock: true, errs: ["Không xóa hẳn được: " + why.join("; ") + ". Dùng Hủy đơn (giữ lịch sử) hoặc xem Điều chỉnh."] };
    var keepO = D.orders.slice(), keepA = D.allocs.slice(), keepR = D.rcpts.slice(), keepL = D.rcpts.map(function (r) { return (r.log || []).length; });
    var drop = dropR ? rcptsOnlyFor(D, o) : [], dropIds = drop.map(function (r) { return r.id; });
    var credit = 0, touched = [];
    D.allocs.forEach(function (a) { if (a.order === o.id && allocLive(D, a) && dropIds.indexOf(a.rcpt) < 0) { credit += r0(a.amt); if (touched.indexOf(a.rcpt) < 0) touched.push(a.rcpt); } });
    D.allocs = D.allocs.filter(function (a) { return a.order !== o.id && dropIds.indexOf(a.rcpt) < 0; });
    D.rcpts = D.rcpts.filter(function (r) { return dropIds.indexOf(r.id) < 0; });
    D.orders = D.orders.filter(function (x) { return x !== o; });
    touched.forEach(function (id) { var r = QG.byId(D.rcpts, id); if (r) (r.log = r.log || []).push({ ts: Date.now(), kind: "note", text: "Đơn " + o.code + " đã xóa – phần tiền đã áp chuyển thành trả trước" }); });
    var bad = [];
    touched.forEach(function (id) { var r = QG.byId(D.rcpts, id); if (r) bad = bad.concat(rcptCheck(D, r)); });
    if (bad.length) {                                   // trả mọi thứ về như trước
      D.orders = keepO; D.allocs = keepA; D.rcpts = keepR; keepR.forEach(function (r, i) { if (r.log) r.log.length = keepL[i]; });
      return { ok: false, errs: bad };
    }
    return { ok: true, credit: credit, gone: drop.map(function (r) { return r.code; }), files: (o.files || []).concat.apply(o.files || [], drop.map(function (r) { return r.files || []; })).map(function (x) { return x.file; }) };
  }
  /** Xóa hẳn khách cùng mọi dữ liệu – chỉ khi MỌI đơn / phiếu đều trong kỳ chưa chốt và chưa gửi khách */
  function custPurgeWhy(D, cid) {
    var ms = monthStart(), why = [];
    D.orders.forEach(function (o) { if (o.cust === cid) delLock(D, o).forEach(function (w) { why.push(o.code + ": " + w); }); });
    D.rcpts.forEach(function (r) { if (r.cust === cid && (r.date < ms || (r.adjs || []).some(function (j) { return j.eff < ms; }))) why.push(r.code + ": phiếu thuộc tháng đã chốt"); });
    D.rfOut.forEach(function (x) { if (x.cust === cid && x.date < ms) why.push("có lần hoàn tiền trong tháng đã chốt"); });
    var ns = (D.stmts || []).filter(function (s) { return s.cust === cid && issued(s); });
    if (ns.length) why.push("đã phát hành " + ns.length + " bản đối soát / nhắc nợ (" + ns.map(function (s) { return s.code; }).join(", ") + ") – xóa khách sẽ mất hồ sơ của bản đó; dùng Lưu trữ khách");
    return why;
  }
  function purgeCust(D, cid) {
    var why = custPurgeWhy(D, cid); if (why.length) return { ok: false, errs: why };
    var os = D.orders.filter(function (o) { return o.cust === cid; }), rs = D.rcpts.filter(function (r) { return r.cust === cid; });
    var oi = os.map(function (o) { return o.id; }), ri = rs.map(function (r) { return r.id; });
    var files = [].concat.apply([], os.concat(rs).map(function (x) { return (x.files || []).map(function (f) { return f.file; }); }));
    D.allocs = D.allocs.filter(function (a) { return oi.indexOf(a.order) < 0 && ri.indexOf(a.rcpt) < 0; });
    D.rfOut = D.rfOut.filter(function (x) { return x.cust !== cid; });
    D.orders = D.orders.filter(function (o) { return o.cust !== cid; });
    D.rcpts = D.rcpts.filter(function (r) { return r.cust !== cid; });
    D.stmts = (D.stmts || []).filter(function (s) { return s.cust !== cid; });
    D.custs = D.custs.filter(function (c) { return c.id !== cid; });
    return { ok: true, n: os.length, m: rs.length, files: files };
  }
  function custOf(D, x) { return x.cust || ""; }
  function credit(D, cust, X) { return D.rcpts.reduce(function (t, r) { return t + (r.cust === cust && cust ? rcptFree(D, r, X) : 0); }, 0); }
  function openOrders(D, cust, X) {
    return D.orders.filter(function (o) { return (o.cust || "") === (cust || "") && bal(D, o, X) > 0; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.code < b.code ? -1 : 1); });
  }
  /** Gối đầu: ĐỀ XUẤT trả đơn cũ trước (ngày bán rồi mã đơn); người dùng xem trước và sửa được */
  function suggestFIFO(D, cust, amt, X, prefer) {
    var left = r0(amt), out = [], list = openOrders(D, cust, X);
    if (prefer && prefer.length) list = list.filter(function (o) { return prefer.indexOf(o.id) >= 0; }).concat(list.filter(function (o) { return prefer.indexOf(o.id) < 0; }));
    list.forEach(function (o) { if (left <= 0) return; var a = Math.min(left, bal(D, o, X)); if (a > 0) { out.push({ order: o.id, amt: a }); left -= a; } });
    return { lines: out, free: left };
  }
  /** Kiểm tra trước khi phân bổ phiếu r: lines [{order, amt}] thay cho phân bổ hiện tại của phiếu (tại ngày eff) */
  function checkAlloc(D, r, lines, eff, fresh) {
    var errs = [], tot = 0, seen = {};
    eff = eff || today();
    if (!r || r.void) return ["Phiếu thu đã hủy – không phân bổ được"];
    if (!QG.validD(eff)) return ["Ngày hiệu lực không tồn tại (" + eff + ")"];
    if (eff < r.date) errs.push("Ngày hiệu lực phải từ ngày nhận tiền " + QG.dmy(r.date) + " trở đi");
    if (eff > today()) errs.push("Ngày hiệu lực chưa tới");
    if (!fresh) { var cutA = closedAt(D, r); if (cutA && eff <= cutA) errs.push("Kỳ đến " + QG.dmy(cutA) + " đã chốt – đổi phân bổ phải có hiệu lực sau ngày đó"); }
    var lastAdj = (r.adjs || []).reduce(function (m, j) { return j.eff > m ? j.eff : m; }, "");
    if (lastAdj && eff < lastAdj) errs.push("Phiếu có điều chỉnh hiệu lực " + QG.dmy(lastAdj) + " – ngày hiệu lực mới không được sớm hơn");
    var lastEff = D.allocs.filter(function (a) { return a.rcpt === r.id && !a.end; }).reduce(function (m, a) { return a.eff > m ? a.eff : m; }, "");
    if (lastEff && eff < lastEff) errs.push("Phân bổ hiện tại có hiệu lực từ " + QG.dmy(lastEff) + " – ngày hiệu lực mới không được sớm hơn");
    lines.forEach(function (l) {
      var a = r0(l.amt); if (!a) return;
      if (a < 0) { errs.push("Số áp không được âm"); return; }
      var o = byId(D.orders, l.order);
      if (!o) { errs.push("Không tìm thấy đơn"); return; }
      if (seen[o.id]) { errs.push("Đơn " + o.code + " bị chọn 2 lần"); return; }
      seen[o.id] = 1;
      if ((o.cust || "") !== (r.cust || "")) errs.push("Đơn " + o.code + " thuộc khách khác – không áp được");
      if (cancelled(o)) errs.push("Đơn " + o.code + " đã hủy – không áp tiền vào");
      if (o.date > eff) errs.push("Đơn " + o.code + " bán ngày " + QG.dmy(o.date) + " – sau ngày hiệu lực");
      // dư của đơn khi bỏ phần phiếu này đang áp
      var other = D.allocs.reduce(function (t, x) { return t + (x.order === o.id && x.rcpt !== r.id && allocLive(D, x) ? r0(x.amt) : 0); }, 0);
      var room = value(o) - other;
      if (a > room) errs.push("Đơn " + o.code + " chỉ còn nợ " + QG.fmt(Math.max(0, room)) + "đ – không áp quá");
      tot += a;
    });
    var cap = Math.min(amtAt(r, eff), amtAt(r)) - rcptRefunded(D, r);
    if (tot > cap) errs.push("Tổng áp " + QG.fmt(tot) + "đ vượt số tiền phiếu " + QG.fmt(cap) + "đ");
    return errs;
  }
  /* ---- kiểm LỊCH SỬ của đơn: tại mọi mốc, phần đã thu vượt giá trị (thu dư) không được phát sinh / nặng thêm vì thao tác mới ---- */
  function orderMarks(D, o) {
    var m = {}; m[o.date] = 1;
    (o.adjs || []).forEach(function (a) { m[a.date] = 1; });
    D.allocs.forEach(function (a) {
      if (a.order !== o.id) return; m[a.eff] = 1; if (a.end) m[a.end] = 1;
      var r = byId(D.rcpts, a.rcpt); if (r) { m[r.date] = 1; if (r.void) m[voidEff(r)] = 1; (r.adjs || []).forEach(function (j) { m[j.eff] = 1; }); }
    });
    return m;
  }
  function overAt(D, o, X) { return Math.max(0, paid(D, o, X) - value(o, X)); }
  function nextDay(d) { var x = QG.parseD(d); x.setDate(x.getDate() + 1); return QG.ymd(x); }
  /** Chụp mức thu dư của các đơn tại mọi mốc (trước thao tác) */
  function overSnap(D, ids, extra) {
    var out = {};
    ids.forEach(function (id) {
      var o = byId(D.orders, id); if (!o) return;
      var m = orderMarks(D, o); (extra || []).forEach(function (x) { if (x) m[x] = 1; });
      out[id] = { marks: m, before: {} };
      Object.keys(m).forEach(function (X) { out[id].before[X] = overAt(D, o, X); });
    });
    return out;
  }
  /** Sau thao tác: mốc nào thu dư tăng lên → lỗi nêu rõ đơn, khoảng ngày, số tiền */
  function overCheck(D, snap) {
    var errs = [];
    Object.keys(snap).forEach(function (id) {
      if (errs.length) return;
      var o = byId(D.orders, id); if (!o) return;
      var m = snap[id].marks; Object.keys(orderMarks(D, o)).forEach(function (X) { m[X] = 1; });
      var ks = Object.keys(m).sort(), bad = null, end = null;
      ks.forEach(function (X, i) {
        var b0 = snap[id].before[X]; if (b0 == null) b0 = 0;   // mốc mới: trước đó không có thu dư phát sinh từ thao tác này
        var inc = overAt(D, o, X) - b0;
        if (inc > 0 && !bad) bad = { from: X, amt: inc };
        if (bad && !end && inc <= 0) end = X;
      });
      if (bad) {
        var to = end ? QG.dmy(prevDay(end)) : "nay";
        errs.push("Không thể áp " + QG.fmt(bad.amt) + "đ vào đơn " + o.code + " từ " + QG.dmy(bad.from) + ": đơn đã được thanh toán đủ " + (end ? "đến hết " + to : "trong khoảng này") + " – sẽ thành thu dư " + QG.fmt(bad.amt) + "đ.");
      }
    });
    return errs;
  }
  /** Ghi phân bổ mới cho phiếu (thay toàn bộ phân bổ hiện tại từ ngày eff). Không đổi số tiền phiếu.
   *  Kiểm tại ngày hiệu lực VÀ mọi mốc sau: đơn không bị thu vượt giá trị (không nặng thêm), phiếu không dùng vượt số tiền; lỗi → trả về nguyên trạng. */
  function setAlloc(D, r, lines, eff, note, fresh) {
    eff = eff || today();
    var errs = checkAlloc(D, r, lines, eff, fresh);
    if (errs.length) return { ok: false, errs: errs };
    var ids = {}; lines.forEach(function (l) { if (r0(l.amt) > 0) ids[l.order] = 1; });
    D.allocs.forEach(function (a) { if (a.rcpt === r.id) ids[a.order] = 1; });
    var snapO = overSnap(D, Object.keys(ids), [eff]), keepA = JSON.stringify(D.allocs), keepL = (r.log || []).length;
    var res = setAlloc0(D, r, lines, eff, note);
    var bad = overCheck(D, snapO).concat(rcptCheck(D, r));
    if (bad.length) { D.allocs = JSON.parse(keepA); if (r.log) r.log.length = keepL; return { ok: false, errs: bad, hist: true }; }
    return res;
  }
  /** Ngày hiệu lực SỚM NHẤT (≥ eff, ≤ hôm nay) mà phân bổ này hợp lệ – thử thật rồi trả về như cũ. "" = không có. */
  function allocFrom(D, r, lines, eff) {
    var c = {}; c[eff] = 1;
    lines.forEach(function (l) { var o = byId(D.orders, l.order); if (o) Object.keys(orderMarks(D, o)).forEach(function (X) { if (X > eff) c[X] = 1; }); });
    var t = today(), found = "";
    Object.keys(c).sort().some(function (X) {
      if (X > t) return true;
      var keepA = JSON.stringify(D.allocs), keepL = (r.log || []).length;
      var x = setAlloc(D, r, lines, X, "", false);
      D.allocs = JSON.parse(keepA); if (r.log) r.log.length = keepL;
      if (x.ok) { found = X; return true; }
      return false;
    });
    return found;
  }
  function setAlloc0(D, r, lines, eff, note) {
    var before = D.allocs.filter(function (a) { return a.rcpt === r.id && !a.end; }).map(function (a) { return { order: a.order, amt: a.amt }; });
    D.allocs.forEach(function (a) {
      if (a.rcpt !== r.id || a.end) return;
      if (a.eff === eff) a._drop = true; else a.end = eff;                  // cùng ngày: thay thế; khác ngày: đóng bản cũ, giữ lịch sử
    });
    D.allocs = D.allocs.filter(function (a) { return !a._drop; });
    lines.forEach(function (l) { var a = r0(l.amt); if (a > 0) D.allocs.push({ id: QG.uid("al"), rcpt: r.id, order: l.order, amt: a, eff: eff, ts: Date.now() }); });
    var after = lines.filter(function (l) { return r0(l.amt) > 0; }).map(function (l) { return { order: l.order, amt: r0(l.amt) }; });
    if (before.length) (r.log = r.log || []).push({ ts: Date.now(), kind: "realloc", eff: eff, before: before, after: after, note: note || "" });
    return { ok: true };
  }
  /** Tạo phiếu thu mới (+ phân bổ). Chống ghi đôi theo khóa idem (bấm Lưu lặp / thử lại sau lỗi) */
  function addRcpt(D, o) {
    ensure(D);
    if (o.idem) { var dupI = D.rcpts.filter(function (x) { return x.idem === o.idem; })[0]; if (dupI) return { ok: true, r: dupI, again: true }; }
    if (!(r0(o.amt) > 0)) return { ok: false, errs: ["Số tiền nhận phải lớn hơn 0"] };
    if (!QG.validD(o.date || "")) return { ok: false, errs: [o.date ? "Ngày nhận không tồn tại (" + o.date + ")" : "Chọn ngày thực nhận"] };
    if (o.date > today()) return { ok: false, errs: ["Ngày nhận chưa tới – chỉ ghi tiền đã thực nhận"] };
    var r = { id: QG.uid("pt"), code: nextCode(D, "pt", D.rcpts), cust: o.cust || "", date: o.date, amt: r0(o.amt), method: o.method || "bank", acct: o.acct || "", ref: String(o.ref || "").trim(), note: o.note || "", files: o.files || [], ts: Date.now(), idem: o.idem || "", log: [] };
    var lines = o.lines || [], tot = lines.reduce(function (t, l) { return t + r0(l.amt); }, 0);
    if (tot < r.amt && !o.keepFree) return { ok: false, errs: ["Còn " + QG.fmt(r.amt - tot) + "đ chưa phân bổ – xác nhận giữ làm tiền trả trước"], needFree: r.amt - tot };
    if (!r.cust && tot < r.amt) return { ok: false, errs: ["Khách lẻ không giữ được tiền trả trước – chọn hoặc tạo hồ sơ khách"] };
    D.rcpts.push(r);
    var res = setAlloc(D, r, lines, r.date, "", true);
    if (!res.ok) { D.rcpts.pop(); D.biz.seq.pt--; return res; }
    return { ok: true, r: r };
  }
  /** Cảnh báo trùng: cùng mã tham chiếu, hoặc cùng khách + số tiền + ngày */
  function dupRcpt(D, o, exceptId) {
    return D.rcpts.filter(function (x) {
      if (x.void || x.id === exceptId) return false;
      if (o.ref && x.ref && String(o.ref).trim().toUpperCase() === x.ref.toUpperCase()) return true;
      return (x.cust || "") === (o.cust || "") && r0(x.amt) === r0(o.amt) && x.date === o.date;
    });
  }
  /** Hủy phiếu thu: giữ lịch sử, mọi phân bổ của phiếu không còn tính */
  function voidRcpt(D, r, reason, eff) { return atomic(D, function () { return voidRcpt0(D, r, reason, eff); }); }
  function voidRcpt0(D, r, reason, eff) {
    eff = eff || today();
    var cutV = closedAt(D, r);
    if (cutV && eff <= cutV) return { ok: false, errs: ["Kỳ đến " + QG.dmy(cutV) + " đã chốt – ngày hiệu lực hủy phải sau ngày đó (số kỳ đã chốt giữ nguyên)"] };
    var lastAdjV = (r.adjs || []).reduce(function (m, j) { return j.eff > m ? j.eff : m; }, "");
    if (lastAdjV && eff < lastAdjV) return { ok: false, errs: ["Phiếu có điều chỉnh hiệu lực " + QG.dmy(lastAdjV) + " – ngày hủy không được sớm hơn"] };
    if (r.void) return { ok: false, errs: ["Phiếu đã hủy trước đó"] };
    if (D.rfOut.some(function (f) { return f.rcpt === r.id; })) return { ok: false, errs: ["Phiếu đã có khoản hoàn tiền ra – xử lý khoản hoàn trước"] };
    if (!QG.validD(eff) || eff < r.date) return { ok: false, errs: ["Ngày hiệu lực hủy không được trước ngày nhận tiền " + QG.dmy(r.date)] };
    if (eff > today()) return { ok: false, errs: ["Ngày hiệu lực hủy chưa tới"] };
    var lastEff = D.allocs.filter(function (a) { return a.rcpt === r.id; }).reduce(function (m, a) { return a.eff > m ? a.eff : m; }, "");
    if (lastEff && eff < lastEff) return { ok: false, errs: ["Phiếu có phân bổ hiệu lực từ " + QG.dmy(lastEff) + " – ngày hủy không được sớm hơn"] };
    var aff = D.allocs.filter(function (a) { return a.rcpt === r.id && allocLive(D, a); }).map(function (a) { return a.order; });
    r.void = { date: today(), eff: eff, reason: reason || "", ts: Date.now() };
    (r.log = r.log || []).push({ ts: Date.now(), kind: "void", eff: eff, reason: reason || "" });
    return { ok: true, orders: aff };
  }
  /** Sửa số tiền / ngày phiếu: không cho thấp hơn tổng đã phân bổ, không cho ngày sau ngày hiệu lực phân bổ */
  /** Kỳ của phiếu đã chốt chưa: phiếu nhận trước tháng hiện tại, hoặc đã nằm trong bản đối soát / nhắc nợ đã xuất.
   *  Trả về ngày chốt muộn nhất phủ phiếu ("" = chưa chốt). */
  function closedAt(D, r) {
    var t = today(), c = r.date < t.slice(0, 8) + "01" ? (function () { var d = QG.parseD(t.slice(0, 8) + "01"); d.setDate(0); return QG.ymd(d); })() : "";
    (D.stmts || []).forEach(function (s) { if (s.cust !== r.cust || !issued(s)) return; var cut = s.to && s.scope === "period" ? s.to : QG.ymd(new Date(s.at)); if (cut >= r.date && cut > c && cut < t) c = cut; });   // điều chỉnh CÓ lịch sử (phân bổ lại, phiếu điều chỉnh, hủy) vẫn được từ hôm nay; sửa thẳng bị khóa riêng bởi sentIn
    return c;
  }
  /** Phiếu điều chỉnh: đổi số tiền phiếu từ ngày hiệu lực; số các kỳ trước giữ nguyên */
  /** Khi giảm phiếu đã áp vào đơn: rút bớt phần áp ở đơn bán gần nhất trước. Trả về các dòng phân bổ mới và phần rút. */
  function adjPlan(D, r, to) {
    var live = D.allocs.filter(function (a) { return a.rcpt === r.id && allocLive(D, a); }).map(function (a) { return { order: a.order, amt: r0(a.amt) }; });
    var used = live.reduce(function (t, l) { return t + l.amt; }, 0), refunded = rcptRefunded(D, r), cut = used + refunded - r0(to), take = [];
    if (cut <= 0) return { lines: null, take: [], refunded: refunded };
    live.sort(function (a, b) { var x = byId(D.orders, a.order) || {}, y = byId(D.orders, b.order) || {}; return x.date < y.date ? 1 : x.date > y.date ? -1 : (x.code < y.code ? 1 : -1); });
    live.forEach(function (l) { var c = Math.min(cut, l.amt); if (c > 0) { l.amt -= c; cut -= c; take.push({ order: l.order, amt: c }); } });
    return { lines: live.filter(function (l) { return l.amt > 0; }), take: take, short: cut, refunded: refunded };
  }
  function adjRcpt(D, r, ch) { return atomic(D, function () { return adjRcpt0(D, r, ch); }); }
  function adjRcpt0(D, r, ch) {
    if (ch.idem) { var dupA = (r.adjs || []).filter(function (j) { return j.idem === ch.idem; })[0]; if (dupA) return { ok: true, delta: dupA.delta, take: [], again: true }; }
    var eff = ch.eff || today(), cut = closedAt(D, r), now = amtAt(r), to = r0(ch.amt), delta = to - now, errs = [];
    if (!QG.validD(eff)) return { ok: false, errs: ["Ngày hiệu lực không tồn tại"] };
    if (r.void) errs.push("Phiếu đã hủy");
    var flo = rcptFloor(D, r);
    if (eff < flo && eff >= r.date) errs.push("Phiếu đã có điều chỉnh / phân bổ hiệu lực " + QG.dmy(flo) + " – ngày hiệu lực mới không được sớm hơn");
    if (!(to > 0)) errs.push("Số tiền phải lớn hơn 0 – muốn bỏ cả phiếu thì dùng Hủy phiếu");
    if (!delta) errs.push("Số tiền không đổi");
    if (eff < r.date) errs.push("Ngày hiệu lực không được trước ngày nhận " + QG.dmy(r.date));
    if (cut && eff <= cut) errs.push("Kỳ đến " + QG.dmy(cut) + " đã chốt – ngày hiệu lực phải sau ngày đó");
    if (eff > today()) errs.push("Ngày hiệu lực chưa tới");
    var plan = delta < 0 ? adjPlan(D, r, to) : { lines: null };
    if (plan.lines && plan.short > 0) errs.push("Phiếu đã hoàn cho khách " + QG.fmt(plan.refunded) + "đ – không giảm dưới số đó");
    else if (plan.lines && ch.take) {                          // anh tự chọn đơn bị rút
      var need = plan.take.reduce(function (t, x) { return t + x.amt; }, 0), got = 0, live = {}, lines = [];
      D.allocs.forEach(function (a) { if (a.rcpt === r.id && allocLive(D, a)) live[a.order] = (live[a.order] || 0) + r0(a.amt); });
      var tk = {}; ch.take.forEach(function (x) { if (r0(x.amt) > 0) tk[x.order] = (tk[x.order] || 0) + r0(x.amt); });
      Object.keys(tk).forEach(function (id) {
        var o = byId(D.orders, id);
        if (!live[id]) errs.push("Đơn " + (o ? o.code : "?") + " không có tiền của phiếu này");
        else if (tk[id] > live[id]) errs.push("Đơn " + o.code + " chỉ nhận " + QG.fmt(live[id]) + "đ từ phiếu này – không rút quá");
        got += tk[id];
      });
      if (got !== need) errs.push("Cần rút đúng " + QG.fmt(need) + "đ khỏi các đơn (đang chọn " + QG.fmt(got) + "đ)");
      Object.keys(live).forEach(function (id) { var left = live[id] - (tk[id] || 0); if (left > 0) lines.push({ order: id, amt: left }); });
      plan = { lines: lines, take: Object.keys(tk).map(function (id) { return { order: id, amt: tk[id] }; }) };
    }
    if (errs.length) return { ok: false, errs: errs };
    if (plan.lines) {                                          // rút phần áp ở đơn gần nhất, cùng ngày hiệu lực
      var sa = setAlloc(D, r, plan.lines, eff, "Điều chỉnh phiếu " + QG.fmt(now) + "đ → " + QG.fmt(to) + "đ");
      if (!sa.ok) return sa;
    }
    (r.adjs = r.adjs || []).push({ id: QG.uid("dp"), eff: eff, delta: delta, reason: ch.reason || "", ts: Date.now(), idem: ch.idem || "" });
    (r.log = r.log || []).push({ ts: Date.now(), kind: "adj", eff: eff, before: now, after: to, reason: ch.reason || "" });
    var bad = rcptCheck(D, r);
    if (bad.length) return { ok: false, errs: bad };          // atomic() trả mọi thứ về như trước
    return { ok: true, delta: delta, take: plan.take || [] };
  }
  function editRcpt(D, r, ch) {
    var sn = sentIn(D, r.cust, r.id, "rcpts", r.code);
    if (sn) return { ok: false, closed: true, errs: ["Phiếu đã nằm trong bản đã phát hành " + sn.code + " – không sửa thẳng; dùng phiếu điều chỉnh (có ngày hiệu lực, giữ lịch sử)"] };
    var cut0 = closedAt(D, r);
    if (cut0 || (ch.date && ch.date < today().slice(0, 8) + "01")) return { ok: false, closed: true, errs: ["Kỳ của phiếu đã chốt (đến " + QG.dmy(cut0 || ch.date) + ") – không sửa ngược; dùng phiếu điều chỉnh có ngày hiệu lực"] };
    if ((r.adjs || []).length) return { ok: false, errs: ["Phiếu đã có điều chỉnh – dùng phiếu điều chỉnh tiếp"] };
    var errs = [], alloc = rcptAlloc(D, r) + rcptRefunded(D, r);
    if (ch.amt != null && r0(ch.amt) < alloc) errs.push("Phiếu đã áp " + QG.fmt(alloc) + "đ vào đơn/hoàn – sửa phân bổ trước khi giảm số tiền");
    if (ch.amt != null && !(r0(ch.amt) > 0)) errs.push("Số tiền phải lớn hơn 0");
    var minEff = D.allocs.filter(function (a) { return a.rcpt === r.id; }).reduce(function (m, a) { return !m || a.eff < m ? a.eff : m; }, "");
    if (ch.date && minEff && ch.date > minEff) errs.push("Phiếu đã phân bổ từ " + QG.dmy(minEff) + " – ngày nhận không được sau ngày đó");
    if (ch.date && !QG.validD(ch.date)) errs.push("Ngày nhận không tồn tại");
    else if (ch.date && ch.date > today()) errs.push("Ngày nhận chưa tới");
    if (errs.length) return { ok: false, errs: errs };
    var b = { amt: r.amt, date: r.date };
    if (ch.amt != null) r.amt = r0(ch.amt);
    if (ch.date) r.date = ch.date;
    (r.log = r.log || []).push({ ts: Date.now(), kind: "edit", before: b, after: { amt: r.amt, date: r.date }, reason: ch.reason || "" });
    return { ok: true };
  }
  /** Chạy fn; nếu không thành công (hoặc lỗi) thì trả phân bổ / hoàn tiền / nhật ký về đúng như trước – không bao giờ ghi dở */
  function atomic(D, fn) {
    var snap = JSON.stringify({ allocs: D.allocs, rfOut: D.rfOut, rc: D.rcpts, oa: D.orders.map(function (o) { return { log: o.log || null, adjs: o.adjs || null }; }), seq: D.biz.seq });
    var res;
    try { res = fn(); } catch (e) { res = { ok: false, errs: ["Lỗi tính toán: " + (e && e.message || e)] }; }
    if (!res || !res.ok) {
      var b = JSON.parse(snap);
      D.allocs = b.allocs; D.rfOut = b.rfOut; D.biz.seq = b.seq;
      D.rcpts.length = b.rc.length;                                 // bỏ phiếu thêm dở; khôi phục từng phiếu TẠI CHỖ
      b.rc.forEach(function (x, i) { var r = D.rcpts[i]; Object.keys(r).forEach(function (k) { delete r[k]; }); Object.keys(x).forEach(function (k) { r[k] = x[k]; }); });
      D.orders.forEach(function (o, i) { var x = b.oa[i]; if (!x) return; ["log", "adjs"].forEach(function (k) { if (x[k] === null) delete o[k]; else o[k] = x[k]; }); });
    }
    return res;
  }
  /** Dùng tiền trả trước của khách cấn vào đơn (không tạo phiếu thu mới). Cấn đủ hoặc không đổi gì. */
  function applyCredit(D, cust, lines, eff) { return atomic(D, function () { return applyCredit0(D, cust, lines, eff); }); }
  function applyCredit0(D, cust, lines, eff) {
    eff = eff || today();
    if (!QG.validD(eff) || eff > today()) return { ok: false, errs: ["Ngày cấn tiền không hợp lệ hoặc chưa tới"] };
    var need = lines.reduce(function (t, l) { return t + r0(l.amt); }, 0);
    if (need > credit(D, cust, eff)) return { ok: false, errs: ["Tiền trả trước chỉ còn " + QG.fmt(credit(D, cust, eff)) + "đ"] };
    var rs = D.rcpts.filter(function (r) { return r.cust === cust && rcptFree(D, r, eff) > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var queue = lines.map(function (l) { return { order: l.order, amt: r0(l.amt) }; }).filter(function (l) { return l.amt > 0; });
    // kiểm trước: đơn đúng khách, chưa hủy, không áp quá số còn nợ
    var errs = [], per = {};
    lines.forEach(function (l) { per[l.order] = (per[l.order] || 0) + r0(l.amt); });
    Object.keys(per).forEach(function (id) {
      var o = byId(D.orders, id);
      if (!o) return errs.push("Không tìm thấy đơn");
      if ((o.cust || "") !== cust) errs.push("Đơn " + o.code + " thuộc khách khác");
      else if (cancelled(o)) errs.push("Đơn " + o.code + " đã hủy");
      else if (per[id] > bal(D, o)) errs.push("Đơn " + o.code + " chỉ còn nợ " + QG.fmt(Math.max(0, bal(D, o))) + "đ");
    });
    if (errs.length) return { ok: false, errs: errs };
    for (var i = 0; i < rs.length && queue.length; i++) {
      var r = rs[i], free = rcptFree(D, r, eff), cur = D.allocs.filter(function (a) { return a.rcpt === r.id && allocLive(D, a, eff); }).map(function (a) { return { order: a.order, amt: a.amt }; });
      while (free > 0 && queue.length) {
        var q = queue[0], take = Math.min(free, q.amt), ex = cur.filter(function (c) { return c.order === q.order; })[0];
        if (ex) ex.amt += take; else cur.push({ order: q.order, amt: take });
        free -= take; q.amt -= take; if (!q.amt) queue.shift();
      }
      var res = setAlloc(D, r, cur, eff, "Cấn tiền trả trước");
      if (!res.ok) return res;
    }
    if (queue.length) return { ok: false, errs: ["Tiền trả trước không đủ cấn tại ngày " + QG.dmy(eff)] };
    return { ok: true };
  }

  /* ---------------- điều chỉnh: trả hàng / giảm giá / hủy ---------------- */
  function soldQty(o) { var m = {}; (o.items || []).forEach(function (l) { if (l.item) m[l.item] = (m[l.item] || 0) + (+l.qty || 0); }); return m; }
  /** Số đã nhận trả theo từng món của đơn (kể cả chưa về kho) */
  function returnedQty(o) {
    var m = {};
    (o.adjs || []).forEach(function (a) { (a.lines || []).forEach(function (l) { if (l.item) m[l.item] = (m[l.item] || 0) + (+l.qty || 0); }); });
    return m;
  }
  /** Ngày hiệu lực SỚM NHẤT cho điều chỉnh đơn (giảm giá / trả hàng / hủy / hàng về): không trước ngày bán, không vào tháng đã chốt,
   *  không vào kỳ của bản đối soát đã phát hành có đơn này (kỳ đã qua). Dùng chung cho ô ngày và lớp lưu. */
  function adjFloor(D, o) {
    var m = o.date, ms = monthStart(), t = today();
    if (m < ms) m = ms;
    (D.stmts || []).forEach(function (s) {
      if (!issued(s) || s.cust !== o.cust || s.scope !== "period" || !s.to || s.to >= t) return;
      if (!(s.data && (s.data.rows || []).some(function (r) { return r.id === o.id || r.code === o.code; }))) return;
      var nx = QB_next(s.to); if (nx > m) m = nx;
    });
    return m;
  }
  function QB_next(d) { var x = QG.parseD(d); x.setDate(x.getDate() + 1); return QG.ymd(x); }
  function floorWhy(D, o, d) {
    var fl = adjFloor(D, o);
    if (d >= fl) return "";
    if (d < o.date) return "Ngày hiệu lực không được trước ngày bán " + QG.dmy(o.date);
    if (d < monthStart()) return "Kỳ tháng " + (+d.slice(5, 7)) + "/" + d.slice(0, 4) + " đã chốt – điều chỉnh được ghi từ " + QG.dmy(fl);
    return "Đơn nằm trong bản đối soát đã phát hành – điều chỉnh được ghi từ " + QG.dmy(fl);
  }
  function addAdj(D, o, a) {
    var v = value(o), amt = a.kind === "cancel" ? v : r0(a.amt);
    if (cancelled(o)) return { ok: false, errs: ["Đơn đã hủy"] };
    if (!QG.validD(a.date || "")) return { ok: false, errs: ["Ngày điều chỉnh không tồn tại" + (a.date ? " (" + a.date + ")" : "")] };
    if (a.date < o.date) return { ok: false, errs: ["Ngày điều chỉnh không được trước ngày bán " + QG.dmy(o.date)] };
    var fw = floorWhy(D, o, a.date); if (fw) return { ok: false, floor: adjFloor(D, o), errs: [fw] };
    if (a.date > today()) return { ok: false, errs: ["Ngày điều chỉnh chưa tới – chỉ ghi việc đã xảy ra (từ ngày bán đến hôm nay)"] };
    if (a.kind !== "cancel" && !(amt > 0)) return { ok: false, errs: ["Nhập số tiền giảm"] };
    if (amt > v) return { ok: false, errs: ["Số giảm " + QG.fmt(amt) + "đ lớn hơn giá trị còn lại của đơn " + QG.fmt(v) + "đ"] };
    // dòng hàng trả: cộng dồn mọi lần trả không vượt số đã bán; hủy đơn = trả nốt phần còn lại
    var sold = soldQty(o), back = returnedQty(o), lines = [], lerr = [];
    if (a.kind === "cancel") Object.keys(sold).forEach(function (it) { var q = sold[it] - (back[it] || 0); if (q > 0) lines.push({ item: it, qty: q, recv: a.recv }); });
    else if (a.kind === "ret") (a.lines || []).forEach(function (l) { if (l.item && +l.qty > 0) lines.push({ item: l.item, qty: +l.qty, recv: l.recv }); });
    var add = {};
    lines.forEach(function (l) {
      add[l.item] = (add[l.item] || 0) + l.qty;
      var it = byId(D.items, l.item), nm = it ? it.name : "món hàng";
      if (!sold[l.item]) lerr.push(nm + " không có trong đơn");
      else if ((back[l.item] || 0) + add[l.item] > sold[l.item]) lerr.push(nm + ": đã bán " + sold[l.item] + ", đã nhận trả " + (back[l.item] || 0) + " – chỉ còn trả được " + Math.max(0, sold[l.item] - (back[l.item] || 0)));
    });
    lines.forEach(function (l) {
      if (typeof l.recv !== "string") return;
      if (!QG.validD(l.recv)) lerr.push("Ngày hàng về không tồn tại (" + l.recv + ")");
      else if (l.recv < a.date || l.recv > today()) lerr.push("Ngày hàng về phải từ ngày phiếu trả " + QG.dmy(a.date) + " đến hôm nay");
    });
    if (lerr.length) return { ok: false, errs: lerr };
    lines = lines.map(function (l) { return { item: l.item, qty: l.qty, recvDate: l.recv ? (typeof l.recv === "string" ? l.recv : a.date) : null }; });
    var x = { id: QG.uid("dc"), kind: a.kind, date: a.date, amt: amt, note: a.note || "", lines: lines, ts: Date.now() };
    (o.adjs = o.adjs || []).push(x);
    (o.log = o.log || []).push({ ts: Date.now(), date: a.date, kind: "adj", text: ({ ret: "Trả hàng", disc: "Giảm giá", cancel: "Hủy đơn" }[a.kind] || "Điều chỉnh") + " −" + QG.fmt(amt) + "đ" });
    return { ok: true, adj: x, over: Math.max(0, paid(D, o) - value(o)) };
  }
  /** Xác nhận hàng khách trả đã về kho (từ lúc này mới cộng tồn) */
  function recvReturn(D, o, adjId, date) {
    date = date || today();
    var a = (o.adjs || []).filter(function (x) { return x.id === adjId; })[0];
    if (!a) return { ok: false, errs: ["Không tìm thấy phiếu trả"] };
    if (!QG.validD(date) || date < a.date || date > today()) return { ok: false, errs: ["Ngày hàng về phải là ngày có thật, từ " + QG.dmy(a.date) + " đến hôm nay"] };
    if (date < monthStart()) return { ok: false, errs: ["Kỳ tháng " + (+date.slice(5, 7)) + " đã chốt – ghi hàng về từ " + QG.dmy(monthStart() > a.date ? monthStart() : a.date) + " (tồn kỳ đã chốt giữ nguyên)"] };
    var n = 0;
    (a.lines || []).forEach(function (l) { if (l.item && l.recvDate === null) { l.recvDate = date; n++; } });
    if (!n) return { ok: false, errs: ["Hàng của phiếu này đã về kho"] };
    (o.log = o.log || []).push({ ts: Date.now(), date: date, kind: "recv", text: "Hàng trả đã về kho" });
    return { ok: true };
  }
  function pendingReturns(o) { return (o.adjs || []).filter(function (a) { return (a.lines || []).some(function (l) { return l.item && l.recvDate === null; }); }); }
  /** Đơn đã thu dư sau điều chỉnh: chuyển thành tiền trả trước, hoặc ghi đã hoàn tiền (tiền ra thật) */
  function resolveOver(D, o, mode, date, note) { return atomic(D, function () { return resolveOver0(D, o, mode, date, note); }); }
  function resolveOver0(D, o, mode, date, note) {
    var over = paid(D, o) - value(o);
    if (over <= 0) return { ok: false, errs: ["Đơn không có tiền thu dư"] };
    if (mode === "credit" && !o.cust) return { ok: false, errs: ["Khách lẻ chưa có hồ sơ – chỉ ghi Đã hoàn tiền hoặc gắn hồ sơ khách trước"] };
    date = date || today();
    if (!QG.validD(date) || date > today() || date < o.date) return { ok: false, errs: ["Ngày phải từ ngày bán " + QG.dmy(o.date) + " đến hôm nay"] };
    var left = over, used = [];
    // giảm phân bổ của đơn, phiếu mới nhất trước
    var as = D.allocs.filter(function (a) { return a.order === o.id && allocLive(D, a); }).sort(function (a, b) { var ra = byId(D.rcpts, a.rcpt), rb = byId(D.rcpts, b.rcpt); return ra.date < rb.date ? 1 : -1; });
    for (var i = 0; i < as.length && left > 0; i++) {
      var r = byId(D.rcpts, as[i].rcpt);
      var effR = D.allocs.reduce(function (m, a) { return a.rcpt === r.id && allocLive(D, a) && a.eff > m ? a.eff : m; }, date < r.date ? r.date : date);   // không ghi lùi trước phân bổ hiện hành của phiếu
      var cur = D.allocs.filter(function (a) { return a.rcpt === r.id && allocLive(D, a, effR); }).map(function (a) { return { order: a.order, amt: a.amt }; });
      var mine = cur.filter(function (c) { return c.order === o.id; })[0];
      if (!mine) continue;
      var cut = Math.min(left, mine.amt);
      mine.amt -= cut; left -= cut; used.push({ rcpt: r.id, amt: cut });
      var res = setAlloc(D, r, cur.filter(function (c) { return c.amt > 0; }), effR, mode === "credit" ? "Thu dư → tiền trả trước" : "Hoàn tiền thu dư");
      if (!res.ok) return res;
    }
    if (mode === "refund") used.forEach(function (u) { D.rfOut.push({ id: QG.uid("ho"), cust: o.cust || "", order: o.id, rcpt: u.rcpt, amt: u.amt, date: date, note: note || "", ts: Date.now() }); });
    (o.log = o.log || []).push({ ts: Date.now(), date: date, kind: "over", text: (mode === "credit" ? "Chuyển " + QG.fmt(over) + "đ thu dư thành tiền trả trước" : "Đã hoàn " + QG.fmt(over) + "đ cho khách") });
    return { ok: true, amt: over };
  }
  /** Hoàn tiền trả trước (chưa phân bổ) cho khách – tiền ra thật */
  function refundCredit(D, cust, amt, date, note) { return atomic(D, function () { return refundCredit0(D, cust, amt, date, note); }); }
  function refundCredit0(D, cust, amt, date, note) {
    amt = r0(amt); date = date || today();
    if (!QG.validD(date)) return { ok: false, errs: ["Ngày hoàn tiền không tồn tại"] };
    if (date > today()) return { ok: false, errs: ["Ngày hoàn tiền chưa tới"] };
    if (date < monthStart()) return { ok: false, errs: ["Kỳ tháng " + (+date.slice(5, 7)) + " đã chốt – ghi hoàn tiền từ " + QG.dmy(monthStart())] };
    if (!(amt > 0) || amt > credit(D, cust, date)) return { ok: false, errs: ["Tiền trả trước chỉ còn " + QG.fmt(credit(D, cust, date)) + "đ"] };
    var left = amt, touched = [];
    D.rcpts.filter(function (r) { return r.cust === cust && rcptFree(D, r, date) > 0; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (r) {
      if (left <= 0) return; var t = Math.min(left, rcptFree(D, r, date)); left -= t;
      D.rfOut.push({ id: QG.uid("ho"), cust: cust, rcpt: r.id, amt: t, date: date, note: note || "", ts: Date.now() });
      touched.push(r);
    });
    // kiểm MỌI mốc sau của từng phiếu: đã phân bổ + đã hoàn ≤ số tiền phiếu (không tự rút phân bổ đã ghi); lỗi → atomic trả về như trước
    var bad = []; touched.forEach(function (r) { bad = bad.concat(rcptCheck(D, r)); });
    if (bad.length) return { ok: false, errs: ["Không hoàn được ngày " + QG.dmy(date) + ": " + bad[0] + ". Chọn ngày hoàn sau các lần phân bổ, hoặc số nhỏ hơn."] };
    return { ok: true };
  }

  /* ---------------- khách lẻ → hồ sơ khách ---------------- */
  function attachWalkin(D, o, cust) {
    if (o.cust) return { ok: false, errs: ["Đơn đã thuộc hồ sơ khách"] };
    var rs = D.allocs.filter(function (a) { return a.order === o.id; }).map(function (a) { return a.rcpt; });
    var bad = rs.filter(function (rid) { return D.allocs.some(function (a) { return a.rcpt === rid && a.order !== o.id; }); });
    if (bad.length) return { ok: false, errs: ["Phiếu thu của đơn đang áp cho đơn khác"] };
    var rfs = D.rfOut.filter(function (x) { return rs.indexOf(x.rcpt) >= 0; });
    if (rfs.some(function (x) { return x.cust && x.cust !== cust; })) return { ok: false, errs: ["Khoản hoàn của phiếu thuộc khách khác – không gắn được"] };
    if (rs.some(function (rid) { var r = byId(D.rcpts, rid); return r && r.cust && r.cust !== cust; })) return { ok: false, errs: ["Phiếu thu của đơn thuộc khách khác"] };
    o.cust = cust;
    rs.forEach(function (rid) { var r = byId(D.rcpts, rid); if (r) { r.cust = cust; (r.log = r.log || []).push({ ts: Date.now(), date: today(), kind: "attach", text: "Gắn vào hồ sơ khách cùng đơn " + o.code }); } });   // cùng phiếu, không tạo phiếu/doanh thu mới
    rfs.forEach(function (x) { x.cust = cust; });                                             // khoản hoàn đi theo phiếu gốc – không mất dấu ở lịch sử khách
    (o.log = o.log || []).push({ ts: Date.now(), date: today(), kind: "attach", text: "Gắn vào hồ sơ khách" });
    return { ok: true };
  }

  /* ---------------- tổng hợp ---------------- */
  /** Doanh thu theo ngày bán (không gồm nợ đầu kỳ) − giảm trừ theo ngày điều chỉnh; tiền thực thu theo ngày nhận */
  function period(D, from, to) {
    var inP = function (d) { return !!d && d >= from && d <= to && QG.validD(d); };   // ngày không hợp lệ: không vào báo cáo cho tới khi sửa (mục Cần rà soát)
    var o = { sales: 0, adj: 0, cash: 0, refundOut: 0, n: 0 };
    D.orders.forEach(function (x) {
      if (x.opening) return;
      if (inP(x.date)) { o.sales += gross(x); o.n++; }
      (x.adjs || []).forEach(function (a) { if (inP(a.date)) o.adj += r0(a.amt); });
    });
    // tiền thu theo ngày nhận (kể cả phiếu hủy sau này); phiếu hủy ghi khoản trừ ở kỳ có ngày hiệu lực hủy
    o.voidOut = 0; o.rcptAdj = 0;
    D.rcpts.forEach(function (r) {
      if (RESTATE && r.void) return;
      if (inP(r.date)) o.cash += RESTATE ? amtAt(r) : r0(r.amt);
      if (!RESTATE) (r.adjs || []).forEach(function (j) { if (inP(j.eff)) o.rcptAdj += r0(j.delta); });
      var ve = voidEff(r);
      if (!RESTATE && ve && inP(ve)) o.voidOut += amtAt(r, ve);
    });
    D.rfOut.forEach(function (f) { if (inP(f.date)) o.refundOut += r0(f.amt); });
    o.revenue = o.sales - o.adj;
    o.cashNet = o.cash + o.rcptAdj - o.voidOut;              // tiền thu vào ròng (chưa trừ hoàn) – giữ nghĩa cũ
    o.netAfterRefund = o.cashNet - o.refundOut;              // thu ròng SAU hoàn tiền cho khách
    o.ar = ar(D, to).total;
    return o;
  }
  /** Công nợ tại ngày X (dùng ngày hiệu lực – đúng số cuối tháng cũ) */
  function ar(D, X) {
    X = X || today();
    var t = { total: 0, late: 0, soon: 0, credit: 0, refund: 0, byCust: {} };
    D.orders.forEach(function (o) {
      var b = bal(D, o, X), k = o.cust || "";
      if (!t.byCust[k]) t.byCust[k] = { owe: 0, late: 0, soon: 0, refund: 0, n: 0, minDue: "" };
      var c = t.byCust[k];
      if (b > 0) {
        t.total += b; c.owe += b; c.n++;
        var ds = dueStatus(D, o, X);
        if (ds && ds.k === "late") { t.late += b; c.late += b; }
        if (ds && ds.k === "soon") { t.soon += b; c.soon += b; }
        if (o.due && (!c.minDue || o.due < c.minDue)) c.minDue = o.due;
      } else if (b < 0) { t.refund -= b; c.refund -= b; }
    });
    D.custs.forEach(function (c) { var cr = credit(D, c.id, X); if (cr) { t.credit += cr; (t.byCust[c.id] = t.byCust[c.id] || { owe: 0, late: 0, soon: 0, refund: 0, n: 0 }).credit = cr; } });
    return t;
  }
  /** Bảng đối soát 1 khách. scope: open (đơn còn nợ) | sel (đơn chọn) | period (from–to). Số liệu khớp công thức. */
  function statement(D, cust, opt) {
    opt = opt || {};
    var X = opt.to || today(), from = opt.scope === "period" ? opt.from : null;
    var mine = D.orders.filter(function (o) { return (o.cust || "") === (cust || ""); });
    var orders = opt.scope === "sel" ? mine.filter(function (o) { return (opt.ids || []).indexOf(o.id) >= 0; })
      : opt.scope === "open" ? mine.filter(function (o) { return bal(D, o, X) > 0; })
      : mine.filter(function (o) { return o.date <= X && (o.date >= from || bal(D, o, prevDay(from)) !== 0 || paid(D, o, X) !== paid(D, o, prevDay(from)) || (o.adjs || []).some(function (a) { return a.date >= from && a.date <= X; })); });
    orders.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.code < b.code ? -1 : 1); });
    var rows = orders.map(function (o) {
      var ds = dueStatus(D, o, X), ms = moneyStatus(D, o, X);
      return { id: o.id, code: o.code, date: o.date, desc: o.desc || (o.items && o.items.length ? o.items.map(function (l) { return l.name; }).join(", ") : ""), opening: !!o.opening,
        value: value(o, X), paid: paid(D, o, X), bal: bal(D, o, X), due: o.due || "", dueT: ds ? ds.t : "", st: ms.t };
    });
    var t = { value: 0, paid: 0, bal: 0 };
    rows.forEach(function (r) { t.value += r.value; t.paid += r.paid; t.bal += r.bal; });
    var res = { cust: cust, scope: opt.scope || "open", from: from, to: X, rows: rows, tot: t, credit: cust ? credit(D, cust, X) : 0 };
    // khoản đã hoàn cho khách (tiền ra) – có ngày + phiếu gốc; kỳ: trong kỳ; còn lại: đến ngày chốt
    var rcIds = {}; D.rcpts.forEach(function (r) { if ((r.cust || "") === (cust || "")) rcIds[r.id] = r; });
    res.refunds = D.rfOut.filter(function (f) { return ((f.cust || "") === (cust || "") || rcIds[f.rcpt]) && f.date <= X && (!from || f.date >= from); })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; })
      .map(function (f) { var r = byId(D.rcpts, f.rcpt); return { id: f.id, date: f.date, amt: r0(f.amt), rcpt: r ? r.code : "", note: f.note || "" }; });
    res.refundTot = res.refunds.reduce(function (a, f) { return a + f.amt; }, 0);
    if (opt.scope === "period") {
      var P = prevDay(from), ids = {}; orders.forEach(function (o) { ids[o.id] = 1; });
      var open = 0, sales = 0, opn = 0, adj = 0, alloc = 0;
      mine.forEach(function (o) {
        open += o.date <= P ? bal(D, o, P) : 0;
        if (o.date >= from && o.date <= X) { if (o.opening) opn += gross(o); else sales += gross(o); }
        (o.adjs || []).forEach(function (a) { if (a.date >= from && a.date <= X) adj += r0(a.amt); });
        alloc += paid(D, o, X) - (o.date <= P ? paid(D, o, P) : paid(D, o, P));
      });
      var close = mine.reduce(function (s, o) { return s + bal(D, o, X); }, 0);
      res.per = { open: open, sales: sales, openIn: opn, adj: adj, alloc: alloc, close: close, ok: open + sales + opn - adj - alloc === close };
      res.rcpts = D.rcpts.filter(function (r) { return r.cust === cust && rcptLive(r, X) && r.date >= from && r.date <= X; }).map(function (r) {
        return { id: r.id, code: r.code, date: r.date, amt: amtAt(r, X), lines: D.allocs.filter(function (a) { return a.rcpt === r.id && allocLive(D, a, X); }).map(function (a) { var o = byId(D.orders, a.order); return { code: o ? o.code : "?", amt: r0(a.amt) }; }), free: rcptFree(D, r, X) };
      });
    }
    return res;
  }

  /* ---------------- VietQR (chuẩn EMVCo của NAPAS) – tạo ngay trên máy, không gửi dữ liệu ra ngoài ---------------- */
  function tlv(id, v) { v = String(v); return id + ("0" + v.length).slice(-2) + v; }
  function crc16(s) {                                   // CRC-16/CCITT-FALSE: đa thức 0x1021, khởi tạo 0xFFFF
    var c = 0xFFFF;
    for (var i = 0; i < s.length; i++) {
      c ^= s.charCodeAt(i) << 8;
      for (var j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return ("000" + c.toString(16).toUpperCase()).slice(-4);
  }
  /** Nội dung chuyển khoản an toàn: chỉ chữ không dấu, số, khoảng trắng; tối đa 25 ký tự */
  function qrPurpose(s) { return QG.norm(String(s || "")).toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 25); }
  function vietqr(o) {
    var bin = String(o.bin || ""), acct = String(o.acct || "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(bin)) return { ok: false, err: "Mã ngân hàng (BIN) phải gồm 6 số" };
    if (!/^[0-9A-Za-z]{4,19}$/.test(acct)) return { ok: false, err: "Số tài khoản chỉ gồm chữ/số, 4–19 ký tự" };
    var amt = o.amount ? r0(o.amount) : 0;
    if (amt < 0 || amt > 9999999999999) return { ok: false, err: "Số tiền không hợp lệ" };
    var bene = tlv("00", bin) + tlv("01", acct);
    var s = tlv("00", "01") + tlv("01", amt ? "12" : "11") + tlv("38", tlv("00", "A000000727") + tlv("01", bene) + tlv("02", "QRIBFTTA")) + tlv("53", "704") + (amt ? tlv("54", String(amt)) : "") + tlv("58", "VN");
    var pur = qrPurpose(o.purpose);
    if (pur) s += tlv("62", tlv("08", pur));
    s += "6304";
    return { ok: true, payload: s + crc16(s), amount: amt, purpose: pur };
  }
  /** Đọc lại payload để đối chiếu (dùng khi kiểm thử / kiểm tra ảnh QR) */
  function parseTLV(s) {
    var o = {}, i = 0;
    while (i < s.length - 4) { var id = s.substr(i, 2), n = +s.substr(i + 2, 2); o[id] = s.substr(i + 4, n); i += 4 + n; }
    return o;
  }
  /* Danh sách mã BIN theo Ngân hàng Nhà nước (sbv.gov.vn, cập nhật 31/12/2023); tên trong ngoặc là tên cũ/tên mới đã đổi */
  var BANKS = [
    ["970436", "Vietcombank"], ["970415", "VietinBank"], ["970418", "BIDV"], ["970405", "Agribank"], ["970407", "Techcombank"], ["970422", "MB Bank"],
    ["970416", "ACB"], ["970432", "VPBank"], ["970423", "TPBank"], ["970403", "Sacombank"], ["970437", "HDBank"], ["970441", "VIB"], ["970443", "SHB"],
    ["970431", "Eximbank"], ["970426", "MSB"], ["970448", "OCB"], ["970440", "SeABank"], ["970429", "SCB"], ["970454", "BVBank (Bản Việt)"],
    ["970449", "LPBank (LienVietPostBank)"], ["970412", "PVcomBank"], ["970409", "Bac A Bank"], ["970400", "Saigonbank"], ["970425", "ABBANK"],
    ["970427", "VietABank"], ["970428", "Nam A Bank"], ["970430", "PGBank"], ["970433", "VietBank"], ["970438", "BaoViet Bank"], ["970452", "KienlongBank"],
    ["970419", "NCB"], ["970414", "MBV (OceanBank)"], ["970406", "Vikki Bank (DongA Bank)"], ["970444", "VCBNeo (CBBank)"], ["970408", "GPBank"],
    ["970439", "Public Bank Việt Nam"], ["970434", "Indovina Bank"], ["970421", "VRB"], ["970424", "Shinhan Bank"], ["970442", "Hong Leong Bank"],
    ["970455", "IBK"], ["970457", "Woori Bank"], ["970458", "UOB"], ["970410", "Standard Chartered"], ["970446", "Co-opBank"], ["970462", "Kookmin Bank (HN)"],
    ["970463", "Kookmin Bank (HCM)"], ["970456", "IBK (HCM)"], ["970466", "KEB Hana (HCM)"], ["970467", "KEB Hana (HN)"], ["970465", "SinoPac"], ["970471", "MAFC"]
  ];

  /* ---------------- hàng hóa (tùy chọn) ---------------- */
  /** Tồn kho tại ngày X: tồn đầu + nhập − bán theo món (đơn hủy trả lại hết) + hàng trả lại */
  function stock(D, itemId, X) {
    X = X || "9999-12-31";
    var it = byId(D.items, itemId); if (!it) return 0;
    var q = +it.open || 0;
    D.stockIns.forEach(function (p) { if (p.cancel || p.date > X) return; (p.lines || []).forEach(function (l) { if (l.item === itemId) q += +l.qty || 0; }); });
    D.orders.forEach(function (o) {
      if (o.date > X) return;
      var sold = (o.items || []).reduce(function (t, l) { return t + (l.item === itemId ? +l.qty || 0 : 0); }, 0);
      if (!sold) return;
      q -= sold;
      var back = 0;
      (o.adjs || []).forEach(function (a) {
        if (a.kind === "cancel" && !a.lines) { if (a.date <= X) back = sold; return; }       // dữ liệu 2.6: hủy đơn = hàng về hết
        (a.lines || []).forEach(function (l) {
          if (l.item !== itemId) return;
          var rd = l.recvDate === undefined ? a.date : l.recvDate;                            // dữ liệu 2.6: không có cờ → về ngày trả
          if (rd && rd <= X) back += +l.qty || 0;                                              // chỉ cộng khi hàng thực sự về
        });
      });
      q += Math.min(back, sold);
    });
    return q;
  }
  function stockInTotal(p) { return (p.lines || []).reduce(function (t, l) { return t + r0((+l.qty || 0) * (+l.cost || 0)); }, 0); }
  function payable(p) { return p.cancel ? 0 : Math.max(0, stockInTotal(p) - (p.pays || []).reduce(function (t, x) { return t + r0(x.amt); }, 0)); }

  /** Dữ liệu cũ có ngày mâu thuẫn → "Cần rà soát" (KHÔNG tự dời ngày) */
  function dateIssues(D) {
    ensure(D); var t = today(), out = [], bad = function (s) { return !QG.validD(s); };
    D.orders.forEach(function (o) {
      if (bad(o.date)) out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": ngày bán không tồn tại (" + o.date + ")" });
      (o.adjs || []).forEach(function (a) {
        if (bad(a.date)) out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": điều chỉnh có ngày không tồn tại (" + a.date + ")" });
        else if (a.date < o.date) out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": điều chỉnh ngày " + QG.dmy(a.date) + " trước ngày bán" });
        (a.lines || []).forEach(function (l) {
          if (!l.recvDate) return;
          if (bad(l.recvDate)) out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": ngày hàng trả về kho không tồn tại (" + l.recvDate + ")" });
          else if (l.recvDate < a.date || l.recvDate > t) out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": hàng trả ghi về kho " + QG.dmy(l.recvDate) + " – ngoài khoảng ngày phiếu trả " + QG.dmy(a.date) + " đến hôm nay" });
        });
      });
    });
    D.rcpts.forEach(function (r) { if (bad(r.date)) out.push({ kind: "rcpt", id: r.id, code: r.code, text: "Phiếu " + r.code + ": ngày nhận không tồn tại (" + r.date + ")" }); });
    // quan hệ bất thường trong dữ liệu cũ (không tự bù tồn / công nợ – chỉ đưa ra rà soát)
    D.rcpts.forEach(function (r) { if (r.void || bad(r.date)) return; var e = rcptCheck(D, r); if (e.length) out.push({ kind: "rcpt", id: r.id, code: r.code, text: e[0] }); });
    D.orders.forEach(function (o) {
      var sold = soldQty(o), back = returnedQty(o);
      Object.keys(back).forEach(function (it) { if (back[it] > (sold[it] || 0)) { var x = byId(D.items, it); out.push({ kind: "order", id: o.id, code: o.code, text: "Đơn " + o.code + ": nhận trả " + back[it] + " " + (x ? x.name : "món") + " – nhiều hơn số đã bán " + (sold[it] || 0) }); } });
    });
    D.allocs.forEach(function (a) { if (a.eff && bad(a.eff)) { var r = byId(D.rcpts, a.rcpt); out.push({ kind: "rcpt", id: a.rcpt, code: r ? r.code : "", text: "Phân bổ của phiếu " + (r ? r.code : "") + ": ngày hiệu lực không tồn tại (" + a.eff + ")" }); } });
    return out;
  }
  var QB = { allocFrom: allocFrom, overAt: overAt, delLock: delLock, adjFloor: adjFloor, floorWhy: floorWhy, dateIssues: dateIssues, issued: issued, sentIn: sentIn, orderLock: orderLock, editOrder: editOrder, delOrder: delOrder, rcptsOnlyFor: rcptsOnlyFor, custPurgeWhy: custPurgeWhy, purgeCust: purgeCust, rcptCheck: rcptCheck, rcptFloor: rcptFloor, ensure: ensure, nextCode: nextCode, gross: gross, value: value, paid: paid, bal: bal, cancelled: cancelled, moneyStatus: moneyStatus, dueStatus: dueStatus,
    rcptAlloc: rcptAlloc, rcptFree: rcptFree, rcptAvail: rcptAvail, rcptRefunded: rcptRefunded, credit: credit, openOrders: openOrders, suggestFIFO: suggestFIFO, checkAlloc: checkAlloc, setAlloc: setAlloc,
    addRcpt: addRcpt, dupRcpt: dupRcpt, voidRcpt: voidRcpt, editRcpt: editRcpt, applyCredit: applyCredit, addAdj: addAdj, resolveOver: resolveOver, refundCredit: refundCredit,
    attachWalkin: attachWalkin, recvReturn: recvReturn, amtAt: amtAt, adjRcpt: adjRcpt, adjPlan: adjPlan, closedAt: closedAt, pendingReturns: pendingReturns, returnedQty: returnedQty, soldQty: soldQty, restated: restated, atomic: atomic, voidEff: voidEff, period: period, ar: ar, statement: statement, allocLive: allocLive, crc16: crc16, vietqr: vietqr, parseTLV: parseTLV, qrPurpose: qrPurpose, BANKS: BANKS,
    stock: stock, stockInTotal: stockInTotal, payable: payable, prevDay: prevDay };
  root.QB = QB;
  if (typeof module !== "undefined") module.exports = QB;
})(typeof window !== "undefined" ? window : globalThis);
