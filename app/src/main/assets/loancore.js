/* Quản Gia – lõi SỔ VAY & CHO VAY (gia đình). Không dính sổ Kinh doanh.
   Nguyên tắc:
   - Gốc cho vay / thu hồi gốc / nhận tiền vay / trả gốc vay = tiền ra/vào, KHÔNG phải thu nhập / chi tiêu.
   - Lãi thực nhận = thu nhập; lãi thực trả = chi phí. Lãi mới "xác nhận phải thu/trả" chưa phải tiền.
   - Mỗi lần nhận / trả là MỘT bản ghi (lpays) có 2 phần gốc + lãi.
   - Không xóa cứng khoản đã có giao dịch; sai thì hủy có lý do (giữ lịch sử). Tháng đã qua: hủy có hiệu lực ở kỳ đang mở.
   - Kiểm gốc tại MỌI mốc: đã thu/trả gốc ≤ gốc ban đầu; lỗi thì trả mọi thứ về như trước. */
(function () {
  "use strict";
  var QL = window.QL = {};
  function today() { return QG.ymd(new Date()); }
  function monthStart() { return today().slice(0, 8) + "01"; }
  function r0(v) { return Math.round(+v || 0); }
  function okDate(s) { return QG.validD(s); }
  function uid(p) { return QG.uid ? QG.uid(p) : p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  var DIR = { out: { t: "Tôi cho vay", pfx: "CV", pay: "Nhận tiền", left: "Gốc còn phải thu", got: "Gốc đã thu", intGot: "Lãi đã thực nhận", intDue: "Lãi còn phải thu", start: "Giao tiền cho vay", who: "Người vay" },
              in: { t: "Tôi đi vay", pfx: "DV", pay: "Ghi trả", left: "Gốc còn phải trả", got: "Gốc đã trả", intGot: "Lãi đã thực trả", intDue: "Lãi còn phải trả", start: "Nhận tiền vay", who: "Người cho vay" } };
  QL.DIR = DIR;

  function ensure(D) {
    if (!Array.isArray(D.lpeople)) D.lpeople = [];
    if (!Array.isArray(D.loans)) D.loans = [];
    if (!Array.isArray(D.lpays)) D.lpays = [];
    if (!Array.isArray(D.lints)) D.lints = [];
    if (!D.lseq || typeof D.lseq !== "object") D.lseq = { out: 0, in: 0 };
    return D;
  }
  /** Bản ghi còn hiệu lực tại ngày X (đã hủy từ ngày hiệu lực hủy trở đi thì không tính) */
  function live(x, X) { X = X || "9999-12-31"; return x.date <= X && !(x.void && x.void.eff <= X); }
  function pays(D, L) { return D.lpays.filter(function (p) { return p.loan === L.id; }); }
  function ints(D, L) { return D.lints.filter(function (x) { return x.loan === L.id; }); }
  function prinPaid(D, L, X) { return pays(D, L).reduce(function (t, p) { return t + (live(p, X) ? r0(p.prin) : 0); }, 0); }
  function intPaid(D, L, X) { return pays(D, L).reduce(function (t, p) { return t + (live(p, X) ? r0(p.int) : 0); }, 0); }
  function prinLeft(D, L, X) { return r0(L.amt) - prinPaid(D, L, X); }
  /** Lãi đã xác nhận (phải thu / phải trả) trừ phần đã miễn / bỏ */
  function intConfirmed(D, L, X) { return ints(D, L).reduce(function (t, x) { return t + (live(x, X) ? (x.kind === "waive" ? -r0(x.amt) : r0(x.amt)) : 0); }, 0); }
  function hasConfirmed(D, L) { return ints(D, L).some(function (x) { return live(x) && x.kind === "charge"; }); }
  /** Lãi còn phải thanh toán: null = chưa nhập lãi (khác với 0) */
  function intLeft(D, L, X) { return hasConfirmed(D, L) ? Math.max(0, intConfirmed(D, L, X) - intPaid(D, L, X)) : null; }
  function isClosed(L) { return !!L.closed; }
  function isVoid(L) { return !!(L.void); }

  /** Trạng thái khoản: closed · void · intonly (hết gốc còn lãi) · late · soon · open · nodue */
  /** Trạng thái hạn – TÁCH khỏi số dư: còn phải thu/trả (gốc hoặc lãi đã xác nhận) + có hạn mới xếp late / soon */
  function dueState(D, L) {
    if (isVoid(L) || isClosed(L)) return { k: "none", t: "" };
    if (prinLeft(D, L) <= 0 && !(intLeft(D, L) > 0)) return { k: "none", t: "" };
    if (!L.due) return { k: "nodue", t: "Chưa đặt hạn" };
    var dd = QG.daysBetween(QG.parseD(today()), QG.parseD(L.due));
    if (dd < 0) return { k: "late", t: "Quá hạn " + (-dd) + " ngày", d: dd };
    if (dd === 0) return { k: "soon", t: "Đến hạn hôm nay", d: 0 };
    if (dd <= 7) return { k: "soon", t: "Còn " + dd + " ngày đến hạn", d: dd };
    return { k: "open", t: "Hạn " + QG.dmy(L.due), d: dd };
  }
  /** Câu số dư: "Còn phải thu 6.000.000đ gốc + 200.000đ lãi" / "Còn phải thu 200.000đ lãi" */
  function leftText(D, L) {
    var pl = prinLeft(D, L), il = intLeft(D, L) || 0, w = L.dir === "out" ? "thu" : "trả", parts = [];
    if (pl > 0) parts.push(QG.fmt(pl) + "đ gốc"); if (il > 0) parts.push(QG.fmt(il) + "đ lãi");
    return parts.length ? "Còn phải " + w + " " + parts.join(" + ") : "Không còn phải " + w;
  }
  /** Trạng thái khoản: k = closed · void · intonly (hết gốc còn lãi) · zero (đủ điều kiện đóng) · late · soon · open · nodue; due = trạng thái hạn riêng */
  function status(D, L) {
    if (isVoid(L)) return { k: "void", t: "Đã hủy khoản", due: { k: "none" } };
    if (isClosed(L)) return { k: "closed", t: "Đã tất toán " + QG.dmy(L.closed.date), due: { k: "none" } };
    var pl = prinLeft(D, L), il = intLeft(D, L), ds = dueState(D, L);
    if (pl === 0 && il > 0) return { k: "intonly", t: "Hết gốc · " + leftText(D, L), due: ds };
    if (pl === 0) return { k: "zero", t: "Hết gốc – có thể đóng khoản", due: ds };
    return { k: ds.k, t: ds.t, d: ds.d, due: ds };
  }
  /** Bộ lọc danh sách: open · soon · late · closed – theo trạng thái hạn (khoản hết gốc còn lãi vẫn vào Quá hạn / Sắp đến hạn) */
  function inFilter(D, L, f) {
    var s = status(D, L);
    if (f === "closed") return s.k === "closed";
    if (s.k === "closed" || s.k === "void") return false;
    if (f === "late") return s.due.k === "late";
    if (f === "soon") return s.due.k === "soon";
    return true;
  }

  /** Kiểm tại mọi mốc: gốc đã thu/trả ≤ gốc ban đầu (không âm gốc); lãi đã thanh toán ≤ lãi đã xác nhận (khi đã nhập lãi) */
  /** Ảnh chụp lần trả/lãi của 1 khoản TRƯỚC khi sửa – để chỉ chặn vi phạm MỚI (dữ liệu cũ đã lệch không khóa cứng khoản) */
  function pre(D, L) { return { lpays: JSON.parse(JSON.stringify(pays(D, L))), lints: JSON.parse(JSON.stringify(ints(D, L))) }; }
  function check(D, L, before) {
    var ms = {}, errs = [];
    ms[L.date] = 1;
    pays(D, L).forEach(function (p) { ms[p.date] = 1; if (p.void) ms[p.void.eff] = 1; });
    ints(D, L).forEach(function (x) { ms[x.date] = 1; if (x.void) ms[x.void.eff] = 1; });
    Object.keys(ms).sort().forEach(function (X) {
      if (errs.length) return;
      var pp = prinPaid(D, L, X);
      if (pp > r0(L.amt)) errs.push("Tại ngày " + QG.dmy(X) + " gốc đã " + (L.dir === "out" ? "thu" : "trả") + " " + QG.fmt(pp) + "đ – vượt gốc " + QG.fmt(L.amt) + "đ");
    });
    if (!errs.length && hasConfirmed(D, L)) {
      // tại MỌI mốc: lãi đã xác nhận (sau miễn) không âm; tại mốc miễn lãi: không miễn quá phần còn phải thanh toán lúc đó
      var keys = Object.keys(ms).sort();
      keys.forEach(function (X) {
        if (errs.length) return;
        var icX = intConfirmed(D, L, X);
        if (icX < 0) errs.push("Tại ngày " + QG.dmy(X) + " số lãi miễn / bỏ vượt số lãi đã xác nhận (lãi xác nhận sẽ thành " + QG.fmt(icX) + "đ) – miễn lãi phải sau ngày xác nhận lãi");
      });
      ints(D, L).forEach(function (x) {
        if (errs.length || x.kind !== "waive" || !live(x)) return;
        var icW = intConfirmed(D, L, x.date), ipW = intPaid(D, L, x.date);
        if (ipW > icW) errs.push("Tại ngày " + QG.dmy(x.date) + " lãi đã thanh toán " + QG.fmt(ipW) + "đ – chỉ còn " + QG.fmt(Math.max(0, icW + r0(x.amt) - ipW)) + "đ để miễn");
      });
      // tại MỌI mốc (cuối ngày): lãi đã thanh toán không vượt lãi đã xác nhận – miễn lãi hồi tố không được "cắt" dưới phần đã thu/trả trong quá khứ
      keys.forEach(function (X) {
        if (errs.length) return;
        var ex = intPaid(D, L, X) - intConfirmed(D, L, X), ex0 = before ? intPaid(before, L, X) - intConfirmed(before, L, X) : 0;
        if (ex > 0 && ex > ex0) errs.push("Tại ngày " + QG.dmy(X) + " đã " + (L.dir === "out" ? "nhận" : "trả") + " " + QG.fmt(intPaid(D, L, X)) + "đ lãi nhưng lãi xác nhận chỉ còn " + QG.fmt(Math.max(0, intConfirmed(D, L, X))) + "đ – không áp được thay đổi này từ ngày đó. Chọn ngày hiệu lực sau các lần đã " + (L.dir === "out" ? "nhận" : "trả") + " lãi, hoặc lập điều chỉnh ở kỳ hiện tại");
      });
      var ic = intConfirmed(D, L), ip = intPaid(D, L);
      if (!errs.length && ip > ic) errs.push("Lãi đã thanh toán " + QG.fmt(ip) + "đ vượt lãi đã xác nhận " + QG.fmt(ic) + "đ – điều chỉnh số lãi đã xác nhận trước");
    }
    return errs;
  }
  /** Chạy fn; lỗi (trả về ok:false hoặc ném lỗi) → trả sổ vay về đúng như trước */
  function atomic(D, fn) {
    ensure(D);
    var snap = JSON.stringify({ p: D.lpeople, l: D.loans, y: D.lpays, i: D.lints, s: D.lseq });
    var res;
    try { res = fn(); } catch (e) { res = { ok: false, errs: [String(e && e.message || e)] }; }
    if (!res || !res.ok) {                                         // trả về TẠI CHỖ: màn đang mở vẫn giữ đúng bản ghi (không thành bản sao mồ côi)
      var b = JSON.parse(snap);
      restore(D.lpeople, b.p); restore(D.loans, b.l); restore(D.lpays, b.y); restore(D.lints, b.i);
      Object.keys(D.lseq).forEach(function (k) { delete D.lseq[k]; }); Object.keys(b.s).forEach(function (k) { D.lseq[k] = b.s[k]; });
    }
    return res;
  }
  function restore(arr, snapArr) {
    var by = {}; arr.forEach(function (o) { by[o.id] = o; });
    var out = snapArr.map(function (x) { var o = by[x.id]; if (!o) return x; Object.keys(o).forEach(function (k) { delete o[k]; }); Object.keys(x).forEach(function (k) { o[k] = x[k]; }); return o; });
    arr.length = 0; out.forEach(function (o) { arr.push(o); });
  }
  function log(L, kind, text) { (L.log = L.log || []).push({ ts: Date.now(), date: today(), kind: kind, text: text }); }
  function person(D, id) { return QG.byId(D.lpeople, id); }
  function findDup(D, key) { if (!key) return null; return D.loans.filter(function (L) { return L.idem === key; })[0] || D.lpays.filter(function (p) { return p.idem === key; })[0] || D.lints.filter(function (x) { return x.idem === key; })[0] || null; }

  /** Tạo khoản. o: dir(out|in), mode(new|carry), person | name+phone, amt, date, due, before[], rate(none|yes), note, files, idem */
  function addLoan(D, o) {
    ensure(D);
    var dup = findDup(D, o.idem); if (dup) return { ok: true, L: dup, again: true };
    return atomic(D, function () {
      var errs = [], t = today();
      if (o.dir !== "out" && o.dir !== "in") errs.push("Chọn Tôi cho vay hoặc Tôi đi vay");
      var pid = o.person, name = String(o.name || "").trim();
      if (!pid && !name) errs.push("Nhập tên người");
      if (pid && !person(D, pid)) errs.push("Không tìm thấy người đã chọn");
      var amt = r0(o.amt); if (!(amt > 0)) errs.push(o.mode === "carry" ? "Nhập số gốc còn lại tại ngày chuyển sổ" : "Nhập số tiền gốc");
      if (!okDate(o.date)) errs.push(o.date ? "Ngày không tồn tại (" + o.date + ")" : "Chọn ngày");
      else if (o.date > t) errs.push("Không ghi tiền với ngày chưa tới");
      if (o.due && (!okDate(o.due) || o.due < o.date)) errs.push("Hạn trả phải từ ngày " + (okDate(o.date) ? QG.dmy(o.date) : "giao tiền") + " trở đi");
      if (errs.length) return { ok: false, errs: errs };
      if (!pid) {
        var ex = D.lpeople.filter(function (x) { return QG.norm(x.name) === QG.norm(name) && (x.phone || "") === String(o.phone || "").trim(); })[0];
        if (ex) pid = ex.id;
        else { pid = uid("lp"); D.lpeople.push({ id: pid, name: name, phone: String(o.phone || "").trim(), ts: Date.now() }); }
      }
      D.lseq[o.dir] = (D.lseq[o.dir] || 0) + 1;
      var L = { id: uid("ln"), code: DIR[o.dir].pfx + String(D.lseq[o.dir]).padStart(4, "0"), dir: o.dir, mode: o.mode === "carry" ? "carry" : "new", person: pid, amt: amt, date: o.date,
        due: o.due || "", before: (o.before || [3]).filter(function (b) { return b >= 0; }), rate: o.rate === "yes" ? "yes" : "none", note: String(o.note || "").trim(), files: (o.files || []).slice(), ts: Date.now(), idem: o.idem || "", log: [] };
      log(L, "create", (L.mode === "carry" ? "Nhập số dư khoản cũ " : DIR[o.dir].start + " ") + QG.fmt(amt) + "đ ngày " + QG.dmy(o.date) + (L.mode === "carry" ? " (không tạo dòng tiền)" : ""));
      D.loans.push(L);
      return { ok: true, L: L };
    });
  }
  /** Ghi một lần nhận / trả. x: date, tot, prin, int, note, files, idem */
  function addPay(D, L, x) {
    ensure(D);
    var dup = findDup(D, x.idem); if (dup) return { ok: true, p: dup, again: true };
    var B0 = pre(D, L);
    return atomic(D, function () {
      var errs = [], t = today(), prin = r0(x.prin), it = r0(x.int), tot = r0(x.tot);
      if (isVoid(L)) errs.push("Khoản đã hủy");
      if (isClosed(L)) errs.push("Khoản đã tất toán");
      if (!okDate(x.date)) errs.push(x.date ? "Ngày không tồn tại (" + x.date + ")" : "Chọn ngày");
      else if (x.date > t) errs.push("Không ghi tiền với ngày chưa tới");
      else if (x.date < L.date) errs.push("Ngày phải từ " + QG.dmy(L.date) + " (ngày " + (L.mode === "carry" ? "chuyển sổ" : "giao tiền") + ") trở đi");
      if (prin < 0 || it < 0) errs.push("Gốc và lãi không được âm");
      if (!(tot > 0)) errs.push("Nhập tổng tiền");
      else if (prin + it !== tot) errs.push("Tổng " + QG.fmt(tot) + "đ ≠ Gốc " + QG.fmt(prin) + "đ + Lãi " + QG.fmt(it) + "đ – chia lại cho khớp");
      if (it > 0 && L.rate !== "yes") errs.push("Khoản này ghi Không lãi – đổi sang Có lãi trước khi ghi tiền lãi");
      var pl = prinLeft(D, L); if (prin > pl) errs.push("Gốc " + QG.fmt(prin) + "đ vượt gốc còn lại " + QG.fmt(pl) + "đ – không tự biến phần thừa thành lãi");
      var il = intLeft(D, L); if (il !== null && it > il) errs.push("Lãi " + QG.fmt(it) + "đ vượt lãi đã xác nhận còn phải thanh toán " + QG.fmt(il) + "đ – sửa số lãi đã xác nhận trước");
      if (errs.length) return { ok: false, errs: errs };
      var p = { id: uid("lt"), loan: L.id, date: x.date, tot: tot, prin: prin, int: it, note: String(x.note || "").trim(), files: (x.files || []).slice(), ts: Date.now(), idem: x.idem || "" };
      D.lpays.push(p);
      var bad = check(D, L, B0); if (bad.length) return { ok: false, errs: bad };
      log(L, "pay", (L.dir === "out" ? "Nhận " : "Trả ") + QG.fmt(tot) + "đ ngày " + QG.dmy(x.date) + " = gốc " + QG.fmt(prin) + "đ + lãi " + QG.fmt(it) + "đ");
      return { ok: true, p: p, left: prinLeft(D, L) };
    });
  }
  /** Hủy một lần trả đã ghi (có lý do). Tháng đã qua → hiệu lực ở kỳ đang mở; không viết lại tháng cũ */
  function voidPay(D, p, reason, eff) {
    ensure(D);
    var L0 = QG.byId(D.loans, p.loan), B0 = L0 ? pre(D, L0) : null;
    return atomic(D, function () {
      var L = QG.byId(D.loans, p.loan), t = today(); eff = eff || t;
      var min = p.date < monthStart() ? monthStart() : p.date;
      if (p.void) return { ok: false, errs: ["Lần này đã hủy"] };
      if (!String(reason || "").trim()) return { ok: false, errs: ["Nhập lý do hủy"] };
      if (!okDate(eff) || eff < min || eff > t) return { ok: false, errs: ["Ngày hiệu lực hủy phải từ " + QG.dmy(min) + " đến hôm nay" + (p.date < monthStart() ? " (tháng cũ giữ nguyên số)" : "")] };
      p.void = { eff: eff, reason: String(reason).trim(), ts: Date.now() };
      if (L && L.closed) { delete L.closed; log(L, "reopen", "Mở lại khoản vì hủy lần trả"); }
      if (L) { var bad = check(D, L, B0); if (bad.length) return { ok: false, errs: bad }; log(L, "void", "Hủy lần " + QG.fmt(p.tot) + "đ ngày " + QG.dmy(p.date) + " – " + p.void.reason + " (hiệu lực " + QG.dmy(eff) + ")"); }
      return { ok: true };
    });
  }
  /** Lãi đã xác nhận phải thu / trả (chưa phải tiền) hoặc miễn / bỏ lãi (điều chỉnh, không tạo dòng tiền) */
  function addInt(D, L, x) {
    ensure(D);
    var dup = findDup(D, x.idem); if (dup) return { ok: true, again: true };
    var B0 = pre(D, L);
    return atomic(D, function () {
      var amt = r0(x.amt), kind = x.kind === "waive" ? "waive" : "charge", t = today();
      if (isVoid(L) || isClosed(L)) return { ok: false, errs: ["Khoản đã " + (isVoid(L) ? "hủy" : "tất toán")] };
      if (L.rate !== "yes") return { ok: false, errs: ["Khoản này ghi Không lãi – đổi sang Có lãi trước"] };
      if (!(amt > 0)) return { ok: false, errs: ["Nhập số lãi"] };
      if (!okDate(x.date) || x.date > t || x.date < L.date) return { ok: false, errs: ["Ngày phải từ " + QG.dmy(L.date) + " đến hôm nay"] };
      if (kind === "waive") {
        if (!String(x.note || "").trim()) return { ok: false, errs: ["Nhập lý do miễn / bỏ lãi"] };
        var il = intLeft(D, L), ilX = hasConfirmed(D, L) ? Math.max(0, intConfirmed(D, L, x.date) - intPaid(D, L, x.date)) : null;
        if (il === null) return { ok: false, errs: ["Chưa xác nhận lãi nào – không có gì để miễn"] };
        if (!ilX) return { ok: false, errs: ["Ngày " + QG.dmy(x.date) + " chưa có lãi đã xác nhận còn phải thanh toán – miễn lãi phải từ sau ngày xác nhận lãi"] };
        if (amt > Math.min(il, ilX)) return { ok: false, errs: ["Chỉ miễn được tối đa " + QG.fmt(Math.min(il, ilX)) + "đ (phần lãi còn phải thanh toán tại ngày " + QG.dmy(x.date) + ")"] };
      }
      D.lints.push({ id: uid("li"), loan: L.id, kind: kind, date: x.date, amt: amt, note: String(x.note || "").trim(), ts: Date.now(), idem: x.idem || "" });
      var bad = check(D, L, B0); if (bad.length) return { ok: false, errs: bad };
      log(L, kind, (kind === "waive" ? "Miễn / bỏ lãi " : "Xác nhận lãi phải " + (L.dir === "out" ? "thu " : "trả ")) + QG.fmt(amt) + "đ" + (x.note ? " – " + x.note : ""));
      return { ok: true };
    });
  }
  function setRate(D, L, rate) {
    return atomic(D, function () {
      if (rate === "none" && (intPaid(D, L) > 0 || hasConfirmed(D, L))) return { ok: false, errs: ["Khoản đã có tiền lãi – không đổi về Không lãi"] };
      L.rate = rate === "yes" ? "yes" : "none"; log(L, "rate", rate === "yes" ? "Đổi sang Có lãi (nhập tay)" : "Đổi sang Không lãi"); return { ok: true };
    });
  }
  function setDue(D, L, due, before) {
    return atomic(D, function () {
      if (due && (!okDate(due) || due < L.date)) return { ok: false, errs: ["Hạn trả phải từ " + QG.dmy(L.date) + " trở đi"] };
      var old = L.due; L.due = due || ""; if (before) L.before = before.slice();
      log(L, "due", old === L.due ? "Đổi nhắc trước hạn" : "Đổi hạn: " + (old ? QG.dmy(old) : "chưa đặt") + " → " + (L.due ? QG.dmy(L.due) : "bỏ hạn"));
      return { ok: true };
    });
  }
  /** Ngày sớm nhất được đóng: sau mọi giao dịch còn hiệu lực (gốc về 0 từ ngày đó) */
  function closeFloor(D, L) {
    var m = L.date;
    pays(D, L).forEach(function (p) { if (live(p) && p.date > m) m = p.date; if (p.void && p.void.eff > m) m = p.void.eff; });
    ints(D, L).forEach(function (x) { if (live(x) && x.date > m) m = x.date; });
    return m;
  }
  /** Đủ điều kiện đóng khoản (không ghi thêm tiền) tại ngày date? */
  function canClose(D, L, date, noInt) {
    date = date || today();
    var w = L.dir === "out" ? "thu" : "trả", errs = [];
    if (isVoid(L) || isClosed(L)) return { ok: false, errs: ["Khoản đã " + (isVoid(L) ? "hủy" : "đóng")] };
    if (!okDate(date)) return { ok: false, errs: ["Ngày đóng không tồn tại"] };
    if (date > today()) errs.push("Ngày đóng chưa tới – chỉ đóng từ hôm nay trở về trước");
    var fl = closeFloor(D, L);
    if (date < fl) errs.push("Ngày đóng phải từ " + QG.dmy(fl) + " (sau lần giao dịch cuối) trở đi");
    var pl = prinLeft(D, L, date);
    if (pl > 0) errs.push("Tại ngày " + QG.dmy(date) + " còn " + QG.fmt(pl) + "đ gốc phải " + w + " – ghi " + (L.dir === "out" ? "Nhận tiền" : "Ghi trả") + " trước");
    if (hasConfirmed(D, L)) { var il = Math.max(0, intConfirmed(D, L, date) - intPaid(D, L, date)); if (il > 0) errs.push("Còn " + QG.fmt(il) + "đ lãi đã xác nhận – " + w + " nốt hoặc Miễn lãi trước khi đóng"); }
    else if (L.rate === "yes" && !noInt) errs.push("Lãi chưa xác nhận – xác nhận rõ “Không còn lãi phải " + w + "” để đóng");
    return errs.length ? { ok: false, errs: errs, floor: fl } : { ok: true, floor: fl };
  }
  /** Đóng khoản (KHÔNG ghi thêm tiền): không phát sinh dòng tiền nào */
  function close(D, L, x) {
    ensure(D); x = x || {};
    return atomic(D, function () {
      var c = canClose(D, L, x.date || today(), x.noInt); if (!c.ok) return c;
      L.closed = { date: x.date || today(), ts: Date.now(), noInt: !!x.noInt && !hasConfirmed(D, L) && L.rate === "yes" };
      log(L, "close", "Đóng khoản ngày " + QG.dmy(L.closed.date) + " (không ghi thêm tiền)" + (L.closed.noInt ? " · xác nhận không còn lãi" : ""));
      return { ok: true };
    });
  }
  /** Tất toán: ghi phần còn lại (nếu có) rồi đóng khoản, cùng thành công hoặc cùng hủy.
   *  x: date, prin, int, noInt (xác nhận không còn lãi khi lãi chưa xác định), note, files, idem */
  function settle(D, L, x) {
    ensure(D);
    if (x.idem && findDup(D, x.idem) && isClosed(L)) return { ok: true, again: true };
    return atomic(D, function () {
      if (isVoid(L) || isClosed(L)) return { ok: false, errs: ["Khoản đã " + (isVoid(L) ? "hủy" : "tất toán")] };
      var prin = r0(x.prin), it = r0(x.int), pl = prinLeft(D, L);
      if (prin !== pl) return { ok: false, errs: ["Tất toán phải " + (L.dir === "out" ? "thu" : "trả") + " đủ gốc còn lại " + QG.fmt(pl) + "đ"] };
      if (prin + it > 0) { var r = addPay(D, L, { date: x.date, tot: prin + it, prin: prin, int: it, note: x.note || "Tất toán", files: x.files, idem: x.idem }); if (!r.ok) return r; }
      var il = intLeft(D, L);
      if (il !== null && il > 0) return { ok: false, errs: ["Còn " + QG.fmt(il) + "đ lãi đã xác nhận chưa thanh toán – ghi thêm lãi hoặc miễn / bỏ lãi trước"] };
      if (il === null && L.rate === "yes" && !x.noInt) return { ok: false, errs: ["Lãi chưa xác định – xác nhận “Không còn lãi phải " + (L.dir === "out" ? "thu" : "trả") + "” để đóng khoản"] };
      var cc = canClose(D, L, x.date || today(), x.noInt); if (!cc.ok) return cc;      // kiểm ngày đóng & số dư TẠI ngày đó
      L.closed = { date: x.date || today(), ts: Date.now() };
      log(L, "close", "Tất toán ngày " + QG.dmy(L.closed.date) + (il === null && L.rate === "yes" ? " · xác nhận không còn lãi" : ""));
      return { ok: true };
    });
  }
  /** Khoản chưa có giao dịch: xóa hẳn nếu trong kỳ đang mở; còn lại hủy có lý do (đảo dòng tiền ở kỳ mở) */
  function removeLoan(D, L, reason) {
    return atomic(D, function () {
      if (pays(D, L).some(function (p) { return !p.void; })) return { ok: false, errs: ["Khoản đã có lần nhận / trả – không xóa. Hủy từng lần trả trước, rồi hủy khoản."] };
      var hard = !pays(D, L).length && !ints(D, L).length && (L.mode === "carry" || L.date >= monthStart());
      if (hard) { D.loans = D.loans.filter(function (x) { return x !== L; }); return { ok: true, hard: true, files: (L.files || []).map(function (f) { return f.file; }) }; }
      if (!String(reason || "").trim()) return { ok: false, errs: ["Nhập lý do hủy khoản"] };
      L.void = { eff: L.date < monthStart() ? today() : L.date, reason: String(reason).trim(), ts: Date.now() };
      log(L, "voidloan", "Hủy khoản – " + L.void.reason);
      return { ok: true, hard: false };
    });
  }

  /** Dòng tiền trong kỳ per ("2026-12" | "2026"), theo ngày thực nhận / thực trả. Hủy: đảo ở tháng hiệu lực hủy.
   *  intIn = lãi thực nhận (thu nhập) · intOut = lãi thực trả (chi phí) · prinIn / prinOut = gốc vào / ra (không phải thu/chi) */
  function flows(D, per) {
    ensure(D);
    var r = { intIn: 0, intOut: 0, prinIn: 0, prinOut: 0 }, t = today();
    var inP = function (d) { return d && d <= t && d.slice(0, per.length) === per && QG.validD(d); };   // ngày sai: không vào báo cáo
    var addTx = function (dir, prin, it, sign) {   // dir: "in" = tiền vào túi mình
      if (dir === "in") { r.prinIn += sign * prin; r.intIn += sign * it; } else { r.prinOut += sign * prin; r.intOut += sign * it; }
    };
    D.loans.forEach(function (L) {
      if (L.mode !== "carry") {                                     // giao tiền cho vay = ra; nhận tiền vay = vào
        var d0 = L.dir === "out" ? "outx" : "inx";
        if (inP(L.date)) addTx(d0 === "outx" ? "out" : "in", r0(L.amt), 0, 1);
        if (L.void && inP(L.void.eff)) addTx(d0 === "outx" ? "out" : "in", r0(L.amt), 0, -1);
      }
    });
    D.lpays.forEach(function (p) {
      var L = QG.byId(D.loans, p.loan); if (!L) return;
      var dir = L.dir === "out" ? "in" : "out";                     // thu về khi cho vay; trả ra khi đi vay
      if (inP(p.date)) addTx(dir, r0(p.prin), r0(p.int), 1);
      if (p.void && inP(p.void.eff)) addTx(dir, r0(p.prin), r0(p.int), -1);
    });
    return r;
  }
  /** Các giao dịch tiền (để hiện ở sổ Thu–Chi, nhãn Vay/cho vay) trong kỳ per */
  function txns(D, per) {
    ensure(D);
    var out = [], t = today(), inP = function (d) { return d && d <= t && d.slice(0, per.length) === per && QG.validD(d); };
    D.loans.forEach(function (L) {
      var pn = (person(D, L.person) || {}).name || "";
      if (L.mode !== "carry" && inP(L.date)) out.push({ id: L.id, loan: L, d: L.date, ts: L.ts, kind: "start", io: L.dir === "out" ? "out" : "in", tot: r0(L.amt), prin: r0(L.amt), int: 0, who: pn, voided: !!L.void });
      if (L.void && L.mode !== "carry" && inP(L.void.eff) && L.void.eff !== L.date) out.push({ id: L.id + "v", loan: L, d: L.void.eff, ts: L.void.ts, kind: "unstart", io: L.dir === "out" ? "in" : "out", tot: r0(L.amt), prin: r0(L.amt), int: 0, who: pn });
    });
    D.lpays.forEach(function (p) {
      var L = QG.byId(D.loans, p.loan); if (!L) return;
      var pn = (person(D, L.person) || {}).name || "", io = L.dir === "out" ? "in" : "out";
      if (inP(p.date)) out.push({ id: p.id, loan: L, pay: p, d: p.date, ts: p.ts, kind: "pay", io: io, tot: r0(p.tot), prin: r0(p.prin), int: r0(p.int), who: pn, voided: !!(p.void && p.void.eff === p.date) });
      if (p.void && p.void.eff !== p.date && inP(p.void.eff)) out.push({ id: p.id + "v", loan: L, pay: p, d: p.void.eff, ts: p.void.ts, kind: "unpay", io: io === "in" ? "out" : "in", tot: r0(p.tot), prin: r0(p.prin), int: r0(p.int), who: pn });
    });
    return out;
  }
  /** Tổng gốc còn phải thu (dir out) / phải trả (dir in) – không cấn trừ hai chiều */
  function totals(D) {
    ensure(D);
    var r = { out: 0, in: 0, nOut: 0, nIn: 0, intOut: 0, intIn: 0 };
    D.loans.forEach(function (L) {
      if (isVoid(L) || isClosed(L)) return;
      var pl = prinLeft(D, L), il = intLeft(D, L) || 0;
      if (L.dir === "out") { r.out += pl; r.intOut += il; r.nOut++; } else { r.in += pl; r.intIn += il; r.nIn++; }
    });
    return r;
  }
  /** Việc cần xử lý trên Tổng quan: quá hạn hoặc đến hạn trong `days` ngày */
  function dueItems(D, days) {
    ensure(D);
    var t = QG.parseD(today()), out = [];
    D.loans.forEach(function (L) {
      if (isVoid(L) || isClosed(L) || !L.due) return;
      var pl = prinLeft(D, L), il = intLeft(D, L) || 0; if (pl <= 0 && il <= 0) return;
      var dd = QG.daysBetween(t, QG.parseD(L.due));
      if (dd <= (days == null ? 3 : days)) out.push({ L: L, d: dd, left: pl, il: il });
    });
    return out.sort(function (a, b) { return a.d - b.d; });
  }
  /** Thông báo nhắc hạn (chỉ nhắc chủ app; không tự ghi đã trả; tất toán / hủy → không nhắc) */
  function notes(D, push, addDays) {
    ensure(D);
    D.loans.forEach(function (L) {
      if (isVoid(L) || isClosed(L) || !L.due) return;
      if (prinLeft(D, L) <= 0 && !(intLeft(D, L) > 0)) return;
      var pn = (person(D, L.person) || {}).name || "", due = QG.parseD(L.due), what = L.dir === "out" ? "thu" : "trả";
      var txt = leftText(D, L) + " · " + L.code;
      (L.before || [3]).forEach(function (b) { if (b > 0) push(L.id + "_lb" + b, addDays(due, -b), null, "Còn " + b + " ngày đến hạn " + what + ": " + pn, txt, "", false); });
      push(L.id + "_ld", due, null, "Hôm nay đến hạn " + what + ": " + pn, txt, "", true);
    });
  }
  /** Dữ liệu cũ có ngày không tồn tại / mâu thuẫn → "Cần rà soát" (không tự dời ngày) */
  function dateIssues(D) {
    ensure(D); var out = [];
    D.loans.forEach(function (L) {
      var c = L.code, add = function (t) { out.push({ kind: "loan", id: L.id, code: c, text: c + ": " + t }); };
      if (!okDate(L.date)) add("ngày giao / nhận tiền không tồn tại (" + L.date + ")");
      if (L.due && !okDate(L.due)) add("hạn trả không tồn tại (" + L.due + ")");
      if (L.closed && !okDate(L.closed.date)) add("ngày đóng không tồn tại (" + L.closed.date + ")");
      pays(D, L).forEach(function (p) { if (!okDate(p.date)) add("lần " + (L.dir === "out" ? "nhận" : "trả") + " " + QG.fmt(p.tot) + "đ có ngày không tồn tại (" + p.date + ")"); else if (p.date < L.date) add("lần trả ngày " + QG.dmy(p.date) + " trước ngày giao tiền"); if (p.void && !okDate(p.void.eff)) add("lần hủy có ngày hiệu lực không tồn tại"); });
      ints(D, L).forEach(function (x) { if (!okDate(x.date)) add((x.kind === "waive" ? "miễn lãi" : "xác nhận lãi") + " có ngày không tồn tại (" + x.date + ")"); });
    });
    return out;
  }
  /** Lịch sử khoản theo ngày (mới nhất trên) */
  function history(D, L) {
    var h = [];
    h.push({ d: L.date, ts: L.ts, k: L.mode === "carry" ? "carry" : "start", amt: r0(L.amt) });
    pays(D, L).forEach(function (p) { h.push({ d: p.date, ts: p.ts, k: "pay", p: p }); if (p.void) h.push({ d: p.void.eff, ts: p.void.ts, k: "unpay", p: p }); });
    ints(D, L).forEach(function (x) { h.push({ d: x.date, ts: x.ts, k: x.kind, x: x }); });
    (L.log || []).forEach(function (g) { if (["due", "rate", "close", "reopen", "voidloan", "edit"].indexOf(g.kind) >= 0) h.push({ d: g.date, ts: g.ts, k: "log", g: g }); });
    return h.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : (b.ts || 0) - (a.ts || 0); });
  }

  QL.ensure = ensure; QL.live = live; QL.pays = pays; QL.ints = ints; QL.prinPaid = prinPaid; QL.intPaid = intPaid; QL.prinLeft = prinLeft;
  QL.intConfirmed = intConfirmed; QL.hasConfirmed = hasConfirmed; QL.intLeft = intLeft; QL.status = status; QL.dueState = dueState; QL.leftText = leftText; QL.canClose = canClose; QL.close = close; QL.closeFloor = closeFloor; QL.inFilter = inFilter; QL.check = check;
  QL.addLoan = addLoan; QL.addPay = addPay; QL.voidPay = voidPay; QL.addInt = addInt; QL.setRate = setRate; QL.setDue = setDue; QL.settle = settle; QL.removeLoan = removeLoan;
  QL.dateIssues = dateIssues; QL.flows = flows; QL.txns = txns; QL.totals = totals; QL.dueItems = dueItems; QL.notes = notes; QL.history = history; QL.person = person; QL.monthStart = monthStart;
})();
