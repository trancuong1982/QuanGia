/* Quản Gia – giao diện SỔ VAY & CHO VAY (sổ Gia đình). Lõi tính tiền: loancore.js (QL).
   Lối vào: Thu–Chi → Sổ vay & cho vay. Tổng quan chỉ hiện khoản đến hạn / quá hạn. */
(function () {
  "use strict";
  var G = window.QGA, QL = window.QL;
  if (!G || !QL) return;
  var QLUI = window.QLUI = {};
  var A = G.A, PAGES = G.PAGES, S = G.S, esc = G.esc, money = G.money, ico = G.ico, tile = G.tile, badge = G.badge;
  var push = G.push, pop = G.pop, top = G.top, layer = G.layer, sheet = G.sheet, closeSheet = G.closeSheet, toast = G.toast;
  var D = function () { return QL.ensure(G.D()); };
  var td = function () { return QG.ymd(new Date()); };
  var r0 = function (v) { return Math.round(+v || 0); };
  var fmt = QG.fmt, dmy = QG.dmy, DIR = QL.DIR;
  function save() { return G.save(); }
  function idem() { return "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function loan(id) { return QG.byId(D().loans, id); }
  function pname(L) { var p = QL.person(D(), L.person); return p ? p.name : "?"; }
  function stBadge(s) {
    var b = badge({ late: "red", soon: "amber", intonly: "amber", zero: "green", closed: "green", void: "gray", nodue: "gray", open: "gray" }[s.k] || "gray", s.t);
    if ((s.k === "intonly") && s.due && (s.due.k === "late" || s.due.k === "soon")) b += " " + badge(s.due.k === "late" ? "red" : "amber", s.due.t);   // số dư và hạn là 2 trạng thái riêng
    return b;
  }
  function ioTxt(L) { return L.dir === "out" ? "thu" : "trả"; }

  /* ---------- lối vào ở Thu–Chi ---------- */
  QLUI.entry = function () {
    var d = D(), t = QL.totals(d), late = d.loans.filter(function (L) { return QL.status(d, L).due.k === "late"; }).length;
    if (!d.loans.length) return '<button class="item lentry" data-a="loans">' + tile("loan", "#5856D6") + '<div class="grow"><div class="t">Sổ vay &amp; cho vay</div><div class="s">Ghi ai nợ mình, mình nợ ai – gốc, lãi, hạn trả</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    return '<button class="item lentry" data-a="loans">' + tile("loan", "#5856D6") + '<div class="grow"><div class="t ltop"><span>Sổ vay &amp; cho vay</span>' + (late ? badge("red", late + " quá hạn") : "") + '</div><div class="s lsum2"><span>Phải thu <b>' + money(t.out) + "</b></span><span>Phải trả <b>" + money(t.in) + "</b></span></div></div>" + '<span class="chev">' + ico("chev", 18) + "</span></button>";
  };
  /* ---------- Tổng quan: chỉ khoản đến hạn hôm nay hoặc quá hạn ---------- */
  QLUI.attention = function () {
    return QL.dueItems(D(), 0).map(function (x) {
      var L = x.L, late = x.d < 0;
      return { d: x.d, h: '<div class="item pay"><button class="grow plain" data-a="openLoan" data-v="' + L.id + '">' + tile("loan", "#5856D6") + '<div class="grow"><div class="t">' + esc(pname(L)) + " · " + (L.dir === "out" ? "đến hạn thu" : "đến hạn trả") + '</div><div class="s"><span class="lv-' + (late ? "red" : "amber") + '">' + (late ? "Quá hạn " + (-x.d) + " ngày" : "Đến hạn hôm nay") + "</span> · " + esc(QL.leftText(D(), L).replace(/^Còn phải (thu|trả) /, "còn ")) + " · " + esc(L.code) + "</div></div></button>" +
        '<button class="btn sm" data-a="loanPay" data-v="' + L.id + '">' + (L.dir === "out" ? "Ghi nhận" : "Ghi trả") + "</button></div>" };
    });
  };
  /* ---------- Sổ Thu–Chi: mỗi lần nhận / trả là 1 dòng, nhãn Vay/cho vay; chỉ phần lãi tính thu / chi ---------- */
  QLUI.bookRows = function (per, fl, match) {
    // nhóm Thu / Chi theo GIAO DỊCH GỐC: lần nhận/trả của khoản cho vay thuộc Thu (lãi nhận), của khoản đi vay thuộc Chi (lãi trả) – kể cả bút toán hủy
    var cat = function (x) { return x.kind === "pay" || x.kind === "unpay" ? (x.loan.dir === "out" ? "thu" : "chi") : (x.io === "in" ? "thu" : "chi"); };
    return QL.txns(D(), per).filter(function (x) { return fl === "all" || cat(x) === fl; }).map(function (x) {
      var L = x.loan, un = x.kind === "unpay" || x.kind === "unstart";
      var title = (un ? "Hủy · " : "") + (x.kind === "start" || x.kind === "unstart" ? (L.dir === "out" ? "Cho vay" : "Nhận tiền vay") : (L.dir === "out" ? "Thu nợ" : "Trả nợ")) + " · " + x.who;
      var sub = L.code + " · gốc " + fmt(x.prin) + (x.int ? " + lãi " + fmt(x.int) : "") + (x.voided ? " · đã hủy" : "");
      var h = '<button class="item" data-a="openLoan" data-v="' + L.id + '">' + tile("loan", "#5856D6") + '<div class="grow"><div class="t">' + esc(title) + ' <span class="badge b-gray">Vay/cho vay</span></div><div class="s">' + esc(sub) + "</div></div>" +
        '<b class="amt ' + (x.io === "in" ? "pos" : "") + (x.voided ? " strike" : "") + '">' + (x.io === "in" ? "+" : "−") + fmt(x.tot) + "</b></button>";
      return match([title, sub, String(x.tot), fmt(x.tot)].join(" ")) ? { d: x.d, ts: x.ts || 0, h: h, v: x.voided ? 0 : (cat(x) === "thu" ? 1 : -1) * (un ? -1 : 1) * x.int, k: cat(x) } : null;
    }).filter(Boolean);
  };
  QLUI.chiHint = function (per) {
    var f = QL.flows(D(), per); if (!f.intOut && !f.prinOut) return "";
    return '<div class="mhint">Sổ vay: ' + (f.intOut ? "trả lãi " + money(f.intOut) + " (tính vào Thực chi)" : "") + (f.intOut && f.prinOut ? " · " : "") + (f.prinOut ? "gốc ra " + money(f.prinOut) + " (cho vay / trả gốc – không phải chi tiêu)" : "") + ' <button class="link" data-a="loans">Xem</button></div>';
  };

  /* ================= Danh sách: Tôi cho vay / Tôi đi vay ================= */
  A.loans = function () { S.lDir = S.lDir || "out"; S.lFilt = S.lFilt || "open"; push("loans", {}); };
  PAGES.loans = function () {
    var d = D(), dir = S.lDir || "out", fl = S.lFilt || "open", q = QG.norm(S.lq || "").trim(), t = QL.totals(d);
    var h = '<div class="ltot">' + ["out", "in"].map(function (k) {
      return '<button class="' + (dir === k ? "on" : "") + '" data-a="lDir" data-v="' + k + '"><span>' + DIR[k].t + "</span><b>" + money(k === "out" ? t.out : t.in) + "</b><small>" + DIR[k].left + " · " + (k === "out" ? t.nOut : t.nIn) + " khoản</small></button>";
    }).join("") + '</div><div class="tiny muted" style="padding:0 4px">Hai bên tính riêng – không cấn trừ, kể cả cùng một người.</div>';
    h += '<div class="srch"><input class="in" id="lq" data-lq="1" value="' + esc(S.lq || "") + '" placeholder="Tìm tên hoặc số điện thoại" autocomplete="off" aria-label="Tìm người"></div>';
    var mine = d.loans.filter(function (L) { return L.dir === dir; });
    h += '<div class="chips scroll">' + [["open", "Đang mở"], ["soon", "Sắp đến hạn"], ["late", "Quá hạn"], ["closed", "Đã tất toán"]].map(function (x) {
      var n = mine.filter(function (L) { return QL.inFilter(d, L, x[0]); }).length;
      return '<button class="chip' + (fl === x[0] ? " on" : "") + '" data-a="lFilt" data-v="' + x[0] + '">' + x[1] + (n ? " " + n : "") + "</button>";
    }).join("") + "</div>";
    var list = mine.filter(function (L) {
      if (!QL.inFilter(d, L, fl)) return false;
      if (!q) return true;
      var p = QL.person(d, L.person) || {};
      return QG.norm(p.name + " " + (p.phone || "") + " " + L.code).indexOf(q) >= 0;
    });
    if (!list.length) {
      var all = !mine.length;
      return layer("Sổ vay & cho vay", "", h + '<div class="empty">' + (all ? "Chưa có khoản " + (dir === "out" ? "cho vay" : "đi vay") + " nào." : q ? "Không thấy ai khớp “" + esc(S.lq) + "” trong mục " + esc({ open: "Đang mở", soon: "Sắp đến hạn", late: "Quá hạn", closed: "Đã tất toán" }[fl]) + "." : "Không có khoản nào ở mục này.") +
        (q ? '<button class="btn out" data-a="lqClr" style="margin-top:10px">Bỏ tìm</button>' : "") + "</div>", '<button class="btn grow" data-a="loanNew">+ Khoản mới</button>');
    }
    var by = {};
    list.forEach(function (L) { (by[L.person] = by[L.person] || []).push(L); });
    Object.keys(by).sort(function (a, b) { return (QL.person(d, a) || {}).name < (QL.person(d, b) || {}).name ? -1 : 1; }).forEach(function (pid) {
      var p = QL.person(d, pid) || { name: "?" }, ls = by[pid], left = ls.reduce(function (s, L) { return s + (L.closed || L.void ? 0 : QL.prinLeft(d, L)); }, 0);
      h += '<button class="lphead" data-a="lPerson" data-v="' + pid + '"><b>' + esc(p.name) + "</b>" + (p.phone ? "<span>" + esc(p.phone) + "</span>" : "") + "<em>" + (fl === "closed" ? ls.length + " khoản" : "còn " + money(left)) + "</em></button>";
      h += '<div class="list ledger2">' + ls.map(loanRow).join("") + "</div>";
    });
    return layer("Sổ vay & cho vay", "", h, '<button class="btn grow" data-a="loanNew">+ Khoản mới</button>');
  };
  function loanRow(L) {
    var d = D(), s = QL.status(d, L), pl = QL.prinLeft(d, L), il = QL.intLeft(d, L);
    return '<button class="item lrow" data-a="openLoan" data-v="' + L.id + '">' + tile(L.dir === "out" ? "loanout" : "download", L.dir === "out" ? "#5856D6" : "#FF9500") +
      '<div class="lmid"><div class="t">' + esc(L.code) + (L.mode === "carry" ? " · số dư chuyển sổ" : "") + '</div><div class="s">' + stBadge(s) + "</div>" + (L.note ? '<div class="s">' + esc(L.note) + "</div>" : "") + "</div>" +
      '<div class="lr"><b>' + fmt(pl) + '</b><span class="lb">gốc còn / ' + fmt(L.amt) + "</span>" + (il ? '<span class="lb">+ lãi ' + fmt(il) + "</span>" : "") + "</div></button>";
  }
  A.lDir = function (x) { S.lDir = x.v; G.renderTop(false); };
  A.lFilt = function (x) { S.lFilt = x.v; G.renderTop(false); };
  A.lqClr = function () { S.lq = ""; G.renderTop(false); };
  var qT = null;
  document.addEventListener("input", function (ev) {
    var t = ev.target; if (!t || !t.hasAttribute || !t.hasAttribute("data-lq")) return;
    S.lq = t.value; clearTimeout(qT);
    qT = setTimeout(function () { var pos = t.selectionStart; G.renderTop(false); var i = document.getElementById("lq"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }, 250);
  });

  /* ================= Một người: mọi khoản, tách hai chiều ================= */
  A.lPerson = function (x) { push("lperson", { id: x.v }); };
  PAGES.lperson = function (p) {
    var d = D(), ps = QL.person(d, p.id); if (!ps) return layer("Không tìm thấy", "", "");
    var h = '<div class="card"><b style="font-size:18px">' + esc(ps.name) + "</b>" + (ps.phone ? '<div class="small muted">' + esc(ps.phone) + "</div>" : "") + '<div class="tiny muted">Mỗi khoản tính riêng – trả khoản nào chỉ giảm khoản đó, không tự cấn giữa cho vay và đi vay.</div></div>';
    ["out", "in"].forEach(function (k) {
      var ls = d.loans.filter(function (L) { return L.person === ps.id && L.dir === k; }); if (!ls.length) return;
      var left = ls.reduce(function (s, L) { return s + (L.closed || L.void ? 0 : QL.prinLeft(d, L)); }, 0);
      h += '<div class="row between" style="padding:0 4px"><div class="cap" style="margin:0">' + DIR[k].t + "</div><b>" + DIR[k].left.toLowerCase() + " " + money(left) + "</b></div>";
      h += '<div class="list ledger2">' + ls.map(loanRow).join("") + "</div>";
    });
    return layer(ps.name, ps.phone || "", h, '<button class="btn grow" data-a="loanNew" data-p="' + ps.id + '">+ Khoản mới với ' + esc(ps.name) + "</button>");
  };

  /* ================= Chi tiết khoản ================= */
  A.openLoan = function (x) { if (loan(x.v)) push("loan", { id: x.v }); };
  PAGES.loan = function (p) {
    var d = D(), L = loan(p.id); if (!L) return layer("Không tìm thấy khoản", "", '<div class="empty">Khoản đã bị xóa.</div>');
    var s = QL.status(d, L), K = DIR[L.dir], pl = QL.prinLeft(d, L), pp = QL.prinPaid(d, L), ip = QL.intPaid(d, L), il = QL.intLeft(d, L);
    var h = '<div class="row" style="gap:6px;flex-wrap:wrap">' + stBadge(s) + badge("gray", K.t) + (L.mode === "carry" ? badge("gray", "Số dư chuyển sổ") : "") + "</div>";
    // 3 số cần biết ngay: Gốc còn lại · Lãi còn lại (hoặc Chưa xác nhận / Không lãi) · Hạn trả
    var ds = s.due || {}, cell = function (k, v, cls) { return "<div" + (cls ? ' class="' + cls + '"' : "") + "><span>" + k + "</span><b>" + v + "</b></div>"; };
    h += '<div class="card lkey">' + cell("Gốc còn lại", money(pl)) + cell("Lãi còn lại", L.rate !== "yes" ? "Không lãi" : il === null ? "Chưa xác nhận" : money(il), L.rate === "yes" && il === null ? "muted" : "") +
      cell("Hạn trả", L.closed || L.void ? "—" : L.due ? dmy(L.due) + (ds.k === "late" ? " · quá hạn" : "") : "Chưa đặt", ds.k === "late" ? "red" : "") + "</div>";
    h += '<div class="card lgrid">' + cell(L.mode === "carry" ? "Gốc khi chuyển sổ" : "Gốc ban đầu", money(L.amt)) + cell(K.got, money(pp)) + cell(K.intGot, money(ip)) +
      cell("Nhắc", L.due && !L.closed ? ((L.before || []).filter(function (b) { return b > 0; }).map(function (b) { return b + " ngày"; }).join(", ") || "đúng ngày") + " trước" : "—") + "</div>";
    if (L.rate === "yes" && il === null) h += '<div class="tiny muted" style="padding:0 4px">“Chưa nhập lãi” khác “lãi 0đ”: app không tự tính lãi. Ghi lãi đã thỏa thuận ở Khác… → Ghi lãi phải ' + ioTxt(L) + ", hoặc ghi phần lãi ngay trong từng lần " + ioTxt(L) + ".</div>";
    h += '<button class="item" data-a="lPerson" data-v="' + L.person + '">' + tile("member", "#0A84FF") + '<div class="grow"><div class="t">' + esc(pname(L)) + '</div><div class="s">' + K.who + " · xem mọi khoản của người này</div></div>" + '<span class="chev">' + ico("chev", 18) + "</span></button>";
    if (L.note || (L.files || []).length) h += '<div class="card">' + (L.note ? '<div class="small">' + esc(L.note) + "</div>" : "") + ((L.files || []).length ? '<div class="thumbs">' + L.files.map(function (f) { return G.thumb(f).replace(/<button class="x"[^>]*>×<\/button>/, ""); }).join("") + "</div>" : "") + "</div>";
    // lịch sử theo ngày
    var hs = QL.history(d, L), day = "";
    h += '<div class="cap">Lịch sử</div><div class="ledger2">' + hs.map(function (e) {
      var hd = e.d !== day ? (day ? "</div>" : "") + '<div class="lday">' + (e.d === td() ? "Hôm nay · " : "") + dmy(e.d) + '</div><div class="list">' : ""; day = e.d;
      return hd + histRow(L, e);
    }).join("") + "</div></div>";
    var foot = '<button class="btn ghost bmore" data-a="loanMore" aria-label="Khác"><span class="bm-ic">•••</span><span class="bm-tx">Khác…</span></button>';
    if (!L.closed && !L.void) {
      // chỉ MỘT hành động nổi bật: còn tiền → Nhận tiền / Ghi trả; hết gốc & không còn lãi → Đóng khoản (không ghi thêm tiền)
      if (pl > 0) foot += '<button class="btn out" data-a="loanSettle">Tất toán</button><button class="btn grow" data-a="loanPay" data-v="' + L.id + '">' + K.pay + "</button>";
      else if (il > 0) {
        h += '<div class="mhint">Hết gốc, còn ' + money(il) + " lãi đã xác nhận: " + ioTxt(L) + " nốt bằng nút bên dưới, hoặc miễn lãi ở Khác… → Miễn / bỏ lãi, rồi đóng khoản.</div>";
        foot += '<button class="btn grow" data-a="loanSettle">' + (L.dir === "out" ? "Thu" : "Trả") + " nốt lãi &amp; đóng</button>";
      } else foot += '<button class="btn grow" data-a="loanClose">Đóng khoản (không ghi thêm tiền)</button>';
    }
    return layer(L.code, K.t + " · " + pname(L), h, foot);
  };
  function histRow(L, e) {
    var io = L.dir === "out" ? "Nhận" : "Trả";
    if (e.k === "start" || e.k === "carry") return '<div class="item lrow">' + tile(e.k === "carry" ? "history" : "handshake", "#5856D6") + '<div class="lmid"><div class="t">' + (e.k === "carry" ? "Nhập số dư khoản cũ" : DIR[L.dir].start) + '</div><div class="s">' + (e.k === "carry" ? "Không tạo dòng tiền" : (L.dir === "out" ? "Tiền ra – không phải chi tiêu" : "Tiền vào – không phải thu nhập")) + '</div></div><div class="lr"><b>' + fmt(e.amt) + '</b><span class="lb">gốc</span></div></div>';
    if (e.k === "pay") {
      var p = e.p, vd = !!p.void;
      return '<button class="item lrow" data-a="lPayOpen" data-v="' + p.id + '">' + tile("cash", vd ? "#8E8E93" : "#34C759") + '<div class="lmid"><div class="t' + (vd ? " muted" : "") + '">' + io + " " + fmt(p.tot) + (vd ? " · đã hủy" : "") + '</div><div class="s">Gốc ' + fmt(p.prin) + " · Lãi " + fmt(p.int) + ((p.files || []).length ? " · " + p.files.length + " chứng từ" : "") + "</div>" + (p.note ? '<div class="s">' + esc(p.note) + "</div>" : "") + "</div>" +
        '<div class="lr"><b' + (vd ? ' class="strike"' : "") + ">" + fmt(p.tot) + '</b><span class="lb">tổng</span></div></button>';
    }
    if (e.k === "unpay") return '<div class="item lrow">' + tile("x", "#FF3B30") + '<div class="lmid"><div class="t">Hủy lần ' + io.toLowerCase() + " ngày " + dmy(e.p.date) + '</div><div class="s">' + esc(e.p.void.reason) + "</div></div>" + '<div class="lr"><b>' + fmt(e.p.tot) + '</b><span class="lb">gốc ' + fmt(e.p.prin) + " · lãi " + fmt(e.p.int) + "</span></div></div>";
    if (e.k === "charge" || e.k === "waive") return '<div class="item lrow">' + tile("edit", "#AF52DE") + '<div class="lmid"><div class="t">' + (e.k === "waive" ? "Miễn / bỏ lãi" : "Xác nhận lãi phải " + ioTxt(L)) + '</div><div class="s">' + (e.k === "waive" ? "Điều chỉnh – không tạo dòng tiền" : "Chưa phải tiền – chỉ khi " + ioTxt(L) + " mới tính " + (L.dir === "out" ? "thu nhập" : "chi phí")) + (e.x.note ? " · " + esc(e.x.note) : "") + '</div></div><div class="lr"><b>' + (e.k === "waive" ? "−" : "") + fmt(e.x.amt) + '</b><span class="lb">lãi</span></div></div>';
    return '<div class="item lrow">' + tile("info", "#8E8E93") + '<div class="lmid"><div class="t">' + esc(e.g.text) + "</div></div></div>";
  }

  /* ================= Tạo khoản ================= */
  A.loanNew = function (x) {
    var dir = (top() && top().name === "loans" && S.lDir) || "out";
    push("loanForm", { f: { dir: dir, mode: "today", person: (x && x.p) || "", name: "", phone: "", amt: 0, date: td(), due: "", before: "3", rate: "", note: "", files: [], more: false } });
  };
  PAGES.loanForm = function (p) {
    var d = D(), f = p.f, ps = f.person ? QL.person(d, f.person) : null, carry = f.mode === "carry";
    var h = '<div class="seg ldir">' + ["out", "in"].map(function (k) { return '<button class="' + (f.dir === k ? "on" : "") + '" data-a="fset" data-k="dir" data-v="' + k + '">' + DIR[k].t + "</button>"; }).join("") + "</div>";
    h += '<div class="chips">' + [["today", f.dir === "out" ? "Giao tiền hôm nay" : "Nhận tiền hôm nay"], ["past", "Ngày đã qua"], ["carry", "Nhập số dư khoản cũ"]].map(function (x) { return '<button class="chip' + (f.mode === x[0] ? " on" : "") + '" data-a="lMode" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>";
    if (carry) h += '<div class="info">Khoản có từ trước: nhập <b>số gốc còn lại tại ngày chuyển sổ</b>. Không tạo dòng tiền, Thu–Chi không thay đổi.</div>';
    // người
    h += '<div class="f"><div class="lab">' + DIR[f.dir].who + " *</div>";
    if (ps) h += '<div class="pick">' + tile("member", "#0A84FF") + '<div class="grow"><div>' + esc(ps.name) + '</div><div class="tiny muted">' + esc(ps.phone || "chưa có SĐT") + '</div></div><button class="link" data-a="fset" data-k="person" data-v="">Đổi</button></div>';
    else {
      h += '<input class="in" id="lname" data-f="name" value="' + esc(f.name) + '" placeholder="Tên người" autocomplete="off">';
      var qn = QG.norm(f.name || "").trim(), sug = d.lpeople.filter(function (x) { return !qn || QG.norm(x.name + " " + (x.phone || "")).indexOf(qn) >= 0; }).slice(0, 6);
      if (sug.length) h += '<div class="chips" style="margin-top:6px">' + sug.map(function (x) { return '<button class="chip" data-a="fset" data-k="person" data-v="' + x.id + '">' + esc(x.name) + "</button>"; }).join("") + "</div>";
      h += '<input class="in" id="lphone" data-f="phone" inputmode="tel" value="' + esc(f.phone) + '" placeholder="Số điện thoại (không bắt buộc)" style="margin-top:6px">';
    }
    h += "</div>";
    h += '<div class="money"><label class="lab" for="lamt">' + (carry ? "Gốc còn lại tại ngày chuyển sổ *" : "Số tiền gốc *") + '</label><div class="row"><input id="lamt" inputmode="numeric" data-money="amt" value="' + (f.amt ? fmt(f.amt) : "") + '" placeholder="0"><span class="cur">đ</span></div></div>';
    if (f.mode !== "today") h += '<div class="f"><label class="lab" for="ldate">' + (carry ? "Ngày chuyển sổ *" : f.dir === "out" ? "Ngày giao tiền *" : "Ngày nhận tiền *") + '</label><input class="in" type="date" id="ldate" data-f="date" max="' + td() + '" value="' + esc(f.date) + '"></div>';
    h += '<div class="f"><div class="lab">Lãi</div><div class="seg">' + [["none", "Không lãi"], ["yes", "Có lãi (nhập tay)"]].map(function (x) { return '<button class="' + (f.rate === x[0] ? "on" : "") + '" data-a="fset" data-k="rate" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + '</div><div class="tiny muted" style="padding:2px 4px">' +
      (f.rate === "yes" ? "App không tự tính lãi, không cộng lãi vào gốc. Lãi ghi khi thỏa thuận hoặc trong từng lần " + (f.dir === "out" ? "thu" : "trả") + "." : f.rate === "none" ? "Mọi lần " + (f.dir === "out" ? "thu" : "trả") + " đều vào gốc." : "Chọn một – để phân biệt “không lãi” với “chưa nhập lãi”.") + "</div></div>";
    // 2.16.1: Hạn trả và Nhắc trước mỗi mục một hàng – 4 lựa chọn nhắc xếp đều một hàng, không bị bóp vào nửa cột
    h += '<div class="f"><label class="lab" for="ldue">Hạn trả (không bắt buộc)</label><input class="in" type="date" id="ldue" data-f="due" min="' + esc(f.date) + '" value="' + esc(f.due) + '"></div>' +
      '<div class="f"><div class="lab">Nhắc trước</div><div class="chips">' + [["0", "Đúng ngày"], ["1", "1 ngày"], ["3", "3 ngày"], ["7", "7 ngày"]].map(function (x) { return '<button class="chip' + (String(f.before) === x[0] ? " on" : "") + '" data-a="fset" data-k="before" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
    if (!f.due) h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Không đặt hạn → hiện “Chưa đặt hạn”, không báo quá hạn.</div>';
    h += '<button class="pick" data-a="fset" data-k="more" data-v="' + (f.more ? "" : "1") + '">' + tile("list", "#8E8E93") + '<div class="grow"><div>Ghi chú, ảnh giấy vay / biên nhận</div><div class="tiny muted">' + ((f.files || []).length ? f.files.length + " ảnh" : "không bắt buộc") + "</div></div>" + "<span class=\"chev\" style=\"transform:rotate(" + (f.more ? "-90" : "90") + "deg)\">" + ico("chev", 18) + "</span></button>";
    if (f.more) h += filesNote(f);
    return layer("Khoản mới", DIR[f.dir].t, h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="loanCheck">Kiểm tra</button>');
  };
  function filesNote(f) {
    return '<div class="f"><label class="lab" for="lnote">Ghi chú</label><input class="in" id="lnote" data-f="note" value="' + esc(f.note || "") + '" placeholder="Mục đích, thỏa thuận…"></div>' +
      '<div class="f"><div class="lab">Ảnh giấy vay / biên nhận (không bắt buộc)</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return G.thumb(x, i, "fileRm"); }).join("") + '<button class="thumb" data-a="addFile" data-v="loan" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button></div></div>";
  }
  A.lMode = function (x) { var f = top().p.f; f.mode = x.v; if (x.v === "today") f.date = td(); G.renderTop(false); };
  /** Kiểm tra trước khi lưu: nói rõ tiền đi đâu, có tính thu / chi không */
  A.loanCheck = function () {
    var p = top().p, f = p.f, d = D(), me = G.moneyErr(f); if (me) return toast(me.msg);
    if (f.mode === "today") f.date = td();
    var ps = f.person ? QL.person(d, f.person) : null, nm = ps ? ps.name : String(f.name || "").trim();
    if (!nm) return toast("Nhập tên người");
    if (!(r0(f.amt) > 0)) return toast("Nhập số tiền");
    if (!f.rate) return toast("Chọn Không lãi hoặc Có lãi");
    if (f.date > td()) return toast("Không ghi tiền với ngày chưa tới");
    var flow = f.mode === "carry" ? "Không tạo dòng tiền (số dư chuyển sổ)." : f.dir === "out" ? "Tiền ra " + money(f.amt) + " ngày " + dmy(f.date) + " – không tính là chi tiêu." : "Tiền vào " + money(f.amt) + " ngày " + dmy(f.date) + " – không tính là thu nhập.";
    sheet("Kiểm tra trước khi lưu", '<div class="card lgrid">' + [["Loại", DIR[f.dir].t], [DIR[f.dir].who, esc(nm) + (ps || !f.phone ? "" : " · " + esc(f.phone)) + (ps ? "" : " (người mới)")], [f.mode === "carry" ? "Gốc còn lại" : "Gốc", money(f.amt)], ["Ngày", dmy(f.date)], ["Lãi", f.rate === "yes" ? "Có lãi – nhập tay" : "Không lãi"], ["Hạn trả", f.due ? dmy(f.due) : "Chưa đặt hạn"]].map(function (x) { return "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("") +
      '</div><div class="info">' + flow + '</div><button class="btn grow" style="width:100%" data-a="sheetFn" data-v="ok">Lưu khoản</button>', { ok: function () { closeSheet(); saveLoan(); } });
  };
  function saveLoan() {
    var t = top(); if (!t || t.name !== "loanForm") return;
    var p = t.p, f = p.f, d = D(); if (p.saving) return;
    p.idem = p.idem || idem();
    var r = QL.addLoan(d, { dir: f.dir, mode: f.mode === "carry" ? "carry" : "new", person: f.person, name: f.name, phone: f.phone, amt: f.amt, date: f.date, due: f.due, before: [+f.before || 0], rate: f.rate, note: f.note, files: f.files, idem: p.idem });
    if (!r.ok) return toast(r.errs[0]);
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    pop(); G.schedule(); S.lDir = f.dir;
    if (!top() || top().name !== "loans") push("loan", { id: r.L.id }); else G.renderTop(false);
    G.snack("Đã lưu " + r.L.code + " · " + pname(r.L) + " · " + money(r.L.amt) + (f.mode === "carry" ? " (số dư chuyển sổ)" : ""), [["Xem", function () { push("loan", { id: r.L.id }); }]]);
  }

  /* ================= Ghi nhận / ghi trả từng lần + Tất toán ================= */
  /* ---------- nháp (Back / đổi tab / đóng form): nhãn & kiểm khoản còn không ---------- */
  QLUI.draftLabel = function (name, p) {
    var f = p.f || {}, L = p.id ? loan(p.id) : null;
    if (name === "lpay") return (L ? L.code + " · " + pname(L) + " · " : "") + (f.tot ? QG.fmt(f.tot) + "đ" : "chưa có số tiền");
    return (f.dir === "in" ? "Tôi đi vay" : "Tôi cho vay") + " · " + (f.name || (f.person && QL.person(D(), f.person) || {}).name || "chưa có tên") + " · " + (f.amt ? QG.fmt(f.amt) + "đ" : "chưa có số tiền");
  };
  QLUI.draftGone = function (name, p) { if (name !== "lpay") return false; var L = loan(p.id); return !L || !!L.closed || !!L.void; };
  /* ---------- Đóng khoản (không ghi thêm tiền): kiểm ngày & số dư TẠI ngày đóng ---------- */
  A.loanClose = function () { var L = loan(top().p.id); if (!L) return; var fl = QL.closeFloor(D(), L); push("loanClose", { id: L.id, f: { date: td() < fl ? fl : td(), noInt: false } }); };
  PAGES.loanClose = function (p) {
    var d = D(), L = loan(p.id), f = p.f; if (!L) return layer("Không tìm thấy", "", "");
    var c = QL.canClose(d, L, f.date, f.noInt), needNoInt = L.rate === "yes" && QL.intLeft(d, L) === null, fl = QL.closeFloor(d, L);
    var h = '<div class="info">Đóng khoản chỉ ghi trạng thái – không phát sinh tiền vào / ra. Gốc ' + money(QL.prinLeft(d, L)) + " · lãi " + (L.rate !== "yes" ? "không lãi" : QL.intLeft(d, L) === null ? "chưa xác nhận" : money(QL.intLeft(d, L))) + ".</div>";
    h += '<div class="f"><label class="lab" for="cdate">Ngày đóng (từ ' + dmy(fl) + " đến hôm nay)</label><input class=\"in\" type=\"date\" id=\"cdate\" data-f=\"date\" data-r=\"1\" min=\"" + fl + "\" max=\"" + td() + "\" value=\"" + f.date + "\"></div>";
    if (needNoInt) h += '<button class="item" data-a="fset" data-k="noInt" data-v="' + (f.noInt ? "" : "1") + '"><span class="cbox' + (f.noInt ? " on" : "") + '">' + (f.noInt ? ico("check", 14) : "") + '</span><div class="grow"><div class="t">Xác nhận không còn lãi phải ' + ioTxt(L) + '</div><div class="s">Khoản ghi Có lãi nhưng chưa xác nhận số lãi – “chưa nhập” khác “lãi 0đ”</div></div></button>';
    h += c.ok ? '<div class="lchk ok">Đủ điều kiện đóng ngày ' + dmy(f.date) + ".</div>" : '<div class="lchk bad">' + c.errs.map(esc).join("<br>") + "</div>";
    return layer("Đóng khoản", L.code + " · " + pname(L), h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="loanCloseSave"' + (c.ok ? "" : " disabled") + ">Đóng khoản</button>");
  };
  A.loanCloseSave = function () {
    var t = top(); if (!t || t.name !== "loanClose") return;
    var el = document.getElementById("cdate"); if (el) t.p.f.date = el.value;
    var L = loan(t.p.id), r = QL.close(D(), L, { date: t.p.f.date, noInt: !!t.p.f.noInt });
    if (!r.ok) { G.renderTop(false); return toast(r.errs[0]); }
    if (!G.save()) return;
    G.pop(); toast("Đã đóng " + L.code + " ngày " + dmy(L.closed.date) + " – không ghi thêm tiền");
  };
  A.loanPay = function (x) { var L = loan((x && x.v) || top().p.id); if (L) openPay(L, false); };
  A.loanSettle = function () { var L = loan(top().p.id); if (L) openPay(L, true); };
  function openPay(L, settle) {
    var d = D(), pl = QL.prinLeft(d, L), il = QL.intLeft(d, L);
    var f = { date: td(), tot: 0, prin: 0, int: 0, note: "", files: [], noInt: false, more: false };
    if (settle) { f.prin = pl; f.int = il || 0; f.tot = f.prin + f.int; }
    else if (L.rate !== "yes") { f.prin = 0; }
    push("lpay", { id: L.id, settle: settle, f: f });
  }
  PAGES.lpay = function (p) {
    var d = D(), L = loan(p.id), f = p.f, K = DIR[L.dir], pl = QL.prinLeft(d, L), il = QL.intLeft(d, L), yes = L.rate === "yes";
    var h = '<div class="card lgrid">' + [["Khoản", L.code], [K.left, money(pl)], [K.intDue, !yes ? "Không lãi" : il === null ? "Chưa nhập lãi" : money(il)]].map(function (x) { return "<div><span>" + x[0] + "</span><b>" + x[1] + "</b></div>"; }).join("") + "</div>";
    if (p.settle) h += '<div class="info">Tất toán: ' + (L.dir === "out" ? "thu" : "trả") + " đủ phần còn lại rồi đóng khoản. Kiểm số bên dưới rồi xác nhận – có thể sửa phần lãi.</div>";
    h += '<div class="f"><label class="lab" for="pdate">Ngày ' + (L.dir === "out" ? "nhận tiền" : "trả tiền") + '</label><input class="in" type="date" id="pdate" data-f="date" min="' + L.date + '" max="' + td() + '" value="' + esc(f.date) + '"></div>';
    h += '<div class="money"><label class="lab" for="ptot">Tổng tiền ' + (L.dir === "out" ? "nhận" : "trả") + ' lần này</label><div class="row"><input id="ptot" inputmode="numeric" data-money="tot" value="' + (f.tot ? fmt(f.tot) : "") + '" placeholder="0"' + (p.settle ? " readonly" : "") + '><span class="cur">đ</span></div></div>';
    if (yes) {
      h += '<div class="grid2"><div class="money sm"><label class="lab" for="pprin">Gốc</label><div class="row"><input id="pprin" inputmode="numeric" data-money="prin" value="' + (f.prin ? fmt(f.prin) : "") + '" placeholder="0"' + (p.settle ? " readonly" : "") + '><span class="cur">đ</span></div></div>' +
        '<div class="money sm"><label class="lab" for="pint">Lãi</label><div class="row"><input id="pint" inputmode="numeric" data-money="int" value="' + (f.int ? fmt(f.int) : "") + '" placeholder="0"><span class="cur">đ</span></div></div></div>';
      if (!p.settle) h += '<div class="chips"><button class="chip" data-a="lSplit" data-v="prin">Tất cả vào gốc</button><button class="chip" data-a="lSplit" data-v="int">Tất cả là lãi</button></div>';
    }
    h += '<div class="lchk" id="lchk"></div>';
    if (p.settle && yes && il === null) h += '<button class="item" data-a="fset" data-k="noInt" data-v="' + (f.noInt ? "" : "1") + '">' + ('<span class="radio' + (f.noInt ? " on" : "") + '"></span>') + '<div class="grow"><div class="t">Không còn lãi phải ' + ioTxt(L) + '</div><div class="s">Lãi chưa từng xác nhận – bắt buộc chọn để đóng khoản</div></div></button>';
    h += '<button class="pick" data-a="fset" data-k="more" data-v="' + (f.more ? "" : "1") + '">' + tile("list", "#8E8E93") + '<div class="grow"><div>Ghi chú, chứng từ</div><div class="tiny muted">' + ((f.files || []).length ? f.files.length + " ảnh" : "không bắt buộc") + "</div></div>" + "<span class=\"chev\" style=\"transform:rotate(" + (f.more ? "-90" : "90") + "deg)\">" + ico("chev", 18) + "</span></button>";
    if (f.more) h += filesNote(f);
    setTimeout(updPay, 0);
    return layer(p.settle ? "Tất toán" : K.pay, pname(L), '<div class="lpayf">' + h + "</div>", '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="lPaySave">' + (p.settle ? "Xác nhận tất toán" : "Lưu") + "</button>");
  };
  /** Dòng kiểm ngay trên nút Lưu: Tổng = Gốc + Lãi; gốc còn lại sau lần này */
  function updPay() {
    var t = top(), el = document.getElementById("lchk"); if (!t || t.name !== "lpay" || !el) return;
    var d = D(), L = loan(t.p.id), f = t.p.f, yes = L.rate === "yes";
    if (!yes) { f.prin = r0(f.tot); f.int = 0; }
    if (t.p.settle) { f.tot = r0(f.prin) + r0(f.int); var ti = document.getElementById("ptot"); if (ti) ti.value = f.tot ? fmt(f.tot) : ""; }   // tất toán: tổng = gốc còn lại + lãi
    var pl = QL.prinLeft(d, L), sum = r0(f.prin) + r0(f.int), ok = sum === r0(f.tot) && r0(f.tot) > 0, over = r0(f.prin) > pl, empty = !r0(f.tot) && !sum;
    el.innerHTML = (yes ? '<div class="' + (ok ? "ok" : empty ? "muted" : "bad") + '">' + (ok ? "✓ Tổng = Gốc + Lãi" : empty ? "Nhập tổng tiền rồi chia Gốc / Lãi" : "✗ Gốc " + fmt(f.prin) + " + Lãi " + fmt(f.int) + " = " + fmt(sum) + " – " + (r0(f.tot) ? "chưa khớp tổng " + fmt(f.tot) : "nhập tổng tiền")) + "</div>" : "") +
      '<div class="' + (over ? "bad" : "") + '">' + (over ? "✗ Gốc vượt số còn lại " + fmt(pl) + "đ" : "Gốc còn lại sau lần này: <b>" + money(pl - r0(f.prin)) + "</b>") + "</div>";
  }
  document.addEventListener("change", function (ev) { if (ev.target && ev.target.closest && ev.target.closest(".lpayf")) setTimeout(updPay, 0); });
  document.addEventListener("input", function (ev) { if (ev.target && ev.target.closest && ev.target.closest(".lpayf")) setTimeout(updPay, 0); });
  A.lSplit = function (x) { var f = top().p.f; if (x.v === "prin") { f.prin = r0(f.tot); f.int = 0; } else { f.int = r0(f.tot); f.prin = 0; } G.renderTop(false); };
  A.lPaySave = function () {
    var t = top(); if (!t || t.name !== "lpay") return;
    var p = t.p, f = p.f, d = D(), L = loan(p.id); if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg);
    if (L.rate !== "yes") { f.prin = r0(f.tot); f.int = 0; }
    if (p.settle) f.tot = r0(f.prin) + r0(f.int);
    p.idem = p.idem || idem();
    var r = p.settle ? QL.settle(d, L, { date: f.date, prin: f.prin, int: f.int, noInt: !!f.noInt, note: f.note, files: f.files, idem: p.idem })
      : QL.addPay(d, L, { date: f.date, tot: f.tot, prin: f.prin, int: f.int, note: f.note, files: f.files, idem: p.idem });
    if (!r.ok) return toast(r.errs[0]);
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    pop(); G.schedule(); G.renderTop(false);
    var pl = QL.prinLeft(d, L), il = QL.intLeft(d, L);
    G.snack(p.settle ? "Đã tất toán " + L.code + " · không còn nhắc hạn" : "Đã ghi " + money(f.tot) + " (gốc " + fmt(f.prin) + " + lãi " + fmt(f.int) + ") · " + (pl ? DIR[L.dir].left.toLowerCase() + " " + money(pl) : il ? "hết gốc, còn lãi " + money(il) : "hết gốc"));
  };

  /* ================= Một lần trả: xem, hủy có lý do ================= */
  A.lPayOpen = function (x) {
    var d = D(), p = QG.byId(d.lpays, x.v); if (!p) return; var L = loan(p.loan);
    var h = '<div class="card lgrid">' + [["Ngày", dmy(p.date)], ["Tổng", money(p.tot)], ["Gốc", money(p.prin)], ["Lãi", money(p.int)]].map(function (y) { return "<div><span>" + y[0] + "</span><b>" + y[1] + "</b></div>"; }).join("") + "</div>";
    if (p.note) h += '<div class="small" style="padding:0 4px">' + esc(p.note) + "</div>";
    if ((p.files || []).length) h += '<div class="thumbs">' + p.files.map(function (f) { return G.thumb(f).replace(/<button class="x"[^>]*>×<\/button>/, ""); }).join("") + "</div>";
    if (p.void) h += '<div class="info">Đã hủy từ ' + dmy(p.void.eff) + " – " + esc(p.void.reason) + "</div>";
    else h += '<button class="item" data-a="sheetFn" data-v="void"><div class="grow"><div class="t" style="color:var(--red)">Hủy lần này</div><div class="s">Sai số tiền / chia gốc–lãi: hủy có lý do rồi ghi lại. Giữ lịch sử, số dư và dòng tiền cập nhật cùng lúc.</div></div></button>';
    sheet((L.dir === "out" ? "Lần nhận " : "Lần trả ") + fmt(p.tot), h, { void: function () { closeSheet(); voidForm(p); } });
  };
  function voidForm(p) {
    var min = p.date < QL.monthStart() ? QL.monthStart() : p.date;
    sheet("Hủy lần " + fmt(p.tot) + " ngày " + dmy(p.date), (p.date < QL.monthStart() ? '<div class="mhint warnh">Lần này thuộc tháng đã qua – hủy có hiệu lực từ ' + dmy(min) + ", số tháng cũ giữ nguyên.</div>" : "") +
      '<div class="f"><label class="lab" for="vrs">Lý do *</label><input class="in" id="vrs" placeholder="Ghi nhầm số, chia sai gốc/lãi…"></div><div class="f"><label class="lab" for="veff">Ngày hiệu lực hủy</label><input class="in" type="date" id="veff" min="' + min + '" max="' + td() + '" value="' + (min > td() ? td() : td()) + '"></div>' +
      '<button class="btn danger" style="width:100%" data-a="sheetFn" data-v="ok">Hủy lần này</button>', {
      ok: function () {
        var d = D(), r = QL.voidPay(d, p, (document.getElementById("vrs") || {}).value, (document.getElementById("veff") || {}).value);
        if (!r.ok) return toast(r.errs[0]);
        if (!save()) return; closeSheet(); G.schedule(); G.renderTop(false); toast("Đã hủy – gốc còn lại " + money(QL.prinLeft(d, loan(p.loan))));
      }
    });
  }

  /* ================= Khác…: đổi hạn, lãi, sửa ghi chú, hủy khoản ================= */
  A.loanMore = function () {
    var d = D(), L = loan(top().p.id), il = QL.intLeft(d, L), open = !L.closed && !L.void, hs = {}, h = '<div class="list">';
    var add = function (k, t, s, red) { h += '<button class="item" data-a="sheetFn" data-v="' + k + '"><div class="grow"><div class="t"' + (red ? ' style="color:var(--red)"' : "") + ">" + t + "</div>" + (s ? '<div class="s">' + s + "</div>" : "") + "</div></button>"; };
    if (open) add("due", "Đổi hạn / nhắc", L.due ? "Hạn " + dmy(L.due) : "Chưa đặt hạn");
    if (open && L.rate === "yes") add("charge", "Ghi lãi phải " + ioTxt(L), "Lãi đã thỏa thuận – chưa phải tiền");
    if (open && il > 0) add("waive", "Miễn / bỏ lãi", "Còn " + money(il) + " – điều chỉnh, không tạo dòng tiền");
    if (open) add("rate", L.rate === "yes" ? "Đổi sang Không lãi" : "Đổi sang Có lãi (nhập tay)", "");
    add("edit", "Sửa ghi chú / ảnh", "Số tiền sai thì hủy lần trả / hủy khoản, có lý do");
    if (!L.void) add("del", QL.pays(d, L).some(function (p) { return !p.void; }) ? "Hủy khoản (cần hủy các lần trả trước)" : "Xóa / hủy khoản", "Khoản chưa có giao dịch: xóa hẳn nếu trong tháng này, còn lại hủy có lý do", true);
    h += "</div>";
    hs.due = function () { closeSheet(); dueForm(L); };
    hs.charge = function () { closeSheet(); intForm(L, "charge"); };
    hs.waive = function () { closeSheet(); intForm(L, "waive"); };
    hs.rate = function () { closeSheet(); var r = QL.setRate(d, L, L.rate === "yes" ? "none" : "yes"); if (!r.ok) return toast(r.errs[0]); if (save()) G.renderTop(false); };
    hs.edit = function () { closeSheet(); push("loanEdit", { id: L.id, f: { note: L.note || "", files: (L.files || []).slice(), more: true } }); };
    hs.del = function () { closeSheet(); delLoan(L); };
    sheet(L.code, h, hs);
  };
  function dueForm(L) {
    var b0 = (L.before || [3])[0];
    sheet("Đổi hạn " + L.code, '<div class="f"><label class="lab" for="ndue">Hạn trả mới</label><input class="in" type="date" id="ndue" min="' + L.date + '" value="' + esc(L.due || "") + '"></div><div class="f"><label class="lab" for="nbef">Nhắc trước (ngày)</label><input class="in" id="nbef" inputmode="numeric" value="' + b0 + '"></div>' +
      '<div class="row" style="gap:8px"><button class="btn out" data-a="sheetFn" data-v="clr">Bỏ hạn</button><button class="btn grow" data-a="sheetFn" data-v="ok">Lưu hạn</button></div>', {
      ok: function () { go((document.getElementById("ndue") || {}).value); }, clr: function () { go(""); }
    });
    function go(v) { var d = D(), r = QL.setDue(d, L, v, [Math.max(0, Math.round(+(document.getElementById("nbef") || {}).value || 0))]); if (!r.ok) return toast(r.errs[0]); if (!save()) return; closeSheet(); G.schedule(); G.renderTop(false); toast(v ? "Đã đổi hạn " + dmy(v) + " · nhắc cập nhật" : "Đã bỏ hạn – không nhắc, không báo quá hạn"); }
  }
  function intForm(L, kind) {
    sheet(kind === "waive" ? "Miễn / bỏ lãi" : "Ghi lãi phải " + ioTxt(L), '<div class="info">' + (kind === "waive" ? "Ghi điều chỉnh riêng, không tạo dòng tiền." : "Lãi đã thỏa thuận – chỉ là số phải " + ioTxt(L) + ". Khi tiền thật " + (L.dir === "out" ? "về" : "đi") + " mới tính " + (L.dir === "out" ? "thu nhập" : "chi phí") + ".") + '</div><div class="money"><label class="lab" for="iamt">Số lãi</label><div class="row"><input id="iamt" inputmode="numeric" placeholder="0"><span class="cur">đ</span></div></div>' +
      '<div class="f"><label class="lab" for="idt">Ngày</label><input class="in" type="date" id="idt" min="' + L.date + '" max="' + td() + '" value="' + td() + '"></div><div class="f"><label class="lab" for="inote">' + (kind === "waive" ? "Lý do *" : "Ghi chú") + '</label><input class="in" id="inote"></div><button class="btn grow" style="width:100%" data-a="sheetFn" data-v="ok">Lưu</button>', {
      ok: function () {
        var d = D(), amt = +String((document.getElementById("iamt") || {}).value || "").replace(/\D/g, "");
        var r = QL.addInt(d, L, { kind: kind, amt: amt, date: (document.getElementById("idt") || {}).value, note: (document.getElementById("inote") || {}).value, idem: idem() });
        if (!r.ok) return toast(r.errs[0]); if (!save()) return; closeSheet(); G.renderTop(false); toast(kind === "waive" ? "Đã miễn " + fmt(amt) + "đ lãi" : "Đã ghi lãi phải " + ioTxt(L) + " " + fmt(amt) + "đ");
      }
    });
  }
  function delLoan(L) {
    var d = D(), live = QL.pays(d, L).some(function (p) { return !p.void; });
    if (live) return toast("Khoản đã có lần nhận / trả – hủy từng lần trước (chạm vào lần đó trong Lịch sử)");
    var hard = !QL.pays(d, L).length && !QL.ints(d, L).length && (L.mode === "carry" || L.date >= QL.monthStart());
    if (hard) return G.confirmBox("Xóa hẳn " + L.code + " · " + pname(L) + " (" + money(L.amt) + ")? Khoản chưa có giao dịch nào.", "Xóa", function () {
      var before = G.lastGood(), r = QL.removeLoan(d, L, ""); if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
      if (!save()) return; closeSheet(); pop(); G.schedule(); var after = G.lastGood();
      G.snack("Đã xóa " + L.code, [["Hoàn tác", function () { G.undoTo(before, after, [], "Đã khôi phục " + L.code); }]]);
    }, true);
    sheet("Hủy khoản " + L.code, '<div class="info">Khoản thuộc tháng đã qua – hủy có hiệu lực hôm nay, số tháng cũ giữ nguyên.</div><div class="f"><label class="lab" for="lvr">Lý do *</label><input class="in" id="lvr"></div><button class="btn danger" style="width:100%" data-a="sheetFn" data-v="ok">Hủy khoản</button>', {
      ok: function () { var r = QL.removeLoan(d, L, (document.getElementById("lvr") || {}).value); if (!r.ok) return toast(r.errs[0]); if (!save()) return; closeSheet(); G.schedule(); G.renderTop(false); toast("Đã hủy " + L.code); }
    });
  }
  PAGES.loanEdit = function (p) { var L = loan(p.id); return layer("Sửa ghi chú / ảnh", L.code, filesNote(p.f), '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="loanEditSave">Lưu</button>'); };
  A.loanEditSave = function () {
    var p = top().p, L = loan(p.id); L.note = String(p.f.note || "").trim(); L.files = (p.f.files || []).slice();
    (L.log = L.log || []).push({ ts: Date.now(), date: td(), kind: "edit", text: "Sửa ghi chú / ảnh" });
    if (!save()) return; pop(); G.renderTop(false); toast("Đã lưu");
  };
})();
