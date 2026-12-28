/* Quản Gia – giao diện KINH DOANH. Dùng khung chung của app (QGA) + lõi tính tiền (QB).
   Ưu tiên: không sai tiền · truy được từng lần trả · gửi đúng khách đúng số. */
(function () {
  "use strict";
  var G = window.QGA, QB = window.QB;
  if (!G || !QB) return;
  var QBIZ = window.QBIZ = window.QBIZ || {};
  var A = G.A, PAGES = G.PAGES, TABS = G.TABS, S = G.S, esc = G.esc, money = G.money, ico = G.ico, tile = G.tile, badge = G.badge;
  var push = G.push, pop = G.pop, top = G.top, layer = G.layer, sheet = G.sheet, closeSheet = G.closeSheet, toast = G.toast;
  var D = function () { return G.D(); };
  var td = function () { return QG.ymd(new Date()); };
  var on = function () { var d = D(); return !!(d.biz && d.biz.on); };
  var r0 = function (v) { return Math.round(+v || 0); };
  var fmt = QG.fmt, dmy = QG.dmy;
  var BIZ_CATS = ["Nhập hàng", "Mặt bằng", "Lương nhân viên", "Vận chuyển", "Quảng cáo", "Điện nước cửa hàng", "Thuế, phí", "Khác"];
  var FKIND = { goods: "Ảnh hàng", inv: "Hóa đơn", deliv: "Giao nhận", other: "Chứng từ khác" };
  var METHOD = { bank: "Chuyển khoản", cash: "Tiền mặt", card: "Thẻ / ví", other: "Khác" };
  var DELIV = { none: "Không giao", wait: "Chờ giao", ship: "Đang giao", done: "Đã giao", back: "Hoàn về" };

  function save() { return G.save(); }
  function ensure() { var d = D(); QB.ensure(d); if (!Array.isArray(d.bizExps)) d.bizExps = []; if (!Array.isArray(d.biz.cats)) d.biz.cats = BIZ_CATS.slice(); return d; }
  function cust(id) { return QB.ensure(D()) && QG.byId(D().custs, id); }
  function custName(o) { var c = o.cust ? cust(o.cust) : null; return c ? c.name : (o.walk && o.walk.name ? o.walk.name + " (khách lẻ)" : "Khách lẻ"); }
  function custCode(o) { var c = o.cust ? cust(o.cust) : null; return c ? c.code : ""; }
  function st2badge(ms) { return badge(ms.k === "paid" ? "green" : ms.k === "refund" ? "red" : ms.k === "cancel" ? "gray" : "amber", ms.t); }
  function dueBadge(ds) { return ds ? badge(ds.k === "late" ? "red" : ds.k === "soon" ? "amber" : "gray", ds.t) : ""; }
  function vnd(v) { return v >= 1e9 ? String(Math.round(v / 1e8) / 10).replace(".", ",") + " tỷ" : v >= 1e6 ? String(Math.round(v / 1e5) / 10).replace(".", ",") + " tr" : fmt(v) + "đ"; }
  function norm(s) { return QG.norm(String(s || "")); }
  function idem() { return "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  /* ======================= Cài đặt Kinh doanh ======================= */
  A.bizSet = function () { ensure(); push("bizSet", {}); };
  PAGES.bizSet = function () {
    var d = ensure(), b = d.biz, h = "";
    h += '<button class="item" data-a="bizToggle"><div class="grow"><div class="t">Bật Kinh doanh</div><div class="s">Bán hàng, hồ sơ khách, công nợ, đối soát, QR. Tắt chỉ ẩn tính năng – không mất dữ liệu.</div></div><span class="switch' + (b.on ? " on" : "") + '"><i></i></span></button>';
    if (b.on || d.orders.length) {
      h += '<div class="f"><label class="lab" for="shopn">Tên cửa hàng (in trên bản gửi khách)</label><input class="in" id="shopn" data-bset="shop" value="' + esc(b.shop || "") + '" placeholder="Ví dụ: Shop Tom Tom"></div>';
      h += '<div class="f"><label class="lab" for="shopp">Số điện thoại cửa hàng (không bắt buộc)</label><input class="in" id="shopp" inputmode="tel" data-bset="phone" value="' + esc(b.phone || "") + '"></div>';
      h += '<div class="row between" style="padding:0 4px"><div class="cap" style="margin:0">Tài khoản nhận tiền của shop</div><button class="link" data-a="acctNew">+ Thêm</button></div>';
      h += b.accts.length ? '<div class="list">' + b.accts.map(function (a) { return '<button class="item" data-a="acctEdit" data-v="' + a.id + '">' + tile("wallet", "#0A84FF") + '<div class="grow"><div class="t">' + esc(a.bank) + " · " + esc(a.no) + '</div><div class="s">' + esc(a.name) + (a.def ? " · mặc định" : "") + "</div></div></button>"; }).join("") + "</div>"
        : '<div class="tiny muted" style="padding:0 4px">Chưa có – thêm để in thông tin chuyển khoản và QR trên bản nhắc nợ. Không dùng tài khoản của phần Gia đình.</div>';
      h += '<button class="item" data-a="bizFlag" data-v="lockShow"><div class="grow"><div class="t">Hiện tên khách và số nợ trên thông báo</div><div class="s">Mặc định TẮT – màn hình khóa chỉ báo “Có khoản phải thu đến hạn”</div></div><span class="switch' + (b.lockShow ? " on" : "") + '"><i></i></span></button>';
      h += '<button class="item" data-a="bizFlag" data-v="inv"><div class="grow"><div class="t">Theo dõi hàng hóa (tùy chọn)</div><div class="s">Mã hàng, tồn đầu, phiếu nhập, bán theo món trừ kho</div></div><span class="switch' + (b.inv ? " on" : "") + '"><i></i></span></button>';
    }
    return layer("Kinh doanh", "", h);
  };
  A.bizToggle = function () {
    var d = ensure(), b = d.biz;
    if (b.on) {
      var dues = d.orders.filter(function (o) { return o.due && QB.bal(d, o) > 0; }).length;
      var off = function (pause) { b.on = false; b.remPause = !!pause; if (!save()) return; G.schedule(); closeSheet(); G.renderTop(false); toast("Đã tắt Kinh doanh – dữ liệu vẫn giữ nguyên"); };
      if (dues) return sheet("Tắt Kinh doanh", '<div class="small" style="line-height:1.5">Còn ' + dues + " đơn có hạn trả đang theo dõi. Khi tắt, các nhắc hạn này:</div><div class=\"list\">" +
        '<button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Vẫn nhắc</div></div></button><button class="item" data-a="sheetFn" data-v="pause"><div class="grow"><div class="t">Tạm dừng nhắc</div><div class="s">Bật lại Kinh doanh thì nhắc tiếp</div></div></button></div>', { keep: function () { off(false); }, pause: function () { off(true); } });
      return off(false);
    }
    b.on = true; b.remPause = false; if (!save()) return; G.schedule(); G.renderTop(false); toast("Đã bật Kinh doanh – Tổng quan có thêm mục Kinh doanh");
  };
  A.bizFlag = function (dd) { var b = ensure().biz; b[dd.v] = !b[dd.v]; if (!save()) return; G.schedule(); G.renderTop(false); };
  document.addEventListener("change", function (ev) {
    var k = ev.target.getAttribute && ev.target.getAttribute("data-bset"); if (!k) return;
    ensure().biz[k] = String(ev.target.value || "").trim(); save();
  });
  /* ---- tài khoản nhận tiền ---- */
  A.acctNew = function () { push("acct", { f: { bin: "", bank: "", no: "", name: "", def: !ensure().biz.accts.length } }); };
  A.acctEdit = function (dd) { var a = QG.byId(ensure().biz.accts, dd.v); if (a) push("acct", { id: a.id, f: { bin: a.bin, bank: a.bank, no: a.no, name: a.name, def: !!a.def } }); };
  PAGES.acct = function (p) {
    var f = p.f, h = "";
    h += '<button class="pick" data-a="acctBank">' + tile("wallet", "#0A84FF") + '<div class="grow"><div>' + (f.bank ? esc(f.bank) : "Chọn ngân hàng") + '</div><div class="tiny muted">' + (f.bin ? "Mã BIN " + esc(f.bin) : "Theo danh sách mã BIN của Ngân hàng Nhà nước") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    h += '<div class="f"><label class="lab" for="ano">Số tài khoản</label><input class="in" id="ano" inputmode="numeric" data-f="no" value="' + esc(f.no) + '"></div>';
    h += '<div class="f"><label class="lab" for="anm">Tên chủ tài khoản</label><input class="in" id="anm" data-f="name" value="' + esc(f.name) + '" placeholder="NGUYEN VAN A"></div>';
    h += '<button class="item" data-a="acctDef"><div class="grow"><div class="t">Dùng mặc định khi xuất bản nhắc</div></div><span class="switch' + (f.def ? " on" : "") + '"><i></i></span></button>';
    var q = f.bin && f.no ? QB.vietqr({ bin: f.bin, acct: f.no }) : null;
    if (q && q.ok) h += '<div class="card" style="align-items:center;display:flex;flex-direction:column;gap:6px"><div class="tiny muted">QR thử (không gắn số tiền) – quét bằng app ngân hàng để kiểm tra đúng tên chủ tài khoản trước khi gửi khách</div>' + qrSvg(q.payload, 180) + "</div>";
    else if (q) h += '<div class="mhint bad">' + esc(q.err) + "</div>";
    else h += '<button class="btn out" data-a="acctQR">Tạo QR thử để kiểm tra</button>';
    return layer(p.id ? "Sửa tài khoản" : "Thêm tài khoản", "", h, (p.id ? '<button class="btn ghost danger" data-a="acctDel">Xóa</button>' : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="acctSave">Lưu</button>');
  };
  A.acctQR = function () { G.renderTop(false); };
  A.acctDef = function () { var f = top().p.f; f.def = !f.def; G.renderTop(false); };
  A.acctBank = function () {
    var f = top().p.f, hs = { other: function () { closeSheet(); G.promptBox("Ngân hàng khác", "Mã BIN 6 số (in trên thẻ / hỏi ngân hàng)", f.bin, function (v) { v = String(v || "").replace(/\D/g, ""); if (v.length !== 6) return toast("Mã BIN gồm 6 số"); f.bin = v; f.bank = "Ngân hàng BIN " + v; G.renderTop(false); }); } };
    var h = '<div class="list">' + QB.BANKS.map(function (b) { hs[b[0]] = function () { closeSheet(); f.bin = b[0]; f.bank = b[1]; G.renderTop(false); }; return '<button class="item" data-a="sheetFn" data-v="' + b[0] + '"><div class="grow"><div class="t">' + esc(b[1]) + '</div><div class="s">' + b[0] + "</div></div></button>"; }).join("") +
      '<button class="item" data-a="sheetFn" data-v="other"><div class="grow"><div class="t">Ngân hàng khác – nhập mã BIN</div></div></button></div>';
    sheet("Chọn ngân hàng", h, hs);
  };
  A.acctSave = function () {
    if (!top() || top().name !== "acct") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, b = ensure().biz;
    if (!/^\d{6}$/.test(f.bin || "")) return toast("Chọn ngân hàng");
    var no = String(f.no || "").replace(/\s/g, ""), q = QB.vietqr({ bin: f.bin, acct: no });
    if (!q.ok) return toast(q.err);
    if (!String(f.name || "").trim()) return toast("Nhập tên chủ tài khoản");
    var a = p.id ? QG.byId(b.accts, p.id) : null;
    if (!a) { a = { id: QG.uid("ac") }; b.accts.push(a); }
    a.bin = f.bin; a.bank = f.bank; a.no = no; a.name = String(f.name).trim().toUpperCase(); a.def = !!f.def;
    if (a.def) b.accts.forEach(function (x) { if (x !== a) x.def = false; });
    if (!save()) return; pop(); toast("Đã lưu tài khoản – PDF đã xuất trước đó không tự đổi");
  };
  A.acctDel = function () { var id = top().p.id; G.confirmBox("Xóa tài khoản này? Bản nhắc đã xuất trước đó không đổi.", "Xóa", function () { var b = ensure().biz; b.accts = b.accts.filter(function (a) { return a.id !== id; }); if (!save()) return; closeSheet(); pop(); }, true); };
  function defAcct() { var a = ensure().biz.accts; return a.filter(function (x) { return x.def; })[0] || a[0] || null; }

  /* ======================= QR (SVG, tạo trên máy) ======================= */
  function qrSvg(payload, size) {
    try { var q = window.qrcode(0, "M"); q.addData(payload); q.make(); var n = q.getModuleCount(), cell = Math.max(2, Math.floor(size / (n + 8))); return q.createSvgTag({ cellSize: cell, margin: cell * 4, scalable: true }).replace("<svg ", '<svg class="qr" style="width:' + size + "px;height:" + size + 'px" '); }
    catch (e) { return ""; }
  }

  /* ======================= Tổng quan: Gia đình | Kinh doanh | Tất cả ======================= */
  var famHome = TABS.home;
  /** chèn thanh chọn ngay dưới tiêu đề tab (sau nút Cài đặt) */
  function injectSeg(html, seg) {
    var i = html.indexOf('data-a="settings" aria-label="Cài đặt"'); if (i < 0) return html.replace('<div class="wrap">', '<div class="wrap">' + seg);
    var j = html.indexOf("</div></div>", i); if (j < 0) return html;
    j += 12; return html.slice(0, j) + seg + html.slice(j);
  }
  function headOnly(title) { return G.tabHead(esc(title), ""); }
  TABS.home = function () {
    if (!on()) return famHome();
    var v = S.home || "fam", seg = '<div class="seg homeseg"><button class="' + (v === "fam" ? "on" : "") + '" data-a="homeSeg" data-v="fam">Gia đình</button><button class="' + (v === "biz" ? "on" : "") + '" data-a="homeSeg" data-v="biz">Kinh doanh</button><button class="' + (v === "all" ? "on" : "") + '" data-a="homeSeg" data-v="all">Tất cả</button></div>';
    if (v === "fam") return injectSeg(famHome(), seg);
    if (v === "biz") return '<div class="wrap">' + headOnly(ensure().biz.shop || "Kinh doanh") + seg + bizHomeBody(true) + "</div>";
    return '<div class="wrap">' + headOnly(D().set.name ? "Chào " + D().set.name : "Quản Gia") + seg + allHomeBody() + "</div>";
  };
  function tagItem(h, b) {
    var lab = b === "biz" ? '<span class="btag biz">Kinh doanh</span>' : '<span class="btag fam">Gia đình</span>';
    return h.replace('<div class="grow"><div class="t">', '<div class="grow">' + lab + '<div class="t">');
  }
  function allTodo() {
    var m = td().slice(0, 7);
    return G.attention(m).map(function (x) { return { d: x.d, h: tagItem(x.h, "fam") }; }).concat(bizAttention().map(function (x) { return { d: x.d, h: tagItem(x.h, "biz") }; }))
      .sort(function (a, b) { return a.d - b.d; });
  }
  function allHomeBody() {
    var d = ensure(), X = td(), m = X.slice(0, 7), at = allTodo(), h = "";
    // 2.16: số tháng (Thực thu – Thực chi) lên trước, rồi việc cần xử lý
    var f = G.flowOf(m, false), p = QB.period(d, m + "-01", X), M = (+m.slice(5)) + "/" + m.slice(0, 4);
    h += '<div class="row between hhead"><h2>Tháng ' + M + "</h2></div>";
    h += '<div class="sum2"><button class="card" data-a="homeSeg" data-v="fam"><div class="btag fam">Gia đình</div>' +
      '<div class="kv2"><span>Thực thu</span><b>' + vnd(f.inc) + '</b></div><div class="kv2"><span>Thực chi</span><b>' + vnd(f.net) + "</b></div></button>" +
      '<button class="card" data-a="homeSeg" data-v="biz"><div class="btag biz">Kinh doanh</div>' +
      '<div class="kv2"><span>Doanh thu</span><b>' + vnd(p.revenue) + '</b></div><div class="kv2"><span>' + (p.refundOut ? "Thu ròng sau hoàn" : "Thực nhận") + '</span><b>' + vnd(p.netAfterRefund) + '</b></div><div class="kv2"><span>Còn phải thu</span><b>' + vnd(p.ar) + "</b></div></button></div>";
    h += '<div class="tiny muted" style="padding:0 4px;line-height:1.45">Hai sổ tính riêng, không cộng chung. Chuyển tiền giữa hai sổ là chuyển nội bộ.</div>';
    h += '<div class="row between hhead"><h2>Cần xử lý</h2>' + (at.length > 5 ? '<button class="link" data-a="allTodo">Xem tất cả (' + at.length + ")</button>" : "") + "</div>";
    h += at.length ? '<div class="list">' + at.slice(0, 5).map(function (x) { return x.h; }).join("") + "</div>" : '<div class="calm">' + ico("check", 18) + "Không có việc cần xử lý ở cả hai sổ</div>";
    return h;
  }
  A.allTodo = function () { push("allTodo", {}); };
  PAGES.allTodo = function () { var at = allTodo(); return layer("Cần xử lý", at.length + " việc · cả hai sổ", '<div class="list">' + at.map(function (x) { return x.h; }).join("") + "</div>"); };
  A.homeSeg = function (dd) { S.home = dd.v; G.renderTab(); };
  function bizAttention() {
    var d = ensure(), X = td(), out = [];
    d.orders.forEach(function (o) {
      var b = QB.bal(d, o, X), ds = QB.dueStatus(d, o, X);
      if (b > 0 && ds && (ds.k === "late" || ds.k === "soon")) out.push({ d: ds.days, h: '<button class="item" data-a="openOrder" data-v="' + o.id + '">' + tile("receipt", ds.k === "late" ? "#FF3B30" : "#A05A00") + '<div class="grow"><div class="t">' + esc(custName(o)) + " · " + esc(o.code) + '</div><div class="s">' + esc(ds.t) + " · còn " + money(b) + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" });
      if (b < 0) out.push({ d: -1, h: '<button class="item" data-a="openOrder" data-v="' + o.id + '">' + tile("refund", "#FF3B30") + '<div class="grow"><div class="t">Cần hoàn ' + money(-b) + '</div><div class="s">' + esc(custName(o)) + " · " + esc(o.code) + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" });
    });
    var ar = QB.ar(d, X);
    if (ar.credit) out.push({ d: 30, h: '<button class="item" data-a="bizView" data-v="ar">' + tile("wallet", "#0A84FF") + '<div class="grow"><div class="t">Tiền khách trả trước chưa phân bổ</div><div class="s">' + money(ar.credit) + " – không tự trừ nợ, cấn khi anh xác nhận</div></div></button>" });
    var pay = (d.stockIns || []).reduce(function (t, p) { return t + QB.payable(p); }, 0);
    if (pay && d.biz.inv) out.push({ d: 40, h: '<button class="item" data-a="bizView" data-v="items">' + tile("bag", "#A2845E") + '<div class="grow"><div class="t">Còn nợ nhà cung cấp</div><div class="s">' + money(pay) + " (phải trả – tách riêng công nợ khách)</div></div></button>" });
    out.sort(function (a, b) { return a.d - b.d; });
    return out;
  }
  function bizHomeBody(full) {
    var d = ensure(), X = td(), m = X.slice(0, 7), h = "", at = bizAttention();
    if (full) {
      h += '<div class="row between hhead"><h2>Cần chú ý</h2>' + (at.length > 3 ? '<button class="link" data-a="bizView" data-v="ar">Xem tất cả (' + at.length + ")</button>" : "") + "</div>";
      h += at.length ? '<div class="list">' + at.slice(0, 3).map(function (x) { return x.h; }).join("") + "</div>" : '<div class="calm">' + ico("check", 18) + "Không có khoản nợ đến hạn / quá hạn</div>";
      if (!d.orders.length) h += '<div class="card start"><b style="font-size:18px">Ghi đơn bán đầu tiên</b><div class="small muted" style="line-height:1.5">Ghi nhanh tổng tiền, đã nhận, còn lại. Không cần nhập kho hay từng món.</div><button class="btn" data-a="newOrder">' + ico("receipt", 20) + "Ghi bán</button></div>";
    } else if (at.length) h += '<div class="list">' + at.slice(0, 2).map(function (x) { return x.h; }).join("") + "</div>";
    if (full) h += G.draftLine();
    if (full) h += '<div class="bshort">' + [["custs", "member", "#0A84FF", "Khách hàng", "bizView"], ["", "receipt", "#FF9500", "Ghi bán", "newOrder"], ["", "cash", "#34C759", "Nhận tiền", "newRcpt"], ["", "plus", "#5856D6", "Thêm khách", "newCust"]].map(function (x) {
      return '<button data-a="' + x[4] + '"' + (x[0] ? ' data-v="' + x[0] + '"' : "") + ">" + tile(x[1], x[2]) + "<span>" + x[3] + "</span></button>"; }).join("") + "</div>";
    var p = QB.period(d, m + "-01", X);
    h += (full ? '<div class="row between hhead"><h2>Tháng này</h2><button class="link" data-a="bizView" data-v="report">Báo cáo</button></div>' : "") +
      '<div class="card flow3"><div class="tiny muted" style="font-weight:600">KINH DOANH THÁNG ' + (+m.slice(5)) + "/" + m.slice(0, 4) + " · đến " + QG.dm(X) + '</div><div class="f3">' +
      [["Doanh thu (ngày bán)", p.revenue, "report"], [p.refundOut ? "Đã nhận ròng (sau hoàn)" : "Đã nhận (ngày nhận)", p.netAfterRefund, "rcpts"], ["Còn phải thu", p.ar, "ar"]].map(function (x) { return '<button data-a="bizView" data-v="' + x[2] + '"><div class="k">' + x[0] + '</div><div class="v">' + vnd(x[1]) + "</div></button>"; }).join("") + "</div>" +
      '<div class="tiny muted" style="line-height:1.45">Thu nợ đơn tháng trước chỉ vào Thực thu, không ghi doanh thu lần hai. Chênh lệch thu–chi không phải lợi nhuận khi chưa có giá vốn.</div></div>';
    if (full && d.custs.length) {
      var stH = custStats(d), top3 = d.custs.filter(function (c) { return !c.archived && stH[c.id].owe > 0; }).sort(function (a, b) { return stH[b.id].late - stH[a.id].late || stH[b.id].owe - stH[a.id].owe; }).slice(0, 3);
      h += '<div class="row between hhead"><h2>Khách đang nợ</h2><button class="link" data-a="bizView" data-v="custs">Tất cả khách</button></div>';
      h += top3.length ? '<div class="list">' + top3.map(function (c) { return custCard(c, stH[c.id]); }).join("") + "</div>" : '<div class="calm">' + ico("check", 18) + "Không khách nào đang nợ</div>";
    }
    if (full) {
      var rec = d.orders.map(function (o) { return { d: o.date, ts: o.ts, h: orderRow(o) }; }).concat(d.rcpts.filter(function (r) { return !r.void; }).map(function (r) { return { d: r.date, ts: r.ts, h: rcptRow(r) }; }))
        .sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : b.ts - a.ts; }).slice(0, 3);
      if (rec.length) h += '<div class="row between hhead"><h2>Gần đây</h2><button class="link" data-a="bizView" data-v="orders">Tất cả đơn</button></div><div class="list">' + rec.map(function (x) { return x.h; }).join("") + "</div>";
    }
    return h;
  }

  /* ======================= Dấu + ưu tiên Ghi bán / Nhận tiền ======================= */
  var famAdd = A.addSheet;
  /** Sổ người dùng đang đứng: Tổng quan / Thu–Chi theo mục đang chọn; các tab khác là Gia đình */
  function curBook() {
    if (S.tab === "home") return S.home === "biz" ? "biz" : S.home === "all" ? "all" : "fam";
    if (S.tab === "money") return S.moneyBook === "biz" ? "biz" : "fam";
    return "fam";
  }
  function bizAddTop() {
    return '<div class="addtop"><button class="btn" data-a="sheetFn" data-v="sale">' + ico("receipt", 22) + 'Ghi bán</button><button class="btn tint" data-a="sheetFn" data-v="rc">' + ico("cash", 22) + 'Nhận tiền khách</button><button class="btn out" data-a="sheetFn" data-v="bexp">' + ico("bag", 22) + "Chi kinh doanh</button></div>";
  }
  var BIZ_H = {
    sale: function () { closeSheet(); A.newOrder({}); }, rc: function () { closeSheet(); A.newRcpt({}); }, bexp: function () { closeSheet(); A.newBizExp({}); },
    cust: function () { closeSheet(); A.newCust({}); }, xfer: function () { closeSheet(); A.newXfer(); }, fam: function () { closeSheet(); famAdd(); }
  };
  // ở sổ Gia đình: thêm một dòng nhỏ cuối danh sách để sang sổ Kinh doanh (không chen lên đầu)
  A.addSheetExtra = function () { return on() ? '<div class="list"><button class="item" data-a="bizAddSheet">' + tile("receipt", "#FF9500") + '<div class="grow"><div class="t">Ghi vào sổ Kinh doanh…</div><div class="s">Ghi bán, nhận tiền khách, chi kinh doanh</div></div><span class="chev">' + ico("chev", 18) + "</span></button></div>" : ""; };
  A.bizAddSheet = function () {
    sheet("Ghi nhanh · Kinh doanh", bizAddTop() + '<div class="list">' +
      '<button class="item" data-a="sheetFn" data-v="cust">' + tile("plus", "#5856D6") + '<div class="grow"><div class="t">Thêm khách</div><div class="s">Hoặc dán cả danh sách</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="xfer">' + tile("arrows", "#5856D6") + '<div class="grow"><div class="t">Chuyển nội bộ Gia đình ↔ Kinh doanh</div><div class="s">Không phải doanh thu, không phải lương</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="fam">' + tile("home", "#0A7D5F") + '<div class="grow"><div class="t">Ghi vào sổ Gia đình…</div><div class="s">Chi tiêu, thu nhập, nhắc việc, ghi chú</div></div><span class="chev">' + ico("chev", 18) + "</span></button></div>", BIZ_H);
  };
  A.addSheet = function () {
    if (!on()) return famAdd();
    var b = curBook();
    if (b === "biz") return A.bizAddSheet();
    if (b === "fam") return famAdd();
    // Tất cả: hai hàng có nhãn, không trộn
    sheet("Ghi nhanh", '<div class="cap" style="margin:0 0 -6px;padding:0 4px">Gia đình</div><div class="addtop"><button class="btn" data-a="sheetFn" data-v="exp">' + ico("receipt", 22) + 'Ghi chi</button><button class="btn tint" data-a="sheetFn" data-v="inc">' + ico("cash", 22) + 'Ghi thu</button><button class="btn out" data-a="sheetFn" data-v="rem">' + ico("bell", 22) + "Đặt nhắc</button></div>" +
      '<div class="cap" style="margin:4px 0 -6px;padding:0 4px">Kinh doanh</div>' + bizAddTop() +
      '<div class="list"><button class="item" data-a="sheetFn" data-v="more">' + tile("grid", "#8E8E93") + '<div class="grow"><div class="t">Khác…</div><div class="s">Nói để ghi, mua sắm lớn, ghi chú, hồ sơ, thêm khách</div></div></button></div>',
      Object.assign({ exp: function () { closeSheet(); A.newExp({}); }, inc: function () { closeSheet(); A.newInc({}); }, rem: function () { closeSheet(); A.newRem({}); }, more: function () { closeSheet(); famAdd(); } }, BIZ_H));
  };
  /** Nhãn sổ trên form khi đã bật Kinh doanh – không tự chuyển sổ */
  var FAM_FORMS = { exp: 1, inc: 1, buy: 1 }, BIZ_FORMS = { orderForm: 1, rcptForm: 1, bizExp: 1, adjForm: 1, rcptEdit: 1, rcptVoid: 1, realloc: 1, xfer: 0 };
  QBIZ.curBook = function () { return D0().biz && D0().biz.on ? curBook() : "fam"; };
  function D0() { return G.D(); }
  QBIZ.bookTag = function (name, html) {
    if (!on()) return html;
    var t = FAM_FORMS[name] ? '<div class="booktag fam">' + ico("home", 15) + "Đang ghi vào sổ <b>Gia đình</b></div>" : BIZ_FORMS[name] ? '<div class="booktag biz">' + ico("receipt", 15) + "Đang ghi vào sổ <b>Kinh doanh</b></div>" : "";
    return t ? html.replace('<div class="wrap" style="padding-top:8px">', '<div class="wrap" style="padding-top:8px">' + t) : html;
  };

  /* ======================= Thu – Chi: sổ Gia đình | sổ Kinh doanh ======================= */
  var famMoney = TABS.money;
  TABS.money = function () {
    if (!on()) return famMoney();
    var b = S.moneyBook || "fam", seg = '<div class="seg homeseg"><button class="' + (b === "fam" ? "on" : "") + '" data-a="moneyBook" data-v="fam">Sổ gia đình</button><button class="' + (b === "biz" ? "on" : "") + '" data-a="moneyBook" data-v="biz">Sổ kinh doanh</button></div>';
    if (b === "fam") return injectSeg(famMoney(), seg);
    return '<div class="wrap">' + headOnly("Thu – Chi") + seg + bizBook() + "</div>";
  };
  A.moneyBook = function (dd) { S.moneyBook = dd.v; G.renderTab(); };
  A.bizView = function (dd) { S.bizView = dd.v; S.moneyBook = "biz"; S.stack = []; G.renderTop(); G.setTab("money"); };
  function bizBook() {
    var d = ensure(), v = S.bizView || "custs", h = "";
    if (v === "ar") v = "custs";                       // công nợ nằm ngay trong danh sách khách
    var tabs = [["custs", "Khách hàng"], ["orders", "Đơn bán"], ["rcpts", "Thu tiền"], ["report", "Báo cáo"], ["cash", "Sổ tiền"]];
    if (d.biz.inv) tabs.push(["items", "Hàng hóa"]);
    h += '<div class="chips scroll tabs' + (S.bq ? " dim" : "") + '">' + tabs.map(function (x) { return '<button class="chip' + (v === x[0] && !S.bq ? " on" : "") + '" data-a="bizTab" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>";
    h += '<div class="f"><input class="in" id="bq" data-bq="1" type="search" value="' + esc(S.bq || "") + '" placeholder="Tìm khách, SĐT, mã đơn, số hóa đơn…"></div>';
    if (S.bq) return h + '<div class="row between srchd"><span>Kết quả <b>toàn sổ</b> cho “' + esc(S.bq) + '”</span><button class="btn sm ghost" data-a="bqClr">Xóa tìm</button></div>' + searchBody(S.bq);
    return h + ({ orders: ordersBody, rcpts: rcptsBody, custs: custsBody, report: reportBody, cash: cashBody, items: itemsBody }[v] || custsBody)();
  }
  A.bizTab = function (dd) { S.bizView = dd.v; S.bq = ""; G.renderTab(); };      // đổi mục thì bỏ kết quả tìm toàn sổ
  A.bqClr = function () { S.bq = ""; G.renderTab(); };
  var bqT = null;
  document.addEventListener("input", function (ev) {
    if (!ev.target.getAttribute || !ev.target.getAttribute("data-bq")) return;
    S.bq = ev.target.value; clearTimeout(bqT);
    bqT = setTimeout(function () { var pos = ev.target.selectionStart; G.renderTab(); var i = document.getElementById("bq"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }, 250);
  });

  /* ---- khách hàng & công nợ (màn chính của sổ kinh doanh) ---- */
  var AV = ["#0A84FF", "#34C759", "#FF9500", "#AF52DE", "#FF2D55", "#5856D6", "#30B0C7", "#A2845E"];
  function initials(n) { var w = String(n || "?").trim().split(/\s+/); return (w.length > 1 ? w[w.length - 2].charAt(0) + w[w.length - 1].charAt(0) : w[0].slice(0, 2)).toUpperCase(); }
  function avatar(c, big) { var k = 0, id = String(c.id || c.name); for (var i = 0; i < id.length; i++) k = (k * 31 + id.charCodeAt(i)) % 997; return '<span class="av' + (big ? " big" : "") + '" style="' + QH.s(AV[k % AV.length]) + '" aria-hidden="true">' + esc(initials(c.name)) + "</span>"; }
  /** Số liệu từng khách: đã mua, đã trả, số đơn, lần mua cuối, còn nợ, quá hạn, trả trước */
  function custStats(d, X) {
    X = X || td();
    var ar = QB.ar(d, X), m = {};
    d.custs.forEach(function (c) { var a = ar.byCust[c.id] || {}; m[c.id] = { bought: 0, paid: 0, n: 0, last: "", owe: a.owe || 0, late: a.late || 0, soon: a.soon || 0, credit: a.credit || 0, refund: a.refund || 0, minDue: a.minDue || "" }; });
    d.orders.forEach(function (o) {
      var x = m[o.cust]; if (!x) return;
      x.paid += QB.paid(d, o, X);
      if (o.opening) { x.bought += QB.value(o, X); return; }
      x.bought += QB.value(o, X); x.n++; if (o.date > x.last) x.last = o.date;
    });
    m._ar = ar;
    return m;
  }
  function custsBody() {
    var d = ensure(), st = custStats(d), ar = st._ar, flt = S.cFlt || "all", sort = S.cSort || "owe";
    var hasBal = function (c) { var x = st[c.id]; return x.owe > 0 || x.credit > 0 || x.refund > 0; };
    var all = d.custs.filter(function (c) { return !c.archived || hasBal(c); });
    // MỘT điều kiện cho mỗi bộ lọc – dùng chung cho số đếm, tổng tiền, danh sách và nơi đến (có thể giao nhau)
    var PRED = { all: function () { return true; }, owe: function (x) { return x.owe > 0; }, late: function (x) { return x.late > 0; }, soon: function (x) { return x.soon > 0; },
      credit: function (x) { return x.credit > 0; }, refund: function (x) { return x.refund > 0; }, clear: function (x) { return !x.owe && !x.refund && !x.credit; } };
    var inF = function (c, f) { var x = st[c.id]; if (f === "arch") return !!c.archived; if (c.archived && !hasBal(c)) return false; return (PRED[f] || PRED.all)(x); };
    var nOwe = all.filter(function (c) { return inF(c, "owe"); }).length;
    var h = "";
    if (!d.custs.length) {
      return h + '<div class="card start"><b style="font-size:18px">Tạo danh sách khách hàng</b><div class="small muted" style="line-height:1.5">Thêm khách trước để lúc bán chỉ cần chọn tên. Có thể thêm từng người, dán cả danh sách (mỗi dòng: Tên, SĐT), hoặc tạo ngay khi ghi bán.</div>' +
        '<div class="grid2 bizadd"><button class="btn" data-a="newCust">' + ico("plus", 20) + 'Thêm khách</button><button class="btn tint" data-a="custBulk">' + ico("list", 20) + "Dán danh sách</button></div></div>" +
        '<button class="dashed" data-a="newOrder">Hoặc ghi bán ngay (khách lẻ / tạo khách trong lúc bán)</button>';
    }
    // tổng quan công nợ
    h += '<div class="arsum"><button class="arbig" data-a="cFlt" data-v="owe"><div class="k">Khách đang nợ</div><div class="v">' + money(ar.total) + '</div><div class="s">' + nOwe + " / " + all.length + " khách</div></button>" +
      '<div class="arside"><button data-a="cFlt" data-v="late" class="' + (ar.late ? "red" : "") + '"><div class="k">Quá hạn</div><div class="v">' + vnd(ar.late) + '</div></button><button data-a="cFlt" data-v="soon" class="' + (ar.soon ? "amb" : "") + '"><div class="k">Đến hạn ≤3 ngày</div><div class="v">' + vnd(ar.soon) + '</div></button><button data-a="cFlt" data-v="credit"><div class="k">Khách trả trước</div><div class="v">' + vnd(ar.credit) + "</div></button></div></div>";
    if (ar.refund) h += '<div class="mhint bad">Cần hoàn cho khách ' + money(ar.refund) + " (đơn thu dư sau trả hàng/hủy) – mở khách để xử lý.</div>";
    var F = [["all", "Tất cả"], ["owe", "Nợ theo đơn"], ["late", "Quá hạn"], ["soon", "Sắp đến hạn"], ["credit", "Trả trước chưa cấn"], ["refund", "Cần hoàn"], ["clear", "Đã cân bằng"], ["arch", "Lưu trữ"]];
    h += '<div class="chips scroll">' + F.map(function (x) { var n = d.custs.filter(function (c) { return inF(c, x[0]); }).length;
      return '<button class="chip' + (flt === x[0] ? " sel" : "") + '" data-a="cFlt" data-v="' + x[0] + '" aria-pressed="' + (flt === x[0]) + '">' + x[1] + " · " + n + "</button>"; }).join("") + "</div>";
    var rows = d.custs.filter(function (c) { return inF(c, flt); });
    var SO = { owe: "Nợ nhiều nhất", late: "Quá hạn trước", recent: "Mua gần đây", name: "Tên A–Z", code: "Mã KH" };
    rows.sort(function (a, b) {
      var x = st[a.id], y = st[b.id];
      if (sort === "name") return norm(a.name) < norm(b.name) ? -1 : 1;
      if (sort === "code") return a.code < b.code ? -1 : 1;
      if (sort === "recent") return (y.last || "") < (x.last || "") ? -1 : (y.last || "") > (x.last || "") ? 1 : 0;
      if (sort === "late") return (y.late - x.late) || ((x.minDue || "9") < (y.minDue || "9") ? -1 : 1);
      return (y.owe - x.owe) || (y.late - x.late) || (norm(a.name) < norm(b.name) ? -1 : 1);
    });
    h += '<div class="row between" style="padding:0 4px;gap:8px"><span class="tiny muted" style="flex:1 1 auto;min-width:0">' + rows.length + ' khách · <button class="link" data-a="cSort" style="font-size:inherit">Xếp: ' + SO[sort] + ' ▾</button></span><button class="btn sm tint" data-a="newCust">' + ico("plus", 16) + "Thêm khách</button></div>";
    h += rows.length ? '<div class="list">' + rows.map(function (c) { return custCard(c, st[c.id]); }).join("") + "</div>" : '<div class="empty">Không có khách nào trong mục này</div>';
    var walk = ar.byCust[""] || null, wk = walk ? { owe: walk.owe || 0, refund: walk.refund || 0, late: walk.late || 0, soon: walk.soon || 0, credit: 0 } : null;
    if (wk && (wk.owe || wk.refund) && flt !== "arch" && flt !== "clear" && (flt === "all" || (PRED[flt] || PRED.all)(wk))) {
      var wl = []; if (wk.owe) wl.push("Nợ theo đơn " + money(wk.owe)); if (wk.refund) wl.push("Cần hoàn " + money(wk.refund));
      h += '<div class="list"><button class="item" data-a="walkOrders">' + tile("member", "#8E8E93") + '<div class="grow"><div class="t">Khách lẻ chưa có hồ sơ</div><div class="s">' + wl.join(" · ") + " – mở đúng các đơn liên quan để gắn hồ sơ / xử lý</div></div>" + ico("chev", 18) + "</button></div>";
    }
    return h;
  }
  A.cFlt = function (dd) { S.cFlt = S.cFlt === dd.v && dd.v !== "all" ? "all" : dd.v; S.bizView = "custs"; G.renderTab(); };
  A.cSort = function () {
    var hs = {}, L = [["owe", "Nợ nhiều nhất"], ["late", "Quá hạn trước"], ["recent", "Mua gần đây"], ["name", "Tên A–Z"], ["code", "Mã KH"]];
    sheet("Xếp danh sách khách", '<div class="list">' + L.map(function (x) { hs[x[0]] = function () { closeSheet(); S.cSort = x[0]; G.renderTab(); }; return '<button class="item" data-a="sheetFn" data-v="' + x[0] + '"><div class="grow t">' + x[1] + "</div>" + ((S.cSort || "owe") === x[0] ? ico("check", 18) : "") + "</button>"; }).join("") + "</div>", hs);
  };
  /** Thẻ khách: tên, mã, SĐT, số đơn, lần mua cuối, còn nợ (đỏ = quá hạn), thanh đã trả / đã mua */
  function custCard(c, x) {
    x = x || { bought: 0, paid: 0, n: 0, owe: 0, late: 0, credit: 0, refund: 0 };
    var pct = x.bought > 0 ? Math.max(0, Math.min(100, Math.round(x.paid * 100 / x.bought))) : 0;
    // nhiều trạng thái cùng lúc → hiện đủ, có chữ (không chỉ màu), không gộp thành "0đ nợ"
    var parts = [];
    if (x.owe) parts.push('<b class="cn ' + (x.late ? "red" : "amb") + '">Nợ ' + money(x.owe) + "</b>" + (x.late ? '<span class="cs red">quá hạn ' + vnd(x.late) + "</span>" : x.minDue ? '<span class="cs">hạn ' + QG.dm(x.minDue) + "</span>" : ""));
    if (x.refund) parts.push('<span class="cs red"><b>Cần hoàn ' + vnd(x.refund) + "</b></span>");
    if (x.credit) parts.push('<span class="cs blue">Trả trước ' + vnd(x.credit) + "</span>");
    var st = parts.length ? parts.join("") : x.n ? '<b class="cn ok">Đã cân bằng</b>' : '<span class="cs">Chưa mua</span>';
    var sub = [c.code, c.phone].filter(Boolean).join(" · ");
    var sub2 = x.n ? x.n + " đơn · mua " + vnd(x.bought) + (x.last ? " · gần nhất " + QG.dm(x.last) : "") : "Chưa có đơn";
    return '<button class="item cc" data-a="openCust" data-v="' + c.id + '">' + avatar(c) + '<div class="grow"><div class="t">' + esc(c.name) + (c.archived ? ' <span class="tiny muted">(lưu trữ)</span>' : "") + '</div><div class="s">' + esc(sub) + '</div><div class="s">' + esc(sub2) + "</div>" +
      (x.bought ? '<div class="dbar" title="Đã trả ' + pct + '%"><i style="width:' + pct + '%"></i></div>' : "") + '</div><div class="cr">' + st + "</div></button>";
  }
  function custRow(c, x) { return custCard(c, x); }
  /** Ba dòng khi khách vừa nợ theo đơn vừa có tiền trả trước chưa cấn */
  function credit3(owe, cr, cid) {
    var net = owe - cr, row = function (k, lab, val, cls) {   // có cid: mỗi số bấm được để xem chứng từ giải thích
      return cid ? '<button class="c3r' + (cls ? " " + cls : "") + '" data-a="custExplain" data-v="' + cid + '" data-k="' + k + '"><span>' + lab + "</span><b>" + val + "</b>" + ico("chev", 14) + "</button>" : "<div" + (cls ? ' class="' + cls + '"' : "") + "><span>" + lab + "</span><b>" + val + "</b></div>";
    };
    return '<div class="c3">' + row("owe", "Nợ theo đơn", money(owe)) + row("cr", "Trả trước chưa cấn", (cr ? "−" : "") + money(cr)) +
      row("need", net > 0 ? "Còn phải chuyển" : "Không cần chuyển thêm", '<span class="' + (net > 0 ? "amb" : "ok") + '">' + (net > 0 ? money(net) : net < 0 ? "dư " + money(-net) : "0 đ") + "</span>", "tot") + "</div>";
  }
  /** Chứng từ giải thích từng số trên trang khách */
  A.custExplain = function (dd) {
    var d = ensure(), c = cust(dd.v), k = dd.k, X = td(); if (!c) return;
    var os = d.orders.filter(function (o) { return o.cust === c.id && QB.bal(d, o) > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var rs = d.rcpts.filter(function (r) { return r.cust === c.id && QB.rcptFree(d, r, X) > 0; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var owe = os.reduce(function (t, o) { return t + QB.bal(d, o); }, 0), cr = rs.reduce(function (t, r) { return t + QB.rcptFree(d, r, X); }, 0);
    var oList = '<div class="list">' + (os.length ? os.map(function (o) { return '<button class="item" data-a="sheetFn" data-v="o:' + o.id + '"><div class="grow"><div class="t">' + esc(o.code) + " · " + dmy(o.date) + '</div><div class="s">Giá trị ' + money(QB.value(o)) + " − đã trả " + money(QB.paid(d, o)) + '</div></div><b class="amt">' + money(QB.bal(d, o)) + "</b></button>"; }).join("") : '<div class="item"><div class="grow">Không còn đơn nợ</div></div>') + "</div>";
    var rList = '<div class="list">' + (rs.length ? rs.map(function (r) { return '<button class="item" data-a="sheetFn" data-v="r:' + r.id + '"><div class="grow"><div class="t">' + esc(r.code) + " · " + dmy(r.date) + '</div><div class="s">Phiếu ' + money(QB.amtAt(r)) + " − đã áp vào đơn / hoàn " + money(QB.amtAt(r) - QB.rcptFree(d, r, X)) + '</div></div><b class="amt">' + money(QB.rcptFree(d, r, X)) + "</b></button>"; }).join("") : '<div class="item"><div class="grow">Không có tiền trả trước chưa cấn</div></div>') + "</div>";
    var h = k === "owe" ? '<div class="cap">Đơn còn nợ · ' + money(owe) + "</div>" + oList
      : k === "cr" ? '<div class="cap">Phiếu thu còn dư (trả trước) · ' + money(cr) + "</div>" + rList
      : '<div class="info">Còn phải chuyển = Nợ theo đơn ' + money(owe) + " − Trả trước chưa cấn " + money(cr) + " = <b>" + money(Math.max(0, owe - cr)) + "</b>" + (owe - cr < 0 ? " (khách đang dư " + money(cr - owe) + ")" : "") + ". Nên “Cấn tiền trả trước” trước khi nhắc khách chuyển.</div>" + '<div class="cap">Đơn còn nợ</div>' + oList + '<div class="cap">Trả trước chưa cấn</div>' + rList;
    var fns = {};
    os.forEach(function (o) { fns["o:" + o.id] = function () { closeSheet(); A.openOrder({ v: o.id }); }; });
    rs.forEach(function (r) { fns["r:" + r.id] = function () { closeSheet(); A.openRcpt({ v: r.id }); }; });
    sheet({ owe: "Nợ theo đơn", cr: "Trả trước chưa cấn", need: "Còn phải chuyển" }[k] + " · " + c.name, h, fns);
  };
  function orderRow(o) {
    var d = D(), ms = QB.moneyStatus(d, o), ds = QB.dueStatus(d, o), b = QB.bal(d, o);
    return '<button class="item" data-a="openOrder" data-v="' + o.id + '">' + tile(o.opening ? "history" : "receipt", ms.k === "paid" ? "#34C759" : ms.k === "cancel" ? "#8E8E93" : "#FF9500") + '<div class="grow"><div class="t">' + esc(o.code) + " · " + esc(custName(o)) + '</div><div class="s">' + fdt(o.date) + (o.desc ? " · " + esc(o.desc) : "") + (o.invNo ? " · HĐ " + esc(o.invNo) : "") + ((o.files || []).length ? " · " + o.files.length + " tệp" : "") + "</div><div class=\"s\">" + esc(ms.t) + (ds ? " · " + esc(ds.t) : "") + '</div></div><b class="amt">' + money(QB.value(o)) + (b > 0 && b !== QB.value(o) ? '<span class="tiny muted" style="display:block;font-weight:500">còn ' + vnd(b) + "</span>" : "") + "</b></button>";
  }
  /** Dòng đơn trong hồ sơ khách: không lặp tên khách; trái = mã · nội dung + ngày · trạng thái, phải = giá trị + còn nợ */
  function custOrderRow(o) {
    var d = D(), ms = QB.moneyStatus(d, o), ds = QB.dueStatus(d, o), b = QB.bal(d, o), v = QB.value(o), cx = QB.cancelled(o);
    var desc = o.desc || (o.items || []).map(function (l) { return l.name; }).join(", ");
    return '<button class="item lrow" data-a="openOrder" data-v="' + o.id + '">' + tile(o.opening ? "history" : "receipt", ms.k === "paid" ? "#34C759" : ms.k === "cancel" ? "#8E8E93" : "#FF9500") +
      '<div class="lmid"><div class="t' + (cx ? " muted" : "") + '">' + esc(o.code) + '</div><div class="s">' + esc(desc || (o.opening ? "Nợ đầu kỳ" : "—")) + '</div><div class="s">' + fdt(o.date) + " · " + esc(ms.t) + (ds && b > 0 ? " · " + esc(ds.t) : "") + "</div></div>" +
      '<div class="lr"><b>' + (cx ? "Đã hủy" : fmt(v)) + '</b><span class="lb">' + (cx ? fmt(QB.gross(o)) + " đ" : b > 0 ? "còn " + fmt(b) : b < 0 ? "thu dư " + fmt(-b) : "đã đủ") + "</span></div></button>";
  }
  function rcptRow(r) {
    var d = D(), c = r.cust ? cust(r.cust) : null, fr = QB.rcptFree(d, r);
    return '<button class="item" data-a="openRcpt" data-v="' + r.id + '">' + tile("cash", r.void ? "#8E8E93" : "#34C759") + '<div class="grow"><div class="t' + (r.void ? " muted" : "") + '">' + esc(r.code) + " · " + esc(c ? c.name : "Khách lẻ") + (r.void ? " (hủy từ " + dmy(QB.voidEff(r)) + ")" : "") + '</div><div class="s">' + fdt(r.date) + " · " + esc(METHOD[r.method] || "") + (r.ref ? " · " + esc(r.ref) : "") + (fr > 0 ? " · chưa phân bổ " + vnd(fr) : "") + '</div></div><b class="amt">+' + money(QB.amtAt(r)) + "</b></button>";
  }
  function fdt(d) { return d === td() ? "Hôm nay" : G.fd(d); }
  function ordersBody() {
    var d = ensure(), f = S.oFlt || "open", list = d.orders.filter(function (o) { var b = QB.bal(d, o); return f === "all" ? true : f === "open" ? b !== 0 : f === "files" ? (o.files || []).length : f === "walk" ? !o.cust : f === "walkopen" ? !o.cust && b !== 0 : b === 0; });
    list.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.ts - a.ts; });
    var h = '<div class="chips scroll">' + [["open", "Còn nợ / cần hoàn"], ["done", "Đã xong"], ["walk", "Khách lẻ"]].concat(f === "walkopen" ? [["walkopen", "Khách lẻ còn nợ / cần hoàn"]] : []).concat([ ["files", "Có chứng từ"], ["all", "Tất cả"]]).map(function (x) { return '<button class="chip' + (f === x[0] ? " sel" : "") + '" data-a="oFlt" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>";
    return h + (list.length ? '<div class="list">' + list.slice(0, 200).map(orderRow).join("") + "</div>" : '<div class="empty">Không có đơn</div>') + '<button class="dashed" data-a="newOrder">+ Ghi bán</button>';
  }
  A.oFlt = function (dd) { S.oFlt = dd.v; G.renderTab(); };
  A.walkOrders = function () { S.oFlt = "walkopen"; S.bizView = "orders"; G.renderTab(); };
  function rcptsBody() {
    var d = ensure(), list = d.rcpts.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : b.ts - a.ts; });
    return (list.length ? '<div class="list">' + list.slice(0, 200).map(rcptRow).join("") + "</div>" : '<div class="empty">Chưa có phiếu thu</div>') + '<button class="dashed" data-a="newRcpt">+ Nhận tiền khách</button>';
  }
  function searchBody(q) {
    var d = ensure(), n = norm(q).trim(), dig = q.replace(/\D/g, "");
    var cs = d.custs.filter(function (c) { return norm(c.code).indexOf(n) >= 0 || norm(c.name).indexOf(n) >= 0 || (dig.length >= 3 && String(c.phone || "").replace(/\D/g, "").indexOf(dig) >= 0); });
    var os = d.orders.filter(function (o) { return norm(o.code).indexOf(n) >= 0 || norm(o.invNo).indexOf(n) >= 0 || norm(o.desc).indexOf(n) >= 0 || norm(custName(o)).indexOf(n) >= 0 || norm(custCode(o)).indexOf(n) >= 0 || o.date.indexOf(q.trim()) >= 0 || (dig.length >= 3 && String((o.walk && o.walk.phone) || (o.contact && o.contact.phone) || "").replace(/\D/g, "").indexOf(dig) >= 0); });
    var rs = d.rcpts.filter(function (r) { return norm(r.code).indexOf(n) >= 0 || norm(r.ref).indexOf(n) >= 0; });
    var h = "";
    var stq = custStats(d);
    if (cs.length) h += '<div class="cap">Khách · ' + cs.length + '</div><div class="list">' + cs.slice(0, 30).map(function (c) { return custCard(c, stq[c.id]); }).join("") + "</div>";
    if (os.length) h += '<div class="cap">Đơn · ' + os.length + '</div><div class="list">' + os.slice(0, 50).map(orderRow).join("") + "</div>";
    if (rs.length) h += '<div class="cap">Phiếu thu · ' + rs.length + '</div><div class="list">' + rs.slice(0, 30).map(rcptRow).join("") + "</div>";
    if (!h) h = '<div class="empty">Không tìm thấy “' + esc(q) + "”</div>";
    var isPh = dig.length >= 6 && dig.length >= q.replace(/[\s.+-]/g, "").length;
    if (!cs.length) h += '<button class="dashed" data-a="newCust" data-name="' + esc(isPh ? "" : q.trim()) + '" data-phone="' + esc(isPh ? q.trim() : "") + '">+ Tạo khách “' + esc(q.trim()) + "”</button>";
    return h;
  }

  /* ---- báo cáo theo kỳ ---- */
  function smoney(v) { return v < 0 ? "−" + money(-v) : money(v); }
  function reportBody() {
    var d = ensure(), m = S.month || td().slice(0, 7), from = m + "-01", last = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), to = m + "-" + ("0" + last).slice(-2);
    if (to > td()) to = td();
    var p = QB.period(d, from, to), rs = QB.restated(function () { return QB.period(d, from, to); });
    var h = bizMonthNav(m);
    var rows = [["Bán hàng (theo ngày bán)", p.sales], ["− Giảm trừ (trả hàng, giảm giá, hủy)", -p.adj], ["= Doanh thu", p.revenue, 1], ["Tiền thực thu (theo ngày nhận)", p.cash]];
    if (p.rcptAdj) rows.push(["± Điều chỉnh phiếu thu (hiệu lực trong kỳ)", p.rcptAdj]);
    if (p.voidOut) rows.push(["− Hủy phiếu thu (hiệu lực trong kỳ)", -p.voidOut]);
    if (p.voidOut || p.rcptAdj) rows.push(["= Tiền thu vào ròng", p.cashNet, 1]);
    rows.push(["− Tiền đã hoàn cho khách", -p.refundOut], ["= Thu ròng sau hoàn", p.netAfterRefund, 1], ["Công nợ tại " + dmy(to), p.ar, 1]);
    h += '<div class="card"><div class="tiny muted" style="font-weight:600">THEO SỔ – GIỮ NGUYÊN SỐ ĐÃ CHỐT</div><div class="list plainl">' + rows.map(function (x) {
      return '<div class="rrow' + (x[2] ? " b" : "") + '"><span>' + x[0] + "</span><span>" + smoney(x[1]) + "</span></div>"; }).join("") + "</div>" +
      '<div class="tiny muted" style="line-height:1.45">Doanh thu theo ngày bán; tiền thu theo ngày thực nhận; công nợ tính theo ngày hiệu lực của phân bổ tại ngày chốt. Nợ đầu kỳ không phải doanh thu. Thu nợ đơn tháng trước không ghi doanh thu lần hai.</div></div>';
    if (rs.cash !== p.cash || rs.ar !== p.ar) h += '<div class="card"><div class="tiny muted" style="font-weight:600">TÍNH LẠI SAU ĐIỀU CHỈNH (CHỈ ĐỂ XEM)</div><div class="list plainl">' +
      [["Tiền thực thu (bỏ phiếu đã hủy)", rs.cash], ["Công nợ tại " + dmy(to), rs.ar]].map(function (x) { return '<div class="rrow"><span>' + x[0] + "</span><span>" + smoney(x[1]) + "</span></div>"; }).join("") +
      '</div><div class="tiny muted" style="line-height:1.45">Coi các phiếu hủy về sau như chưa từng có. Số này không thay báo cáo đã chốt và bản đối soát đã gửi.</div></div>';
    return h;
  }
  function bizMonthNav(m) { return '<div class="mnav"><button class="round" data-a="bizMonth" data-v="-1" aria-label="Tháng trước">' + ico("left") + "</button><b>Tháng " + (+m.slice(5)) + "/" + m.slice(0, 4) + '</b><button class="round" data-a="bizMonth" data-v="1" aria-label="Tháng sau">' + ico("chev") + "</button></div>"; }
  A.bizMonth = function (dd) { var m = S.month || td().slice(0, 7), x = new Date(+m.slice(0, 4), +m.slice(5) - 1 + +dd.v, 1); S.month = QG.ym(x); G.renderTab(); };
  /* ---- sổ tiền kinh doanh: thu / chi KD / hoàn / chuyển nội bộ ---- */
  function cashBody() {
    var d = ensure(), m = S.month || td().slice(0, 7), rows = [];
    d.rcpts.forEach(function (r) {
      var nm = (r.cust && cust(r.cust)) ? cust(r.cust).name : "Khách lẻ";
      if (r.date.slice(0, 7) === m) rows.push({ d: r.date, v: r0(r.amt), t: "Thu " + r.code + " · " + nm + (r.void ? " (về sau đã hủy)" : ""), a: "openRcpt", id: r.id });
      (r.adjs || []).forEach(function (j) { if (j.eff.slice(0, 7) === m) rows.push({ d: j.eff, v: r0(j.delta), t: "Điều chỉnh phiếu " + r.code + " · " + nm, a: "openRcpt", id: r.id }); });
      if (r.void && QB.voidEff(r).slice(0, 7) === m) rows.push({ d: QB.voidEff(r), v: -QB.amtAt(r, QB.voidEff(r)), t: "Hủy phiếu " + r.code + " · " + nm, a: "openRcpt", id: r.id });
    });
    d.bizExps.forEach(function (e) { if (e.date.slice(0, 7) === m) rows.push({ d: e.date, v: -r0(e.amt), t: "Chi KD · " + e.cat + (e.note ? " · " + e.note : ""), a: "editBizExp", id: e.id }); });
    d.rfOut.forEach(function (f) { if (f.date.slice(0, 7) === m) rows.push({ d: f.date, v: -r0(f.amt), t: "Hoàn tiền khách" + (f.cust && cust(f.cust) ? " · " + cust(f.cust).name : ""), a: "", id: "" }); });
    d.stockIns.forEach(function (p) { (p.pays || []).forEach(function (x) { if (x.date.slice(0, 7) === m) rows.push({ d: x.date, v: -r0(x.amt), t: "Trả nhà cung cấp · " + (p.code || "") + (p.supplier ? " · " + p.supplier : ""), a: "openStockIn", id: p.id }); }); });
    d.xfers.forEach(function (x) { if (x.date.slice(0, 7) === m) rows.push({ d: x.date, v: x.dir === "toBiz" ? r0(x.amt) : -r0(x.amt), t: "Chuyển nội bộ " + (x.dir === "toBiz" ? "từ Gia đình" : "sang Gia đình") + " (không phải doanh thu/lương)", a: "", id: "", x: 1 }); });
    rows.sort(function (a, b) { return a.d < b.d ? 1 : -1; });
    var tin = 0, tout = 0; rows.forEach(function (r) { if (r.x) return; if (r.v > 0) tin += r.v; else tout -= r.v; });
    var h = bizMonthNav(m);
    h += '<div class="card grid2"><div><div class="tiny muted">Tiền vào (không gồm chuyển nội bộ)</div><b>' + money(tin) + '</b></div><div><div class="tiny muted">Tiền ra</div><b>' + money(tout) + "</b></div></div>";
    h += rows.length ? '<div class="list">' + rows.map(function (r) { return '<button class="item" ' + (r.a ? 'data-a="' + r.a + '" data-v="' + r.id + '"' : "") + '><div class="grow"><div class="t">' + esc(r.t) + '</div><div class="s">' + fdt(r.d) + '</div></div><b class="amt" style="' + (r.v > 0 ? "color:var(--pri)" : "") + '">' + (r.v > 0 ? "+" : "−") + fmt(Math.abs(r.v)) + "đ</b></button>"; }).join("") + "</div>" : '<div class="empty">Chưa có giao dịch trong tháng</div>';
    return h + '<div class="grid2"><button class="btn tint" data-a="newBizExp">+ Chi kinh doanh</button><button class="btn out" data-a="newXfer">Chuyển nội bộ</button></div>';
  }

  /* ======================= Hồ sơ khách ======================= */
  A.newCust = function (dd) { push("custForm", { f: { code: "", name: (dd && dd.name) || "", phone: (dd && dd.phone) || "", note: "", addrShip: "", addrBill: "" }, back: dd && dd.back }); };
  A.editCust = function () { var c = cust(top().p.id); if (c) push("custForm", { id: c.id, f: { code: c.code, name: c.name, phone: c.phone || "", note: c.note || "", addrShip: c.addrShip || "", addrBill: c.addrBill || "" } }); };
  PAGES.custForm = function (p) {
    var f = p.f, h = "", more = p.more || p.id || f.code || f.addrShip || f.addrBill || f.note;
    var fromSale = S.stack.length > 1 && /^(orderForm|rcptForm)$/.test(S.stack[S.stack.length - 2].name);
    if (fromSale) h += '<div class="info">Lưu xong sẽ quay lại đơn đang ghi và chọn sẵn khách này.</div>';
    h += '<div class="f"><label class="lab" for="cname">Tên khách</label><input class="in" id="cname" data-f="name" value="' + esc(f.name) + '" placeholder="Ví dụ: Chị Lan – tạp hóa"></div>';
    h += '<div class="f"><label class="lab" for="cphone">Số điện thoại (không bắt buộc)</label><input class="in" id="cphone" type="tel" inputmode="tel" data-f="phone" value="' + esc(f.phone) + '"></div>';
    if (!more) h += '<button class="link" data-a="custMoreF" style="align-self:flex-start">+ Mã KH, địa chỉ, ghi chú</button>';
    else {
      h += '<div class="f"><label class="lab" for="ccode">Mã KH (để trống = tự cấp)</label><input class="in" id="ccode" data-f="code" value="' + esc(f.code) + '" placeholder="KH…"></div>';
      h += '<div class="f"><label class="lab" for="cship">Địa chỉ giao hàng</label><input class="in" id="cship" data-f="addrShip" value="' + esc(f.addrShip) + '"></div>';
      h += '<div class="f"><label class="lab" for="cbill">Địa chỉ hóa đơn</label><input class="in" id="cbill" data-f="addrBill" value="' + esc(f.addrBill) + '"></div>';
      h += '<div class="f"><label class="lab" for="cnote">Ghi chú nội bộ (không in trên bản gửi khách)</label><textarea class="in" id="cnote" data-f="note" rows="3">' + esc(f.note) + "</textarea></div>";
    }
    if (!p.id && !fromSale) h += '<button class="pick" data-a="custBulkFrom">' + tile("list", "#5856D6") + '<div class="grow"><div>Có sẵn danh sách?</div><div class="tiny muted">Dán từ Zalo, Excel: mỗi dòng “Tên, SĐT”</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    if (p.id) h += '<div class="tiny muted" style="padding:0 4px">Sửa hồ sơ không đổi thông tin liên hệ đã lưu trên các đơn cũ.</div>';
    var foot = p.id || fromSale ? '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveCust">Lưu</button>'
      : '<button class="btn ghost" data-a="saveCustNext">Lưu & thêm tiếp</button><button class="btn grow" data-a="saveCust">Lưu</button>';
    return layer(p.id ? "Sửa hồ sơ khách" : "Khách mới", "", h, foot);
  };
  A.custMoreF = function () { top().p.more = true; G.renderTop(false); };
  A.saveCustNext = function () { var t = top(); if (!t || t.name !== "custForm") return; t.p.next = true; A.saveCust(); };
  A.saveCust = function () {
    if (!top() || top().name !== "custForm") return;            // bấm 2 lần: trang đã đóng
    var t = top(), p = t.p, f = p.f, d = ensure();
    if (p.saving) return;
    var name = String(f.name || "").trim(); if (!name) return toast("Nhập tên khách");
    var code = String(f.code || "").trim().toUpperCase();
    if (code && d.custs.some(function (c) { return c.id !== p.id && String(c.code).toUpperCase() === code; })) return toast("Mã " + code + " đã dùng cho khách khác");
    var ph = String(f.phone || "").replace(/\D/g, "");
    var dup = d.custs.filter(function (c) { return c.id !== p.id && (norm(c.name) === norm(name) || (ph.length >= 8 && String(c.phone || "").replace(/\D/g, "") === ph)); });
    if (dup.length && !p.dupOk) {
      return sheet("Có khách giống", '<div class="small" style="line-height:1.5">Đã có: ' + dup.map(function (c) { return "<b>" + esc(c.code) + " · " + esc(c.name) + "</b>" + (c.phone ? " (" + esc(c.phone) + ")" : ""); }).join(", ") + ". App không tự gộp – nếu là người khác, vẫn tạo hồ sơ riêng.</div><div class=\"list\">" +
        '<button class="item" data-a="sheetFn" data-v="new"><div class="grow"><div class="t">Vẫn tạo hồ sơ riêng</div></div></button><button class="item" data-a="sheetFn" data-v="no"><div class="grow"><div class="t">Quay lại sửa</div></div></button></div>',
        { "new": function () { closeSheet(); p.dupOk = true; A.saveCust(); }, no: function () { closeSheet(); } });
    }
    var c = p.id ? cust(p.id) : null;
    if (!c) { c = { id: QG.uid("kh"), ts: Date.now() }; d.custs.push(c); }
    c.code = code || c.code || QB.nextCode(d, "kh", d.custs); c.name = name; c.phone = String(f.phone || "").trim();
    c.note = f.note || ""; c.addrShip = f.addrShip || ""; c.addrBill = f.addrBill || "";
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    if (p.next) {                                             // lưu & thêm tiếp: form trống, đếm số đã thêm
      var n = (p.added || 0) + 1;
      t.p = { f: { code: "", name: "", phone: "", note: "", addrShip: "", addrBill: "" }, added: n };
      G.renderTop(false); toast("Đã lưu " + c.code + " · " + c.name + " – đã thêm " + n + " khách");
      setTimeout(function () { var i = document.getElementById("cname"); if (i) i.focus(); }, 60);
      return;
    }
    pop();
    var u = top();
    if (u && (u.name === "orderForm" || u.name === "rcptForm")) { u.p.f.cust = c.id; u.p.f.mode = "cust"; G.renderTop(false); }
    else if (u && u.name === "order" && p.attachTo) { var o = QG.byId(d.orders, p.attachTo); attachConfirm(o, c); }
    toast("Đã lưu " + c.code + " · " + c.name);
  };
  A.custBulkFrom = function () { pop(); A.custBulk(); };
  A.custBulk = function () { push("custBulk", { f: { text: "" }, rows: null }); };
  /** Mỗi dòng: Tên, SĐT  (hoặc Tên - SĐT / Tên<Tab>SĐT / chỉ tên) */
  function parseBulk(text, d) {
    var seen = {};
    return String(text || "").split(/\r?\n/).map(function (ln) { return ln.trim(); }).filter(Boolean).map(function (ln) {
      var ph = (ln.match(/(\+?\d[\d .\-()]{7,}\d)/) || [""])[0];
      if (ph.replace(/\D/g, "").length < 9) ph = "";                     // ít hơn 9 số thì không phải SĐT – để nguyên trong tên
      var name = ln.replace(ph, "").replace(/[,;\t|]+/g, " ").replace(/\s+-\s*$|^\s*-\s+/g, "").replace(/\s+-\s+/g, " ").replace(/\s+/g, " ").trim();
      var digits = ph.replace(/\D/g, ""), k = norm(name), why = "";
      if (!name) why = "Thiếu tên";
      else {
        var ex = d.custs.filter(function (c) { return norm(c.name) === k || (digits.length >= 8 && String(c.phone || "").replace(/\D/g, "") === digits); })[0];
        if (ex) why = "Trùng " + ex.code + " · " + ex.name;
        else if (seen[k] || (digits && seen["#" + digits])) why = "Trùng dòng trên";
      }
      seen[k] = 1; if (digits) seen["#" + digits] = 1;
      return { name: name, phone: ph.trim(), why: why };
    });
  }
  PAGES.custBulk = function (p) {
    var d = ensure(), f = p.f, h = "";
    h += '<div class="info">Dán danh sách từ Zalo, Excel hay ghi chú – mỗi dòng một khách: <b>Tên, SĐT</b>. SĐT có thể bỏ trống. Mã KH tự cấp.</div>';
    h += '<div class="f"><label class="lab" for="bulk">Danh sách khách</label><textarea class="in" id="bulk" data-f="text" rows="7" placeholder="Chị Lan tạp hóa, 0909 123 456&#10;Anh Tuấn - 0912 345 678&#10;Cô Ba chợ Bến Thành">' + esc(f.text) + "</textarea></div>";
    h += '<button class="btn out" data-a="bulkCheck">Xem trước</button>';
    if (p.rows) {
      var okN = p.rows.filter(function (r) { return !r.why || (p.dupOk && r.why.indexOf("Trùng") === 0); }).length;
      h += '<div class="bulkpv"><div class="cap">Xem trước · ' + p.rows.length + " dòng</div><div class=\"list\">" + p.rows.map(function (r) {
        return '<div class="item">' + avatar({ id: r.name, name: r.name || "?" }) + '<div class="grow"><div class="t">' + esc(r.name || "—") + '</div><div class="s">' + esc(r.phone || "không có SĐT") + "</div>" + (r.why ? '<div class="s" style="color:var(--amb)">' + esc(r.why) + "</div>" : "") + "</div>" + (r.why && !(p.dupOk && r.why.indexOf("Trùng") === 0) ? '<span class="tiny muted">bỏ qua</span>' : ico("check", 18)) + "</div>"; }).join("") + "</div></div>";
      if (p.rows.some(function (r) { return r.why.indexOf("Trùng") === 0; })) h += '<button class="item" data-a="bulkDup"><div class="grow"><div class="t">Vẫn tạo các dòng trùng tên / SĐT</div><div class="s">Chỉ bật khi chắc là người khác nhau – app không tự gộp</div></div><span class="switch' + (p.dupOk ? " on" : "") + '"><i></i></span></button>';
      p.okN = okN;
    }
    return layer("Thêm nhiều khách", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="bulkSave"' + (p.rows && p.okN ? "" : " disabled") + ">" + (p.rows ? "Lưu " + (p.okN || 0) + " khách" : "Lưu") + "</button>");
  };
  A.bulkCheck = function () { var p = top().p; p.rows = parseBulk(p.f.text, ensure()); p.rowsText = p.f.text; if (!p.rows.length) toast("Chưa có dòng nào"); G.renderTop(false); };
  // sửa nội dung sau khi xem trước → khóa nút lưu, bắt xem trước lại (không vẽ lại để giữ con trỏ)
  document.addEventListener("input", function (ev) {
    if (!ev.target || ev.target.id !== "bulk") return;
    var t = top(); if (!t || t.name !== "custBulk" || !t.p.rows) return;
    var b = document.querySelector('.layer .foot [data-a="bulkSave"]');
    if (t.p.f.text !== t.p.rowsText) { if (b) { b.disabled = true; b.textContent = "Xem trước lại để lưu"; } var cap = document.querySelector(".layer .bulkpv"); if (cap) cap.style.opacity = ".35"; }
  });
  A.bulkDup = function () { var p = top().p; p.dupOk = !p.dupOk; G.renderTop(false); };
  A.bulkSave = function () {
    var t = top(); if (!t || t.name !== "custBulk" || t.p.saving) return;
    var p = t.p, d = ensure();
    if (!p.rows || p.rowsText !== p.f.text) { p.rows = null; G.renderTop(false); return toast("Danh sách đã sửa – bấm Xem trước lại"); }
    p.rows = parseBulk(p.f.text, d);                          // dữ liệu khách có thể vừa đổi
    var go = p.rows.filter(function (r) { return r.name && (!r.why || (p.dupOk && r.why.indexOf("Trùng") === 0)); });
    if (!go.length) return toast("Không có khách nào để lưu");
    var added = go.map(function (r) { var c = { id: QG.uid("kh"), ts: Date.now(), code: QB.nextCode(d, "kh", d.custs), name: r.name, phone: r.phone, note: "", addrShip: "", addrBill: "" }; d.custs.push(c); return c; });
    p.saving = true;
    if (!save()) { p.saving = false; d.custs.splice(d.custs.length - added.length, added.length); return; }
    pop(); toast("Đã thêm " + added.length + " khách (" + added[0].code + (added.length > 1 ? " – " + added[added.length - 1].code : "") + ")");
  };
  A.openCust = function (dd) { push("cust", { id: dd.v, tab: "ledger" }); };
  /** Sổ công nợ của 1 khách: mọi lần mua / trả / điều chỉnh theo ngày, kèm dư nợ sau mỗi dòng.
   *  Dư = (đã mua − giảm trừ) − (tiền đã trả) + (tiền đã hoàn lại) → dương: khách nợ; âm: khách đang trả trước. */
  function ledger(d, cid) {
    var ev = [];
    d.orders.forEach(function (o) {
      if (o.cust !== cid) return;
      ev.push({ d: o.date, ts: o.ts || 0, v: QB.gross(o), k: o.opening ? "open" : "sale", t: (o.opening ? "Nợ cũ nhập sổ " : "Mua ") + o.code, s: o.desc || ((o.items || []).map(function (l) { return l.name; }).join(", ")), a: "openOrder", id: o.id });
      (o.adjs || []).forEach(function (a) { ev.push({ d: a.date, ts: a.ts || 0, v: -r0(a.amt), k: "adj", t: ({ ret: "Trả hàng", disc: "Giảm giá", cancel: "Hủy đơn" }[a.kind] || "Điều chỉnh") + " " + o.code, s: a.note || "", a: "openOrder", id: o.id }); });
    });
    d.rcpts.forEach(function (r) {
      if (r.cust !== cid) return;
      var on = d.allocs.filter(function (a) { return a.rcpt === r.id && QB.allocLive(d, a); }).map(function (a) { return (QG.byId(d.orders, a.order) || {}).code; }).filter(Boolean);
      ev.push({ d: r.date, ts: r.ts || 0, v: -r0(r.amt), k: "pay", t: "Trả tiền " + r.code, s: (METHOD[r.method] || "") + (on.length ? " · cho " + on.join(", ") : " · chưa phân bổ"), a: "openRcpt", id: r.id });
      (r.adjs || []).forEach(function (j) { ev.push({ d: j.eff, ts: j.ts || 0, v: -r0(j.delta), k: "radj", t: "Điều chỉnh phiếu " + r.code, s: j.reason || "", a: "openRcpt", id: r.id }); });
      if (r.void) ev.push({ d: QB.voidEff(r), ts: r.void.ts || 0, v: QB.amtAt(r, QB.voidEff(r)), k: "void", t: "Hủy phiếu " + r.code, s: r.void.reason || "", a: "openRcpt", id: r.id });
    });
    d.rfOut.forEach(function (f) { if (f.cust === cid) ev.push({ d: f.date, ts: f.ts || 0, v: r0(f.amt), k: "refund", t: "Shop hoàn tiền cho khách", s: f.note || "" }); });
    ev.sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : a.ts - b.ts; });
    var run = 0; ev.forEach(function (e) { run += e.v; e.bal = run; });
    return ev;
  }
  PAGES.cust = function (p) {
    var d = ensure(), c = cust(p.id); if (!c) return layer("Không tìm thấy", "", '<div class="empty">Khách đã bị xóa</div>');
    var X = td(), x = custStats(d, X)[c.id], h = "";
    // thẻ tổng quan
    h += '<div class="card chero"><div class="row" style="gap:12px">' + avatar(c, true) + '<div class="grow" style="min-width:0"><div class="t" style="font-size:19px;font-weight:700">' + esc(c.name) + '</div><div class="tiny muted">' + esc(c.code) + (c.archived ? " · đã lưu trữ" : "") + "</div>" +
      (c.phone ? '<button class="link" data-a="custCall" style="padding:2px 0">' + ico("phone", 16) + " " + esc(c.phone) + "</button>" : '<button class="link" data-a="editCust" style="padding:2px 0">+ Thêm SĐT</button>') + "</div></div>";
    h += '<div class="chnum"><div class="big ' + (x.late ? "red" : x.owe ? "amb" : "ok") + '"><div class="k">' + (x.owe ? (x.credit ? "Nợ theo đơn" : "Còn nợ") : "Công nợ") + '</div><div class="v">' + (x.owe ? money(x.owe) : "Hết nợ") + "</div>" + (x.late ? '<div class="s">Quá hạn ' + money(x.late) + "</div>" : x.minDue && x.owe ? '<div class="s">Hạn gần nhất ' + dmy(x.minDue) + "</div>" : "") + "</div>" +
      '<div><div class="k">Đã mua</div><div class="v2">' + money(x.bought) + '</div><div class="s">' + x.n + " đơn</div></div><div><div class=\"k\">Đã trả</div><div class=\"v2\">" + money(x.paid) + '</div><div class="s">' + (x.bought ? Math.round(x.paid * 100 / x.bought) + "%" : "") + "</div></div></div>";
    if (x.bought) h += '<div class="dbar big"><i style="width:' + Math.max(0, Math.min(100, Math.round(x.paid * 100 / x.bought))) + '%"></i></div>';
    if (x.owe || x.credit) h += credit3(x.owe, x.credit, c.id);
    if (x.refund) h += '<div class="row" style="gap:8px;flex-wrap:wrap">' + (x.refund ? badge("red", "Cần hoàn " + vnd(x.refund)) : "") + "</div>";
    h += "</div>";
    var need = Math.max(0, x.owe - x.credit);            // số khách cần chuyển thêm
    // MỘT nút chính theo tình trạng: cần hoàn → Xử lý hoàn · có trả trước và còn nợ → Cấn · còn nợ → Nhận tiền · còn lại → Ghi bán
    var act = x.refund ? ["custRefundGo", "Xử lý hoàn " + vnd(x.refund), "cash", ' data-v="' + c.id + '"'] : x.credit && x.owe ? ["useCredit", "Cấn tiền trả trước vào đơn", "arrows", ' data-v="' + c.id + '"'] : x.owe ? ["newRcpt", "Nhận tiền", "cash", ' data-cust="' + c.id + '"'] : ["newOrder", "Ghi bán", "receipt", ' data-cust="' + c.id + '"'];
    var sec = [];
    if (act[0] !== "newOrder") sec.push('<button class="btn out" data-a="newOrder" data-cust="' + c.id + '">' + ico("receipt", 18) + "Ghi bán</button>");
    if (act[0] !== "newRcpt") sec.push('<button class="btn out" data-a="newRcpt" data-cust="' + c.id + '">' + ico("cash", 18) + (x.owe ? "Nhận tiền" : "Nhận trả trước") + "</button>");
    if (need > 0) sec.push('<button class="btn out" data-a="remind" data-v="' + c.id + '">' + ico("doc", 18) + "Nhắc nợ</button>");
    h += '<button class="btn act1" data-a="' + act[0] + '"' + act[3] + ">" + ico(act[2], 20) + act[1] + '</button><div class="qa' + sec.length + ' qas">' + sec.join("") + "</div>";
    var tab = p.tab || "ledger";
    h += '<div class="seg"><button class="' + (tab === "ledger" ? "on" : "") + '" data-a="custTab" data-v="ledger">Sổ nợ</button><button class="' + (tab === "orders" ? "on" : "") + '" data-a="custTab" data-v="orders">Đơn</button><button class="' + (tab === "pays" ? "on" : "") + '" data-a="custTab" data-v="pays">Thu</button><button class="' + (tab === "stmt" ? "on" : "") + '" data-a="custTab" data-v="stmt">Đối soát</button></div>';
    if (tab === "ledger") {
      var L = ledger(d, c.id);
      if (!L.length) h += '<div class="empty"><b>Chưa có giao dịch</b>Ghi bán cho khách này để bắt đầu theo dõi công nợ.</div><button class="dashed" data-a="newOpening" data-v="' + c.id + '">+ Nhập nợ cũ (trước khi dùng app)</button>';
      else {
        var last = L[L.length - 1].bal;
        var balT = function (v) { return v > 0 ? "còn nợ " + fmt(v) : v < 0 ? "dư " + fmt(-v) : "hết nợ"; };
        h += '<div class="lsum"><div><span>Dư hiện tại</span><b class="' + (last > 0 ? "amb" : "ok") + '">' + (last > 0 ? money(last) : last < 0 ? "Khách dư " + money(-last) : "Hết nợ") + "</b></div>" +
          (x.credit && x.owe ? '<div class="tiny muted">= nợ theo đơn ' + money(x.owe) + " − trả trước chưa cấn " + money(x.credit) + "</div>" : "") + '<div class="tiny muted">Mới nhất ở trên · cột phải: số tiền của dòng và dư sau dòng đó</div></div>';
        var R2 = L.slice().reverse(), day = "";
        h += '<div class="ledger2">' + R2.map(function (e) {
          var up = e.v > 0, ic = { sale: ["receipt", "#FF9500"], open: ["history", "#8E8E93"], adj: ["refund", "#AF52DE"], pay: ["cash", "#34C759"], void: ["x", "#FF3B30"], refund: ["refund", "#FF3B30"], radj: ["edit", "#5856D6"] }[e.k];
          var hd = e.d !== day ? (day ? "</div>" : "") + '<div class="lday">' + (e.d === td() ? "Hôm nay · " : "") + dmy(e.d) + '</div><div class="list">' : "";
          day = e.d;
          return hd + '<button class="item lrow"' + (e.a ? ' data-a="' + e.a + '" data-v="' + e.id + '"' : "") + ">" + tile(ic[0], ic[1]) + '<div class="lmid"><div class="t">' + esc(e.t) + '</div>' + (e.s ? '<div class="s">' + esc(shortTxt(e.s, 44)) + "</div>" : "") + '</div><div class="lr"><b class="' + (up ? "up" : "down") + '">' + (up ? "+" : "−") + fmt(Math.abs(e.v)) + '</b><span class="lb">' + balT(e.bal) + "</span></div></button>";
        }).join("") + "</div></div>";
      }
    } else if (tab === "orders") {
      var os = d.orders.filter(function (o) { return o.cust === c.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      h += os.length ? '<div class="list olist ledger2">' + os.map(function (o) { return '<div class="orow">' + custOrderRow(o) + '<button class="omore" data-a="orderMore" data-v="' + o.id + '" aria-label="Sửa, xóa, điều chỉnh ' + esc(o.code) + '">' + ico("dots", 20) + "</button></div>"; }).join("") + "</div>" : '<div class="empty">Chưa có đơn</div>';
      h += '<button class="dashed" data-a="newOpening" data-v="' + c.id + '">+ Nhập nợ cũ (trước khi dùng app)</button>';
    } else if (tab === "pays") {
      var rs = d.rcpts.filter(function (r) { return r.cust === c.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      h += rs.length ? '<div class="list">' + rs.map(rcptRow).join("") + "</div>" : '<div class="empty">Chưa có lần thanh toán</div>';
      if (x.credit > 0) h += '<div class="grid2"><button class="btn out" data-a="useCredit" data-v="' + c.id + '">Cấn trả trước vào đơn</button><button class="btn out" data-a="refundCredit" data-v="' + c.id + '">Hoàn tiền trả trước</button></div>';
    } else {
      var opts = need > 0 ? [["open", "Nhắc nợ gọn – toàn bộ đơn còn nợ", "Đòi " + money(need) + (x.credit ? " (đã trừ trả trước)" : "") + " · tính lại ngay lúc xuất · có QR"], ["sel", "Nhắc nợ – chọn đơn", "Chỉ các đơn anh chọn · tổng ghi rõ là đơn được chọn"]] : [];
      opts.push(["period", "Đối soát chi tiết theo kỳ", "Dư đầu + bán − giảm trừ − đã phân bổ = dư cuối · không gắn QR đòi tiền"]);
      if (!need) h += '<div class="info">' + (x.credit && x.owe ? "Khách đang có tiền trả trước đủ cấn hết nợ – cấn trước, không cần nhắc trả." : "Khách không còn nợ – chỉ xuất được bản đối soát, không có lời nhắc trả tiền.") + "</div>" +
        (x.credit && x.owe ? '<button class="btn" data-a="useCredit" data-v="' + c.id + '">Cấn tiền trả trước vào đơn</button>' : "");
      h += '<div class="list">' + opts.map(function (y) {
        return '<button class="item" data-a="newStmt" data-v="' + y[0] + '" data-cust="' + c.id + '">' + tile("doc", "#30B0C7") + '<div class="grow"><div class="t">' + y[1] + '</div><div class="s">' + y[2] + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>"; }).join("") + "</div>";
      var ss = d.stmts.filter(function (s2) { return s2.cust === c.id; }).sort(function (a, b) { return b.at - a.at; });
      if (ss.length) h += '<div class="cap">Bản đã phát hành (bất biến)</div><div class="list">' + ss.map(function (s2) { return '<button class="item" data-a="openStmt" data-v="' + s2.id + '">' + tile("doc", "#8E8E93") + '<div class="grow"><div class="t">' + esc(s2.code) + " · " + esc(s2.title) + '</div><div class="s">Phát hành ' + new Date(s2.at).toLocaleString("vi-VN") + " · " + money(s2.total) + " · " + (s2.sent ? "đã gửi " + dmy(s2.sent.date) : "chưa đánh dấu gửi") + "</div></div></button>"; }).join("") + "</div>";
    }
    return layer(c.name, c.code, h, '<button class="btn ghost bmore" data-a="custMore" aria-label="Khác"><span class="bm-ic">•••</span><span class="bm-tx">Khác…</span></button><button class="btn out grow" data-a="editCust">Sửa hồ sơ</button>');   // nút chính duy nhất nằm ở thân trang
  };
  /** Nhắc nợ: nếu khách còn tiền trả trước chưa cấn thì cho cấn trước, không đòi thêm */
  A.remind = function (dd) {
    var d = ensure(), id = dd.v || top().p.id, x = custStats(d)[id];
    if (!x.credit) return A.newStmt({ v: "open", cust: id });
    var net = x.owe - x.credit, hs = { cr: function () { closeSheet(); A.useCredit({ v: id }); }, go: function () { closeSheet(); A.newStmt({ v: "open", cust: id }); } };
    sheet("Khách còn tiền trả trước", credit3(x.owe, x.credit) + '<div class="list"><button class="item" data-a="sheetFn" data-v="cr"><div class="grow"><div class="t">Cấn tiền trả trước vào đơn (nên làm)</div><div class="s">Không tạo phiếu thu mới</div></div></button>' +
      (net > 0 ? '<button class="item" data-a="sheetFn" data-v="go"><div class="grow"><div class="t">Nhắc phần còn thiếu ' + money(net) + '</div><div class="s">QR chỉ đòi ' + money(net) + "</div></div></button>"
        : '<div class="tiny muted" style="padding:8px 4px">Sau khi cấn khách ' + (net < 0 ? "còn dư " + money(-net) : "hết nợ") + " – không cần nhắc nợ.</div>") + "</div>", hs);
  };
  A.custCall = function () { var c = cust(top().p.id); if (c && c.phone && window.Q && Q.dial) Q.dial(c.phone); };
  A.custTab = function (dd) { top().p.tab = dd.v; G.renderTop(false); };
  /** Cần hoàn: mở đơn thu dư đầu tiên của khách và đưa thẳng tới lựa chọn xử lý */
  A.custRefundGo = function (dd) {
    var d = ensure(), o = d.orders.filter(function (o) { return o.cust === dd.v && QB.paid(d, o) > QB.value(o); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
    if (!o) return toast("Không còn đơn thu dư");
    A.openOrder({ v: o.id }); A.overMenu();
  };
  A.custMore = function () {
    var d = ensure(), c = cust(top().p.id), has = d.orders.some(function (o) { return o.cust === c.id; }) || d.rcpts.some(function (r) { return r.cust === c.id; });
    var x = custStats(d)[c.id], bal = x.owe > 0 || x.credit > 0 || x.refund > 0;
    var why = [x.owe ? "còn nợ " + money(x.owe) : "", x.credit ? "dư trả trước " + money(x.credit) : "", x.refund ? "cần hoàn " + money(x.refund) : ""].filter(Boolean).join(", ");
    sheet(c.name, '<div class="list">' + (has ? (bal && !c.archived ? '<div class="item"><div class="grow"><div class="t muted">Lưu trữ / ẩn khách</div><div class="s">Chưa lưu trữ được: khách ' + esc(why) + ". Xử lý hết số dư trước.</div></div></div>"
      : '<button class="item" data-a="sheetFn" data-v="arch"><div class="grow"><div class="t">' + (c.archived ? "Bỏ lưu trữ" : "Lưu trữ / ẩn khách") + '</div><div class="s">Có giao dịch nên không xóa – giữ toàn bộ đơn và phiếu thu</div></div></button>')
      : '<button class="item" data-a="sheetFn" data-v="del"><div class="grow"><div class="t">Xóa khách</div><div class="s">Chưa có giao dịch nào</div></div></button>') +
      (has ? (function () { var w = QB.custPurgeWhy(d, c.id), no = d.orders.filter(function (o) { return o.cust === c.id; }).length, nr = d.rcpts.filter(function (r) { return r.cust === c.id; }).length;
        return w.length ? '<div class="item"><div class="grow"><div class="t muted">Xóa hẳn khách và dữ liệu</div><div class="s">Không được: ' + esc(w[0]) + ". Dùng Lưu trữ.</div></div></div>"
          : '<button class="item" data-a="sheetFn" data-v="purge"><div class="grow"><div class="t" style="color:var(--red)">Xóa hẳn khách cùng ' + no + " đơn, " + nr + ' phiếu thu</div><div class="s">Dùng khi nhập nhầm / nhập thử – mọi dữ liệu đều trong tháng này</div></div></button>'; })() : "") + "</div>", {
      purge: function () { closeSheet(); G.confirmBox("Xóa hẳn " + c.code + " · " + c.name + " cùng toàn bộ đơn, phiếu thu, bản nhắc nợ? Doanh thu và tiền thu tháng này giảm tương ứng.", "Xóa hẳn", function () {
        var before = G.lastGood(), r = QB.purgeCust(d, c.id); if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
        if (!save()) return; closeSheet(); pop(); var after = G.lastGood();
        G.snack("Đã xóa " + c.name + " · " + r.n + " đơn, " + r.m + " phiếu", [["Hoàn tác", function () { G.undoTo(before, after, [], "Đã khôi phục " + c.name); }]]);
      }, true); },
      arch: function () { if (!c.archived && bal) { closeSheet(); return toast("Khách " + why + " – chưa lưu trữ được"); } c.archived = !c.archived; if (!save()) return; closeSheet(); G.renderTop(false); },
      del: function () { closeSheet(); G.confirmBox("Xóa khách " + c.name + "?", "Xóa", function () { d.custs = d.custs.filter(function (x) { return x !== c; }); if (!save()) return; closeSheet(); pop(); }, true); }
    });
  };

  /* ======================= Ghi bán (đơn) ======================= */
  A.newOrder = function (dd) {
    var d = ensure(), c = dd && dd.cust ? dd.cust : "";
    push("orderForm", { f: { mode: c ? "cust" : "", cust: c, walkName: "", walkPhone: "", recv: "", addr: "", date: td(), total: 0, got: 0, method: "bank", acct: (defAcct() || {}).id || "", due: "", desc: "", more: false,
      items: [], disc: 0, ship: 0, invNo: "", deliv: "none", warranty: "", note: "", files: [], useCredit: false }, idem: idem() });
  };
  A.newOpening = function (dd) { push("orderForm", { opening: true, f: { mode: "cust", cust: dd.v, date: td(), total: 0, got: 0, due: "", desc: "Nợ đầu kỳ", items: [], files: [], openKind: "sum" }, idem: idem() }); };
  PAGES.orderForm = function (p) {
    var d = ensure(), f = p.f, h = "", c = f.cust ? cust(f.cust) : null;
    if (p.opening) h += '<div class="info">Nợ đầu kỳ: khoản khách đã nợ trước khi dùng app. Không tính doanh thu, không tạo tiền nhận. Nhập <b>một dòng tổng</b> hoặc <b>từng đơn cũ</b> – không cả hai.</div>';
    if (p.id) h += '<div class="info">Đang sửa đơn đã lưu. Tiền đã thu của đơn giữ nguyên (sửa ở phiếu thu). Lịch sử đơn ghi lại thay đổi.</div>';
    var oAdj = p.id ? QG.byId(d.orders, p.id) : null;
    if (oAdj && (oAdj.adjs || []).length) h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">Đơn đã có ' + ((oAdj.adjs || []).some(function (a) { return (a.lines || []).length; }) ? "phiếu trả hàng" : "giảm giá / hủy") + ": chỉ sửa được ghi chú, hạn trả, số hóa đơn, bảo hành, ảnh. Mã hàng, số lượng, giá, ngày bán bị khóa để giữ đúng lịch sử trả và tồn kho." +
      '<button class="btn sm out" data-a="orderAdjFromForm">Ghi điều chỉnh thay vì sửa…</button></div>';
    if (!p.opening && !p.id) {
      h += '<div class="f"><div class="lab">Khách</div><div class="chips">' + [["cust", "Chọn khách trong sổ"], ["new", "Tạo khách mới"], ["walk", "Khách lẻ"]].map(function (x) { return '<button class="chip' + ((f.mode || "") === x[0] && (x[0] !== "new") ? " sel" : "") + '" data-a="oMode" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div></div>";
    }
    if (f.mode === "cust" && p.id) h += '<div class="pick">' + tile("member", "#0A84FF") + '<div class="grow"><div>' + (c ? esc(c.code + " · " + c.name) : "Khách lẻ") + '</div><div class="tiny muted">Khách của đơn không đổi khi sửa</div></div></div>';
    else if (f.mode === "cust") h += '<button class="pick" data-a="pickCust">' + tile("member", "#0A84FF") + '<div class="grow"><div>' + (c ? esc(c.code + " · " + c.name) : "Chọn khách") + '</div><div class="tiny muted">' + (c ? esc(c.phone || "") + (QB.credit(d, c.id) ? " · trả trước " + money(QB.credit(d, c.id)) : "") : "Tìm theo mã, tên, SĐT") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    if (f.mode === "walk") h += '<div class="grid2"><div class="f"><label class="lab" for="wn">Tên (không bắt buộc)</label><input class="in" id="wn" data-f="walkName" value="' + esc(f.walkName) + '"></div><div class="f"><label class="lab" for="wp">SĐT (không bắt buộc)</label><input class="in" id="wp" inputmode="tel" data-f="walkPhone" value="' + esc(f.walkPhone) + '"></div></div><div class="tiny muted" style="padding:0 4px">Khách lẻ không tự thêm vào danh bạ. Bán chịu thì cần chọn / tạo hồ sơ khách.</div>';
    var tot = orderGrossF(f), got = r0(f.got), left = tot - got;
    h += '<div class="money"><label class="lab" for="amt">' + (p.opening ? "Số tiền khách còn nợ" : "Tổng tiền") + (f.items.length ? " (tính theo dòng hàng)" : "") + '</label><div class="row"><input id="amt" inputmode="numeric" data-money="total" value="' + (tot ? fmt(tot) : "") + '" placeholder="0"' + (f.items.length ? " readonly" : "") + '><b class="muted" style="font-size:22px">đ</b></div></div>';
    if (!p.opening && !p.id) {
      h += '<div class="grid2"><div class="f"><label class="lab" for="ogot">Đã nhận lúc bán</label><input class="in" id="ogot" inputmode="numeric" data-money="got" value="' + (f.got ? fmt(f.got) : "") + '" placeholder="0"></div><div class="f"><div class="lab">Còn lại</div><div class="in" style="background:none;font-weight:700;' + (left < 0 ? "color:var(--red)" : "") + '">' + money(left) + "</div></div></div>";
      if (got > 0) h += '<div class="chips">' + Object.keys(METHOD).map(function (k) { return '<button class="chip' + (f.method === k ? " sel" : "") + '" data-a="fset" data-k="method" data-v="' + k + '">' + METHOD[k] + "</button>"; }).join("") + "</div>";
      if (c && QB.credit(d, c.id) > 0 && left > 0) h += '<button class="item" data-a="oCredit"><div class="grow"><div class="t">Dùng tiền trả trước của khách</div><div class="s">Còn ' + money(QB.credit(d, c.id)) + " – cấn vào đơn này, không tạo phiếu thu mới</div></div><span class=\"switch" + (f.useCredit ? " on" : "") + '"><i></i></span></button>';
    }
    h += '<div class="grid2"><div class="f"><label class="lab" for="odate">' + (p.opening ? "Tính đến ngày" : "Ngày bán") + '</label><input class="in" type="date" id="odate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="odue">Hạn trả (không bắt buộc)</label><input class="in" type="date" id="odue" data-f="due" data-r="1" value="' + esc(f.due) + '"></div></div>';
    h += '<div class="f"><label class="lab" for="odesc">Nội dung ngắn</label><input class="in" id="odesc" data-f="desc" value="' + esc(f.desc) + '" placeholder="Ví dụ: 2 bộ ấm chén"></div>';
    if (!p.opening) {
      h += '<button class="pick" data-a="oMore">' + tile("list", "#8E8E93") + '<div class="grow"><div>Chi tiết đơn</div><div class="tiny muted">Mã đơn, món hàng, giảm giá, phí giao, số hóa đơn, giao nhận, bảo hành, ảnh/chứng từ</div></div><span class="chev" style="transform:rotate(' + (f.more ? "-90" : "90") + 'deg)">' + ico("chev", 18) + "</span></button>";
      if (f.more) h += orderDetailFields(f, d);
    }
    if (left > 0 && f.mode !== "cust" && !p.opening) h += '<div class="mhint warnh">Bán chịu ' + money(left) + " – cần chọn hoặc tạo hồ sơ khách để gắn đúng công nợ.</div>";
    if (left < 0) h += '<div class="mhint bad">Đã nhận lớn hơn tổng tiền – phần dư ghi qua “Nhận tiền khách” (tiền trả trước).</div>';
    if (p.id) return layer("Sửa " + (QG.byId(d.orders, p.id) || {}).code, c ? c.code + " · " + c.name : "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveOrder">Lưu thay đổi</button>');
    return layer(p.opening ? "Nợ đầu kỳ" : "Ghi bán", c ? c.code + " · " + c.name : "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveOrder">Lưu đơn</button>');
  };
  function orderGrossF(f) { return QB.gross({ items: (f.items || []).filter(function (l) { return l.name || l.item; }), total: f.total, disc: f.disc, ship: f.ship }); }
  function orderDetailFields(f, d) {
    var h = '<div class="card" style="display:flex;flex-direction:column;gap:10px">';
    h += '<div class="grid2"><div class="f"><label class="lab" for="ocode">Mã đơn (để trống = tự cấp)</label><input class="in" id="ocode" data-f="code" value="' + esc(f.code || "") + '"></div><div class="f"><label class="lab" for="oinv">Số hóa đơn tham chiếu</label><input class="in" id="oinv" data-f="invNo" value="' + esc(f.invNo || "") + '"></div></div>';
    h += '<div class="lab">Món hàng (không bắt buộc – có món thì tổng tính theo món)</div>';
    (f.items || []).forEach(function (l, i) {
      var it = l.item ? QG.byId(d.items, l.item) : null;
      h += '<div class="oline"><button class="chip" data-a="oItem" data-v="' + i + '">' + esc(it ? it.name : l.name || "Chọn / gõ tên") + '</button><input class="in" inputmode="decimal" data-oli="' + i + '" data-k="qty" value="' + esc(l.qty) + '" aria-label="Số lượng"><input class="in" inputmode="numeric" data-oli="' + i + '" data-k="price" value="' + (l.price ? fmt(l.price) : "") + '" placeholder="Đơn giá" aria-label="Đơn giá"><button class="round" data-a="oLineRm" data-v="' + i + '" aria-label="Bỏ dòng">' + ico("x", 16) + "</button></div>";
    });
    h += '<button class="link" data-a="oLineAdd" style="align-self:flex-start">+ Thêm món</button>';
    h += '<div class="grid2"><div class="f"><label class="lab" for="odisc">Giảm giá</label><input class="in" id="odisc" inputmode="numeric" data-money="disc" value="' + (f.disc ? fmt(f.disc) : "") + '"></div><div class="f"><label class="lab" for="oship">Phí giao tính cho khách</label><input class="in" id="oship" inputmode="numeric" data-money="ship" value="' + (f.ship ? fmt(f.ship) : "") + '"></div></div>';
    h += '<div class="grid2"><div class="f"><label class="lab" for="orecv">Người nhận</label><input class="in" id="orecv" data-f="recv" value="' + esc(f.recv || "") + '"></div><div class="f"><label class="lab" for="oaddr">Địa chỉ giao</label><input class="in" id="oaddr" data-f="addr" value="' + esc(f.addr || "") + '"></div></div>';
    h += '<div class="f"><div class="lab">Giao hàng (độc lập với trả tiền)</div><div class="chips">' + Object.keys(DELIV).map(function (k) { return '<button class="chip' + (f.deliv === k ? " sel" : "") + '" data-a="fset" data-k="deliv" data-v="' + k + '">' + DELIV[k] + "</button>"; }).join("") + "</div></div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="owar">Bảo hành</label><input class="in" id="owar" data-f="warranty" value="' + esc(f.warranty || "") + '" placeholder="12 tháng"></div><div class="f"><label class="lab" for="onote">Ghi chú nội bộ</label><input class="in" id="onote" data-f="note" value="' + esc(f.note || "") + '"></div></div>';
    h += filesField(f) + "</div>";
    return h;
  }
  function filesField(f) {
    return '<div class="f"><div class="lab">Ảnh hàng / hóa đơn / chứng từ (không bắt buộc)</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return G.thumb(x, i, "fileRm"); }).join("") + '<button class="thumb" data-a="addFile" data-v="biz" aria-label="Thêm ảnh hoặc PDF">' + ico("camera", 24) + "</button></div>" +
      ((f.files || []).length ? '<div class="list">' + f.files.map(function (x, i) { return '<button class="item" data-a="fileMeta" data-v="' + i + '"><div class="grow"><div class="t">' + esc(x.title || x.name || "Tệp " + (i + 1)) + '</div><div class="s">' + esc(FKIND[x.kind || "other"]) + (x.note ? " · " + esc(x.note) : "") + '</div></div><span class="tiny muted">Phân loại / đổi tên</span></button>'; }).join("") + "</div>" : "") +
      '<div class="tiny muted">Hóa đơn ở đây là tệp tham khảo, không phải hóa đơn điện tử. Ảnh chuyển khoản không tự đánh dấu đã nhận tiền.</div></div>';
  }
  A.fileMeta = function (dd) {
    var f = top().p.f, x = f.files[+dd.v]; if (!x) return;
    var hs = {}, h = '<div class="chips">' + Object.keys(FKIND).map(function (k) { hs[k] = function () { x.kind = k; closeSheet(); G.renderTop(false); }; return '<button class="chip' + ((x.kind || "other") === k ? " sel" : "") + '" data-a="sheetFn" data-v="' + k + '">' + FKIND[k] + "</button>"; }).join("") + "</div>" +
      '<div class="list"><button class="item" data-a="sheetFn" data-v="ren"><div class="grow t">Đổi tên</div></button><button class="item" data-a="sheetFn" data-v="note"><div class="grow t">Ghi chú ngắn</div></button><button class="item" data-a="sheetFn" data-v="view"><div class="grow t">Xem / phóng to</div></button></div>';
    hs.ren = function () { closeSheet(); G.promptBox("Đổi tên tệp", "Tên", x.title || x.name || "", function (v) { x.title = String(v || "").trim(); G.renderTop(false); }); };
    hs.note = function () { closeSheet(); G.promptBox("Ghi chú tệp", "Ghi chú", x.note || "", function (v) { x.note = String(v || "").trim(); G.renderTop(false); }); };
    hs.view = function () { closeSheet(); if (/^image/.test(x.mime)) A.viewImg({ v: x.file }); else A.openFile({ v: x.file, m: x.mime }); };
    sheet("Tệp đính kèm", h, hs);
  };
  A.oMode = function (dd) { var f = top().p.f; if (dd.v === "new") return A.newCust({}); f.mode = dd.v; if (dd.v === "walk") { f.cust = ""; f.useCredit = false; } G.renderTop(false); if (dd.v === "cust" && !f.cust) A.pickCust(); };
  A.oMore = function () { var f = top().p.f; f.more = !f.more; G.renderTop(false); };
  A.oCredit = function () { var f = top().p.f; f.useCredit = !f.useCredit; G.renderTop(false); };
  A.oLineAdd = function () { var f = top().p.f; f.items.push({ name: "", qty: 1, price: 0, item: "" }); if (!f.total || f.items.length === 1) f.total = 0; G.renderTop(false); };
  A.oLineRm = function (dd) { var f = top().p.f; f.items.splice(+dd.v, 1); G.renderTop(false); };
  A.oItem = function (dd) {
    var d = ensure(), f = top().p.f, l = f.items[+dd.v], hs = {};
    var h = (d.biz.inv && d.items.length ? '<div class="list">' + d.items.filter(function (x) { return !x.archived; }).map(function (x) { hs[x.id] = function () { closeSheet(); l.item = x.id; l.name = x.name; if (!l.price && x.price) l.price = x.price; G.renderTop(false); }; return '<button class="item" data-a="sheetFn" data-v="' + x.id + '"><div class="grow"><div class="t">' + esc(x.code + " · " + x.name) + '</div><div class="s">Tồn ' + QB.stock(d, x.id) + " " + esc(x.unit || "") + "</div></div></button>"; }).join("") + "</div>" : "") +
      '<button class="btn out" data-a="sheetFn" data-v="free">Gõ tên món (không trừ kho)</button>';
    hs.free = function () { closeSheet(); G.promptBox("Tên món", "Tên", l.name, function (v) { l.name = String(v || "").trim(); l.item = ""; G.renderTop(false); }); };
    sheet("Món hàng", h, hs);
  };
  document.addEventListener("change", function (ev) {
    var i = ev.target.getAttribute && ev.target.getAttribute("data-oli"); if (i == null) return;
    var t = top(); if (!t || t.name !== "orderForm") return;
    var l = t.p.f.items[+i], k = ev.target.getAttribute("data-k"), v = ev.target.value;
    if (k === "price") { var r = QG.parseAmount(v); if (!r.ok) return toast(r.msg); l.price = r.v; } else l.qty = +String(v).replace(",", ".") || 0;
    setTimeout(function () { G.renderTop(false); }, 0);
  });
  // tổng / đã nhận đổi → vẽ lại "còn lại"
  document.addEventListener("change", function (ev) {
    var k = ev.target.getAttribute && ev.target.getAttribute("data-money"), t = top();
    if (!k || !t || (t.name !== "orderForm" && t.name !== "rcptForm" && t.name !== "realloc" && t.name !== "stmtForm" && t.name !== "rcptEdit")) return;
    setTimeout(function () { if (top() === t) G.renderTop(false); }, 0);
  });
  A.pickCust = function () {
    var d = ensure(), t = top(), f = t.p.f, hs = {}, st = custStats(d);
    var list = d.custs.filter(function (c) { return !c.archived; }).sort(function (a, b) { return (st[b.id].last || "") < (st[a.id].last || "") ? -1 : (st[b.id].last || "") > (st[a.id].last || "") ? 1 : (norm(a.name) < norm(b.name) ? -1 : 1); });
    var h = '<input class="in" id="cq" type="search" placeholder="Gõ tên, SĐT hoặc mã KH" oninput="window.__cqf(this)">' +
      '<button class="item" data-a="sheetFn" data-v="new" id="cqNew">' + tile("plus", "#0A84FF") + '<div class="grow"><div class="t" id="cqNewT">Tạo khách mới</div><div class="s">Lưu xong quay lại đơn này</div></div></button>' +
      '<div class="list">' + list.map(function (c) {
        hs[c.id] = function () { closeSheet(); f.cust = c.id; f.mode = "cust"; G.renderTop(false); };
        var x = st[c.id];
        return '<button class="item" data-a="sheetFn" data-v="' + c.id + '" data-cs="' + esc(norm(c.code + " " + c.name) + " " + (c.phone || "").replace(/\D/g, "")) + '">' + avatar(c) + '<div class="grow"><div class="t">' + esc(c.name) + '</div><div class="s">' + esc([c.code, c.phone].filter(Boolean).join(" · ")) + "</div></div>" + (x.owe ? '<b class="cn ' + (x.late ? "red" : "amb") + '" style="font-size:14px">nợ ' + vnd(x.owe) + "</b>" : "") + "</button>"; }).join("") + "</div>";
    hs["new"] = function () {
      var q = String((document.getElementById("cq") || {}).value || "").trim(), dig = q.replace(/\D/g, ""), isPh = dig.length >= 6 && dig.length >= q.replace(/[\s.+-]/g, "").length;
      closeSheet(); A.newCust({ name: isPh ? "" : q, phone: isPh ? q : "" });
    };
    sheet("Chọn khách", h, hs);
    setTimeout(function () { var i = document.getElementById("cq"); if (i) i.focus(); }, 80);
  };
  window.__cqf = function (i) {
    var q = i.value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim(), dig = q.replace(/\D/g, ""), n = 0;
    document.querySelectorAll("#sheet [data-cs]").forEach(function (b) { var hit = !q || b.getAttribute("data-cs").indexOf(q) >= 0 || (dig.length >= 3 && b.getAttribute("data-cs").indexOf(dig) >= 0); b.style.display = hit ? "" : "none"; if (hit) n++; });
    var t = document.getElementById("cqNewT"); if (t) t.textContent = i.value.trim() ? "Tạo khách “" + i.value.trim() + "”" : "Tạo khách mới";
  };
  A.saveOrder = function () {
    if (!top() || top().name !== "orderForm") return;            // bấm 2 lần: trang đã đóng
    var t = top(), p = t.p, f = p.f, d = ensure();
    if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg);
    if (p.id) {                                                   // sửa đơn đã lưu
      var oe = QG.byId(d.orders, p.id); if (!oe) { return toast("Đơn gốc đã bị xóa – nháp vẫn giữ, không lưu được"); }
      var cw = conflictWhy(p, oe);                                    // kiểm xung đột NGAY khi Lưu, trước khi sửa đơn
      if (cw) return sheet("Không lưu đè đơn " + oe.code, '<div class="mhint warnh" style="line-height:1.5">' + esc(cw) + " Phần anh đang nhập vẫn giữ nguyên.</div>" + QBIZ.draftCompare("orderForm", p) +
        '<div class="list"><button class="item" data-a="sheetFn" data-v="cur"><div class="grow"><div class="t">Mở đơn hiện tại</div><div class="s">Xem số mới nhất rồi sửa lại phần cần</div></div></button><button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Đóng, tiếp tục xem form</div></div></button></div>',
        { cur: function () { closeSheet(); A.openOrder({ v: oe.id }); }, keep: function () { closeSheet(); } });
      var its = (f.items || []).filter(function (l) { return l.name || l.item; }).map(function (l) { return { item: l.item || "", name: l.name, qty: +l.qty || 0, price: r0(l.price) }; });
      var before0 = G.lastGood();
      var re = QB.editOrder(d, oe, { date: f.date, total: f.total, items: its, disc: f.disc, ship: f.ship, desc: f.desc, due: f.due, invNo: f.invNo, note: f.note, warranty: f.warranty, files: f.files });
      if (!re.ok) return re.lock === "adj" ? lockSheet(oe, [re.errs[0]], "sửa") : toast(re.errs[0]);
      p.saving = true;
      if (!save()) { p.saving = false; return; }
      pop(); G.schedule();
      var after0 = G.lastGood();
      return G.snack("Đã lưu " + oe.code + " · " + money(QB.value(oe)) + (QB.bal(d, oe) > 0 ? " · còn nợ " + money(QB.bal(d, oe)) : " · đã đủ"), [["Hoàn tác", function () { G.undoTo(before0, after0, [], "Đã hoàn tác sửa " + oe.code); }]]);
    }
    var items = (f.items || []).filter(function (l) { return l.name || l.item; });
    var tot = orderGrossF(f), got = p.opening ? 0 : r0(f.got);
    if (!(tot > 0)) return toast("Nhập tổng tiền");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "") || f.date > td()) return toast("Ngày bán không hợp lệ hoặc chưa tới");
    if (f.due && f.due < f.date) return toast("Hạn trả trước ngày bán");
    if (got > tot) return toast("Đã nhận lớn hơn tổng tiền");
    var cr = !p.opening && f.useCredit && f.cust ? Math.min(QB.credit(d, f.cust, f.date), tot - got) : 0;
    if (tot - got - cr > 0 && !f.cust) return toast("Bán chịu: chọn hoặc tạo hồ sơ khách để gắn công nợ");
    if (got > 0 && !f.cust && got < tot) return toast("Khách lẻ phải trả đủ");
    if (p.opening) {
      var ex = d.orders.filter(function (o) { return o.cust === f.cust && o.opening && !QB.cancelled(o); });   // đơn nợ cũ đã hủy không chặn nhập lại
      var kind = f.openKind || "sum";
      if (ex.some(function (o) { return (o.openKind || "sum") !== kind; })) return toast("Khách đã có nợ đầu kỳ kiểu khác – không nhập cả dòng tổng và từng đơn");
      if (kind === "sum" && ex.length) return toast("Khách đã có dòng tổng nợ đầu kỳ " + ex[0].code + " – sửa dòng đó");
    }
    var code = String(f.code || "").trim().toUpperCase();
    if (code && d.orders.some(function (o) { return String(o.code).toUpperCase() === code; })) return toast("Mã đơn " + code + " đã có");
    if (p.idem && d.orders.some(function (o) { return o.idem === p.idem; })) { pop(); return toast("Đơn đã lưu"); }
    var c = f.cust ? cust(f.cust) : null;
    var o = { id: QG.uid("dh"), code: code || QB.nextCode(d, "dh", d.orders), cust: f.cust || "", date: f.date, total: items.length ? 0 : r0(f.total), items: items.map(function (l) { return { item: l.item || "", name: l.name, qty: +l.qty || 0, price: r0(l.price) }; }),
      disc: r0(f.disc), ship: r0(f.ship), desc: String(f.desc || "").trim(), invNo: String(f.invNo || "").trim(), due: f.due || "", deliv: { st: f.deliv || "none", date: f.deliv && f.deliv !== "none" ? td() : "" }, warranty: f.warranty || "", note: f.note || "",
      files: (f.files || []).slice(), ts: Date.now(), idem: p.idem || "", log: [{ ts: Date.now(), date: f.date, kind: "new", text: p.opening ? "Nhập nợ đầu kỳ" : "Tạo đơn" }] };
    if (p.opening) { o.opening = true; o.openKind = f.openKind || "sum"; }
    // thông tin liên hệ TẠI LÚC BÁN – sửa hồ sơ sau này không ghi đè
    if (c) o.contact = { name: c.name, phone: c.phone || "", addr: f.addr || c.addrShip || "" };
    else o.walk = { name: String(f.walkName || "").trim(), phone: String(f.walkPhone || "").trim(), recv: f.recv || "", addr: f.addr || "" };
    if (f.recv) o.recv = f.recv;
    d.orders.push(o);
    var before = G.lastGood();
    if (got > 0) {
      var res = QB.addRcpt(d, { cust: o.cust, date: o.date, amt: got, method: f.method, acct: f.acct, lines: [{ order: o.id, amt: got }], idem: p.idem + "r" });
      if (!res.ok) { d.orders.pop(); return toast(res.errs[0]); }
    }
    if (cr > 0) { var rc = QB.applyCredit(d, o.cust, [{ order: o.id, amt: cr }], o.date); if (!rc.ok) { d.orders.pop(); return toast(rc.errs[0]); } }
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    pop(); G.schedule();
    var after = G.lastGood(), b = QB.bal(d, o);
    G.snack("Đã ghi " + o.code + " · " + money(QB.value(o)) + (got ? " · nhận " + money(got) : "") + (cr ? " · cấn trả trước " + money(cr) : "") + (b > 0 ? " · còn nợ " + money(b) : " · đã đủ"),
      [["Xem", function () { A.openOrder({ v: o.id }); }], ["Hoàn tác", function () { G.undoTo(before, after, (o.files || []).map(function (x) { return x.file; }), "Đã hoàn tác đơn " + o.code); }]]);
  };

  /* ---- chi tiết đơn ---- */
  A.openOrder = function (dd) { push("order", { id: dd.v }); };
  PAGES.order = function (p) {
    var d = ensure(), o = QG.byId(d.orders, p.id); if (!o) return layer("Không tìm thấy", "", '<div class="empty">Đơn đã bị xóa</div>');
    var ms = QB.moneyStatus(d, o), ds = QB.dueStatus(d, o), v = QB.value(o), pd = QB.paid(d, o), b = v - pd, h = "";
    h += '<div class="row" style="gap:6px;flex-wrap:wrap">' + st2badge(ms) + (ds ? dueBadge(ds) : "") + (o.opening ? badge("gray", "Nợ đầu kỳ") : "") + (o.deliv && o.deliv.st !== "none" ? badge("gray", "Giao: " + DELIV[o.deliv.st]) : "") + "</div>";
    // 3 số cần biết: Giá trị sau điều chỉnh / Đã thu / Còn phải thu (thu dư thì ghi "Thu dư X đ · Chưa hoàn", không ghi nợ âm)
    h += '<div class="card ar3wrap"><div class="ar3">' + [["Giá trị sau điều chỉnh", money(v), ""], ["Đã thu", money(pd), ""],
      b < 0 ? ["Thu dư chưa xử lý", money(-b), "red"] : b === 0 && v > 0 ? ["Còn phải thu", "Đã thanh toán đủ", "ok"] : ["Còn phải thu", money(b), b > 0 && ds && ds.k === "late" ? "red" : ""]].map(function (x) {
      return '<div><div class="tiny muted">' + x[0] + '</div><div class="bv ' + x[2] + '">' + x[1] + "</div></div>"; }).join("") + '</div></div><div class="tiny muted" style="padding:0 4px;margin-top:-6px">Hạn trả: ' + (o.due ? dmy(o.due) : "chưa hẹn") + "</div>";
    var dlk = QB.delLock(d, o);
    if ((o.adjs || []).length && dlk.length) h += '<div class="mhint" style="display:flex;flex-direction:column;gap:6px;align-items:flex-start">' + esc(dlk[dlk.length - 1].charAt(0).toUpperCase() + dlk[dlk.length - 1].slice(1)) + ". Không thể xóa hẳn – sửa sai bằng Điều chỉnh (giữ lịch sử).</div>";
    QB.pendingReturns(o).forEach(function (a) {
      h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">Hàng khách trả ngày ' + dmy(a.date) + " chưa về kho: " + a.lines.filter(function (l) { return l.recvDate === null; }).map(function (l) { var x = QG.byId(d.items, l.item); return (x ? x.name : "món") + " × " + l.qty; }).join(", ") +
        '<button class="btn sm" data-a="recvRet" data-v="' + a.id + '">Hàng trả đã về</button></div>';
    });
    if (b < 0) h += '<div class="mhint bad" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">Đơn thu dư ' + money(-b) + ' sau điều chỉnh. Chỉ ghi tiền ra khi thực sự hoàn.<div class="row" style="gap:8px">' + (o.cust ? '<button class="btn sm" data-a="overRes" data-v="credit">Chuyển thành trả trước</button>' : "") + '<button class="btn sm ghost" data-a="overRes" data-v="refund">Đã hoàn tiền</button></div></div>';
    var c = o.cust ? cust(o.cust) : null, ct = o.contact || o.walk || {};
    h += '<div class="card kv">' + [["Khách", c ? c.code + " · " + c.name : "Khách lẻ" + (ct.name ? " · " + ct.name : "")], ["Liên hệ lúc bán", [ct.name, ct.phone, ct.addr].filter(Boolean).join(" · ")], ["Ngày bán", dmy(o.date)], ["Nội dung", o.desc], ["Số hóa đơn", o.invNo], ["Bảo hành", o.warranty], ["Ghi chú nội bộ", o.note]].filter(function (x) { return x[1]; }).map(function (x) { return '<div class="row between"><span class="muted">' + x[0] + "</span><span>" + esc(x[1]) + "</span></div>"; }).join("") + "</div>";
    if ((o.items || []).length) h += '<div class="card kv">' + o.items.map(function (l) { return '<div class="row between"><span>' + esc(l.name) + " × " + l.qty + "</span><span>" + money(r0(l.qty * l.price)) + "</span></div>"; }).join("") + (o.disc ? '<div class="row between"><span class="muted">Giảm giá</span><span>−' + money(o.disc) + "</span></div>" : "") + (o.ship ? '<div class="row between"><span class="muted">Phí giao</span><span>' + money(o.ship) + "</span></div>" : "") + "</div>";
    // dòng thời gian: tạo, giao, từng lần trả, điều chỉnh, chứng từ
    var tl = (o.log || []).map(function (x) { return { d: x.date || QG.ymd(new Date(x.ts)), ts: x.ts, t: x.text }; });
    d.allocs.filter(function (a) { return a.order === o.id; }).forEach(function (a) { var r = QG.byId(d.rcpts, a.rcpt); if (!r) return; tl.push({ d: a.eff, ts: a.ts, t: (QB.allocLive(d, a) ? "Nhận " : "(đã thay) ") + money(a.amt) + " · phiếu " + r.code + (r.void ? " (phiếu đã hủy)" : ""), a: "openRcpt", id: r.id }); });
    (o.adjs || []).forEach(function (a) { tl.push({ d: a.date, ts: a.ts, t: ({ ret: "Trả hàng", disc: "Giảm giá", cancel: "Hủy đơn" }[a.kind]) + " −" + money(a.amt) + (a.note ? " · " + a.note : "") }); });
    tl.sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : x.ts - y.ts; });
    h += '<div class="cap otl">Dòng thời gian</div><div class="list">' + tl.map(function (x) { return '<button class="item" ' + (x.a ? 'data-a="' + x.a + '" data-v="' + x.id + '"' : "") + '><div class="grow"><div class="t">' + esc(x.t) + '</div><div class="s">' + dmy(x.d) + "</div></div>" + (x.a ? '<span class="chev">' + ico("chev", 18) + "</span>" : "") + "</button>"; }).join("") + "</div>";
    h += '<div class="cap">Ảnh / chứng từ · ' + (o.files || []).length + '</div><div class="thumbs">' + (o.files || []).map(function (x, i) { return G.thumb(x, i, "oFileRm"); }).join("") + '<button class="thumb" data-a="oFileAdd" aria-label="Thêm ảnh hoặc PDF">' + ico("camera", 24) + "</button></div>";
    var foot = '<button class="btn ghost bmore" data-a="orderMore" aria-label="Khác"><span class="bm-ic">•••</span><span class="bm-tx">Khác…</span></button>' + (b < 0 ? '<button class="btn grow" data-a="overMenu">Xử lý thu dư</button>' : b === 0 ? '<button class="btn grow out" data-a="orderTl">Xem lịch sử thanh toán</button>' : "") + (b > 0 ? '<button class="btn grow" data-a="newRcpt" data-cust="' + (o.cust || "") + '" data-order="' + o.id + '">Nhận tiền</button>' : "");
    return layer(o.code, money(v) + " · " + (c ? c.name : "Khách lẻ"), h, foot);
  };
  A.recvRet = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, top().p.id);
    G.promptBox("Hàng trả đã về kho", "Ngày hàng về", td(), function (v) {
      var x = QB.recvReturn(d, o, dd.v, v || td()); if (!x.ok) return toast(x.errs[0]);
      if (!save()) return; G.renderTop(false); toast("Đã cộng lại tồn kho");
    }, "date");
  };
  A.orderMore = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, (dd && dd.v) || top().p.id), hs = {}, h = '<div class="list">'; if (!o) return;
    var add = function (k, t, s) { h += '<button class="item" data-a="sheetFn" data-v="' + k + '"><div class="grow"><div class="t">' + t + '</div>' + (s ? '<div class="s">' + s + "</div>" : "") + "</div></button>"; };
    var lk = QB.orderLock(d, o);
    h = '<div class="cap" style="margin-top:0">Sửa / xóa</div><div class="list">';
    add("edit", "Sửa đơn", lk.length ? "Không sửa trực tiếp: " + lk[0] : "Ngày, số tiền, món hàng, nội dung, hạn trả");
    var dl = QB.delLock(d, o);
    add("del", '<span style="color:var(--red)">Xóa hẳn đơn</span>', dl.length ? "Không thể xóa hẳn: " + dl[dl.length - 1] + " – dùng Hủy đơn" : "Xóa hẳn đơn nhập nhầm (hoàn tác được ngay sau khi xóa)");
    h += '</div><div class="cap">Điều chỉnh – giữ lịch sử</div><div class="list">';
    if (!QB.cancelled(o)) { add("ret", "Trả hàng", "Giảm giá trị đơn, có thể nhận lại hàng vào kho"); add("disc", "Giảm giá sau bán"); add("cancel", "Hủy đơn", "Giữ lịch sử, dừng nhắc"); }
    add("due", "Đổi hạn trả", o.due ? "Hiện: " + dmy(o.due) : "Chưa hẹn"); add("deliv", "Cập nhật giao hàng");
    if (!o.cust) add("attach", "Đưa vào hồ sơ khách", "Không nhân đôi doanh thu hay phiếu thu");
    add("send", "Gửi chứng từ cho khách", "Chọn từng tệp, xem trước");
    h += "</div>";
    hs.ret = function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "ret", amt: 0, date: td(), note: "", lines: [] } }); };
    hs.disc = function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "disc", amt: 0, date: td(), note: "" } }); };
    hs.cancel = function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "cancel", amt: QB.value(o), date: td(), note: "" } }); };
    hs.due = function () { closeSheet(); G.promptBox("Hạn trả mới", "Ngày (để trống = chưa hẹn)", o.due, function (v) { if (v && v < o.date) return toast("Hạn trả trước ngày bán"); var old = o.due; o.due = v || ""; (o.log = o.log || []).push({ ts: Date.now(), date: td(), kind: "due", text: "Đổi hạn " + (old ? dmy(old) : "chưa hẹn") + " → " + (v ? dmy(v) : "chưa hẹn") }); if (!save()) return; G.schedule(); G.renderTop(false); toast("Đã đổi hạn – nhắc theo hạn mới"); }, "date"); };
    hs.deliv = function () { closeSheet(); var s2 = {}, hh = '<div class="chips">' + Object.keys(DELIV).map(function (k) { s2[k] = function () { closeSheet(); o.deliv = { st: k, date: td() }; (o.log = o.log || []).push({ ts: Date.now(), date: td(), kind: "deliv", text: "Giao hàng: " + DELIV[k] }); if (!save()) return; G.renderTop(false); }; return '<button class="chip" data-a="sheetFn" data-v="' + k + '">' + DELIV[k] + "</button>"; }).join("") + "</div>"; sheet("Giao hàng", hh, s2); };
    hs.attach = function () { closeSheet(); var s3 = {}, cs = d.custs.filter(function (c) { return !c.archived; }); sheet("Đưa vào hồ sơ khách", '<div class="list">' + cs.map(function (c) { s3[c.id] = function () { closeSheet(); attachConfirm(o, c); }; return '<button class="item" data-a="sheetFn" data-v="' + c.id + '"><div class="grow t">' + esc(c.code + " · " + c.name) + "</div></button>"; }).join("") + '</div><button class="btn out" data-a="sheetFn" data-v="new">+ Tạo khách mới</button>', Object.assign(s3, { "new": function () { closeSheet(); push("custForm", { f: { code: "", name: (o.walk && o.walk.name) || "", phone: (o.walk && o.walk.phone) || "", note: "", addrShip: (o.walk && o.walk.addr) || "", addrBill: "" }, attachTo: o.id }); } })); };
    hs.send = function () { closeSheet(); sendFiles(o); };
    hs.edit = function () { closeSheet(); A.orderEdit({ v: o.id }); };
    hs.del = function () { closeSheet(); A.orderDel({ v: o.id }); };
    sheet(o.code, h, hs);
  };
  /** Sửa đơn: trong kỳ chưa chốt → mở form; không được → nói rõ vì sao + lối điều chỉnh */
  A.orderAdjFromForm = function () { var d = ensure(), o = QG.byId(d.orders, top().p.id); if (o) lockSheet(o, ["đơn đã có điều chỉnh – sai hàng / số lượng / giá thì ghi thêm điều chỉnh có lịch sử"], "sửa"); };
  A.orderEdit = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, (dd && dd.v) || top().p.id); if (!o) return;
    var lk = QB.orderLock(d, o);
    if (lk.length) return lockSheet(o, lk, "sửa");
    push("orderForm", { id: o.id, srcSig: orderSig(o), opening: !!o.opening, f: { mode: o.cust ? "cust" : "walk", cust: o.cust || "", date: o.date, total: o.items && o.items.length ? 0 : r0(o.total), got: 0, due: o.due || "", desc: o.desc || "", more: !!(o.items && o.items.length || o.disc || o.ship || o.invNo || o.note || o.warranty || (o.files || []).length),
      items: (o.items || []).map(function (l) { return { item: l.item, name: l.name, qty: l.qty, price: l.price }; }), disc: o.disc || 0, ship: o.ship || 0, code: o.code, invNo: o.invNo || "", deliv: (o.deliv && o.deliv.st) || "none", warranty: o.warranty || "", note: o.note || "", files: (o.files || []).slice(), recv: o.recv || "", addr: "" } });
  };
  function lockSheet(o, lk, verb) {
    var hs = { disc: function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "disc", amt: 0, date: td(), note: "" } }); }, ret: function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "ret", amt: 0, date: td(), note: "", lines: [] } }); }, cancel: function () { closeSheet(); push("adjForm", { id: o.id, f: { kind: "cancel", amt: QB.value(o), date: td(), note: "" } }); } };
    sheet("Không " + verb + " trực tiếp " + o.code, '<div class="info">' + lk.map(function (x) { return "• " + esc(x.charAt(0).toUpperCase() + x.slice(1)); }).join("<br>") + "<br>Để giữ đúng lịch sử và số đã chốt / đã gửi khách, ghi thêm một điều chỉnh. Hủy đơn không tự nhập kho hàng chưa về, không tự ghi hoàn tiền chưa trả.</div>" +
      '<div class="list">' + (QB.cancelled(o) ? "" : [["disc", "Giảm giá sau bán", "Giảm bớt số tiền đơn"], ["ret", "Trả hàng", "Khách trả lại hàng"], ["cancel", "Hủy đơn", "Đơn không còn hiệu lực – giữ lịch sử"]].map(function (x) { return '<button class="item" data-a="sheetFn" data-v="' + x[0] + '"><div class="grow"><div class="t">' + x[1] + '</div><div class="s">' + x[2] + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>"; }).join("")) + "</div>", hs);
  }
  /** Xóa hẳn đơn nhập nhầm: nói rõ tiền đã thu đi đâu; hoàn tác được ngay */
  A.orderDel = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, (dd && dd.v) || top().p.id); if (!o) return;
    var lk = QB.delLock(d, o);                                     // cùng quy tắc với lớp xử lý delOrder
    if (lk.length) return lockSheet(o, lk, "xóa hẳn");
    var pd = QB.paid(d, o), only = QB.rcptsOnlyFor(d, o), onlyAmt = only.reduce(function (t, r) { return t + QB.amtAt(r); }, 0);
    var msg = "Xóa hẳn " + o.code + " (" + money(QB.value(o)) + ")?";
    if (only.length) msg += " Phiếu thu kèm đơn " + only.map(function (r) { return r.code; }).join(", ") + " (" + money(onlyAmt) + ") xóa theo.";
    if (pd - onlyAmt > 0) msg += " " + money(pd - onlyAmt) + " đã thu từ phiếu khác chuyển thành tiền trả trước của khách.";
    G.confirmBox(msg, "Xóa đơn", function () {
      var before = G.lastGood(), r = QB.delOrder(d, o, true);
      if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
      if (!save()) return;
      closeSheet(); if (top() && top().name === "order") pop(); else G.renderTop(false);
      var after = G.lastGood();
      G.snack("Đã xóa " + o.code + (r.gone.length ? " và " + r.gone.join(", ") : "") + (r.credit ? " · " + money(r.credit) + " thành trả trước" : ""), [["Hoàn tác", function () { G.undoTo(before, after, [], "Đã khôi phục " + o.code); }]]);
    }, true);
  };
  function attachConfirm(o, c) {
    G.confirmBox("Đưa đơn " + o.code + " (" + money(QB.value(o)) + ") vào hồ sơ " + c.code + " · " + c.name + "? Doanh thu và phiếu thu giữ nguyên, không tạo thêm.", "Đưa vào hồ sơ", function () {
      var d = ensure(), r = QB.attachWalkin(d, o, c.id); if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
      if (!save()) return; closeSheet(); G.renderTop(false); toast("Đã gắn vào hồ sơ " + c.code);
    });
  }
  A.overMenu = function () {
    var d = ensure(), o = QG.byId(d.orders, top().p.id); if (!o) return; var over = QB.paid(d, o) - QB.value(o);
    sheet("Thu dư " + money(over) + " · " + o.code, '<div class="small muted" style="line-height:1.5">Tiền khách đã trả nhiều hơn giá trị đơn sau điều chỉnh. Chỉ ghi “Đã hoàn” khi anh thực sự trả lại tiền.</div><div class="list">' +
      (o.cust ? '<button class="item" data-a="sheetFn" data-v="credit"><div class="grow"><div class="t">Giữ làm tiền trả trước</div><div class="s">Không có tiền ra; cấn vào đơn sau</div></div></button>' : "") +
      '<button class="item" data-a="sheetFn" data-v="refund"><div class="grow"><div class="t">Đã hoàn tiền cho khách</div><div class="s">Ghi tiền ra ' + money(over) + "</div></div></button></div>",
      { credit: function () { closeSheet(); A.overRes({ v: "credit" }); }, refund: function () { closeSheet(); A.overRes({ v: "refund" }); } });
  };
  A.orderTl = function () { var el = document.querySelector(".layer:last-of-type .otl"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); };
  A.overRes = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, top().p.id), over = QB.paid(d, o) - QB.value(o);
    G.confirmBox(dd.v === "credit" ? "Chuyển " + money(over) + " thu dư thành tiền trả trước của khách? Không có tiền ra." : "Ghi đã hoàn " + money(over) + " cho khách hôm nay? Đây là tiền ra thật.", dd.v === "credit" ? "Chuyển" : "Đã hoàn", function () {
      var r = QB.resolveOver(d, o, dd.v, td()); if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
      if (!save()) return; closeSheet(); G.renderTop(false); toast(dd.v === "credit" ? "Đã chuyển thành tiền trả trước" : "Đã ghi hoàn tiền");
    });
  };
  A.oFileAdd = function () {
    var t = top(); t.p.f = t.p.f || { files: [] }; t.p.f.files = (QG.byId(D().orders, t.p.id).files || []).slice(); t.p.liveFiles = true;
    if (window.Q && Q.freeSpace && Q.freeSpace() < 60 * 1048576) return toast("Máy còn ít dung lượng (< 60 MB) – giải phóng bớt rồi thử lại. Đơn không bị ảnh hưởng.");
    A.addFile({ v: "biz" });
  };
  A.oFileRm = function (dd) {
    var d = ensure(), o = QG.byId(d.orders, top().p.id), x = o.files[+dd.v]; if (!x) return;
    G.confirmBox("Gỡ tệp này khỏi đơn? Đơn và công nợ không đổi.", "Gỡ tệp", function () { o.files.splice(+dd.v, 1); if (!save()) return; G.purgeFiles([x.file]); closeSheet(); G.renderTop(false); });
  };
  // tệp thêm vào trang chi tiết đơn / phiếu (đã lưu): ghi thẳng vào bản ghi
  var origOnFile = window.onFile;
  window.onFile = function (req, f, err) {
    var t = top();
    if (t && t.p && t.p.liveFiles && (t.name === "order" || t.name === "rcpt")) {
      if (err) return toast(err + " – đơn vẫn giữ nguyên, anh thử lại");
      if (!f) return;
      var d = ensure(), rec = QG.byId(t.name === "order" ? d.orders : d.rcpts, t.p.id); if (!rec) return;
      rec.files = (rec.files || []).concat([{ file: f.file, mime: f.mime, name: f.name, kind: t.name === "rcpt" ? "other" : "goods" }]);
      if (!save()) return; G.renderTop(false); toast("Đã thêm tệp – bấm vào tệp trong danh sách để phân loại"); return;
    }
    return origOnFile(req, f, err);
  };

  /* ---- điều chỉnh đơn ---- */
  PAGES.adjForm = function (p) {
    var d = ensure(), o = QG.byId(d.orders, p.id), f = p.f, h = "", v = QB.value(o), pd = QB.paid(d, o);
    var nm = { ret: "Trả hàng", disc: "Giảm giá", cancel: "Hủy đơn" }[f.kind];
    h += '<div class="info">Giá trị hiện tại ' + money(v) + " · đã thu " + money(pd) + ". Bản điều chỉnh gắn vào đơn, giữ lịch sử. Phần đã thu dư sẽ hiện “Cần hoàn” – chỉ ghi tiền ra khi thực sự hoàn.</div>";
    if (f.kind !== "cancel") h += '<div class="money"><label class="lab" for="aamt">Số tiền giảm</label><div class="row"><input id="aamt" inputmode="numeric" data-money="amt" value="' + (f.amt ? fmt(f.amt) : "") + '"><b class="muted" style="font-size:22px">đ</b></div></div>';
    var sold = QB.soldQty(o), back = QB.returnedQty(o), hasItems = Object.keys(sold).length > 0;
    if (f.kind === "ret" && hasItems) h += '<div class="f"><div class="lab">Số lượng khách trả</div>' + Object.keys(sold).map(function (it) {
      var x = QG.byId(d.items, it), left = sold[it] - (back[it] || 0);
      return '<div class="row between"><span>' + esc(x ? x.name : "Món") + ' <span class="tiny muted">bán ' + sold[it] + (back[it] ? " · đã trả " + back[it] : "") + " · còn trả được " + left + '</span></span><input class="in" style="width:80px" inputmode="numeric" data-retq="' + it + '" value="' + esc((f.lines.filter(function (y) { return y.item === it; })[0] || {}).qty || "") + '" placeholder="0"' + (left <= 0 ? " disabled" : "") + "></div>"; }).join("") + "</div>";
    if ((f.kind === "ret" || f.kind === "cancel") && hasItems) h += '<button class="item" data-a="adjRecv"><div class="grow"><div class="t">Hàng đã về kho</div><div class="s">' + (f.recv ? "Cộng tồn ngay theo ngày điều chỉnh" : "Chưa cộng tồn – khi hàng về, bấm “Hàng trả đã về” trong đơn") + '</div></div><span class="switch' + (f.recv ? " on" : "") + '"><i></i></span></button>';
    var fl = QB.adjFloor(d, o);
    if (fl > o.date) h += '<div class="mhint warnh">' + (o.date < td().slice(0, 8) + "01" && fl === td().slice(0, 8) + "01" ? "Kỳ tháng " + (+o.date.slice(5, 7)) + " đã chốt. " : "Đơn nằm trong bản đối soát đã phát hành. ") + "Điều chỉnh được ghi từ " + dmy(fl) + " – số kỳ cũ giữ nguyên.</div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="adate">Ngày hiệu lực trên sổ</label><input class="in" type="date" id="adate" data-f="date" data-r="1" min="' + fl + '" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="anote">Lý do</label><input class="in" id="anote" data-f="note" value="' + esc(f.note) + '"></div></div>';
    // tóm tắt bằng số trước nút Lưu
    var cut = f.kind === "cancel" ? v : Math.min(r0(f.amt), v), pend = (f.kind === "ret" || f.kind === "cancel") && hasItems && !f.recv;
    var fw = f.date ? QB.floorWhy(d, o, f.date) : "";
    h += '<div class="c3">' + '<div><span>Giá trị đơn</span><b>' + money(v) + " → " + money(v - cut) + "</b></div>" +
      (pend ? '<div><span>Hàng chưa về kho</span><b>chưa cộng tồn</b></div>' : "") +
      (f.kind === "cancel" ? '<div><span>Tiền đã thu ' + money(pd) + "</span><b>" + (pd ? "thành thu dư – xử lý riêng" : "không có") + "</b></div>" : "") + "</div>";
    if (f.kind === "cancel") h += '<div class="mhint warnh">Hủy đơn: giá trị về 0, nhắc hạn dừng. Tiền đã thu KHÔNG tự hoàn – sau khi hủy, chọn “Giữ làm trả trước” hoặc “Đã hoàn tiền” khi thực sự trả lại. Hàng chưa về không tự nhập kho.</div>';
    if (fw) h += '<div class="mhint bad">' + esc(fw) + "</div>";
    return layer(nm + " · " + o.code, "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow' + (f.kind === "cancel" ? " danger" : "") + '" data-a="saveAdj">' + nm + "</button>");
  };
  document.addEventListener("change", function (ev) {
    var it = ev.target.getAttribute && ev.target.getAttribute("data-retq"); if (!it) return;
    var f = top().p.f, q = +ev.target.value || 0; f.lines = f.lines.filter(function (x) { return x.item !== it; }); if (q > 0) f.lines.push({ item: it, qty: q });
  });
  A.adjRecv = function () { var f = top().p.f; f.recv = !f.recv; G.renderTop(false); };
  A.saveAdj = function () {
    if (!top() || top().name !== "adjForm") return;            // bấm 2 lần: trang đã đóng
    var t = top(), p = t.p, f = p.f, d = ensure(), o = QG.byId(d.orders, p.id);
    if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg);
    var lines = f.kind === "ret" ? (f.lines || []).map(function (l) { return { item: l.item, qty: l.qty, recv: !!f.recv }; }) : [];
    var r = QB.addAdj(d, o, { kind: f.kind, amt: f.amt, date: f.date, note: f.note, lines: lines, recv: !!f.recv });
    if (!r.ok) return toast(r.errs[0]);
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    pop(); G.schedule(); G.renderTop(false);
    toast((f.kind === "cancel" ? "Đã hủy đơn" : "Đã ghi điều chỉnh") + (r.adj.lines.some(function (l) { return l.recvDate === null; }) ? " · hàng chưa về kho" : "") + (r.over ? " · Cần hoàn " + money(r.over) + " – chọn chuyển trả trước hoặc đã hoàn" : ""));
  };

  /* ======================= Nhận tiền (phiếu thu) + phân bổ ======================= */
  A.newRcpt = function (dd) {
    var c = dd && dd.cust ? dd.cust : "", f = { cust: c, date: td(), amt: 0, method: "bank", acct: (defAcct() || {}).id || "", ref: "", note: "", files: [], mode: dd && dd.order ? "one" : "fifo", one: (dd && dd.order) || "", keepFree: false };
    push("rcptForm", { f: f, idem: idem() });
  };
  function allocLinesF(f, d) {
    var X = f.date || td();
    if (!f.cust && !f.one) return [];
    if (f.mode === "fifo") return QB.suggestFIFO(d, f.cust, r0(f.amt), X, f.one ? [f.one] : null).lines;
    if (f.mode === "one") { var o = QG.byId(d.orders, f.one); return o ? [{ order: o.id, amt: Math.min(r0(f.amt), Math.max(0, QB.bal(d, o, X))) }] : []; }
    return Object.keys(f).filter(function (k) { return k.indexOf("al_") === 0 && r0(f[k]) > 0; }).map(function (k) { return { order: k.slice(3), amt: r0(f[k]) }; });
  }
  PAGES.rcptForm = function (p) {
    var d = ensure(), f = p.f, h = "", c = f.cust ? cust(f.cust) : null, X = f.date || td();
    if (f.one && !f.cust) { var o1 = QG.byId(d.orders, f.one); if (o1 && o1.cust) f.cust = o1.cust; }
    h += '<button class="pick" data-a="pickCust">' + tile("member", "#0A84FF") + '<div class="grow"><div>' + (c ? esc(c.code + " · " + c.name) : f.one ? "Khách lẻ · " + esc(QG.byId(d.orders, f.one).code) : "Chọn khách") + '</div><div class="tiny muted">' + (c ? "Còn nợ " + money((QB.ar(d, X).byCust[c.id] || {}).owe || 0) : "") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    h += '<div class="money"><label class="lab" for="amt">Số tiền thực nhận</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    h += '<div class="grid2"><div class="f"><label class="lab" for="rdate">Ngày thực nhận</label><input class="in" type="date" id="rdate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="rref">Mã tham chiếu (nếu có)</label><input class="in" id="rref" data-f="ref" value="' + esc(f.ref) + '" placeholder="FT…"></div></div>';
    h += '<div class="chips">' + Object.keys(METHOD).map(function (k) { return '<button class="chip' + (f.method === k ? " sel" : "") + '" data-a="fset" data-k="method" data-v="' + k + '">' + METHOD[k] + "</button>"; }).join("") + "</div>";
    if (f.method === "bank" && d.biz.accts.length) h += '<div class="chips">' + d.biz.accts.map(function (a) { return '<button class="chip' + (f.acct === a.id ? " sel" : "") + '" data-a="fset" data-k="acct" data-v="' + a.id + '">Vào ' + esc(a.bank + " " + a.no.slice(-4)) + "</button>"; }).join("") + "</div>";
    if (f.cust || f.one) {
      var open = f.cust ? QB.openOrders(d, f.cust, X) : [QG.byId(d.orders, f.one)];
      h += '<div class="f"><div class="lab">Áp vào đơn</div><div class="seg"><button class="' + (f.mode === "fifo" ? "on" : "") + '" data-a="rMode" data-v="fifo">Đơn cũ trước</button><button class="' + (f.mode === "one" ? "on" : "") + '" data-a="rMode" data-v="one">Trả 1 đơn</button><button class="' + (f.mode === "split" ? "on" : "") + '" data-a="rMode" data-v="split">Chia đơn</button></div></div>';
      var lines = allocLinesF(f, d), amap = {}; lines.forEach(function (l) { amap[l.order] = l.amt; });
      h += open.length ? '<div class="list">' + open.map(function (o) {
        var b = QB.bal(d, o, X);
        var right = f.mode === "split" ? '<input class="in" style="width:120px;text-align:right" inputmode="numeric" data-money="al_' + o.id + '" value="' + (f["al_" + o.id] ? fmt(f["al_" + o.id]) : "") + '" placeholder="0" aria-label="Số áp vào ' + esc(o.code) + '">'
          : f.mode === "one" ? '<button class="chip' + (f.one === o.id ? " sel" : "") + '" data-a="fset" data-k="one" data-v="' + o.id + '">' + (f.one === o.id ? "Đơn này" : "Chọn") + "</button>" : '<b class="amt">' + (amap[o.id] ? money(amap[o.id]) : "—") + "</b>";
        return '<div class="item"><div class="grow"><div class="t">' + esc(o.code) + " · " + dmy(o.date) + '</div><div class="s">' + esc(o.desc || "") + " · còn " + money(b) + (o.due ? " · hạn " + dmy(o.due) : "") + "</div></div>" + right + "</div>";
      }).join("") + "</div>" : '<div class="tiny muted">Khách không còn đơn nợ – số tiền sẽ là tiền trả trước.</div>';
      if (f.mode === "fifo") h += '<div class="tiny muted" style="padding:0 4px">Trả đơn cũ trước: theo ngày bán rồi mã đơn – chỉ là đề xuất. Muốn sửa số từng đơn, chọn “Chia đơn”.</div>';
      var tot = lines.reduce(function (t, l) { return t + l.amt; }, 0), free = r0(f.amt) - tot;
      h += '<div class="card ar4" style="grid-template-columns:1fr 1fr 1fr">' + [["Số tiền nhận", r0(f.amt)], ["Áp vào đơn", tot], ["Chưa phân bổ", free]].map(function (x) { return '<div><div class="tiny muted">' + x[0] + '</div><div class="bv' + (x[0] === "Chưa phân bổ" && x[1] < 0 ? " red" : "") + '">' + money(x[1]) + "</div></div>"; }).join("") + "</div>";
      if (free > 0) h += f.cust ? '<button class="item" data-a="rKeep"><div class="grow"><div class="t">Giữ ' + money(free) + ' làm tiền trả trước</div><div class="s">Hiện riêng, không âm thầm trừ nợ; cấn vào đơn sau không tạo phiếu mới</div></div><span class="switch' + (f.keepFree ? " on" : "") + '"><i></i></span></button>' : '<div class="mhint bad">Khách lẻ không giữ được tiền trả trước – giảm số tiền hoặc gắn hồ sơ khách.</div>';
      if (free < 0) h += '<div class="mhint bad">Tổng áp vượt số tiền nhận ' + money(-free) + ".</div>";
    }
    h += '<div class="f"><label class="lab" for="rnote">Ghi chú</label><input class="in" id="rnote" data-f="note" value="' + esc(f.note) + '"></div>';
    h += '<div class="f"><div class="lab">Ảnh chuyển khoản (không bắt buộc)</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return G.thumb(x, i, "fileRm"); }).join("") + '<button class="thumb" data-a="addFile" data-v="biz" aria-label="Thêm ảnh">' + ico("camera", 24) + '</button></div><div class="tiny muted">Ảnh biên lai chỉ để đối chiếu – app không tự đánh dấu đã nhận tiền.</div></div>';
    // sát nút lưu: đơn nào nhận bao nhiêu, dư bao nhiêu
    var fs = "";
    if ((f.cust || f.one) && r0(f.amt) > 0) {
      var L2 = allocLinesF(f, d).filter(function (l) { return l.amt > 0; }), t2 = L2.reduce(function (t, l) { return t + l.amt; }, 0), fr2 = r0(f.amt) - t2;
      fs = '<div class="footsum">' + (L2.length ? L2.map(function (l) { return "<b>" + esc((QG.byId(d.orders, l.order) || {}).code || "") + "</b> nhận " + vnd(l.amt); }).join(" · ") : "Chưa áp vào đơn nào") +
        (fr2 > 0 ? ' · <span class="' + (f.keepFree ? "" : "bad") + '">dư ' + vnd(fr2) + (f.keepFree ? " (trả trước)" : " – cần xác nhận") + "</span>" : fr2 < 0 ? ' · <span class="bad">vượt ' + vnd(-fr2) + "</span>" : "") + "</div>";
    }
    return layer("Nhận tiền khách", "Xác nhận khi tiền đã thực về", h, fs + '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveRcpt">Xác nhận đã nhận</button>');
  };
  A.rMode = function (dd) {
    var d = ensure(), f = top().p.f;
    if (dd.v === "split") { var cur = allocLinesF(f, d); Object.keys(f).forEach(function (k) { if (k.indexOf("al_") === 0) delete f[k]; }); cur.forEach(function (l) { f["al_" + l.order] = l.amt; }); }
    f.mode = dd.v; G.renderTop(false);
  };
  A.rKeep = function () { var f = top().p.f; f.keepFree = !f.keepFree; G.renderTop(false); };
  A.saveRcpt = function () {
    if (!top() || top().name !== "rcptForm") return;            // bấm 2 lần: trang đã đóng
    var t = top(), p = t.p, f = p.f, d = ensure();
    if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg);
    if (!f.cust && !f.one) return toast("Chọn khách");
    var lines = allocLinesF(f, d);
    var dups = QB.dupRcpt(d, { ref: f.ref, cust: f.cust, amt: f.amt, date: f.date });
    if (dups.length && !p.dupOk) {
      return sheet("Có thể trùng", '<div class="small" style="line-height:1.5">Đã có phiếu ' + dups.map(function (x) { return "<b>" + esc(x.code) + "</b> " + money(x.amt) + " ngày " + dmy(x.date) + (x.ref ? " (mã " + esc(x.ref) + ")" : ""); }).join(", ") + ". Tiền này đã được ghi chưa?</div><div class=\"list\">" +
        '<button class="item" data-a="sheetFn" data-v="go"><div class="grow"><div class="t">Đây là lần nhận khác – vẫn ghi</div></div></button><button class="item" data-a="sheetFn" data-v="no"><div class="grow"><div class="t">Đã ghi rồi – không ghi nữa</div></div></button></div>',
        { go: function () { closeSheet(); p.dupOk = true; A.saveRcpt(); }, no: function () { closeSheet(); pop(); } });
    }
    var res = QB.addRcpt(d, { cust: f.cust || "", date: f.date, amt: f.amt, method: f.method, acct: f.acct, ref: f.ref, note: f.note, files: f.files, lines: lines, keepFree: !!f.keepFree, idem: p.idem });
    if (!res.ok) return toast(res.errs.join(" · "));
    p.saving = true;
    if (!save()) { p.saving = false; var i = d.rcpts.indexOf(res.r); if (i >= 0) d.rcpts.splice(i, 1); return; }
    pop(); G.schedule(); G.renderTop(false);
    var free = QB.rcptFree(d, res.r);
    toast("Đã ghi " + res.r.code + " · +" + money(res.r.amt) + (lines.length ? " · áp " + lines.length + " đơn" : "") + (free ? " · trả trước " + money(free) : ""));
  };
  A.openRcpt = function (dd) { push("rcpt", { id: dd.v }); };
  PAGES.rcpt = function (p) {
    var d = ensure(), r = QG.byId(d.rcpts, p.id); if (!r) return layer("Không tìm thấy", "", "");
    var c = r.cust ? cust(r.cust) : null, h = "";
    if (r.void) h += '<div class="mhint bad">Phiếu đã hủy, hiệu lực từ ' + dmy(QB.voidEff(r)) + (r.void.reason ? " · " + esc(r.void.reason) : "") + " (thao tác ngày " + dmy(r.void.date) + "). Từ ngày đó không còn tính vào tiền thu và công nợ; các kỳ trước giữ nguyên.</div>";
    h += '<div class="card kv">' + [["Khách", c ? c.code + " · " + c.name : "Khách lẻ"], ["Ngày thực nhận", dmy(r.date)], ["Số tiền", money(QB.amtAt(r)) + ((r.adjs || []).length ? " (gốc " + money(r.amt) + ")" : "")], ["Phương thức", METHOD[r.method] || ""], ["Mã tham chiếu", r.ref], ["Ghi chú", r.note]].filter(function (x) { return x[1]; }).map(function (x) { return '<div class="row between"><span class="muted">' + x[0] + "</span><span>" + esc(x[1]) + "</span></div>"; }).join("") + "</div>";
    var al = d.allocs.filter(function (a) { return a.rcpt === r.id && QB.allocLive(d, a); });
    h += '<div class="cap">Đã áp vào</div>' + (al.length ? '<div class="list">' + al.map(function (a) { var o = QG.byId(d.orders, a.order); return '<button class="item" data-a="openOrder" data-v="' + a.order + '"><div class="grow"><div class="t">' + esc(o ? o.code : "?") + '</div><div class="s">từ ' + dmy(a.eff) + "</div></div><b class=\"amt\">" + money(a.amt) + "</b></button>"; }).join("") + "</div>" : '<div class="tiny muted">Chưa áp vào đơn nào</div>');
    var fr = QB.rcptFree(d, r); if (fr > 0) h += '<div class="info">Chưa phân bổ (tiền trả trước): ' + money(fr) + "</div>";
    (r.log || []).forEach(function (l) { h += '<div class="tiny muted" style="padding:0 4px">' + new Date(l.ts).toLocaleString("vi-VN") + " · " + (l.kind === "realloc" ? "Đổi phân bổ từ " + dmy(l.eff) + ": " + l.before.map(function (x) { return (QG.byId(d.orders, x.order) || {}).code + " " + fmt(x.amt); }).join(", ") + " → " + l.after.map(function (x) { return (QG.byId(d.orders, x.order) || {}).code + " " + fmt(x.amt); }).join(", ") : l.kind === "edit" ? "Sửa phiếu: " + fmt(l.before.amt) + "đ " + dmy(l.before.date) + " → " + fmt(l.after.amt) + "đ " + dmy(l.after.date) + (l.reason ? " · " + esc(l.reason) : "") : l.kind === "void" ? "Hủy phiếu" + (l.reason ? " · " + esc(l.reason) : "") : l.kind === "adj" ? "Điều chỉnh từ " + dmy(l.eff) + ": " + fmt(l.before) + "đ → " + fmt(l.after) + "đ" + (l.reason ? " · " + esc(l.reason) : "") : "") + "</div>"; });
    h += '<div class="cap">Ảnh chuyển khoản · ' + (r.files || []).length + '</div><div class="thumbs">' + (r.files || []).map(function (x, i) { return G.thumb(x, i, "rFileRm"); }).join("") + (r.void ? "" : '<button class="thumb" data-a="rFileAdd" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button>") + "</div>";
    return layer(r.code, "+" + money(QB.amtAt(r)), h, r.void ? "" : '<button class="btn ghost" data-a="rcptMore">Sửa / hủy…</button><button class="btn grow" data-a="realloc">Sửa phân bổ</button>');
  };
  A.rFileAdd = function () { var t = top(); t.p.liveFiles = true; A.addFile({ v: "biz" }); };
  A.rFileRm = function (dd) { var d = ensure(), r = QG.byId(d.rcpts, top().p.id), x = r.files[+dd.v]; G.confirmBox("Gỡ ảnh này? Phiếu thu và công nợ không đổi.", "Gỡ", function () { r.files.splice(+dd.v, 1); if (!save()) return; G.purgeFiles([x.file]); closeSheet(); G.renderTop(false); }); };
  A.rcptMore = function () {
    var d = ensure(), r = QG.byId(d.rcpts, top().p.id);
    sheet(r.code, '<div class="list"><button class="item" data-a="sheetFn" data-v="edit"><div class="grow"><div class="t">Sửa số tiền / ngày nhận</div><div class="s">Cần xác nhận, lưu lịch sử</div></div></button><button class="item" data-a="sheetFn" data-v="void"><div class="grow"><div class="t" style="color:var(--red)">Hủy phiếu thu</div><div class="s">Ghi nhầm – các đơn liên quan tăng nợ lại, giữ lịch sử</div></div></button></div>', {
      edit: function () { closeSheet(); var cut = QB.closedAt(d, r); push("rcptEdit", { id: r.id, adj: !!(cut || (r.adjs || []).length), cut: cut, f: { amt: QB.amtAt(r), date: r.date, eff: td(), reason: "" } }); },
      "void": function () { closeSheet(); push("rcptVoid", { id: r.id, f: { reason: "", eff: td() } }); }
    });
  };
  PAGES.rcptVoid = function (p) {
    var d = ensure(), r = QG.byId(d.rcpts, p.id), f = p.f, cutV = QB.closedAt(d, r), minV = cutV && cutV >= r.date ? QG.ymd(new Date(QG.parseD(cutV).getTime() + 86400000)) : r.date;
    (r.adjs || []).forEach(function (j) { if (j.eff > minV) minV = j.eff; });
    if (f.eff < minV) f.eff = minV;
    var h = '<div class="info">Hủy phiếu ' + esc(r.code) + " (" + money(r.amt) + ", nhận ngày " + dmy(r.date) + "). Từ <b>ngày hiệu lực hủy</b> trở đi, phiếu không còn tính vào tiền thu và các đơn tăng nợ lại. " +
      "Báo cáo và bản đối soát các kỳ trước ngày đó giữ nguyên số đã chốt; kỳ có ngày hủy ghi một khoản “Hủy phiếu” trừ tiền thu.</div>";
    if (cutV) h += '<div class="mhint warnh">Kỳ đến ' + dmy(cutV) + " đã chốt – hủy chỉ có hiệu lực từ " + dmy(minV) + "; số tháng đã chốt giữ nguyên.</div>";
    h += '<div class="f"><label class="lab" for="veff">Ngày hiệu lực hủy</label><input class="in" type="date" id="veff" data-f="eff" min="' + minV + '" max="' + td() + '" value="' + esc(f.eff) + '"></div>';
    h += '<div class="f"><label class="lab" for="vrea">Lý do (bắt buộc)</label><input class="in" id="vrea" data-f="reason" value="' + esc(f.reason) + '" placeholder="Ví dụ: ghi nhầm, tiền chưa về"></div>';
    return layer("Hủy phiếu thu", r.code, h, '<button class="btn ghost" data-a="back">Thôi</button><button class="btn grow danger" data-a="saveVoid">Hủy phiếu</button>');
  };
  A.saveVoid = function () {
    if (!top() || top().name !== "rcptVoid") return;
    var p = top().p, f = p.f, d = ensure(), r = QG.byId(d.rcpts, p.id);
    if (!String(f.reason || "").trim()) return toast("Nhập lý do hủy");
    G.confirmBox("Hủy phiếu " + r.code + " " + money(r.amt) + " từ ngày " + dmy(f.eff) + "?\nKỳ trước ngày này giữ nguyên số đã chốt.", "Hủy phiếu", function () {
      var x = QB.voidRcpt(d, r, f.reason, f.eff); if (!x.ok) { closeSheet(); return toast(x.errs[0]); }
      if (!save()) return; closeSheet(); pop(); G.schedule(); G.renderTop(false); toast("Đã hủy phiếu từ " + dmy(f.eff) + " · " + x.orders.length + " đơn được cập nhật");
    }, true);
  };
  PAGES.rcptEdit = function (p) {
    var f = p.f, r = QG.byId(ensure().rcpts, p.id);
    if (p.adj) {
      var minE = p.cut && p.cut >= r.date ? QG.ymd(new Date(QG.parseD(p.cut).getTime() + 86400000)) : r.date, flo = QB.rcptFloor(ensure(), r);
      if (flo > minE) minE = flo;                                  // không lùi trước lần điều chỉnh / phân bổ đã ghi
      var h2 = '<div class="info">' + (p.cut ? "Kỳ đến <b>" + dmy(p.cut) + "</b> đã chốt (tháng đã qua hoặc đã xuất đối soát)" : "Phiếu đã có điều chỉnh") + ". Không sửa ngược số cũ – ghi <b>phiếu điều chỉnh</b>: số tiền mới có hiệu lực từ ngày chọn, các kỳ trước giữ nguyên, kỳ có ngày hiệu lực ghi khoản chênh lệch.</div>";
      h2 += '<div class="card kv"><div class="row between"><span class="muted">Ngày nhận (không đổi)</span><span>' + dmy(r.date) + '</span></div><div class="row between"><span class="muted">Số tiền hiện tại</span><span>' + money(QB.amtAt(r)) + "</span></div></div>";
      h2 += '<div class="money"><label class="lab" for="amt">Số tiền đúng</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + fmt(f.amt) + '"><b class="muted" style="font-size:22px">đ</b></div></div>';
      var d0 = ensure(), pl = r0(f.amt) > 0 && r0(f.amt) < QB.amtAt(r) ? QB.adjPlan(d0, r, f.amt) : null;
      if (pl && pl.take.length) {
        var need = pl.take.reduce(function (t, x) { return t + x.amt; }, 0);
        if (p.needFor !== need) { p.needFor = need; Object.keys(f).forEach(function (k) { if (k.indexOf("cut_") === 0) delete f[k]; }); pl.take.forEach(function (x) { f["cut_" + x.order] = x.amt; }); }   // gợi ý: đơn gần nhất trước
        var live = {}; d0.allocs.forEach(function (a) { if (a.rcpt === r.id && QB.allocLive(d0, a)) live[a.order] = (live[a.order] || 0) + a.amt; });
        var sel = Object.keys(f).filter(function (k) { return k.indexOf("cut_") === 0; }).reduce(function (t, k) { return t + r0(f[k]); }, 0);
        h2 += '<div class="cap">Chọn đơn bị rút tiền – cần rút ' + money(need) + "</div>" + '<div class="list">' + Object.keys(live).map(function (id) {
          var o = QG.byId(d0.orders, id);
          return '<div class="item"><div class="grow"><div class="t">' + esc(o ? o.code : "?") + " · " + (o ? dmy(o.date) : "") + '</div><div class="s">đang nhận ' + money(live[id]) + " từ phiếu này – phần rút sẽ thành nợ lại</div></div>" +
            '<input class="in" style="width:120px;text-align:right" inputmode="numeric" data-money="cut_' + id + '" value="' + (f["cut_" + id] ? fmt(f["cut_" + id]) : "") + '" placeholder="0" aria-label="Rút khỏi ' + esc(o ? o.code : "") + '"></div>';
        }).join("") + "</div>";
        h2 += '<div class="mhint ' + (sel === need ? "warnh" : "bad") + '">Đã chọn rút ' + money(sel) + " / cần " + money(need) + (sel === need ? " – từ ngày hiệu lực các đơn trên tăng nợ lại đúng số rút." : " – chỉnh lại cho khớp.") + "</div>";
      }
      if (pl && pl.short > 0) h2 += '<div class="mhint bad">Phiếu đã hoàn cho khách ' + money(pl.refunded) + " – không giảm dưới số đó.</div>";
      h2 += '<div class="tiny muted" style="padding:0 4px">Ghi được từ ngày ' + dmy(minE) + " đến hôm nay" + (flo > r.date ? " (sau lần điều chỉnh / phân bổ gần nhất " + dmy(flo) + ")" : "") + ".</div>";
      h2 += '<div class="f"><label class="lab" for="aeff">Ngày hiệu lực điều chỉnh</label><input class="in" type="date" id="aeff" data-f="eff" min="' + minE + '" max="' + td() + '" value="' + esc(f.eff) + '"></div><div class="f"><label class="lab" for="erea">Lý do</label><input class="in" id="erea" data-f="reason" value="' + esc(f.reason) + '"></div>';
      return layer("Phiếu điều chỉnh", r.code, h2, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveRcptEdit">Ghi điều chỉnh</button>');
    }
    var h = '<div class="money"><label class="lab" for="amt">Số tiền</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + fmt(f.amt) + '"><b class="muted" style="font-size:22px">đ</b></div></div>' +
      '<div class="f"><label class="lab" for="edate">Ngày thực nhận</label><input class="in" type="date" id="edate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="erea">Lý do sửa</label><input class="in" id="erea" data-f="reason" value="' + esc(f.reason) + '"></div>';
    return layer("Sửa phiếu thu", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveRcptEdit">Lưu</button>');
  };
  A.saveRcptEdit = function () {
    if (!top() || top().name !== "rcptEdit") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(), r = QG.byId(d.rcpts, p.id);
    if (!String(f.reason || "").trim()) return toast("Nhập lý do sửa");
    if (p.adj) {
      var now = QB.amtAt(r);
      return G.confirmBox("Điều chỉnh phiếu " + r.code + ": " + money(now) + " → " + money(f.amt) + " từ ngày " + dmy(f.eff) + "?\nCác kỳ trước giữ nguyên.", "Ghi điều chỉnh", function () {
        var take = Object.keys(f).filter(function (k) { return k.indexOf("cut_") === 0; }).map(function (k) { return { order: k.slice(4), amt: r0(f[k]) }; });
        p.idem = p.idem || QG.uid("ad");
        var y = QB.adjRcpt(d, r, { amt: f.amt, eff: f.eff, reason: f.reason, take: take.length ? take : null, idem: p.idem }); if (!y.ok) { closeSheet(); return toast(y.errs[0]); }
        if (!save()) return; closeSheet(); pop(); G.renderTop(false); toast("Đã ghi điều chỉnh " + (y.delta > 0 ? "+" : "−") + money(Math.abs(y.delta)) + " từ " + dmy(f.eff) + (y.take.length ? " · " + y.take.length + " đơn tăng nợ lại" : ""));
      });
    }
    if (f.date < td().slice(0, 8) + "01") return toast("Không chuyển phiếu về tháng đã qua – kỳ đó đã chốt");
    G.confirmBox("Sửa phiếu " + r.code + ": " + money(r.amt) + " ngày " + dmy(r.date) + " → " + money(f.amt) + " ngày " + dmy(f.date) + "?", "Lưu", function () {
      var x = QB.editRcpt(d, r, { amt: f.amt, date: f.date, reason: f.reason }); if (!x.ok) { closeSheet(); return toast(x.errs[0]); }   // lõi tự chặn kỳ đã chốt
      if (!save()) return; closeSheet(); pop(); G.renderTop(false); toast("Đã sửa phiếu – lịch sử được lưu");
    });
  };
  /* ---- sửa phân bổ (không đổi dòng tiền) ---- */
  A.realloc = function () {
    var d = ensure(), r = QG.byId(d.rcpts, top().p.id), f = { eff: td(), note: "" };
    d.allocs.filter(function (a) { return a.rcpt === r.id && QB.allocLive(d, a); }).forEach(function (a) { f["al_" + a.order] = a.amt; });
    push("realloc", { id: r.id, f: f });
  };
  /** Ngày hiệu lực sớm nhất cho đổi phân bổ: sau kỳ đã chốt, không trước điều chỉnh / phân bổ đã ghi */
  function reMin(r) {
    var d = ensure(), c = QB.closedAt(d, r), m = QB.rcptFloor(d, r);
    if (c && c >= m) m = QG.ymd(new Date(QG.parseD(c).getTime() + 86400000));
    return m;
  }
  /** Mức có thể áp tối đa cho đơn o từ ngày X (kiểm mọi mốc sau X; phần phiếu này đang áp được thay thế) */
  function roomFrom(d, r, o, X) {
    var ms = {}; ms[X] = 1;
    d.allocs.forEach(function (a) { if (a.order === o.id) { if (a.eff > X) ms[a.eff] = 1; if (a.end && a.end > X) ms[a.end] = 1; } });
    (o.adjs || []).forEach(function (a) { if (a.date > X) ms[a.date] = 1; });
    return Math.max(0, Object.keys(ms).reduce(function (m, Y) {
      var others = d.allocs.reduce(function (t, a) { return t + (a.order === o.id && a.rcpt !== r.id && QB.allocLive(d, a, Y) ? r0(a.amt) : 0); }, 0);
      var room = QB.value(o, Y) - others;
      return m === null || room < m ? room : m;
    }, null) || 0);
  }
  /** Thử phân bổ (rồi trả lại nguyên trạng) để báo lỗi NGAY trên form */
  function reallocTry(d, r, lines, eff) {
    var keepA = JSON.stringify(d.allocs), keepL = (r.log || []).length;
    var x = QB.setAlloc(d, r, lines, eff, "", false);
    d.allocs = JSON.parse(keepA); if (r.log) r.log.length = keepL;
    return x;
  }
  function reLines(f) { return Object.keys(f).filter(function (k) { return k.indexOf("al_") === 0 && r0(f[k]) > 0; }).map(function (k) { return { order: k.slice(3), amt: r0(f[k]) }; }); }
  PAGES.realloc = function (p) {
    var d = ensure(), r = QG.byId(d.rcpts, p.id), f = p.f, h = "", X = f.eff || td();
    // 1. chọn ngày trước – mọi số bên dưới tính theo ngày này
    h += '<div class="grid2"><div class="f"><label class="lab" for="reff">Ngày hiệu lực</label><input class="in" type="date" id="reff" data-f="eff" data-r="1" min="' + reMin(r) + '" max="' + td() + '" value="' + esc(X) + '"></div><div class="f"><label class="lab" for="rn2">Lý do</label><input class="in" id="rn2" data-f="note" value="' + esc(f.note) + '"></div></div>';
    var ids = {}; d.orders.forEach(function (o) { if ((o.cust || "") === (r.cust || "") && !QB.cancelled(o) && o.date <= X && (QB.bal(d, o) > 0 || QB.bal(d, o, X) > 0 || f["al_" + o.id])) ids[o.id] = o; });
    var list = Object.keys(ids).map(function (k) { return ids[k]; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var lines = reLines(f), tryR = lines.length || d.allocs.some(function (a) { return a.rcpt === r.id && !a.end; }) ? reallocTry(d, r, lines, X) : { ok: true };
    var errs = tryR.ok ? [] : tryR.errs, from = !tryR.ok && tryR.hist ? QB.allocFrom(d, r, lines, X) : "";
    h += '<div class="cap">Đơn của khách · tại ngày ' + dmy(X) + '</div><div class="list">' + (list.length ? list.map(function (o) {
      var own = d.allocs.filter(function (a) { return a.rcpt === r.id && a.order === o.id && QB.allocLive(d, a, X); }).reduce(function (t, a) { return t + a.amt; }, 0);
      var owe = Math.max(0, QB.bal(d, o, X) + own), room = Math.min(roomFrom(d, r, o, X), QB.rcptAvail(d, r, X)), typed = r0(f["al_" + o.id]);
      var err = errs.filter(function (e) { return e.indexOf(o.code) >= 0; })[0] || (typed > room ? "Vượt mức có thể áp " + money(room) : "");
      return '<div class="item realloc-row' + (err ? " bad" : "") + '"><div class="grow"><div class="t">' + esc(o.code) + '</div><div class="s">Còn nợ tại ' + dmy(X).slice(0, 5) + ": " + money(owe) + " · Có thể áp tối đa: <b>" + money(room) + "</b></div>" +
        (err ? '<div class="s rerr">⚠ ' + esc(err) + (from && err.indexOf("thanh toán đủ") >= 0 ? " Ngày có thể áp từ " + dmy(from) + " – anh tự chọn lại ngày nếu đồng ý." : "") + "</div>" : "") +
        '</div><input class="in" style="width:120px;text-align:right" inputmode="numeric" data-money="al_' + o.id + '" aria-label="Số áp vào ' + esc(o.code) + '" value="' + (f["al_" + o.id] ? fmt(f["al_" + o.id]) : "") + '" placeholder="0"></div>';
    }).join("") : '<div class="item"><div class="grow s">Không có đơn nào của khách bán trước ngày này</div></div>') + "</div>";
    var capX = QB.rcptAvail(d, r, X), totX = lines.reduce(function (t, l) { return t + l.amt; }, 0);
    var other = errs.filter(function (e) { return !list.some(function (o) { return e.indexOf(o.code) >= 0; }); })
      .filter(function (e) { return !(totX > capX && /vượt số tiền phiếu|vượt số phiếu/.test(e)); });   // vượt tiền phiếu: đã có dòng tóm tắt chi tiết bên dưới
    if (other.length) h += '<div class="mhint bad">⚠ ' + other.map(esc).join("<br>") + "</div>";
    // 3. tóm tắt sát nút Lưu
    var amt = QB.amtAt(r, X), rf = QB.rcptRefunded(d, r, X), cap = QB.rcptAvail(d, r, X), tot = lines.reduce(function (t, l) { return t + l.amt; }, 0);
    h += '<div class="c3' + (tot > cap ? " bad" : "") + '"><div><span>Tiền phiếu</span><b>' + money(amt) + "</b>" + (rf ? '<span class="tiny">Đã hoàn ' + money(rf) + "</span>" : "") + '</div><div><span>Có thể áp tối đa</span><b>' + money(cap) + '</b><span class="tiny">Sẽ áp ' + money(tot) + '</span></div><div class="tot"><span>Còn trả trước</span><b' + (tot > cap ? ' class="red"' : "") + ">" + (tot > cap ? "vượt " + money(tot - cap) : money(cap - tot)) + "</b></div></div>" +
      (tot > cap ? '<div class="mhint bad" role="alert">Tổng áp ' + money(tot) + " vượt số phiếu còn dùng được " + money(cap) + " (đã hoàn " + money(rf) + ") – vượt " + money(tot - cap) + ". Giảm số áp; không ghi một phần.</div>" : "") +
      '<div class="tiny muted" style="padding:0 4px">Đổi phân bổ không ghi thêm tiền nhận. Bản cũ giữ trong lịch sử; số trước ngày hiệu lực không đổi.</div>';
    return layer("Sửa phân bổ " + r.code, "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveRealloc">Lưu phân bổ</button>');
  };
  document.addEventListener("change", function (ev) {           // nhập xong một dòng → kiểm lại ngay trên form (giữ số người dùng vừa gõ)
    var k = ev.target.getAttribute && ev.target.getAttribute("data-money");
    if (k && k.indexOf("al_") === 0 && top() && top().name === "realloc") setTimeout(function () { G.renderTop(false); }, 0);
  });
  A.saveRealloc = function () {
    if (!top() || top().name !== "realloc") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(), r = QG.byId(d.rcpts, p.id);
    var lines = Object.keys(f).filter(function (k) { return k.indexOf("al_") === 0 && r0(f[k]) > 0; }).map(function (k) { return { order: k.slice(3), amt: r0(f[k]) }; });
    var res = QB.setAlloc(d, r, lines, f.eff, f.note);
    if (!res.ok) { G.renderTop(false); return toast("Chưa lưu – xem lý do ngay trên form"); }   // lỗi hiện tại dòng sai, không tự đổi số / ngày
    if (!save()) return; pop(); G.schedule(); G.renderTop(false); toast("Đã sửa phân bổ – tiền nhận không đổi");
  };
  A.useCredit = function (dd) {
    var d = ensure(), cr = QB.credit(d, dd.v), sug = QB.suggestFIFO(d, dd.v, cr);
    if (!sug.lines.length) return toast("Khách không còn đơn nợ");
    G.confirmBox("Cấn " + money(cr - sug.free) + " tiền trả trước vào: " + sug.lines.map(function (l) { return QG.byId(d.orders, l.order).code + " " + fmt(l.amt) + "đ"; }).join(", ") + "? Không tạo phiếu thu mới.", "Cấn trừ", function () {
      var r = QB.applyCredit(d, dd.v, sug.lines, td()); if (!r.ok) { closeSheet(); return toast(r.errs[0]); }
      if (!save()) return; closeSheet(); G.renderTop(false); toast("Đã cấn trừ");
    });
  };
  A.refundCredit = function (dd) {
    var d = ensure(), cr = QB.credit(d, dd.v);
    G.promptBox("Hoàn tiền trả trước", "Số tiền đã thực hoàn (tối đa " + fmt(cr) + "đ)", fmt(cr), function (v) {
      var x = QG.parseAmount(v); if (!x.ok) return toast(x.msg);
      var r = QB.refundCredit(d, dd.v, x.v, td(), "Hoàn tiền trả trước"); if (!r.ok) return toast(r.errs[0]);
      if (!save()) return; G.renderTop(false); toast("Đã ghi hoàn " + money(x.v));
    });
  };

  /* ======================= Đối soát / nhắc nợ + QR + xuất ======================= */
  A.newStmt = function (dd) {
    var d = ensure(), c = cust(dd.cust), X = td(), acc = defAcct();
    var f = { scope: dd.v, from: X.slice(0, 7) + "-01", to: X, ids: [], qr: dd.v === "period" ? "off" : "full", part: 0, acct: acc ? acc.id : "", kind: dd.v === "period" ? "detail" : "remind" };
    if (dd.v === "sel") f.ids = QB.openOrders(d, c.id).map(function (o) { return o.id; });
    push("stmtForm", { cust: c.id, f: f });
  };
  function stmtData(cid, f) {
    var d = ensure(), opt = { scope: f.scope, ids: f.ids, from: f.from, to: f.scope === "period" ? f.to : td() };
    return QB.statement(d, cid, opt);
  }
  PAGES.stmtForm = function (p) {
    var d = ensure(), c = cust(p.cust), f = p.f, h = "", s = stmtData(c.id, f);
    if (f.scope === "period") h += '<div class="grid2"><div class="f"><label class="lab" for="sfrom">Từ ngày</label><input class="in" type="date" id="sfrom" data-f="from" data-r="1" max="' + td() + '" value="' + esc(f.from) + '"></div><div class="f"><label class="lab" for="sto">Đến ngày (chốt)</label><input class="in" type="date" id="sto" data-f="to" data-r="1" max="' + td() + '" value="' + esc(f.to) + '"></div></div>';
    if (f.scope === "sel") h += '<div class="f"><div class="lab">Đơn đưa vào bản nhắc</div><div class="list">' + QB.openOrders(d, c.id).map(function (o) { var sel = f.ids.indexOf(o.id) >= 0; return '<button class="item" data-a="sTog" data-v="' + o.id + '"><span class="chk' + (sel ? " on" : "") + '">' + (sel ? ico("check", 16) : "") + '</span><div class="grow"><div class="t">' + esc(o.code) + " · " + dmy(o.date) + '</div><div class="s">còn ' + money(QB.bal(d, o)) + "</div></div></button>"; }).join("") + "</div></div>";
    var owe = curOwe(c.id, f.scope, f.ids), cr = QB.credit(d, c.id), cap = qrCap(c.id, f.scope, f.ids);
    var hist = f.scope === "period" && f.to < td();
    if (cr > 0 && owe > 0) h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start"><div>' + credit3(owe, cr) + "</div>QR chỉ đòi phần còn thiếu sau khi trừ tiền trả trước." + '<button class="btn sm" data-a="useCredit" data-v="' + c.id + '">Cấn tiền trả trước vào đơn trước</button></div>';
    if (f.scope === "period" && s.per && owe !== Math.max(0, s.per.close)) h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">Số nợ hiện tại ' + money(owe) + " khác dư cuối kỳ " + money(s.per.close) + " (đã có thanh toán / điều chỉnh sau ngày " + dmy(f.to) + "). Bảng đối soát giữ số của kỳ; QR nếu có chỉ theo số nợ hiện tại." + '<button class="btn sm" data-a="stmtFresh">Tạo nhắc nợ mới theo số nợ hiện tại</button></div>';
    if (f.scope !== "period" && cap === 0) {
      f.qr = "off";
      h += '<div class="info">Khách không cần chuyển thêm tiền' + (cr > 0 && owe > 0 ? " (tiền trả trước đủ cấn)" : "") + " – bản này chỉ để đối soát, không có lời nhắc trả và không gắn QR.</div>";
    } else
    h += '<div class="f"><div class="lab">QR chuyển khoản</div><div class="chips">' + [["full", (f.scope === "period" ? "Cần trả hiện tại " : "Trả toàn bộ ") + money(cap)], ["part", "Trả một phần"], ["none", "Không điền số tiền"], ["off", "Không gắn QR"]].map(function (x) { return '<button class="chip' + (f.qr === x[0] ? " sel" : "") + '" data-a="fset" data-k="qr" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</div>" +
      (f.scope === "period" ? '<div class="tiny muted">Đối soát theo kỳ' + (hist ? " cũ" : "") + ": mặc định không gắn QR đòi tiền. Muốn đòi tiền, dùng “Nhắc nợ” – số được tính lại ngay lúc xuất.</div>" : "") + "</div>";
    if (f.qr === "part") h += '<div class="f"><label class="lab" for="spart">Đề nghị chuyển lần này (tối đa ' + fmt(cap) + 'đ – số còn phải chuyển)</label><input class="in" id="spart" inputmode="numeric" data-money="part" value="' + (f.part ? fmt(f.part) : "") + '"></div>' + (r0(f.part) > cap ? '<div class="mhint bad">' + esc(partErr(f, cap)) + "</div>" : "");
    if (f.qr !== "off") h += d.biz.accts.length ? '<div class="chips">' + d.biz.accts.map(function (a) { return '<button class="chip' + (f.acct === a.id ? " sel" : "") + '" data-a="fset" data-k="acct" data-v="' + a.id + '">' + esc(a.bank + " · " + a.no) + "</button>"; }).join("") + "</div>" : '<div class="mhint warnh">Chưa có tài khoản nhận tiền của shop – <button class="link" data-a="acctNew">thêm tài khoản</button></div>';
    h += '<div class="row between pvrow" style="padding:0 4px"><div class="cap" style="margin:0;padding:0">Xem trước – đúng khách, đúng kỳ, đúng tổng</div>' + pvToggle(p) + "</div>";
    h += pvMode() !== "card" ? pvFrame(stmtHtml(c, f, s, null, true)) : stmtCards(c, f, s, null);
    fitPv();
    return layer({ open: "Nhắc nợ", sel: "Nhắc nợ – đơn chọn", period: "Đối soát chi tiết" }[f.scope], c.code + " · " + c.name, h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="stmtIssueAsk">Phát hành bản này…</button>');
  };
  A.stmtFresh = function () { var c = top().p.cust; pop(); A.newStmt({ v: "open", cust: c }); };
  A.sTog = function (dd) { var f = top().p.f, i = f.ids.indexOf(dd.v); if (i >= 0) f.ids.splice(i, 1); else f.ids.push(dd.v); G.renderTop(false); };
  /** Số khách còn nợ NGAY BÂY GIỜ cho phạm vi của bản (kỳ cũ → toàn bộ đơn còn nợ hôm nay) – QR chỉ theo số này */
  function curOwe(cid, scope, ids) {
    var d = ensure();
    return Math.max(0, QB.statement(d, cid, scope === "sel" ? { scope: "sel", ids: ids || [] } : { scope: "open" }).tot.bal);
  }
  /** MỐC DUY NHẤT để đòi tiền (kiểm tra, xem trước, chốt đều dùng): nợ hiện tại − tiền trả trước chưa cấn của khách.
   *  Không bao giờ đòi khoản khách đã trả trước. */
  function qrCap(cid, scope, ids) { return Math.max(0, curOwe(cid, scope, ids) - QB.credit(ensure(), cid)); }
  /** Lỗi số trả một phần (dùng chung cho xem trước và lúc chốt) */
  function partErr(f, cap) {
    if (f.qr !== "part") return "";
    if (!(r0(f.part) > 0)) return "Nhập số yêu cầu trả";
    if (r0(f.part) > cap) return "Số yêu cầu " + money(r0(f.part)) + " vượt số khách cần trả hiện tại " + money(cap) + " – sửa lại số, app không tự đổi";
    return "";
  }
  /** QR cho bản gửi: tính theo số cần trả hiện tại; hết nợ thì bỏ QR; trả một phần vượt mốc → không tạo QR, báo lỗi */
  function stmtQR(f, s) {
    var d = ensure(), cap = qrCap(s.cust, s.scope, f.ids), acc = QG.byId(d.biz.accts, f.acct);
    if (f.qr === "off" || !acc) return null;
    var kind = f.qr === "full" || f.qr === "part" ? f.qr : "noamt";       // toàn bộ / một phần / QR không điền số
    if (cap === 0) return { none: true, acc: acc, kind: "none", needAt: 0 };   // trả trước đủ bù / hết nợ: bỏ mọi QR thanh toán
    if (f.qr === "part" && partErr(f, cap)) return { err: partErr(f, cap), acc: acc, amt: 0 };
    var amt = f.qr === "full" ? cap : f.qr === "part" ? r0(f.part) : 0;
    if ((f.qr === "full" || f.qr === "part") && !(amt > 0)) return { none: true, acc: acc, kind: "none", needAt: cap };
    var q = QB.vietqr({ bin: acc.bin, acct: acc.no, amount: amt, purpose: f._purpose || "" });
    return q.ok ? { acc: acc, amt: amt, payload: q.payload, purpose: q.purpose, kind: kind, needAt: cap, req: amt } : { err: q.err, acc: acc, amt: amt };
  }
  /** MỘT cách tính dùng chung cho bản thẻ, chữ sao chép / Zalo, PDF, ảnh và QR:
   *  cần chuyển thêm = nợ theo đơn − trả trước chưa cấn; số đề nghị lần này = số trên QR (có thể là một phần). */
  function stmtPay(s, qr) {
    var owe = Math.max(0, r0(s.tot.bal)), cr = Math.max(0, r0(s.credit)), need = Math.max(0, owe - cr);
    var ask = qr && !qr.none && qr.payload && qr.amt > 0 ? r0(qr.amt) : 0, per = s.scope === "period";
    var oweL = s.scope === "sel" ? "Nợ các đơn được chọn" : "Nợ theo đơn";
    var L = [];                                                    // [nhãn, giá trị, kiểu]
    if (per) {
      if (ask) L.push(["head", "Đề nghị chuyển lần này", money(ask)], ["sub", "Tính theo số nợ hiện tại (sau ngày chốt kỳ có thể đã thay đổi)", ""]);
    } else if (need > 0) {
      L.push(["head", "Còn phải chuyển", money(need)]);
      if (cr > 0) L.push(["sub", oweL + " " + money(owe) + " − Trả trước chưa cấn " + money(cr) + " = Còn phải chuyển " + money(need), ""]);
      if (ask && ask < need) L.push(["ask", "Đề nghị chuyển lần này", money(ask)], ["sub", "Một phần của số còn phải chuyển " + money(need), ""]);
    } else {
      L.push(["head", "Không cần chuyển thêm", ""]);
      if (owe > 0 && cr > 0) L.push(["sub", oweL + " " + money(owe) + " − Trả trước chưa cấn " + money(cr) + (cr > owe ? " → quý khách còn dư " + money(cr - owe) : ""), ""]);
      else L.push(["sub", "Các đơn đã thanh toán đủ. Cảm ơn quý khách!", ""]);
    }
    return { owe: owe, cr: cr, need: need, ask: ask, per: per, lines: L };
  }
  function payHtml(P, cls) {
    if (!P.lines.length) return "";
    return '<div class="' + cls + '">' + P.lines.map(function (l) {
      return l[0] === "head" ? '<div class="ph"><span>' + l[1] + "</span><b>" + l[2] + "</b></div>" : l[0] === "ask" ? '<div class="pa"><span>' + l[1] + "</span><b>" + l[2] + "</b></div>" : '<div class="ps">' + esc(l[1]) + "</div>";
    }).join("") + "</div>";
  }
  /** Cách xem trước: thẻ (trong app) · ảnh gửi Zalo · PDF – 2 kiểu sau là ĐÚNG tài liệu sẽ xuất */
  function pvMode() { return S.pvMode || (S.pvPdf ? "pdf" : "card"); }
  function pvToggle(p) {
    var m = pvMode();
    return '<span class="pvseg">' + [["card", "Thẻ"], ["png", "Ảnh Zalo"], ["pdf", "PDF"]].map(function (x) { return '<button class="' + (m === x[0] ? "on" : "") + '" data-a="pvSet" data-v="' + x[0] + '">' + x[1] + "</button>"; }).join("") + "</span>";
  }
  A.pvSet = function (d) { S.pvMode = d.v; S.pvPdf = d.v === "pdf"; G.renderTop(false); };
  A.pvPdf = function () { A.pvSet({ v: pvMode() === "pdf" ? "card" : "pdf" }); };      // nhớ cách xem anh chọn
  /** Khung xem trước: tài liệu thật (cùng CSS với bản xuất) dựng ở khổ thật, thu nhỏ vừa màn hình */
  function pvFrame(body) {
    var w = pvMode() === "png" ? PNG_W : 720;
    setTimeout(fitPv, 0);
    return '<div class="pvbox" data-w="' + w + '"><iframe class="pvf" title="Bản xem trước" scrolling="no" srcdoc="' + esc(docOf(body)) + '"></iframe></div>';
  }
  var PNG_W = 440;                                   // khổ ảnh gửi Zalo (px CSS) – Android dựng đúng khổ này
  function docOf(body) { return "<!DOCTYPE html><html lang=\"vi\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><style>" + STM_CSS + "</style></head><body>" + body + "</body></html>"; }
  /** Bản xem trên điện thoại: mỗi đơn một thẻ, chữ cỡ thường (bảng đầy đủ dành cho PDF) */
  function stmtCards(c, f, s, snap) {
    var d = ensure(), b = d.biz, code = snap ? snap.code : "(cấp khi chốt)", at = snap ? new Date(snap.at) : new Date();
    f._purpose = snap ? "" : qrPurposeOf(c, code);
    var qr = snap ? snap.qr : stmtQR(f, s);
    var scopeT = s.scope === "period" ? "Đối soát " + dmy(s.from) + " – " + dmy(s.to) : s.scope === "sel" ? "Các đơn được chọn" : "Các đơn còn nợ";
    var kv = function (k, v, cls) { return '<div class="row between"><span class="muted">' + k + '</span><span class="' + (cls || "") + '">' + v + "</span></div>"; };
    var h = '<div class="stcards"><div class="card kv"><div class="row between"><b>' + esc(b.shop || "Cửa hàng") + '</b><span class="tiny muted">' + esc(code) + "</span></div>" +
      kv("Khách", esc(c.code + " · " + c.name)) + kv("Phạm vi", esc(scopeT)) + kv("Chốt lúc", at.toLocaleString("vi-VN")) + "</div>";
    var P = stmtPay(s, qr);
    h += payHtml(P, "card cpay");
    if (s.per) h += '<div class="card kv">' + kv("Dư đầu kỳ", money(s.per.open)) + kv("+ Bán phát sinh", money(s.per.sales + (s.per.openIn || 0))) + kv("− Giảm trừ", money(s.per.adj)) + kv("− Tiền đã phân bổ", money(s.per.alloc)) + kv("<b>= Dư cuối kỳ</b>", "<b>" + money(s.per.close) + "</b>") + "</div>";
    h += s.rows.map(function (r) {
      return '<div class="card kv stc"><div class="row between"><b>' + esc(r.code) + '</b><span class="tiny muted">' + dmy(r.date) + "</span></div>" + (r.desc || r.opening ? '<div class="small muted">' + esc(rowDesc(r, 60)) + "</div>" : "") +
        kv("Giá trị", money(r.value)) + kv("Đã trả", money(r.paid)) + kv("<b>Còn nợ</b>", "<b>" + money(r.bal) + "</b>", r.bal > 0 ? "amb" : "") + (r.due ? kv("Hạn trả", dmy(r.due)) : "") + "</div>";
    }).join("");
    h += '<div class="card kv sttot">' + kv(s.scope === "sel" ? "Tổng các đơn được chọn" : "Tổng giá trị", money(s.tot.value)) + kv("Đã trả", money(s.tot.paid)) + kv("<b>" + (s.scope === "sel" ? "Nợ các đơn được chọn" : "Nợ theo đơn") + "</b>", "<b>" + money(s.tot.bal) + "</b>") + (s.credit ? kv("Trả trước chưa cấn", "−" + money(s.credit)) : "") + "</div>";
    if (s.rcpts && s.rcpts.length) h += '<div class="cap">Tiền đã nhận trong kỳ</div>' + s.rcpts.map(function (r) { return '<div class="card kv">' + kv("<b>" + esc(r.code) + "</b> · " + dmy(r.date), money(r.amt)) + '<div class="small muted">' + (r.lines.map(function (l) { return esc(l.code) + " " + vnd(l.amt); }).join(", ") || "") + (r.free ? " · chưa phân bổ " + vnd(r.free) : "") + "</div></div>"; }).join("");
    if (s.refunds && s.refunds.length) h += '<div class="cap">Tiền đã hoàn cho khách' + (s.scope === "period" ? " trong kỳ" : "") + '</div>' + s.refunds.map(function (r) { return '<div class="card kv">' + kv("Hoàn · " + dmy(r.date) + (r.rcpt ? " · từ phiếu " + esc(r.rcpt) : ""), "−" + money(r.amt)) + "</div>"; }).join("");
    if (qr && qr.none) { /* không cần chuyển thêm: không QR */ }
    else if (qr && qr.acc) h += '<div class="card" style="display:flex;flex-direction:column;align-items:center;gap:6px">' + (qr.payload ? qrSvg(qr.payload, 200) : "") +
      '<div class="small" style="text-align:center;line-height:1.5">' + esc(qr.acc.bank) + " · <b>" + esc(qr.acc.no) + "</b><br>" + esc(qr.acc.name) + (qr.amt ? "<br>" + (P.ask && P.ask < P.need ? "Đề nghị chuyển lần này" : "Còn phải chuyển") + ": <b>" + money(qr.amt) + "</b>" : "<br>QR không điền sẵn số tiền") + (qr.purpose ? "<br>Nội dung: <b>" + esc(qr.purpose) + "</b>" : "") + "</div>" +
      (qr.err ? '<div class="mhint bad">' + esc(qr.err) + "</div>" : "") + "</div>";
    return h + "</div>";
  }
  /** Nội dung đơn trên bản gửi khách: không lặp "Nợ đầu kỳ" khi ghi chú đã ghi sẵn */
  function rowDesc(r, n) {
    var d = shortTxt(r.desc, n);
    if (!r.opening) return d;
    return /^no dau k/.test(QG.norm(d)) ? d : "Nợ đầu kỳ" + (d ? " · " + d : "");
  }
  /** Bản gửi khách (PDF / in / ảnh). Một bố cục tự co giãn:
   *  rộng ≥ 560px (A4, máy in) → bảng đầy đủ; hẹp (ảnh gửi Zalo, xem trên điện thoại) → mỗi đơn một thẻ.
   *  Số liệu lấy từ stmtPay() – cùng nguồn với thẻ, chữ Zalo và QR. */
  function stmtHtml(c, f, s, snap, preview) {
    var d = ensure(), b = d.biz, code = snap ? snap.code : "(cấp khi chốt)", at = snap ? new Date(snap.at) : new Date();
    var purpose = qrPurposeOf(c, code);
    f._purpose = snap ? "" : purpose;
    var qr = snap ? snap.qr : stmtQR(f, s);
    var per = s.scope === "period", sel = s.scope === "sel";
    var scopeT = per ? "Đối soát từ " + dmy(s.from) + " đến " + dmy(s.to) : sel ? "Các đơn được chọn (không phải toàn bộ công nợ)" : "Toàn bộ đơn còn nợ";
    var hasDue = s.rows.some(function (r) { return r.due; });
    var h = '<div class="stm"><div class="sh"><div class="shop"><b>' + esc(b.shop || "Cửa hàng") + "</b>" + (b.phone ? "<span>ĐT: " + esc(b.phone) + "</span>" : "") + '</div><div class="ttl"><b>' + (per ? "BẢNG ĐỐI SOÁT CÔNG NỢ" : "THÔNG BÁO CÔNG NỢ") + "</b><span>Mã: " + esc(code) + "</span></div></div>";
    h += '<div class="sc kvs"><div><span>Khách</span><b>' + esc(c.code) + " · " + esc(c.name) + "</b></div><div><span>Phạm vi</span><span>" + esc(scopeT) + "</span></div><div><span>Chốt lúc</span><span>" + at.toLocaleString("vi-VN") + "</span></div></div>";
    var P = stmtPay(s, qr);
    h += payHtml(P, "spay" + (P.need > 0 || P.ask ? "" : " ok"));
    if (s.per) h += '<div class="sct">Đối soát kỳ</div><table class="st sum"><tr><td>Dư đầu kỳ</td><td>' + fmt(s.per.open) + " đ</td></tr><tr><td>+ Bán phát sinh</td><td>" + fmt(s.per.sales) + " đ</td></tr>" + (s.per.openIn ? "<tr><td>+ Nợ cũ nhập sổ</td><td>" + fmt(s.per.openIn) + " đ</td></tr>" : "") + "<tr><td>− Giảm trừ</td><td>" + fmt(s.per.adj) + " đ</td></tr><tr><td>− Tiền đã phân bổ</td><td>" + fmt(s.per.alloc) + ' đ</td></tr><tr class="tot"><td>= Dư cuối kỳ</td><td>' + fmt(s.per.close) + " đ</td></tr></table>";
    // danh sách đơn: mỗi ô có nhãn (data-l) để khổ hẹp hiện dạng thẻ
    h += '<div class="sct">' + (sel ? "Các đơn được chọn" : "Chi tiết đơn") + " (" + s.rows.length + ")</div>";
    h += '<table class="st rows"><thead><tr><th>Đơn</th><th>Ngày</th><th>Nội dung</th><th class="n">Giá trị</th><th class="n">Đã trả</th><th class="n">Còn nợ</th>' + (hasDue ? "<th>Hạn</th>" : "") + "</tr></thead><tbody>" + s.rows.map(function (r) {
      return '<tr><td class="c1" data-l="Đơn"><b>' + esc(r.code) + '</b></td><td data-l="Ngày">' + dmy(r.date) + '</td><td class="ds" data-l="Nội dung">' + esc(rowDesc(r, 48)) + '</td><td class="n" data-l="Giá trị">' + fmt(r.value) + '</td><td class="n" data-l="Đã trả">' + fmt(r.paid) + '</td><td class="n bal" data-l="Còn nợ"><b>' + fmt(r.bal) + "</b></td>" + (hasDue ? '<td data-l="Hạn trả">' + (r.due ? dmy(r.due) : "") + "</td>" : "") + "</tr>";
    }).join("") + "</tbody></table>";
    // tổng: cùng chuỗi tính với ô Còn phải chuyển ở trên
    h += '<table class="st sum"><tr><td>' + (sel ? "Tổng giá trị các đơn được chọn" : "Tổng giá trị") + "</td><td>" + fmt(s.tot.value) + " đ</td></tr><tr><td>Đã trả</td><td>" + fmt(s.tot.paid) + ' đ</td></tr><tr class="tot"><td>' + (sel ? "Nợ các đơn được chọn" : "Nợ theo đơn") + "</td><td>" + fmt(s.tot.bal) + " đ</td></tr>" +
      (s.credit ? "<tr><td>Trả trước chưa cấn" + (P.per ? "" : " (đã trừ ở trên)") + "</td><td>−" + fmt(s.credit) + " đ</td></tr>" : "") + (!P.per ? '<tr class="tot hi"><td>' + (P.need > 0 ? "Còn phải chuyển" : "Không cần chuyển thêm") + "</td><td>" + fmt(P.need) + " đ</td></tr>" : "") + "</table>";
    if (s.rcpts && s.rcpts.length) h += '<div class="sct">Tiền đã nhận trong kỳ</div><table class="st rows"><thead><tr><th>Phiếu</th><th>Ngày</th><th class="n">Số tiền</th><th>Áp vào</th></tr></thead><tbody>' + s.rcpts.map(function (r) { return '<tr><td class="c1" data-l="Phiếu"><b>' + esc(r.code) + '</b></td><td data-l="Ngày">' + dmy(r.date) + '</td><td class="n" data-l="Số tiền">' + fmt(r.amt) + '</td><td data-l="Áp vào">' + (r.lines.map(function (l) { return esc(l.code) + " " + fmt(l.amt); }).join(", ") || "—") + (r.free ? " · chưa phân bổ " + fmt(r.free) : "") + "</td></tr>"; }).join("") + "</tbody></table>";
    if (s.refunds && s.refunds.length) h += '<div class="sct">Tiền đã hoàn cho khách' + (s.scope === "period" ? " trong kỳ" : "") + '</div><table class="st rows"><thead><tr><th>Ngày</th><th>Từ phiếu</th><th class="n">Số tiền</th></tr></thead><tbody>' + s.refunds.map(function (r) { return '<tr><td data-l="Ngày">' + dmy(r.date) + '</td><td data-l="Từ phiếu">' + esc(r.rcpt || "—") + '</td><td class="n" data-l="Số tiền">−' + fmt(r.amt) + "</td></tr>"; }).join("") + "</tbody></table>";
    if (qr && !qr.none && qr.acc) {
      var row = function (k, v) { return "<div><span>" + k + "</span>" + v + "</div>"; };
      h += '<div class="sq">' + (qr.payload ? '<div class="qrw">' + qrSvg(qr.payload, preview ? 150 : 180) + '<div class="qcap">Quét bằng app ngân hàng</div></div>' : "") + '<div class="qi"><div class="qh">Chuyển khoản</div>' +
        row("Ngân hàng", "<b>" + esc(qr.acc.bank) + "</b>") + row("Số tài khoản", '<b class="mono">' + esc(qr.acc.no) + "</b>") + row("Chủ tài khoản", "<b>" + esc(qr.acc.name) + "</b>") +
        (qr.amt ? '<div class="qamt">' + (P.ask && P.ask < P.need ? "Đề nghị chuyển lần này" : "Còn phải chuyển") + ': <b>' + fmt(qr.amt) + " đ</b></div>" : '<div class="qamt">Số tiền: theo thỏa thuận (QR không điền sẵn số tiền)</div>') +
        (qr.purpose ? row("Nội dung", '<b class="mono">' + esc(qr.purpose) + "</b>") : "") +
        '<div class="tiny">Khi quét, vui lòng kiểm tra tên người nhận trong app ngân hàng trước khi xác nhận.</div>' + (qr.err ? '<div class="tiny">' + esc(qr.err) + "</div>" : "") + "</div></div>";
    }
    h += '<div class="sf">Số liệu tại thời điểm chốt (' + at.toLocaleString("vi-VN") + "). Nếu quý khách đã thanh toán sau thời điểm này, vui lòng bỏ qua.</div></div>";
    return h;
  }
  function shortTxt(t, n) { t = String(t || ""); if (t.length <= n) return t; var c = t.slice(0, n), k = c.lastIndexOf(" "); return (k > n * 0.6 ? c.slice(0, k) : c) + "…"; }
  function qrPurposeOf(c, code) { return QB.qrPurpose("QG " + c.code + (code && code.indexOf("(") < 0 ? " " + code : "")); }
  var STM_CSS = "*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{font-family:-apple-system,Roboto,'Segoe UI',sans-serif;color:#111;margin:0;padding:18px;font-size:13px;line-height:1.45;background:#fff}.stm{max-width:760px;margin:auto}" +
    ".sh{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap;border-bottom:2px solid #08795B;padding-bottom:10px;margin-bottom:10px}.sh .shop{display:flex;flex-direction:column}.sh .shop b{font-size:19px}.sh .ttl{display:flex;flex-direction:column;align-items:flex-end;text-align:right}.sh .ttl b{font-size:14px;letter-spacing:.4px;color:#08795B}.sh span{color:#555;font-size:12px}" +
    ".kvs{display:flex;flex-direction:column;gap:3px;margin:8px 0}.kvs>div{display:flex;gap:10px}.kvs>div>span:first-child{flex:0 0 72px;color:#666}.kvs>div>*:last-child{min-width:0;overflow-wrap:anywhere}" +
    ".sct{font-weight:700;margin:14px 0 6px;font-size:13.5px}" +
    "table.st{width:100%;border-collapse:collapse;margin:6px 0}table.st td,table.st th{border:1px solid #c8c8c8;padding:6px 8px;text-align:left;vertical-align:top}table.st th{background:#f3f5f4;font-size:12px}table.st .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}table.st .c1{white-space:nowrap}table.st tr{page-break-inside:avoid;break-inside:avoid}thead{display:table-header-group}" +
    "table.sum td:last-child{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}table.sum td:first-child{color:#333}tr.tot td{font-weight:700;background:#f3f5f4}tr.hi td{background:#E0F3EC;color:#065443;font-size:14px}" +
    ".spay{border:0;border-left:6px solid #08795B;background:#E0F3EC;border-radius:10px;padding:12px 14px;margin:10px 0;page-break-inside:avoid}.spay.ok{border-left-color:#1E7F3A;background:#EAF6EC}.spay .ph,.spay .pa{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap}.spay .ph span{font-size:15px;font-weight:600;color:#065443}.spay .ph b{font-size:24px;white-space:nowrap;font-variant-numeric:tabular-nums;color:#065443}.spay .ps{font-size:12px;color:#444;margin-top:4px}.spay .pa{margin-top:8px;padding-top:8px;border-top:1px dashed #9cc9bb;font-size:13.5px}.spay .pa b{white-space:nowrap}" +
    ".sq{display:flex;gap:16px;align-items:center;border:1px solid #c8c8c8;border-radius:10px;padding:12px;margin-top:14px;page-break-inside:avoid;break-inside:avoid}.qrw{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:4px}.qrw svg{display:block}.qcap{font-size:11px;color:#555}.qi{flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:3px}.qi .qh{font-weight:700;font-size:14px;margin-bottom:2px}.qi>div>span{color:#666;display:inline-block;min-width:96px}.qi b{overflow-wrap:anywhere}.mono{letter-spacing:.3px}.qamt{margin:4px 0;padding:6px 8px;background:#E0F3EC;border-radius:6px}.qamt b{font-size:15px;white-space:nowrap}" +
    ".tiny{font-size:11px;color:#555}.sf{margin-top:14px;font-size:11.5px;color:#555;border-top:1px solid #e2e2e2;padding-top:8px}" +
    // khổ hẹp (ảnh gửi Zalo, mở trên điện thoại): mỗi đơn thành 1 thẻ, nhãn bên trái – không còn cột bị cắt
    "@media (max-width:560px){body{padding:14px;font-size:14px}.sh .ttl{align-items:flex-start;text-align:left}.sh{align-items:flex-start;flex-direction:column;gap:2px}" +
    "table.rows,table.rows tbody,table.rows tr,table.rows td{display:block;width:100%}table.rows thead{display:none}table.rows tr{border:1px solid #c8c8c8;border-radius:10px;margin:0 0 8px;padding:4px 0;overflow:hidden}table.rows td{border:0;display:flex;justify-content:space-between;gap:12px;padding:4px 12px;text-align:right}" +
    "table.rows td::before{content:attr(data-l);color:#666;text-align:left;flex:0 0 auto}table.rows td.c1{background:#f3f5f4;margin:-4px 0 4px;padding:7px 12px}table.rows td.ds{white-space:normal}table.rows td.bal{border-top:1px dashed #ddd;margin-top:2px;padding-top:6px}table.rows td:empty{display:none}" +
    ".sq{flex-direction:column;align-items:stretch}.qrw{align-self:center}.qi>div>span{min-width:110px}}";
  function stmtText(c, s, qr, code, at) {
    var L = [], b = ensure().biz;
    L.push((b.shop || "Cửa hàng") + " – " + (s.scope === "period" ? "Đối soát công nợ" : "Thông báo công nợ") + " " + code);
    L.push("Khách: " + c.code + " · " + c.name);
    L.push(s.scope === "period" ? "Kỳ " + dmy(s.from) + " – " + dmy(s.to) : s.scope === "sel" ? "Các đơn được chọn" : "Các đơn còn nợ");
    var P = stmtPay(s, qr);
    P.lines.forEach(function (l) { L.push(l[0] === "sub" ? "   " + l[1] : (l[0] === "head" ? "▶ " : "• ") + l[1] + (l[2] ? ": " + l[2] : "")); });
    if (s.per) L.push("Dư đầu " + fmt(s.per.open) + " + bán " + fmt(s.per.sales + s.per.openIn) + " − giảm trừ " + fmt(s.per.adj) + " − đã trả " + fmt(s.per.alloc) + " = dư cuối " + fmt(s.per.close) + "đ");
    s.rows.forEach(function (r) { if (r.bal) L.push("• " + r.code + " (" + dmy(r.date) + "): còn " + fmt(r.bal) + "đ" + (r.due ? ", hạn " + dmy(r.due) : "")); });
    (s.refunds || []).forEach(function (r) { L.push("• Đã hoàn " + fmt(r.amt) + "đ ngày " + dmy(r.date) + (r.rcpt ? " (từ phiếu " + r.rcpt + ")" : "")); });
    L.push((s.scope === "sel" ? "Nợ các đơn được chọn: " : "Nợ theo đơn: ") + fmt(s.tot.bal) + "đ" + (s.credit ? " · Trả trước chưa cấn: " + fmt(s.credit) + "đ" : ""));
    if (qr && !qr.none && qr.acc) L.push("Chuyển khoản: " + qr.acc.bank + " · " + qr.acc.no + " · " + qr.acc.name + (qr.amt ? " · " + (qr.amt < stmtPay(s, qr).need ? "Đề nghị chuyển lần này" : "Còn phải chuyển") + ": " + fmt(qr.amt) + "đ" : "") + (qr.purpose ? " · ND: " + qr.purpose : ""));
    L.push("Số liệu chốt lúc " + new Date(at).toLocaleString("vi-VN") + ". Nếu đã thanh toán sau thời điểm này, xin bỏ qua.");
    return L.join("\n");
  }
  /** Xem trước (màn này) KHÔNG khóa gì; chỉ khi người dùng xác nhận Phát hành mới lưu bản bất biến và khóa đơn / phiếu trong bản */
  A.stmtIssueAsk = function () {
    if (!top() || top().name !== "stmtForm") return;
    G.confirmBox("Phát hành bản này? Bản phát hành giữ nguyên số liệu, không sửa được. Các đơn và phiếu thu trong bản sẽ khóa sửa / xóa trực tiếp (kể cả trong hôm nay) – thay đổi sau đó dùng Điều chỉnh, rồi phát hành bản mới.", "Phát hành", function () { closeSheet(); A.stmtExport(); });
  };
  A.stmtSent = function () {
    var d = ensure(), s = QG.byId(d.stmts, top().p.id); if (!s) return;
    var before = s.sent; if (s.sent) delete s.sent; else s.sent = { date: QG.ymd(new Date()), ts: Date.now() };
    if (!save()) { if (before) s.sent = before; else delete s.sent; return; }
    G.renderTop(false); toast(s.sent ? "Đã đánh dấu: đã gửi khách ngày " + dmy(s.sent.date) : "Bỏ đánh dấu đã gửi");
  };
  A.stmtExport = function () {
    if (!top() || top().name !== "stmtForm") return;            // bấm 2 lần: trang đã đóng
    var t = top(), p = t.p, f = p.f, d = ensure(), c = cust(p.cust);
    if (f.scope === "sel" && !f.ids.length) return toast("Chọn ít nhất 1 đơn");
    if (f.scope === "period" && (!f.from || !f.to || f.from > f.to)) return toast("Kỳ đối soát không hợp lệ");
    var pe = partErr(f, qrCap(c.id, f.scope, f.ids)); if (pe) return toast(pe);
    // tính lại ngay trước khi chốt; lưu ảnh chụp số liệu – bản đã xuất không bị sửa âm thầm
    var s = stmtData(c.id, f), code = QB.nextCode(d, "ds", d.stmts), at = Date.now();
    f._purpose = qrPurposeOf(c, code);
    var qr = stmtQR(f, s);
    if (qr && qr.err) return toast(qr.err);
    var snap = { id: QG.uid("ds"), code: code, cust: c.id, at: at, issued: true, scope: f.scope, from: s.from, to: s.to, title: { open: "Nhắc nợ", sel: "Nhắc nợ (đơn chọn)", period: "Đối soát " + dmy(s.from) + "–" + dmy(s.to) }[f.scope], total: s.tot.bal, data: s, qr: qr };
    d.stmts.push(snap);
    if (!save()) { d.stmts.pop(); return; }
    pop(); push("stmtView", { id: snap.id });
  };
  A.openStmt = function (dd) { push("stmtView", { id: dd.v }); };
  PAGES.stmtView = function (p) {
    var d = ensure(), s = QG.byId(d.stmts, p.id), c = cust(s.cust);
    var h = '<div class="info">Bản ' + esc(s.code) + " đã phát hành lúc " + new Date(s.at).toLocaleString("vi-VN") + " – bất biến. Nếu tiền đã về hoặc đơn thay đổi, phát hành bản mới; bản này giữ nguyên.</div>";
    h += '<button class="item" data-a="stmtSent">' + '<span class="cbox' + (s.sent ? " on" : "") + '">' + (s.sent ? ico("check", 14) : "") + '</span><div class="grow"><div class="t">' + (s.sent ? "Đã gửi khách ngày " + dmy(s.sent.date) : "Chưa đánh dấu đã gửi") + '</div><div class="s">Đã xuất ≠ đã gửi: app không biết khách đã nhận hay chưa – tự đánh dấu sau khi gửi.</div></div></button>';
    var now = snapOwe(s);
    // so QR / số đề nghị chuyển của bản với số HIỆN cần chuyển (nợ theo đơn − trả trước chưa cấn), không so với nợ gộp
    var st = qrState(s);
    if (st.k === "paid") h += '<div class="mhint warnh" role="status" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start"><b>Đã thanh toán đủ – không dùng QR này để thu tiền.</b> QR trong bản cũ không ghi số tiền. Bản giữ nguyên làm lịch sử.<button class="btn" data-a="stmtNew">Tạo đối soát mới</button></div>';
    else if (st.k === "over") h += '<div class="mhint bad" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">QR trong bản này đòi ' + money(s.qr.amt) + " – hiện chỉ còn phải chuyển " + money(now) + ". Không nên gửi lại bản này." + '<button class="btn" data-a="stmtNew">Tạo bản mới theo số hiện tại</button></div>';
    else if (st.k === "fullDiff") h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:8px;align-items:flex-start">QR toàn bộ trong bản này là ' + money(s.qr.amt) + ", số còn phải chuyển hiện là " + money(now) + "." + '<button class="btn" data-a="stmtNew">Tạo bản mới theo số hiện tại</button></div>';
    else if (st.k === "note") h += '<div class="mhint">Số còn phải chuyển đã đổi: hiện ' + money(now) + " (lúc phát hành " + money(st.at) + "). " + (s.qr && s.qr.amt ? "QR đề nghị lần này " + money(s.qr.amt) + " vẫn dùng được." : "") + "</div>";
    h += '<div class="row between" style="padding:0 4px"><span class="tiny muted">Khách sẽ thấy</span>' + pvToggle(p) + "</div>";
    h += pvMode() !== "card" ? pvFrame(stmtHtml(c, {}, s.data, s, true)) : stmtCards(c, {}, s.data, s);
    if (s.qr && s.qr.payload && st.k !== "paid" && st.k !== "over" && now > 0) h += '<div class="card" style="display:flex;flex-direction:column;align-items:center;gap:6px"><div class="tiny muted">QR lớn – cho khách quét ngay trên màn hình</div><div class="bigqr">' + qrSvg(s.qr.payload, 240) + '</div><div class="small" style="text-align:center;line-height:1.45">' + esc(s.qr.acc.bank) + " · " + esc(s.qr.acc.no) + "<br>" + esc(s.qr.acc.name) + (s.qr.amt ? "<br><b>" + money(s.qr.amt) + "</b>" : "") + "</div></div>";
    h += '<div class="grid2"><button class="btn" data-a="stmtPdf">' + ico("link", 18) + 'Chia sẻ PDF</button><button class="btn tint" data-a="stmtPrint">' + ico("doc", 18) + "In / Lưu PDF</button></div>" +
      '<div class="grid2"><button class="btn out" data-a="stmtPng">Gửi dạng ảnh (Zalo)</button><button class="btn out" data-a="stmtCopy">Sao chép nội dung</button></div>' +
      '<button class="btn ghost" data-a="stmtShareText">Gửi dạng chữ</button>' +
      '<div class="tiny muted" style="padding:0 4px">Bản gửi không kèm ảnh, chứng từ, ghi chú nội bộ, SĐT/địa chỉ hay dữ liệu khách khác. Tạo PDF hay khách quét QR không làm giảm nợ – khi tiền thực về, bấm “Nhận tiền khách”.</div>';
    return layer(s.code + " · " + s.title, c.code + " · " + c.name, h);
  };
  function snapOwe(s) { return qrCap(s.cust, s.scope, s.scope === "sel" ? (s.data.rows || []).map(function (r) { return r.id; }) : null); }
  /** bản cũ có QR đòi nhiều hơn số đang nợ → cảnh báo trước khi gửi */
  /** Trạng thái QR của bản đã phát hành so với số HIỆN còn phải chuyển (không so với nợ gộp, không so "yêu cầu lần này" với nợ):
   *  over = QR đòi nhiều hơn số còn phải chuyển · fullDiff = QR toàn bộ lệch số hiện tại · note = số đổi nhưng QR vẫn hợp lệ · ok
   *  Dữ liệu cũ thiếu loại QR: chỉ cảnh báo chắc chắn khi số trên QR > số hiện cần chuyển. */
  function qrState(s) {
    var now = snapOwe(s), q = s.qr, at = q && q.needAt != null ? q.needAt : null;
    if (q && q.payload && !(q.amt > 0) && now <= 0) return { k: "paid", now: now };      // QR không ghi số tiền nhưng khách đã thanh toán đủ
    if (q && q.amt > 0 && q.amt > now) return { k: "over", now: now };
    if (q && q.amt > 0 && q.kind === "full" && q.amt !== now) return { k: "fullDiff", now: now };
    if (at != null && at !== now) return { k: "note", now: now, at: at };
    return { k: "ok", now: now };
  }
  function stale(s) { var k = qrState(s).k; return k === "over" || k === "fullDiff" || k === "paid"; }   // QR lệch số hiện cần chuyển (nhiều hơn hay ít hơn) → ưu tiên tạo bản mới
  /** Số bản đã phát hành đề nghị chuyển: số QR nếu có, nếu không = nợ theo đơn − trả trước chưa cấn lúc phát hành */
  function stmtNeed(s) { return s.qr && s.qr.amt ? s.qr.amt : Math.max(0, (s.total || 0) - ((s.data && s.data.credit) || 0)); }
  function guardSend(fn) {
    var s = curStmt();
    if (!stale(s)) return fn();
    if (qrState(s).k === "paid") return sheet("Khách đã thanh toán đủ", '<div class="small" style="line-height:1.5">Bản ' + esc(s.code) + " có QR <b>không ghi số tiền</b> – khách vẫn quét để chuyển được, dù hiện không còn phải chuyển gì. Bản này chỉ nên gửi làm lịch sử, không dùng để thu tiền.</div>" +
      '<div class="list"><button class="item" data-a="sheetFn" data-v="new"><div class="grow"><div class="t">Tạo đối soát mới (không có QR thu tiền)</div></div></button><button class="item" data-a="sheetFn" data-v="old"><div class="grow"><div class="t">Vẫn gửi bản lịch sử</div><div class="s">Kèm QR cũ không số tiền</div></div></button></div>',
      { "new": function () { closeSheet(); A.stmtNew(); }, old: function () { closeSheet(); fn(); } });
    sheet("QR cũ lệch số còn phải chuyển", '<div class="small" style="line-height:1.5">Bản ' + esc(s.code) + " có QR đòi <b>" + money(s.qr.amt) + "</b>, nhưng số hiện cần chuyển là <b>" + money(snapOwe(s)) + "</b> (nợ theo đơn − trả trước chưa cấn)." + (s.qr.amt > snapOwe(s) ? " Gửi lại bản này có thể làm khách chuyển thừa." : " Gửi lại bản này khách sẽ chuyển thiếu.") + "</div><div class=\"list\">" +
      '<button class="item" data-a="sheetFn" data-v="new"><div class="grow"><div class="t">Tạo nhắc nợ mới theo số hiện tại</div></div></button><button class="item" data-a="sheetFn" data-v="old"><div class="grow"><div class="t">Vẫn gửi bản cũ (đã chốt)</div></div></button></div>',
      { "new": function () { closeSheet(); A.stmtNew(); }, old: function () { closeSheet(); fn(); } });
  }
  A.stmtNew = function () { var s = curStmt(); pop(); A.newStmt({ v: "open", cust: s.cust }); };
  function stmtDoc(s) { var c = cust(s.cust); return docOf(stmtHtml(c, {}, s.data, s, false)).replace("<style>", "<title>" + esc(s.code) + "</title><style>"); }
  function curStmt() { return QG.byId(ensure().stmts, top().p.id); }
  A.stmtPdf = function () { guardSend(stmtPdf0); };
  function stmtPdf0() {
    var s = curStmt(), name = s.code + "_" + cust(s.cust).code + ".pdf";
    if (window.Q && Q.makePdf) { Q.makePdf(stmtDoc(s), name); toast("Đang tạo PDF…"); } else toast("Chỉ dùng được trên điện thoại");
  };
  window.onPdf = function (ok, name, err) {
    if (!ok) return toast("Chưa tạo được PDF (" + (err || "lỗi") + ") – dùng “In / Lưu PDF”");
    try { Q.shareFile(name, "application/pdf"); } catch (e) { toast("Đã tạo " + name); }
  };
  A.stmtPng = function () { guardSend(stmtPng0); };
  function stmtPng0() {
    var s = curStmt(), name = s.code + "_" + cust(s.cust).code + ".png";
    if (window.Q && Q.makePng) { Q.makePng(stmtDoc(s), name); toast("Đang tạo ảnh…"); } else toast("Chỉ dùng được trên điện thoại");
  };
  window.onPng = function (ok, name, err) {
    if (!ok) return toast("Chưa tạo được ảnh (" + (err || "lỗi") + ") – dùng Sao chép nội dung");
    try { Q.shareFile(name, "image/png"); } catch (e) { toast("Đã tạo " + name); }
  };
  A.stmtPrint = function () { guardSend(function () { var s = curStmt(); if (window.Q && Q.printHtml) Q.printHtml(stmtDoc(s), s.code); else window.print(); }); };
  A.stmtCopy = function () { guardSend(stmtCopy0); };
  function stmtCopy0() {
    var s = curStmt(), txt = stmtText(cust(s.cust), s.data, s.qr, s.code, s.at);
    if (window.Q && Q.copyText) { Q.copyText(txt); toast("Đã sao chép – dán vào Zalo"); }
    else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { toast("Đã sao chép"); });
  };
  A.stmtShareText = function () { guardSend(function () { var s = curStmt(); if (window.Q && Q.shareText) Q.shareText(stmtText(cust(s.cust), s.data, s.qr, s.code, s.at)); }); };
  /** bản xem trước giữ đúng bố cục A4 (rộng 600px) và thu nhỏ vừa màn hình */
  function fitPv() {
    document.querySelectorAll(".pvbox[data-w]").forEach(function (b) {
      var fr = b.querySelector("iframe.pvf"); if (!fr) return;
      var W = +b.getAttribute("data-w"), fit = function () {
        var k = Math.min(1, b.clientWidth / W), doc = fr.contentDocument, hh = doc && doc.documentElement ? doc.documentElement.scrollHeight : 0;
        fr.style.width = W + "px"; fr.style.transform = "scale(" + k + ")";
        if (hh) { fr.style.height = hh + "px"; b.style.height = Math.ceil(hh * k) + "px"; }
      };
      fr.onload = fit; fit();
    });
  }
  /* ---- gửi chứng từ: chọn từng tệp, xem trước ---- */
  function sendFiles(o) {
    var fs = o.files || []; if (!fs.length) return toast("Đơn chưa có tệp");
    var sel = {}, hs = { go: function () { var names = fs.filter(function (x, i) { return sel[i]; }).map(function (x) { return x.file; }); if (!names.length) return toast("Chọn ít nhất 1 tệp"); closeSheet(); if (window.Q && Q.shareFiles) Q.shareFiles(JSON.stringify(names)); } };
    var h = '<div class="small muted">Mặc định không gửi tệp nội bộ. Chọn đúng tệp muốn gửi khách:</div><div class="thumbs">' + fs.map(function (x, i) { hs["t" + i] = function () { sel[i] = !sel[i]; var b = document.querySelector('#sheet [data-v="t' + i + '"]'); if (b) b.classList.toggle("sel", !!sel[i]); }; return '<button class="thumb selthumb" data-a="sheetFn" data-v="t' + i + '">' + (/^image/.test(x.mime) ? '<img src="' + esc(G.fileUrl(x.file)) + '" alt="">' : ico("doc", 22) + "<br>PDF") + '<span class="tiny">' + esc(FKIND[x.kind || "other"]) + "</span></button>"; }).join("") + '</div><button class="btn" data-a="sheetFn" data-v="go">Gửi tệp đã chọn</button>';
    sheet("Gửi chứng từ", h, hs);
  }

  /* ======================= Chi kinh doanh & chuyển nội bộ ======================= */
  A.newBizExp = function () { push("bizExp", { f: { amt: 0, date: td(), cat: ensure().biz.cats[0], note: "", files: [] }, idem: idem() }); };
  A.editBizExp = function (dd) { var e = QG.byId(ensure().bizExps, dd.v); if (e) push("bizExp", { id: e.id, f: { amt: e.amt, date: e.date, cat: e.cat, note: e.note || "", files: (e.files || []).slice() } }); };
  PAGES.bizExp = function (p) {
    var d = ensure(), f = p.f, h = '<div class="money"><label class="lab" for="amt">Số tiền</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    h += '<div class="f"><div class="lab">Loại chi kinh doanh</div><div class="chips">' + d.biz.cats.map(function (k) { return '<button class="chip' + (f.cat === k ? " sel" : "") + '" data-a="fset" data-k="cat" data-v="' + esc(k) + '">' + esc(k) + "</button>"; }).join("") + '<button class="chip add" data-a="bizCatAdd">+ Thêm</button></div></div>';
    h += '<div class="grid2"><div class="f"><label class="lab" for="bdate">Ngày</label><input class="in" type="date" id="bdate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="bnote">Ghi chú</label><input class="in" id="bnote" data-f="note" value="' + esc(f.note) + '"></div></div>';
    h += '<div class="tiny muted" style="padding:0 4px">Ghi vào sổ Kinh doanh – không tính vào chi tiêu gia đình.</div>';
    return layer(p.id ? "Sửa chi kinh doanh" : "Chi kinh doanh", "", h, (p.id ? '<button class="btn ghost danger" data-a="delBizExp">Xóa</button>' : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveBizExp">Lưu</button>');
  };
  A.bizCatAdd = function () { G.promptBox("Loại chi kinh doanh", "Tên", "", function (v) { v = String(v || "").trim(); if (!v) return; var d = ensure(); if (d.biz.cats.indexOf(v) < 0) d.biz.cats.push(v); top().p.f.cat = v; save(); G.renderTop(false); }); };
  A.saveBizExp = function () {
    if (!top() || top().name !== "bizExp") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(); if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg);
    if (!(f.amt > 0)) return toast("Nhập số tiền"); if (f.date > td()) return toast("Ngày chưa tới");
    if (p.idem && d.bizExps.some(function (e) { return e.idem === p.idem; })) { pop(); return; }
    var e = p.id ? QG.byId(d.bizExps, p.id) : null; if (!e) { e = { id: QG.uid("bx"), ts: Date.now(), idem: p.idem || "" }; d.bizExps.push(e); }
    e.amt = r0(f.amt); e.date = f.date; e.cat = f.cat; e.note = f.note || ""; e.files = f.files || [];
    p.saving = true; if (!save()) { p.saving = false; return; } pop(); G.renderTop(false); toast("Đã ghi chi kinh doanh " + money(e.amt));
  };
  A.delBizExp = function () { var id = top().p.id; G.confirmBox("Xóa khoản chi kinh doanh này?", "Xóa", function () { var d = ensure(); d.bizExps = d.bizExps.filter(function (e) { return e.id !== id; }); if (!save()) return; closeSheet(); pop(); }, true); };
  A.newXfer = function () { closeSheet(); push("xfer", { f: { dir: "toFam", amt: 0, date: td(), note: "" }, idem: idem() }); };
  PAGES.xfer = function (p) {
    var f = p.f, h = '<div class="seg"><button class="' + (f.dir === "toFam" ? "on" : "") + '" data-a="fset" data-k="dir" data-v="toFam">Kinh doanh → Gia đình</button><button class="' + (f.dir === "toBiz" ? "on" : "") + '" data-a="fset" data-k="dir" data-v="toBiz">Gia đình → Kinh doanh</button></div>';
    h += '<div class="money"><label class="lab" for="amt">Số tiền</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    h += '<div class="grid2"><div class="f"><label class="lab" for="xdate">Ngày</label><input class="in" type="date" id="xdate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="xnote">Ghi chú</label><input class="in" id="xnote" data-f="note" value="' + esc(f.note) + '"></div></div>';
    h += '<div class="info">Chuyển nội bộ giữa hai sổ: không phải doanh thu, không phải lương, không phải chi tiêu.</div>';
    return layer("Chuyển nội bộ", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveXfer">Lưu</button>');
  };
  A.saveXfer = function () {
    if (!top() || top().name !== "xfer") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(); if (p.saving) return;
    var me = G.moneyErr(f); if (me) return toast(me.msg); if (!(f.amt > 0)) return toast("Nhập số tiền"); if (f.date > td()) return toast("Ngày chưa tới");
    if (p.idem && d.xfers.some(function (x) { return x.idem === p.idem; })) { pop(); return; }
    d.xfers.push({ id: QG.uid("cn"), dir: f.dir, amt: r0(f.amt), date: f.date, note: f.note || "", ts: Date.now(), idem: p.idem || "" });
    p.saving = true; if (!save()) { p.saving = false; return; } pop(); G.renderTop(false); toast("Đã ghi chuyển nội bộ " + money(f.amt) + " (không tính thu/chi)");
  };

  /* ======================= Hàng hóa (tùy chọn) ======================= */
  function itemsBody() {
    var d = ensure(), h = '<div class="grid2"><button class="btn" data-a="newItem">+ Mặt hàng</button><button class="btn tint" data-a="newStockIn">+ Phiếu nhập</button></div>';
    h += d.items.length ? '<div class="list">' + d.items.map(function (x) { return '<button class="item" data-a="editItem" data-v="' + x.id + '"><div class="grow"><div class="t">' + esc(x.code + " · " + x.name) + '</div><div class="s">' + esc(x.unit || "") + (x.price ? " · giá bán " + money(x.price) : "") + '</div></div><b class="amt">Tồn ' + QB.stock(d, x.id) + "</b></button>"; }).join("") + "</div>" : '<div class="empty">Chưa có mặt hàng</div>';
    var ins = d.stockIns.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    if (ins.length) h += '<div class="cap">Phiếu nhập · phải trả NCC ' + money(ins.reduce(function (t, p) { return t + QB.payable(p); }, 0)) + '</div><div class="list">' + ins.map(function (p) { return '<button class="item" data-a="openStockIn" data-v="' + p.id + '"><div class="grow"><div class="t">' + esc(p.code) + (p.supplier ? " · " + esc(p.supplier) : "") + (p.cancel ? " (đã hủy)" : "") + '</div><div class="s">' + dmy(p.date) + " · " + money(QB.stockInTotal(p)) + (QB.payable(p) ? " · còn nợ " + money(QB.payable(p)) : " · đã trả đủ") + "</div></div></button>"; }).join("") + "</div>";
    return h + '<div class="tiny muted" style="padding:0 4px">Đơn chỉ ghi tổng tiền không trừ kho. Chưa có giá vốn đầy đủ thì không gọi chênh lệch thu–chi là lợi nhuận.</div>';
  }
  A.newItem = function () { push("itemForm", { f: { code: "", name: "", unit: "cái", open: 0, price: 0 } }); };
  A.editItem = function (dd) { var x = QG.byId(ensure().items, dd.v); if (x) push("itemForm", { id: x.id, f: { code: x.code, name: x.name, unit: x.unit || "", open: x.open || 0, price: x.price || 0 } }); };
  PAGES.itemForm = function (p) {
    var f = p.f, h = '<div class="grid2"><div class="f"><label class="lab" for="icode">Mã (trống = tự cấp)</label><input class="in" id="icode" data-f="code" value="' + esc(f.code) + '"></div><div class="f"><label class="lab" for="iunit">Đơn vị</label><input class="in" id="iunit" data-f="unit" value="' + esc(f.unit) + '"></div></div>' +
      '<div class="f"><label class="lab" for="iname">Tên mặt hàng</label><input class="in" id="iname" data-f="name" value="' + esc(f.name) + '"></div>' +
      '<div class="grid2"><div class="f"><label class="lab" for="iopen">Tồn đầu</label><input class="in" id="iopen" inputmode="decimal" data-f="open" value="' + esc(f.open) + '"></div><div class="f"><label class="lab" for="iprice">Giá bán gợi ý</label><input class="in" id="iprice" inputmode="numeric" data-money="price" value="' + (f.price ? fmt(f.price) : "") + '"></div></div>';
    if (p.id) h += '<div class="info">Tồn hiện tại: ' + QB.stock(ensure(), p.id) + "</div>";
    return layer(p.id ? "Sửa mặt hàng" : "Mặt hàng mới", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveItem">Lưu</button>');
  };
  A.saveItem = function () {
    if (!top() || top().name !== "itemForm") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(), name = String(f.name || "").trim(); if (!name) return toast("Nhập tên");
    var code = String(f.code || "").trim().toUpperCase();
    if (code && d.items.some(function (x) { return x.id !== p.id && String(x.code).toUpperCase() === code; })) return toast("Mã " + code + " đã có");
    var x = p.id ? QG.byId(d.items, p.id) : null; if (!x) { x = { id: QG.uid("hh") }; d.items.push(x); }
    x.code = code || x.code || QB.nextCode(d, "hh", d.items); x.name = name; x.unit = f.unit || ""; x.open = +String(f.open).replace(",", ".") || 0; x.price = r0(f.price);
    if (!save()) return; pop(); G.renderTop(false);
  };
  A.newStockIn = function () { push("stockIn", { f: { date: td(), supplier: "", lines: [{ item: "", qty: 1, cost: 0 }], paid: 0, note: "" }, idem: idem() }); };
  PAGES.stockIn = function (p) {
    var d = ensure(), f = p.f, h = '<div class="grid2"><div class="f"><label class="lab" for="sdate">Ngày nhập</label><input class="in" type="date" id="sdate" data-f="date" data-r="1" max="' + td() + '" value="' + esc(f.date) + '"></div><div class="f"><label class="lab" for="ssup">Nhà cung cấp</label><input class="in" id="ssup" data-f="supplier" value="' + esc(f.supplier) + '"></div></div>';
    h += f.lines.map(function (l, i) { var it = QG.byId(d.items, l.item); return '<div class="oline"><button class="chip" data-a="siItem" data-v="' + i + '">' + esc(it ? it.code + " · " + it.name : "Chọn hàng") + '</button><input class="in" inputmode="decimal" data-sil="' + i + '" data-k="qty" value="' + esc(l.qty) + '" aria-label="Số lượng"><input class="in" inputmode="numeric" data-sil="' + i + '" data-k="cost" value="' + (l.cost ? fmt(l.cost) : "") + '" placeholder="Giá nhập" aria-label="Giá nhập"><button class="round" data-a="siRm" data-v="' + i + '" aria-label="Bỏ">' + ico("x", 16) + "</button></div>"; }).join("");
    h += '<button class="link" data-a="siAdd" style="align-self:flex-start">+ Thêm dòng</button>';
    var tot = QB.stockInTotal({ lines: f.lines });
    h += '<div class="grid2"><div class="f"><div class="lab">Tổng tiền hàng</div><div class="in" style="background:none;font-weight:700">' + money(tot) + '</div></div><div class="f"><label class="lab" for="spaid">Đã trả NCC</label><input class="in" id="spaid" inputmode="numeric" data-money="paid" value="' + (f.paid ? fmt(f.paid) : "") + '"></div></div>';
    h += '<div class="tiny muted" style="padding:0 4px">Nhập chưa trả: tăng tồn, không giảm tiền; phần còn nợ hiện ở Phải trả nhà cung cấp (tách khỏi khách nợ).</div>';
    return layer("Phiếu nhập", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveStockIn">Lưu</button>');
  };
  A.siAdd = function () { top().p.f.lines.push({ item: "", qty: 1, cost: 0 }); G.renderTop(false); };
  A.siRm = function (dd) { top().p.f.lines.splice(+dd.v, 1); G.renderTop(false); };
  A.siItem = function (dd) { var d = ensure(), l = top().p.f.lines[+dd.v], hs = {}; sheet("Chọn hàng", '<div class="list">' + d.items.map(function (x) { hs[x.id] = function () { closeSheet(); l.item = x.id; G.renderTop(false); }; return '<button class="item" data-a="sheetFn" data-v="' + x.id + '"><div class="grow t">' + esc(x.code + " · " + x.name) + "</div></button>"; }).join("") + "</div>", hs); };
  document.addEventListener("change", function (ev) {
    var i = ev.target.getAttribute && ev.target.getAttribute("data-sil"); if (i == null) return;
    var l = top().p.f.lines[+i], k = ev.target.getAttribute("data-k"), v = ev.target.value;
    if (k === "cost") { var r = QG.parseAmount(v); if (!r.ok) return toast(r.msg); l.cost = r.v; } else l.qty = +String(v).replace(",", ".") || 0;
    setTimeout(function () { G.renderTop(false); }, 0);
  });
  A.saveStockIn = function () {
    if (!top() || top().name !== "stockIn") return;            // bấm 2 lần: trang đã đóng
    var p = top().p, f = p.f, d = ensure(); if (p.saving) return;
    var lines = f.lines.filter(function (l) { return l.item && l.qty > 0; });
    if (!lines.length) return toast("Chọn hàng và số lượng"); if (f.date > td()) return toast("Ngày chưa tới");
    var tot = QB.stockInTotal({ lines: lines }); if (r0(f.paid) > tot) return toast("Đã trả lớn hơn tổng tiền hàng");
    if (p.idem && d.stockIns.some(function (x) { return x.idem === p.idem; })) { pop(); return; }
    var s = { id: QG.uid("pn"), code: QB.nextCode(d, "pn", d.stockIns), date: f.date, supplier: f.supplier || "", lines: lines.map(function (l) { return { item: l.item, qty: +l.qty, cost: r0(l.cost) }; }), pays: r0(f.paid) ? [{ id: QG.uid("tn"), date: f.date, amt: r0(f.paid) }] : [], ts: Date.now(), idem: p.idem || "" };
    d.stockIns.push(s); p.saving = true; if (!save()) { p.saving = false; d.stockIns.pop(); return; } pop(); G.renderTop(false); toast("Đã nhập " + s.code + (QB.payable(s) ? " · còn nợ NCC " + money(QB.payable(s)) : ""));
  };
  A.openStockIn = function (dd) {
    var d = ensure(), s = QG.byId(d.stockIns, dd.v), left = QB.payable(s);
    sheet(s.code, '<div class="small">' + dmy(s.date) + (s.supplier ? " · " + esc(s.supplier) : "") + " · tổng " + money(QB.stockInTotal(s)) + " · còn nợ " + money(left) + "</div>" + '<div class="list">' + (left ? '<button class="item" data-a="sheetFn" data-v="pay"><div class="grow t">Trả nhà cung cấp</div></button>' : "") + (!s.cancel ? '<button class="item" data-a="sheetFn" data-v="cancel"><div class="grow t" style="color:var(--red)">Hủy phiếu nhập (trừ lại tồn)</div></button>' : "") + "</div>", {
      pay: function () { closeSheet(); G.promptBox("Trả NCC", "Số tiền (≤ " + fmt(left) + "đ)", fmt(left), function (v) { var x = QG.parseAmount(v); if (!x.ok || x.v > left || !(x.v > 0)) return toast("Số tiền không hợp lệ"); s.pays.push({ id: QG.uid("tn"), date: td(), amt: x.v }); if (!save()) return; G.renderTop(false); toast("Đã ghi trả NCC " + money(x.v)); }); },
      cancel: function () { closeSheet(); G.confirmBox("Hủy " + s.code + "? Tồn kho trừ lại số đã nhập.", "Hủy phiếu", function () { s.cancel = { date: td() }; if (!save()) return; closeSheet(); G.renderTop(false); }, true); }
    });
  };

  /* ======================= Nhắc hạn trả theo từng đơn (riêng tư mặc định) ======================= */
  var origNotif = QG.notifications;
  QG.notifications = function (Dd, now) {
    var out = origNotif(Dd, now);
    try {
      if (!Dd.biz || (!Dd.biz.on && Dd.biz.remPause) || !Dd.orders) return out;
      var t = now || new Date(), hide = !Dd.biz.lockShow, hm = String(Dd.set.notifyAt || "08:00").split(":");
      Dd.orders.forEach(function (o) {
        if (!o.due) return;
        var b = QB.bal(Dd, o); if (b <= 0) return;                    // trả đủ / hủy → không nhắc; trả một phần → nhắc số còn lại
        [1, 0].forEach(function (k) {
          var dd = QG.parseD(o.due); dd.setDate(dd.getDate() - k);
          var at = new Date(dd.getFullYear(), dd.getMonth(), dd.getDate(), +hm[0] || 8, +hm[1] || 0).getTime();
          if (at <= t.getTime() || at - t.getTime() > 366 * 86400000) return;
          var c = o.cust ? QG.byId(Dd.custs, o.cust) : null;
          out.push({ key: "ord_" + o.id + "_" + o.due + "_" + k, at: at, title: hide ? (k ? "Ngày mai có khoản phải thu đến hạn" : "Có khoản phải thu đến hạn hôm nay") : (k ? "Mai đến hạn: " : "Đến hạn: ") + (c ? c.name : "Khách lẻ") + " · " + o.code,
            text: hide ? "Mở Quản Gia để xem" : "Còn " + fmt(b) + "đ", rid: "", ring: false });
        });
      });
    } catch (e) {}
    return out;
  };

  /* ======================= nháp cho form kinh doanh ======================= */
  /** Nháp đơn / phiếu thu / điều chỉnh: mô tả ngắn để anh nhận ra (nháp chỉ nằm trong máy, không vào sổ) */
  QBIZ.draftLabel = function (name, p) {
    var d = ensure(), f = p.f, c = f.cust ? cust(f.cust) : null, who = c ? c.name : (f.walkName ? f.walkName + " (khách lẻ)" : "chưa chọn khách");
    if (name === "orderForm" && p.id) { var oe = QG.byId(d.orders, p.id); return "Sửa đơn " + (oe ? oe.code : "") + " · " + money(orderGrossF(f)) + " · " + who; }
    if (name === "orderForm") { var t = orderGrossF(f); return (p.opening ? "Nợ cũ · " : "") + who + " · " + (t ? money(t) : "chưa có số tiền") + (r0(f.got) ? " · đã nhận " + money(f.got) : "") + ((f.files || []).length ? " · " + f.files.length + " tệp" : ""); }
    if (name === "rcptForm") return who + " · " + (r0(f.amt) ? money(f.amt) : "chưa có số tiền") + (f.ref ? " · " + f.ref : "");
    if (name === "adjForm") { var o = QG.byId(d.orders, p.id); return (o ? o.code + " · " : "") + ({ ret: "Trả hàng", disc: "Giảm giá", cancel: "Hủy đơn" }[f.kind] || "") + (r0(f.amt) ? " " + money(f.amt) : ""); }
    return "";
  };
  /** Nháp sửa đơn: đơn đã bị khóa (đối soát / tháng chốt / có điều chỉnh) hoặc đã thay đổi kể từ khi mở nháp → lý do; "" = mở được */
  /** Xung đột giữa nháp sửa đơn và đơn hiện có: khóa / đã đổi / nháp cũ không có dấu đối chiếu → lý do; "" = lưu được */
  function conflictWhy(p, o) {
    var d = ensure(), lk = QB.orderLock(d, o);
    if (lk.length) return "Đơn " + o.code + " đã khóa: " + lk.join("; ") + ".";
    if (!p.srcSig) return "Nháp này tạo từ phiên bản app cũ, không có thông tin để đối chiếu với đơn " + o.code + " hiện tại – không lưu đè.";
    if (p.srcSig !== orderSig(o)) return "Đơn " + o.code + " đã thay đổi kể từ khi anh mở nháp (hiện " + money(QB.value(o)) + ") – không lưu đè bằng nháp.";
    return "";
  }
  QBIZ.draftLock = function (name, p) {
    var d = ensure();
    if (name !== "orderForm" || !p.id) return "";
    var o = QG.byId(d.orders, p.id); if (!o) return "";
    return conflictWhy(p, o);
  };
  /** So sánh đơn hiện tại với nháp – hai cột cạnh nhau */
  QBIZ.draftCompare = function (name, p) {
    if (name !== "orderForm" || !p.id) return "";
    var o = QG.byId(ensure().orders, p.id); if (!o) return "";
    var f = p.f || {}, rows = [["Giá trị", money(QB.value(o)), money(orderGrossF(f))], ["Ngày bán", dmy(o.date), f.date ? dmy(f.date) : "—"], ["Nội dung", o.desc || "—", f.desc || "—"], ["Ghi chú", o.note || "—", f.note || "—"], ["Ảnh", (o.files || []).length + " tệp", (f.files || []).length + " tệp"]];
    return '<div class="dcmp"><div class="dch"><span></span><b>Đơn hiện tại</b><b>Nháp của anh</b></div>' + rows.map(function (r) { return '<div class="dcr' + (r[1] !== r[2] ? " diff" : "") + '"><span>' + r[0] + "</span><span>" + esc(r[1]) + "</span><span>" + esc(r[2]) + (r[1] !== r[2] ? " ≠" : "") + "</span></div>"; }).join("") + "</div>";
  };
  /** Màn CHỈ XEM nháp: không có nút Lưu */
  QBIZ.draftView = function (x) { push("draftView", { name: x.name, p: x.p, did: x.p.did }); };
  PAGES.draftView = function (pp) {
    var p = pp.p, f = p.f || {}, o = p.id ? QG.byId(ensure().orders, p.id) : null;
    var h = '<div class="mhint warnh">Chỉ xem – nháp không được lưu đè lên đơn đã thay đổi. Muốn áp lại phần nào, mở đơn hiện tại và nhập lại phần đó.</div>' + QBIZ.draftCompare(pp.name, p);
    if ((f.items || []).length) h += '<div class="card kv">' + f.items.filter(function (l) { return l.name || l.item; }).map(function (l) { return '<div class="row between"><span>' + esc(l.name || l.item) + " × " + (l.qty || 0) + "</span><span>" + money(r0((+l.qty || 0) * (+l.price || 0))) + "</span></div>"; }).join("") + "</div>";
    return layer("Nháp · " + (o ? o.code : "đơn"), "Chỉ xem", h, '<button class="btn ghost" data-a="back">Đóng (giữ nháp)</button>' + (o ? '<button class="btn grow" data-a="openOrder" data-v="' + o.id + '">Mở đơn hiện tại</button>' : ""));
  };
  function orderSig(o) { return JSON.stringify([o.date, o.total, o.items, o.disc, o.ship, (o.adjs || []).length, o.desc || "", o.due || "", o.invNo || "", o.note || "", o.warranty || "", (o.files || []).map(function (x) { return x.file; }), o.cust || "", (o.log || []).length]); }
  QBIZ.orderSig = orderSig;
  QBIZ.draftGone = function (name, p) { var f = p.f || {}; return !!(f.cust && !cust(f.cust)) || !!(name === "orderForm" && p.id && !QG.byId(ensure().orders, p.id)); };
  QBIZ.init = function () {}; QBIZ.stmtDoc = stmtDoc; QBIZ.stmtText = stmtText;
  G.renderTab(); G.schedule();
})();
