/* Quản Gia – LỊCH THU CHI (sổ Gia đình). Chỉ đọc dữ liệu có sẵn: khoản chi, khoản thu, sổ vay.
   Quy tắc: ngày = ngày tiền thực trả / thực nhận (giống Sổ Thu–Chi chế độ Đã trả); không rải chi phí nhiều tháng;
   gốc vay / cho vay không tính thu – chi, chỉ phần lãi; không kéo dữ liệu Kinh doanh. */
(function () {
  "use strict";
  var G = window.QGA;
  if (!G) return;
  var A = G.A, PAGES = G.PAGES, S = G.S, esc = G.esc, money = G.money, ico = G.ico, push = G.push, layer = G.layer, toast = G.toast;
  var D = function () { return G.D(); };
  var fmt = QG.fmt, sg = function (s, v) { return (v < 0 ? "↺ giảm " : v ? s : "") + QG.fmt(Math.abs(v)) + " đ"; }, /* âm = điều chỉnh giảm, không đảo sang bên kia */ dmy = QG.dmy, td = function () { return QG.ymd(new Date()); };
  var WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"], WDF = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

  /** Số gọn trên lưới: 5k · 150k · 2,4tr · 1,2 tỷ (tổng và chi tiết luôn dùng số đầy đủ) */
  function short(v) {
    v = Math.abs(Math.round(v || 0));
    if (v < 1000) return v + "đ";
    if (v < 999500) return Math.round(v / 1000) + "k";
    if (v < 9.95e6) return String(Math.round(v / 1e5) / 10).replace(".", ",") + "tr";   // 1tr · 2,4tr
    if (v < 999.5e6) return Math.round(v / 1e6) + "tr";                                  // 12tr · 124tr (ô hẹp; số đủ ở tổng / chi tiết)
    return String(Math.round(v / 1e8) / 10).replace(".", ",") + "tỷ";
  }
  /** Lãi của khoản vay thuộc Thu hay Chi theo GIAO DỊCH GỐC (cho vay → lãi nhận = Thu; đi vay → lãi trả = Chi), không suy từ hướng tiền của bút toán hủy */
  function lIsInc(t) { return t.loan.dir === "out"; }
  function lSign(t) { return t.kind === "unpay" || t.kind === "unstart" ? -1 : 1; }
  function addD(s, n) { return QG.ymd(QG.addDays(QG.parseD(s), n)); }
  function monday(s) { var d = QG.parseD(s), w = (d.getDay() + 6) % 7; return addD(s, -w); }

  /** Giao dịch của một ngày (sổ Gia đình, theo ngày thực trả / nhận) */
  function dayTx(day) {
    var d = D(), r = { exp: [], inc: [], ref: [], other: [], loan: [], spent: 0, income: 0, refund: 0 };
    if (day > td()) return r;                                     // ngày chưa tới: không tính tiền đã thu / chi
    d.exps.forEach(function (e) { if (e.date === day && e.book !== "biz" && !QG.isFuture(e)) { r.exp.push(e); r.spent += +e.amt || 0; } });
    (d.incs || []).forEach(function (x) {
      if (x.date !== day || x.book === "biz") return;
      if (x.kind === "income") { r.inc.push(x); r.income += +x.amt || 0; }
      else if (x.kind === "refund") { r.ref.push(x); r.refund += +x.amt || 0; }
      else r.other.push(x);                                        // chuyển nội bộ / tiền vay ghi kiểu cũ: không tính thu
    });
    if (window.QL) QL.txns(d, day).forEach(function (t) {
      r.loan.push(t);
      var it = t.voided ? 0 : lSign(t) * t.int;
      if (lIsInc(t)) r.income += it; else r.spent += it;           // chỉ phần lãi; hủy lãi = điều chỉnh giảm đúng bên Thu / Chi của giao dịch gốc
    });
    return r;
  }
  /** Tổng theo ngày cho cả kỳ [from, to] – một lần duyệt */
  function sums(from, to) {
    var d = D(), m = {}, t0 = td(), get = function (k) { return m[k] || (m[k] = { s: 0, i: 0 }); };
    d.exps.forEach(function (e) { if (e.book !== "biz" && !QG.isFuture(e) && e.date >= from && e.date <= to) get(e.date).s += +e.amt || 0; });
    (d.incs || []).forEach(function (x) {
      if (x.book === "biz" || x.date < from || x.date > to || x.date > t0) return;
      if (x.kind === "income") get(x.date).i += +x.amt || 0; else if (x.kind === "refund") get(x.date).r = (get(x.date).r || 0) + (+x.amt || 0);
    });
    if (window.QL) {
      var ms = {}; for (var k = from.slice(0, 7); k <= to.slice(0, 7); k = QG.ymAdd(k, 1)) ms[k] = 1;
      Object.keys(ms).forEach(function (mm) {
        QL.txns(d, mm).forEach(function (t) {
          if (t.d < from || t.d > to || t.voided) return;
          var v = lSign(t) * t.int; if (!v) return;
          if (lIsInc(t)) get(t.d).i += v; else get(t.d).s += v;
        });
      });
    }
    return m;
  }

  /* ================= Trang Lịch ================= */
  A.calOpen = function (x) {
    S.calMode = S.calMode || "month"; S.calSel = (x && x.v) || (S.tab === "money" && S.month && S.month !== td().slice(0, 7) ? S.month + "-01" : td()); S.calInc = !!S.calInc;
    push("cal", {});
  };
  PAGES.cal = function () {
    var mode = S.calMode || "month", sel = S.calSel || td(), both = !!S.calInc, t0 = td();
    var from, to, title;
    if (mode === "week") { from = monday(sel); to = addD(from, 6); title = dmy(from).slice(0, 5) + " – " + dmy(to); }
    else { from = sel.slice(0, 8) + "01"; to = QG.ymd(new Date(+sel.slice(0, 4), +sel.slice(5, 7), 0)); title = "Tháng " + (+sel.slice(5, 7)) + "/" + sel.slice(0, 4); }
    var m = sums(from, to), totS = 0, totI = 0, totR = 0;
    Object.keys(m).forEach(function (k) { totS += m[k].s; totI += m[k].i; totR += m[k].r || 0; });
    var h = '<div class="calbar"><div class="seg calseg">' + [["month", "Tháng"], ["week", "Tuần"]].map(function (x) { return '<button class="' + (mode === x[0] ? "on" : "") + '" data-a="calMode" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      '<div class="seg calseg">' + [["0", "Chỉ chi"], ["1", "Thu và chi"]].map(function (x) { return '<button class="' + (String(+both) === x[0] ? "on" : "") + '" data-a="calInc" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
    h += '<div class="calnav"><button class="round" data-a="calStep" data-v="-1" aria-label="Kỳ trước">' + ico("back", 20) + '</button><b>' + title + '</b><button class="round" data-a="calStep" data-v="1" aria-label="Kỳ sau">' + ico("chev", 20) + "</button>" +
      (sel !== t0 || (mode === "month" ? from.slice(0, 7) !== t0.slice(0, 7) : false) ? '<button class="chip" data-a="calToday">Hôm nay</button>' : "") + "</div>";
    h += '<div class="caltot"><div><span>Đã chi</span><b class="neg">' + sg("−", totS) + "</b></div>" + (both ? '<div><span>Đã thu</span><b class="pos">' + sg("+", totI) + "</b></div>" : "") + "</div>";
    if (totR) h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Có hoàn tiền ' + fmt(totR) + " đ trong kỳ → chi ròng " + fmt(totS - totR) + " đ (xem dòng hoàn trong chi tiết ngày).</div>";
    // lưới: T2 → CN
    var head = '<div class="calhd">' + [1, 2, 3, 4, 5, 6, 0].map(function (w) { return "<span>" + WD[w] + "</span>"; }).join("") + "</div>";
    var cell = function (day, inMonth) {
      if (!inMonth) return '<div class="cday out"></div>';
      var v = m[day] || { s: 0, i: 0 }, fut = day > t0;
      // âm = chỉ có điều chỉnh giảm (vd. hủy lãi) → ký hiệu ↺, không đảo dấu sang bên kia
      var lines = (both && v.i ? '<i class="pos">' + (v.i < 0 ? "↺" : "+") + short(v.i) + "</i>" : "") + (v.s ? '<i class="neg">' + (v.s < 0 ? "↺" : "−") + short(v.s) + "</i>" : "");
      return '<button class="cday' + (day === sel ? " sel" : "") + (fut ? " fut" : "") + '" data-a="calDay" data-v="' + day + '" aria-label="' + dmy(day) + (v.s ? ", chi " + fmt(v.s) + " đồng" : "") + (both && v.i ? ", thu " + fmt(v.i) + " đồng" : "") + '"><span class="dn' + (day === t0 ? " today" : "") + '">' + (+day.slice(8)) + "</span>" + lines + "</button>";
    };
    if (mode === "month") {
      var start = monday(from), g = "";
      var end = addD(monday(to), 6);
      for (var dd = start; dd <= end; dd = addD(dd, 1)) g += cell(dd, dd >= from && dd <= to);
      h += '<div class="calg">' + head + '<div class="calgrid">' + g + "</div></div>";
    } else {
      var w = "", list = "";
      for (var i = 0; i < 7; i++) w += cell(addD(from, i), true);
      h += '<div class="calg">' + head + '<div class="calgrid">' + w + "</div></div>";
      for (var j = 0; j < 7; j++) {
        var day = addD(from, j), x = dayTx(day), rows = dayRows(x, both, true);
        if (rows) list += '<button class="cap calcap" data-a="calDay" data-v="' + day + '">' + WDF[QG.parseD(day).getDay()] + ", " + dmy(day) + (x.spent ? " · " + sg("−", x.spent) : "") + (both && x.income ? " · " + sg("+", x.income) : "") + "</button>" + rows;
      }
      h += list || '<div class="empty">Tuần này chưa có giao dịch' + (both ? "" : " chi") + ".</div>";
    }
    h += '<div class="tiny muted" style="padding:0 4px;line-height:1.45">↺ = chỉ có điều chỉnh giảm trong ngày (vd. hủy lãi đã ghi). Theo ngày tiền thực trả / thực nhận (như Sổ Thu–Chi, chế độ Đã trả). Gốc vay / cho vay không tính – chỉ phần lãi. Không gồm sổ Kinh doanh.</div>';
    return layer("Lịch thu chi", "Sổ Gia đình", h);
  };
  /** Các dòng giao dịch của một ngày; dùng lại dòng sẵn có (chạm → xem / sửa qua luồng hiện có) */
  function dayRows(x, both, compact) {
    var h = "";
    var exp = x.exp.map(function (e) { return G.expItem(e, false); }).join(""), lI = x.loan.filter(function (t) { return t.int && !t.voided; });
    var loanLine = function (t) {
      var L = t.loan, un = lSign(t) < 0, inc = lIsInc(t), p = t.pay;
      var sub = un ? esc(L.code) + " · hủy lần " + (inc ? "nhận " : "trả ") + fmt(t.tot) + " ngày " + QG.dmy(p ? p.date : t.d) + (p && p.void && p.void.reason ? " – " + esc(p.void.reason) : "")
        : esc(L.code) + " · thực " + (inc ? "nhận " : "trả ") + fmt(t.tot) + " = gốc " + fmt(t.prin) + " + lãi " + fmt(t.int);
      var amt = un ? '<b class="amt">giảm ' + fmt(t.int) + "</b>" : '<b class="amt ' + (inc ? "pos" : "") + '">' + (inc ? "+" : "−") + fmt(t.int) + "</b>";
      return '<button class="item" data-a="openLoan" data-v="' + L.id + '">' + G.tile("loan", "#5856D6") + '<div class="grow"><div class="t">' + (un ? "Điều chỉnh hủy lãi " + (inc ? "đã nhận" : "đã trả") : (inc ? "Lãi nhận" : "Lãi trả")) + " · " + esc(t.who) + '</div><div class="s">' + sub + "</div></div>" + amt + "</button>";
    };
    var spentL = exp + lI.filter(function (t) { return !lIsInc(t); }).map(loanLine).join("");
    if (spentL) h += (compact ? "" : '<div class="cap">Chi · ' + sg("−", x.spent) + "</div>") + '<div class="list">' + spentL + "</div>";
    if (both) {
      var incL = x.inc.map(function (i) { return G.incItem(i, false); }).join("") + lI.filter(lIsInc).map(loanLine).join("");
      if (incL) h += (compact ? "" : '<div class="cap">Thu · ' + sg("+", x.income) + "</div>") + '<div class="list">' + incL + "</div>";
    }
    if (!compact) {
      if (x.ref.length) h += '<div class="cap">Hoàn tiền · ' + money(x.refund) + '</div><div class="list">' + x.ref.map(function (i) { return G.incItem(i, false); }).join("") + "</div>";
      var gl = x.loan.filter(function (t) { return t.prin || t.voided; });
      if (gl.length || x.other.length) h += '<div class="cap">Gốc vay / cho vay · Không tính vào Thu–Chi</div><div class="list">' + gl.map(function (t) {
        var L = t.loan, un = t.kind === "unpay" || t.kind === "unstart";
        return '<button class="item" data-a="openLoan" data-v="' + L.id + '">' + G.tile("loan", "#8E8E93") + '<div class="grow"><div class="t">' + (un ? "Hủy · " : "") + (t.kind === "start" || t.kind === "unstart" ? (L.dir === "out" ? "Cho vay" : "Nhận tiền vay") : (L.dir === "out" ? "Thu gốc" : "Trả gốc")) + " · " + esc(t.who) + (t.voided ? " · đã hủy" : "") + '</div><div class="s">' + esc(L.code) + (t.int ? " · lần này thực " + (t.io === "in" ? "nhận " : "trả ") + fmt(t.tot) : "") + '</div></div><b class="amt">' + (t.io === "in" ? "+" : "−") + fmt(t.prin) + "</b></button>";
      }).join("") + x.other.map(function (i) { return G.incItem(i, false); }).join("") + "</div>";
    }
    return h;
  }

  /* ================= Chi tiết ngày ================= */
  A.calDay = function (x) { S.calSel = x.v; push("calDay", { day: x.v }); };
  PAGES.calDay = function (p) {
    var day = p.day, both = !!S.calInc, x = dayTx(day), fut = day > td();
    var h = fut || (!x.spent && !x.income) ? "" : '<div class="caltot"><div><span>Tổng chi</span><b class="neg">' + sg("−", x.spent) + "</b></div>" + (both ? '<div><span>Tổng thu</span><b class="pos">' + sg("+", x.income) + "</b></div>" + '<div><span>Chênh lệch</span><b class="' + (x.income - x.spent >= 0 ? "pos" : "neg") + '">' + (x.income - x.spent >= 0 ? sg("+", x.income - x.spent) : sg("−", x.spent - x.income)) + "</b></div>" : "") + '</div><div class="tiny muted" style="padding:0 4px">Theo ngày thực trả / thực nhận</div>';
    var rows = fut ? "" : dayRows(x, both, false);
    if (fut) h += '<div class="empty"><b>Ngày chưa tới</b>Không ghi là đã thu / chi cho ngày chưa tới. Muốn nhớ khoản sẽ trả, đặt nhắc.<button class="btn out" data-a="calRem" style="margin-top:10px">' + ico("bell", 18) + " Đặt nhắc ngày " + dmy(day) + "</button></div>";
    else if (!rows) h += '<div class="empty"><b>Chưa có giao dịch</b><div class="row" style="gap:8px;justify-content:center;margin-top:10px"><button class="btn" data-a="calAddExp">Ghi chi</button>' + (both ? '<button class="btn out" data-a="calAddInc">Ghi thu</button>' : "") + "</div></div>";
    else h += rows;
    var foot = fut || !rows ? "" : '<button class="btn ' + (both ? "out" : "grow") + '" data-a="calAddExp">+ Ghi chi ngày ' + dmy(day).slice(0, 5) + "</button>" + (both ? '<button class="btn grow" data-a="calAddInc">+ Ghi thu ngày ' + dmy(day).slice(0, 5) + "</button>" : "");
    return layer(dmy(day), WDF[QG.parseD(day).getDay()] + " · Sổ Gia đình", h, foot);
  };
  /** Ghi từ ngày đang xem: form điền đúng ngày đó (kể cả tháng cũ), không tự nhảy về hôm nay */
  A.calAddExp = function () { var day = G.top().p.day; if (day > td()) return toast("Ngày chưa tới – dùng Đặt nhắc"); push("exp", { f: G.newExpDraft({ date: day, from: day.slice(0, 7), to: QG.ymAdd(day.slice(0, 7), 2) }) }); };
  A.calAddInc = function () { var day = G.top().p.day; if (day > td()) return toast("Ngày chưa tới – dùng Đặt nhắc"); A.newInc({ date: day }); };
  A.calRem = function () { var day = G.top().p.day; push("rem", { f: G.newRemDraft({ due: day }) }); };
  A.calMode = function (x) { S.calMode = x.v; G.renderTop(false); };
  A.calInc = function (x) { S.calInc = x.v === "1"; G.renderTop(false); };
  A.calToday = function () { S.calSel = td(); G.renderTop(false); };
  /** ‹ / ›: tháng giữ số ngày (cắt về cuối tháng nếu thiếu); tuần lùi / tiến 7 ngày */
  A.calStep = function (x) {
    var n = +x.v, sel = S.calSel || td();
    if ((S.calMode || "month") === "week") S.calSel = addD(sel, 7 * n);
    else { var ym = QG.ymAdd(sel.slice(0, 7), n), last = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); S.calSel = ym + "-" + String(Math.min(+sel.slice(8), last)).padStart(2, "0"); }
    G.renderTop(false);
  };
  window.QCAL = { dayTx: dayTx, sums: sums, short: short };
})();
