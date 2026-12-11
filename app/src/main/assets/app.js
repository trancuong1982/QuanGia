/* Quản Gia – giao diện */
(function () {
  "use strict";
  var QG = window.QG, V = window.QGVoice, Q = window.Q || null;
  if (window.__dark) document.body.classList.add("dark");

  /* =============================== dữ liệu =============================== */
  var D;
  function load() {
    var s = "";
    try { s = Q ? Q.load() : (localStorage.getItem("qg_data") || ""); } catch (e) {}
    try { D = s ? JSON.parse(s) : null; } catch (e) { D = null; }
    if (!D || !D.assets) D = QG.emptyData();
    ["assets", "cats", "exps", "rems", "docs"].forEach(function (k) { if (!Array.isArray(D[k])) D[k] = []; });
    if (!D.set) D.set = {};
  }
  var schedT = null;
  function save() {
    var s = JSON.stringify(D);
    var ok = true;
    try { if (Q) ok = Q.save(s); else localStorage.setItem("qg_data", s); } catch (e) { ok = false; }
    if (!ok) toast("Không lưu được dữ liệu!");
    clearTimeout(schedT);
    schedT = setTimeout(schedule, 400);
  }
  function schedule() {
    try { if (Q) Q.schedule(JSON.stringify(QG.notifications(D))); } catch (e) {}
  }

  /* =============================== tiện ích =============================== */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(sel) { return document.querySelector(sel); }
  var toastT;
  function toast(m) {
    var t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.remove("hide");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.add("hide"); }, 2600);
  }
  function money(n) { return QG.fmt(n) + " đ"; }
  function digits(s) { return +(String(s || "").replace(/[^\d]/g, "")) || 0; }
  function dec(s) { var v = parseFloat(String(s || "").replace(/\./g, "").replace(",", ".")); return isNaN(v) ? 0 : v; }
  var WD = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

  var P = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  var I = {
    back: P + '<path d="M15 5l-7 7 7 7"/></svg>', x: P + '<path d="M6 6l12 12M18 6L6 18"/></svg>', plus: P + '<path d="M12 5v14M5 12h14"/></svg>',
    edit: P + '<path d="M4 20h4L19 9l-4-4L4 16z"/></svg>', gear: P + '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>',
    chev: P + '<path d="M9 5l7 7-7 7"/></svg>', left: P + '<path d="M15 5l-7 7 7 7"/></svg>',
    house: P + '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    moto: P + '<circle cx="6" cy="17" r="3"/><circle cx="18" cy="17" r="3"/><path d="M9 17h6M6 14l3-6h5l4 9"/></svg>',
    car: P + '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
    device: P + '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/></svg>',
    member: P + '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    fuel: P + '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3"/></svg>',
    wrench: P + '<path d="M14 6a4 4 0 0 0-5 5l-6 6 3 3 6-6a4 4 0 0 0 5-5l-3 3-3-3z"/></svg>',
    doc: P + '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    shield: P + '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/></svg>',
    bolt: P + '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/></svg>', drop: P + '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/></svg>',
    school: P + '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/></svg>',
    cart: P + '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M3 4h2l2.5 11h11L21 7H6.5"/></svg>',
    tv: P + '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M9 2l3 3 3-3"/></svg>',
    tag: P + '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>',
    bell: P + '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4"/></svg>',
    moon: P + '<path d="M20 15A8 8 0 1 1 9 4a7 7 0 0 0 11 11z"/></svg>',
    camera: P + '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    image: P + '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/></svg>',
    phone: P + '<path d="M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    lock: P + '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    cloud: P + '<path d="M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 8a4.5 4.5 0 0 1 0 10z"/><path d="M12 11v6M9 14l3-3 3 3"/></svg>',
    download: P + '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>', list: P + '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    check: P + '<path d="M5 12l5 5L20 7"/></svg>', trash: P + '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/></svg>',
    info: P + '<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg>'
  };
  function ico(name, size) { var s = I[name] || I.tag; return size ? s.replace(/width="20" height="20"/, 'width="' + size + '" height="' + size + '"') : s; }
  function assetIcon(a) { return !a ? "tag" : a.type === "vehicle" ? (a.vkind === "car" ? "car" : "moto") : a.type; }
  function catIcon(c) {
    var n = QG.norm(c.name);
    if (c.fuel) return "fuel";
    if (/dien$|^dien\b/.test(n)) return "bolt";
    if (/nuoc/.test(n)) return "drop";
    if (/bao duong|sua|phu tung|bao tri|ve sinh/.test(n)) return "wrench";
    if (/bao hiem|dang kiem/.test(n)) return "shield";
    return { xe: "moto", nha: "house", tb: "device", hoc: "school", sinh: "cart", dv: "tv" }[c.g] || "tag";
  }

  /* =============================== điều hướng =============================== */
  var S = { tab: "home", month: QG.ym(new Date()), statMode: "alloc", statBy: "asset", aFilter: "all", eFilter: "all", stack: [] };
  var PAGES = {};

  function setTab(t) {
    S.tab = t;
    ["home", "assets", "exps", "stats"].forEach(function (x) { var b = $("#n-" + x); if (b) b.classList.toggle("on", x === t); });
    renderTab();
    $("#page").scrollTop = 0;
  }
  function renderTab() {
    var h = TABS[S.tab]();
    $("#page").innerHTML = h;
  }
  function push(name, p) {
    S.stack.push({ name: name, p: p || {} });
    renderTop(true);
  }
  function pop(n) {
    for (var i = 0; i < (n || 1); i++) S.stack.pop();
    renderTop(true);
    renderTab();
  }
  function top() { return S.stack[S.stack.length - 1]; }
  function renderTop(fresh) {
    var L = $("#layers");
    if (!S.stack.length) { L.innerHTML = ""; return; }
    var t = top();
    var st = 0, body = L.querySelector(".body");
    if (!fresh && body) st = body.scrollTop;
    var r = PAGES[t.name](t.p);
    L.innerHTML = '<div class="layer">' + r + "</div>";
    body = L.querySelector(".body");
    if (body && st) body.scrollTop = st;
  }
  function refresh() { if (S.stack.length) renderTop(false); else renderTab(); }
  function rerenderAll() { renderTab(); renderTop(false); }

  function layer(title, sub, body, foot, right) {
    return '<div class="top"><button class="round" data-a="back" aria-label="Quay lại">' + ico("back") + '</button>' +
      '<div class="grow"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub ell">' + esc(sub) + "</div>" : "") + "</div>" + (right || "") + "</div>" +
      '<div class="body"><div class="wrap" style="padding-top:8px">' + body + "</div></div>" + (foot ? '<div class="foot">' + foot + "</div>" : "");
  }

  /* ---- bảng chọn trượt lên ---- */
  var sheetCb = {};
  function sheet(title, html, handlers) {
    closeSheet();
    sheetCb = handlers || {};
    var bg = document.createElement("div"); bg.id = "sheetBg"; bg.setAttribute("data-a", "sheetClose");
    var s = document.createElement("div"); s.id = "sheet";
    s.innerHTML = '<div class="sh"><b>' + esc(title) + '</b><button class="round" data-a="sheetClose" aria-label="Đóng">' + ico("x") + "</button></div><div class=\"sb\">" + html + "</div>";
    document.body.appendChild(bg); document.body.appendChild(s);
  }
  function closeSheet() { var a = $("#sheet"), b = $("#sheetBg"); if (a) a.remove(); if (b) b.remove(); }
  function confirmBox(msg, okText, fn, danger) {
    sheet("Xác nhận", '<div class="small" style="line-height:1.5">' + esc(msg) + '</div><div class="row"><button class="btn ghost grow" data-a="sheetClose">Hủy</button><button class="btn grow' + (danger ? " danger" : "") + '" data-a="sheetFn" data-v="ok">' + esc(okText) + "</button></div>", { ok: fn });
  }

  /* =============================== phần dùng chung =============================== */
  function badge(level, text) { return '<span class="badge b-' + (level || "gray") + '">' + esc(text) + "</span>"; }
  function chips(list, cur, act, extra) {
    return '<div class="chips">' + list.map(function (o) {
      return '<button class="chip' + (o.v === cur ? " on" : "") + '" data-a="' + act + '" data-v="' + esc(o.v) + '"' + (extra || "") + ">" + esc(o.t) + "</button>";
    }).join("") + "</div>";
  }
  function upItem(u) {
    var a = QG.byId(D.assets, u.asset);
    var icon = u.kind === "warranty" ? "shield" : u.kind === "doc" ? "doc" : a ? assetIcon(a) : "bell";
    var cls = u.level === "red" ? "red" : u.level === "amber" ? "amber" : "";
    return '<button class="item" data-a="openUp" data-k="' + u.kind + '" data-v="' + esc(u.id) + '"><div class="ic ' + cls + '">' + ico(icon) + '</div><div class="grow"><div class="t">' +
      esc(u.title) + '</div><div class="s">' + esc(u.sub || "") + "</div></div>" + badge(u.level, u.text) + "</button>";
  }
  function expTitle(e) {
    var c = QG.catOf(D, e.cat), a = QG.byId(D.assets, e.asset);
    return c.name + (a ? " · " + a.name : "");
  }
  function expSub(e, m) {
    var bits = [];
    if (e.fuel && +e.fuel.liters) bits.push(QG.num1(+e.fuel.liters, 2) + " lít × " + QG.fmt(e.fuel.price));
    if (+e.odo) bits.push(QG.fmt(e.odo) + " km");
    var n = QG.monthsOf(e);
    if (n > 1) bits.push("Chia " + n + " tháng: " + QG.myLabel(e.from) + "–" + QG.myLabel(e.to));
    if (e.note) bits.push(e.note);
    if (e.files && e.files.length) bits.push(e.files.length + " ảnh/file");
    return bits.join(" · ");
  }
  function expItem(e, showDate, m, mode) {
    var c = QG.catOf(D, e.cat), g = QG.group(c.g);
    var amount = m ? QG.amtIn(e, m, mode) : e.amt;
    return '<button class="item" data-a="editExp" data-v="' + e.id + '"><div class="ic" style="background:' + g.color + '22;color:' + g.color + '">' + ico(catIcon(c)) +
      '</div><div class="grow"><div class="t ell">' + esc(expTitle(e)) + '</div><div class="s">' + esc((showDate ? QG.dmy(e.date) + " · " : "") + expSub(e)) +
      '</div></div><div class="amt">' + QG.fmt(amount) + (m && amount !== +e.amt ? '<div class="tiny muted">/ ' + QG.fmtShort(e.amt) + "</div>" : "") + "</div></button>";
  }
  function monthNav(m, act) {
    return '<div class="row between"><button class="round" data-a="' + act + '" data-v="-1" aria-label="Tháng trước">' + ico("left") + '</button><b style="font-size:16px">Tháng ' +
      (+m.slice(5)) + "/" + m.slice(0, 4) + '</b><button class="round" data-a="' + act + '" data-v="1" aria-label="Tháng sau">' + ico("chev") + "</button></div>";
  }
  function chart(m, mode, filter, act) {
    var ms = [], max = 1;
    for (var i = 5; i >= 0; i--) { var k = QG.ymAdd(m, -i), v = QG.monthTotal(D, k, mode, filter); ms.push({ m: k, v: v }); if (v > max) max = v; }
    return '<div class="chart">' + ms.map(function (x) {
      return '<button class="c' + (x.m === m ? " on" : "") + '"' + (act ? ' data-a="' + act + '" data-v="' + x.m + '"' : "") + ' aria-label="' + QG.myLabel(x.m) + ": " + QG.fmt(x.v) + ' đồng"><i style="height:' +
        Math.max(2, Math.round(x.v / max * 72)) + 'px"></i><span>T' + (+x.m.slice(5)) + "</span></button>";
    }).join("") + "</div>";
  }
  function pct(a, b) {
    if (!b) return "";
    var p = Math.round((a - b) / b * 100);
    return (p > 0 ? "+" : "") + p + "% so với T" + (+QG.ymAdd(S.month, -1).slice(5));
  }

  /* =============================== TAB: HÔM NAY =============================== */
  var TABS = {};
  TABS.home = function () {
    var now = new Date(), m = QG.ym(now);
    var tot = QG.monthTotal(D, m, "alloc"), prev = QG.monthTotal(D, QG.ymAdd(m, -1), "alloc");
    var byG = {};
    D.exps.forEach(function (e) { var v = QG.amtIn(e, m, "alloc"); if (v) { var g = QG.catOf(D, e.cat).g; byG[g] = (byG[g] || 0) + v; } });
    var gs = Object.keys(byG).sort(function (a, b) { return byG[b] - byG[a]; }).slice(0, 3);
    var ups = QG.upcoming(D, 60);
    var h = '<div class="wrap">';
    h += '<div class="row between"><div><div class="small muted">' + WD[now.getDay()] + ", " + QG.dmy(QG.ymd(now)) + " · " + esc(QG.lunarStr(now)) +
      '</div><h1 class="big">' + (D.set.name ? "Chào " + esc(D.set.name) : "Quản Gia") + '</h1></div><button class="round" data-a="settings" aria-label="Cài đặt">' + ico("gear") + "</button></div>";
    if (updBanner) h += '<button class="warn row" data-a="settings" style="border:0;text-align:left">' + ico("download") + "<span>" + esc(updBanner) + "</span></button>";
    h += '<button class="card hero" data-a="tab" data-v="stats" style="border:0;text-align:left;display:flex;flex-direction:column;gap:12px"><div class="row between" style="width:100%"><span class="small" style="opacity:.9">Chi phí tháng ' +
      (+m.slice(5)) + "</span>" + (prev ? '<span class="pill">' + esc(pct(tot, prev).replace(/ so với T\d+/, " so với T" + (+QG.ymAdd(m, -1).slice(5)))) + "</span>" : "") +
      '</div><div style="font-size:30px;font-weight:700;letter-spacing:-.5px">' + money(tot) + "</div>";
    if (gs.length) h += '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%">' + gs.map(function (g) {
      return '<div><div class="tiny" style="opacity:.85">' + esc(QG.group(g).name.split(" – ")[0]) + '</div><div style="font-weight:600">' + QG.fmtShort(byG[g]) + "</div></div>";
    }).join("") + "</div>";
    h += "</button>";
    if (!D.assets.length && !D.exps.length) {
      h += '<div class="card" style="display:flex;flex-direction:column;gap:12px"><b style="font-size:16px">Bắt đầu với Quản Gia</b><div class="small muted" style="line-height:1.5">Thêm nhà, xe, thiết bị và thành viên gia đình để app nhắc hạn và thống kê chi phí cho từng mục. Hoặc bấm nút micro và nói, ví dụ: “Đổ xăng 80 nghìn, giá 25 nghìn một lít”.</div>' +
        '<div class="grid2"><button class="btn sm" data-a="newAsset" data-v="house">+ Nhà</button><button class="btn sm" data-a="newAsset" data-v="vehicle">+ Xe</button><button class="btn sm" data-a="newAsset" data-v="device">+ Thiết bị</button><button class="btn sm" data-a="newAsset" data-v="member">+ Thành viên</button></div></div>';
    }
    h += '<div class="grid2"><button class="btn sm ghost" data-a="newExp">' + ico("plus", 18) + 'Chi phí</button><button class="btn sm ghost" data-a="newRem">' + ico("bell", 18) + "Nhắc việc</button></div>";
    h += '<div class="row between"><h2>Sắp đến hạn</h2><button class="link" data-a="remList">Tất cả nhắc việc</button></div>';
    h += ups.length ? '<div class="list">' + ups.slice(0, 12).map(upItem).join("") + "</div>" : '<div class="empty">Chưa có việc nào đến hạn trong 60 ngày tới.</div>';
    if (Q && !Q.notifOk() && D.rems.length) h += '<button class="warn" data-a="askNotif" style="border:0;text-align:left">Thông báo đang tắt nên app chưa nhắc được. Chạm để bật.</button>';
    return h + "</div>";
  };

  /* =============================== TAB: TÀI SẢN =============================== */
  TABS.assets = function () {
    var f = S.aFilter, h = '<div class="wrap">';
    h += '<div class="row between"><h1 class="big">Tài sản</h1><button class="btn sm" data-a="newAsset">+ Thêm tài sản</button></div>';
    var cnt = function (t) { return D.assets.filter(function (a) { return a.type === t; }).length; };
    h += '<div class="chips scroll">' + [["all", "Tất cả"], ["house", "Nhà"], ["vehicle", "Xe"], ["device", "Thiết bị"], ["member", "Thành viên"]].map(function (x) {
      return '<button class="chip' + (f === x[0] ? " on" : "") + '" data-a="aFilter" data-v="' + x[0] + '">' + x[1] + (x[0] !== "all" ? " · " + cnt(x[0]) : "") + "</button>";
    }).join("") + "</div>";
    if (!D.assets.length) h += '<div class="empty"><b>Chưa có tài sản nào</b>Bấm “+ Thêm tài sản” để thêm nhà, xe, thiết bị hoặc thành viên.</div>';
    ["house", "vehicle", "device", "member"].forEach(function (t) {
      if (f !== "all" && f !== t) return;
      var list = D.assets.filter(function (a) { return a.type === t; });
      if (!list.length) return;
      if (t === "device") list.sort(function (a, b) { return (a.wEnd || "9999") < (b.wEnd || "9999") ? -1 : 1; });
      h += '<div class="f"><div class="cap">' + QG.TYPES[t].many + "</div><div class=\"list\">" + list.map(assetRow).join("") + "</div></div>";
    });
    return h + "</div>";
  };
  function assetRow(a) {
    var sub = "", b = "";
    var m = QG.ym(new Date());
    var cost = 0;
    D.exps.forEach(function (e) { if (e.asset === a.id || QG.ownerOf(D, e) === a.id) cost += QG.amtIn(e, m, "alloc"); });
    if (a.type === "house") {
      var nd = D.assets.filter(function (x) { return x.house === a.id; }).length;
      sub = (nd ? nd + " thiết bị · " : "") + "T" + (+m.slice(5)) + ": " + money(cost);
    } else if (a.type === "vehicle") {
      var ef = QG.efficiency(D, a.id), od = QG.curOdo(D, a.id);
      sub = [od ? QG.fmt(od) + " km" : "", ef ? ef.text : "", cost ? "T" + (+m.slice(5)) + ": " + QG.fmtShort(cost) : ""].filter(Boolean).join(" · ");
    } else if (a.type === "device") {
      sub = [QG.assetName(D, a.house), a.room, a.wEnd ? "hết BH " + QG.dmy(a.wEnd) : ""].filter(Boolean).join(" · ");
      if (a.wEnd) {
        var d = QG.daysBetween(QG.today(), QG.parseD(a.wEnd));
        b = d < 0 ? badge("gray", "Hết BH") : d <= 60 ? badge(d <= 7 ? "red" : "amber", d + " ngày") : badge("green", Math.round(d / 30) + " tháng");
      }
    } else if (a.type === "member") {
      sub = [a.role, cost ? "T" + (+m.slice(5)) + ": " + money(cost) : ""].filter(Boolean).join(" · ");
    }
    if (!b) {
      var ups = QG.upcoming(D, 30).filter(function (u) { return u.asset === a.id && u.level !== "green"; });
      if (ups.length) b = badge(ups[0].level, ups.length > 1 ? ups.length + " sắp hạn" : ups[0].text);
    }
    var cls = a.type === "vehicle" ? "amber" : a.type === "member" ? "pur" : a.type === "device" ? "gray" : "";
    return '<button class="item" data-a="openAsset" data-v="' + a.id + '"><div class="ic ' + cls + '">' + ico(assetIcon(a)) + '</div><div class="grow"><div class="t ell">' + esc(a.name) +
      '</div><div class="s ell">' + esc(sub || QG.TYPES[a.type].name) + "</div></div>" + (b || ico("chev", 18)) + "</button>";
  }

  /* =============================== TAB: CHI PHÍ =============================== */
  TABS.exps = function () {
    var m = S.month, f = S.eFilter;
    var inMonth = D.exps.filter(function (e) { return (e.date || "").slice(0, 7) === m && (f === "all" || QG.catOf(D, e.cat).g === f); });
    inMonth.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0); });
    var flt = f === "all" ? null : function (e) { return QG.catOf(D, e.cat).g === f; };
    var cash = QG.monthTotal(D, m, "cash", flt), alloc = QG.monthTotal(D, m, "alloc", flt);
    var h = '<div class="wrap"><h1 class="big">Chi phí</h1>' + monthNav(m, "month");
    h += '<div class="card grid2"><div><div class="tiny muted">Tiền thực chi</div><div style="font-size:20px;font-weight:700">' + money(cash) + '</div></div><div><div class="tiny muted">Chi phí phân bổ</div><div style="font-size:20px;font-weight:700">' + money(alloc) + "</div></div></div>";
    h += '<div class="chips scroll">' + [{ id: "all", name: "Tất cả" }].concat(QG.GROUPS).map(function (g) {
      return '<button class="chip' + (f === g.id ? " on" : "") + '" data-a="eFilter" data-v="' + g.id + '">' + esc(g.name.split(" – ")[0]) + "</button>";
    }).join("") + "</div>";
    if (!inMonth.length) h += '<div class="empty"><b>Chưa có khoản chi nào trong tháng</b>Bấm “+ Thêm chi phí” hoặc nút micro để ghi nhanh.</div>';
    var day = "";
    inMonth.forEach(function (e) {
      if (e.date !== day) {
        if (day) h += "</div>";
        day = e.date;
        var d = QG.parseD(day);
        h += '<div class="cap" style="margin-top:4px">' + WD[d.getDay()] + ", " + QG.dmy(day) + '</div><div class="list">';
      }
      h += expItem(e, false);
    });
    if (day) h += "</div>";
    var others = D.exps.filter(function (e) { return (e.date || "").slice(0, 7) !== m && QG.amtIn(e, m, "alloc") > 0 && (!flt || flt(e)); });
    if (others.length) {
      h += '<div class="cap" style="margin-top:4px">Phân bổ từ tháng khác</div><div class="list">' + others.map(function (e) { return expItem(e, true, m, "alloc"); }).join("") + "</div>";
    }
    h += '<div style="height:60px"></div></div><button class="fab" data-a="newExp">' + ico("plus") + "Thêm chi phí</button>";
    return h;
  };

  /* =============================== TAB: THỐNG KÊ =============================== */
  function statRows(m, mode) {
    var rows = {}, add = function (k, name, icon, v, flt) { if (!rows[k]) rows[k] = { k: k, name: name, icon: icon, v: 0 }; rows[k].v += v; };
    D.exps.forEach(function (e) {
      var v = QG.amtIn(e, m, mode);
      if (!v) return;
      if (S.statBy === "asset") {
        var o = QG.ownerOf(D, e), a = QG.byId(D.assets, o);
        if (a) add("a:" + a.id, a.name, assetIcon(a), v);
        else { var g = QG.group(QG.catOf(D, e.cat).g); add("g:" + g.id, g.name, catIcon({ g: g.id, name: "" }), v); }
      } else {
        var c = QG.catOf(D, e.cat), gg = QG.group(c.g);
        add("g:" + gg.id, gg.name, catIcon({ g: gg.id, name: "" }), v);
      }
    });
    return Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return b.v - a.v; });
  }
  TABS.stats = function () {
    var m = S.month, mode = S.statMode;
    var tot = QG.monthTotal(D, m, mode), prev = QG.monthTotal(D, QG.ymAdd(m, -1), mode);
    var h = '<div class="wrap"><h1 class="big">Thống kê</h1>' + monthNav(m, "month");
    h += '<div class="seg"><button class="' + (mode === "alloc" ? "on" : "") + '" data-a="statMode" data-v="alloc">Theo phân bổ</button><button class="' + (mode === "cash" ? "on" : "") + '" data-a="statMode" data-v="cash">Theo tiền thực chi</button></div>';
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row between"><div><div class="small muted">Tổng chi tháng ' + (+m.slice(5)) +
      '</div><div style="font-size:26px;font-weight:700">' + money(tot) + '</div></div><span class="small" style="font-weight:600;color:' + (tot > prev ? "var(--red)" : "var(--grn)") + '">' + esc(prev ? pct(tot, prev) : "") + "</span></div>" + chart(m, mode, null, "pickMonth") + "</div>";
    h += '<div class="small muted" style="margin-top:-6px">' + (mode === "alloc" ? "Phân bổ: khoản đóng cho nhiều tháng được chia đều vào từng tháng → biết chi phí thật mỗi tháng." : "Thực chi: tính đúng số tiền đã trả trong tháng → biết dòng tiền.") + "</div>";
    h += '<div class="seg"><button class="' + (S.statBy === "asset" ? "on" : "") + '" data-a="statBy" data-v="asset">Theo tài sản</button><button class="' + (S.statBy === "group" ? "on" : "") + '" data-a="statBy" data-v="group">Theo nhóm chi phí</button></div>';
    var rows = statRows(m, mode);
    if (!rows.length) h += '<div class="empty">Chưa có chi phí trong tháng này.</div>';
    else h += '<div class="list">' + rows.map(function (r) {
      var p = tot ? Math.round(r.v / tot * 100) : 0;
      return '<button class="item" data-a="statOpen" data-v="' + esc(r.k) + '" style="flex-direction:column;align-items:stretch;gap:6px;padding:12px 0"><div class="row between"><span class="t ell">' + esc(r.name) +
        '</span><span class="amt">' + QG.fmt(r.v) + ' <span class="tiny muted">' + p + '%</span></span></div><div class="bar" style="height:6px"><i style="width:' + Math.max(2, p) + '%"></i></div></button>';
    }).join("") + "</div>";
    var vehicles = D.assets.filter(function (a) { return a.type === "vehicle"; });
    if (vehicles.length) {
      h += '<div class="cap">Mức tiêu hao nhiên liệu</div><div class="list">' + vehicles.map(function (a) {
        var ef = QG.efficiency(D, a.id), kd = QG.kmPerDay(D, a.id), fuel = 0;
        D.exps.forEach(function (e) { if (e.asset === a.id && e.fuel && (e.date || "").slice(0, 7) === m) fuel += +e.amt; });
        return '<button class="item" data-a="openAsset" data-v="' + a.id + '"><div class="ic amber">' + ico(assetIcon(a)) + '</div><div class="grow"><div class="t">' + esc(a.name) + '</div><div class="s">' +
          esc([ef ? "TB " + ef.text : "Cần ≥2 lần đổ có số km", kd ? "~" + QG.num1(kd, 0) + " km/ngày" : ""].filter(Boolean).join(" · ")) + '</div></div><div class="amt">' + QG.fmtShort(fuel) + '<div class="tiny muted">nhiên liệu</div></div></button>';
      }).join("") + "</div>";
    }
    return h + "</div>";
  };

  /* =============================== TRANG: CHI TIẾT TÀI SẢN =============================== */
  PAGES.asset = function (p) {
    var a = QG.byId(D.assets, p.id);
    if (!a) return layer("Không tìm thấy", "", '<div class="empty">Tài sản đã bị xóa.</div>');
    var tabs = a.type === "house" ? [["tb", "Thiết bị"], ["nhac", "Lịch nhắc"], ["ls", "Chi phí"], ["hs", "Hồ sơ"]]
      : a.type === "vehicle" ? [["nhac", "Lịch nhắc"], ["ls", "Lịch sử"], ["hs", "Hồ sơ"], ["tt", "Thông tin"]]
      : a.type === "device" ? [["tt", "Thông tin"], ["ls", "Sửa chữa"], ["hs", "Hồ sơ"], ["nhac", "Lịch nhắc"]]
      : [["ls", "Chi phí"], ["hs", "Hồ sơ"], ["nhac", "Lịch nhắc"], ["tt", "Thông tin"]];
    var tab = p.tab || tabs[0][0];
    var m = QG.ym(new Date()), cost = 0;
    D.exps.forEach(function (e) { if (e.asset === a.id || QG.ownerOf(D, e) === a.id) cost += QG.amtIn(e, m, "alloc"); });
    var sub = a.alias ? "Tên gọi tắt: “" + a.alias + "”" : QG.TYPES[a.type].name;
    if (a.type === "vehicle" && a.plate) sub += " · " + a.plate;
    if (a.type === "device") sub = [QG.assetName(D, a.house), a.room].filter(Boolean).join(" · ") || "Thiết bị";
    var h = "";
    if (a.type === "vehicle") {
      var ef = QG.efficiency(D, a.id), od = QG.curOdo(D, a.id);
      h += '<div class="card" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px"><div><div class="tiny muted">Đồng hồ</div><b>' + (od ? QG.fmt(od) + " km" : "—") +
        '</b></div><div><div class="tiny muted">Tiêu hao TB</div><b>' + (ef ? ef.text : "—") + '</b></div><div><div class="tiny muted">Chi phí T' + (+m.slice(5)) + "</div><b>" + QG.fmtShort(cost) + "</b></div></div>";
    } else if (a.type === "device") {
      h += '<button class="photo" data-a="' + (a.photo ? "viewImg" : "devPhoto") + '" data-v="' + esc(a.photo || "") + '">' + (a.photo ? '<img src="' + esc(fileUrl(a.photo)) + '" alt="Ảnh thiết bị">' : ico("camera", 28) + "Thêm ảnh thiết bị") + "</button>";
      if (a.wEnd) {
        var tot = a.buyDate ? QG.daysBetween(QG.parseD(a.buyDate), QG.parseD(a.wEnd)) : 0, left = QG.daysBetween(QG.today(), QG.parseD(a.wEnd));
        var pctLeft = tot > 0 ? Math.max(0, Math.min(100, Math.round(left / tot * 100))) : 0;
        var lv = left <= 7 ? "red" : left <= 60 ? "amber" : "green";
        h += '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="row between"><b>' + (left >= 0 ? "Còn bảo hành" : "Đã hết bảo hành") + "</b>" +
          badge(left < 0 ? "gray" : lv, left < 0 ? QG.dmy(a.wEnd) : left > 60 ? "Còn " + Math.round(left / 30) + " tháng" : "Còn " + left + " ngày") +
          '</div><div class="bar ' + (lv === "green" ? "" : lv) + '"><i style="width:' + pctLeft + '%"></i></div><div class="small muted">' + (a.wMonths ? a.wMonths + " tháng · " : "") + "hết hạn " + QG.dmy(a.wEnd) + " · tự nhắc trước 30 và 7 ngày</div></div>";
      }
    } else {
      h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row between"><div><div class="small muted">Chi phí tháng ' + (+m.slice(5)) + '</div><div style="font-size:24px;font-weight:700">' + money(cost) +
        "</div></div></div>" + chart(m, "alloc", function (e) { return e.asset === a.id || QG.ownerOf(D, e) === a.id; }) + "</div>";
    }
    h += '<div class="seg">' + tabs.map(function (t) { return '<button class="' + (t[0] === tab ? "on" : "") + '" data-a="aTab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
    h += ASSET_TABS[tab](a);
    var foot = a.type === "device" ? (a.hotline ? '<button class="btn out grow" data-a="dial" data-v="' + esc(a.hotline) + '">' + ico("phone", 18) + "Gọi bảo hành</button>" : "") + '<button class="btn grow" data-a="newExp" data-asset="' + a.id + '">+ Ghi sửa chữa</button>'
      : '<button class="btn grow" data-a="newExp" data-asset="' + a.id + '">' + ico("plus", 18) + "Ghi chi phí cho " + esc(a.type === "member" ? a.name : QG.TYPES[a.type].name.toLowerCase() + " này") + "</button>";
    return layer(a.name, sub, h, foot, '<button class="round" data-a="editAsset" data-v="' + a.id + '" aria-label="Sửa">' + ico("edit") + "</button>");
  };

  var ASSET_TABS = {
    nhac: function (a) {
      var rs = D.rems.filter(function (r) { return r.asset === a.id; });
      var h = "";
      if (rs.length) h += '<div class="list">' + rs.map(function (r) { return remRow(r); }).join("") + "</div>";
      else {
        var tpl = QG.templates(a);
        h += '<div class="empty">Chưa có lịch nhắc cho ' + esc(a.name) + "." + (tpl.length ? "" : "") + "</div>";
        if (tpl.length) h += '<button class="btn out" data-a="tplSheet" data-v="' + a.id + '">Chọn nhắc việc gợi ý</button>';
      }
      h += '<button class="dashed" data-a="newRem" data-asset="' + a.id + '">+ Thêm lịch nhắc</button>';
      return h;
    },
    ls: function (a) { return timeline(a); },
    hs: function (a) {
      var ds = D.docs.filter(function (d) { return d.asset === a.id; });
      var h = '<div class="row between"><div class="row small muted">' + (Q && Q.lockOn() ? ico("lock", 16) + "Đã khóa vân tay" : "") + '</div><button class="link" data-a="newDoc" data-asset="' + a.id + '">+ Thêm hồ sơ</button></div>';
      if (!ds.length) return h + '<div class="empty">Chưa lưu hồ sơ nào. Chụp ảnh hoặc chọn file PDF: ' + esc(QG.DOC_KINDS[a.type].slice(0, 3).join(", ").toLowerCase()) + "…</div>";
      return h + '<div class="docs">' + ds.map(function (d) {
        var f = (d.files || [])[0], img = f && /^image/.test(f.mime);
        return '<button class="doc" data-a="openDoc" data-v="' + d.id + '">' + (img ? '<img src="' + esc(fileUrl(f.file)) + '" alt="">' : ico("doc", 24)) +
          '<span class="ell" style="width:100%">' + esc(d.title) + '</span><span class="tiny muted">' + (d.expiry ? "Hạn " + QG.dmy(d.expiry) : (d.files || []).length + " file") + "</span></button>";
      }).join("") + "</div>";
    },
    tb: function (a) {
      var ds = D.assets.filter(function (x) { return x.type === "device" && x.house === a.id; });
      return (ds.length ? '<div class="list">' + ds.map(assetRow).join("") + "</div>" : '<div class="empty">Chưa có thiết bị trong ' + esc(a.name) + ".</div>") +
        '<button class="dashed" data-a="newAsset" data-v="device" data-house="' + a.id + '">+ Thêm thiết bị</button>';
    },
    tt: function (a) {
      var kv = [];
      if (a.type === "vehicle") kv = [["Loại", a.vkind === "car" ? "Ô tô" : "Xe máy"], ["Hãng / dòng xe", a.brand], ["Biển số", a.plate], ["Số km ban đầu", a.odo0 ? QG.fmt(a.odo0) + " km" : ""], ["Đi trung bình", QG.kmPerDay(D, a.id) ? QG.num1(QG.kmPerDay(D, a.id), 0) + " km/ngày" : ""]];
      if (a.type === "device") kv = [["Hãng / Model", [a.brand, a.model].filter(Boolean).join(" ")], ["Số serial", a.serial], ["Ngày mua", QG.dmy(a.buyDate)], ["Giá mua", a.price ? money(a.price) : ""],
        ["Nơi mua", a.store], ["Tổng đài bảo hành", a.hotline], ["Đã sửa chữa", (function () { var n = 0, s = 0; D.exps.forEach(function (e) { if (e.asset === a.id) { n++; s += +e.amt; } }); return n + " lần · " + money(s); })()]];
      if (a.type === "house") kv = [["Địa chỉ", a.address]];
      if (a.type === "member") kv = [["Quan hệ", a.role], ["Năm sinh", a.birth]];
      var h = '<div class="card kv">' + kv.map(function (x) { return '<div><div class="k">' + esc(x[0]) + '</div><div class="v">' + esc(x[1] || "—") + "</div></div>"; }).join("") + "</div>";
      if (a.note) h += '<div class="card small" style="white-space:pre-wrap">' + esc(a.note) + "</div>";
      return h;
    }
  };

  /** Lịch sử dạng dòng thời gian: thẻ tóm tắt mỗi tháng + từng khoản. */
  function timeline(a) {
    var list = D.exps.filter(function (e) { return e.asset === a.id || (a.type === "house" && QG.ownerOf(D, e) === a.id); })
      .slice().sort(function (x, y) { return x.date < y.date ? 1 : x.date > y.date ? -1 : 0; });
    if (!list.length) return '<div class="empty">Chưa có khoản chi nào. Bấm nút bên dưới để ghi.</div>';
    var months = [], byM = {};
    list.forEach(function (e) { var k = e.date.slice(0, 7); if (!byM[k]) { byM[k] = []; months.push(k); } byM[k].push(e); });
    var cur = QG.ym(new Date());
    var h = '<div class="tl"><div class="line"></div><div class="col">';
    months.slice(0, 18).forEach(function (k) {
      var es = byM[k], tot = 0, big = null;
      es.forEach(function (e) { tot += +e.amt; if (!big || +e.amt > +big.amt) big = e; });
      var prev = 0;
      list.forEach(function (e) { if (e.date.slice(0, 7) === QG.ymAdd(k, -1)) prev += +e.amt; });
      var notes = [];
      if (a.type === "vehicle") { var ef = QG.efficiency(D, a.id, k); if (ef) notes.push(ef.text); }
      var line2 = [];
      if (prev) { var p = Math.round((tot - prev) / prev * 100); line2.push((p >= 0 ? "Nhiều hơn " : "Ít hơn ") + "T" + (+QG.ymAdd(k, -1).slice(5)) + " " + Math.abs(p) + "%"); }
      if (es.length > 1 && big) line2.push("lớn nhất: " + QG.catOf(D, big.cat).name.toLowerCase() + " " + QG.fmtShort(big.amt));
      h += '<div class="mcard' + (k === cur ? " cur" : "") + '"><div class="cap" style="color:inherit">Tháng ' + (+k.slice(5)) + "/" + k.slice(0, 4) + '</div><div style="font-weight:700;margin-top:2px">' +
        money(tot) + (notes.length ? " · " + esc(notes.join(" · ")) : "") + '</div><div class="small muted">' + esc(line2.join(" · ")) + "</div></div>";
      es.forEach(function (e) {
        var c = QG.catOf(D, e.cat);
        h += '<button class="ent" data-a="editExp" data-v="' + e.id + '"><div class="dot">' + ico(catIcon(c), 16) + '</div><div class="grow"><div style="font-weight:600">' + esc(c.name + (a.type === "house" && e.asset !== a.id ? " · " + QG.assetName(D, e.asset) : "")) +
          '</div><div class="tiny muted">' + esc(expSub(e) || QG.group(c.g).name) + '</div></div><div style="text-align:right"><b>' + QG.fmt(e.amt) + '</b><div class="tiny muted">' + QG.dm(e.date) + "</div></div></button>";
      });
    });
    return h + "</div></div>";
  }

  function remRow(r) {
    var s = QG.remStatus(D, r);
    var lv = r.off ? "gray" : s.level;
    return '<button class="item" data-a="remSheet" data-v="' + r.id + '"><div class="ic ' + (lv === "red" ? "red" : lv === "amber" ? "amber" : lv === "gray" ? "gray" : "") + '">' + ico(r.rep === "km" ? "wrench" : /lunar/.test(r.rep) ? "moon" : "bell") +
      '</div><div class="grow"><div class="t">' + esc(r.title) + (r.asset && top() && top().name !== "asset" ? ' <span class="muted" style="font-weight:400">· ' + esc(QG.assetName(D, r.asset)) + "</span>" : "") + '</div><div class="s">' + esc(r.off ? "Đã tắt" : s.sub) +
      "</div>" + (r.rep === "km" && !r.off ? '<div class="bar ' + (lv === "green" ? "" : lv) + '" style="margin-top:6px"><i style="width:' + Math.max(0, Math.min(100, Math.round((1 - s.kmLeft / (+r.kmEvery || 1)) * 100))) + '%"></i></div>' : "") +
      "</div>" + (r.off ? "" : badge(lv, s.text)) + "</button>";
  }

  /* =============================== TRANG: DANH SÁCH NHẮC VIỆC =============================== */
  PAGES.rems = function () {
    var rs = D.rems.slice().sort(function (a, b) {
      var x = QG.remStatus(D, a), y = QG.remStatus(D, b);
      return (a.off ? 1 : 0) - (b.off ? 1 : 0) || (x.days == null ? 9999 : x.days) - (y.days == null ? 9999 : y.days);
    });
    var v = QG.virtualItems(D);
    var h = rs.length ? '<div class="list">' + rs.map(remRow).join("") + "</div>" : '<div class="empty"><b>Chưa có nhắc việc</b>Thêm nhắc đóng tiền, đăng kiểm, bảo dưỡng, ngày giỗ (âm lịch)…</div>';
    if (v.length) h += '<div class="cap">Tự động từ bảo hành & hồ sơ</div><div class="list">' + v.map(upItem).join("") + "</div>";
    return layer("Nhắc việc", rs.length + " lịch nhắc", h, '<button class="btn grow" data-a="newRem">' + ico("plus", 18) + "Thêm nhắc việc</button>");
  };

  /* =============================== TRANG: BIỂU MẪU CHI PHÍ =============================== */
  function catsOf(g) { return D.cats.filter(function (c) { return c.g === g && !c.hidden; }); }
  function assetsFor(g) {
    var G = QG.group(g);
    if (!G.at) return D.assets.slice();
    return D.assets.filter(function (a) { return a.type === G.at || (g === "tb" && a.type === "device"); });
  }
  function newExpDraft(preset) {
    var t = QG.ymd(new Date());
    var f = { amt: 0, g: "", cat: "", asset: "", date: t, multi: false, from: t.slice(0, 7), to: QG.ymAdd(t.slice(0, 7), 2), note: "", price: 0, odo: 0, files: [], remOn: false, remDate: "", before: [3], done: {} };
    if (preset) for (var k in preset) if (preset[k] != null && preset[k] !== "") f[k] = preset[k];
    if (f.asset && !f.g) { var a = QG.byId(D.assets, f.asset); if (a) f.g = { vehicle: "xe", house: "nha", device: "tb", member: "hoc" }[a.type]; }
    if (f.cat && !f.g) f.g = QG.catOf(D, f.cat).g;
    if (!f.g) f.g = "sinh";
    if (!f.cat) { var cs = catsOf(f.g); if (cs.length === 1) f.cat = cs[0].id; }
    if (f.asset === "" && f.g) { var as = assetsFor(f.g).filter(function (a) { var G = QG.group(f.g); return !G.at || a.type === G.at; }); if (as.length === 1 && QG.group(f.g).at) f.asset = as[0].id; }
    if (!f.price && f.asset && f.cat && QG.catOf(D, f.cat).fuel) {
      var log = QG.fuelLog(D, f.asset); if (log.length) f.price = +log[log.length - 1].e.fuel.price || 0;
    }
    return f;
  }
  PAGES.exp = function (p) {
    var f = p.f, editing = !!p.id;
    var G = QG.group(f.g), cat = f.cat ? QG.catOf(D, f.cat) : null;
    var h = "";
    if (p.heard) h += '<div class="info row" style="align-items:flex-start">' + ico("info", 18) + '<div><div class="tiny" style="font-weight:700">Anh vừa nói</div>“' + esc(p.heard) + "”</div></div>";
    h += '<div class="money"><label class="lab" for="amt">Số tiền</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:20px">đ</b></div></div>';
    h += '<div class="f"><div class="lab">Nhóm</div><div class="chips">' + QG.GROUPS.map(function (g) {
      return '<button class="chip' + (g.id === f.g ? " on" : "") + '" data-a="fset" data-k="g" data-v="' + g.id + '">' + esc(g.name) + "</button>";
    }).join("") + "</div></div>";
    h += '<div class="f"><div class="lab">Loại chi phí</div><div class="chips">' + catsOf(f.g).map(function (c) {
      return '<button class="chip' + (c.id === f.cat ? " sel" : "") + '" data-a="fset" data-k="cat" data-v="' + c.id + '">' + esc(c.name) + "</button>";
    }).join("") + '<button class="chip add" data-a="addCat" data-v="' + f.g + '">+ Thêm</button></div></div>';
    var as = assetsFor(f.g);
    if (G.at || as.length) {
      var label = { vehicle: "Ghi vào xe", house: "Ghi vào nhà", device: "Thiết bị", member: "Cho ai" }[G.at] || "Gắn vào tài sản (không bắt buộc)";
      var need = G.at && !G.opt && as.length > 1 && !f.asset;
      h += '<div class="f"><div class="row between"><div class="lab">' + label + "</div>" + (need ? '<span class="tiny" style="color:var(--amb)">Anh có ' + as.length + " mục – chọn 1</span>" : "") + '</div><div class="chips">' +
        as.map(function (a) { return '<button class="chip' + (a.id === f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="' + a.id + '">' + esc(a.name) + "</button>"; }).join("") +
        (!G.at || G.opt || !as.length ? '<button class="chip' + (!f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="">Không gắn</button>' : "") +
        (G.at ? '<button class="chip add" data-a="newAsset" data-v="' + G.at + '">+ Thêm</button>' : "") + "</div></div>";
    }
    var a = QG.byId(D.assets, f.asset);
    var isVeh = a && a.type === "vehicle";
    if (cat && cat.fuel) {
      var liters = f.price > 0 && f.amt > 0 ? f.amt / f.price : 0;
      var calc = "";
      if (liters) {
        calc = "Tự tính: <b>" + QG.num1(liters, 2) + " lít</b>";
        if (isVeh && f.odo) {
          var prevOdo = 0;
          QG.fuelLog(D, a.id).forEach(function (o) { if (o.e.id !== p.id && +o.e.odo < +f.odo && +o.e.odo > prevOdo) prevOdo = +o.e.odo; });
          if (prevOdo) {
            var dist = f.odo - prevOdo;
            calc += " · đi " + QG.fmt(dist) + " km từ lần đổ trước · <b>" + (a.vkind === "car" ? QG.num1(liters * 100 / dist) + " L/100km" : QG.num1(dist / liters, 0) + " km/lít") + "</b>";
          }
        }
      }
      h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="grid2"><div class="f"><label class="lab" for="price">Giá 1 lít (đ)</label><input class="in" id="price" inputmode="numeric" data-money="price" value="' +
        (f.price ? QG.fmt(f.price) : "") + '" placeholder="25.000"></div><div class="f"><label class="lab" for="odo">Số km đồng hồ</label><input class="in" id="odo" inputmode="numeric" data-money="odo" value="' + (f.odo ? QG.fmt(f.odo) : "") + '" placeholder="' + (isVeh && QG.curOdo(D, a.id) ? QG.fmt(QG.curOdo(D, a.id)) : "12.450") + '"></div></div>' +
        '<div class="info" id="fuelCalc"' + (calc ? "" : ' style="display:none"') + ">" + calc + "</div></div>";
    } else if (isVeh) {
      h += '<div class="f"><label class="lab" for="odo">Số km đồng hồ (nếu có)</label><input class="in" id="odo" inputmode="numeric" data-money="odo" value="' + (f.odo ? QG.fmt(f.odo) : "") + '" placeholder="' + (QG.curOdo(D, a.id) ? QG.fmt(QG.curOdo(D, a.id)) : "") + '"></div>';
    }
    // đánh dấu việc đã xong của tài sản này (thay nhớt, đăng kiểm…)
    if (a && !editing) {
      var rs = D.rems.filter(function (r) { return r.asset === a.id && !r.off; });
      if (rs.length) h += '<div class="f"><div class="lab">Đánh dấu việc đã làm (tự tính lại lần nhắc tới)</div><div class="chips">' + rs.map(function (r) {
        return '<button class="chip' + (f.done[r.id] ? " sel" : "") + '" data-a="fdone" data-v="' + r.id + '">' + (f.done[r.id] ? "✓ " : "") + esc(r.title) + "</button>";
      }).join("") + "</div></div>";
    }
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="lab">Khoản này tính cho</div><div class="seg"><button class="' + (!f.multi ? "on" : "") + '" data-a="fset" data-k="multi" data-v="0">1 tháng</button><button class="' + (f.multi ? "on" : "") + '" data-a="fset" data-k="multi" data-v="1">Nhiều tháng</button></div>';
    if (f.multi) {
      var n = QG.ymDiff(f.from, f.to) + 1;
      h += '<div class="grid2"><div class="f"><label class="lab" for="from">Từ tháng</label><input class="in" type="month" id="from" data-f="from" data-r="1" value="' + esc(f.from) + '"></div><div class="f"><label class="lab" for="to">Đến tháng</label><input class="in" type="month" id="to" data-f="to" data-r="1" value="' + esc(f.to) + '"></div></div>';
      h += n >= 1 ? '<div class="info"><b>' + n + " tháng</b> · tự chia <b>" + money(Math.floor((f.amt || 0) / n)) + "/tháng</b> vào thống kê " + QG.myLabel(f.from) + " → " + QG.myLabel(f.to) + "</div>" : '<div class="warn">Tháng kết thúc phải sau tháng bắt đầu.</div>';
    }
    h += '<div class="f"><label class="lab" for="date">Ngày trả tiền</label><input class="in" type="date" id="date" data-f="date" value="' + esc(f.date) + '"></div></div>';
    h += '<div class="f"><label class="lab" for="note">Ghi chú</label><input class="in" id="note" data-f="note" value="' + esc(f.note) + '" placeholder="Ví dụ: thay vòi sen phòng tắm"></div>';
    h += '<div class="f"><div class="lab">Ảnh hóa đơn / chứng từ</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return thumb(x, i, "fileRm"); }).join("") +
      '<button class="thumb" data-a="addFile" data-v="exp" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button></div></div>";
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="grow"><div style="font-weight:600">Nhắc lần đóng tiếp theo</div><div class="tiny muted">Bật nếu khoản này cần trả lại định kỳ</div></div><button class="switch' +
      (f.remOn ? " on" : "") + '" role="switch" aria-checked="' + (f.remOn ? "true" : "false") + '" aria-label="Nhắc" data-a="fset" data-k="remOn" data-v="' + (f.remOn ? "0" : "1") + '"><i></i></button></div>';
    if (f.remOn) {
      h += '<div class="f"><label class="lab" for="remDate">Ngày nhắc đóng</label><input class="in" type="date" id="remDate" data-f="remDate" value="' + esc(f.remDate || defRemDate(f)) + '"></div><div class="lab">Báo trước</div>' + beforeChips(f.before);
    }
    h += "</div>";
    var foot = (editing ? '<button class="btn danger" data-a="delExp" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveExp">Lưu chi phí</button>';
    return layer(editing ? "Sửa chi phí" : "Thêm chi phí", "", h, foot);
  };
  function defRemDate(f) {
    if (f.multi) { var d = QG.parseD(f.to + "-01"); d = new Date(d.getFullYear(), d.getMonth() + 1, 0); return QG.ymd(QG.addDays(d, -5)); }
    return QG.ymd(QG.addMonths(QG.parseD(f.date), 1));
  }
  function beforeChips(sel) {
    return '<div class="chips">' + [1, 3, 7, 14, 30].map(function (b) {
      var on = sel.indexOf(b) >= 0;
      return '<button class="chip' + (on ? " sel" : "") + '" data-a="fbefore" data-v="' + b + '">' + b + " ngày</button>";
    }).join("") + "</div>";
  }
  function thumb(x, i, rmAct) {
    var img = /^image/.test(x.mime);
    return '<div class="thumb">' + (img ? '<img src="' + esc(fileUrl(x.file)) + '" alt="" data-a="viewImg" data-v="' + esc(x.file) + '">' : '<button style="border:0;background:none;width:100%;height:100%;color:inherit;font-size:11px" data-a="openFile" data-v="' + esc(x.file) + '" data-m="' + esc(x.mime) + '">' + ico("doc", 22) + "<br>PDF</button>") +
      '<button class="x" data-a="' + rmAct + '" data-v="' + i + '" aria-label="Bỏ file">×</button></div>';
  }
  function fileUrl(name) { try { return Q ? Q.fileUrl(name) : ""; } catch (e) { return ""; } }

  function saveExp() {
    var t = top(), p = t.p, f = p.f;
    if (!(f.amt > 0)) return toast("Anh nhập số tiền");
    if (!f.cat) return toast("Anh chọn loại chi phí");
    var cat = QG.catOf(D, f.cat), G = QG.group(cat.g);
    if (G.at && !G.opt && !f.asset && assetsFor(cat.g).length > 1) return toast("Anh chọn " + (G.at === "member" ? "cho ai" : "tài sản") + " cho khoản này");
    if (f.multi && QG.ymDiff(f.from, f.to) < 0) return toast("Tháng kết thúc phải sau tháng bắt đầu");
    if (cat.fuel && f.price > 0 && f.odo && f.asset) {
      var cur = QG.curOdo(D, f.asset);
      if (!p.id && cur && f.odo < cur - 5000) return toast("Số km nhỏ hơn lần trước (" + QG.fmt(cur) + " km) – anh kiểm tra lại");
    }
    var e = p.id ? QG.byId(D.exps, p.id) : null;
    if (!e) { e = { id: QG.uid("e"), ts: Date.now() }; D.exps.push(e); }
    e.amt = Math.round(f.amt); e.cat = f.cat; e.asset = f.asset || ""; e.date = f.date || QG.ymd(new Date()); e.note = f.note || "";
    if (f.multi) { e.from = f.from; e.to = f.to; } else { delete e.from; delete e.to; }
    if (cat.fuel && f.price > 0) e.fuel = { price: Math.round(f.price), liters: Math.round(f.amt / f.price * 100) / 100 }; else delete e.fuel;
    if (f.odo > 0) e.odo = Math.round(f.odo); else delete e.odo;
    e.files = f.files || [];
    // nhắc lần đóng tiếp theo
    var r = e.rem ? QG.byId(D.rems, e.rem) : null;
    if (f.remOn) {
      if (!r) { r = { id: QG.uid("r"), src: "exp" }; D.rems.push(r); e.rem = r.id; }
      r.title = "Đóng " + cat.name.toLowerCase() + (QG.assetName(D, e.asset) ? "" : "");
      r.asset = e.asset; r.rep = "none"; r.due = f.remDate || defRemDate(f); r.before = f.before.slice(); r.off = false; r.exp = e.id;
    } else if (r) { D.rems = D.rems.filter(function (x) { return x !== r; }); delete e.rem; }
    // việc đã làm
    Object.keys(f.done || {}).forEach(function (rid) {
      if (!f.done[rid]) return;
      var rr = QG.byId(D.rems, rid);
      if (rr) markDone(rr, e.odo, e.date);
    });
    save();
    pop();
    toast(p.id ? "Đã lưu thay đổi" : "Đã ghi " + money(e.amt));
  }
  function markDone(r, odo, date) {
    if (r.rep === "km") { r.kmLast = odo || QG.curOdo(D, r.asset); return; }
    var next = QG.advance(r, date ? QG.parseD(date) : QG.today());
    if (next) r.due = QG.ymd(next); else r.off = true;
    r.doneAt = QG.ymd(new Date());
  }

  /* =============================== TRANG: BIỂU MẪU NHẮC VIỆC =============================== */
  function newRemDraft(preset) {
    var f = { title: "", asset: "", rep: "none", due: QG.ymd(QG.addDays(QG.today(), 1)), every: 6, ld: 15, lm: 1, kmEvery: 2000, kmLast: 0, time: "", before: [1], note: "" };
    if (preset) for (var k in preset) if (preset[k] != null && preset[k] !== "") f[k] = preset[k];
    if (f.asset && !f.kmLast) f.kmLast = QG.curOdo(D, f.asset);
    return f;
  }
  PAGES.rem = function (p) {
    var f = p.f, a = QG.byId(D.assets, f.asset);
    var h = "";
    if (p.heard) h += '<div class="info row" style="align-items:flex-start">' + ico("info", 18) + '<div><div class="tiny" style="font-weight:700">Anh vừa nói</div>“' + esc(p.heard) + "”</div></div>";
    h += '<div class="f"><label class="lab" for="title">Việc cần nhắc</label><input class="in" id="title" data-f="title" value="' + esc(f.title) + '" placeholder="Ví dụ: Đăng kiểm xe, Giỗ ông nội…"></div>';
    h += '<div class="f"><div class="lab">Gắn với</div><div class="chips"><button class="chip' + (!f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="">Không gắn</button>' +
      D.assets.map(function (x) { return '<button class="chip' + (x.id === f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="' + x.id + '">' + esc(x.name) + "</button>"; }).join("") + "</div></div>";
    var reps = ["none", "week", "month", "nmonth", "year", "lunarYear", "lunarMonth"];
    if (a && a.type === "vehicle") reps.push("km");
    h += '<div class="f"><div class="lab">Lặp lại</div><div class="chips">' + reps.map(function (r) {
      return '<button class="chip' + (f.rep === r ? " on" : "") + '" data-a="fset" data-k="rep" data-v="' + r + '">' + QG.REP[r] + "</button>";
    }).join("") + "</div></div>";
    if (f.rep === "km") {
      var cur = QG.curOdo(D, f.asset);
      h += '<div class="grid2"><div class="f"><label class="lab" for="kmEvery">Mỗi bao nhiêu km</label><input class="in" id="kmEvery" inputmode="numeric" data-money="kmEvery" value="' + QG.fmt(f.kmEvery) +
        '"></div><div class="f"><label class="lab" for="kmLast">Lần làm gần nhất (km)</label><input class="in" id="kmLast" inputmode="numeric" data-money="kmLast" value="' + (f.kmLast ? QG.fmt(f.kmLast) : "") + '" placeholder="' + QG.fmt(cur) + '"></div></div>';
      h += '<div class="info">Hiện xe ở ' + QG.fmt(cur) + " km. Lần tới ở " + QG.fmt((+f.kmLast || 0) + (+f.kmEvery || 0)) + " km. App ước tính ngày dựa trên số km anh nhập khi đổ xăng.</div>";
    } else if (f.rep === "lunarYear" || f.rep === "lunarMonth") {
      h += '<div class="grid2"><div class="f"><label class="lab" for="ld">Ngày âm lịch</label><input class="in" id="ld" type="number" min="1" max="30" data-f="ld" data-num="1" data-r="1" value="' + esc(f.ld) + '"></div>' +
        (f.rep === "lunarYear" ? '<div class="f"><label class="lab" for="lm">Tháng âm lịch</label><input class="in" id="lm" type="number" min="1" max="12" data-f="lm" data-num="1" data-r="1" value="' + esc(f.lm) + '"></div>' : "<div></div>") + "</div>";
      var nx = f.rep === "lunarYear" ? QG.lunarNext(+f.ld, +f.lm, QG.today()) : QG.lunarMonthlyNext(+f.ld, QG.today());
      h += nx ? '<div class="info">Lần tới: ' + WD[nx.getDay()] + ", " + QG.dmy(QG.ymd(nx)) + " dương lịch</div>" : '<div class="warn">Ngày âm lịch không hợp lệ</div>';
    } else {
      h += '<div class="grid2"><div class="f"><label class="lab" for="due">' + (f.rep === "none" ? "Ngày" : "Lần tới") + '</label><input class="in" type="date" id="due" data-f="due" value="' + esc(f.due) + '"></div>' +
        (f.rep === "nmonth" ? '<div class="f"><label class="lab" for="every">Mỗi bao nhiêu tháng</label><input class="in" type="number" min="1" max="60" id="every" data-f="every" data-num="1" value="' + esc(f.every) + '"></div>' : "<div></div>") + "</div>";
    }
    if (f.rep !== "km") {
      h += '<div class="f"><label class="lab" for="time">Giờ nhắc (để trống = ' + esc(D.set.notifyAt || "08:00") + ')</label><input class="in" type="time" id="time" data-f="time" value="' + esc(f.time) + '"></div>';
      h += '<div class="lab">Báo trước</div>' + beforeChips(f.before);
    }
    h += '<div class="f"><label class="lab" for="rnote">Ghi chú</label><input class="in" id="rnote" data-f="note" value="' + esc(f.note) + '"></div>';
    var foot = (p.id ? '<button class="btn danger" data-a="delRem" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveRem">Lưu nhắc việc</button>';
    return layer(p.id ? "Sửa nhắc việc" : "Thêm nhắc việc", "", h, foot);
  };
  function saveRem() {
    var p = top().p, f = p.f;
    if (!f.title.trim()) return toast("Anh nhập việc cần nhắc");
    if (f.rep === "km" && !(+f.kmEvery > 0)) return toast("Anh nhập số km");
    var r = p.id ? QG.byId(D.rems, p.id) : null;
    if (!r) { r = { id: QG.uid("r"), src: "user" }; D.rems.push(r); }
    r.title = f.title.trim(); r.asset = f.asset || ""; r.rep = f.rep; r.note = f.note || ""; r.before = f.before.slice(); r.time = f.time || ""; r.off = false;
    delete r.kmEvery; delete r.kmLast; delete r.ld; delete r.lm; delete r.every;
    if (f.rep === "km") { r.kmEvery = +f.kmEvery; r.kmLast = +f.kmLast || QG.curOdo(D, f.asset); r.due = ""; }
    else if (f.rep === "lunarYear" || f.rep === "lunarMonth") {
      r.ld = Math.max(1, Math.min(30, +f.ld || 1)); r.lm = Math.max(1, Math.min(12, +f.lm || 1));
      var nx = f.rep === "lunarYear" ? QG.lunarNext(r.ld, r.lm, QG.today()) : QG.lunarMonthlyNext(r.ld, QG.today());
      if (!nx) return toast("Ngày âm lịch không hợp lệ");
      r.due = QG.ymd(nx);
    } else {
      if (!f.due) return toast("Anh chọn ngày");
      r.due = f.due;
      if (f.rep === "nmonth") r.every = Math.max(1, +f.every || 1);
    }
    save(); pop(); toast("Đã lưu nhắc việc");
  }

  /* =============================== TRANG: BIỂU MẪU TÀI SẢN =============================== */
  PAGES.assetForm = function (p) {
    var f = p.f, t = f.type;
    var h = "";
    var ph = { house: "Ví dụ: Nhà Q7", vehicle: "Ví dụ: Xe SH", device: "Ví dụ: Tủ lạnh, TV phòng khách", member: "Ví dụ: Bé Na" }[t];
    h += '<div class="f"><label class="lab" for="name">Tên</label><input class="in" id="name" data-f="name" value="' + esc(f.name) + '" placeholder="' + ph + '"></div>';
    if (t !== "device") h += '<div class="f"><label class="lab" for="alias">Tên gọi tắt khi nói (không bắt buộc)</label><input class="in" id="alias" data-f="alias" value="' + esc(f.alias) + '" placeholder="Ví dụ: xe SH, nhà Q7"></div>';
    if (t === "house") h += '<div class="f"><label class="lab" for="address">Địa chỉ</label><input class="in" id="address" data-f="address" value="' + esc(f.address) + '"></div>';
    if (t === "vehicle") {
      h += '<div class="f"><div class="lab">Loại xe</div><div class="seg"><button class="' + (f.vkind !== "car" ? "on" : "") + '" data-a="fset" data-k="vkind" data-v="moto">Xe máy (km/lít)</button><button class="' + (f.vkind === "car" ? "on" : "") + '" data-a="fset" data-k="vkind" data-v="car">Ô tô (L/100km)</button></div></div>';
      h += '<div class="grid2"><div class="f"><label class="lab" for="brand">Hãng / dòng xe</label><input class="in" id="brand" data-f="brand" value="' + esc(f.brand) + '"></div><div class="f"><label class="lab" for="plate">Biển số</label><input class="in" id="plate" data-f="plate" value="' + esc(f.plate) + '"></div></div>';
      h += '<div class="f"><label class="lab" for="odo0">Số km hiện tại trên đồng hồ</label><input class="in" id="odo0" inputmode="numeric" data-money="odo0" value="' + (f.odo0 ? QG.fmt(f.odo0) : "") + '"></div>';
    }
    if (t === "device") {
      var houses = D.assets.filter(function (a) { return a.type === "house"; });
      h += '<div class="f"><div class="lab">Đặt ở</div><div class="chips"><button class="chip' + (!f.house ? " sel" : "") + '" data-a="fset" data-k="house" data-v="">Không thuộc nhà nào</button>' +
        houses.map(function (x) { return '<button class="chip' + (x.id === f.house ? " sel" : "") + '" data-a="fset" data-k="house" data-v="' + x.id + '">' + esc(x.name) + "</button>"; }).join("") + "</div></div>";
      h += '<div class="grid2"><div class="f"><label class="lab" for="room">Vị trí / phòng</label><input class="in" id="room" data-f="room" value="' + esc(f.room) + '" placeholder="Bếp"></div><div class="f"><label class="lab" for="brand2">Hãng</label><input class="in" id="brand2" data-f="brand" value="' + esc(f.brand) + '"></div></div>';
      h += '<div class="grid2"><div class="f"><label class="lab" for="model">Model</label><input class="in" id="model" data-f="model" value="' + esc(f.model) + '"></div><div class="f"><label class="lab" for="serial">Số serial</label><input class="in" id="serial" data-f="serial" value="' + esc(f.serial) + '"></div></div>';
      h += '<div class="grid2"><div class="f"><label class="lab" for="buyDate">Ngày mua</label><input class="in" type="date" id="buyDate" data-f="buyDate" data-r="1" value="' + esc(f.buyDate) + '"></div><div class="f"><label class="lab" for="price2">Giá mua (đ)</label><input class="in" id="price2" inputmode="numeric" data-money="price" value="' + (f.price ? QG.fmt(f.price) : "") + '"></div></div>';
      h += '<div class="grid2"><div class="f"><label class="lab" for="wMonths">Bảo hành (tháng)</label><input class="in" type="number" min="0" max="240" id="wMonths" data-f="wMonths" data-num="1" data-r="1" value="' + esc(f.wMonths || "") + '" placeholder="24"></div><div class="f"><label class="lab" for="wEnd">Hết bảo hành</label><input class="in" type="date" id="wEnd" data-f="wEnd" value="' + esc(f.wEnd || "") + '"></div></div>';
      h += '<div class="grid2"><div class="f"><label class="lab" for="store">Nơi mua</label><input class="in" id="store" data-f="store" value="' + esc(f.store) + '"></div><div class="f"><label class="lab" for="hotline">Tổng đài bảo hành</label><input class="in" type="tel" id="hotline" data-f="hotline" value="' + esc(f.hotline) + '"></div></div>';
    }
    if (t === "member") {
      h += '<div class="f"><div class="lab">Quan hệ</div>' + chips(["Bản thân", "Vợ", "Chồng", "Con", "Bố", "Mẹ", "Khác"].map(function (x) { return { v: x, t: x }; }), f.role, "fset", ' data-k="role"') + "</div>";
      h += '<div class="f"><label class="lab" for="birth">Năm sinh</label><input class="in" type="number" id="birth" data-f="birth" value="' + esc(f.birth || "") + '" placeholder="2015"></div>';
    }
    h += '<div class="f"><label class="lab" for="anote">Ghi chú</label><textarea class="in" id="anote" data-f="note">' + esc(f.note) + "</textarea></div>";
    var foot = (p.id ? '<button class="btn danger" data-a="delAsset" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveAsset">Lưu</button>';
    return layer((p.id ? "Sửa " : "Thêm ") + QG.TYPES[t].name.toLowerCase(), "", h, foot);
  };
  var A_FIELDS = ["name", "alias", "address", "vkind", "brand", "plate", "odo0", "house", "room", "model", "serial", "buyDate", "price", "wMonths", "wEnd", "store", "hotline", "role", "birth", "note"];
  function saveAsset() {
    var p = top().p, f = p.f;
    if (!String(f.name || "").trim()) return toast("Anh nhập tên");
    var a = p.id ? QG.byId(D.assets, p.id) : null, isNew = !a;
    if (!a) { a = { id: QG.uid("a"), type: f.type, created: new Date().toISOString() }; D.assets.push(a); }
    A_FIELDS.forEach(function (k) { var v = f[k]; if (typeof v === "string") v = v.trim(); if (v === "" || v == null || v === 0) delete a[k]; else a[k] = v; });
    if (a.type === "vehicle" && !a.vkind) a.vkind = "moto";
    if (a.type === "device" && !a.wEnd && a.buyDate && +a.wMonths > 0) a.wEnd = QG.ymd(QG.addMonths(QG.parseD(a.buyDate), +a.wMonths));
    save();
    pop();
    var t = top();
    if (t && (t.name === "exp") && isNew) { t.p.f.asset = a.id; renderTop(false); }
    if (isNew) {
      if (!t || t.name !== "exp") push("asset", { id: a.id });
      if (QG.templates(a).length) tplSheet(a.id);
    }
  }

  function tplSheet(aid) {
    var a = QG.byId(D.assets, aid), tpl = QG.templates(a);
    var sel = tpl.map(function (x) { return !!x.on; });
    var draw = function () {
      sheet("Nhắc việc gợi ý cho " + a.name, '<div class="small muted">Chọn những việc anh muốn app nhắc. Sửa ngày chi tiết sau trong tab Lịch nhắc.</div>' + tpl.map(function (x, i) {
        var d = x.rep === "km" ? "Mỗi " + QG.fmt(x.kmEvery) + " km" : x.rep === "nmonth" ? "Mỗi " + x.every + " tháng" : x.rep === "month" ? "Hằng tháng" + (x.day ? ", ngày " + x.day : "") : "Hằng năm";
        return '<button class="opt" data-a="sheetFn" data-v="t' + i + '"><span class="switch' + (sel[i] ? " on" : "") + '"><i></i></span><span class="grow"><b>' + esc(x.title) + '</b><div class="s">' + d + "</div></span></button>";
      }).join("") + '<button class="btn" data-a="sheetFn" data-v="ok">Thêm ' + sel.filter(Boolean).length + " nhắc việc</button>",
        (function () { var hs = { ok: apply }; tpl.forEach(function (x, i) { hs["t" + i] = function () { sel[i] = !sel[i]; draw(); }; }); return hs; })());
    };
    var apply = function () {
      var now = QG.today();
      tpl.forEach(function (x, i) {
        if (!sel[i]) return;
        var r = { id: QG.uid("r"), src: "tpl", title: x.title, asset: a.id, rep: x.rep, before: [7, 1] };
        if (x.rep === "km") { r.kmEvery = x.kmEvery; r.kmLast = QG.curOdo(D, a.id); r.due = ""; }
        else if (x.rep === "month") { var d = new Date(now.getFullYear(), now.getMonth(), x.day || now.getDate()); if (d < now) d = QG.addMonths(d, 1); r.due = QG.ymd(d); r.before = [3]; }
        else if (x.rep === "nmonth") { r.every = x.every; r.due = QG.ymd(QG.addMonths(now, x.every)); }
        else r.due = QG.ymd(QG.addMonths(now, 12));
        D.rems.push(r);
      });
      save(); closeSheet(); refresh();
      toast("Đã thêm nhắc việc – anh kiểm tra lại ngày cho đúng");
    };
    draw();
  }

  /* =============================== TRANG: HỒ SƠ =============================== */
  PAGES.doc = function (p) {
    var f = p.f, a = QG.byId(D.assets, f.asset);
    var kinds = QG.DOC_KINDS[a ? a.type : "member"];
    var h = '<div class="f"><div class="lab">Loại giấy tờ</div>' + chips(kinds.map(function (k) { return { v: k, t: k }; }), f.kind, "docKind") + "</div>";
    h += '<div class="f"><label class="lab" for="dtitle">Tên hồ sơ</label><input class="in" id="dtitle" data-f="title" value="' + esc(f.title) + '"></div>';
    h += '<div class="f"><label class="lab" for="expiry">Ngày hết hạn (nếu có – app tự nhắc trước 30 và 7 ngày)</label><input class="in" type="date" id="expiry" data-f="expiry" value="' + esc(f.expiry || "") + '"></div>';
    h += '<div class="f"><div class="lab">Ảnh / file (' + (f.files || []).length + ')</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return thumb(x, i, "fileRm"); }).join("") +
      '<button class="thumb" data-a="addFile" data-v="doc" aria-label="Thêm ảnh hoặc file">' + ico("plus", 24) + "</button></div></div>";
    h += '<div class="f"><label class="lab" for="dnote">Ghi chú</label><textarea class="in" id="dnote" data-f="note">' + esc(f.note) + "</textarea></div>";
    h += '<div class="small muted row">' + ico("lock", 16) + "File lưu trong bộ nhớ riêng của app, không hiện trong thư viện ảnh.</div>";
    var foot = (p.id ? '<button class="btn danger" data-a="delDoc" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveDoc">Lưu hồ sơ</button>';
    return layer(p.id ? f.title || "Hồ sơ" : "Thêm hồ sơ", a ? a.name : "", h, foot);
  };
  function saveDoc() {
    var p = top().p, f = p.f;
    if (!String(f.title || "").trim()) f.title = f.kind || "Hồ sơ";
    var d = p.id ? QG.byId(D.docs, p.id) : null;
    if (!d) { d = { id: QG.uid("d") }; D.docs.push(d); }
    d.asset = f.asset; d.kind = f.kind; d.title = f.title.trim(); d.expiry = f.expiry || ""; d.note = f.note || ""; d.files = f.files || [];
    // file đã bỏ khỏi hồ sơ → xóa khỏi máy
    (p.removed || []).forEach(function (n) { if (!fileInUse(n)) try { Q && Q.deleteFile(n); } catch (e) {} });
    save(); pop(); toast("Đã lưu hồ sơ");
  }
  function fileInUse(n) {
    var used = false;
    D.docs.forEach(function (d) { (d.files || []).forEach(function (x) { if (x.file === n) used = true; }); });
    D.exps.forEach(function (e) { (e.files || []).forEach(function (x) { if (x.file === n) used = true; }); });
    D.assets.forEach(function (a) { if (a.photo === n) used = true; });
    return used;
  }

  /* =============================== TRANG: DANH SÁCH THEO LỌC (từ thống kê) =============================== */
  PAGES.expList = function (p) {
    var list = D.exps.filter(function (e) { return QG.amtIn(e, p.m, p.mode) > 0 && p.filter(e); });
    list.sort(function (a, b) { return QG.amtIn(b, p.m, p.mode) - QG.amtIn(a, p.m, p.mode); });
    var tot = 0; list.forEach(function (e) { tot += QG.amtIn(e, p.m, p.mode); });
    var h = '<div class="card row between"><span class="muted">' + (p.mode === "alloc" ? "Phân bổ" : "Thực chi") + " " + QG.myLabel(p.m) + "</span><b>" + money(tot) + "</b></div>";
    h += list.length ? '<div class="list">' + list.map(function (e) { return expItem(e, true, p.m, p.mode); }).join("") + "</div>" : '<div class="empty">Không có khoản nào.</div>';
    return layer(p.title, list.length + " khoản", h);
  };

  /* =============================== TRANG: CÀI ĐẶT =============================== */
  var updInfo = null, updBanner = "", updPoll = null;
  PAGES.settings = function () {
    var h = "";
    h += '<div class="f"><label class="lab" for="sname">Tên hiển thị ở trang Hôm nay</label><input class="in" id="sname" data-set="name" value="' + esc(D.set.name || "") + '" placeholder="Ví dụ: anh Cường"></div>';
    var lock = Q && Q.lockOn();
    h += '<div class="card row"><div class="ic">' + ico("lock") + '</div><div class="grow"><b>Khóa app</b><div class="tiny muted">Mở bằng vân tay, khuôn mặt hoặc mật khẩu máy</div></div><button class="switch' + (lock ? " on" : "") + '" role="switch" aria-checked="' + (lock ? "true" : "false") + '" aria-label="Khóa app" data-a="toggleLock"><i></i></button></div>';
    var nok = Q ? Q.notifOk() : true;
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="ic">' + ico("bell") + '</div><div class="grow"><b>Thông báo nhắc việc</b><div class="tiny muted">' + (nok ? "Đang bật" : "Đang tắt – app chưa nhắc được") + "</div></div>" +
      (nok ? '<button class="btn sm ghost" data-a="testNotif">Gửi thử</button>' : '<button class="btn sm" data-a="askNotif">Bật</button>') + '</div><div class="f"><label class="lab" for="nat">Giờ nhắc mặc định</label><input class="in" type="time" id="nat" data-set="notifyAt" value="' + esc(D.set.notifyAt || "08:00") + '"></div></div>';
    var lb = Q ? Q.lastBackup() : 0;
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="ic">' + ico("cloud") + '</div><div class="grow"><b>Sao lưu & khôi phục</b><div class="tiny muted">' + (lb ? "Lần gần nhất: " + new Date(lb).toLocaleString("vi-VN") : "Chưa sao lưu lần nào") +
      '</div></div></div><div class="small muted" style="line-height:1.5">Lưu toàn bộ dữ liệu, ảnh và file hồ sơ ra 1 file. Khi lưu, chọn <b>Drive</b> để lưu lên Google Drive, hoặc chọn thư mục trong máy rồi chép sang PC.</div><div class="grid2"><button class="btn sm" data-a="bkSave">Sao lưu ngay</button><button class="btn sm ghost" data-a="bkOpen">Khôi phục</button></div></div>';
    h += '<button class="card row" data-a="cats" style="border:0;text-align:left"><div class="ic">' + ico("tag") + '</div><div class="grow"><b>Danh mục chi phí</b><div class="tiny muted">Thêm, đổi tên, ẩn loại chi phí</div></div>' + ico("chev", 18) + "</button>";
    var ver = Q ? Q.version() : "web";
    h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="ic">' + ico("download") + '</div><div class="grow"><b>Cập nhật</b><div class="tiny muted" id="updTxt">Phiên bản ' + esc(ver) + (updInfo && updInfo.available ? " · có bản " + esc(updInfo.latest) : "") + '</div></div><button class="btn sm ghost" data-a="updCheck" id="updBtn">' + (updInfo && updInfo.available ? "Cập nhật" : "Kiểm tra") + "</button></div>" +
      (updInfo && updInfo.available && updInfo.notes ? '<div class="small" style="white-space:pre-wrap">' + esc(updInfo.notes) + "</div>" : "") + "</div>";
    h += '<div class="small muted" style="text-align:center;line-height:1.6;padding:8px 0">Quản Gia · tác giả Tom Tom<br>Dữ liệu chỉ lưu trên máy của anh, không gửi đi đâu.</div>';
    return layer("Cài đặt", "", h);
  };
  PAGES.cats = function () {
    var h = QG.GROUPS.map(function (g) {
      var cs = D.cats.filter(function (c) { return c.g === g.id; });
      return '<div class="f"><div class="row between"><div class="cap">' + esc(g.name) + '</div><button class="link" data-a="addCat" data-v="' + g.id + '">+ Thêm</button></div><div class="list">' + cs.map(function (c) {
        var used = D.exps.some(function (e) { return e.cat === c.id; });
        return '<div class="item"><div class="grow"><div class="t' + (c.hidden ? " muted" : "") + '">' + esc(c.name) + (c.hidden ? " (đã ẩn)" : "") + '</div></div><button class="btn sm ghost" data-a="renCat" data-v="' + c.id + '">Đổi tên</button><button class="btn sm ghost" data-a="hideCat" data-v="' + c.id + '">' +
          (used ? (c.hidden ? "Hiện" : "Ẩn") : "Xóa") + "</button></div>";
      }).join("") + "</div></div>";
    }).join("");
    return layer("Danh mục chi phí", "", h);
  };

  function promptBox(title, label, val, fn, type) {
    sheet(title, '<div class="f"><label class="lab" for="pv">' + esc(label) + '</label><input class="in" id="pv" type="' + (type || "text") + '" value="' + esc(val || "") + '"></div><button class="btn" data-a="sheetFn" data-v="ok">Xong</button>', {
      ok: function () { var v = $("#pv").value; closeSheet(); fn(v); }
    });
    setTimeout(function () { var i = $("#pv"); if (i) i.focus(); }, 80);
  }

  /* =============================== hành động =============================== */
  var A = {};
  A.tab = function (d) { S.stack = []; renderTop(); setTab(d.v); };
  A.back = function () { pop(); };
  A.sheetClose = closeSheet;
  A.sheetFn = function (d) { var f = sheetCb[d.v]; if (f) f(); };
  A.settings = function () { push("settings"); };
  A.month = function (d) { S.month = QG.ymAdd(S.month, +d.v); renderTab(); };
  A.pickMonth = function (d) { S.month = d.v; renderTab(); };
  A.statMode = function (d) { S.statMode = d.v; renderTab(); };
  A.statBy = function (d) { S.statBy = d.v; renderTab(); };
  A.aFilter = function (d) { S.aFilter = d.v; renderTab(); };
  A.eFilter = function (d) { S.eFilter = d.v; renderTab(); };
  A.statOpen = function (d) {
    var k = d.v, id = k.slice(2), filter, title;
    if (k[0] === "a") { title = QG.assetName(D, id); filter = function (e) { return QG.ownerOf(D, e) === id; }; }
    else {
      title = QG.group(id).name;
      filter = S.statBy === "asset" ? function (e) { return !QG.byId(D.assets, QG.ownerOf(D, e)) && QG.catOf(D, e.cat).g === id; } : function (e) { return QG.catOf(D, e.cat).g === id; };
    }
    push("expList", { m: S.month, mode: S.statMode, filter: filter, title: title });
  };
  A.openAsset = function (d) { push("asset", { id: d.v }); };
  A.aTab = function (d) { top().p.tab = d.v; renderTop(false); };
  A.newAsset = function (d) {
    if (d.v) return push("assetForm", { f: { type: d.v, house: d.house || "", vkind: "moto" } });
    sheet("Thêm tài sản", [["house", "Nhà", "Nhà ở, nhà trọ, căn hộ"], ["vehicle", "Xe", "Xe máy, ô tô"], ["device", "Thiết bị", "TV, tủ lạnh, máy lạnh, điện thoại…"], ["member", "Thành viên", "Vợ/chồng, con – để ghi học phí, giấy tờ"]].map(function (x) {
      return '<button class="opt" data-a="sheetFn" data-v="' + x[0] + '"><div class="ic">' + ico(x[0] === "vehicle" ? "moto" : x[0]) + '</div><div class="grow"><b>' + x[1] + '</b><div class="s">' + x[2] + "</div></div></button>";
    }).join(""), (function () { var o = {}; ["house", "vehicle", "device", "member"].forEach(function (t) { o[t] = function () { closeSheet(); push("assetForm", { f: { type: t, vkind: "moto" } }); }; }); return o; })());
  };
  A.editAsset = function (d) {
    var a = QG.byId(D.assets, d.v), f = { type: a.type };
    A_FIELDS.forEach(function (k) { f[k] = a[k] != null ? a[k] : ""; });
    push("assetForm", { id: a.id, f: f });
  };
  A.saveAsset = saveAsset;
  A.delAsset = function () {
    var id = top().p.id, a = QG.byId(D.assets, id);
    var ne = D.exps.filter(function (e) { return e.asset === id; }).length;
    confirmBox("Xóa “" + a.name + "”? Các lịch nhắc và hồ sơ của mục này sẽ bị xóa. " + (ne ? ne + " khoản chi đã ghi vẫn giữ trong thống kê (không gắn tài sản)." : ""), "Xóa", function () {
      D.rems = D.rems.filter(function (r) { return r.asset !== id; });
      D.docs.filter(function (x) { return x.asset === id; }).forEach(function (x) { (x.files || []).forEach(function (f) { try { Q && Q.deleteFile(f.file); } catch (e) {} }); });
      D.docs = D.docs.filter(function (x) { return x.asset !== id; });
      D.exps.forEach(function (e) { if (e.asset === id) e.asset = ""; });
      D.assets.forEach(function (x) { if (x.house === id) delete x.house; });
      if (a.photo) try { Q && Q.deleteFile(a.photo); } catch (e) {}
      D.assets = D.assets.filter(function (x) { return x.id !== id; });
      save(); closeSheet();
      while (S.stack.length && (top().p.id === id || top().name === "assetForm")) S.stack.pop();
      renderTop(true); renderTab();
      toast("Đã xóa");
    }, true);
  };
  A.tplSheet = function (d) { tplSheet(d.v); };

  A.newExp = function (d) { push("exp", { f: newExpDraft({ asset: d.asset || "" }) }); };
  A.editExp = function (d) {
    var e = QG.byId(D.exps, d.v);
    if (!e) return;
    var r = e.rem ? QG.byId(D.rems, e.rem) : null;
    var f = { amt: e.amt, g: QG.catOf(D, e.cat).g, cat: e.cat, asset: e.asset || "", date: e.date, multi: QG.monthsOf(e) > 1, from: e.from || e.date.slice(0, 7), to: e.to || QG.ymAdd(e.date.slice(0, 7), 2),
      note: e.note || "", price: e.fuel ? e.fuel.price : 0, odo: e.odo || 0, files: (e.files || []).slice(), remOn: !!r, remDate: r ? r.due : "", before: r ? (r.before || [3]).slice() : [3], done: {} };
    push("exp", { id: e.id, f: f });
  };
  A.saveExp = saveExp;
  A.delExp = function () {
    var id = top().p.id;
    confirmBox("Xóa khoản chi này?", "Xóa", function () {
      var e = QG.byId(D.exps, id);
      if (e && e.rem) D.rems = D.rems.filter(function (r) { return r.id !== e.rem; });
      D.exps = D.exps.filter(function (x) { return x.id !== id; });
      (e && e.files || []).forEach(function (x) { if (!fileInUse(x.file)) try { Q && Q.deleteFile(x.file); } catch (er) {} });
      save(); closeSheet(); pop(); toast("Đã xóa");
    }, true);
  };
  A.fset = function (d) {
    var f = top().p.f, k = d.k, v = d.v;
    if (k === "multi" || k === "remOn") v = v === "1";
    f[k] = v;
    if (k === "g") {
      f.cat = ""; var cs = catsOf(v); if (cs.length === 1) f.cat = cs[0].id;
      var G = QG.group(v), cur = QG.byId(D.assets, f.asset);
      if (G.at && (!cur || cur.type !== G.at)) { var as = assetsFor(v); f.asset = as.length === 1 ? as[0].id : ""; }
      if (!G.at && !G.opt) { /* giữ */ }
    }
    if ((k === "cat" || k === "asset") && f.cat && f.asset && QG.catOf(D, f.cat).fuel && !f.price) {
      var log = QG.fuelLog(D, f.asset); if (log.length) f.price = +log[log.length - 1].e.fuel.price || 0;
    }
    if (k === "asset" && top().name === "rem" && v && !f.kmLast) f.kmLast = QG.curOdo(D, v);
    if (k === "rep" && v === "km" && !f.title) f.title = "Thay nhớt";
    if (k === "remOn" && v && !f.remDate) f.remDate = defRemDate(f);
    renderTop(false);
  };
  A.fdone = function (d) { var f = top().p.f; f.done[d.v] = !f.done[d.v]; renderTop(false); };
  A.fbefore = function (d) {
    var f = top().p.f, b = +d.v, i = f.before.indexOf(b);
    if (i >= 0) f.before.splice(i, 1); else f.before.push(b);
    f.before.sort(function (x, y) { return y - x; });
    renderTop(false);
  };
  A.addCat = function (d) {
    var g = d.v;
    promptBox("Thêm loại chi phí", "Tên loại chi phí (" + QG.group(g).name + ")", "", function (v) {
      v = String(v || "").trim(); if (!v) return;
      var c = { id: QG.uid("c"), g: g, name: v };
      D.cats.push(c); save();
      var t = top(); if (t && t.name === "exp") { t.p.f.g = g; t.p.f.cat = c.id; }
      refresh();
    });
  };
  A.renCat = function (d) {
    var c = QG.byId(D.cats, d.v);
    promptBox("Đổi tên", "Tên mới", c.name, function (v) { v = String(v || "").trim(); if (v) { c.name = v; save(); refresh(); } });
  };
  A.hideCat = function (d) {
    var c = QG.byId(D.cats, d.v), used = D.exps.some(function (e) { return e.cat === c.id; });
    if (used) c.hidden = !c.hidden; else D.cats = D.cats.filter(function (x) { return x !== c; });
    save(); refresh();
  };
  A.cats = function () { push("cats"); };

  A.newRem = function (d) { push("rem", { f: newRemDraft({ asset: d.asset || "" }) }); };
  A.remList = function () { push("rems"); };
  A.remSheet = function (d) {
    var r = QG.byId(D.rems, d.v), s = QG.remStatus(D, r);
    var h = '<div class="card"><b>' + esc(r.title) + '</b><div class="small muted">' + esc((r.asset ? QG.assetName(D, r.asset) + " · " : "") + s.sub) + "</div>" + (r.note ? '<div class="small" style="margin-top:6px">' + esc(r.note) + "</div>" : "") + "</div>";
    if (!r.off) h += '<button class="btn" data-a="sheetFn" data-v="done">' + ico("check", 18) + (r.rep === "none" ? "Đã xong" : "Đã xong – nhắc lần tới") + "</button>";
    if (r.off) h += '<button class="btn" data-a="sheetFn" data-v="on">Bật lại</button>';
    h += '<div class="grid2"><button class="btn ghost" data-a="sheetFn" data-v="edit">Sửa</button><button class="btn danger" data-a="sheetFn" data-v="del">Xóa</button></div>';
    sheet("Nhắc việc", h, {
      done: function () {
        if (r.rep === "km") {
          closeSheet();
          promptBox("Đã làm ở bao nhiêu km?", "Số km đồng hồ lúc làm", QG.fmt(QG.curOdo(D, r.asset)), function (v) {
            r.kmLast = digits(v) || QG.curOdo(D, r.asset); save(); refresh(); toast("Lần tới ở " + QG.fmt(r.kmLast + r.kmEvery) + " km");
          });
          return;
        }
        markDone(r); save(); closeSheet(); refresh();
        toast(r.off ? "Đã xong" : "Lần tới: " + QG.dmy(r.due));
      },
      on: function () { r.off = false; if (QG.parseD(r.due) < QG.today() && r.rep !== "none") { var n = QG.advance(r, QG.today()); if (n) r.due = QG.ymd(n); } save(); closeSheet(); refresh(); },
      edit: function () {
        closeSheet();
        var f = newRemDraft({});
        ["title", "asset", "rep", "due", "every", "ld", "lm", "kmEvery", "kmLast", "time", "note"].forEach(function (k) { if (r[k] != null) f[k] = r[k]; });
        f.before = (r.before || [1]).slice();
        push("rem", { id: r.id, f: f });
      },
      del: function () {
        D.rems = D.rems.filter(function (x) { return x !== r; });
        D.exps.forEach(function (e) { if (e.rem === r.id) delete e.rem; });
        save(); closeSheet(); refresh(); toast("Đã xóa nhắc việc");
      }
    });
  };
  A.saveRem = saveRem;
  A.delRem = function () {
    var id = top().p.id;
    D.rems = D.rems.filter(function (x) { return x.id !== id; });
    D.exps.forEach(function (e) { if (e.rem === id) delete e.rem; });
    save(); pop(); toast("Đã xóa nhắc việc");
  };
  A.openUp = function (d) {
    if (d.k === "rem") return A.remSheet({ v: d.v });
    if (d.k === "warranty") return push("asset", { id: d.v.slice(1) });
    if (d.k === "doc") return A.openDoc({ v: d.v.slice(1) });
  };

  A.newDoc = function (d) {
    var a = QG.byId(D.assets, d.asset), k = QG.DOC_KINDS[a.type][0];
    push("doc", { f: { asset: a.id, kind: k, title: k, expiry: "", files: [], note: "" } });
  };
  A.openDoc = function (d) {
    var x = QG.byId(D.docs, d.v);
    if (!x) return;
    push("doc", { id: x.id, f: { asset: x.asset, kind: x.kind, title: x.title, expiry: x.expiry || "", files: (x.files || []).slice(), note: x.note || "" } });
  };
  A.docKind = function (d) { var f = top().p.f; var auto = !f.title || QG.DOC_KINDS.vehicle.concat(QG.DOC_KINDS.house, QG.DOC_KINDS.device, QG.DOC_KINDS.member).indexOf(f.title) >= 0; f.kind = d.v; if (auto) f.title = d.v; renderTop(false); };
  A.saveDoc = saveDoc;
  A.delDoc = function () {
    var id = top().p.id;
    confirmBox("Xóa hồ sơ này cùng các ảnh/file của nó?", "Xóa", function () {
      var x = QG.byId(D.docs, id);
      D.docs = D.docs.filter(function (y) { return y.id !== id; });
      (x.files || []).forEach(function (f) { if (!fileInUse(f.file)) try { Q && Q.deleteFile(f.file); } catch (e) {} });
      save(); closeSheet(); pop(); toast("Đã xóa hồ sơ");
    }, true);
  };

  /* file & ảnh */
  var fileTarget = null;
  A.addFile = function (d) {
    if (!Q) return toast("Chọn ảnh chỉ dùng được trên điện thoại");
    fileTarget = { name: top().name, ctx: d.v };
    sheet("Thêm ảnh / file", '<button class="opt" data-a="sheetFn" data-v="camera"><div class="ic">' + ico("camera") + '</div><b>Chụp ảnh</b></button><button class="opt" data-a="sheetFn" data-v="image"><div class="ic">' + ico("image") + '</div><b>Chọn ảnh có sẵn</b></button><button class="opt" data-a="sheetFn" data-v="any"><div class="ic">' + ico("doc") + "</div><b>Chọn file PDF</b></button>", {
      camera: function () { closeSheet(); Q.pickFile("f" + Date.now(), "camera"); },
      image: function () { closeSheet(); Q.pickFile("f" + Date.now(), "image"); },
      any: function () { closeSheet(); Q.pickFile("f" + Date.now(), "any"); }
    });
  };
  A.devPhoto = function () {
    if (!Q) return toast("Chọn ảnh chỉ dùng được trên điện thoại");
    fileTarget = { name: "devPhoto", id: top().p.id };
    sheet("Ảnh thiết bị", '<button class="opt" data-a="sheetFn" data-v="camera"><div class="ic">' + ico("camera") + '</div><b>Chụp ảnh</b></button><button class="opt" data-a="sheetFn" data-v="image"><div class="ic">' + ico("image") + "</div><b>Chọn ảnh có sẵn</b></button>", {
      camera: function () { closeSheet(); Q.pickFile("p", "camera"); }, image: function () { closeSheet(); Q.pickFile("p", "image"); }
    });
  };
  window.onFile = function (req, f, err) {
    if (err) return toast(err);
    if (!f || !fileTarget) return;
    var x = { file: f.file, mime: f.mime, name: f.name };
    if (fileTarget.name === "devPhoto") {
      var a = QG.byId(D.assets, fileTarget.id);
      if (a) { var old = a.photo; a.photo = f.file; save(); if (old && !fileInUse(old)) try { Q.deleteFile(old); } catch (e) {} }
      refresh(); return;
    }
    var t = top();
    if (t && t.name === fileTarget.name) { t.p.f.files = (t.p.f.files || []).concat([x]); renderTop(false); }
  };
  A.fileRm = function (d) {
    var t = top(), f = t.p.f, x = f.files[+d.v];
    f.files.splice(+d.v, 1);
    if (x) { t.p.removed = (t.p.removed || []).concat([x.file]); if (!fileInUse(x.file) && !t.p.id) try { Q && Q.deleteFile(x.file); } catch (e) {} }
    renderTop(false);
  };
  A.viewImg = function (d) {
    var v = document.createElement("div"); v.id = "viewer";
    v.innerHTML = '<div class="vbar"><button data-a="closeViewer">Đóng</button><button data-a="openFile" data-v="' + esc(d.v) + '" data-m="image/jpeg">Mở bằng app khác</button></div><img src="' + esc(fileUrl(d.v)) + '" alt="">';
    document.body.appendChild(v);
  };
  A.closeViewer = function () { var v = $("#viewer"); if (v) v.remove(); };
  A.openFile = function (d) { if (Q) Q.openFile(d.v, d.m || ""); };
  A.dial = function (d) { if (Q) Q.dial(d.v); };

  /* giọng nói */
  A.voice = function () {
    if (!Q) {
      promptBox("Thử nhập như khi nói", "Câu nói", "Đổ xăng 80 nghìn, giá 25 nghìn một lít, đồng hồ 12.450 km", function (v) { window.onVoice(v); });
      return;
    }
    Q.voice();
  };
  window.onVoice = function (text) {
    if (text === null) return toast("Máy chưa có nhận dạng giọng nói (cần app Google). Anh nhập tay giúp em.");
    if (!text) return;
    var r = V.parse(D, text);
    S.stack = S.stack.filter(function (x) { return x.name !== "exp" && x.name !== "rem"; });
    if (r.kind === "rem") {
      var pre = { title: r.title, asset: r.asset, time: r.time };
      if (r.due) pre.due = QG.ymd(r.due);
      push("rem", { f: newRemDraft(pre), heard: text });
    } else if (r.kind === "exp") {
      var f = newExpDraft({ amt: r.amt || 0, cat: r.cat, asset: r.asset, odo: r.odo || 0, price: r.price || 0, date: r.date ? QG.ymd(r.date) : "" });
      push("exp", { f: f, heard: text });
    } else {
      push("exp", { f: newExpDraft({ note: text }), heard: text });
      toast("Em chưa hiểu hết – anh chọn giúp loại chi phí");
    }
  };

  /* khóa, thông báo, sao lưu, cập nhật */
  A.toggleLock = function () {
    if (!Q) return;
    var err = Q.setLock(!Q.lockOn());
    if (err) toast(err);
    refresh();
  };
  A.askNotif = function () { if (Q) Q.askNotif(); };
  A.testNotif = function () { if (Q) Q.testNotif(); };
  A.bkSave = function () {
    if (!Q) return toast("Chỉ dùng được trên điện thoại");
    sheet("Sao lưu", '<div class="small muted" style="line-height:1.5">Đặt mật khẩu để mã hóa file sao lưu (khuyên dùng vì có giấy tờ cá nhân). <b>Quên mật khẩu sẽ không khôi phục được.</b> Để trống nếu không cần.</div><div class="f"><label class="lab" for="bpw">Mật khẩu (không bắt buộc)</label><input class="in" id="bpw" type="password" autocomplete="new-password"></div><div class="f"><label class="lab" for="bpw2">Nhập lại mật khẩu</label><input class="in" id="bpw2" type="password" autocomplete="new-password"></div><button class="btn" data-a="sheetFn" data-v="ok">Chọn nơi lưu (Drive / máy)</button>', {
      ok: function () {
        var a = $("#bpw").value, b = $("#bpw2").value;
        if (a !== b) return toast("Hai mật khẩu không khớp");
        closeSheet(); Q.backupSave(a);
      }
    });
  };
  A.bkOpen = function () { if (Q) Q.backupOpen(); else toast("Chỉ dùng được trên điện thoại"); };
  window.onBackup = function (r) {
    if (!r) return;
    if (r.stage === "saved") { toast("Đã sao lưu " + (r.files || 0) + " file hồ sơ vào " + r.where); refresh(); }
    else if (r.stage === "error") toast(r.msg || "Lỗi sao lưu");
    else if (r.stage === "picked") {
      var msg = "Khôi phục từ “" + (r.name || "file") + "”? Toàn bộ dữ liệu hiện tại trên máy sẽ được thay bằng dữ liệu trong bản sao lưu.";
      if (r.enc) {
        sheet("Khôi phục", '<div class="small" style="line-height:1.5">' + esc(msg) + '</div><div class="f"><label class="lab" for="rpw">Mật khẩu của bản sao lưu</label><input class="in" id="rpw" type="password"></div><button class="btn" data-a="sheetFn" data-v="ok">Khôi phục</button>', {
          ok: function () { var p = $("#rpw").value; closeSheet(); toast("Đang khôi phục…"); Q.backupRestore(p); }
        });
      } else confirmBox(msg, "Khôi phục", function () { closeSheet(); toast("Đang khôi phục…"); Q.backupRestore(""); }, true);
    } else if (r.stage === "badpw") { toast("Sai mật khẩu"); }
    else if (r.stage === "restored") {
      load(); save(); S.stack = []; renderTop(); setTab("home");
      toast("Đã khôi phục dữ liệu");
    }
  };
  A.updCheck = function () {
    if (!Q) return;
    if (updInfo && updInfo.available) {
      Q.updDownload(); toast("Đang tải bản cập nhật…");
      clearInterval(updPoll);
      updPoll = setInterval(function () {
        var s = JSON.parse(Q.updState() || "{}"), t = $("#updTxt");
        if (s.p >= 0 && s.p <= 100 && t) t.textContent = "Đang tải " + s.p + "%";
        if (s.p === 101) { clearInterval(updPoll); var r = Q.updInstall(); if (r === "perm") toast("Anh cho phép Quản Gia cài ứng dụng rồi bấm Cập nhật lại"); }
        if (s.p === -2) { clearInterval(updPoll); toast(s.err || "Lỗi tải"); }
      }, 500);
      return;
    }
    var b = $("#updBtn"); if (b) b.textContent = "Đang kiểm tra…";
    Q.updCheck();
  };
  window.onUpd = function (info) {
    updInfo = info;
    updBanner = info && info.available ? "Có Quản Gia " + info.latest + " mới – chạm để cập nhật" : "";
    if (info && !info.available) toast(info.err || "Anh đang dùng bản mới nhất");
    refresh();
  };

  /* =============================== sự kiện =============================== */
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-a]");
    if (!t) return;
    var fn = A[t.getAttribute("data-a")];
    if (!fn) return;
    ev.preventDefault();
    var d = {}; for (var i = 0; i < t.attributes.length; i++) { var at = t.attributes[i]; if (at.name.indexOf("data-") === 0) d[at.name.slice(5)] = at.value; }
    fn(d, t);
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target, tp = top();
    if (t.hasAttribute("data-set")) { D.set[t.getAttribute("data-set")] = t.value.trim(); save(); return; }
    if (!tp || !tp.p.f) return;
    var f = tp.p.f;
    if (t.hasAttribute("data-money")) {
      var k = t.getAttribute("data-money"), v = digits(t.value);
      f[k] = v;
      var s = v ? QG.fmt(v) : "";
      if (t.value !== s) { var end = t.value.length - t.selectionEnd; t.value = s; var pos = Math.max(0, s.length - end); try { t.setSelectionRange(pos, pos); } catch (e) {} }
      if (tp.name === "exp") updFuel(f, tp.p);
      return;
    }
    var key = t.getAttribute("data-f");
    if (!key) return;
    f[key] = t.hasAttribute("data-num") ? (+t.value || 0) : t.value;
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target;
    if (t.hasAttribute("data-r")) refresh();
  });
  function updFuel(f, p) {
    var box = $("#fuelCalc");
    if (!box) return;
    var cat = f.cat ? QG.catOf(D, f.cat) : null;
    if (!cat || !cat.fuel || !(f.price > 0) || !(f.amt > 0)) { box.style.display = "none"; return; }
    var liters = f.amt / f.price, a = QG.byId(D.assets, f.asset), txt = "Tự tính: <b>" + QG.num1(liters, 2) + " lít</b>";
    if (a && f.odo) {
      var prevOdo = 0;
      QG.fuelLog(D, a.id).forEach(function (o) { if (o.e.id !== p.id && +o.e.odo < +f.odo && +o.e.odo > prevOdo) prevOdo = +o.e.odo; });
      if (prevOdo) { var dist = f.odo - prevOdo; txt += " · đi " + QG.fmt(dist) + " km từ lần đổ trước · <b>" + (a.vkind === "car" ? QG.num1(liters * 100 / dist) + " L/100km" : QG.num1(dist / liters, 0) + " km/lít") + "</b>"; }
    }
    box.innerHTML = txt; box.style.display = "";
  }

  /* nút quay lại của Android */
  window.onBack = function () {
    if ($("#viewer")) { A.closeViewer(); return true; }
    if ($("#sheet")) { closeSheet(); return true; }
    if (S.stack.length) { pop(); return true; }
    if (S.tab !== "home") { setTab("home"); return true; }
    return false;
  };
  window.onResumeApp = function () { if (!S.stack.length) renderTab(); };
  window.openFrom = function (o) {
    closeSheet(); A.closeViewer();
    if (o === "update") { S.stack = []; renderTop(); push("settings"); A.updCheck(); return; }
    S.stack = []; renderTop(); setTab("home");
  };

  /* =============================== khởi động =============================== */
  load();
  setTab("home");
  schedule();
  try {
    if (Q) {
      var o = Q.takeOpen();
      if (o) window.openFrom(o);
      var info = JSON.parse(Q.updInfo() || "{}");
      if (info.available) { updInfo = info; updBanner = "Có Quản Gia " + info.latest + " mới – chạm để cập nhật"; renderTab(); }
      if (!D.set.askedNotif && !Q.notifOk()) { D.set.askedNotif = 1; save(); setTimeout(function () { Q.askNotif(); }, 1500); }
    }
  } catch (e) {}
  window.__QG_D = function () { return D; };
})();
