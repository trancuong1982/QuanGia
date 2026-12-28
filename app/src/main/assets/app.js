/* Quản Gia – giao diện */
(function () {
  "use strict";
  var QG = window.QG, V = window.QGVoice, Q = window.Q || null;
  var A = {};   // các thao tác (data-a="…")
  /* giao diện sáng / tối / theo hệ thống */
  function themeMode() { try { return (Q ? Q.theme() : localStorage.getItem("qg_theme")) || "system"; } catch (e) { return "system"; } }
  function sysDark() { try { return Q ? Q.sysDark() : matchMedia("(prefers-color-scheme: dark)").matches; } catch (e) { return false; } }
  function applyTheme() {
    var m = themeMode(), dark = m === "dark" || (m === "system" && sysDark());
    document.body.classList.toggle("dark", dark);
  }
  applyTheme();
  window.onSysTheme = function () { applyTheme(); };
  try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyTheme); } catch (e) {}

  /* =============================== dữ liệu =============================== */
  var D;
  var lastGood = "";   // bản dữ liệu đã ghi xuống máy thành công gần nhất
  function normalize() {
    if (!D || !D.assets) D = QG.emptyData();
    ["assets", "cats", "exps", "rems", "docs", "trips", "incs", "incTpl", "buys", "budgets", "notes"].forEach(function (k) { if (!Array.isArray(D[k])) D[k] = []; });
    if (!D.set) D.set = {};
    if (!Array.isArray(D.set.catGone)) D.set.catGone = [];
    if (window.QB) QB.ensure(D);                                      // dữ liệu kinh doanh (mặc định TẮT khi nâng cấp)
    D.trips.forEach(function (t) { (t.plans || []).forEach(function (x) {      // 2.9 → 2.9.1: 1 khoản dự kiến ↔ nhiều lần trả (liên kết nằm trên khoản chi)
      if (!x.exp) return;
      var e = QG.byId(D.exps, x.exp); if (e && !e.plan) { e.plan = x.id; x.done = true; }   // 2.9 đã coi là trả xong → giữ nguyên
      delete x.exp;
    }); });
    // dữ liệu cũ: bổ sung các loại mặc định mới (Mua sắm lớn) – không đổi mã loại đã có
    QG.DEF_CATS.forEach(function (c, i) {
      if (D.cats.some(function (x) { return x.g === c[0] && x.name === c[1]; })) return;
      if (D.set.catGone.indexOf(c[0] + "|" + c[1]) >= 0) return;           // loại mặc định anh đã đổi tên / chuyển nhóm / xóa: không tự thêm lại
      var id = "c" + i; if (QG.byId(D.cats, id)) id = QG.uid("c");
      var o = { id: id, g: c[0], name: c[1] }; if (c[2]) for (var k in c[2]) o[k] = c[2][k]; D.cats.push(o);
    });
  }
  /** Trạng thái sổ khi mở: "" bình thường · "prev" bản chính hỏng, đang dùng bản trước · "broken" không đọc được sổ (CHẶN ghi) · "stuck" khôi phục dở */
  var bookState = "", bookIssues = [], bookRules = [];
  function load() {
    var s = "", src = "main";
    try { s = Q ? Q.load() : (localStorage.getItem("qg_data") || ""); } catch (e) {}
    try { if (Q && Q.loadSrc) src = Q.loadSrc() || "main"; } catch (e) {}
    try { D = s ? JSON.parse(s) : null; } catch (e) { D = null; if (s) src = "broken"; }
    bookIssues = [];
    if (D && (typeof D !== "object" || Array.isArray(D))) { D = null; src = "broken"; }
    else if (D) {                                   // KIỂM KHUNG khi mở: sai cấu trúc → không tự chuẩn hóa thành sổ rỗng, khóa ghi để giữ bản gốc
      var fk = QG.checkBook(D);
      if (fk.frame) { bookIssues = fk.errs; src = "invalid"; }
    }
    bookState = src === "broken" ? "broken" : src === "invalid" ? "invalid" : src === "prev" ? "prev" : "";
    try { if (Q && Q.recoverState && Q.recoverState() === "stuck") bookState = "stuck"; } catch (e) {}
    normalize();
    lastGood = JSON.stringify(D);
  }
  var schedT = null;
  /** Ghi dữ liệu xuống máy. Trả true nếu ghi được.
   *  Nếu ghi lỗi: đưa dữ liệu trong app về đúng bản đã lưu gần nhất (không để lại thay đổi "ảo"),
   *  báo lỗi và trả false – nơi gọi phải giữ nguyên biểu mẫu để anh thử lại, không báo thành công. */
  function save() {
    var s = "", ok = false;
    if (bookState === "broken" || bookState === "stuck" || bookState === "invalid") {       // không ghi đè sổ thật bằng sổ rỗng/dở dang/sai cấu trúc
      try { D = JSON.parse(lastGood); } catch (e) {}
      toast("Sổ đang cần xử lý (không đọc được / khôi phục dở) – chưa ghi gì. Vào Cài đặt › Dữ liệu.");
      return false;
    }
    if (Q && Q.busy && Q.busy()) {
      try { D = JSON.parse(lastGood); } catch (e) {} normalize();
      toast("Đang sao lưu/khôi phục – chưa ghi. Anh chờ xong rồi lưu lại.");
      return false;
    }
    try {
      s = JSON.stringify(D);
      if (Q) ok = Q.save(s) === true;
      else { localStorage.setItem("qg_data", s); ok = true; }
    } catch (e) { ok = false; }
    if (!ok) {
      try { D = JSON.parse(lastGood); } catch (e) { D = null; }
      normalize();
      toast("Không lưu được dữ liệu – chưa có thay đổi nào được ghi. Anh thử lại.");
      setTimeout(function () { if (S.stack.length) renderTop(false); renderTab(); }, 0);
      return false;
    }
    lastGood = s;
    clearTimeout(schedT);
    schedT = setTimeout(schedule, 400);
    return true;
  }
  function schedule() {
    try { if (Q) Q.schedule(JSON.stringify(QG.notifications(D))); } catch (e) {}
    try { if (Q && Q.widget) Q.widget(JSON.stringify(widgetData())); } catch (e) {}
  }
  /** Số liệu cho widget màn hình chính */
  function widgetData() {
    var now = new Date(), m = QG.ym(now), tot = QG.monthTotal(D, m, "alloc"), byG = {};
    D.exps.forEach(function (e) { var v = QG.amtIn(e, m, "alloc"); if (v) { var g = QG.catOf(D, e.cat).g; byG[g] = (byG[g] || 0) + v; } });
    var groups = Object.keys(byG).sort(function (a, b) { return byG[b] - byG[a]; }).map(function (g) {
      var G = QG.group(g); return { n: G.name.split(" – ")[0], c: G.color, v: byG[g], s: QG.fmtShort(byG[g]) };
    });
    var ups = QG.upcoming(D, 60).slice(0, 4).map(function (u) {
      return { t: u.title, due: u.km || !u.due ? "" : QG.ymd(u.due), txt: u.text, lv: u.level };
    });
    return { ym: now.getFullYear() * 100 + now.getMonth() + 1, total: tot, upto: "đến " + QG.dm(QG.ymd(now)), paid: QG.monthTotal(D, m, "cash"), paidS: QG.fmtShort(QG.monthTotal(D, m, "cash")), prev: QG.monthTotal(D, QG.ymAdd(m, -1), "alloc"), groups: groups, ups: ups, ts: Date.now() };
  }

  /* =============================== tiện ích =============================== */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(sel) { return document.querySelector(sel); }
  var toastT;
  function toast(m) {
    var t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = m; t.classList.remove("hide");
    var sn = $("#snack"); if (sn) sn.classList.add("hide");
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.add("hide"); }, 2600);
  }
  /** Dòng xác nhận có nút (Xem, Hoàn tác…) – hiện 8 giây */
  var snackT = null;
  function snack(m, acts) {
    var t = $("#toast"); if (t) t.classList.add("hide");
    var s = $("#snack");
    if (!s) { s = document.createElement("div"); s.id = "snack"; document.body.appendChild(s); }
    s.innerHTML = '<div class="m"></div><div class="b"></div>';
    s.querySelector(".m").textContent = m;
    (acts || []).forEach(function (a) {
      var b = document.createElement("button"); b.textContent = a[0];
      b.onclick = function (ev) { ev.stopPropagation(); s.classList.add("hide"); a[1](); };
      s.querySelector(".b").appendChild(b);
    });
    s.classList.remove("hide");
    clearTimeout(snackT); snackT = setTimeout(function () { s.classList.add("hide"); }, 8000);
  }
  function money(n) { return QG.fmt(n) + " đ"; }
  function digits(s) { return +(String(s || "").replace(/[^\d]/g, "")) || 0; }
  function dec(s) { var v = parseFloat(String(s || "").replace(/\./g, "").replace(",", ".")); return isNaN(v) ? 0 : v; }
  var WD = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

  var P = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">';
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
  // biểu tượng bổ sung cho từng loại chi phí
  var I2 = {
    hammer: '<path d="M14 4l6 6-3 3-6-6zM11 7l-8 8 3 3 8-8"/>',
    park: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M10 17V8h3a2.5 2.5 0 0 1 0 5h-3"/>',
    wash: '<path d="M7 3c2 3 3 4.5 3 6a3 3 0 0 1-6 0c0-1.5 1-3 3-6zM17 9c2 3 3 4.5 3 6a3 3 0 0 1-6 0c0-1.5 1-3 3-6z"/><path d="M4 21h16"/>',
    road: '<path d="M8 3L4 21M16 3l4 18M12 4v3M12 11v3M12 18v2"/>',
    cog: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
    wifi: '<path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-4 5-4 7-1-1-2-2-2-4-2 2-3 5-3 9 0 4 3 7 7 7z"/>',
    building: '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
    bag: '<path d="M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2"/>',
    plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0zM12 17v5"/>',
    sparkle: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
    cap: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
    palette: '<path d="M12 3a9 9 0 0 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5S14 15 15 15h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19a2 2 0 0 0 2 2h13"/>',
    pencil: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>',
    basket: '<path d="M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6M9 14v3M15 14v3"/>',
    fork: '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 13v8M17 3c-2 1-3 4-3 7h3v11"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    gift: '<rect x="3" y="8" width="18" height="5"/><path d="M5 13v8h14v-8M12 8v13M12 8c-2-4-6-4-6-1s4 1 6 1c2 0 6 2 6-1s-4-3-6 1"/>',
    play: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    signal: '<path d="M4 20v-3M9 20v-7M14 20V9M19 20V4"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    phone2: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'
  };
  for (var k2 in I2) I[k2] = P + I2[k2] + "</svg>";
  // bộ biểu tượng Tabler (icons.js) thay cho hình vẽ tay – nét đều, rõ nghĩa, canh giữa chuẩn
  if (window.QGI) for (var k3 in window.QGI) I[k3] = P + window.QGI[k3] + "</svg>";
  I.car = P + '<path d="M3 16v-4l2-5h14l2 5v4z"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>';

  function ico(name, size) { var s = I[name] || I.tag; return size ? s.replace(/width="20" height="20"/, 'width="' + size + '" height="' + size + '"') : s; }
  function tile(icon, color, lg) { return '<span class="tile' + (lg ? " lg" : "") + '" style="' + QH.s(color) + '">' + ico(icon) + "</span>"; }

  /* Màu & hình minh họa cho từng loại chi phí (khớp theo tên, không dấu) */
  var CSTYLE = [
    [/xang|dau/, "fuel", "#FF9500"], [/bao duong/, "garage", "#5856D6"], [/gui xe/, "park", "#007AFF"], [/rua xe/, "drop", "#32ADE6"],
    [/bao hiem/, "shield", "#34C759"], [/dang kiem/, "calcheck", "#30B0C7"], [/duong bo/, "road", "#A2845E"], [/phu tung/, "engine", "#8E8E93"], [/phu kien/, "plug", "#8E8E93"],
    [/^dien$|tien dien/, "bolt", "#FFB300"], [/nuoc/, "drop", "#0A84FF"], [/internet di dong|4g|data/, "signal", "#5856D6"], [/internet|wifi/, "wifi", "#5E5CE6"],
    [/sua nha/, "hammer", "#FF9F0A"], [/sua chua|sua /, "wrench", "#FF453A"], [/quan ly/, "building", "#64B5D9"], [/^gas|ga /, "flame", "#FF453A"],
    [/mua moi/, "bag", "#AF52DE"], [/ve sinh|bao tri/, "wash", "#30B0C7"],
    [/hoc chinh|hoc phi/, "cap", "#007AFF"], [/tieng anh|ngoai ngu|ielts/, "globe", "#FF2D55"], [/nhac|dan|piano/, "music", "#AF52DE"],
    [/nang khieu|ve|boi|vo/, "palette", "#FF9500"], [/hoc them/, "book", "#34C759"], [/do dung hoc|sach/, "pencil", "#FFB300"],
    [/di cho|cho/, "basket", "#34C759"], [/sieu thi/, "cart", "#FF9500"], [/an ngoai|an uong|ca phe/, "fork", "#FF3B30"],
    [/do dung gia dinh/, "box", "#A2845E"], [/hieu hi|cuoi|mung/, "gift", "#FF2D55"],
    [/dien thoai/, "phone2", "#34C759"], [/netflix|phim/, "play", "#E50914"], [/youtube|spotify/, "music", "#FF3B30"], [/truyen hinh/, "tv", "#007AFF"], [/phan mem|ung dung/, "grid", "#5AC8FA"]
  ];
  function catStyle(c) {
    if (!c) return { i: "tag", c: "#8E8E93" };
    if (c.fuel) return { i: "fuel", c: "#FF9500" };
    var n = QG.norm(c.name);
    for (var i = 0; i < CSTYLE.length; i++) if (CSTYLE[i][0].test(n)) return { i: CSTYLE[i][1], c: CSTYLE[i][2] };
    var g = QG.group(c.g);
    return { i: g.icon || "tag", c: g.color };
  }
  function catTile(c, lg) { var st = catStyle(c); return tile(st.i, st.c, lg); }
  var ACOL = { house: "#34C759", vehicle: "#FF9500", device: "#007AFF", member: "#AF52DE" };
  var DEV_IC = [[/tivi|\btv\b|man hinh/, "tv"], [/tu lanh|tu dong/, "fridge"], [/may lanh|dieu hoa|dieu hoa/, "ac"], [/may giat|may say/, "washer"],
    [/laptop|may tinh|pc\b|macbook/, "laptop"], [/dien thoai|iphone|samsung|ipad|tablet|may tinh bang/, "phone2"], [/den\b|bong den/, "lamp"]];
  function assetIcon(a) {
    if (!a) return "tag";
    if (a.type === "vehicle") return a.vkind === "car" ? "car" : "moto";
    if (a.type === "device") { var n = QG.norm(a.name || ""); for (var i = 0; i < DEV_IC.length; i++) if (DEV_IC[i][0].test(n)) return DEV_IC[i][1]; return "device"; }
    if (a.type === "member") return /con|be\b|chau/.test(QG.norm(a.role || a.name || "")) ? "kid" : "member";
    return a.type;
  }
  function assetTile(a, lg) { return tile(assetIcon(a), a ? ACOL[a.type] : "#8E8E93", lg); }
  function catIcon(c) { return catStyle(c).i; }

  /* =============================== điều hướng =============================== */
  var S = { tab: "home", month: QG.ym(new Date()), statMode: "cash", statBy: "asset", aFilter: "all", eFilter: "all", stack: [] };
  var PAGES = {};

  function setTab(t) {
    S.tab = t;
    ["home", "money", "rems", "assets"].forEach(function (x) { var b = $("#n-" + x); if (b) b.classList.toggle("on", x === t); });
    renderTab();
    $("#page").scrollTop = 0;
  }
  /** Ô chọn ngày/tháng/giờ: hiện chữ tiếng Việt gọn (dd/mm/yyyy, Tháng 12/2026, 08:00) thay cho ô gốc của máy
   *  – ô gốc vẫn nằm trong suốt bên trên để bấm mở bảng chọn của Android. */
  function pkText(el) {
    var v = el.value, t = el.type;
    if (!v) return t === "time" ? "Chọn giờ" : t === "month" ? "Chọn tháng" : "Chọn ngày";
    if (t === "date") return QG.dmy(v);
    if (t === "month") return "T" + (+v.slice(5)) + "/" + v.slice(0, 4);
    return v.slice(0, 5);
  }
  function fixPickers(root) {
    (root || document).querySelectorAll('input.in[type=date],input.in[type=month],input.in[type=time]').forEach(function (el) {
      if (el.parentNode.classList.contains("pk")) { el.parentNode.querySelector(".pv").textContent = pkText(el); return; }
      var w = document.createElement("span"); w.className = "pk in";
      w.setAttribute("style", el.getAttribute("style") || "");
      el.removeAttribute("style");
      el.parentNode.insertBefore(w, el);
      w.innerHTML = '<span class="pv"></span>' + ico(el.type === "time" ? "clock" : "calendar", 18);
      w.appendChild(el);
      w.querySelector(".pv").textContent = pkText(el);
    });
  }
  /* ---- ô nhập số tiền / số km: hiểu đúng hoặc báo rõ, không bao giờ âm thầm bỏ chữ ---- */
  var KM_KEYS = { odo: 1, kmLast: 1, kmEvery: 1 };
  function moneyInput(t, f, tp, ev) {
    var k = t.getAttribute("data-money"), raw = t.value;
    var pasted = ev && (/^insertFrom|insertReplacement/.test(ev.inputType || "") || (ev.data && /[^\d]/.test(ev.data)));   // gõ "." "," hay chữ → đọc cả chuỗi
    // gõ phím từng số: chỉ có số và dấu chấm nhóm nghìn do app tự thêm → định dạng lại ngay
    // (dán vào thì luôn đọc kỹ cả chuỗi: "1.5" dán vào KHÔNG thành 15)
    if (!pasted && f[k + "Raw"] == null && /^[\d.]*$/.test(raw)) {
      var v = digits(raw);
      f[k] = v; delete f[k + "Raw"]; delete f[k + "Err"];
      var s = v ? QG.fmt(v) : "";
      if (t.value !== s) { var end = t.value.length - t.selectionEnd; t.value = s; var pos = Math.max(0, s.length - end); try { t.setSelectionRange(pos, pos); } catch (e) {} }
    } else if (/^[\d.]*$/.test(raw) && !pasted && (raw === "" || /^\d+$/.test(raw))) {
      // đang sửa lại chữ thành số thuần
      f[k] = digits(raw); delete f[k + "Raw"]; delete f[k + "Err"]; t.value = f[k] ? QG.fmt(f[k]) : "";
    } else {
      // dán / gõ chữ: "850k", "1,5 triệu"… → hiểu theo đơn vị; không chắc thì báo, giữ nguyên chữ
      var r = KM_KEYS[k] ? kmParse(raw) : QG.parseAmount(raw);
      f[k + "Raw"] = raw;
      if (r.ok) { f[k] = r.v; delete f[k + "Err"]; } else { f[k] = 0; f[k + "Err"] = r.msg; }
      if (r.ok && /^[\d.,\s]+$/.test(raw)) { t.value = r.v ? QG.fmt(r.v) : ""; delete f[k + "Raw"]; }   // dán "1.500.000" → số đẹp luôn
    }
    moneyHint(t, f);
    if (tp.name === "exp") updFuel(f, tp.p);
  }
  function kmParse(raw) {
    var s = String(raw).toLowerCase().replace(/\s*(km|cây số|cây)\s*$/, "").trim();
    if (/^\d+$/.test(s)) return { ok: true, v: +s };
    if (/^\d{1,3}([.,\s]\d{3})+$/.test(s)) return { ok: true, v: +s.replace(/\D/g, "") };
    return { ok: false, msg: "Chưa hiểu số km “" + String(raw).trim() + "” – anh gõ dạng 12450" };
  }
  /** Rời ô: nếu đã hiểu được thì đổi chữ thành số đẹp (850k → 850.000) */
  function moneyCommit(t) {
    var tp = top(); if (!tp || !tp.p.f) return;
    var f = tp.p.f, k = t.getAttribute("data-money");
    if (f[k + "Raw"] != null && !f[k + "Err"]) { t.value = f[k] ? QG.fmt(f[k]) : ""; delete f[k + "Raw"]; moneyHint(t, f); }
    // số tiền đổi → các gợi ý phụ thuộc số tiền (trả một phần kỳ cố định…) cần vẽ lại
    var rp = k === "amt" && tp.name === "exp" && f.pick ? QG.byId(D.rems, f.pick) : null;
    if (rp && +rp.amt > 0) setTimeout(function () { if (top() === tp) renderTop(false); }, 0);     // vẽ lại sau sự kiện blur, chỉ khi lịch có số tiền cố định
  }
  function moneyHint(t, f) {
    var k = t.getAttribute("data-money"), box = t.closest(".money") || t.closest(".f") || t.parentNode;
    var el = box.querySelector(".mhint[data-k='" + k + "']");
    var raw = f[k + "Raw"], err = f[k + "Err"], txt = "", cls = "";
    if (err) { txt = err; cls = "bad"; }
    else if (raw != null && f[k]) { txt = "= " + QG.fmt(f[k]) + (KM_KEYS[k] ? " km" : " đ"); cls = "ok"; }
    else if (k === "amt" && f.amt > 0 && f.amt < 1000) { txt = "Số tiền rất nhỏ: " + QG.fmt(f.amt) + " đ – anh kiểm tra lại có thiếu số 0 không"; cls = "warnh"; }
    if (!txt) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.setAttribute("data-k", k); box.appendChild(el); }
    el.className = "mhint " + cls; el.textContent = txt;
  }
  /** Sau khi vẽ lại form: trả lại chữ anh đang gõ dở (chưa hiểu được) và dòng gợi ý */
  function restoreMoney(root) {
    var tp = top(); if (!tp || !tp.p.f) return;
    var f = tp.p.f;
    root.querySelectorAll("[data-money]").forEach(function (t) {
      var k = t.getAttribute("data-money");
      if (f[k + "Raw"] != null) t.value = f[k + "Raw"];
      moneyHint(t, f);
    });
  }
  /** Ô số nào đang có chữ chưa hiểu? → trả câu báo lỗi */
  function moneyErr(f) {
    for (var k in f) if (/Err$/.test(k) && f[k]) return { k: k.slice(0, -3), msg: f[k] };
    return null;
  }
  function renderTab() {
    var h = TABS[S.tab]();
    $("#page").innerHTML = h;
    fixPickers($("#page")); selBar(); fitNums($("#page"));
    var dot = $("#remDot");
    if (dot) {
      var n = QG.upcoming(D, 7).filter(function (u) { return u.level === "red"; }).length;
      dot.textContent = n > 9 ? "9+" : n; dot.classList.toggle("hide", !n);
    }
  }
  function push(name, p) {
    p = p || {};
    if (DRAFTABLE[name] && !p.did) p.did = QG.uid("dr");
    S.stack.push({ name: name, p: p });
    renderTop(true, true);
  }
  function pop(n) {
    for (var i = 0; i < (n || 1); i++) { var e0 = S.stack.pop(); if (e0 && DRAFTABLE[e0.name]) forgetDraft(e0.p.did); }
    renderTop(true);
    renderTab();
  }
  function top() { return S.stack[S.stack.length - 1]; }
  function renderTop(fresh, anim) {
    var L = $("#layers");
    if (!S.stack.length) { L.innerHTML = ""; selBar(); micPos(); return; }
    var t = top();
    var st = 0, body = L.querySelector(".body");
    if (!fresh && body) st = body.scrollTop;
    var r = PAGES[t.name](t.p);
    if (VOICE_FORMS[t.name]) r = r.replace('<div class="act">', '<div class="act">' + MICBTN);
    if (window.QBIZ && QBIZ.bookTag) r = QBIZ.bookTag(t.name, r);       // bật Kinh doanh: ghi rõ đang ghi vào sổ nào   // form ghi: nói để điền vào chính form này
    // nút + ghi chi phí nổi ở mọi trang xem (không có ở trang nhập liệu)
    var fab = FAB_PAGES[t.name] ? '<button class="fab" data-a="fab" aria-label="Ghi chi phí">' + ico("plus", 28) + "</button>" : "";
    L.innerHTML = '<div class="layer' + (anim ? " anim" : "") + (fab ? " hasfab" : "") + '">' + r + fab + "</div>";
    fixPickers(L); restoreMoney(L); selBar(); micPos(); fitNums(L);
    if (t.name === "exp") updFuel(t.p.f, t.p);
    if (DRAFTABLE[t.name] && !t.p.f0) t.p.f0 = JSON.stringify(cleanF(t.p.f));
    body = L.querySelector(".body");
    if (body && st) body.scrollTop = st;
  }
  // trang tài sản đã có nút "Ghi chi phí cho …" ở chân trang nên không cần nút nổi
  var FAB_PAGES = { expList: 1, cats: 1 };
  /** Số tiền không bao giờ bị cắt: thu nhỏ chữ dần (tối đa còn 62%), vẫn không vừa thì cho xuống dòng */
  var FIT_SEL = "h1.lt,.mhero .hbig,.mhero .hgrid b,.kv2 b,.cpay b,.flow3 .v,.arbig .v,.arside .v,.chnum .v,.chnum .v2,.ar4 .bv,.cn,.item .amt,.ledger .lr b,.hero .big,.hero .v,.n30 .v,.stat .sv,.sv,.f3 .v,.c3 b,.money .row input";
  function fitNums(root) {
    if (!root) return;
    // ô ngày hẹp (chữ to): bỏ biểu tượng lịch trước, rồi mới thu chữ
    root.querySelectorAll(".pk").forEach(function (w) { var v = w.querySelector(".pv"), ic = w.querySelector("svg"); if (!v || !ic) return; ic.style.display = ""; if (v.scrollWidth > v.clientWidth + 1) ic.style.display = "none"; });
    root.querySelectorAll(FIT_SEL + ",.pk .pv").forEach(function (el) {
      if (el.tagName === "INPUT") return;
      el.style.fontSize = ""; el.style.whiteSpace = ""; el.classList.remove("fitw");
      if (!el.clientWidth || el.scrollWidth <= el.clientWidth + 1) return;
      var base = parseFloat(getComputedStyle(el).fontSize) || 16, fs = base;
      while (el.scrollWidth > el.clientWidth + 1 && fs > base * 0.62) { fs -= 0.5; el.style.fontSize = fs + "px"; }
      if (el.scrollWidth > el.clientWidth + 1) { el.style.whiteSpace = "normal"; el.classList.add("fitw"); }
    });
  }
  window.addEventListener("resize", function () { fitNums($("#page")); fitNums($("#layers")); });
  function refresh() { if (S.stack.length) renderTop(false); else renderTab(); }
  /** Nút Nói nổi: luôn trong tầm ngón cái, ở mọi màn hình (trừ khi đang gõ phím / mở bảng chọn) */
  function micPos() {
    var b = document.body, t = top(), L = document.querySelector("#layers .layer");
    b.classList.toggle("lay", !!t);
    b.classList.toggle("layfoot", !!(L && L.querySelector(".foot")));
    b.classList.toggle("layfab", !!(t && FAB_PAGES[t.name]));
  }
  function rerenderAll() { renderTab(); renderTop(false); }

  function layer(title, sub, body, foot, right) {
    return '<div class="top"><button class="navb" data-a="back" aria-label="Quay lại">' + ico("back", 24) + 'Trở về</button>' +
      '<div class="ttl"><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") + '</div><div class="act">' + (right || "") + "</div></div>" +
      '<div class="body"><div class="wrap" style="padding-top:8px">' + body + "</div></div>" + (foot ? '<div class="foot">' + foot + "</div>" : "");
  }

  /* ---- bảng chọn trượt lên ---- */
  var sheetCb = {};
  function sheet(title, html, handlers) {
    closeSheet();
    sheetCb = handlers || {};
    var bg = document.createElement("div"); bg.id = "sheetBg"; bg.setAttribute("data-a", "sheetClose");
    var s = document.createElement("div"); s.id = "sheet";
    s.innerHTML = '<div class="grab"></div><div class="sh"><b>' + esc(title) + '</b><button data-a="sheetClose">Xong</button></div><div class="sb">' + html + "</div>";
    document.body.appendChild(bg); document.body.appendChild(s);
    fitNums(s);
  }
  function closeSheet() { var a = $("#sheet"), b = $("#sheetBg"); if (a) a.remove(); if (b) b.remove(); }
  function confirmBox(msg, okText, fn, danger) {
    sheet("Xác nhận", '<div class="small" style="line-height:1.5;white-space:pre-line">' + esc(msg) + '</div><div class="row"><button class="btn ghost grow" data-a="sheetClose">Hủy</button><button class="btn grow' + (danger ? " danger" : "") + '" data-a="sheetFn" data-v="ok">' + esc(okText) + "</button></div>", { ok: fn });
  }

  /* =============================== phần dùng chung =============================== */
  function badge(level, text) { return '<span class="badge b-' + (level || "gray") + '">' + esc(text) + "</span>"; }
  function chips(list, cur, act, extra) {
    return '<div class="chips">' + list.map(function (o) {
      return '<button class="chip' + (o.v === cur ? " on" : "") + '" data-a="' + act + '" data-v="' + esc(o.v) + '"' + (extra || "") + ">" + esc(o.t) + "</button>";
    }).join("") + "</div>";
  }
  function upTile(u) {
    var a = QG.byId(D.assets, u.asset), r = u.kind === "rem" ? QG.byId(D.rems, u.id) : null;
    return u.kind === "warranty" ? tile("shield", "#007AFF") : u.kind === "doc" ? tile("doc", "#30B0C7")
      : r && r.cat ? catTile(QG.catOf(D, r.cat)) : r && r.rep === "km" ? tile("wrench", "#5856D6") : r && /lunar/.test(r.rep) ? tile("moon", "#AF52DE") : a ? assetTile(a) : tile("bell", "#FF3B30");
  }
  function upItem(u) {
    var t = upTile(u);
    return '<button class="item" data-a="openUp" data-k="' + u.kind + '" data-v="' + esc(u.id) + '">' + t + '<div class="grow"><div class="t">' +
      esc(u.title) + '</div><div class="s">' + esc(u.sub || "") + "</div></div>" + badge(u.level, u.text) + "</button>";
  }
  function expTitle(e) {
    var c = QG.catOf(D, e.cat), a = QG.byId(D.assets, e.asset);
    return c.name + (a ? " · " + a.name : "");
  }
  var SUBCTX = "";                 // đang ở trong màn chuyến / hồ sơ mua nào → không lặp lại liên kết về chính nó
  function expSub(e) {
    var bits = [];
    if (e.fuel && +e.fuel.liters) bits.push(QG.num1(+e.fuel.liters, 2) + " lít × " + QG.fmt(e.fuel.price) + "đ");
    if (+e.odo) bits.push(QG.fmt(e.odo) + " km");
    var n = QG.monthsOf(e);
    if (n > 1) bits.push("Chia " + n + " tháng " + QG.myLabel(e.from) + "–" + QG.myLabel(e.to));
    if (e.note) bits.push(e.note);
    if (e.files && e.files.length) bits.push(e.files.length + " ảnh");
    var bb = e.buy && QG.byId(D.buys || [], e.buy); if (bb && SUBCTX !== e.buy) bits.push("↳ hồ sơ mua " + bb.name);                // truy ngược, không phải giao dịch thứ hai
    if (e.trip && SUBCTX !== e.trip && QG.byId(D.trips || [], e.trip)) bits.push("↳ " + tripName(e.trip));
    if (e.fx) bits.unshift(fmtDec(e.fx.amt) + " " + e.fx.cur + (e.fx.est ? " · VND ước tính" : ""));
    var rf = 0; refundsOf(e).forEach(function (x) { rf += +x.amt; }); if (rf) bits.push("đã hoàn " + QG.fmtShort(rf));
    if (QG.isFuture(e)) bits.unshift("⚠ Ngày " + QG.dmy(e.date) + " chưa tới – không tính vào báo cáo, cần rà soát");
    if (e.trip && tripName(e.trip)) bits.unshift(tripName(e.trip));
    return bits.join(" · ");
  }
  function expItem(e, showDate, m, mode) {
    var c = QG.catOf(D, e.cat);
    var amount = m ? QG.amtIn(e, m, mode) : e.amt;
    var sub = (showDate ? QG.dm(e.date) + " · " : "") + (expSub(e) || QG.group(c.g).name);
    return '<button class="item" data-a="editExp" data-v="' + e.id + '">' + catTile(c) +
      '<div class="grow"><div class="t ell">' + esc(expTitle(e)) + '</div><div class="s ell">' + esc(sub) +
      '</div></div><div class="amt">' + QG.fmt(amount) + (m && amount !== +e.amt ? '<div class="tiny muted" style="font-weight:400">/ ' + QG.fmtShort(e.amt) + "</div>" : "") + "</div></button>";
  }
  function yearNav(y) {
    var cy = String(new Date().getFullYear());
    return '<div class="mnav"><button class="round" data-a="yearStep" data-v="-1" aria-label="Năm trước">' + ico("left") + '</button><div class="row" style="gap:0"><b>Năm ' + y + "</b>" + (y !== cy ? '<button class="today" data-a="thisMonth">Năm nay</button>' : "") +
      '</div><button class="round" data-a="yearStep" data-v="1" aria-label="Năm sau">' + ico("chev") + "</button></div>";
  }
  A.yearStep = function (d) { S.month = String(+S.month.slice(0, 4) + +d.v) + S.month.slice(4); renderTab(); };
  function monthNav(m, act) {
    var cur = QG.ym(new Date());
    return '<div class="mnav"><button class="round" data-a="' + act + '" data-v="-1" aria-label="Tháng trước">' + ico("left") + '</button><div class="row" style="gap:0"><b>Tháng ' +
      (+m.slice(5)) + "/" + m.slice(0, 4) + "</b>" + (m !== cur ? '<button class="today" data-a="thisMonth">Tháng này</button>' : "") + '</div><button class="round" data-a="' + act + '" data-v="1" aria-label="Tháng sau">' + ico("chev") + "</button></div>";
  }
  function chart(m, mode, filter, act) {
    var ms = [], max = 1;
    for (var i = 5; i >= 0; i--) { var k = QG.ymAdd(m, -i), v = QG.monthTotal(D, k, mode, filter); ms.push({ m: k, v: v }); if (v > max) max = v; }
    var run = runningMonth();
    return '<div class="chart">' + ms.map(function (x) {
      return '<button class="c' + (x.m === m ? " on" : "") + (x.m === run.m ? " run" : "") + '"' + (act ? ' data-a="' + act + '" data-v="' + x.m + '"' : "") + ' aria-label="' + QG.myLabel(x.m) + ": " + QG.fmt(x.v) + ' đồng"><i style="height:' +
        Math.max(3, Math.round(x.v / max * 84)) + 'px"></i><span>T' + (+x.m.slice(5)) + (x.m === run.m ? "*" : "") + "</span></button>";
    }).join("") + "</div>" + (ms.some(function (x) { return x.m === run.m; }) ? '<div class="tiny muted" style="margin-top:-4px">* T' + (+run.m.slice(5)) + " là tháng đang chạy – mới tính đến " + run.upto + "</div>" : "");
  }
  /** Tháng hiện tại chưa kết thúc: {m, day, upto:"11/12"} */
  function runningMonth() { var t = new Date(); return { m: QG.ym(t), day: t.getDate(), upto: QG.dm(QG.ymd(t)) }; }
  /** Tiền đã trả của tháng trước trong cùng khoảng ngày 1 → hôm nay (so sánh công bằng) */
  function samePeriodPrev(m, day, flt) {
    var pm = QG.ymAdd(m, -1), last = new Date(+pm.slice(0, 4), +pm.slice(5), 0).getDate(), dd = Math.min(day, last), t = 0;
    D.exps.forEach(function (e) { if ((e.date || "").slice(0, 7) === pm && +e.date.slice(8) <= dd && !QG.isFuture(e) && (!flt || flt(e))) t += +e.amt || 0; });
    return { v: t, label: "1–" + dd + "/" + (+pm.slice(5)) };
  }
  function pct(a, b, m) {
    if (!b) return "";
    var p = Math.round((a - b) / b * 100);
    return (p > 0 ? "▲ " : p < 0 ? "▼ " : "") + Math.abs(p) + "% so với T" + (+QG.ymAdd(m || S.month, -1).slice(5));
  }
  /** Thẻ tổng: số tiền lớn + thanh màu theo nhóm + chú thích */
  function heroCard(m, mode, label, act, withPaid) {
    var tot = QG.monthTotal(D, m, mode), prev = QG.monthTotal(D, QG.ymAdd(m, -1), mode);
    var byG = {};
    D.exps.forEach(function (e) { var v = QG.amtIn(e, m, mode); if (v) { var g = QG.catOf(D, e.cat).g; byG[g] = (byG[g] || 0) + v; } });
    var gs = Object.keys(byG).sort(function (a, b) { return byG[b] - byG[a]; });
    var h = '<button class="hero"' + (act ? ' data-a="' + act + '"' : "") + '><div class="row between" style="width:100%"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.3px">' + esc(label).replace(/ (\d+)$/, "\u00a0$1") + "</span>" +
      (m === runningMonth().m ? '<span class="badge b-gray">đến ' + runningMonth().upto + "</span>" : prev ? '<span class="badge ' + (tot > prev ? "b-red" : "b-green") + '">' + esc(pct(tot, prev, m)) + "</span>" : "") + "</div>";
    h += '<div class="big">' + money(tot) + "</div>";
    if (m === runningMonth().m) {
      var rm = runningMonth();
      if (mode === "cash") { var sp = samePeriodPrev(m, rm.day); h += '<div class="small muted" style="margin-top:-6px">Cùng kỳ T' + (+QG.ymAdd(m, -1).slice(5)) + " (" + sp.label + "): " + money(sp.v) + "</div>"; }
      else h += '<div class="small muted" style="margin-top:-6px">Tháng đang chạy – chưa so với tháng trước. Xem “Tiền đã trả” để so cùng kỳ.</div>';
    }
    if (withPaid) {
      var paid = QG.monthTotal(D, m, "cash");
      h += '<div class="small muted" style="margin-top:-8px">Đã trả trong tháng: <b style="color:var(--tx)">' + money(paid) + "</b>" + (paid !== tot ? '<br><span class="tiny">Khác nhau vì có khoản trả cho nhiều tháng (chia đều vào từng tháng).</span>' : "") + "</div>";
    }
    if (gs.length) {
      h += '<div class="stack" style="width:100%">' + gs.map(function (g) { return '<i style="width:' + (byG[g] / tot * 100) + "%;background:" + QH.ink(QG.group(g).color) + '"></i>'; }).join("") + "</div>";
      h += '<div class="legend" style="width:100%">' + gs.slice(0, 6).map(function (g) {
        return '<div><i style="background:' + QH.ink(QG.group(g).color) + '"></i><span class="ell">' + esc(QG.group(g).name.split(" – ")[0]) + "</span><b>" + QG.fmtShort(byG[g]) + "</b></div>";
      }).join("") + "</div>";
    }
    return h + "</button>";
  }

  A.moneyTrips = function () { S.moneyView = "trips"; setTab("money"); };
  A.goBook = function (d) { S.bookMode = d.v; S.moneyView = "book"; S.month = QG.ym(new Date()); setTab("money"); };
  /** Tiêu đề lớn của tab + nút phụ (nếu có) + nút Cài đặt luôn ở góc phải */
  /* Nút Nói đặt cố định ở đầu màn (không nổi, không che số tiền / nút bấm) */
  var MICBTN = '<button class="round mic" data-a="voice" aria-label="Nói để ghi">' + ico("mic") + "</button>";
  function tabHead(title, sub, extra) {
    return '<div class="thead">' + (sub ? '<div class="tsub">' + sub + "</div>" : "") +
      '<div class="row between" style="align-items:center;gap:10px"><div class="grow" style="min-width:0"><h1 class="lt">' + title + '</h1></div><div class="row" style="gap:8px">' + (extra || "") + MICBTN + '<button class="round" data-a="settings" aria-label="Cài đặt">' + ico("gear") + "</button></div></div></div>";
  }
  /** Dòng ngày ở đầu Tổng quan: 1 hàng – thứ, ngày dương · ngày âm */
  function dateLine(now) {
    var wd = WD[now.getDay()], ws = now.getDay() === 0 ? "CN" : "T" + (now.getDay() + 1);
    return '<span class="dl">' + ico("calendar", 14) + '<span class="wdl">' + wd + ",</span><span class=\"wds\">" + ws + ",</span>" + QG.dmy(QG.ymd(now)) + '</span><span class="dsep"></span><span class="dl">' + ico("moon", 14) + esc(QG.lunarStr(now)) + "</span>";
  }

  /** Cảnh báo tình trạng sổ (không đọc được / đang dùng bản trước / khôi phục dở) – luôn ở đầu Tổng quan và Cài đặt */
  function bookBanner() {
    if (bookState === "broken") return '<button class="warn row bad" role="alert" data-a="bookHelp">' + ico("info") + "<span><b>Không đọc được sổ trên máy.</b> App KHÔNG ghi gì để giữ bản gốc. Chạm để khôi phục từ bản sao lưu hoặc xuất bản cứu hộ.</span></button>";
    if (bookState === "stuck") return '<button class="warn row bad" role="alert" data-a="bookHelp">' + ico("info") + "<span><b>Lần khôi phục trước chưa hoàn tất.</b> App giữ nguyên mọi bản, chưa ghi gì. Chạm để xử lý.</span></button>";
    if (bookState === "invalid") return '<button class="warn row bad" role="alert" data-a="bookHelp">' + ico("info") + "<span><b>Sổ trên máy sai cấu trúc</b> (" + esc(bookIssues[0] || "") + (bookIssues.length > 1 ? " · +" + (bookIssues.length - 1) : "") + "). App KHÔNG ghi gì để giữ bản gốc. Chạm để xử lý.</span></button>";
    if (bookRules.length && bookState === "") return '<button class="warn row" role="status" data-a="bookHelp">' + ico("info") + "<span>Sổ có " + bookRules.length + " chỗ số liệu bất nhất cần rà soát. Chạm để xem.</span></button>";
    if (bookState === "prev") return '<button class="warn row" data-a="bookHelp">' + ico("info") + "<span>Bản sổ chính bị hỏng – đang mở bản lưu ngay trước đó (bản hỏng vẫn được giữ). Chạm để xem.</span></button>";
    return "";
  }
  A.bookHelp = function () {
    var t = bookState === "prev" ? "Sổ chính trên máy bị hỏng nên app đã mở bản lưu ngay trước đó. Thay đổi gần nhất có thể chưa có. Bản hỏng được giữ nguyên trong máy để cứu." :
      bookState === "stuck" ? "Lần khôi phục trước bị gián đoạn và app chưa chắc chắn trả được bộ cũ. Mọi bản (cũ, mới) đang được giữ nguyên – app không ghi, không xóa." :
      bookState === "invalid" ? "Sổ trên máy sai cấu trúc nên app không tự “sửa” thành sổ rỗng và đang chặn mọi thao tác lưu. Chi tiết: " + bookIssues.slice(0, 5).join(" · ") + "." :
      bookState === "" && bookRules.length ? "App kiểm sổ khi mở và thấy các chỗ số liệu bất nhất dưới đây (thường do dữ liệu cũ hoặc nhập lỗi trước đây). App vẫn dùng bình thường, không tự sửa số; anh sửa từng mục, hoặc khôi phục bản sao lưu đúng. Chi tiết: " + bookRules.slice(0, 6).join(" · ") + "." :
      "App không đọc được sổ dữ liệu. Để không ghi đè lên bản gốc bằng sổ trống, app đang chặn mọi thao tác lưu.";
    sheet("Tình trạng dữ liệu", '<div class="small" style="line-height:1.55">' + esc(t) + "</div>" +
      '<button class="btn" data-a="sheetFn" data-v="open">Khôi phục từ file sao lưu</button>' +
      (Q && Q.rescueExport ? '<button class="btn out" data-a="sheetFn" data-v="res">Xuất bản cứu hộ (toàn bộ tệp dữ liệu)</button>' : "") +
      (bookState === "prev" || (bookState === "" && bookRules.length) ? '<button class="btn ghost" data-a="sheetFn" data-v="okp">Đã hiểu</button>' : ""), {
      open: function () { closeSheet(); A.bkOpen(); },
      res: function () { closeSheet(); Q.rescueExport(); },
      okp: function () { if (bookState === "prev") bookState = ""; else bookRules = []; closeSheet(); renderTab(); }
    });
  };

  /* =============================== TAB: TỔNG QUAN =============================== */
  var TABS = {};
  TABS.home = function () {
    var now = new Date(), m = QG.ym(now), h = '<div class="wrap">';
    h += tabHead(D.set.name ? "Chào " + esc(D.set.name) : "Quản Gia", dateLine(now));
    h += bookBanner();
    if (updBanner) h += '<button class="warn row" data-a="settings">' + ico("download") + "<span>" + esc(updBanner) + "</span></button>";
    var fresh = !D.exps.length && !(D.incs || []).length && bookState !== "broken" && bookState !== "stuck";   // sổ hỏng: không mời nhập mới (sẽ không lưu được)
    // 1. Cần chú ý: tối đa 3 việc, quá hạn và hôm nay trước
    // 2.16: Thực thu – Thực chi – Chênh lệch lên đầu (người dùng thấy ngay), rồi Cần chú ý và thao tác nhanh
    var at = attention(m), hAtt = '';
    hAtt += '<div class="row between hhead"><h2>Cần chú ý</h2>' + (at.length > 3 ? '<button class="link" data-a="attnAll">Xem tất cả (' + at.length + ")</button>" : "") + "</div>";
    hAtt += at.length ? '<div class="list alist">' + at.slice(0, 3).map(function (x) { return urg(x); }).join("") + "</div>" : '<div class="calm">' + ico("check", 18) + (fresh ? "Chưa có việc nào – đặt nhắc hóa đơn để app báo trước hạn" : "Không có việc gấp – các khoản sắp tới đều còn xa") + "</div>";
    // thao tác nhanh (giống sổ Kinh doanh): một chạm vào đúng biểu mẫu, không thêm bước
    var hQa = fresh ? "" : '<div class="bshort qact">' + [["receipt", "#FF3B30", "Ghi chi", "newExp"], ["download", "#34C759", "Ghi thu", "newInc"], ["mic", "#5856D6", "Nói", "voice"], ["bell", "#FF9500", "Nhắc", "newRem"]].map(function (x) {
      return '<button data-a="' + x[3] + '">' + tile(x[0], x[1]) + "<span>" + x[2] + "</span></button>"; }).join("") + "</div>";
    if (fresh) {
      h += hAtt + hQa;
      h += n30Line() + draftLine() + tripLine();
      if (Q && !Q.notifOk() && D.rems.length) h += '<button class="warn" data-a="askNotif">Thông báo đang tắt nên app chưa nhắc được. Chạm để bật.</button>';
      // người mới: mời ghi khoản đầu tiên, không bắt tạo Nhà/Xe trước
      h += '<div class="card start"><div class="sgrid">' + [["receipt", "#0A7D5F", "Ghi chi", "newExp"], ["bell", "#FF9500", "Nhắc hạn", "newBill"], ["doc", "#30B0C7", "Giấy tờ", "tab"]].map(function (x) {
        return '<button class="sg" data-a="' + x[3] + '"' + (x[3] === "tab" ? ' data-v="assets"' : "") + '><span class="sgi" style="' + QH.s(x[1]) + '">' + ico(x[0], 24) + "</span><span>" + x[2] + "</span></button>";
      }).join("") + '</div><b style="font-size:18px">Bắt đầu trong 15 giây</b><div class="small muted" style="line-height:1.5">Ghi một khoản vừa trả, hoặc đặt nhắc một hóa đơn hằng tháng (điện, nước, học phí…). Nhà, xe, thiết bị có thể thêm sau.</div>' +
        '<button class="btn" data-a="newExp">' + ico("receipt", 20) + "Ghi khoản chi đầu tiên</button>" +
        '<button class="btn out" data-a="newBill">' + ico("bell", 20) + "Đặt nhắc hóa đơn đầu tiên</button>" +
        '<button class="link" data-a="tab" data-v="assets" style="align-self:center">Thêm nhà, xe, thiết bị (không bắt buộc)</button></div>';
      return h + "</div>";
    }
    // 2. Tháng này
    h += '<div class="row between hhead"><h2>Tháng này</h2><div class="row" style="gap:14px"><button class="link" data-a="calOpen">Lịch</button><button class="link" data-a="goBook" data-v="paid">Sổ Thu – Chi</button></div></div>';
    h += monthHero(m);
    var alloc = QG.monthTotal(D, m, "alloc"), paid = QG.monthTotal(D, m, "cash"), trM = 0, trN = {};
    D.exps.forEach(function (e) { var tr = e.trip && QG.byId(D.trips, e.trip); if (tr && (e.date || "").slice(0, 7) === m && !QG.isFuture(e)) { trM += +e.amt; trN[tr.name] = 1; } });
    if (trM) h += '<button class="tiny muted plain" data-a="moneyTrips" style="text-align:left;width:100%;padding:0 4px;margin-top:-6px">' + ico("luggage", 13) + " Trong tiền đã trả có " + money(trM) + " cho chuyến & dự án (" + esc(Object.keys(trN).join(", ")) + ") · thường nhật " + money(paid - trM) + "</button>";
    if (alloc !== paid) h += '<button class="allocline" data-a="goBook" data-v="alloc"><span class="tiny muted">Chi phí tính cho tháng (chia đều khoản trả nhiều tháng)</span><b>' + money(alloc) + "</b></button>";
    h += hAtt + hQa;
    h += n30Line() + draftLine() + tripLine();
    if (Q && !Q.notifOk() && D.rems.length) h += '<button class="warn" data-a="askNotif">Thông báo đang tắt nên app chưa nhắc được. Chạm để bật.</button>';
    // 3. Gần đây
    var rec = recentTx(), n = S.recentMore ? 8 : 3;
    if (rec.length) {
      h += '<div class="row between hhead"><h2>Gần đây</h2>' + (rec.length > 3 ? '<button class="link" data-a="recentMore">' + (S.recentMore ? "Thu gọn" : "Xem thêm") + "</button>" : "") + "</div>";
      h += '<div class="list">' + rec.slice(0, n).map(function (x) { return x.inc ? incItem(x.x, true) : expItem(x.x, true); }).join("") + "</div>";
    }
    return h + "</div>";
  };
  /** Mọi việc cần chú ý, gấp nhất trước: quá hạn → hôm nay → sắp tới */
  function attention(m) {
    var out = [], payIds = {};
    toPay(99).forEach(function (x) { payIds[x.r.id] = 1; out.push({ d: x.s.days, h: payRow(x) }); });
    QG.upcoming(D, 30).forEach(function (u) {
      if (u.level === "green" || (u.kind === "rem" && payIds[u.id])) return;
      out.push({ d: u.days == null ? (u.level === "red" ? 0 : 7) : u.days, h: upItem(u) });
    });
    pendingTpl(m).forEach(function (t) {
      var g = incG(t.g);
      out.push({ d: 0, h: '<div class="item pay">' + tile(g[2], g[3]) + '<div class="grow"><div class="t">' + esc(t.name) + " tháng " + (+m.slice(5)) + ' đã nhận chưa?</div><div class="s">Mẫu ' + QG.fmt(t.amt) + "đ · " + (tplDay(t, m) < t.day ? "ngày " + tplDay(t, m) + " (cuối tháng)" : "ngày " + t.day) + '</div></div><button class="btn sm" data-a="newInc" data-tpl-id="' + t.id + '">Ghi đã nhận</button></div>' });
    });
    out = out.concat(budAttention());
    if (window.QLUI) out = out.concat(QLUI.attention());               // sổ vay: chỉ khoản quá hạn / đến hạn
    var di = dataIssues().length;
    if (di) out.push({ d: -1, h: '<button class="item" data-a="review">' + tile("info", "#C0392B") + '<div class="grow"><div class="t">' + di + ' mục ngày không hợp lệ cần rà soát</div><div class="s">Dữ liệu cũ có ngày không tồn tại / mâu thuẫn – app không tự dời ngày</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" });
    var fu = futureExps().length;
    if (fu) out.push({ d: 0, h: '<button class="item" data-a="review">' + tile("info", "#A05A00") + '<div class="grow"><div class="t">' + fu + ' khoản cần rà soát</div><div class="s">Ngày trả chưa tới – không tính vào báo cáo</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" });
    out.sort(function (a, b) { return a.d - b.d; });
    return out;
  }
  /** Vạch màu bên trái theo mức gấp (kèm chữ trạng thái sẵn có – không chỉ dựa vào màu) */
  function urg(x) { var c = x.d < 0 ? "red" : x.d <= 3 ? "amb" : "grn"; return x.h.replace(/class="item( |")/, 'class="item au-' + c + '$1'); }
  A.attnAll = function () { push("attn", {}); };
  PAGES.attn = function () {
    var at = attention(QG.ym(new Date()));
    return layer("Cần chú ý", at.length + " việc", at.length ? '<div class="list">' + at.map(function (x) { return x.h; }).join("") + "</div>" : '<div class="empty">Không có việc nào 👍</div>');
  };
  /** Bản nháp: 1 nháp thì hiện thẳng, từ 2 nháp gom thành 1 dòng */
  /** Thẻ nháp ngắn: "Sửa đơn DH0001 · 600.000đ · Kinh doanh" – nút chính Tiếp tục, Bỏ nháp là nút phụ (có xác nhận) */
  function draftShort(x) {
    var nm = draftName(x), lab = draftLabel(x.p, nm), book = BIZ_DRAFT[nm] || nm === "bizExp" ? "Kinh doanh" : (D.biz && D.biz.on ? "Gia đình" : "");
    return (nm === "orderForm" && x.p.id ? "" : DRAFT_KIND[nm] + " · ") + lab + (book ? " · " + book : "");
  }
  function draftRow(x, el) {
    return '<' + el + ' class="' + (el === "div" ? "draftbar" : "item") + '">' + tile("pencil", "#0A7D5F") + '<div class="grow"><div class="t">' + esc(draftShort(x)) + '</div><div class="s">' + (isEditDraft(x.p, draftName(x)) ? "đang sửa dở" : "đang nhập dở") + ' · chưa lưu – không đổi sổ, công nợ hay tồn</div></div><button class="btn sm" data-a="resumeDraft" data-v="' + x.p.did + '">Tiếp tục</button><button class="link" data-a="dropDraft" data-v="' + x.p.did + '" style="color:var(--tx2)">Bỏ nháp</button></' + el + ">";
  }
  function draftLine() {
    var ds = S.drafts || [];
    if (!ds.length) return "";
    if (ds.length === 1) return draftRow(ds[0], "div");
    return '<button class="draftbar plain" data-a="draftsAll">' + tile("pencil", "#0A7D5F") + '<div class="grow"><div class="t">' + ds.length + ' bản nháp đang dở</div><div class="s">' + esc(ds.map(function (y) { return DRAFT_KIND[draftName(y)]; }).join(", ")) + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
  }
  A.draftsAll = function () {
    var ds = S.drafts || [];
    sheet(ds.length + " bản nháp", '<div class="list">' + ds.map(function (x) {
      return draftRow(x, "div").replace('class="draftbar"', 'class="item"');
    }).join("") + "</div>");
  };
  /** Chuyến đang đi: một lối ghi nhanh duy nhất */
  function tripLine() {
    var td = QG.ymd(new Date()), on = (D.trips || []).filter(function (t) { return tripOn(t, td) && t.kind !== "project"; });
    if (!on.length) return "";
    var t = on[0], n = QG.daysBetween(QG.parseD(t.from), QG.today()) + 1;
    return '<div class="tripbar">' + tripTile(t) + '<button class="grow plain" data-a="openTrip" data-v="' + t.id + '"><div class="t">Đang ' + (t.kind === "work" ? "công tác" : t.kind === "event" ? "diễn ra" : "đi") + ": " + esc(t.name) + '</div><div class="s">Ngày ' + n + (t.to ? "/" + tripDays(t) : "") + " · đã chi " + money(tripTotal(t)) + (+t.budget ? " / " + QG.fmtShort(+t.budget) : "") + (on.length > 1 ? " · +" + (on.length - 1) + " chuyến khác" : "") + '</div></button><button class="btn sm" data-a="tripExp" data-v="' + t.id + '">Ghi chi</button></div>';
  }
  function recentTx() {
    var a = D.exps.map(function (e) { return { d: e.date, ts: e.ts || 0, x: e }; }).concat((D.incs || []).map(function (x) { return { d: x.date, ts: x.ts || 0, x: x, inc: 1 }; }));
    return a.sort(function (p, q) { return p.d < q.d ? 1 : p.d > q.d ? -1 : q.ts - p.ts; });
  }
  A.recentMore = function () { S.recentMore = !S.recentMore; renderTab(); };
  A.newBill = function () { var f = newRemDraft({}); f.rep = "month"; push("rem", { f: f }); };

  function payBlock(allPay) {
    return '<div class="row between" style="margin-bottom:-8px;padding:0 4px"><h2>Cần trả</h2>' + (allPay.length > 5 ? '<button class="link" data-a="payList">Xem tất cả (' + allPay.length + ")</button>" : '<span class="tiny muted">14 ngày tới & quá hạn</span>') + "</div>" +
      '<div class="list">' + allPay.slice(0, 5).map(payRow).join("") + "</div>";
  }
  /** Khoản cần trả: lịch có loại chi phí, đang bật, đến hạn trong 14 ngày hoặc đã quá hạn */
  function toPay(n) {
    return D.rems.filter(function (r) { return !r.off && r.cat && r.rep !== "km" && r.due; }).map(function (r) {
      var s = QG.remStatus(D, r); return { r: r, s: s, late: duePeriods(r).length };
    }).filter(function (x) { return x.s.days <= 14; }).sort(function (a, b) { return a.s.days - b.s.days; }).slice(0, n);
  }
  function payRow(x) {
    var r = x.r, s = x.s, who = r.asset ? QG.assetName(D, r.asset) : "";
    var when = s.days < 0 ? "quá " + (-s.days) + " ngày" + (x.late > 1 ? " · " + x.late + " kỳ chưa trả" : "") : s.days === 0 ? "hạn hôm nay" : "còn " + s.days + " ngày";
    return '<div class="item pay"><button class="grow plain" data-a="remSheet" data-v="' + r.id + '">' + remTile(r) + '<div class="grow"><div class="t">' + esc(r.title) + (who && r.title.indexOf(who) < 0 ? " · " + esc(who) : "") +
      '</div><div class="s"><span class="lv-' + s.level + '">Kỳ ' + QG.dm(r.due) + " · " + esc(when) + '</span></div></div></button><button class="btn sm" data-a="payRem" data-v="' + r.id + '">Ghi đã trả</button></div>';
  }
  /* ---- 30 ngày tới: cần để dành bao nhiêu ---- */
  /** Số tiền của 1 kỳ và nguồn của nó: đã chốt (anh nhập / theo hồ sơ mua) · ước tính (theo lần trả trước) · chưa rõ */
  function remAmt(r, per) {
    var paid = per ? paidFor(r, per) : 0;
    if (+r.amt > 0) {
      var left = Math.max(0, +r.amt - paid);
      return { v: left, src: "fixed", paid: paid, note: paid ? "cố định " + QG.fmt(r.amt) + "đ · đã trả " + QG.fmt(paid) + "đ, còn " + QG.fmt(left) + "đ" : "số tiền cố định anh đã nhập" };
    }
    // ước tính CHỈ theo lịch sử trả của đúng lịch nhắc này (không lấy khoản khác cùng loại)
    var last = lastPaid(r);
    if (last) { var tot = last.remPer ? paidFor(r, last.remPer) : +last.amt; return { v: tot, src: "est", note: "theo lần trả " + QG.dmy(last.date) }; }
    return { v: 0, src: "none", note: r.buy ? "chưa rõ số tiền – số dư hồ sơ mua xem riêng bên dưới" : "chưa rõ số tiền" };
  }
  /** Mỗi kỳ chỉ xuất hiện 1 lần: kỳ quá hạn tách riêng, kỳ trong 30 ngày tới (kể cả lịch hằng tuần có nhiều kỳ) */
  function next30() {
    var t = QG.ymd(QG.today()), end = QG.ymd(QG.addDays(QG.today(), 30)), o = { late: [], soon: [], fixed: 0, est: 0, none: 0, lateV: 0 };
    D.rems.forEach(function (r) {
      if (r.off || !r.cat || r.rep === "km" || !r.due) return;
      var d = r.due, g = 0;
      while (d && d <= end && g++ < 60) {
        var a = remAmt(r, d), x = { r: r, per: d, a: a, first: d === r.due };
        if (d < t) { o.late.push(x); o.lateV += a.v; }
        else { o.soon.push(x); if (a.src === "fixed") o.fixed += a.v; else if (a.src === "est") o.est += a.v; else o.none++; }
        if (!r.rep || r.rep === "none") break;
        var n = QG.advance(r, null, d); d = n ? QG.ymd(n) : null;
      }
    });
    var by = function (x, y) { return x.per < y.per ? -1 : x.per > y.per ? 1 : 0; };
    o.late.sort(by); o.soon.sort(by);
    // số dư giá mua của hồ sơ đang theo dõi: hiện riêng MỘT lần, không nhân vào từng đợt / phí, không cộng vào tổng
    o.buys = (D.buys || []).map(function (b) { var s0 = buySum(b); return { b: b, left: s0.left, on: s0.n > 0 && !s0.cancel }; }).filter(function (x) { return x.on && x.left > 0; });
    return o;
  }
  function vnd(v) { return v >= 1e6 ? String(Math.round(v / 1e5) / 10).replace(".", ",") + " triệu" : QG.fmt(v) + "đ"; }
  function n30Text(o) {
    var b = [];
    if (o.fixed) b.push(vnd(o.fixed) + " đã chốt");
    if (o.est) b.push((b.length ? "khoảng " : "Khoảng ") + vnd(o.est) + " ước tính");
    if (o.none) b.push(o.none + " khoản chưa rõ số tiền");
    if (o.buys && o.buys.length && !b.length) b.push("chưa có đợt nào có số tiền");
    return b.length ? b.join(" + ") : "Không có khoản nào";
  }
  /** Dòng tóm tắt trên Tổng quan / Nhắc việc */
  function n30Line() {
    var o = next30();
    if (!o.soon.length && !o.late.length && !o.buys.length) return "";
    return '<button class="n30" data-a="payList"><div class="grow"><div class="k">30 ngày tới cần trả</div><div class="v">' + esc(n30Text(o)) + "</div>" +
      (o.late.length ? '<div class="late">' + o.late.length + " kỳ quá hạn" + (o.lateV ? " · " + vnd(o.lateV) : "") + "</div>" : "") +
      (o.buys.length ? '<div class="tiny muted" style="margin-top:2px">Riêng hồ sơ mua còn ' + vnd(o.buys.reduce(function (t, x) { return t + x.left; }, 0)) + " theo giá mua (chưa chia đợt)</div>" : "") + '</div><span class="chev">' + ico("chev", 18) + "</span></button>";
  }
  function n30Row(x) {
    var r = x.r, who = r.asset ? QG.assetName(D, r.asset) : "", days = QG.daysBetween(QG.today(), QG.parseD(x.per));
    var when = days < 0 ? "quá " + (-days) + " ngày" : days === 0 ? "hạn hôm nay" : "còn " + days + " ngày";
    var amt = x.a.src === "none" ? '<span class="src none">Chưa rõ số tiền</span>' : '<b>' + (x.a.src === "est" ? "≈ " : "") + QG.fmt(x.a.v) + 'đ</b> <span class="src ' + x.a.src + '">' + (x.a.src === "fixed" ? "Đã chốt" : "Ước tính") + "</span>";
    return '<div class="item pay n30r"><button class="grow plain" data-a="remSheet" data-v="' + r.id + '">' + remTile(r) + '<div class="grow"><div class="t">' + esc(r.title) + (who && r.title.indexOf(who) < 0 ? " · " + esc(who) : "") +
      '</div><div class="s"><span class="lv-' + (days < 0 ? "red" : days <= 7 ? "amber" : "green") + '">Kỳ ' + fd(x.per) + " · " + when + '</span></div><div class="am">' + amt + '</div>' + (x.a.src === "none" ? "" : '<div class="s">' + esc(x.a.note) + "</div>") + "</div></button>" +
      (x.first ? '<button class="btn sm" data-a="payRem" data-v="' + r.id + '">Ghi đã trả</button>' : '<span class="tiny muted nxt">kỳ sau</span>') + "</div>";
  }
  A.payList = function () { push("payList", {}); };
  PAGES.payList = function () {
    var o = next30(), h = "";
    h += '<div class="card n30c"><div class="tiny muted" style="font-weight:600;letter-spacing:.3px">30 NGÀY TỚI · ĐẾN ' + QG.dmy(QG.ymd(QG.addDays(QG.today(), 30))) + '</div><div class="v">' + esc(n30Text(o)) + '</div><div class="tiny muted" style="line-height:1.45">Đã chốt = số anh nhập cố định hoặc còn phải trả theo hồ sơ mua · Ước tính = theo lần trả trước · Không tính khoản quá hạn. Bấm vào dòng để xem/sửa; app không tự ghi giao dịch.</div></div>';
    if (o.buys.length) h += '<div class="cap">Số dư giá mua còn phải trả (chưa chia đợt – không cộng vào tổng trên)</div><div class="list">' + o.buys.map(function (x) { return '<button class="item" data-a="openBuy" data-v="' + x.b.id + '">' + tile("bag", "#A2845E") + '<div class="grow"><div class="t">' + esc(x.b.name) + '</div><div class="s">Còn phải trả theo giá mua</div></div><b class="amt">' + money(x.left) + "</b></button>"; }).join("") + "</div>";
    if (o.late.length) h += '<div class="cap">Quá hạn · ' + o.late.length + " kỳ" + (o.lateV ? " · " + vnd(o.lateV) : "") + '</div><div class="list">' + o.late.map(n30Row).join("") + "</div>";
    h += '<div class="cap">30 ngày tới · ' + o.soon.length + ' kỳ</div>' + (o.soon.length ? '<div class="list">' + o.soon.map(n30Row).join("") + "</div>" : '<div class="empty">Không có khoản nào đến hạn trong 30 ngày tới 👍</div>');
    h += '<button class="dashed" data-a="newBill">+ Đặt nhắc hóa đơn</button>';
    return layer("Cần trả", o.late.length + o.soon.length + " kỳ", h);
  };
  A.payRem = function (d) {
    var r = QG.byId(D.rems, d.v);
    if (!r) return;
    var f = newExpDraft({ cat: r.cat, asset: r.asset, note: r.title });
    f.trip = ""; f.tripAuto = false; f.fxOn = false; f.fxTouched = false; f.fxAmt = ""; f.fxRate = "";                          // khoản phải trả định kỳ là thường nhật – chỉ gắn chuyến khi anh chọn
    applyRemBuy(f, r);
    f.doneKey = f.cat + "|" + f.asset; pickRem(f, r);
    var last = lastPaid(r) || D.exps.filter(function (e) { return e.cat === r.cat && (e.asset || "") === (r.asset || ""); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
    push("exp", { payFor: r.id, lastAmt: last ? last.amt : 0, f: f });
  };

  /* =============================== TAB: TÀI SẢN =============================== */
  TABS.assets = function () {
    var f = S.aFilter, h = '<div class="wrap">';
    h += tabHead("Tài sản", "", '<button class="round" data-a="newAsset" aria-label="Thêm tài sản">' + ico("plus") + "</button>");
    // tìm giấy tờ: tên tài sản · tên giấy tờ · loại · số hiệu đã nhập (không OCR)
    if (D.assets.length || D.docs.length) h += '<div class="srch"><input class="in" id="aq" data-aq="1" value="' + esc(S.aq || "") + '" placeholder="Tìm giấy tờ: tên xe, nhà, thiết bị, số hiệu…" autocomplete="off" aria-label="Tìm giấy tờ">' + (S.aq ? '<button class="round sm" data-a="aqClr" aria-label="Xóa từ khóa">' + ico("x", 16) + "</button>" : "") + "</div>";
    if (String(S.aq || "").trim()) return h + docSearch(S.aq) + "</div>";
    h += '<div class="chips scroll">' + [["all", "Tất cả", "grid", "#8E8E93"], ["house", "Nhà", "house", ACOL.house], ["vehicle", "Xe", "moto", ACOL.vehicle], ["device", "Thiết bị", "device", ACOL.device], ["member", "Thành viên", "member", ACOL.member], ["buys", "Mua sắm lớn", "bag", "#A2845E"], ["docs", "Hồ sơ giấy tờ", "doc", "#30B0C7"]].map(function (x) {
      return '<button class="chip' + (f === x[0] ? " on" : "") + '" data-a="aFilter" data-v="' + x[0] + '"><span class="dot" style="' + QH.s(x[3]) + '">' + ico(x[2]) + "</span>" + x[1] + "</button>";
    }).join("") + "</div>";
    if (f === "docs") return h + docsAll() + "</div>";
    if (f === "buys") return h + buysAll() + "</div>";
    if (!D.assets.length) h += '<div class="empty"><b>Chưa có tài sản nào</b>Bấm + để thêm nhà, xe, thiết bị hoặc thành viên.</div>';
    ["house", "vehicle", "device", "member"].forEach(function (t) {
      if (f !== "all" && f !== t) return;
      var list = D.assets.filter(function (a) { return a.type === t; });
      if (!list.length) { if (f === t) h += '<button class="dashed" data-a="newAsset" data-v="' + t + '">+ Thêm ' + QG.TYPES[t].name.toLowerCase() + "</button>"; return; }
      if (t === "device") list.sort(function (a, b) { return (a.wEnd || "9999") < (b.wEnd || "9999") ? -1 : 1; });
      h += '<div class="cap">' + QG.TYPES[t].many + '</div><div class="list">' + list.map(assetRow).join("") + "</div>";
    });
    var bl = (D.buys || []).filter(function (b) { return !b.asset || !QG.byId(D.assets, b.asset); });
    if (f === "all" && bl.length) h += '<div class="cap">Món mua lớn khác</div><div class="list">' + bl.map(buyRow).join("") + "</div>";
    if (f === "all") h += '<button class="dashed" data-a="newBuy">' + ico("bag", 16) + " Thêm mua sắm lớn</button>";
    return h + "</div>";
  };
  /** Kết quả tìm giấy tờ: tên giấy tờ · tài sản · hạn → mở thẳng hồ sơ */
  function docSearch(raw) {
    var q = QG.norm(raw).trim(), words = q.split(/\s+/).filter(Boolean);
    var hit = function (txt) { var n = QG.norm(txt); return words.every(function (w) { return n.indexOf(w) >= 0; }); };
    var docs = D.docs.filter(function (d) { var a = QG.byId(D.assets, d.asset); return hit([d.title, d.kind, d.refNo || "", d.note || "", a ? a.name : "", a && a.house ? QG.assetName(D, a.house) : ""].join(" ")); });
    docs.sort(function (x, y) { return (x.expiry || "9999") < (y.expiry || "9999") ? -1 : 1; });
    var withDoc = {}; docs.forEach(function (d) { withDoc[d.asset] = 1; });
    var as = D.assets.filter(function (a) { return !withDoc[a.id] && hit(a.name + " " + (a.room || "")); });
    var h = '<div class="tiny muted" style="padding:0 4px">Tìm “' + esc(raw.trim()) + "” · " + docs.length + " giấy tờ" + (as.length ? " · " + as.length + " tài sản chưa có giấy tờ khớp" : "") + "</div>";
    if (!docs.length && !as.length) return h + '<div class="empty"><b>Không thấy giấy tờ nào khớp “' + esc(raw.trim()) + '”</b>Thử tên xe / nhà / thiết bị, loại giấy (cà vẹt, bảo hành…) hoặc số hiệu đã nhập.<button class="btn out" data-a="aqClr" style="margin-top:10px">Bỏ tìm</button></div>';
    if (docs.length) h += '<div class="list">' + docs.map(function (d) {
      var a = QG.byId(D.assets, d.asset), left = d.expiry ? QG.daysBetween(QG.today(), QG.parseD(d.expiry)) : null;
      var sub = [a ? a.name : "Khác", d.expiry ? "hạn " + QG.dmy(d.expiry) : "không có hạn", d.refNo ? "số " + d.refNo : ""].filter(Boolean).join(" · ");
      return '<button class="item" data-a="openDoc" data-v="' + d.id + '">' + tile("doc", "#30B0C7") + '<div class="grow"><div class="t ell">' + esc(d.title) + '</div><div class="s">' + esc(sub) + "</div></div>" +
        (left != null && left <= 60 ? badge(left < 0 ? "red" : left <= 7 ? "red" : "amber", left < 0 ? "Hết hạn" : "Còn " + left + " ngày") : '<span class="chev">' + ico("chev", 18) + "</span>") + "</button>";
    }).join("") + "</div>";
    if (as.length) h += '<div class="cap">Tài sản khớp tên – chưa có giấy tờ khớp</div><div class="list">' + as.map(assetRow).join("") + "</div>";
    return h;
  }
  A.aqClr = function () { S.aq = ""; renderTab(); };
  /** Mọi hồ sơ mua (đã gắn Nhà/Xe/Thiết bị và món độc lập) chia theo tình trạng thanh toán */
  function buysAll() {
    var bs = D.buys || [];
    if (!bs.length) return '<div class="empty"><b>Chưa có hồ sơ mua sắm lớn</b>Lưu giá mua, tiền cọc, các đợt trả của nhà, xe, thiết bị…</div><button class="dashed" data-a="newBuy">' + ico("bag", 16) + " Thêm mua sắm lớn</button>";
    var grp = { left: [], done: [], rec: [], cancel: [] };
    bs.forEach(function (b) { var s = buySum(b); (s.cancel ? grp.cancel : !s.n ? grp.rec : s.left ? grp.left : grp.done).push(b); });
    var h = "";
    [["left", "Còn phải trả"], ["done", "Đã trả đủ"], ["rec", "Chỉ lưu hồ sơ – chưa theo dõi thanh toán"], ["cancel", "Đã hủy"]].forEach(function (x) {
      var list = grp[x[0]]; if (!list.length) return;
      var tot = 0; if (x[0] === "left") list.forEach(function (b) { tot += buySum(b).left; });
      h += '<div class="cap">' + x[1] + (tot ? " · " + QG.fmtShort(tot) : "") + '</div><div class="list">' + list.map(buyRow).join("") + "</div>";
    });
    return h + '<button class="dashed" data-a="newBuy">' + ico("bag", 16) + " Thêm mua sắm lớn</button>";
  }
  /** Tất cả hồ sơ giấy tờ, gom theo tài sản – tra cứu nhanh khi cần */
  function docsAll() {
    if (!D.docs.length) return '<div class="empty"><b>Chưa lưu hồ sơ nào</b>Mở một tài sản → tab Hồ sơ để chụp cà vẹt, sổ hồng, phiếu bảo hành, CCCD…</div>';
    var h = "", by = {};
    D.docs.forEach(function (d) { (by[d.asset] = by[d.asset] || []).push(d); });
    Object.keys(by).forEach(function (aid) {
      var a = QG.byId(D.assets, aid);
      h += '<div class="cap">' + esc(a ? a.name : "Giấy tờ chung") + '</div><div class="list">' + by[aid].map(function (d) {
        var f = (d.files || [])[0], img = f && /^image/.test(f.mime);
        var left = d.expiry ? QG.daysBetween(QG.today(), QG.parseD(d.expiry)) : null;
        return '<button class="item" data-a="openDoc" data-v="' + d.id + '">' + (img ? '<img src="' + esc(fileUrl(f.file)) + '" alt="" style="width:32px;height:32px;border-radius:8px;object-fit:cover">' : tile("doc", "#30B0C7")) +
          '<div class="grow"><div class="t ell">' + esc(d.title) + '</div><div class="s">' + esc(d.kind + " · " + (d.files || []).length + " file" + (d.expiry ? " · hạn " + QG.dmy(d.expiry) : "")) + "</div></div>" +
          (left != null && left <= 60 ? badge(left <= 7 ? "red" : "amber", left < 0 ? "Hết hạn" : "Còn " + left + " ngày") : '<span class="chev">' + ico("chev", 18) + "</span>") + "</button>";
      }).join("") + "</div>";
    });
    return h;
  }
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
      sub = [QG.assetName(D, a.house), a.room, a.wEnd ? "BH đến " + QG.dmy(a.wEnd) : ""].filter(Boolean).join(" · ");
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
    return '<button class="item" data-a="openAsset" data-v="' + a.id + '">' + assetTile(a) + '<div class="grow"><div class="t ell">' + esc(a.name) +
      '</div><div class="s ell">' + esc(sub || QG.TYPES[a.type].name) + "</div></div>" + (b || '<span class="chev">' + ico("chev", 18) + "</span>") + "</button>";
  }

  /* =============================== TAB: CHI PHÍ =============================== */
  TABS.money = function () {
    var v = S.moneyView || "book";
    var h = '<div class="wrap">' + tabHead("Thu – Chi", "", '<button class="round" data-a="newExp" aria-label="Ghi chi nhanh">' + ico("plus") + "</button>");
    h += '<div class="seg seg4"><button class="' + (v === "book" ? "on" : "") + '" data-a="moneyView" data-v="book">Sổ</button><button class="' + (v === "stats" ? "on" : "") + '" data-a="moneyView" data-v="stats">Phân tích</button><button class="' + (v === "trips" ? "on" : "") + '" data-a="moneyView" data-v="trips" aria-label="Chuyến và dự án">Chuyến</button><button class="' + (v === "bud" ? "on" : "") + '" data-a="moneyView" data-v="bud">Ngân sách</button></div>';
    h += S.per === "y" && v === "book" ? yearNav(S.month.slice(0, 4)) : monthNav(S.month, "month");
    return h + (v === "stats" ? statsBody() : v === "trips" ? tripsBody() : v === "bud" ? budBody() : bookBody()) + "</div>";
  };
  /** Một nút Bộ lọc (nhóm chi · chuyến/dự án · tài sản) + các lọc đang bật có nút bỏ, thay cho nhiều hàng chip */
  function filterBar(f, sc, ea) {
    var on = [], g = f !== "all" && QG.GROUPS.filter(function (x) { return x.id === f; })[0];
    if (g) on.push(["g", g.name]);
    if (sc !== "all") { var tr = sc.indexOf("t:") === 0 && QG.byId(D.trips, sc.slice(2)); on.push(["s", sc === "daily" ? "Thường nhật" : sc === "trip" ? "Mọi chuyến" : tr ? tr.name : "Chuyến"]); }
    if (ea) on.push(["a", (QG.byId(D.assets, ea) || {}).name || "Tài sản"]);
    return '<div class="row fbar" style="gap:6px;align-items:center;flex-wrap:wrap"><button class="chip' + (on.length ? " on" : "") + '" data-a="eFilt">' + ico("list", 15) + "Bộ lọc" + (on.length ? " (" + on.length + ")" : "") + "</button>" +
      on.map(function (x) { return '<button class="chip sel" data-a="eFiltRm" data-v="' + x[0] + '" aria-label="Bỏ lọc ' + esc(x[1]) + '">' + esc(x[1]) + " ✕</button>"; }).join("") +
      (on.length > 1 ? '<button class="link" data-a="eFiltClr">Xóa lọc</button>' : "") + '<span class="grow"></span>' +
      ((D.trips || []).length ? '<button class="chip' + (S.sel ? " on" : "") + '" data-a="selMode" style="flex-shrink:0">' + ico("check", 15) + (S.sel ? "Xong" : "Chọn") + "</button>" : "") + "</div>";
  }
  A.eFiltRm = function (d) { if (d.v === "g") S.eFilter = "all"; if (d.v === "s") S.scope = "all"; if (d.v === "a") S.eAsset = ""; renderTab(); };
  A.eFiltClr = function () { S.eFilter = "all"; S.scope = "all"; S.eAsset = ""; renderTab(); };
  A.eFilt = function () {
    var hs = {}, f = S.eFilter, sc = S.scope || "all", ea = S.eAsset || "";
    var chip = function (k, v, label, on, icn) { hs[k + v] = function () { if (k === "g") S.eFilter = v; if (k === "s") S.scope = v; if (k === "a") S.eAsset = v; renderTab(); A.eFilt(); }; return '<button class="chip' + (on ? " sel" : "") + '" data-a="sheetFn" data-v="' + k + v + '">' + (icn || "") + esc(label) + "</button>"; };
    var h = '<div class="cap" style="margin:0;padding:0 2px">Nhóm chi</div><div class="chips">' + [{ id: "all", name: "Tất cả" }].concat(QG.GROUPS).map(function (g) { return chip("g", g.id, g.name, f === g.id); }).join("") + "</div>";
    if ((D.trips || []).length) h += '<div class="cap" style="margin:0;padding:0 2px">Chuyến đi / dự án</div><div class="chips">' + [["all", "Tất cả"], ["daily", "Thường nhật"], ["trip", "Mọi chuyến"]].concat(D.trips.slice().sort(function (a, b) { return a.from < b.from ? 1 : -1; }).map(function (t) { return ["t:" + t.id, t.name]; })).map(function (x) { return chip("s", x[0], x[1], sc === x[0]); }).join("") + "</div>";
    if (D.assets.length) h += '<div class="cap" style="margin:0;padding:0 2px">Tài sản</div><div class="chips">' + chip("a", "", "Tất cả", !ea) + D.assets.map(function (a) { return chip("a", a.id, a.name, ea === a.id); }).join("") + "</div>";
    hs.clr = function () { A.eFiltClr(); closeSheet(); };
    sheet("Bộ lọc", h + '<button class="btn ghost" data-a="sheetFn" data-v="clr">Xóa tất cả lọc</button>', hs);
  };
  /** Bộ lọc khoản chi đang bật (nhóm · chuyến/dự án · tài sản); null = không lọc. Chỉ áp cho khoản CHI. */
  function expFilter() {
    var f = S.eFilter || "all", sc = (D.trips || []).length ? (S.scope || "all") : "all", ea = S.eAsset && QG.byId(D.assets, S.eAsset) ? S.eAsset : (S.eAsset = "");
    if (sc.indexOf("t:") === 0 && !QG.byId(D.trips, sc.slice(2))) sc = S.scope = "all";
    var fn = f === "all" && sc === "all" && !ea ? null : function (e) {
      var tr = e.trip && QG.byId(D.trips, e.trip);
      var okS = sc === "all" || (sc.indexOf("t:") === 0 ? !!tr && tr.id === sc.slice(2) : sc === "trip" ? !!tr : !tr);
      return (f === "all" || QG.catOf(D, e.cat).g === f) && okS && (!ea || e.asset === ea);
    };
    return { f: f, sc: sc, ea: ea, fn: fn };
  }
  function expText(e) { return [expTitle(e), e.note, tripName(e.trip), String(e.amt), QG.fmt(e.amt), e.fx ? e.fx.cur : ""].join(" "); }
  function expsBody(q) {
    var m = S.month, X = expFilter(), f = X.f, sc = X.sc, ea = X.ea;
    var match = function (e) { return !q || QG.norm(expText(e)).indexOf(q) >= 0; };
    var flt = !X.fn && !q ? null : function (e) { return (!X.fn || X.fn(e)) && match(e); };
    var inMonth = D.exps.filter(function (e) { return (e.date || "").slice(0, 7) === m && (!flt || flt(e)); });
    inMonth.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0); });
    var cash = QG.monthTotal(D, m, "cash", flt), alloc = QG.monthTotal(D, m, "alloc", flt);
    var bm = S.bookMode || "paid";
    var h = flt ? '<div class="tiny muted totlab">Tổng theo kết quả ' + (q && X.fn ? "tìm + lọc" : q ? "tìm" : "lọc") + "</div>" : '<div class="tiny muted totlab">Tổng cả tháng</div>';
    h += '<div class="card grid2 pickcard"><button class="' + (bm === "paid" ? "on" : "") + '" data-a="bookMode" data-v="paid"><div class="tiny muted">Đã trả trong tháng</div><div style="font-size:22px;font-weight:700">' + money(cash) +
      '</div></button><button class="' + (bm === "alloc" ? "on" : "") + '" data-a="bookMode" data-v="alloc"><div class="tiny muted">Chi phí tính cho tháng</div><div style="font-size:22px;font-weight:700">' + money(alloc) + "</div></button></div>";
    if (flt) h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Cả tháng: đã trả ' + money(QG.monthTotal(D, m, "cash", null)) + " · chi phí tính cho tháng " + money(QG.monthTotal(D, m, "alloc", null)) + "</div>";
    if (bm === "alloc") return h + allocList(m, flt);
    var hasAlloc = D.exps.some(function (e) { return (e.date || "").slice(0, 7) !== m && QG.amtIn(e, m, "alloc") > 0 && (!flt || flt(e)); });
    if (!inMonth.length && flt) h += '<div class="empty"><b>Không có khoản chi nào khớp</b>' + (q ? "Thử từ khóa khác hoặc " : "") + "bỏ bớt bộ lọc.</div>";
    else if (!inMonth.length) h += hasAlloc ? '<div class="empty"><b>Chưa trả khoản nào trong tháng</b>Chi phí của tháng này đến từ các khoản trả ở tháng khác (xem bên dưới).</div>'
      : '<div class="empty"><b>Chưa có khoản chi nào trong tháng</b>Bấm + hoặc nút micro để ghi nhanh.</div>';
    var day = "";
    inMonth.forEach(function (e) {
      if (e.date !== day) {
        if (day) h += "</div>";
        day = e.date;
        var d = QG.parseD(day), dt = 0;
        inMonth.forEach(function (x) { if (x.date === day) dt += +x.amt; });
        h += S.sel ? '<button class="cap row between selday" data-a="selDay" data-v="' + day + '" style="padding-right:16px"><span>' + ico("check", 13) + " " + WD[d.getDay()] + ", " + QG.dm(day) + "</span><span>" + QG.fmt(dt) + '</span></button><div class="list">'
          : '<div class="cap row between" style="padding-right:16px"><span>' + WD[d.getDay()] + ", " + QG.dm(day) + "</span><span>" + QG.fmt(dt) + '</span></div><div class="list">';
      }
      h += S.sel ? selItem(e) : expItem(e, false);
    });
    if (day) h += "</div>";
    if (S.sel) S.selVisible = inMonth.map(function (e) { return e.id; });
    var others = D.exps.filter(function (e) { return (e.date || "").slice(0, 7) !== m && QG.amtIn(e, m, "alloc") > 0 && (!flt || flt(e)); });
    if (others.length) h += '<button class="info row" data-a="bookMode" data-v="alloc" style="text-align:left;border:0;width:100%">' + ico("info", 18) + "<span>Có " + others.length + " khoản trả ở tháng khác được tính vào tháng này. Chạm để xem “Chi phí phân bổ”.</span></button>";
    var parts = inMonth.filter(function (e) { return QG.monthsOf(e) > 1 || (e.from && e.from !== e.date.slice(0, 7)); });
    if (parts.length) h += '<div class="tiny muted" style="padding:0 4px">Khoản có ghi “chia N tháng” chỉ tính một phần vào chi phí tháng này.</div>';
    return h;
  }
  /** Chi phí phân bổ của tháng: từng hóa đơn góp bao nhiêu, kỳ mấy / còn mấy kỳ */
  function allocList(m, flt) {
    var list = D.exps.filter(function (e) { return QG.amtIn(e, m, "alloc") > 0 && (!flt || flt(e)); });
    list.sort(function (a, b) { return QG.amtIn(b, m, "alloc") - QG.amtIn(a, m, "alloc"); });
    if (!list.length) return '<div class="empty"><b>Không có chi phí tính cho tháng này</b></div>';
    return '<div class="tiny muted" style="padding:0 4px">Sắp theo số tiền tính cho tháng ' + (+m.slice(5)) + '. Chạm để xem hóa đơn gốc.</div><div class="list">' + list.map(function (e) {
      var c = QG.catOf(D, e.cat), k = allocPos(e, m), v = QG.amtIn(e, m, "alloc");
      var sub = k.n > 1 ? "Kỳ " + k.i + "/" + k.n + " · hóa đơn " + QG.fmt(e.amt) + " trả " + QG.dm(e.date) : (e.date.slice(0, 7) === m ? "Trả trong tháng · " + QG.dm(e.date) : "Trả " + QG.dmy(e.date) + ", tính cho tháng này");
      return '<button class="item" data-a="allocInfo" data-v="' + e.id + '">' + catTile(c) + '<div class="grow"><div class="t">' + esc(c.name + (e.asset ? " · " + QG.assetName(D, e.asset) : "")) + '</div><div class="s">' + esc(sub) + '</div></div><div class="amt">' + QG.fmt(v) + "</div></button>";
    }).join("") + "</div>";
  }
  function allocPos(e, m) {
    var sh = QG.shares(e), i = 0;
    sh.forEach(function (x, j) { if (x.m === m) i = j + 1; });
    return { i: i, n: sh.length, sh: sh };
  }
  A.bookMode = function (d) { S.bookMode = d.v; renderTab(); };
  A.allocInfo = function (d) {
    var e = QG.byId(D.exps, d.v); if (!e) return;
    var m = S.month, c = QG.catOf(D, e.cat), k = allocPos(e, m), left = 0;
    k.sh.forEach(function (x, j) { if (j + 1 > k.i) left += x.amt; });
    var h = '<div class="row">' + catTile(c, true) + '<div class="grow"><b>' + esc(c.name + (e.asset ? " · " + QG.assetName(D, e.asset) : "")) + '</b><div class="small muted">' + esc(e.note || QG.group(c.g).name) + "</div></div></div>";
    h += '<div class="list">' +
      '<div class="item"><div class="grow t">Hóa đơn gốc</div><div class="amt">' + QG.fmt(e.amt) + "</div></div>" +
      '<div class="item"><div class="grow t">Ngày trả tiền</div><div>' + QG.dmy(e.date) + "</div></div>" +
      '<div class="item"><div class="grow t">Tính cho</div><div>' + (k.n > 1 ? QG.myLabel(k.sh[0].m) + " → " + QG.myLabel(k.sh[k.n - 1].m) + " (" + k.n + " tháng)" : QG.myLabel(k.sh[0].m)) + "</div></div>" +
      '<div class="item"><div class="grow t">Tháng ' + (+m.slice(5)) + (k.n > 1 ? " – kỳ " + k.i + "/" + k.n : "") + '</div><div class="amt">' + QG.fmt(QG.amtIn(e, m, "alloc")) + "</div></div>" +
      (k.n > 1 ? '<div class="item"><div class="grow t">Còn lại sau tháng này</div><div>' + (k.n - k.i) + " kỳ · " + QG.fmt(left) + " đ</div></div>" : "") + "</div>";
    h += '<button class="btn ghost" data-a="sheetFn" data-v="open">Mở hóa đơn gốc</button>';
    sheet("Chi phí phân bổ", h, { open: function () { closeSheet(); A.editExp({ v: e.id }); } });
  };

  /* =============================== TAB: THỐNG KÊ =============================== */
  function statRows(m, mode) {
    var rows = {}, add = function (k, name, t, v) { if (!rows[k]) rows[k] = { k: k, name: name, t: t, v: 0 }; rows[k].v += v; };
    D.exps.forEach(function (e) {
      var v = QG.amtIn(e, m, mode);
      if (!v) return;
      var g = QG.group(QG.catOf(D, e.cat).g);
      if (S.statBy === "trip") {
        var tr = e.trip && QG.byId(D.trips, e.trip);
        if (tr) add("t:" + tr.id, tr.name, tripTile(tr), v); else add("t:-", "Thường nhật", tile("home", "#8E8E93"), v);
      } else if (S.statBy === "asset") {
        var a = QG.byId(D.assets, QG.ownerOf(D, e));
        if (a) add("a:" + a.id, a.name, assetTile(a), v);
        else add("g:" + g.id, g.name, tile(g.icon, g.color), v);
      } else add("g:" + g.id, g.name, tile(g.icon, g.color), v);
    });
    return Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return b.v - a.v; });
  }
  function statsBody() {
    var m = S.month, mode = S.statMode;
    var tot = QG.monthTotal(D, m, mode);
    var h = '<div class="seg"><button class="' + (mode === "cash" ? "on" : "") + '" data-a="statMode" data-v="cash">Đã trả trong tháng</button><button class="' + (mode === "alloc" ? "on" : "") + '" data-a="statMode" data-v="alloc">Chi phí tính cho tháng</button></div>';
    h += heroCard(m, mode, (mode === "alloc" ? "Chi phí tính cho tháng " : "Đã trả trong tháng ") + (+m.slice(5)));
    h += '<div class="card">' + chart(m, mode, null, "pickMonth") + "</div>";
    h += '<div class="foot-note">' + (mode === "alloc" ? "Chi phí của tháng: khoản trả cho nhiều tháng (vd. học phí 5 tháng) được chia đều vào từng tháng – biết mỗi tháng thật sự tốn bao nhiêu." : "Đã trả trong tháng: đúng số tiền đã chi ra trong tháng – biết dòng tiền.") + "</div>";
    h += '<div class="seg"><button class="' + (S.statBy === "asset" ? "on" : "") + '" data-a="statBy" data-v="asset">Tài sản</button><button class="' + (S.statBy === "group" ? "on" : "") + '" data-a="statBy" data-v="group">Nhóm</button><button class="' + (S.statBy === "trip" ? "on" : "") + '" data-a="statBy" data-v="trip" aria-label="Thường nhật hoặc chuyến">Chuyến</button></div>';
    var rows = statRows(m, mode);
    if (!rows.length) h += '<div class="empty">Chưa có chi phí trong tháng này.</div>';
    else h += '<div class="list">' + rows.map(function (r) {
      var p = tot ? Math.round(r.v / tot * 100) : 0;
      return '<button class="item" data-a="statOpen" data-v="' + esc(r.k) + '">' + r.t + '<div class="grow"><div class="row between"><span class="t ell">' + esc(r.name) +
        '</span><span class="amt">' + QG.fmt(r.v) + '</span></div><div class="row" style="margin-top:6px;gap:8px"><div class="bar grow"><i style="width:' + Math.max(2, p) + '%"></i></div><span class="tiny muted" style="width:34px;text-align:right">' + p + "%</span></div></div></button>";
    }).join("") + "</div>";
    var vehicles = D.assets.filter(function (a) { return a.type === "vehicle"; });
    if (vehicles.length) {
      h += '<div class="cap">Mức tiêu hao nhiên liệu</div><div class="list">' + vehicles.map(function (a) {
        var ef = QG.efficiency(D, a.id), kd = QG.kmPerDay(D, a.id), fuel = 0;
        D.exps.forEach(function (e) { if (e.asset === a.id && e.fuel && (e.date || "").slice(0, 7) === m) fuel += +e.amt; });
        return '<button class="item" data-a="openAsset" data-v="' + a.id + '">' + assetTile(a) + '<div class="grow"><div class="t">' + esc(a.name) + '</div><div class="s">' +
          esc([ef ? "TB " + ef.text : "Cần 2 lần đổ có ghi số km", kd ? "~" + QG.num1(kd, 0) + " km/ngày" : ""].filter(Boolean).join(" · ")) + '</div></div><div class="amt">' + QG.fmtShort(fuel) + '<div class="tiny muted" style="font-weight:400">nhiên liệu</div></div></button>';
      }).join("") + "</div>";
    }
    return h;
  }

  /* =============================== CHUYẾN ĐI / CÔNG TÁC / DỰ ÁN =============================== */
  var TRIP_KIND = { trip: ["Du lịch", "plane", "#007AFF"], work: ["Công tác", "briefcase", "#5856D6"], project: ["Dự án", "flag", "#FF9500"], event: ["Sự kiện", "confetti", "#FF2D55"] };
  function tripKind(t) { return TRIP_KIND[t && t.kind] || TRIP_KIND.trip; }
  function tripTile(t, big) { var k = tripKind(t); return tile(k[1], k[2], big); }
  /** Chuyến có bao trùm ngày d (yyyy-mm-dd)? Dự án chưa có ngày kết thúc thì tính tới hôm nay trở đi */
  function tripOn(t, d) { return !!(t && t.from && d >= t.from && (!t.to || d <= t.to)); }
  /** Chuyến được tự gắn cho khoản ghi vào ngày d – chỉ khi có đúng 1 chuyến bật "tự gắn" (nhiều chuyến trùng ngày thì để anh chọn) */
  function autoTrip(d) { var ts = (D.trips || []).filter(function (t) { return t.auto === true && t.to && tripOn(t, d); }); return ts.length === 1 ? ts[0] : null; }
  function tripDates(t) {
    var cy = String(new Date().getFullYear());
    var cross = t.from && t.to && t.from.slice(0, 4) !== t.to.slice(0, 4);
    var full = cross || (t.from && t.from.slice(0, 4) !== cy) || (t.to && t.to.slice(0, 4) !== cy);
    var a = t.from ? (full ? QG.dmy(t.from) : QG.dm(t.from)) : "?", b = t.to ? (full ? QG.dmy(t.to) : QG.dm(t.to)) : "nay";
    return a + " – " + b;
  }
  /** Khoản của chuyến chia 3 nhóm theo ngày trả so với ngày đi */
  function tripPhases(t) {
    var r = { pre: { v: 0, n: 0 }, in: { v: 0, n: 0 }, post: { v: 0, n: 0 } };
    tripExps(t).forEach(function (e) { if (QG.isFuture(e)) return; var k = t.from && e.date < t.from ? "pre" : t.to && e.date > t.to ? "post" : "in"; r[k].v += +e.amt || 0; r[k].n++; });
    return r;
  }
  /** Ngân sách theo số tiền thật (không theo % làm tròn) */
  function budgetLine(tot, bud) {
    var diff = tot - bud, pc = bud ? Math.floor(tot / bud * 100) : 0;
    return { over: diff > 0, diff: Math.abs(diff), pc: pc, lv: diff > 0 ? "red" : pc >= 85 ? "amber" : "green",
      text: diff > 0 ? "Vượt " + money(diff) : diff === 0 ? "Vừa đủ ngân sách" : "Còn " + money(-diff) };
  }
  /* ---------------- GHI CHÚ (gõ hoặc nói) ---------------- */
  function noteRow(n) {
    var rr = n.rem ? QG.byId(D.rems, n.rem) : null;
    return '<div class="item note' + (n.done ? " done" : "") + '"><button class="chk' + (n.done ? " on" : "") + '" data-a="noteDone" data-v="' + n.id + '" aria-label="' + (n.done ? "Bỏ đánh dấu xong" : "Đánh dấu xong") + '">' + (n.done ? ico("check", 16) : "") + '</button><button class="grow plain" data-a="editNote" data-v="' + n.id + '"><div class="t" style="white-space:pre-line">' + (n.pin ? "📌 " : "") + esc(n.text) + '</div><div class="s">' + fd(QG.ymd(new Date(n.upd || n.ts))) +
      (n.due ? " · hẹn " + QG.dmy(n.due) + (n.time ? " " + n.time : "") : "") + (rr ? " · đã đặt nhắc" + (rr.off ? " (xong)" : " " + QG.dmy(rr.due)) : "") + ((n.files || []).length ? " · " + n.files.length + " ảnh" : "") + "</div></button></div>";
  }
  function notesBody() {
    var ns = (D.notes || []).slice().sort(function (a, b) { return (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || (b.upd || b.ts) - (a.upd || a.ts); });
    var open = ns.filter(function (n) { return !n.done; }), done = ns.filter(function (n) { return n.done; });
    var h = '<div class="grid2"><button class="btn" data-a="newNote">' + ico("pencil", 18) + 'Viết ghi chú</button><button class="btn tint" data-a="voiceNote">' + ico("mic", 18) + "Nói ghi chú</button></div>";
    h += open.length ? '<div class="list">' + open.map(noteRow).join("") + "</div>" : '<div class="empty"><b>Chưa có ghi chú</b>Nói “ghi chú gọi anh Tuấn chiều mai” hoặc bấm Viết ghi chú. Ghi chú có thể chuyển thành nhắc việc.</div>';
    if (done.length) h += '<div class="cap">Đã xong · ' + done.length + '</div><div class="list">' + done.slice(0, 30).map(noteRow).join("") + "</div>";
    return h;
  }
  A.newNote = function () { push("note", { f: { text: "", due: "", time: "", files: [] } }); };
  A.voiceNote = function () { push("note", { f: { text: "", due: "", time: "", files: [] } }); A.voice(); };
  A.editNote = function (d) { var n = QG.byId(D.notes, d.v); if (!n) return; push("note", { id: n.id, f: { text: n.text, due: n.due || "", time: n.time || "", files: (n.files || []).slice(), pin: !!n.pin } }); };
  PAGES.note = function (p) {
    var f = p.f, h = "";
    if (p.heard) h += '<div class="info"><div class="tiny" style="font-weight:700">Em nghe được</div>“' + esc(p.heard) + "”</div>";
    if (p.vBad) h += '<div class="mhint bad">Ngày ' + esc(p.vBad) + " không có thật – anh chọn lại ngày hẹn.</div>";
    h += '<div class="f"><label class="lab" for="ntext">Ghi chú</label><textarea class="in" id="ntext" data-f="text" rows="5" placeholder="Gõ hoặc bấm nút Nói để đọc…">' + esc(f.text) + "</textarea></div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="ndue">Hẹn ngày (không bắt buộc)</label><input class="in" type="date" id="ndue" data-f="due" data-r="1" value="' + esc(f.due) + '"></div><div class="f"><label class="lab" for="ntime">Giờ</label><input class="in" type="time" id="ntime" data-f="time" data-r="1" value="' + esc(f.time) + '"></div></div>';
    if (f.due) h += '<div class="tiny muted" style="padding:0 4px">Có ngày hẹn: sau khi lưu bấm “Đặt nhắc” để app báo đúng giờ.</div>';
    h += '<button class="item" data-a="notePin"><div class="grow"><div class="t">Ghim lên đầu</div></div><span class="switch' + (f.pin ? " on" : "") + '"><i></i></span></button>';
    var foot = (p.id ? '<button class="btn ghost danger" data-a="delNote">Xóa</button><button class="btn ghost" data-a="noteRem">Đặt nhắc</button>' : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveNote">Lưu</button>';
    return layer(p.id ? "Ghi chú" : "Ghi chú mới", "", h, foot);
  };
  A.notePin = function () { var f = top().p.f; f.pin = !f.pin; renderTop(false); };
  function noteSave(p) {
    var f = p.f, txt = String(f.text || "").trim();
    if (!txt) { toast("Ghi chú đang trống"); return null; }
    var n = p.id ? QG.byId(D.notes, p.id) : null;
    if (!n) { n = { id: QG.uid("n"), ts: Date.now(), done: false }; D.notes.push(n); }
    n.text = txt; n.due = f.due || ""; n.time = f.due ? (f.time || "") : ""; n.pin = !!f.pin; n.upd = Date.now(); n.files = (f.files || []).slice();
    if (!n.due) delete n.due; if (!n.time) delete n.time;
    return n;
  }
  A.saveNote = function () {
    var t = top(), p = t.p; if (p.saving) return;
    var n = noteSave(p); if (!n) return;
    p.saving = true; if (!save()) { p.saving = false; return; }
    pop(); toast(p.id ? "Đã lưu ghi chú" : "Đã ghi chú" + (n.due ? " · bấm vào ghi chú → Đặt nhắc để app báo" : ""));
  };
  /** Ghi chú → nhắc việc (giữ liên kết, không tạo trùng) */
  A.noteRem = function () {
    var t = top(), p = t.p, n = noteSave(p); if (!n) return;
    if (!save()) return;
    var rr = n.rem ? QG.byId(D.rems, n.rem) : null;
    pop();
    if (rr && !rr.off) return A.remSheet({ v: rr.id });
    var f = newRemDraft({ title: n.text.split("\n")[0].slice(0, 80), due: n.due || QG.ymd(QG.addDays(QG.today(), 1)), time: n.time || "" });
    f.rep = "none"; f.note = n.text.length > 80 ? n.text : "";
    push("rem", { f: f, fromNote: n.id });
  };
  A.noteDone = function (d) { var n = QG.byId(D.notes, d.v); if (!n) return; n.done = !n.done; n.upd = Date.now(); if (!save()) return; renderTab(); if (S.stack.length) renderTop(false); toast(n.done ? "Đã đánh dấu xong" : "Đã mở lại ghi chú"); };
  A.delNote = function () {
    var id = top().p.id;
    confirmBox("Xóa ghi chú này?" + (QG.byId(D.notes, id) && QG.byId(D.notes, id).rem ? " Lịch nhắc đã đặt vẫn giữ." : ""), "Xóa", function () { D.notes = D.notes.filter(function (n) { return n.id !== id; }); if (!save()) return; closeSheet(); pop(); toast("Đã xóa ghi chú"); }, true);
  };
  /* ---------------- NGÂN SÁCH (tháng · chuyến) ---------------- */
  function budMatch(b, e) {
    if (e.book === "biz" || QG.isFuture(e)) return false;
    return b.kind === "cat" ? e.cat === b.cat : b.kind === "group" ? QG.catOf(D, e.cat).g === b.g : true;
  }
  function budIn(b, e) {
    if (!budMatch(b, e)) return false;
    if (b.scope === "trip") return e.trip === b.trip;
    return !(b.exTrip && e.trip) && !(b.exBig && isBig(e));
  }
  /** Đã dùng: tháng tính theo chi phí của tháng (khoản trả nhiều tháng chia đều), chuyến tính theo tiền đã trả; trừ khoản được hoàn */
  function budSpent(b, m, exceptId) {
    var sp = 0;
    D.exps.forEach(function (e) {
      if (e.id === exceptId || !budIn(b, e)) return;
      sp += b.scope === "trip" ? +e.amt : QG.amtIn(e, m, "alloc");
    });
    (D.incs || []).forEach(function (x) {
      if (x.kind !== "refund" || x.book === "biz" || x.date > QG.ymd(new Date())) return;
      var e = QG.byId(D.exps, x.ref); if (!e || e.id === exceptId || !budIn(b, e)) return;
      if (b.scope === "trip" || (x.date || "").slice(0, 7) === m) sp -= +x.amt;
    });
    return Math.max(0, sp);
  }
  function budName(b) {
    return b.kind === "cat" ? (QG.catOf(D, b.cat).name + " · " + QG.group(QG.catOf(D, b.cat).g).name) : b.kind === "group" ? "Nhóm " + QG.group(b.g).name : "Tổng chi";
  }
  function budState(b, m, exceptId) {
    var sp = budSpent(b, m, exceptId), amt = +b.amt || 0, pc = amt ? Math.floor(sp / amt * 100) : 0, warn = +b.warn || 80;
    return { sp: sp, amt: amt, pc: pc, over: sp > amt, lv: sp > amt ? "red" : pc >= warn ? "amber" : "green", left: amt - sp };
  }
  function budRow(b, m) {
    var st = budState(b, m), t = b.scope === "trip" ? QG.byId(D.trips || [], b.trip) : null;
    return '<button class="card budc" data-a="editBud" data-v="' + b.id + '"><div class="row between"><b>' + esc(budName(b)) + "</b>" + badge(st.lv, st.over ? "Vượt" : st.pc + "%") + '</div><div class="bar' + (st.lv === "green" ? "" : " " + st.lv) + '"><i style="width:' + Math.min(100, st.pc) + '%"></i></div>' +
      '<div class="row between small"><span class="muted">Đã dùng ' + money(st.sp) + " / " + money(st.amt) + '</span><span style="' + (st.over ? "color:var(--red);font-weight:600" : "") + '">' + (st.over ? "Vượt " + money(-st.left) : "Còn " + money(st.left)) + "</span></div>" +
      (t ? "" : (b.exTrip || b.exBig ? '<div class="tiny muted">Không tính ' + [b.exTrip ? "chuyến/dự án" : "", b.exBig ? "mua sắm lớn" : ""].filter(Boolean).join(", ") + "</div>" : "")) + "</button>";
  }
  function budBody() {
    var m = S.month, ms = (D.budgets || []).filter(function (b) { return b.scope === "month"; }), h = "";
    h += '<div class="tiny muted" style="padding:0 4px;line-height:1.5">Ngân sách tháng tự lặp lại mỗi tháng. Tính theo <b>chi phí tính cho tháng</b> (khoản trả nhiều tháng chia đều), đã trừ khoản được hoàn – nên có thể khác số <b>Đã trả trong tháng</b> ở Sổ. Đạt mức cảnh báo app sẽ nhắc ngay khi ghi chi và ở Tổng quan.</div>';
    h += ms.length ? ms.map(function (b) { return budRow(b, m); }).join("") : '<div class="empty"><b>Chưa có ngân sách tháng</b>Đặt mức chi tối đa cho tổng chi, một nhóm (ví dụ Sinh hoạt) hoặc một loại (ví dụ Ăn ngoài).</div>';
    h += '<button class="dashed" data-a="newBud" data-v="month">+ Thêm ngân sách tháng</button>';
    var tb = (D.trips || []).filter(function (t) { return tripState(t) !== "done" && ((D.budgets || []).some(function (b) { return b.trip === t.id; }) || +t.budget); });
    if (tb.length) h += '<div class="cap">Chuyến đang đi / sắp đi</div><div class="list">' + tb.map(function (t) {
      var n = (D.budgets || []).filter(function (b) { return b.trip === t.id; }).length, over = (D.budgets || []).filter(function (b) { return b.trip === t.id && budState(b).over; }).length;
      var tm = tripMoney(t);
      return '<button class="item" data-a="openTrip" data-v="' + t.id + '">' + tripTile(t) + '<div class="grow"><div class="t">' + esc(t.name) + '</div><div class="s">' + (+t.budget ? "Đã chi " + QG.fmtShort(tm.spent) + (tm.pend ? " · dự kiến còn " + QG.fmtShort(tm.pend) : "") + " · còn sau dự kiến " + (tm.after < 0 ? "−" : "") + QG.fmtShort(Math.abs(tm.after)) + " / " + QG.fmtShort(tm.bud) : "") + (n ? (+t.budget ? " · " : "") + n + " ngân sách theo loại" + (over ? " · " + over + " vượt" : "") : "") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    }).join("") + "</div>";
    return h;
  }
  A.newBud = function (d) {
    var f = { scope: d.v === "trip" ? "trip" : "month", trip: d.trip || "", kind: d.v === "trip" ? "cat" : "total", g: "sinh", cat: "", amt: 0, warn: 80, exTrip: true, exBig: true };
    push("bud", { f: f });
  };
  A.editBud = function (d) {
    var b = QG.byId(D.budgets, d.v); if (!b) return;
    push("bud", { id: b.id, f: { scope: b.scope, trip: b.trip || "", kind: b.kind, g: b.g || "sinh", cat: b.cat || "", amt: +b.amt, warn: +b.warn || 80, exTrip: !!b.exTrip, exBig: !!b.exBig } });
  };
  PAGES.bud = function (p) {
    var f = p.f, h = "", t = f.trip ? QG.byId(D.trips || [], f.trip) : null;
    h += '<div class="f"><div class="lab">Áp dụng cho</div><div class="chips">' + (f.scope === "trip" ? "" : '<button class="chip' + (f.kind === "total" ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="total">Tổng chi</button>') +
      '<button class="chip' + (f.kind === "group" ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="group">Một nhóm</button><button class="chip' + (f.kind === "cat" ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="cat">Một loại</button></div></div>';
    if (f.kind === "group") h += '<div class="f"><div class="lab">Nhóm</div><div class="chips">' + QG.GROUPS.map(function (g) { return '<button class="chip' + (f.g === g.id ? " sel" : "") + '" data-a="fset" data-k="g" data-v="' + g.id + '">' + esc(g.name) + "</button>"; }).join("") + "</div></div>";
    if (f.kind === "cat") h += '<button class="pick" data-a="budCat">' + (f.cat ? catTile(QG.catOf(D, f.cat)) : tile("tag", "#8E8E93")) + '<div class="grow"><div>' + (f.cat ? esc(QG.catOf(D, f.cat).name) : "Chọn loại chi phí") + '</div><div class="tiny muted">' + (f.cat ? esc(QG.group(QG.catOf(D, f.cat).g).name) : "") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    h += '<div class="money"><label class="lab" for="bamt">' + (f.scope === "trip" ? "Ngân sách cho cả chuyến" : "Ngân sách mỗi tháng") + '</label><div class="row"><input id="bamt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    h += '<div class="f"><div class="lab">Nhắc khi đã dùng</div><div class="chips">' + [70, 80, 90].map(function (x) { return '<button class="chip' + (+f.warn === x ? " sel" : "") + '" data-a="fset" data-k="warn" data-v="' + x + '">' + x + "%</button>"; }).join("") + '</div><div class="tiny muted" style="margin-top:4px">App nhắc khi chạm mức này và khi vượt 100% – ngay lúc ghi chi và ở Tổng quan.</div></div>';
    if (f.scope === "month") h += '<div class="list">' + [["exTrip", "Không tính khoản thuộc chuyến đi / dự án", "Chuyến có ngân sách riêng"], ["exBig", "Không tính mua sắm lớn", "Nhà, xe, thiết bị… theo dõi ở hồ sơ mua"]].map(function (x) {
      return '<button class="item" data-a="budTog" data-v="' + x[0] + '">' + '<div class="grow"><div class="t">' + x[1] + '</div><div class="s">' + x[2] + '</div></div><span class="switch' + (f[x[0]] ? " on" : "") + '"><i></i></span></button>';
    }).join("") + "</div>";
    var nm = f.scope === "trip" ? (t ? "Chuyến " + t.name : "Chuyến") : "Ngân sách tháng";
    return layer(p.id ? "Sửa ngân sách" : "Thêm ngân sách", nm, h, (p.id ? '<button class="btn ghost danger" data-a="delBud">Xóa</button>' : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveBud">Lưu</button>');
  };
  A.budTog = function (d) { var f = top().p.f; f[d.v] = !f[d.v]; renderTop(false); };
  A.budCat = function () {
    var f = top().p.f, hs = {}, h = "";
    QG.GROUPS.forEach(function (g) {
      var cs = catsOf(g.id); if (!cs.length) return;
      h += '<div class="cap" style="margin-bottom:-6px">' + esc(g.name) + '</div><div class="list">' + cs.map(function (c) {
        hs[c.id] = function () { closeSheet(); f.cat = c.id; renderTop(false); };
        return '<button class="item" data-a="sheetFn" data-v="' + c.id + '">' + catTile(c) + '<div class="grow t">' + esc(c.name) + "</div></button>";
      }).join("") + "</div>";
    });
    sheet("Ngân sách cho loại", h, hs);
  };
  A.saveBud = function () {
    var t = top(), p = t.p, f = p.f;
    if (p.saving) return;
    var me = moneyErr(f); if (me) return toast(me.msg);
    if (!(f.amt > 0)) return toast("Anh nhập số tiền ngân sách");
    if (f.kind === "cat" && !QG.byId(D.cats, f.cat)) return toast("Anh chọn loại chi phí");
    var key = function (b) { return [b.scope, b.trip || "", b.kind, b.kind === "group" ? b.g : b.kind === "cat" ? b.cat : ""].join("|"); };
    var nb = { scope: f.scope, trip: f.scope === "trip" ? f.trip : "", kind: f.kind, g: f.kind === "group" ? f.g : "", cat: f.kind === "cat" ? f.cat : "" };
    var dup = (D.budgets || []).filter(function (b) { return b.id !== p.id && key(b) === key(nb); })[0];
    if (dup) return toast("Đã có ngân sách “" + budName(dup) + "” – anh sửa ngân sách đó");
    var b = p.id ? QG.byId(D.budgets, p.id) : null;
    if (!b) { b = { id: QG.uid("bg"), ts: Date.now() }; D.budgets.push(b); }
    for (var k in nb) b[k] = nb[k];
    b.amt = Math.round(f.amt); b.warn = +f.warn || 80; b.exTrip = f.scope === "month" && !!f.exTrip; b.exBig = f.scope === "month" && !!f.exBig;
    if (!b.g) delete b.g; if (!b.cat) delete b.cat; if (!b.trip) delete b.trip;
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    pop(); var st = budState(b, QG.ym(new Date()));
    toast("Đã lưu ngân sách " + budName(b) + " · đang dùng " + st.pc + "%");
  };
  A.delBud = function () {
    var id = top().p.id;
    confirmBox("Xóa ngân sách này? Các khoản chi không bị ảnh hưởng.", "Xóa", function () { D.budgets = D.budgets.filter(function (b) { return b.id !== id; }); if (!save()) return; closeSheet(); pop(); toast("Đã xóa ngân sách"); }, true);
  };
  /** Sau khi ghi 1 khoản chi: ngân sách nào vừa chạm mức cảnh báo / vượt? */
  function budAlerts(e) {
    var out = [];
    (D.budgets || []).forEach(function (b) {
      if (!budIn(b, e)) return;
      var m = b.scope === "trip" ? null : (e.date || "").slice(0, 7);
      var aft = budState(b, m), bef = budState(b, m, e.id), w = +b.warn || 80;
      if (aft.over && !bef.over) out.push(budName(b) + (b.scope === "trip" ? " (chuyến)" : " T" + (+m.slice(5))) + ": VƯỢT " + money(-aft.left));
      else if (aft.pc >= w && bef.pc < w) out.push(budName(b) + (b.scope === "trip" ? " (chuyến)" : " T" + (+m.slice(5))) + ": đã dùng " + aft.pc + "% – còn " + money(aft.left));
    });
    return out;
  }
  /** Ngân sách cần chú ý (tháng này + chuyến đang đi) cho Tổng quan */
  function budAttention() {
    var m = QG.ym(new Date()), out = [];
    (D.budgets || []).forEach(function (b) {
      if (b.scope === "trip") { var t = QG.byId(D.trips || [], b.trip); if (!t || tripState(t) === "done") return; }
      var st = budState(b, b.scope === "trip" ? null : m);
      if (st.lv === "green") return;
      out.push({ d: st.over ? -0.5 : 0.5, h: '<button class="item" data-a="' + (b.scope === "trip" ? "openTrip" : "goBud") + '" data-v="' + (b.trip || "") + '">' + tile("wallet", st.over ? "#FF3B30" : "#A05A00") + '<div class="grow"><div class="t">Ngân sách ' + esc(budName(b)) + (b.scope === "trip" ? " · " + esc(tripName(b.trip)) : "") + '</div><div class="s">' + (st.over ? "Vượt " + money(-st.left) : "Đã dùng " + st.pc + "% · còn " + money(st.left)) + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" });
    });
    return out;
  }
  A.goBud = function () { S.month = QG.ym(new Date()); S.moneyView = "bud"; S.stack = []; renderTop(); setTab("money"); };
  function tripDays(t) { if (!t.from) return 0; var end = t.to ? QG.parseD(t.to) : QG.today(); return Math.max(1, QG.daysBetween(QG.parseD(t.from), end) + 1); }
  function tripState(t) { var td = QG.ymd(new Date()); return t.from > td ? "soon" : t.to && t.to < td ? "done" : "now"; }
  function tripExps(t) { return D.exps.filter(function (e) { return e.trip === t.id; }); }
  function tripTotal(t) { var s = 0; tripExps(t).forEach(function (e) { if (!QG.isFuture(e)) s += +e.amt || 0; }); return s; }
  function tripName(id) { var t = QG.byId(D.trips || [], id); return t ? t.name : ""; }
  /** Thẻ chuyến trong danh sách */
  function tripCard(t) {
    var tot = tripTotal(t), st = tripState(t), n = tripExps(t).length, d = tripDays(t);
    var h = '<button class="tripc" data-a="openTrip" data-v="' + t.id + '"><div class="row" style="gap:12px;width:100%">' + tripTile(t) + '<div class="grow" style="min-width:0"><div class="t ell">' + esc(t.name) +
      '</div><div class="s">' + esc(tripKind(t)[0] + " · " + tripDates(t) + " · " + d + " ngày") + '</div></div>' + (st === "now" ? badge("green", "Đang diễn ra") : st === "soon" ? badge("amber", "Sắp tới") : "") + "</div>";
    h += '<div class="row between" style="width:100%;align-items:flex-end"><div><div class="tiny muted">Tổng cả chuyến · ' + n + ' khoản</div><div class="tv">' + money(tot) + '</div></div><div class="tiny muted" style="text-align:right">TB/ngày<br><b style="color:var(--tx);font-size:14px">' + (d > 0 ? money(Math.round(tot / d)) : "—") + "</b></div></div>";
    if (+t.budget) {
      var bl = budgetLine(tot, +t.budget);
      h += '<div style="width:100%"><div class="bar' + (bl.lv === "green" ? "" : " " + bl.lv) + '"><i style="width:' + Math.min(100, bl.pc) + '%"></i></div><div class="tiny' + (bl.over ? "" : " muted") + '" style="margin-top:4px' + (bl.over ? ";color:var(--red);font-weight:600" : "") + '">' + bl.text + " · ngân sách " + money(+t.budget) + "</div></div>";
    }
    return h + "</button>";
  }
  function tripsBody() {
    var ts = (D.trips || []).slice(), m = S.month;
    var h = "";
    // tháng này: thường nhật vs chuyến/dự án
    var daily = 0, tr = 0;
    D.exps.forEach(function (e) { if ((e.date || "").slice(0, 7) !== m || QG.isFuture(e)) return; if (e.trip && QG.byId(D.trips, e.trip)) tr += +e.amt; else daily += +e.amt; });
    h += '<div class="card"><div class="tiny muted" style="font-weight:600;text-transform:uppercase;letter-spacing:.3px;margin-bottom:8px">Đã trả trong tháng ' + (+m.slice(5)) + "/" + m.slice(0, 4) + '</div><div class="split2"><div><div class="tiny muted">' + ico("home", 14) + ' Thường nhật</div><div class="sv">' + money(daily) + '</div></div><div><div class="tiny muted">' + ico("luggage", 14) + ' Chuyến & dự án</div><div class="sv">' + money(tr) + "</div></div></div></div>";
    h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Gom chi phí theo chuyến, kể cả khoản đặt trước hoặc trả sau.</div>';
    if (!ts.length) {
      h += '<div class="empty"><b>Chưa có chuyến hay dự án nào</b>Gom chi phí theo chuyến, kể cả khoản đặt trước hoặc trả sau.</div>';
    }
    var groups = [["now", "Đang diễn ra"], ["soon", "Sắp tới"], ["done", "Đã kết thúc"]];
    groups.forEach(function (g) {
      var list = ts.filter(function (t) { return tripState(t) === g[0]; }).sort(function (a, b) { return g[0] === "done" ? (a.from < b.from ? 1 : -1) : (a.from > b.from ? 1 : -1); });
      if (!list.length) return;
      h += '<div class="cap">' + g[1] + "</div>" + list.map(tripCard).join("");
    });
    h += '<button class="btn" data-a="newTrip">' + ico("plus", 18) + "Tạo chuyến / dự án</button>";
    return h;
  }
  A.openTrip = function (d) { push("trip", { id: d.v }); };
  A.newTrip = function (d) {
    var t = QG.ymd(new Date());
    push("tripForm", { f: { name: "", kind: "trip", from: t, to: QG.ymd(QG.addDays(QG.today(), 3)), open: false, budget: 0, auto: false, note: "", cur: "", rate: "" }, back: d && d.back });
  };
  A.editTrip = function (d) {
    var t = QG.byId(D.trips, d.v || top().p.id); if (!t) return;
    push("tripForm", { id: t.id, f: { name: t.name, kind: t.kind || "trip", from: t.from, to: t.to || "", open: !t.to, budget: +t.budget || 0, auto: t.auto === true, note: t.note || "", cur: t.cur || "", rate: t.rate ? String(t.rate).replace(".", ",") : "" } });
  };
  PAGES.tripForm = function (p) {
    var f = p.f, h = "";
    h += '<div class="f"><label class="lab" for="tname">Tên</label><input class="in" id="tname" data-f="name" value="' + esc(f.name) + '" placeholder="Ví dụ: Du lịch Đà Lạt, Công tác Hà Nội, Sửa nhà Q7"></div>';
    h += '<div class="f"><div class="lab">Loại</div><div class="chips">' + Object.keys(TRIP_KIND).map(function (k) {
      var x = TRIP_KIND[k]; return '<button class="chip' + (f.kind === k ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="' + k + '"><span class="dot" style="' + QH.s(x[2]) + '">' + ico(x[1]) + "</span>" + x[0] + "</button>";
    }).join("") + "</div></div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="tfrom">Từ ngày</label><input class="in" type="date" id="tfrom" data-f="from" data-r="1" value="' + esc(f.from) + '"></div>' +
      (f.open ? '<div class="f"><div class="lab">Đến ngày</div><div class="in" style="display:flex;align-items:center;color:var(--tx2)">Chưa xác định</div></div>'
        : '<div class="f"><label class="lab" for="tto">Đến ngày</label><input class="in" type="date" id="tto" data-f="to" data-r="1" value="' + esc(f.to) + '"></div>') + "</div>";
    h += '<button class="opt" data-a="fset" data-k="open" data-v="' + (f.open ? "" : "1") + '">' + (f.open ? "☑" : "☐") + " Chưa biết ngày kết thúc (dự án kéo dài)</button>";
    if (f.from && (f.open || f.to)) {
      var bad = !f.open && f.to < f.from;
      h += bad ? '<div class="warn">Ngày kết thúc phải từ ngày bắt đầu trở đi</div>' : '<div class="tiny muted" style="padding:0 4px">' + (f.open ? "Từ " + QG.dmy(f.from) + " đến khi anh đặt ngày kết thúc" : QG.dmy(f.from) + " → " + QG.dmy(f.to) + " · " + (QG.daysBetween(QG.parseD(f.from), QG.parseD(f.to)) + 1) + " ngày") + "</div>";
    }
    h += '<div class="f"><label class="lab" for="tbud">Ngân sách (không bắt buộc)</label><input class="in" id="tbud" inputmode="numeric" data-money="budget" value="' + (f.budget ? QG.fmt(f.budget) : "") + '" placeholder="Ví dụ: 10tr"></div>';
    if (f.open) h += '<div class="card"><div style="font-weight:600">Gắn khoản chi thủ công</div><div class="tiny muted">Dự án chưa có ngày kết thúc nên app không tự gắn – khi ghi chi phí anh chọn dự án ở dòng “Thuộc”.</div></div>';
    else h += '<div class="card" style="display:flex;flex-direction:column;gap:6px"><div class="row"><div class="grow"><div style="font-weight:600">Tự chọn chuyến khi ghi trong những ngày này</div><div class="tiny muted">Mặc định tắt. Bật thì form ghi chi phí (ghi thường, không phải “Ghi đã trả”) chọn sẵn chuyến khi ngày trả nằm trong chuyến – anh vẫn đổi được trước khi lưu.</div></div>' +
      '<button class="switch' + (f.auto ? " on" : "") + '" role="switch" aria-checked="' + !!f.auto + '" aria-label="Tự chọn chuyến" data-a="fset" data-k="auto" data-v="' + (f.auto ? "" : "1") + '"><i></i></button></div></div>';
    // ngoại tệ
    h += '<div class="f"><div class="lab">Tiền tệ chi tiêu (không bắt buộc)</div><div class="chips">' + ["", "KRW", "USD", "JPY", "THB", "CNY", "SGD", "EUR"].map(function (c) {
      return '<button class="chip' + (f.cur === c ? " sel" : "") + '" data-a="fset" data-k="cur" data-v="' + c + '">' + (c || "Chỉ VND") + "</button>";
    }).join("") + "</div></div>";
    if (f.cur) h += '<div class="f"><label class="lab" for="trate">Tỷ giá ước tính: 1 ' + f.cur + ' = ? đ</label><input class="in" id="trate" inputmode="decimal" data-f="rate" value="' + esc(f.rate || "") + '" placeholder="' + (FX_HINT[f.cur] || "") + '"><div class="tiny muted" style="margin-top:4px">Chỉ dùng để ước tính khi chưa có số VND thực trả. Đổi tỷ giá không làm thay đổi các khoản đã ghi.</div></div>';
    h += '<div class="f"><label class="lab" for="tnote">Ghi chú</label><input class="in" id="tnote" data-f="note" value="' + esc(f.note) + '" placeholder="Đi cùng ai, ở đâu…"></div>';
    var foot = (p.id ? '<button class="btn danger" data-a="delTrip" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveTrip">Lưu</button>';
    return layer(p.id ? "Sửa chuyến / dự án" : "Chuyến / dự án mới", "", h, foot);
  };
  A.saveTrip = function () {
    var p = top().p, f = p.f;
    var me = moneyErr(f); if (me) return toast(me.msg);
    if (!f.name.trim()) return toast("Anh đặt tên cho chuyến / dự án");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.from || "")) return toast("Anh chọn ngày bắt đầu");
    if (!f.open && !/^\d{4}-\d{2}-\d{2}$/.test(f.to || "")) return toast("Anh chọn ngày kết thúc hoặc bật “Chưa biết ngày kết thúc”");
    if (!f.open && f.to < f.from) return toast("Ngày kết thúc phải từ ngày bắt đầu trở đi");
    if (!D.trips) D.trips = [];
    var t = p.id ? QG.byId(D.trips, p.id) : null, isNew = !t;
    if (!t) { t = { id: QG.uid("t"), ts: Date.now() }; D.trips.push(t); }
    var rt = parseDec(f.rate);
    if (f.cur && f.rate && !(rt > 0)) return toast("Tỷ giá “" + f.rate + "” chưa đúng – ví dụ 18,5");
    t.name = f.name.trim(); t.kind = f.kind; t.from = f.from; t.to = f.open ? "" : f.to; t.budget = Math.round(+f.budget || 0); t.auto = !f.open && !!f.auto; t.note = f.note || "";
    t.cur = f.cur || ""; if (t.cur && rt > 0) t.rate = rt; else delete t.rate;
    if (!save()) return;
    pop();
    if (isNew) {
      var cand = untaggedIn(t);
      push("trip", { id: t.id });
      if (cand.length) setTimeout(function () { A.tripAttach({ v: t.id }); }, 250);
      else toast("Đã tạo “" + t.name + "”");
    } else toast("Đã lưu");
  };
  A.delTrip = function () {
    var id = top().p.id, t = QG.byId(D.trips, id); if (!t) return;
    var n = tripExps(t).length;
    confirmBox("Xóa “" + t.name + "”?" + (n ? " " + n + " khoản chi vẫn được giữ lại và chuyển về Thường nhật." : ""), "Xóa", function () {
      D.trips = D.trips.filter(function (x) { return x.id !== id; });
      D.exps.forEach(function (e) { if (e.trip === id) delete e.trip; });
      if (!save()) return; closeSheet(); S.stack = []; renderTop(); renderTab(); toast("Đã xóa chuyến");
    }, true);
  };
  /** Khoản chi chưa gắn chuyến nằm trong khoảng ngày của chuyến */
  function untaggedIn(t) { return D.exps.filter(function (e) { return !e.trip && tripOn(t, e.date); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
  /** Gắn các khoản đã ghi (trong khoảng ngày của chuyến) vào chuyến – anh chọn từng khoản */
  A.tripAttach = function (d) {
    var t = QG.byId(D.trips, d.v); if (!t) return;
    var list = untaggedIn(t), sel = {};
    if (!list.length) return toast("Không có khoản nào chưa gắn trong " + tripDates(t));
    function draw() {
      var n = 0, sum = 0; list.forEach(function (e) { if (sel[e.id]) { n++; sum += +e.amt; } });
      var h = '<div class="small muted" style="line-height:1.5">Có ' + list.length + " khoản ghi trong " + esc(tripDates(t)) + " chưa thuộc chuyến nào. Chọn khoản là chi phí của “" + esc(t.name) + "”:</div>";
      h += '<div class="list">' + list.map(function (e) {
        return '<button class="item" data-a="sheetFn" data-v="t_' + e.id + '">' + radioBox(sel[e.id]) + catTile(QG.catOf(D, e.cat)) + '<div class="grow"><div class="t ell">' + esc(expTitle(e)) + '</div><div class="s">' + QG.dm(e.date) + (e.note ? " · " + esc(e.note) : "") + '</div></div><div class="amt">' + QG.fmt(e.amt) + "</div></button>";
      }).join("") + "</div>";
      h += '<div class="grid2"><button class="btn ghost" data-a="sheetFn" data-v="all">' + (n === list.length ? "Bỏ chọn" : "Chọn hết") + '</button><button class="btn" data-a="sheetFn" data-v="ok"' + (n ? "" : " disabled") + ">Gắn " + n + " khoản" + (n ? " · " + QG.fmtShort(sum) : "") + "</button></div>";
      var hs = {
        all: function () { var on = Object.keys(sel).filter(function (k) { return sel[k]; }).length !== list.length; list.forEach(function (e) { sel[e.id] = on; }); draw(); },
        ok: function () {
          var n2 = 0; list.forEach(function (e) { var x = QG.byId(D.exps, e.id); if (sel[e.id] && x && !x.trip) { x.trip = t.id; n2++; } });
          if (!n2) return;
          if (!save()) return; closeSheet(); renderTop(false); toast("Đã gắn " + n2 + " khoản vào “" + t.name + "”");
        }
      };
      list.forEach(function (e) { hs["t_" + e.id] = function () { sel[e.id] = !sel[e.id]; draw(); }; });
      sheet("Gắn khoản đã ghi", h, hs);
    }
    draw();
  };
  function radioBox(on) { return '<span class="cbox' + (on ? " on" : "") + '">' + (on ? ico("check", 14) : "") + "</span>"; }
  PAGES.trip = function (p) {
    var t = QG.byId(D.trips || [], p.id);
    if (!t) return layer("Không tìm thấy", "", '<div class="empty">Chuyến / dự án đã bị xóa.</div>');
    var all = tripExps(t).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.ts || 0) - (a.ts || 0); });
    // cùng nguồn số với thẻ chuyến, ngân sách và sổ tháng: khoản ghi ngày chưa tới KHÔNG phải tiền đã trả → Cần rà soát
    var es = all.filter(function (e) { return !QG.isFuture(e); }), rev = all.filter(function (e) { return QG.isFuture(e); });
    var tot = tripTotal(t);
    var d = tripDays(t), st = tripState(t), k = tripKind(t);
    var h = '<div class="row" style="gap:14px">' + tripTile(t, true) + '<div class="grow" style="min-width:0"><div style="font-size:22px;font-weight:700;line-height:1.25">' + esc(t.name) + '</div><div class="small muted">' + esc(k[0] + " · " + tripDates(t) + " · " + d + " ngày") + "</div></div></div>";
    if (st === "now" && t.from) h += '<div class="info">' + ico("pin", 16) + " Đang diễn ra – ngày " + (QG.daysBetween(QG.parseD(t.from), QG.today()) + 1) + (t.to ? "/" + d : "") + (t.auto !== false ? ". Khoản ghi hôm nay tự gắn vào chuyến này." : "") + "</div>";
    // đầu màn: Đã trả · Dự kiến còn trả · Ngân sách còn lại (dự kiến KHÔNG cộng vào đã trả)
    var pend = tripPending(t), tm = tripMoney(t), pendV = tm.pend, bud = tm.bud, left = tm.after;
    h += '<div class="stats3 tsum">' + [["Đã chi", money(tot), ""], ["Dự kiến còn trả", money(pendV), pend.length ? pend.length + " khoản chờ" : "không có"], ["Còn sau dự kiến", bud ? (left < 0 ? "−" + money(-left) : money(left)) : "—", bud ? (left < 0 ? "vượt nếu trả hết dự kiến" : "trước dự kiến: " + (tm.before < 0 ? "−" : "") + money(Math.abs(tm.before))) : "chưa đặt ngân sách"]].map(function (x, i) {
      return '<div class="stat"><div class="tiny muted">' + x[0] + '</div><div class="sv fitw' + (i === 2 && bud && left < 0 ? " neg" : "") + '">' + x[1] + '</div><div class="tiny muted">' + esc(x[2]) + "</div></div>";
    }).join("") + '</div><div class="tiny muted" style="padding:0 4px;margin-top:-6px">' + es.length + " khoản đã trả" + (d > 0 ? " · trung bình " + money(Math.round(tot / d)) + " / ngày" : "") + (bud && pendV ? " · Ngân sách còn lại đã trừ cả " + money(pendV) + " dự kiến" : "") + "</div>";
    if (rev.length) h += '<div class="warn">' + ico("info", 18) + " Cần rà soát: " + rev.length + " khoản ghi ngày chưa tới (" + money(rev.reduce(function (a, e) { return a + (+e.amt || 0); }, 0)) + ") – chưa tính là đã trả. " + rev.map(function (e) { return '<button class="link" data-a="editExp" data-v="' + e.id + '">' + esc(QG.catOf(D, e.cat).name) + " " + QG.dmy(e.date) + "</button>"; }).join(" · ") + "</div>";
    // khoản dự kiến: chờ trả → bấm Ghi đã trả để thành khoản chi thật (giữ ngày thực trả)
    var paidPl = (t.plans || []).filter(planPaid);
    h += '<div class="row between" style="padding:0 4px"><div class="cap" style="margin:0">Khoản dự kiến chờ trả</div><button class="link" data-a="planNew" data-v="' + t.id + '">+ Thêm</button></div>';
    h += pend.length ? '<div class="list">' + pend.map(function (x) {
      var dd = x.due ? QG.daysBetween(QG.today(), QG.parseD(x.due)) : null;
      var pdx = planPaidAmt(x);
      return '<div class="item pay"><button class="grow plain" data-a="planEdit" data-v="' + x.id + '">' + tile("clock", "#A05A00") + '<div class="grow"><div class="t">' + esc(x.name) + '</div><div class="s">' + (pdx ? "Đã trả " + money(pdx) + " · <b>Còn dự kiến " + money(planLeft(x)) + "</b>" : "Dự kiến " + money(+x.amt || 0)) + (x.due ? ' · <span class="lv-' + (dd < 0 ? "red" : dd <= 7 ? "amber" : "green") + '">' + (dd < 0 ? "quá hạn " + (-dd) + " ngày" : "hạn " + QG.dmy(x.due)) + "</span>" : "") + '</div></div></button><button class="btn sm" data-a="planPay" data-v="' + x.id + '">Ghi đã trả</button></div>';
    }).join("") + "</div>" : '<div class="tiny muted" style="padding:0 4px">Chưa có khoản dự kiến. Thêm vé, phòng, tiền cọc… để biết còn phải trả bao nhiêu.</div>';
    if (paidPl.length) h += '<div class="tiny muted" style="padding:0 4px">Đã trả xong: ' + paidPl.map(function (x) {
      var pd = planPaidAmt(x);
      return '<button class="link" data-a="planEdit" data-v="' + x.id + '">' + esc(x.name) + " " + QG.fmtShort(pd) + (pd < (+x.amt || 0) ? " (đủ theo số thực tế, dự kiến " + QG.fmtShort(+x.amt) + ")" : "") + "</button>";
    }).join(" · ") + "</div>";
    if (+t.budget) {
      var bl = budgetLine(tot, +t.budget);
      h += '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="row between"><b>Ngân sách ' + money(+t.budget) + "</b>" + badge(bl.lv, bl.over ? "Vượt" : bl.pc + "%") + '</div><div class="bar' + (bl.lv === "green" ? "" : " " + bl.lv) + '"><i style="width:' + Math.min(100, bl.pc) + '%"></i></div><div class="small' + (bl.over ? '" style="color:var(--red);font-weight:600' : " muted") + '">' +
        "Đã chi " + money(tot) + " · " + (pendV ? "dự kiến còn trả " + money(pendV) + " · còn sau dự kiến " + (tm.after < 0 ? "−" : "") + money(Math.abs(tm.after)) + " (còn trước dự kiến " + (tm.before < 0 ? "−" : "") + money(Math.abs(tm.before)) + ")" : bl.text) + (st === "now" && t.to ? " · còn " + (QG.daysBetween(QG.today(), QG.parseD(t.to)) + 1) + " ngày" : "") + "</div></div>";
    }
    var tbs = (D.budgets || []).filter(function (b) { return b.trip === t.id; });
      h += '<div class="row between" style="padding:0 4px"><div class="cap" style="margin:0">Ngân sách theo loại</div><button class="link" data-a="newBud" data-v="trip" data-trip="' + t.id + '">+ Thêm</button></div>' + (tbs.length ? tbs.map(function (b) { return budRow(b); }).join("") : '<div class="tiny muted" style="padding:0 4px">Chưa có – ví dụ Ăn uống 5 triệu, Khách sạn 12 triệu cho cả chuyến.</div>');
    // trả trước · trong chuyến · trả sau – cộng lại đúng bằng tổng cả chuyến
    var ph = tripPhases(t);
    if (tot && (ph.pre.n || ph.post.n)) {
      h += '<div class="card phases">' + [["pre", "Trả trước", "Đặt trước ngày đi"], ["in", "Trong chuyến", t.from ? tripDates(t) : ""], ["post", "Trả sau", "Sau ngày về"]].map(function (x) {
        var v = ph[x[0]];
        return '<div><div class="tiny muted">' + x[1] + '</div><div class="pv">' + QG.fmtShort(v.v) + '</div><div class="tiny muted">' + v.n + " khoản</div></div>";
      }).join("") + '</div><div class="tiny muted" style="padding:0 4px;margin-top:-6px">Trả trước + Trong chuyến + Trả sau = ' + money(tot) + "</div>";
    }
    if (tot) {
      // theo nhóm chi phí
      var byC = {};
      es.forEach(function (e) { var c = QG.catOf(D, e.cat); byC[c.id] = (byC[c.id] || 0) + +e.amt; });
      var cs = Object.keys(byC).sort(function (a, b) { return byC[b] - byC[a]; });
      h += '<div class="cap">Theo loại chi phí</div><div class="list">' + cs.map(function (cid) {
        var c = QG.catOf(D, cid), pc2 = Math.round(byC[cid] / tot * 100);
        return '<div class="item">' + catTile(c) + '<div class="grow"><div class="row between"><span class="t ell">' + esc(c.name) + '</span><span class="amt">' + QG.fmt(byC[cid]) + '</span></div><div class="row" style="margin-top:6px;gap:8px"><div class="bar grow"><i style="width:' + Math.max(2, pc2) + '%"></i></div><span class="tiny muted" style="width:34px;text-align:right">' + pc2 + "%</span></div></div></div>";
      }).join("") + "</div>";
      // theo ngày đi (chuyến ≤ 31 ngày) – chỉ khoản trả trong những ngày đi
      if (t.from && d <= 31 && ph.in.n) {
        var days = [], mx = 1;
        for (var i = 0; i < d; i++) { var dd = QG.ymd(QG.addDays(QG.parseD(t.from), i)), v = 0; es.forEach(function (e) { if (e.date === dd) v += +e.amt; }); days.push({ d: dd, v: v }); if (v > mx) mx = v; }
        h += '<div class="cap">Theo ngày đi · ' + money(ph.in.v) + (ph.pre.n || ph.post.n ? " (chưa gồm trả trước/sau)" : "") + '</div><div class="card"><div class="dchart">' + days.map(function (x) {
          return '<span class="' + (x.d === QG.ymd(new Date()) ? "on" : "") + '" title="' + QG.dm(x.d) + ": " + QG.fmt(x.v) + '"><b>' + (x.v ? QG.fmtShort(x.v) : "") + '</b><i style="height:' + Math.max(2, Math.round(x.v / mx * 70)) + 'px"></i><em>' + (+x.d.slice(8)) + "</em></span>";
        }).join("") + "</div></div>";
      }
    }
    // danh sách khoản chi
    var cand = untaggedIn(t).length;
    h += '<div class="row between" style="padding:0 4px;margin-bottom:-8px"><h2>Khoản chi</h2>' + (cand ? '<button class="link" data-a="tripAttach" data-v="' + t.id + '">+ Gắn ' + cand + " khoản đã ghi</button>" : "") + "</div>";
    if (!es.length) h += '<div class="empty">Chưa có khoản chi nào trong chuyến này.' + (cand ? " Có " + cand + " khoản đã ghi trong khoảng ngày này – bấm “Gắn” ở trên để chọn." : "") + "</div>";
    var day = "";
    es.forEach(function (e) {
      if (e.date !== day) {
        if (day) h += "</div>";
        day = e.date; var s2 = 0; es.forEach(function (x) { if (x.date === day) s2 += +x.amt; });
        h += '<div class="cap row between" style="padding-right:16px"><span>' + WD[QG.parseD(day).getDay()] + ", " + QG.dm(day) + "</span><span>" + QG.fmt(s2) + '</span></div><div class="list">';
      }
      SUBCTX = t.id; h += expItem(e, false); SUBCTX = "";
    });
    if (day) h += "</div>";
    var est = es.filter(function (e) { return e.fx && e.fx.est; });
    if (est.length) { var ev = 0; est.forEach(function (e) { ev += +e.amt; }); h += '<div class="mhint warnh">' + est.length + " khoản ngoại tệ đang là VND ƯỚC TÍNH (" + money(ev) + "). Khi có sao kê thẻ, mở khoản đó nhập số VND thực trả.</div>"; }
    if (t.note) h += '<div class="tiny muted" style="padding:0 4px">Ghi chú: ' + esc(t.note) + "</div>";
    var foot = '<button class="btn grow" data-a="tripExp" data-v="' + t.id + '">' + ico("plus", 18) + "Ghi chi phí cho chuyến này</button>";
    return layer(t.name, k[0], h, foot, '<button data-a="editTrip" data-v="' + t.id + '">Sửa</button>');
  };
  /* ---- Khoản dự kiến của chuyến / dự án: chưa phải tiền đã trả ---- */
  /* Số của khoản dự kiến luôn tính lại từ các khoản chi liên kết (e.plan) – sửa/xóa một lần trả là số tự đúng.
     Khoản chi ghi ngày chưa tới KHÔNG tính là đã trả (giống sổ tháng). */
  /** Lần trả của khoản dự kiến: chỉ tính khoản chi thuộc ĐÚNG chuyến của khoản dự kiến (tiền chuyến B không trả hộ chuyến A) */
  function planTrip(x) { var out = null; (D.trips || []).forEach(function (t) { if ((t.plans || []).indexOf(x) >= 0) out = t; }); return out; }
  function planPays(x) { var t = planTrip(x); return D.exps.filter(function (e) { return e.plan === x.id && (!t || e.trip === t.id); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
  /** MỘT phép tính cho chi tiết chuyến, Tổng quan và ngân sách: Đã chi · Dự kiến còn trả (phần CÒN LẠI của từng khoản dự kiến) · Còn sau / trước dự kiến */
  function tripMoney(t) {
    var spent = tripTotal(t), pend = tripPending(t).reduce(function (a, x) { return a + planLeft(x); }, 0), bud = +t.budget || 0;
    return { spent: spent, pend: pend, bud: bud, after: bud - spent - pend, before: bud - spent };
  }
  function planPaidAmt(x) { return planPays(x).reduce(function (t, e) { return t + (QG.isFuture(e) ? 0 : +e.amt || 0); }, 0); }
  function planLeft(x) { var pd = planPaidAmt(x); return x.done && pd > 0 ? 0 : Math.max(0, (+x.amt || 0) - pd); }
  function planPaid(x) { return planLeft(x) === 0; }                              // đã khép: trả đủ, hoặc anh chọn "đủ theo số thực tế"
  function tripPending(t) { return (t.plans || []).filter(function (x) { return !planPaid(x); }).sort(function (a, b) { return (a.due || "9999") < (b.due || "9999") ? -1 : 1; }); }
  function planById(id) { var out = null; (D.trips || []).forEach(function (t) { (t.plans || []).forEach(function (x) { if (x.id === id) out = { t: t, x: x }; }); }); return out; }
  function e0plan() { var t0 = top(), e = t0 && t0.p.id ? QG.byId(D.exps, t0.p.id) : null; return e && e.plan ? planById(e.plan) : null; }
  A.planDupOpen = function (d) { closeSheet(); A.editExp({ v: d.v }); };
  A.planDupSep = function () {
    var p = top().p;
    confirmBox("Ghi " + QG.fmt(p.f.amt) + "đ thành khoản chi RIÊNG (không gắn khoản dự kiến)?", "Ghi khoản riêng", function () { closeSheet(); p.planSep = true; saveExp(); });
  };
  A.planNew = function (d) { push("plan", { trip: d.v, f: { name: "", amt: 0, due: "" } }); };
  A.planEdit = function (d) { var p = planById(d.v); if (p) push("plan", { trip: p.t.id, id: d.v, f: { name: p.x.name, amt: +p.x.amt || 0, due: p.x.due || "" } }); };
  PAGES.plan = function (p) {
    var f = p.f, t = QG.byId(D.trips, p.trip);
    var h = '<div class="f"><label class="lab" for="plname">Khoản gì</label><input class="in" id="plname" data-f="name" value="' + esc(f.name) + '" placeholder="Vé máy bay, phòng khách sạn, tiền cọc…"></div>';
    h += '<div class="money"><label class="lab" for="plamt">Số tiền dự kiến</label><div class="row"><input id="plamt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><span class="cur">đ</span></div></div>';
    h += '<div class="f"><label class="lab" for="pldue">Hạn trả (không bắt buộc)</label><input class="in" type="date" id="pldue" data-f="due" value="' + esc(f.due) + '"></div>';
    h += '<div class="info">Khoản dự kiến chỉ để biết còn phải trả bao nhiêu – không vào tiền đã chi. Khi trả thật, bấm “Ghi đã trả” để ghi khoản chi với ngày thực trả.</div>';
    var px = p.id ? planById(p.id) : null;
    if (px) {
      var pays = planPays(px.x), pd = planPaidAmt(px.x);
      h += '<div class="cap">Các lần trả · đã trả ' + money(pd) + " · còn " + money(planLeft(px.x)) + "</div>" + (pays.length ? '<div class="list">' + pays.map(function (e) {
        return '<button class="item" data-a="editExp" data-v="' + e.id + '"><div class="grow"><div class="t">' + money(+e.amt) + '</div><div class="s">trả ngày ' + QG.dmy(e.date) + (QG.isFuture(e) ? " · ngày chưa tới – chưa tính" : "") + "</div></div>" + '<span class="chev">' + ico("chev", 18) + "</span></button>";
      }).join("") + "</div>" : '<div class="tiny muted" style="padding:0 4px">Chưa trả lần nào.</div>');
      if (pd > 0 && pd < (+px.x.amt || 0)) h += '<button class="item" data-a="planClose" data-v="' + (px.x.done ? "" : "1") + '">' + radio(!!px.x.done) + '<div class="grow"><div class="t">Đã thanh toán đủ theo số thực tế</div><div class="s">' + (px.x.done ? "Đã khép với " + money(pd) + " – chạm để mở lại chờ trả" : "Giá thực tế thấp hơn dự kiến? Chạm để khép, không còn chờ " + money(planLeft(px.x))) + "</div></div></button>";
    }
    var foot = (p.id ? '<button class="btn danger" data-a="planDel" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="planSave">Lưu khoản dự kiến</button>';
    return layer(p.id ? "Sửa khoản dự kiến" : "Thêm khoản dự kiến", t ? t.name : "", h, foot);
  };
  A.planClose = function (d) {
    var p = top().p, px = planById(p.id); if (!px) return;
    px.x.done = !!d.v;
    if (!save()) return;
    renderTop(false); toast(d.v ? "Đã khép “" + px.x.name + "” theo số thực tế " + QG.fmt(planPaidAmt(px.x)) + "đ" : "Mở lại: còn chờ trả " + QG.fmt(planLeft(px.x)) + "đ");
  };
  A.planSave = function () {
    var p = top().p, f = p.f, t = QG.byId(D.trips, p.trip); if (!t) return;
    if (!String(f.name || "").trim()) return toast("Anh nhập tên khoản dự kiến");
    if (!(f.amt > 0)) return toast("Anh nhập số tiền dự kiến");
    t.plans = t.plans || [];
    var x = p.id ? t.plans.filter(function (y) { return y.id === p.id; })[0] : null;
    if (!x) { x = { id: QG.uid("pl") }; t.plans.push(x); }
    x.name = f.name.trim(); x.amt = Math.round(f.amt); x.due = f.due || "";
    if (!save()) return;
    pop(); toast("Đã lưu khoản dự kiến · " + x.name + " " + QG.fmt(x.amt) + "đ");
  };
  A.planDel = function () {
    var p = top().p;
    confirmBox("Xóa khoản dự kiến này? Khoản chi đã ghi (nếu có) vẫn giữ nguyên.", "Xóa", function () {
      var t = QG.byId(D.trips, p.trip); t.plans = (t.plans || []).filter(function (y) { return y.id !== p.id; });
      D.exps.forEach(function (e) { if (e.plan === p.id) delete e.plan; });
      if (!save()) return; closeSheet(); pop(); toast("Đã xóa khoản dự kiến");
    });
  };
  /** Ghi đã trả cho khoản dự kiến: mở form chi chọn sẵn chuyến + số tiền; ngày = Hôm nay (ngày thực trả, anh đổi được) */
  A.planPay = function (d) {
    var pl = planById(d.v); if (!pl) return;
    var f = newExpDraft({ note: pl.x.name });
    f.trip = pl.t.id; f.tripAuto = false; f.amt = planLeft(pl.x);
    fxDefaults(f, pl.t);
    push("exp", { f: f, planFor: pl.x.id });
  };
  A.tripExp = function (d) {
    var t = QG.byId(D.trips, d.v); if (!t) return;
    var f = newExpDraft({});
    f.trip = t.id; f.tripAuto = false;          // ngày trả giữ Hôm nay: khoản đặt trước / trả sau vẫn thuộc chuyến
    fxDefaults(f, t);
    push("exp", { f: f });
  };
  /** Chọn chuyến trong form chi phí */
  A.ftrip = function (d) { var f = top().p.f; f.trip = d.v; f.tripAuto = false; fxDefaults(f, QG.byId(D.trips || [], d.v)); renderTop(false); };
  A.pickTrip = function () {
    var f = top().p.f, hs = {}, ts = (D.trips || []).slice().sort(function (a, b) { return a.from < b.from ? 1 : -1; });
    var h = '<div class="list"><button class="item" data-a="sheetFn" data-v="none">' + tile("home", "#8E8E93") + '<div class="grow t">Thường nhật (không thuộc chuyến nào)</div>' + (!f.trip ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>" +
      ts.map(function (t) {
        hs[t.id] = function () { closeSheet(); A.ftrip({ v: t.id }); };
        return '<button class="item" data-a="sheetFn" data-v="' + t.id + '">' + tripTile(t) + '<div class="grow"><div class="t">' + esc(t.name) + '</div><div class="s">' + esc(tripDates(t)) + (tripOn(t, f.date) ? "" : " · ngoài ngày chuyến") + "</div></div>" + (f.trip === t.id ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>";
      }).join("") + "</div>";
    h += '<button class="dashed" data-a="sheetFn" data-v="new">+ Tạo chuyến / dự án mới</button>';
    hs.none = function () { closeSheet(); A.ftrip({ v: "" }); };
    hs["new"] = function () { closeSheet(); A.newTrip({}); };
    sheet("Thuộc chuyến / dự án", h, hs);
  };
  /** Dòng chọn chuyến trong form: Thường nhật + chuyến đang diễn ra vào ngày đã chọn */
  function tripRow(f) {
    var ts = D.trips || [];
    if (!ts.length) return "";
    var on = ts.filter(function (t) { return tripOn(t, f.date); });
    var cur = f.trip ? QG.byId(ts, f.trip) : null;
    if (cur && on.indexOf(cur) < 0) on.unshift(cur);
    var h = '<div class="f"><div class="lab">Thuộc</div><div class="chips"><button class="chip' + (!f.trip ? " sel" : "") + '" data-a="ftrip" data-v="">' + (!f.trip ? "✓ " : "") + "Thường nhật</button>" +
      on.map(function (t) { var k = tripKind(t); return '<button class="chip' + (f.trip === t.id ? " sel" : "") + '" data-a="ftrip" data-v="' + t.id + '"><span class="dot" style="' + QH.s(k[2]) + '">' + ico(k[1]) + "</span>" + esc(t.name) + "</button>"; }).join("") +
      '<button class="chip add" data-a="pickTrip">' + (on.length ? "Khác…" : "Chuyến / dự án…") + "</button></div>";
    if (cur && !tripOn(cur, f.date) && cur.from) h += '<div class="tiny muted" style="margin-top:4px">' + ico("info", 13) + " " + (f.date < cur.from ? "Khoản trả trước" : "Khoản trả sau") + " chuyến (" + esc(tripDates(cur)) + ") – vẫn tính vào tổng cả chuyến, tiền tính vào tháng trả " + QG.dm(f.date) + ".</div>";
    return h + "</div>";
  }
  /** Thanh "đang đi" trên Tổng quan */
  function tripBanner() {
    var td = QG.ymd(new Date());
    return (D.trips || []).filter(function (t) { return tripOn(t, td) && t.kind !== "project"; }).map(function (t) {
      var n = QG.daysBetween(QG.parseD(t.from), QG.today()) + 1, tot = tripTotal(t), tm = tripMoney(t);
      return '<div class="tripbar">' + tripTile(t) + '<button class="grow plain" data-a="openTrip" data-v="' + t.id + '"><div class="t">Đang ' + (t.kind === "work" ? "công tác" : t.kind === "event" ? "diễn ra" : "đi") + ": " + esc(t.name) + '</div><div class="s">Ngày ' + n + (t.to ? "/" + tripDays(t) : "") +
        " · đã chi " + money(tot) + (tm.pend ? " · dự kiến còn " + QG.fmtShort(tm.pend) : "") + (+t.budget ? " · còn sau dự kiến " + (tm.after < 0 ? "−" : "") + QG.fmtShort(Math.abs(tm.after)) : "") + '</div></button><button class="btn sm" data-a="tripExp" data-v="' + t.id + '">Ghi chi phí</button></div>';
    }).join("");
  }


  /* =============================== NGOẠI TỆ (chuyến nước ngoài) =============================== */
  var FX_HINT = { KRW: "ví dụ 18,5", USD: "ví dụ 25.400", JPY: "ví dụ 170", THB: "ví dụ 740", CNY: "ví dụ 3.500", SGD: "ví dụ 19.000", EUR: "ví dụ 27.500" };
  var FX_LIST = ["KRW", "USD", "JPY", "THB", "CNY", "SGD", "EUR"];
  /** Số có thể lẻ: "18,5" · "12.50" · "50.000" (3 số sau dấu = nhóm nghìn) */
  function parseDec(v) {
    var x = String(v == null ? "" : v).replace(/\s/g, "");
    if (!x) return 0;
    if (/^\d+$/.test(x)) return +x;
    if (/^\d{1,3}([.,]\d{3})+$/.test(x) && !/^\d{1,3}[.,]\d{3}$/.test(x)) return +x.replace(/\D/g, "");
    if (/^\d{1,3}[.,]\d{3}$/.test(x)) return +x.replace(/\D/g, "");                 // 50.000 / 1,500
    if (/^\d+[.,]\d{1,2}$/.test(x)) return +x.replace(",", ".");                    // 12.5 / 18,75
    if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(x)) return +x.replace(/\./g, "").replace(",", ".");
    if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(x)) return +x.replace(/,/g, "");
    return NaN;
  }
  function fmtDec(n) { if (!isFinite(n)) return ""; var i = Math.floor(n), r = Math.round((n - i) * 100); return QG.fmt(i) + (r ? "," + (r < 10 ? "0" + r : r).toString().replace(/0$/, "") : ""); }
  /** Chọn chuyến có tiền tệ riêng → bật sẵn ô ngoại tệ (nếu anh chưa tự chỉnh) */
  function fxDefaults(f, t) {
    if (f.fxTouched) return;
    if (t && t.cur) { f.fxOn = true; setFxCur(f, t.cur, t); }
    else if (f.fxOn && !f.fxAmt) { f.fxOn = false; }
  }
  /** Đổi loại tiền: tỷ giá cũ của loại khác KHÔNG được giữ lại */
  function setFxCur(f, cur, t) {
    f.fxCur = cur;
    if (f.fxRateCur !== cur) {
      var src = t && t.cur === cur ? t : (D.trips || []).filter(function (x) { return x.cur === cur && x.rate; })[0];
      f.fxRate = src && src.rate ? fmtDec(src.rate) : ""; f.fxRateCur = cur;
    }
  }
  var FX_RANGE = { KRW: [5, 60], USD: [15000, 40000], JPY: [80, 400], THB: [400, 1500], CNY: [2000, 6000], SGD: [10000, 30000], EUR: [15000, 45000] };
  function fxOdd(cur, rate) { var r = FX_RANGE[cur]; return r && rate > 0 && (rate < r[0] || rate > r[1]) ? r : null; }
  /** Dòng giải thích VND thực trả / ước tính */
  function fxInfo(f) {
    var fa = parseDec(f.fxAmt), rt = parseDec(f.fxRate);
    if (!f.fxAmt) return { cls: "muted", t: "Nhập số " + (f.fxCur || "ngoại tệ") + " đã trả." };
    if (!(fa > 0)) return { cls: "bad", t: "Chưa hiểu số “" + f.fxAmt + "” – ví dụ 50000 hoặc 12,5" };
    if (f.amt > 0) return { cls: "ok", t: fmtDec(fa) + " " + f.fxCur + " = " + QG.fmt(f.amt) + " đ thực trả · tỷ giá thực 1 " + f.fxCur + " ≈ " + fmtDec(f.amt / fa) + " đ" };
    if (f.fxRate && !(rt > 0)) return { cls: "bad", t: "Tỷ giá “" + f.fxRate + "” chưa đúng – ví dụ 18,5" };
    var odd = fxOdd(f.fxCur, rt);
    if (odd) return { cls: "bad", t: "Tỷ giá 1 " + f.fxCur + " = " + fmtDec(rt) + " đ có vẻ không đúng (thường " + fmtDec(odd[0]) + "–" + fmtDec(odd[1]) + " đ). Anh kiểm tra lại." };
    if (rt > 0) return { cls: "warnh", t: "Chưa có số VND thực trả → lưu ƯỚC TÍNH ≈ " + QG.fmt(Math.round(fa * rt)) + " đ (" + fmtDec(fa) + " × " + fmtDec(rt) + "). Khi có sao kê thẻ, mở lại khoản này nhập số thực." };
    return { cls: "bad", t: "Nhập số VND thực trả ở trên, hoặc tỷ giá để app ước tính." };
  }
  function updFx(f) { var el = document.querySelector(".layer .fxinfo"); if (!el) return; var x = fxInfo(f); el.className = "fxinfo mhint " + x.cls; el.textContent = x.t; }
  function fxBlock(f) {
    if (!f.fxOn) return '<button class="link" data-a="fxOn" style="align-self:flex-start;margin-top:-6px">' + ico("globe", 15) + " Trả bằng ngoại tệ?</button>";
    var h = '<div class="card fx" style="display:flex;flex-direction:column;gap:10px"><div class="row between"><b>Trả bằng ngoại tệ</b><button class="link" data-a="fxOff">Bỏ</button></div>';
    h += '<div class="chips">' + FX_LIST.map(function (c) { return '<button class="chip' + (f.fxCur === c ? " sel" : "") + '" data-a="fset" data-k="fxCur" data-v="' + c + '">' + c + "</button>"; }).join("") + "</div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="fxAmt">Số ' + esc(f.fxCur || "ngoại tệ") + '</label><input class="in" style="background:var(--bg)" id="fxAmt" inputmode="decimal" data-f="fxAmt" value="' + esc(f.fxAmt || "") + '" placeholder="50000"></div>' +
      '<div class="f"><label class="lab" for="fxRate">Tỷ giá ước tính (đ)</label><input class="in" style="background:var(--bg)" id="fxRate" inputmode="decimal" data-f="fxRate" value="' + esc(f.fxRate || "") + '" placeholder="' + esc(FX_HINT[f.fxCur] || "") + '"></div></div>';
    var x = fxInfo(f);
    h += '<div class="fxinfo mhint ' + x.cls + '">' + esc(x.t) + "</div>";
    return h + "</div>";
  }
  A.fxOn = function () { var f = top().p.f; var t = QG.byId(D.trips || [], f.trip); f.fxOn = true; f.fxTouched = true; setFxCur(f, f.fxCur || (t && t.cur) || "KRW", t); renderTop(false); };
  A.fxOff = function () { var f = top().p.f; f.fxOn = false; f.fxTouched = true; renderTop(false); };

  /* =============================== THU – CHI =============================== */
  var INC_G = [["luong", "Lương", "cash", "#34C759"], ["thuong", "Thưởng", "gift", "#FF9500"], ["thue", "Cho thuê", "building", "#5856D6"], ["them", "Thu nhập thêm", "briefcase", "#007AFF"],
    ["dotxuat", "Thu đột xuất", "sparkle", "#FF2D55"], ["khac", "Khác", "dots", "#8E8E93"]];
  var INC_KIND = { income: "Thu nhập", refund: "Hoàn tiền", transfer: "Chuyển giữa tài khoản của mình", loan: "Tiền vay" };
  function incG(id) { for (var i = 0; i < INC_G.length; i++) if (INC_G[i][0] === id) return INC_G[i]; return INC_G[5]; }
  function incTile(x) {
    if (x.kind === "refund") return tile("refund", "#30B0C7");
    if (x.kind === "transfer") return tile("arrows", "#8E8E93");
    if (x.kind === "loan") return tile("cash", "#8E8E93");
    var g = incG(x.g); return tile(g[2], g[3]);
  }
  function incTitle(x) {
    if (x.kind === "refund") { var e = QG.byId(D.exps, x.ref); return "Hoàn tiền · " + (e ? expTitle(e) : "khoản chi đã xóa"); }
    if (x.kind !== "income") return INC_KIND[x.kind];
    return incG(x.g)[1] + (x.src ? " · " + x.src : "");
  }
  function incItem(x, showDate) {
    var sub = [showDate ? QG.dm(x.date) : "", x.kind === "transfer" || x.kind === "loan" ? "Không tính là thu nhập" : "", x.kind === "refund" ? "Giảm chi ròng tháng nhận" : "", x.note, (x.files || []).length ? x.files.length + " ảnh" : ""].filter(Boolean).join(" · ");
    var cls = x.kind === "income" ? "pos" : x.kind === "refund" ? "pos" : "neu";
    return '<button class="item" data-a="editInc" data-v="' + x.id + '">' + incTile(x) + '<div class="grow"><div class="t ell">' + esc(incTitle(x)) + '</div><div class="s ell">' + esc(sub || INC_KIND[x.kind]) + '</div></div><div class="amt ' + cls + '">+' + QG.fmt(x.amt) + "</div></button>";
  }
  function refundDone(e, exceptId) { var t = 0; refundsOf(e).forEach(function (x) { if (x.id !== exceptId) t += +x.amt; }); return t; }
  function refundsOf(e) { return (D.incs || []).filter(function (x) { return x.kind === "refund" && x.ref === e.id; }); }
  function isBig(e) { return !!e.buy || QG.catOf(D, e.cat).g === "lon"; }
  /** Quy tắc lọc "Ẩn mua sắm lớn" dùng chung cho tổng và danh sách: ẩn khoản mua lớn và khoản hoàn của nó */
  function hiddenByBig(x, isInc) {
    if (!S.hideBig) return false;
    if (!isInc) return isBig(x);
    if (x.kind !== "refund") return false;
    var e = QG.byId(D.exps, x.ref); return !!(e && isBig(e));
  }
  function futureExps() { return D.exps.filter(function (e) { return QG.isFuture(e); }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
  function inPer(d, per) { return (d || "").slice(0, per.length) === per; }
  /** Dòng tiền của kỳ (tháng "2026-12" hoặc năm "2026") theo ngày trả / ngày nhận thực tế */
  function flowOf(per, hideBig) { return QG.flow(D, per, hideBig ? isBig : null); }   // công thức chung trong lõi (QG.flow)
  function perLabel(per) { return per.length === 4 ? "năm " + per : "tháng " + (+per.slice(5)) + "/" + per.slice(0, 4); }
  /** 3 con số: Thực thu · Thực chi · Chênh lệch (bấm để xem khoản cấu thành) */
  function flowCard(per, compact) {
    var hb = !!S.hideBig, r = flowOf(per, hb);
    var h = '<div class="card flow3' + (compact ? " compact" : "") + '">';
    h += '<div class="row between" style="width:100%"><span class="tiny muted" style="text-transform:uppercase;letter-spacing:.3px;font-weight:600">Dòng tiền ' + perLabel(per) + "</span>" +
      (per === runningMonth().m ? '<span class="badge b-gray">đến ' + runningMonth().upto + "</span>" : "") + "</div>";
    var noInc = !(D.incs || []).some(function (x) { return x.kind === "income" && inPer(x.date, per); }) && !(window.QL && QL.flows(D, per).intIn);
    h += '<div class="f3">' + [["inc", "Thực thu", r.inc, "pos"], ["net", "Thực chi", r.net, ""], ["diff", "Chênh lệch thu–chi", r.diff, r.diff < 0 ? "neg" : "pos"]].map(function (x) {
      if (noInc && x[0] === "inc") return '<button data-a="newInc"><div class="k">Thực thu</div><div class="v none">Chưa ghi thu</div><div class="estl pri">+ Ghi thu</div></button>';
      if (noInc && x[0] === "diff") return '<button data-a="flowOpen" data-v="net" data-per="' + per + '"><div class="k">Chênh lệch thu–chi</div><div class="v none">—</div><div class="estl mut">cần ghi thu để tính</div></button>';
      var est = x[0] !== "inc" && r.netEst ? '<div class="estl">gồm ≈' + QG.fmtShort(r.netEst) + " ước tính</div>" : "";
      return '<button data-a="flowOpen" data-v="' + x[0] + '" data-per="' + per + '"><div class="k">' + x[1] + '</div><div class="v ' + x[3] + '">' + (x[0] === "diff" && x[2] > 0 ? "+" : "") + QG.fmtShort(x[2]) + "</div>" + est + "</button>";
    }).join("") + "</div>";
    var notes = [];
    if (r.refund) notes.push("Thực chi = chi đã trả " + QG.fmtShort(r.spent) + " − hoàn tiền " + QG.fmtShort(r.refund));
    if (r.netEst) notes.push("chi ròng đã xác nhận " + QG.fmtShort(r.netConf) + " + ước tính " + QG.fmtShort(r.netEst) + " (ngoại tệ chưa có sao kê)");
    if (r.other) notes.push("không tính " + QG.fmtShort(r.other) + " chuyển nội bộ / tiền vay");
    if (notes.length) h += '<div class="tiny muted" style="line-height:1.45">' + esc(notes.join(" · ")) + "</div>";
    if (r.badN) h += '<button class="mhint bad plain" data-a="review" style="text-align:left;width:100%" role="status">' + r.badN + " khoản ngày không hợp lệ (" + money(r.badAmt) + ") CHƯA tính vào số trên – bấm để sửa ngày ở Cần rà soát</button>";
    if (r.fut) h += '<button class="mhint warnh plain" data-a="review" style="text-align:left;width:100%">' + r.fut + " khoản có ngày chưa tới – không tính vào số trên. Bấm để rà soát</button>";
    if (!compact) h += '<button class="opt" data-a="hideBig" style="padding:6px 0;background:none">' + (hb ? "☑" : "☐") + ' Ẩn mua sắm lớn <span class="tiny muted">(chỉ đổi cách xem)</span></button>';
    return h + "</div>";
  }
  /** Tổng quan · Tháng này: số lớn = chi ròng; thanh so với thực thu; mỗi ô mở danh sách gốc */
  function monthHero(per) {
    var r = flowOf(per, false), rm = runningMonth(), noInc = !(D.incs || []).some(function (x) { return x.kind === "income" && inPer(x.date, per); }) && !(window.QL && QL.flows(D, per).intIn);
    var pc = r.inc > 0 ? Math.round(r.net / r.inc * 100) : 0;
    // 3 số chính ngang hàng: Thu thực · Chi thực · Chênh lệch (theo ngày thực trả / thực nhận)
    var h = '<div class="mhero"><div class="row between"><span class="hlab">' + ico("wallet", 16) + "Tháng " + perLabel(per).replace(/^tháng\s*/i, "") + "</span>" + (per === rm.m ? '<span class="hchip">đến ' + rm.upto + "</span>" : "") + "</div>";
    h += '<div class="hgrid h3">' +
      (noInc ? '<button data-a="newInc"><span>' + ico("download", 14) + "Thực thu</span><b>Chưa ghi thu</b><span>+ Ghi thu</span></button>"
        : '<button data-a="flowOpen" data-v="inc" data-per="' + per + '"><span>' + ico("download", 14) + "Thực thu</span><b>" + money(r.inc) + "</b></button>") +
      '<button data-a="flowOpen" data-v="net" data-per="' + per + '"><span>' + ico("receipt", 14) + "Thực chi</span><b>" + money(r.net) + "</b>" + (r.refund ? "<span>đã trừ hoàn tiền</span>" : "") + "</button>" +
      (noInc ? '<button data-a="flowOpen" data-v="net" data-per="' + per + '" class="nil"><span>Chênh lệch</span><b>—</b><span>cần ghi thu</span></button>'
        : '<button data-a="flowOpen" data-v="diff" data-per="' + per + '"' + (r.diff < 0 ? ' class="neg"' : "") + '><span>' + (r.diff < 0 ? "Thiếu hụt" : "Chênh lệch") + "</span><b>" + (r.diff < 0 ? "−" + money(-r.diff) : "+" + money(r.diff)) + "</b></button>") + "</div>";
    if (r.netEst) h += '<div class="hsub">Chi thực gồm ≈' + money(r.netEst) + " ước tính (ngoại tệ chưa có sao kê)</div>";
    if (!noInc) h += '<div class="hbar" role="img" aria-label="Chi bằng ' + pc + '% thực thu"><i style="width:' + Math.min(100, pc) + '%"></i></div><div class="hsub">' + (pc > 100 ? "Chi vượt thực thu " + (pc - 100) + "%" : "Đã chi " + pc + "% thực thu") + "</div>";
    h += "</div>";
    var notes = [];
    if (r.refund) notes.push("Thực chi = chi đã trả " + QG.fmtShort(r.spent) + " − hoàn tiền " + QG.fmtShort(r.refund));
    if (r.other) notes.push("không tính " + QG.fmtShort(r.other) + " chuyển nội bộ / tiền vay");
    if (r.loanInt || r.loanIntOut) notes.push("gồm lãi sổ vay: nhận " + QG.fmtShort(r.loanInt || 0) + ", trả " + QG.fmtShort(r.loanIntOut || 0));
    if (r.loanIn || r.loanOut) notes.push("gốc vay / cho vay không tính thu – chi (vào " + QG.fmtShort(r.loanIn || 0) + ", ra " + QG.fmtShort(r.loanOut || 0) + ")");
    if (notes.length) h += '<div class="tiny muted" style="line-height:1.45;padding:0 4px">' + esc(notes.join(" · ")) + "</div>";
    if (r.badN) h += '<button class="mhint bad plain" data-a="review" style="text-align:left;width:100%" role="status">' + r.badN + " khoản ngày không hợp lệ (" + money(r.badAmt) + ") CHƯA tính vào số trên – bấm để sửa ngày ở Cần rà soát</button>";
    if (r.fut) h += '<button class="mhint warnh plain" data-a="review" style="text-align:left;width:100%">' + r.fut + " khoản có ngày chưa tới – không tính vào số trên. Bấm để rà soát</button>";
    return h;
  }
  A.review = function () { push("review", {}); };
  /** Ngày không tồn tại / mâu thuẫn trong dữ liệu cũ (chi, thu, kinh doanh, sổ vay) – chỉ liệt kê, không tự sửa */
  function dataIssues() {
    var out = [];
    D.exps.forEach(function (e) { if (!QG.validD(e.date)) out.push({ kind: "exp", id: e.id, text: "Khoản chi " + QG.fmt(e.amt) + "đ: ngày không tồn tại (" + e.date + ") – chưa tính vào báo cáo" }); });
    (D.incs || []).forEach(function (x) { if (!QG.validD(x.date)) out.push({ kind: "inc", id: x.id, text: "Khoản thu " + QG.fmt(x.amt) + "đ: ngày không tồn tại (" + x.date + ") – chưa tính vào báo cáo" }); });
    if (window.QB && D.biz && D.biz.on) out = out.concat(QB.dateIssues(D));
    if (window.QL) out = out.concat(QL.dateIssues(D));
    return out;
  }
  PAGES.review = function () {
    var fu = futureExps(), h = "", di = dataIssues();
    if (di.length) h += '<div class="cap">Ngày không hợp lệ · ' + di.length + '</div><div class="list">' + di.map(function (x) {
      var act = { exp: "editExp", inc: "editInc", order: "openOrder", rcpt: "openRcpt", loan: "openLoan" }[x.kind];
      return '<button class="item" data-a="' + act + '" data-v="' + x.id + '">' + tile("info", "#C0392B") + '<div class="grow"><div class="t">' + esc(x.text) + '</div><div class="s">Mở để sửa / điều chỉnh – app không tự dời ngày</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
    }).join("") + "</div>";
    h += '<div class="tiny muted" style="padding:0 4px;line-height:1.5">Các khoản dưới đây được ghi với ngày trả sau hôm nay (dữ liệu cũ). App giữ nguyên dữ liệu nhưng KHÔNG cộng vào báo cáo. Mở từng khoản để sửa ngày thực trả, hoặc xóa nếu chưa trả – khoản sắp trả nên đặt Nhắc việc.</div>';
    h += fu.length ? '<div class="list">' + fu.map(function (e) { return expItem(e, true); }).join("") + "</div>" : '<div class="empty">Không còn khoản nào cần rà soát 👍</div>';
    return layer("Cần rà soát", (di.length ? di.length + " ngày không hợp lệ · " : "") + fu.length + " khoản ngày chưa tới", h);
  };
  A.hideBig = function () { S.hideBig = !S.hideBig; renderTab(); };
  A.flowOpen = function (d) { push("flowList", { per: d.per, what: d.v }); };
  PAGES.flowList = function (p) {
    var hb = !!S.hideBig, per = p.per, r = flowOf(per, hb), h = "";
    var incs = (D.incs || []).filter(function (x) { return inPer(x.date, per); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var exps = D.exps.filter(function (e) { return inPer(e.date, per) && !(hb && isBig(e)) && !QG.isFuture(e); }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var sec = function (t, v, items) { return '<div class="cap row between" style="padding-right:16px"><span>' + t + "</span><span>" + QG.fmt(v) + "</span></div>" + (items.length ? '<div class="list">' + items.join("") + "</div>" : '<div class="empty">Không có khoản nào</div>'); };
    var inc = incs.filter(function (x) { return x.kind === "income"; }), ref = incs.filter(function (x) { return x.kind === "refund" && !(hb && QG.byId(D.exps, x.ref) && isBig(QG.byId(D.exps, x.ref))); }), oth = incs.filter(function (x) { return x.kind === "transfer" || x.kind === "loan"; });
    if (p.what === "inc" || p.what === "diff") h += sec("Thực thu", r.inc, inc.map(function (x) { return incItem(x, true); }));
    if (p.what === "net" || p.what === "diff") {
      var ce = exps.filter(function (e) { return !(e.fx && e.fx.est); }), ee = exps.filter(function (e) { return e.fx && e.fx.est; });
      h += sec(ee.length ? "Chi đã trả – đã xác nhận" : "Chi đã trả", r.spent - r.est, ce.map(function (e) { return expItem(e, true); }));
      if (ee.length) h += sec("Chi đã trả – VND ước tính (chưa có sao kê)", r.est, ee.map(function (e) { return expItem(e, true); }));
      if (ref.length) h += sec("Trừ hoàn tiền nhận trong kỳ", r.refund, ref.map(function (x) { return incItem(x, true); }));
    }
    if (p.what === "inc" && oth.length) h += sec("Không tính thu nhập (chuyển nội bộ / tiền vay)", r.other, oth.map(function (x) { return incItem(x, true); }));
    var head = p.what === "inc" ? "Thực thu " + money(r.inc) : p.what === "net" ? "Thực chi " + money(r.net) + (r.refund ? " = " + QG.fmt(r.spent) + " − " + QG.fmt(r.refund) : "") : "Chênh lệch " + money(r.diff) + " = thu " + QG.fmt(r.inc) + " − chi ròng " + QG.fmt(r.net);
    if (p.what !== "inc" && r.netEst) head += " (đã xác nhận " + QG.fmt(r.netConf) + " + ước tính " + QG.fmt(r.netEst) + ")";
    h = '<div class="card"><b style="font-size:17px">' + esc(head) + '</b><div class="tiny muted" style="margin-top:4px">Tính theo ngày thực trả / thực nhận' + (hb ? " · đang ẩn mua sắm lớn" : "") + ". Chênh lệch không phải số dư ví.</div></div>" + h;
    return layer(p.what === "inc" ? "Thực thu" : p.what === "net" ? "Thực chi" : "Chênh lệch thu–chi", perLabel(per), h);
  };
  /* ---- ghi thu ---- */
  A.newInc = function (d) {
    d = d || {}; if (d["tpl-id"]) d.tplId = d["tpl-id"];
    var t = QG.ymd(new Date()), f = { kind: (d && d.kind) || "income", amt: 0, date: t, g: "luong", src: "", note: "", files: [], ref: (d && d.ref) || "", tpl: false, tplId: (d && d.tplId) || "", buyAct: "" };
    if (d && d.tplId) { var tp = QG.byId(D.incTpl, d.tplId); if (tp) { f.g = tp.g; f.amt = tp.amt; f.src = tp.src || ""; f.note = ""; } }
    if (f.ref) f.kind = "refund";
    if (d.date && d.date <= t) f.date = d.date;                         // mở từ Lịch: đúng ngày đang xem
    push("inc", { f: f });
  };
  A.editInc = function (d) {
    var x = QG.byId(D.incs, d.v); if (!x) return;
    push("inc", { id: x.id, f: { kind: x.kind, amt: x.amt, date: x.date, g: x.g || "luong", src: x.src || "", note: x.note || "", files: (x.files || []).slice(), ref: x.ref || "", tpl: false, tplId: x.tpl || "", buyAct: x.buyAct || "" } });
  };
  PAGES.inc = function (p) {
    var f = p.f, today = QG.ymd(new Date()), h = "";
    if (p.heard) h += heardBox(p, true);
    h += '<div class="seg">' + [["income", "Thu nhập"], ["refund", "Hoàn tiền"], ["other", "Không tính thu"]].map(function (x) {
      var on = x[0] === "other" ? (f.kind === "transfer" || f.kind === "loan") : f.kind === x[0];
      return '<button class="' + (on ? "on" : "") + '" data-a="incKind" data-v="' + x[0] + '">' + x[1] + "</button>";
    }).join("") + "</div>";
    h += '<div class="money"><label class="lab" for="amt">' + (f.kind === "refund" ? "Số tiền được hoàn" : "Số tiền thực nhận") + '</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    var dateH = '<div class="f"><label class="lab" for="idate">Ngày thực nhận</label><input class="in" type="date" id="idate" data-f="date" data-r="1" max="' + today + '" value="' + esc(f.date) + '"></div>' +
      (f.date > today ? '<div class="mhint bad">Ngày ' + QG.dmy(f.date) + " chưa tới – chỉ ghi khoản đã nhận.</div>" : "");
    if (f.kind !== "income") h += dateH;                       // thu nhập: Số tiền → Nhóm → Ngày
    if (f.kind === "income") {
      h += '<div class="f"><div class="lab">Nhóm</div><div class="chips">' + INC_G.map(function (g) {
        return '<button class="chip' + (f.g === g[0] ? " sel" : "") + '" data-a="fset" data-k="g" data-v="' + g[0] + '"><span class="dot" style="' + QH.s(g[3]) + '">' + ico(g[2]) + "</span>" + g[1] + "</button>";
      }).join("") + "</div></div>";
      h += dateH;
    } else if (f.kind === "refund") {
      var e = QG.byId(D.exps, f.ref);
      h += '<div class="f"><div class="lab">Hoàn cho khoản chi</div>' + (e ? '<div class="list">' + expItem(e, true).replace('data-a="editExp"', 'data-a="pickRefExp"') + "</div>" : '<button class="dashed" data-a="pickRefExp">Chọn khoản chi gốc…</button>') + "</div>";
      if (e) {
        var done = refundDone(e, p.id);
        if (f.date && f.date < e.date) h += '<div class="mhint bad">Ngày hoàn ' + QG.dmy(f.date) + " trước ngày chi " + QG.dmy(e.date) + " – chưa thể hoàn khoản chưa trả.</div>";
        if (f.amt && f.amt + done > +e.amt) h += '<div class="mhint warnh">Tổng hoàn ' + QG.fmt(f.amt + done) + " đ vượt khoản chi gốc " + QG.fmt(e.amt) + " đ" + (done ? " (đã hoàn trước " + QG.fmt(done) + " đ)" : "") + ". Khi lưu app sẽ hỏi phần vượt " + QG.fmt(f.amt + done - e.amt) + " đ là gì.</div>";
        var bb = e.buy ? QG.byId(D.buys, e.buy) : null;
        if (bb) {
          h += '<div class="f"><div class="lab">Khoản này thuộc hồ sơ mua “' + esc(bb.name) + '” – sau khi hoàn:</div><div class="list">' + [["continue", "Hợp đồng vẫn tiếp tục", "Số hoàn được trừ khỏi “đã trả”, còn phải trả tăng tương ứng"], ["cancel", "Hủy giao dịch mua", "Hồ sơ chuyển sang Đã hủy, không còn phải trả"]].map(function (x) {
            return '<button class="item" data-a="fset" data-k="buyAct" data-v="' + x[0] + '">' + radio(f.buyAct === x[0]) + '<div class="grow"><div class="t">' + x[1] + '</div><div class="s">' + x[2] + "</div></div></button>";
          }).join("") + "</div></div>";
        }
        h += '<div class="tiny muted">Hoàn tiền làm giảm “Thực chi” của tháng nhận hoàn (' + QG.myLabel(f.date.slice(0, 7)) + "), không tính là thu nhập.</div>";
      }
    } else {
      h += '<div class="chips">' + [["transfer", "Chuyển giữa tài khoản của mình"], ["loan", "Tiền vay"]].map(function (x) {
        return '<button class="chip' + (f.kind === x[0] ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="' + x[0] + '">' + x[1] + "</button>";
      }).join("") + '</div><div class="tiny muted">Khoản này được lưu để đối chiếu nhưng KHÔNG cộng vào Thực thu.</div>';
    }
    // phần ít dùng gom vào Thêm chi tiết (mở sẵn khi đã có nội dung)
    var isum = [f.src ? "Nguồn: " + f.src : "", f.note ? "Ghi chú" : "", (f.files || []).length ? (f.files.length + " ảnh") : ""].filter(Boolean);
    var imore = p.more !== undefined ? p.more : isum.length > 0;
    h += '<button class="pick" data-a="incMore">' + tile("list", "#8E8E93") + '<div class="grow"><div>Thêm chi tiết</div><div class="tiny muted">' + esc(isum.length ? isum.join(" · ") : (f.kind === "income" ? "Nguồn thu, ghi chú, ảnh chứng từ" : "Ghi chú, ảnh chứng từ")) + '</div></div><span class="chev" style="transform:rotate(' + (imore ? "-90" : "90") + 'deg)">' + ico("chev", 18) + "</span></button>";
    if (imore) {
      if (f.kind === "income") h += '<div class="f"><label class="lab" for="isrc">Nguồn thu (không bắt buộc)</label><input class="in" id="isrc" data-f="src" value="' + esc(f.src) + '" placeholder="Công ty, người thuê, khách hàng…"></div>';
      h += '<div class="f"><label class="lab" for="inote">Ghi chú</label><input class="in" id="inote" data-f="note" value="' + esc(f.note) + '"></div>';
      h += '<div class="f"><div class="lab">Chứng từ (không bắt buộc)</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return thumb(x, i, "fileRm"); }).join("") +
        '<button class="thumb" data-a="addFile" data-v="inc" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button></div></div>";
    }
    if (f.kind === "income" && !p.id && !f.tplId) h += '<button class="opt optw" data-a="fset" data-k="tpl" data-v="' + (f.tpl ? "" : "1") + '">' + (f.tpl ? "☑" : "☐") + " Lưu làm mẫu ghi nhanh hằng tháng (ngày " + (+f.date.slice(8)) + ')<div class="tiny muted" style="width:100%">Mỗi tháng app chỉ NHẮC để anh bấm xác nhận đã nhận – không tự ghi.</div></button>';
    var foot = (p.id ? '<button class="btn danger" data-a="delInc" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveInc">Lưu</button>';
    return layer(p.id ? "Sửa khoản thu" : f.kind === "refund" ? "Ghi hoàn tiền" : "Ghi thu", "", h, foot);
  };
  A.refundFor = function (d) { A.newInc({ ref: d.v, kind: "refund" }); };
  A.incKind = function (d) { var f = top().p.f; f.kind = d.v === "other" ? (f.kind === "loan" ? "loan" : "transfer") : d.v; renderTop(false); };
  A.pickRefExp = function () {
    var f = top().p.f, hs = {}, list = D.exps.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 60);
    var h = '<div class="list">' + list.map(function (e) { hs[e.id] = function () { closeSheet(); f.ref = e.id; f.buyAct = ""; renderTop(false); }; return expItem(e, true).replace('data-a="editExp" data-v="' + e.id + '"', 'data-a="sheetFn" data-v="' + e.id + '"'); }).join("") + "</div>";
    sheet("Hoàn cho khoản chi nào?", h, hs);
  };
  A.saveInc = function () {
    var p = top().p, f = p.f;
    if (p.saving) return;
    var me = moneyErr(f); if (me) return toast(me.msg);
    if (!(f.amt > 0)) return toast("Anh nhập số tiền");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "")) return toast("Anh chọn ngày nhận");
    if (f.date > QG.ymd(new Date())) return toast("Ngày nhận chưa tới – chỉ ghi khoản đã nhận");
    if (f.kind === "refund" && !QG.byId(D.exps, f.ref)) return toast("Anh chọn khoản chi được hoàn");
    var re = f.kind === "refund" ? QG.byId(D.exps, f.ref) : null, extra = 0;
    if (re) {
      if (f.date < re.date) return toast("Ngày hoàn " + QG.dmy(f.date) + " trước ngày chi " + QG.dmy(re.date) + " – anh kiểm tra lại");
      if (re.buy && QG.byId(D.buys, re.buy) && !f.buyAct) return toast("Anh chọn: hợp đồng vẫn tiếp tục hay hủy giao dịch mua");
      var done0 = refundDone(re, p.id);
      extra = Math.max(0, Math.round(f.amt) + done0 - +re.amt);
      if (extra && p.overAs !== extra + "|income" && p.overAs !== extra + "|transfer") return overPrompt(p, re, done0, extra);
    }
    var before = lastGood;
    var x = p.id ? QG.byId(D.incs, p.id) : null;
    if (!x) { x = { id: QG.uid("i"), ts: Date.now() }; D.incs.push(x); }
    x.kind = f.kind; x.amt = Math.round(f.amt); x.date = f.date; x.note = f.note || ""; x.files = f.files || [];
    if (f.kind === "income") { x.g = f.g; x.src = f.src || ""; } else { delete x.g; delete x.src; }
    if (f.kind === "refund") x.ref = f.ref; else delete x.ref;
    if (re && extra) {
      // phần hoàn vượt tổng đã trả: tách thành khoản riêng theo loại anh chọn, khoản hoàn chỉ giữ phần trong giới hạn
      x.amt = Math.round(f.amt) - extra;
      var kind2 = p.overAs.split("|")[1], ex = { id: QG.uid("i"), ts: Date.now(), kind: kind2, amt: extra, date: f.date, note: "Phần nhận vượt khoản chi gốc: " + expTitle(re), files: [], overOf: re.id };
      if (kind2 === "income") { ex.g = "dotxuat"; ex.src = ""; }
      D.incs.push(ex);
      if (!(x.amt > 0)) D.incs = D.incs.filter(function (y) { return y !== x; });
    }
    if (re && re.buy) {
      var bb = QG.byId(D.buys, re.buy);
      x.buyAct = f.buyAct;
      if (bb) {
        if (f.buyAct === "cancel") bb.cancel = { date: f.date, inc: x.id };
        else if (bb.cancel && bb.cancel.inc === x.id) delete bb.cancel;
      }
    } else delete x.buyAct;
    if (f.tplId) x.tpl = f.tplId;
    if (f.tpl && f.kind === "income" && !p.id) {
      var tp = { id: QG.uid("it"), g: f.g, amt: x.amt, day: +f.date.slice(8), src: f.src || "", name: incG(f.g)[1] + (f.src ? " · " + f.src : "") };
      D.incTpl.push(tp); x.tpl = tp.id;
    }
    if (p.moveFrom && p.moveFrom.t === "exp") D.exps = D.exps.filter(function (e) { return e.id !== p.moveFrom.id; });     // chuyển chi → thu: thay thế, không nhân đôi
    p.saving = true;
    if (!save()) { p.saving = false; return; }
    purgeFiles(p.removed);
    pop();
    var after = lastGood, id = x.id;
    snack((p.id ? "Đã lưu " : "Đã ghi ") + "+" + QG.fmt(x.amt) + "đ · " + incTitle(x) + (x.kind === "transfer" || x.kind === "loan" ? " (không tính thu nhập)" : x.kind === "refund" ? " · giảm chi ròng " + QG.myLabel(x.date.slice(0, 7)) : ""),
      [["Xem", function () { A.editInc({ v: id }); }]].concat(p.id ? [] : [["Hoàn tác", function () { undoTo(before, after, (x.files || []).map(function (y) { return y.file; }), "Đã hoàn tác khoản thu"); }]]));
    if (re && re.buy && f.buyAct === "cancel") buyCancelRems(QG.byId(D.buys, re.buy));
  };
  /** Hủy mua: hỏi trước khi dừng các lịch trả giá mua/cọc; lịch phí xét riêng; giữ lịch sử (không xóa) */
  function buyCancelRems(b) {
    if (!b) return;
    var rs = D.rems.filter(function (r) { return r.buy === b.id && !r.off; });
    var main = rs.filter(function (r) { return r.buyPart !== "fee"; }), fee = rs.filter(function (r) { return r.buyPart === "fee"; });
    if (!rs.length) return;
    var h = '<div class="small" style="line-height:1.5">Hồ sơ “' + esc(b.name) + "” đã hủy mua. Các lịch nhắc còn chạy:</div><div class=\"list\">" +
      rs.map(function (r) { return '<div class="item">' + remTile(r) + '<div class="grow"><div class="t">' + esc(r.title) + '</div><div class="s">' + (r.buyPart === "fee" ? "Phí – có thể vẫn phải trả" : "Trả giá mua / cọc") + " · kỳ " + QG.dmy(r.due) + "</div></div></div>"; }).join("") + "</div>" +
      '<div class="list">' + (main.length ? '<button class="item" data-a="sheetFn" data-v="main"><div class="grow"><div class="t">Dừng ' + main.length + ' lịch trả giá mua / cọc</div><div class="s">' + (fee.length ? "Giữ " + fee.length + " lịch phí – phí vẫn phải trả" : "Lịch sử vẫn giữ nguyên") + "</div></div></button>" : "") +
      (fee.length ? '<button class="item" data-a="sheetFn" data-v="all"><div class="grow"><div class="t">Dừng tất cả ' + rs.length + ' lịch (kể cả phí)</div><div class="s">Khi phí cũng không phải trả nữa</div></div></button>' : "") +
      '<button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Giữ nguyên các lịch</div></div></button></div>';
    var stop = function (list) {
      list.forEach(function (r) { r.off = true; r.closed = "off"; r.offAt = QG.ymd(new Date()); r.offWhy = "Hủy mua " + b.name; });
      if (!save()) return; closeSheet(); refresh(); toast("Đã dừng " + list.length + " lịch nhắc · lịch sử giữ nguyên");
    };
    sheet("Dừng lịch nhắc liên quan?", h, { main: function () { stop(main); }, all: function () { stop(rs); }, keep: function () { closeSheet(); } });
  }
  /** Hoàn vượt tổng đã trả: buộc xác nhận và phân loại phần vượt riêng */
  function overPrompt(p, e, done, extra) {
    var f = p.f, ok = Math.max(0, Math.round(f.amt) - extra);
    var h = '<div class="small" style="line-height:1.5">Khoản chi gốc “' + esc(expTitle(e)) + "” là " + QG.fmt(e.amt) + " đ" + (done ? ", đã hoàn trước " + QG.fmt(done) + " đ" : "") + ". Anh nhập hoàn " + QG.fmt(f.amt) + " đ, vượt <b>" + QG.fmt(extra) + " đ</b>.</div>" +
      '<div class="small muted">App ghi ' + (ok ? QG.fmt(ok) + " đ là hoàn tiền, " : "") + "phần vượt " + QG.fmt(extra) + " đ là:</div>" +
      '<div class="list"><button class="item" data-a="sheetFn" data-v="income"><div class="grow"><div class="t">Thu đột xuất</div><div class="s">Bồi thường, lãi, tiền thêm… – tính vào Thực thu</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="transfer"><div class="grow"><div class="t">Không tính thu</div><div class="s">Tiền của mình / trả hộ – chỉ lưu để đối chiếu</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="fix"><div class="grow"><div class="t">Sửa lại số tiền</div></div></button></div>';
    sheet("Số hoàn vượt khoản chi gốc", h, {
      income: function () { closeSheet(); p.overAs = extra + "|income"; A.saveInc(); },
      transfer: function () { closeSheet(); p.overAs = extra + "|transfer"; A.saveInc(); },
      fix: function () { closeSheet(); var i = document.querySelector('.layer [data-money="amt"]'); if (i) i.focus(); }
    });
  }
  A.delInc = function () {
    var id = top().p.id;
    confirmBox("Xóa khoản thu này?", "Xóa", function () {
      var x = QG.byId(D.incs, id); var files = x ? (x.files || []).map(function (y) { return y.file; }) : [];
      (D.buys || []).forEach(function (b) { if (b.cancel && b.cancel.inc === id) delete b.cancel; });
      D.incs = D.incs.filter(function (y) { return y.id !== id; });
      if (!save()) return; purgeFiles(files); closeSheet(); pop(); toast("Đã xóa khoản thu");
    }, true);
  };
  /** Mẫu lương/thu định kỳ đến ngày nhưng tháng này chưa ghi → nhắc để xác nhận (không tự tạo) */
  /** Ngày nhắc của mẫu trong tháng m: tháng ngắn hơn thì nhắc ngày cuối tháng, mẫu vẫn giữ ngày gốc (31) cho kỳ sau */
  function tplDay(t, m) { var dim = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(); return Math.min(+t.day || 1, dim); }
  function pendingTpl(m) {
    var td = QG.ymd(new Date());
    if (m !== td.slice(0, 7)) return [];
    return (D.incTpl || []).filter(function (t) {
      if (+td.slice(8) < tplDay(t, m)) return false;
      return !(D.incs || []).some(function (x) { return x.tpl === t.id && x.date.slice(0, 7) === m; });
    });
  }
  function tplBar(m) {
    return pendingTpl(m).map(function (t) {
      return '<div class="tripbar" style="box-shadow:inset 0 0 0 1.5px #34C75955">' + tile(incG(t.g)[2], incG(t.g)[3]) + '<div class="grow"><div class="t">' + esc(t.name) + " tháng " + (+m.slice(5)) + '?</div><div class="s">Mẫu ' + QG.fmt(t.amt) + "đ · " + (tplDay(t, m) < t.day ? "ngày " + tplDay(t, m) + " (cuối tháng, mẫu ngày " + t.day + ")" : "ngày " + t.day) + ' – chưa ghi nhận</div></div><button class="btn sm" data-a="newInc" data-tpl-id="' + t.id + '">Ghi đã nhận</button><button class="round" data-a="tplMenu" data-v="' + t.id + '" aria-label="Tùy chọn mẫu">' + ico("dots", 18) + "</button></div>";
    }).join("");
  }
  A.tplMenu = function (d) {
    var t = QG.byId(D.incTpl, d.v); if (!t) return;
    sheet(t.name, '<div class="small muted">Mẫu ghi nhanh: ' + QG.fmt(t.amt) + "đ, nhắc từ ngày " + t.day + ' hằng tháng' + (t.day > 28 ? " (tháng ngắn hơn thì nhắc ngày cuối tháng)" : "") + '. App chỉ nhắc để anh xác nhận, không tự ghi.</div><div class="grid2"><button class="btn ghost" data-a="sheetFn" data-v="edit">Sửa mẫu</button><button class="btn danger" data-a="sheetFn" data-v="del">Xóa mẫu</button></div>', {
      edit: function () { closeSheet(); push("tplForm", { id: t.id, f: { amt: +t.amt, day: +t.day, name: t.name } }); },
      del: function () { D.incTpl = D.incTpl.filter(function (x) { return x.id !== t.id; }); if (!save()) return; closeSheet(); renderTab(); toast("Đã xóa mẫu (các khoản đã ghi vẫn giữ)"); }
    });
  };
  PAGES.tplForm = function (p) {
    var f = p.f, h = "";
    h += '<div class="f"><label class="lab" for="tname">Tên mẫu</label><input class="in" id="tname" data-f="name" value="' + esc(f.name) + '"></div>';
    h += '<div class="money"><label class="lab" for="tamt">Số tiền mẫu</label><div class="row"><input id="tamt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div></div>';
    h += '<div class="f"><label class="lab" for="tday">Ngày nhận hằng tháng (1–31)</label><input class="in" id="tday" type="number" min="1" max="31" data-f="day" data-num="1" data-r="1" value="' + esc(f.day) + '"></div>';
    if (+f.day > 28) h += '<div class="tiny muted">Tháng không có ngày ' + f.day + " thì app nhắc vào ngày cuối tháng; các tháng sau vẫn nhắc ngày " + f.day + ".</div>";
    h += '<div class="tiny muted">Đổi mẫu không thay đổi các khoản đã ghi. Mỗi tháng app chỉ nhắc, anh bấm xác nhận mới ghi.</div>';
    return layer("Sửa mẫu ghi nhanh", "", h, '<button class="btn ghost" data-a="back">Hủy</button><button class="btn grow" data-a="saveTpl">Lưu</button>');
  };
  A.saveTpl = function () {
    var p = top().p, f = p.f, t = QG.byId(D.incTpl, p.id); if (!t) return pop();
    var me = moneyErr(f); if (me) return toast(me.msg);
    var day = Math.round(+f.day);
    if (!(f.amt > 0)) return toast("Anh nhập số tiền mẫu");
    if (!(day >= 1 && day <= 31)) return toast("Ngày nhận phải từ 1 đến 31");
    t.amt = Math.round(f.amt); t.day = day; t.name = String(f.name || "").trim() || t.name;
    if (!save()) return; pop(); toast("Đã lưu mẫu · nhắc ngày " + day + " hằng tháng");
  };
  /* ---- Sổ Thu–Chi: lọc Tất cả / Thu / Chi, tháng / năm, tìm kiếm ---- */
  function bookBody() {
    var hasInc = (D.incs || []).length > 0 || (D.incTpl || []).length > 0;
    var fl = S.flow || (hasInc ? "all" : "chi");
    var yr = S.per === "y", per = yr ? S.month.slice(0, 4) : S.month;
    // thanh công cụ: [Tất cả | Thu | Chi]  ·  Tháng/Năm · Lịch · Tìm  – một hàng; màn hẹp / chữ lớn thì nhóm nút xuống hàng riêng, canh phải
    var h = '<div class="tbwrap"><div class="tbar"><div class="seg tflow">' + [["all", "Tất cả"], ["thu", "Thu"], ["chi", "Chi"]].map(function (x) {
      return '<button class="' + (fl === x[0] ? "on" : "") + '" data-a="flowF" data-v="' + x[0] + '">' + x[1] + "</button>";
    }).join("") + '</div><div class="ttools"><button class="tbtn' + (yr ? " on" : "") + '" data-a="perT" aria-label="Đổi xem theo tháng hoặc năm">' + (yr ? "Năm" : "Tháng") + '</button><button class="tbtn" data-a="calOpen" aria-label="Lịch thu chi">' + ico("calendar", 18) + '<span>Lịch</span></button><button class="tbtn ic' + (S.qOn ? " on" : "") + '" data-a="qT" aria-label="Tìm kiếm">' + ico("search", 20) + "</button></div></div></div>";
    if (S.qOn) h += '<input class="in" id="bq" data-q="1" value="' + esc(S.q || "") + '" placeholder="Tìm: tên loại, ghi chú, nguồn thu, số tiền…" autocomplete="off">';
    var q = S.qOn ? QG.norm(S.q || "").trim() : "", X = expFilter();
    if (window.QLUI && !q && !X.fn) h += QLUI.entry();                   // lối vào Sổ vay & cho vay
    h += filterBar(X.f, X.sc, X.ea);
    if (X.fn && fl === "thu") h += '<div class="mhint warnh">Bộ lọc nhóm chi / tài sản / chuyến chỉ dành cho khoản chi – đang xem Thu nên không áp. <button class="link" data-a="eFiltClr">Bỏ lọc</button></div>';
    if (X.fn && fl === "all") h += '<div class="mhint warnh">Đang lọc khoản chi – khoản thu không có nhóm chi / tài sản nên đang ẩn. <button class="link" data-a="eFiltClr">Bỏ lọc</button></div>';
    if (fl === "chi" && !yr) return h + tplBar(per) + expsBody(q) + (window.QLUI && !q && !X.fn ? QLUI.chiHint(per) : "");
    if (fl !== "chi" && !q && !X.fn) h += tplBar(per) + flowCard(per);
    var match = function (txt) { return !q || QG.norm(txt).indexOf(q) >= 0; };
    var rows = [];
    if (fl !== "thu") D.exps.forEach(function (e) {
      if (!inPer(e.date, per) || hiddenByBig(e) || (X.fn && !X.fn(e))) return;
      if (match(expText(e))) rows.push({ d: e.date, ts: e.ts || 0, h: expItem(e, false), v: -e.amt, k: "chi" });
    });
    if (fl === "thu" || (fl === "all" && !X.fn)) (D.incs || []).forEach(function (x) {
      if (!inPer(x.date, per) || hiddenByBig(x, true)) return;
      if (match([incTitle(x), x.note, x.src, String(x.amt), QG.fmt(x.amt)].join(" "))) rows.push({ d: x.date, ts: x.ts || 0, h: incItem(x, false), v: x.kind === "income" ? x.amt : 0, k: "thu" });
    });
    if (window.QLUI && !X.fn) QLUI.bookRows(per, fl, match).forEach(function (r) { rows.push(r); });   // 1 lần nhận/trả = 1 dòng, nhãn Vay/cho vay
    rows.sort(function (a, b) { return a.d < b.d ? 1 : a.d > b.d ? -1 : b.ts - a.ts; });
    if (q || (X.fn && fl !== "thu")) {
      var sc0 = 0, si = 0; rows.forEach(function (r) { if (r.k === "chi") sc0 -= r.v; else si += r.v; });
      h += '<div class="tiny muted" style="padding:0 4px;line-height:1.5">' + rows.length + " kết quả trong " + perLabel(per) + " · <b>Tổng theo kết quả" + (q && X.fn ? " tìm + lọc" : q ? " tìm" : " lọc") + "</b>: " + (fl !== "thu" ? "đã trả " + money(sc0) : "") + (fl !== "chi" && !(fl === "all" && X.fn) ? (fl !== "thu" ? " · " : "") + "thu " + money(si) : "") + "</div>";
    }
    if (S.hideBig) h += '<div class="tiny muted" style="padding:0 4px">Đang ẩn mua sắm lớn và khoản hoàn của chúng – <button class="link" data-a="hideBig">Hiện lại</button></div>';
    if (!rows.length) return h + '<div class="empty">' + (q ? "Không tìm thấy khoản nào." : "Chưa có khoản nào trong " + perLabel(per) + ".") + "</div>";
    var key = "", gk = function (d) { return yr ? d.slice(0, 7) : d; };
    rows.forEach(function (r) {
      if (gk(r.d) !== key) {
        if (key) h += "</div>";
        key = gk(r.d);
        h += '<div class="cap">' + (yr ? "Tháng " + (+key.slice(5)) + "/" + key.slice(0, 4) : WD[QG.parseD(key).getDay()] + ", " + QG.dm(key)) + '</div><div class="list">';
      }
      h += r.h;
    });
    return h + "</div>";
  }
  A.flowF = function (d) { S.flow = d.v; S.sel = null; renderTab(); };
  A.perT = function () { S.per = S.per === "y" ? "m" : "y"; S.sel = null; renderTab(); };
  A.qT = function () { S.qOn = !S.qOn; if (!S.qOn) S.q = ""; renderTab(); if (S.qOn) setTimeout(function () { var i = $("#bq"); if (i) i.focus(); }, 50); };

  /* =============================== MUA SẮM LỚN (nối vào Tài sản) =============================== */
  var BUY_KIND = { house: ["Nhà / đất", "house", "#34C759", "Mua nhà, đất"], vehicle: ["Xe", "car", "#FF9500", "Mua xe"], device: ["Thiết bị", "device", "#007AFF", "Mua thiết bị"],
    furniture: ["Nội thất", "box", "#A2845E", "Nội thất"], other: ["Khác", "bag", "#8E8E93", "Mua sắm lớn khác"] };
  var BUY_PART = { deposit: "Cọc (trừ vào giá mua)", price: "Thanh toán giá mua", fee: "Phí kèm theo (sang tên, trước bạ…)" };
  function buyCat(kind, part) {
    var nm = part === "fee" ? "Phí sang tên, trước bạ" : (BUY_KIND[kind] || BUY_KIND.other)[3];
    var c = D.cats.filter(function (x) { return x.g === "lon" && x.name === nm; })[0];
    return c ? c.id : (D.cats.filter(function (x) { return x.g === "lon"; })[0] || D.cats[0]).id;
  }
  function buyPays(b) { return D.exps.filter(function (e) { return e.buy === b.id; }).sort(function (a, c) { return a.date < c.date ? -1 : 1; }); }
  /** Giá mua · Đã trả vào giá mua · Còn phải trả theo giá mua · Phí đã trả */
  function buySum(b) {
    var r = { paid: 0, fee: 0, n: 0, refund: 0, fut: 0 };
    buyPays(b).forEach(function (e) {
      if (QG.isFuture(e)) { r.fut++; return; }
      var rf = 0; refundsOf(e).forEach(function (x) { if (x.date <= QG.ymd(new Date())) rf += Math.min(+x.amt, +e.amt); });
      rf = Math.min(rf, +e.amt); r.refund += rf; r.n++;
      if (e.buyPart === "fee") r.fee += +e.amt - rf; else r.paid += +e.amt - rf;          // tiền đã được hoàn trả lại không còn là "đã trả"
    });
    r.left = Math.max(0, (+b.price || 0) - r.paid); r.over = Math.max(0, r.paid - (+b.price || 0));
    r.cancel = b.cancel && b.cancel.date ? b.cancel : null;
    return r;
  }
  function buyTile(b, big) { var k = BUY_KIND[b.kind] || BUY_KIND.other; return tile(k[1], k[2], big); }
  function buyOfAsset(a) { return (D.buys || []).filter(function (b) { return b.asset === a.id; })[0]; }
  function buyStatus(b) {
    var s = buySum(b);
    if (s.cancel) return "Đã hủy mua" + (s.refund ? " · đã hoàn " + money(s.refund) : "");
    if (!s.n) return "Chưa theo dõi thanh toán";
    if (s.over) return "Trả vượt giá chốt " + money(s.over);
    return s.left ? "Còn phải trả " + money(s.left) : "Đã trả đủ giá mua";
  }
  function buyRow(b) {
    var s = buySum(b);
    return '<button class="item" data-a="openBuy" data-v="' + b.id + '">' + buyTile(b) + '<div class="grow"><div class="t ell">' + esc(b.name) + '</div><div class="s ell">' + esc((BUY_KIND[b.kind] || BUY_KIND.other)[0] + " · giá " + QG.fmtShort(+b.price || 0) + " · " + buyStatus(b)) + "</div></div>" +
      '<span class="chev">' + ico("chev", 18) + "</span></button>";
  }
  A.openBuy = function (d) { push("buy", { id: d.v }); };
  A.newBuy = function (d) {
    d = d || {};
    var a = d.asset ? QG.byId(D.assets, d.asset) : null, t = QG.ymd(new Date());
    var kind = a ? (a.type === "member" ? "other" : a.type) : "vehicle";
    // dùng giá / ngày / nơi mua đã nhập ở Thiết bị – không bắt nhập lại, không tự tạo khoản chi cũ
    push("buyForm", { f: { name: a ? a.name : "", kind: kind, price: a && +a.price ? +a.price : 0, date: a && a.buyDate ? a.buyDate : t, seller: a && a.store ? a.store : "", files: [], asset: a ? a.id : "", note: "",
      mode: "record", payAmt: 0, payDate: t > (a && a.buyDate || t) ? t : t, payPart: "deposit" } });
  };
  A.editBuy = function (d) {
    var b = QG.byId(D.buys, d.v || top().p.id); if (!b) return;
    push("buyForm", { id: b.id, f: { name: b.name, kind: b.kind, price: +b.price || 0, date: b.date, seller: b.seller || "", files: (b.files || []).slice(), asset: b.asset || "", note: b.note || "", mode: "record" } });
  };
  PAGES.buyForm = function (p) {
    var f = p.f, h = "", today = QG.ymd(new Date());
    h += '<div class="f"><label class="lab" for="bname">Tên món mua</label><input class="in" id="bname" data-f="name" value="' + esc(f.name) + '" placeholder="Ví dụ: Pajero Sport 2020, Căn hộ Q7, Tủ lạnh Samsung"></div>';
    h += '<div class="f"><div class="lab">Nhóm</div><div class="chips">' + Object.keys(BUY_KIND).map(function (k) {
      var x = BUY_KIND[k]; return '<button class="chip' + (f.kind === k ? " sel" : "") + '" data-a="fset" data-k="kind" data-v="' + k + '"><span class="dot" style="' + QH.s(x[2]) + '">' + ico(x[1]) + "</span>" + x[0] + "</button>";
    }).join("") + "</div></div>";
    h += '<div class="grid2"><div class="f"><label class="lab" for="bprice">Giá mua đã chốt</label><input class="in" id="bprice" inputmode="numeric" data-money="price" value="' + (f.price ? QG.fmt(f.price) : "") + '" placeholder="800tr"></div>' +
      '<div class="f"><label class="lab" for="bdate">Ngày mua</label><input class="in" type="date" id="bdate" data-f="date" data-r="1" value="' + esc(f.date) + '"></div></div>';
    h += '<div class="f"><label class="lab" for="bsel">Nơi bán (không bắt buộc)</label><input class="in" id="bsel" data-f="seller" value="' + esc(f.seller) + '"></div>';
    // gắn tài sản
    var types = f.kind === "furniture" || f.kind === "other" ? ["house", "vehicle", "device"] : [f.kind];
    var as = D.assets.filter(function (a) { return types.indexOf(a.type) >= 0; });
    h += '<div class="f"><div class="lab">Gắn với tài sản</div><div class="chips"><button class="chip' + (!f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="">Món mua độc lập</button>' +
      as.map(function (a) { return '<button class="chip' + (f.asset === a.id ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="' + a.id + '">' + esc(a.name) + "</button>"; }).join("") +
      (f.kind !== "furniture" && f.kind !== "other" ? '<button class="chip add" data-a="fset" data-k="asset" data-v="__new">+ Tạo ' + esc(QG.TYPES[f.kind] ? QG.TYPES[f.kind].name.toLowerCase() : "tài sản") + " mới</button>" : "") + "</div></div>";
    if (f.asset === "__new") h += '<div class="tiny muted">Lưu xong app tạo ' + esc(QG.TYPES[f.kind].name.toLowerCase()) + " “" + esc(f.name || "…") + "” với giá và ngày mua này.</div>";
    if (!p.id) {
      // 2 lối rõ ràng: chỉ lưu giá mua · theo dõi cọc và các đợt trả (trong đó: đã trả đủ / mới trả một phần)
      var trk = f.mode !== "record";
      h += '<div class="f"><div class="lab">Thanh toán</div><div class="list" id="buyPath">' + [["record", "Chỉ lưu giá mua", "Không ghi khoản chi – hồ sơ hiện “Chưa theo dõi thanh toán”, đổi sau được"], [trk ? f.mode : "part", "Theo dõi cọc & các đợt trả", "Mỗi lần trả là 1 khoản chi thật ở Thu–Chi, gắn vào hồ sơ này"]].map(function (x, i) {
        return '<button class="item" data-a="fset" data-k="mode" data-v="' + x[0] + '">' + radio(i ? trk : !trk) + '<div class="grow"><div class="t">' + x[1] + '</div><div class="s">' + x[2] + "</div></div></button>";
      }).join("") + "</div>" +
        (trk ? '<div class="lab" style="margin-top:8px">Đã trả tới đâu</div><div class="list">' + [["part", "Mới trả một phần", "Ghi lần trả đầu (cọc / đợt 1 / phí)"], ["full", "Đã trả toàn bộ", "Ghi 1 khoản chi bằng giá mua"]].map(function (x) {
          return '<button class="item" data-a="fset" data-k="mode" data-v="' + x[0] + '">' + radio(f.mode === x[0]) + '<div class="grow"><div class="t">' + x[1] + '</div><div class="s">' + x[2] + "</div></div></button>";
        }).join("") + "</div>" : "") + "</div>";
      if (f.mode === "part") {
        h += '<div class="f"><div class="lab">Loại</div><div class="chips">' + Object.keys(BUY_PART).map(function (k) { return '<button class="chip' + (f.payPart === k ? " sel" : "") + '" data-a="fset" data-k="payPart" data-v="' + k + '">' + BUY_PART[k] + "</button>"; }).join("") + "</div></div>";
        h += '<div class="grid2"><div class="f"><label class="lab" for="bpay">Số đã trả lần này</label><input class="in" id="bpay" inputmode="numeric" data-money="payAmt" value="' + (f.payAmt ? QG.fmt(f.payAmt) : "") + '"></div>';
      } else if (f.mode === "full") h += '<div class="grid2"><div class="f"><div class="lab">Số tiền</div><div class="in" style="display:flex;align-items:center">' + (f.price ? QG.fmt(f.price) + " đ" : "= giá mua") + "</div></div>";
      if (f.mode !== "record") h += '<div class="f"><label class="lab" for="bpd">Ngày thực trả</label><input class="in" type="date" id="bpd" data-f="payDate" data-r="1" max="' + today + '" value="' + esc(f.payDate) + '"></div></div>';
    }
    h += '<div class="f"><div class="lab">Chứng từ (không bắt buộc)</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return thumb(x, i, "fileRm"); }).join("") + '<button class="thumb" data-a="addFile" data-v="buy" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button></div></div>";
    var foot = (p.id ? '<button class="btn danger" data-a="delBuy" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveBuy">Lưu</button>';
    return layer(p.id ? "Sửa hồ sơ mua" : "Mua sắm lớn", "", h, foot);
  };
  A.saveBuy = function () {
    var p = top().p, f = p.f, today = QG.ymd(new Date());
    if (p.saving) return;
    var me = moneyErr(f); if (me) return toast(me.msg);
    if (!f.name.trim()) return toast("Anh đặt tên món mua");
    if (!(f.price > 0)) return toast("Anh nhập giá mua đã chốt");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "")) return toast("Anh chọn ngày mua");
    if (!p.id && f.mode !== "record") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.payDate || "") || f.payDate > today) return toast("Ngày thực trả phải là hôm nay hoặc trước đó");
      if (f.mode === "part" && !(f.payAmt > 0)) return toast("Anh nhập số đã trả lần này");
    }
    var before = lastGood;
    var b = p.id ? QG.byId(D.buys, p.id) : null, isNew = !b;
    if (!b) { b = { id: QG.uid("b"), ts: Date.now() }; D.buys.push(b); }
    b.name = f.name.trim(); b.kind = f.kind; b.price = Math.round(f.price); b.date = f.date; b.seller = f.seller || ""; b.files = f.files || []; b.note = f.note || "";
    if (f.asset === "__new") {
      var na = { id: QG.uid("a"), type: f.kind, name: b.name };
      if (f.kind === "vehicle") na.vkind = "car";
      if (f.kind === "device") { na.buyDate = b.date; na.price = b.price; na.store = b.seller; }
      D.assets.push(na); b.asset = na.id;
    } else b.asset = f.asset || "";
    var a = QG.byId(D.assets, b.asset);
    if (a && a.type === "device") { if (!a.price) a.price = b.price; if (!a.buyDate) a.buyDate = b.date; if (!a.store && b.seller) a.store = b.seller; }
    if (isNew && f.mode !== "record") {
      var part = f.mode === "full" ? "price" : f.payPart, amt = f.mode === "full" ? b.price : Math.round(f.payAmt);
      D.exps.push({ id: QG.uid("e"), ts: Date.now(), amt: amt, cat: buyCat(b.kind, part), asset: a && a.type !== "member" ? a.id : "", date: f.payDate, note: BUY_PART[part].split(" (")[0] + " · " + b.name, files: [], buy: b.id, buyPart: part });
    }
    p.saving = true;
    if (!save()) { p.saving = false; if (isNew) { /* save() đã trả dữ liệu về bản cũ */ } return; }
    pop();
    var after = lastGood;
    if (isNew) { push("buy", { id: b.id }); snack("Đã lưu hồ sơ " + b.name + " · " + buyStatus(b), [["Hoàn tác", function () { S.stack = []; renderTop(); undoTo(before, after, [], "Đã hoàn tác hồ sơ mua"); }]]); }
    else toast("Đã lưu");
  };
  A.delBuy = function () {
    var id = top().p.id, b = QG.byId(D.buys, id); if (!b) return;
    var n = buyPays(b).length;
    confirmBox("Xóa hồ sơ “" + b.name + "”?" + (n ? " " + n + " khoản thanh toán vẫn giữ nguyên trong sổ, chỉ gỡ liên kết." : ""), "Xóa hồ sơ", function () {
      D.buys = D.buys.filter(function (x) { return x.id !== id; });
      D.exps.forEach(function (e) { if (e.buy === id) { delete e.buy; delete e.buyPart; } });
      if (!save()) return; closeSheet(); S.stack = []; renderTop(); renderTab(); toast("Đã xóa hồ sơ (giữ các khoản chi)");
    }, true);
  };
  PAGES.buy = function (p) {
    var b = QG.byId(D.buys || [], p.id);
    if (!b) return layer("Không tìm thấy", "", '<div class="empty">Hồ sơ đã bị xóa.</div>');
    var s = buySum(b), k = BUY_KIND[b.kind] || BUY_KIND.other, a = QG.byId(D.assets, b.asset);
    var h = '<div class="row" style="gap:14px">' + buyTile(b, true) + '<div class="grow" style="min-width:0"><div style="font-size:22px;font-weight:700;line-height:1.25">' + esc(b.name) + '</div><div class="small muted">' + esc(k[0] + " · mua " + QG.dmy(b.date) + (b.seller ? " · " + b.seller : "")) + "</div></div></div>";
    if (a) h += '<button class="info row" data-a="openAsset" data-v="' + a.id + '" style="border:0;width:100%;text-align:left">' + ico("link", 16) + "<span>Gắn với " + esc(a.name) + " – mở tài sản</span></button>";
    if (s.cancel) h += '<div class="mhint bad">Đã hủy giao dịch mua ngày ' + QG.dmy(s.cancel.date) + (s.refund ? " · đã được hoàn " + money(s.refund) : "") + ". Không còn phải trả theo giá mua.</div>";
    // Chỉ lưu hồ sơ (chưa có lần trả nào) → "Chưa theo dõi", không báo "còn phải trả" cả giá mua
    var leftTxt = s.cancel ? "Đã hủy" : !s.n ? "Chưa theo dõi" : null;
    h += '<div class="card buy4">' + [["Giá mua", +b.price], ["Đã trả vào giá mua", s.paid], ["Còn phải trả theo giá mua", s.left], ["Phí đã trả", s.fee]].map(function (x, i) {
      var txt = i === 2 && leftTxt ? leftTxt : money(x[1]);
      return '<div><div class="tiny muted">' + x[0] + '</div><div class="bv' + (i === 2 && x[1] && !leftTxt ? " amb" : "") + (i === 2 && leftTxt ? " mut" : "") + '">' + txt + "</div></div>";
    }).join("") + "</div>";
    if (s.refund && !s.cancel) h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Đã trừ ' + money(s.refund) + " được hoàn lại khỏi số đã trả.</div>";
    if (s.fut) h += '<button class="mhint warnh plain" data-a="review" style="text-align:left;width:100%">' + s.fut + " lần trả có ngày chưa tới – chưa tính vào số trên. Bấm để rà soát</button>";
    if (s.over && !s.cancel) h += '<div class="mhint bad">Đã trả vào giá mua nhiều hơn giá chốt ' + money(s.over) + " – anh rà soát lại các lần trả hoặc giá mua.</div>";
    if (!s.n && !s.cancel) h += '<div class="info">Chưa theo dõi thanh toán. Thêm lần trả hoặc gắn khoản chi đã ghi để app tính phần còn phải trả.</div>';
    else h += '<div class="tiny muted" style="padding:0 4px;margin-top:-6px">Phí sang tên / trước bạ không trừ vào giá mua. “Còn phải trả” chỉ tính theo giá đã chốt, không phải dư nợ ngân hàng.</div>';
    h += '<div class="row between" style="padding:0 4px;margin-bottom:-8px"><h2>Các lần thanh toán</h2><button class="link" data-a="buyLink" data-v="' + b.id + '">Gắn khoản đã ghi</button></div>';
    var ps = buyPays(b);
    h += ps.length ? '<div class="list">' + ps.map(function (e) {
      return '<button class="item" data-a="editExp" data-v="' + e.id + '">' + catTile(QG.catOf(D, e.cat)) + '<div class="grow"><div class="t">' + esc(BUY_PART[e.buyPart] ? BUY_PART[e.buyPart].split(" (")[0] : "Thanh toán") + '</div><div class="s">' + QG.dmy(e.date) + (e.note ? " · " + esc(e.note) : "") + '</div></div><div class="amt">' + QG.fmt(e.amt) + "</div></button>";
    }).join("") + "</div>" : '<div class="empty">Chưa có lần thanh toán nào.</div>';
    h += '<button class="dashed" data-a="buyRem" data-v="' + b.id + '">+ Đặt nhắc trả đợt tiếp (hiện ở Cần trả)</button>';
    var foot = '<button class="btn grow" data-a="buyPay" data-v="' + b.id + '">' + ico("plus", 18) + "Thêm lần trả</button>";
    return layer(b.name, "Hồ sơ mua", h, foot, '<button data-a="editBuy" data-v="' + b.id + '">Sửa</button>');
  };
  /** Thêm lần trả = một khoản chi theo ngày thực trả, gắn hồ sơ */
  A.buyPay = function (d) {
    var b = QG.byId(D.buys, d.v); if (!b) return;
    var s = buySum(b), part = s.paid ? "price" : "deposit";
    var f = newExpDraft({ cat: buyCat(b.kind, part), asset: b.asset && QG.byId(D.assets, b.asset) && QG.byId(D.assets, b.asset).type !== "member" ? b.asset : "" });
    f.trip = ""; f.tripAuto = false; f.fxOn = false; f.buy = b.id; f.buyPart = part; f.note = b.name;
    push("exp", { f: f });
  };
  A.buyPart = function (d) { var f = top().p.f; f.buyPart = d.v; var b = QG.byId(D.buys, f.buy); if (b) { f.cat = buyCat(b.kind, d.v); f.g = "lon"; } renderTop(false); };
  /** Gắn khoản chi đã ghi vào hồ sơ – không ghi thêm khoản mới */
  A.buyLink = function (d) {
    var b = QG.byId(D.buys, d.v); if (!b) return;
    var list = D.exps.filter(function (e) { return !e.buy; }).sort(function (a, c) { return a.date < c.date ? 1 : -1; }).slice(0, 80), hs = {};
    if (!list.length) return toast("Không có khoản chi nào chưa gắn hồ sơ");
    var h = '<div class="small muted">Chọn khoản chi đã ghi (ví dụ tiền cọc) để gắn vào “' + esc(b.name) + '”. Tổng chi không đổi.</div><div class="list">' + list.map(function (e) {
      hs[e.id] = function () {
        closeSheet();
        sheet("Khoản này là…", '<div class="list">' + Object.keys(BUY_PART).map(function (k) { return '<button class="item" data-a="sheetFn" data-v="' + k + '"><div class="grow t">' + BUY_PART[k] + "</div></button>"; }).join("") + "</div>",
          (function () { var o = {}; Object.keys(BUY_PART).forEach(function (k) { o[k] = function () {
            var x = QG.byId(D.exps, e.id); if (!x) return; var before = lastGood;
            x.buy = b.id; x.buyPart = k;
            if (!save()) return; closeSheet(); renderTop(false); var after = lastGood;
            snack("Đã gắn " + QG.fmt(x.amt) + "đ vào " + b.name + " (" + BUY_PART[k].split(" (")[0] + ")", [["Hoàn tác", function () { undoTo(before, after, [], "Đã gỡ lại liên kết"); }]]);
          }; }); return o; })());
      };
      SUBCTX = e.buy; var it = expItem(e, true); SUBCTX = "";
      return it.replace('data-a="editExp" data-v="' + e.id + '"', 'data-a="sheetFn" data-v="' + e.id + '"');
    }).join("") + "</div>";
    sheet("Gắn khoản đã ghi", h, hs);
  };
  A.buyRem = function (d) {
    var b = QG.byId(D.buys, d.v); if (!b) return;
    var part = buySum(b).paid ? "price" : "deposit";
    var f = newRemDraft({}); f.title = "Trả tiền " + b.name; f.cat = buyCat(b.kind, part); f.rep = "none"; f.buy = b.id; f.buyPart = part;
    if (b.asset && QG.byId(D.assets, b.asset)) f.asset = b.asset;
    push("rem", { f: f });
  };
  /** Dòng "Thuộc hồ sơ mua" trong form chi */
  function buyRow2(f) {
    if (!f.buy) return "";
    var b = QG.byId(D.buys, f.buy); if (!b) return "";
    return '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="row between"><b>' + ico("bag", 16) + " Hồ sơ mua: " + esc(b.name) + '</b><span class="row" style="gap:12px">' + (top() && top().p.id ? '<button class="link" data-a="openBuy" data-v="' + b.id + '">Xem hồ sơ</button>' : "") + '<button class="link" data-a="fset" data-k="buy" data-v="">Gỡ</button></span></div><div class="chips">' +
      Object.keys(BUY_PART).map(function (k) { return '<button class="chip' + (f.buyPart === k ? " sel" : "") + '" data-a="buyPart" data-v="' + k + '">' + BUY_PART[k].split(" (")[0] + "</button>"; }).join("") + "</div></div>";
  }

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
      var ef = QG.efficiency(D, a.id), od = QG.curOdo(D, a.id), oi = QG.odoIssues(D, a.id);
      if (oi.length) h += '<div class="mhint warnh" role="status">Số km ngày ' + QG.dmy(oi[0].e.date) + " (" + QG.fmt(+oi[0].e.odo) + " km) thấp hơn lần trước (" + QG.fmt(oi[0].prev) + " km ngày " + QG.dmy(oi[0].at) + ") – đã thay đồng hồ hoặc nhập nhầm? Tiêu hao/km dự báo có thể chưa chính xác. App không tự sửa.</div>";
      // 3 thẻ số liệu (kiểu Drivvo): biểu tượng + nhãn + số
      h += '<div class="stats3">' + [["road", "#5856D6", "Đồng hồ", od ? QG.fmt(od) : "—", od ? "km" : ""], ["fuel", "#FF9500", "Tiêu hao TB", ef ? ef.text.split(" ")[0] : "—", ef ? ef.text.split(" ").slice(1).join(" ") : ""],
        ["wallet", "#0A7D5F", "Chi phí T" + (+m.slice(5)), QG.fmtShort(cost), ""]].map(function (x) {
        return '<div class="stat">' + tile(x[0], x[1]) + '<div class="tiny muted">' + x[2] + '</div><div class="sv">' + esc(x[3]) + (x[4] ? ' <small>' + esc(x[4]) + "</small>" : "") + "</div></div>";
      }).join("") + "</div>";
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
    if (a.type !== "member") {
      var bb = buyOfAsset(a);
      h += bb ? '<div class="list">' + buyRow(bb) + "</div>" : '<button class="dashed" data-a="newBuy" data-asset="' + a.id + '">' + ico("bag", 16) + " Hồ sơ mua: giá mua, cọc, các đợt trả</button>";
    }
    h += '<div class="seg">' + tabs.map(function (t) { return '<button class="' + (t[0] === tab ? "on" : "") + '" data-a="aTab" data-v="' + t[0] + '">' + t[1] + "</button>"; }).join("") + "</div>";
    h += ASSET_TABS[tab](a);
    var foot = a.type === "device" ? (a.hotline ? '<button class="btn out grow" data-a="dial" data-v="' + esc(a.hotline) + '">' + ico("phone", 18) + "Gọi bảo hành</button>" : "") + '<button class="btn grow" data-a="newExp" data-asset="' + a.id + '">+ Ghi sửa chữa</button>'
      : '<button class="btn grow" data-a="newExp" data-asset="' + a.id + '">' + ico("plus", 18) + "Ghi chi phí cho " + esc(a.type === "member" ? a.name : QG.TYPES[a.type].name.toLowerCase() + " này") + "</button>";
    return layer(a.name, sub, '<div class="row" style="gap:14px">' + assetTile(a, true) + '<div class="grow"><div style="font-size:22px;font-weight:700">' + esc(a.name) + '</div><div class="small muted">' + esc(sub) + "</div></div></div>" + h, foot, '<button data-a="editAsset" data-v="' + a.id + '">Sửa</button>');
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
        ["Nơi mua", a.store], ["Tổng đài bảo hành", a.hotline], ["Tiền mua", (function () { var bb = buyOfAsset(a); if (bb) return money(+bb.price) + " (hồ sơ mua)"; var s = 0; D.exps.forEach(function (e) { if (e.asset === a.id && isBig(e) && !QG.isFuture(e)) s += +e.amt; }); return s ? money(s) : a.price ? money(+a.price) : ""; })()],
        ["Đã sửa chữa", (function () { var n = 0, s = 0; D.exps.forEach(function (e) { if (e.asset === a.id && !isBig(e) && !QG.isFuture(e)) { n++; s += +e.amt; } }); return n ? n + " lần · " + money(s) : "Chưa có"; })()]];
      if (a.type === "house") kv = [["Địa chỉ", a.address]];
      if (a.type === "member") kv = [["Quan hệ", a.role], ["Năm sinh", a.birth]];
      var h = '<div class="card kv">' + kv.map(function (x) { return '<div><div class="k">' + esc(x[0]) + '</div><div class="v">' + esc(x[1] || "—") + "</div></div>"; }).join("") + "</div>";
      if (a.note) h += '<div class="card small" style="white-space:pre-wrap">' + esc(a.note) + "</div>";
      return h;
    }
  };

  /** Lịch sử dạng dòng thời gian: thẻ tóm tắt mỗi tháng + từng khoản. */
  function timeline(a) {
    var list = D.exps.filter(function (e) { return (e.asset === a.id || (a.type === "house" && QG.ownerOf(D, e) === a.id)) && !(a.type === "device" && isBig(e)); })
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
      h += '<div class="mcard' + (k === cur ? " cur" : "") + '"><div class="tiny muted" style="text-transform:uppercase;letter-spacing:.3px;font-weight:600">Tháng ' + (+k.slice(5)) + "/" + k.slice(0, 4) + '</div><div style="font-weight:700;margin-top:2px">' +
        money(tot) + (notes.length ? " · " + esc(notes.join(" · ")) : "") + '</div><div class="small muted">' + esc(line2.join(" · ")) + "</div></div>";
      es.forEach(function (e) {
        var c = QG.catOf(D, e.cat);
        h += '<button class="ent" data-a="editExp" data-v="' + e.id + '">' + catTile(c) + '<div class="grow"><div style="font-weight:600">' + esc(c.name + (a.type === "house" && e.asset !== a.id ? " · " + QG.assetName(D, e.asset) : "")) +
          '</div><div class="tiny muted">' + esc(expSub(e) || QG.group(c.g).name) + '</div></div><div style="text-align:right"><b>' + QG.fmt(e.amt) + '</b><div class="tiny muted">' + QG.dm(e.date) + "</div></div></button>";
      });
    });
    return h + "</div></div>";
  }

  function remTile(r) {
    if (r.cat) return catTile(QG.catOf(D, r.cat));
    if (r.rep === "km") return tile("wrench", "#5856D6");
    if (/lunar/.test(r.rep)) return tile("moon", "#AF52DE");
    var a = QG.byId(D.assets, r.asset);
    return a ? assetTile(a) : tile("bell", "#FF3B30");
  }
  function remRow(r, grouped) {
    var s = QG.remStatus(D, r);
    var lv = r.off ? "gray" : s.level;
    var showA = r.asset && !grouped && !(top() && top().name === "asset");
    return '<button class="item" data-a="remSheet" data-v="' + r.id + '">' + remTile(r) +
      '<div class="grow"><div class="t">' + esc(r.title) + '</div><div class="s">' + esc((showA ? QG.assetName(D, r.asset) + " · " : "") + (r.off ? remOffText(r) : s.sub)) +
      "</div>" + (r.rep === "km" && !r.off ? '<div class="bar ' + (lv === "green" ? "" : lv) + '" style="margin-top:6px"><i style="width:' + Math.max(0, Math.min(100, Math.round((1 - s.kmLeft / (+r.kmEvery || 1)) * 100))) + '%"></i></div>' : "") +
      "</div>" + (r.off ? badge("gray", isDoneClosed(r) ? "Đã xong" : "Đã tắt") : badge(lv, s.text)) + "</button>";
  }

  /* =============================== TRANG: DANH SÁCH NHẮC VIỆC =============================== */
  /** Hàng việc có nút một chạm: hóa đơn → Đã trả, việc thường → Đã xong */
  function todoRow(u) {
    var r = u.kind === "rem" ? QG.byId(D.rems, u.id) : null;
    if (!r || r.off) return upItem(u);
    var btn = r.cat || +r.amt > 0 ? '<button class="btn sm" data-a="payRem" data-v="' + r.id + '">Ghi khoản trả</button>' : '<button class="btn sm tint" data-a="remDoneBtn" data-v="' + r.id + '">Đã xong</button>';
    return '<div class="item pay"><button class="grow plain" data-a="openUp" data-k="' + u.kind + '" data-v="' + esc(u.id) + '">' + upTile(u) + '<div class="grow"><div class="t">' + esc(u.title) +
      '</div><div class="s">' + esc(u.sub || "") + '</div><div class="s lv-' + u.level + '">' + esc(u.text) + "</div></div></button>" + btn + "</div>";
  }
  A.remDoneBtn = function (d) { A.remDone(d.v); };
  TABS.rems = function () {
    var v = S.remView || "todo";
    if (v === "soon") v = "todo";
    if (v === "all" || v === "done" || v === "off") { S.remList = v; v = S.remView = "list"; }
    var h = '<div class="wrap">' + tabHead("Nhắc việc", "", '<button class="round" data-a="newRem" aria-label="Thêm nhắc việc">' + ico("plus") + "</button>");
    var on = D.rems.filter(function (r) { return !r.off; }), fin = D.rems.filter(isDoneClosed), off = D.rems.filter(function (r) { return r.off && !isDoneClosed(r); });
    var nNote = (D.notes || []).filter(function (n) { return !n.done; }).length;
    h += '<div class="seg"><button class="' + (v === "todo" ? "on" : "") + '" data-a="remView" data-v="todo">Việc cần làm</button><button class="' + (v === "notes" ? "on" : "") + '" data-a="remView" data-v="notes">Ghi chú' + (nNote ? " (" + nNote + ")" : "") + '</button><button class="' + (v === "list" ? "on" : "") + '" data-a="remView" data-v="list">Mọi lịch nhắc</button></div>';
    if (v === "notes") return h + notesBody() + "</div>";
    if (v === "todo") {
      if (Q && !Q.notifOk() && on.length) h += '<button class="warn" data-a="askNotif">' + ico("bell", 18) + " Thông báo đang tắt – app chưa báo được " + on.length + " lịch nhắc. Chạm để bật (việc lưu vẫn bình thường).</button>";
      h += n30Line();
      var ups = QG.upcoming(D, 60), g = { late: [], today: [], soon: [] };
      ups.forEach(function (u) {
        var k = u.days == null ? (u.level === "red" ? "late" : "soon") : u.days < 0 ? "late" : u.days === 0 ? "today" : "soon";
        g[k].push(u);
      });
      if (!ups.length) h += '<div class="empty"><b>Không có việc nào trong 60 ngày tới</b>Bấm + để thêm: đóng tiền, đăng kiểm, bảo dưỡng, ngày giỗ (âm lịch)…</div>';
      [["late", "Quá hạn"], ["today", "Hôm nay"], ["soon", "Sắp tới"]].forEach(function (x) {
        if (g[x[0]].length) h += '<div class="cap' + (x[0] === "late" ? " capred" : "") + '">' + x[1] + " · " + g[x[0]].length + '</div><div class="list">' + g[x[0]].map(todoRow).join("") + "</div>";
      });
      return h + "</div>";
    }
    // Mọi lịch nhắc: trạng thái là bộ lọc
    var lv = S.remList || "all";
    h += '<div class="seg">' + [["all", "Đang bật", on.length], ["done", "Đã xong", fin.length], ["off", "Đã tắt", off.length]].map(function (x) {
      return '<button class="' + (lv === x[0] ? "on" : "") + '" data-a="remState" data-v="' + x[0] + '">' + x[1] + ' <span class="n">' + x[2] + "</span></button>"; }).join("") + "</div>";
    if (lv === "off") h += '<div class="tiny muted" style="padding:0 4px">Lịch đã tắt: app không nhắc nữa. Tắt lịch không có nghĩa là đã trả.</div>';
    if (lv === "done") h += '<div class="tiny muted" style="padding:0 4px">Việc nhắc một lần đã làm xong. Lịch lặp lại luôn ở “Đang bật” sau khi bấm Đã xong.</div>';
    var list = (lv === "done" ? fin : lv === "off" ? off : on).slice().sort(function (a, b) {
      var x = QG.remStatus(D, a), y = QG.remStatus(D, b);
      return (x.days == null ? 9999 : x.days) - (y.days == null ? 9999 : y.days);
    });
    if (!list.length) h += '<div class="empty">' + (lv === "done" ? "Chưa có việc nào đã xong." : lv === "off" ? "Không có lịch nào đang tắt." : "Chưa có nhắc việc.") + "</div>";
    else {
      var by = {}, order = [];
      list.forEach(function (r) { var k = r.asset || ""; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(r); });
      order.sort(function (a, b) { return (a ? 1 : 0) - (b ? 1 : 0); });
      order.forEach(function (k) {
        h += '<div class="cap">' + esc(k ? QG.assetName(D, k) : "Việc riêng") + '</div><div class="list">' + by[k].map(function (r) { return remRow(r, true); }).join("") + "</div>";
      });
    }
    var vi = QG.virtualItems(D);
    if (lv === "all" && vi.length) h += '<div class="cap">Tự động từ bảo hành & hồ sơ</div><div class="list">' + vi.map(upItem).join("") + "</div>";
    return h + "</div>";
  };
  A.remState = function (d) { S.remList = d.v; renderTab(); };

  /* =============================== TRANG: BIỂU MẪU CHI PHÍ =============================== */
  function catsOf(g) { return D.cats.filter(function (c) { return c.g === g && !c.hidden; }); }
  function assetsFor(g) {
    var G = QG.group(g);
    if (!G.at) return D.assets.slice();
    return D.assets.filter(function (a) { return a.type === G.at || (g === "tb" && a.type === "device"); });
  }
  function newExpDraft(preset) {
    var t = QG.ymd(new Date());
    var f = { amt: 0, g: "", cat: "", asset: "", date: t, multi: false, from: t.slice(0, 7), to: QG.ymAdd(t.slice(0, 7), 2), note: "", price: 0, odo: 0, files: [],
      remOn: false, remRep: "month", remDate: "", before: [3], done: {}, donePer: {}, linkTo: "" };
    if (preset) for (var k in preset) if (preset[k] != null && preset[k] !== "") f[k] = preset[k];
    if (f.asset && !f.g) { var a = QG.byId(D.assets, f.asset); if (a) f.g = { vehicle: "xe", house: "nha", device: "tb", member: "hoc" }[a.type]; }
    if (f.cat && !f.g) f.g = QG.catOf(D, f.cat).g;
    if (!f.g) f.g = "sinh";
    if (f.asset === "" && f.cat) { var G = QG.group(f.g), as = assetsFor(f.g).filter(function (a) { return !G.at || a.type === G.at; }); if (as.length === 1 && G.at && !G.opt) f.asset = as[0].id; }
    fillFuelPrice(f);
    if (f.trip === undefined) { var at = autoTrip(f.date); f.trip = at ? at.id : ""; f.tripAuto = true; }
    if (f.trip) fxDefaults(f, QG.byId(D.trips || [], f.trip));
    return f;
  }
  function fillFuelPrice(f) {
    if (!f.price && f.asset && f.cat && QG.catOf(D, f.cat).fuel) {
      var log = QG.fuelLog(D, f.asset); if (log.length) f.price = +log[log.length - 1].e.fuel.price || 0;
    }
  }
  /** Loại chi dùng gần đây (khác nhau), bổ sung bằng vài loại hay dùng */
  function recentCats(n) {
    var out = [], seen = {};
    D.exps.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0) || (a.date < b.date ? 1 : -1); }).forEach(function (e) {
      var c = QG.byId(D.cats, e.cat);
      if (c && !c.hidden && !seen[c.id] && out.length < n) { seen[c.id] = 1; out.push(c); }
    });
    ["Đi chợ", "Siêu thị", "Ăn ngoài", "Xăng/Dầu", "Điện", "Điện thoại", "Học chính", "Internet"].forEach(function (nm) {
      if (out.length >= n) return;
      var c = D.cats.filter(function (x) { return x.name === nm && !x.hidden; })[0];
      if (c && !seen[c.id]) { seen[c.id] = 1; out.push(c); }
    });
    return out;
  }
  /** Nhắc việc có thể "đã xong" nhờ khoản chi này (cùng tài sản hoặc cùng loại chi phí) */
  /** Lịch nhắc mà khoản chi này có thể là tiền trả cho: phải cùng loại chi phí VÀ cùng tài sản (hoặc cùng không gắn).
   *  Bỏ qua lịch vừa bấm "Đã xong" ngay trước khi mở form (p.skipRem) để không chuyển kỳ hai lần. */
  function doneCands(f, p) {
    if (!f.cat) return [];
    var own = p.id ? (QG.byId(D.exps, p.id) || {}).rem : "";
    return D.rems.filter(function (r) {
      return !r.off && r.id !== own && r.id !== p.skipRem && r.cat === f.cat && ((r.asset || "") === (f.asset || "") || !r.asset);
    });
  }
  var MONTHLY = { week: 1, month: 1, nmonth: 1, year: 1 };
  /** Các kỳ đã đến hạn mà chưa xong (từ kỳ cũ nhất tới hôm nay), tối đa 24 kỳ */
  function duePeriods(r) {
    if (!MONTHLY[r.rep] || !r.due) return [];
    var out = [], d = r.due, t = QG.ymd(QG.today());
    while (d <= t && out.length < 24) { out.push(d); d = QG.ymd(QG.advance(r, null, d)); }
    return out;
  }
  /** Chọn kỳ khoản này trả cho (khi lịch quá hạn từ 2 kỳ trở lên) */
  function periodPick(r, sel, act) {
    var ps = duePeriods(r);
    if (ps.length < 2) return "";
    return '<div class="tiny muted" style="margin:6px 0 4px">“' + esc(r.title) + '” đang quá hạn ' + ps.length + ' kỳ – khoản này trả đến kỳ nào?</div><div class="chips">' +
      ps.map(function (d) { var on = (sel || ps[0]) === d; return '<button class="chip' + (on ? " sel" : "") + '" data-a="' + act + '" data-k="' + r.id + '" data-v="' + d + '">' + (on ? "✓ " : "") + "Kỳ " + QG.dmy(d) + "</button>"; }).join("") + "</div>";
  }
  function catChip(c, on) {
    var st = catStyle(c);
    return '<button class="chip' + (on ? " sel" : "") + '" data-a="fset" data-k="cat" data-v="' + c.id + '"><span class="dot" style="' + QH.s(st.c) + '">' + ico(st.i) + "</span>" + esc(c.name) + "</button>";
  }
  var REM_REP = [["none", "Một lần"], ["month", "Hằng tháng"], ["year", "Hằng năm"], ["nmonth", "Theo kỳ đóng"]];
  PAGES.exp = function (p) {
    var f = p.f, editing = !!p.id;
    var cat = f.cat ? QG.catOf(D, f.cat) : null, G = cat ? QG.group(cat.g) : null;
    var today = QG.ymd(new Date()), yest = QG.ymd(QG.addDays(QG.today(), -1));
    var h = "";
    if (p.heard) h += heardBox(p, false);
    // 1. số tiền
    h += '<div class="money' + (p.heard ? " hl" : "") + '"><label class="lab" for="amt">' + (f.fxOn ? "Số VND thực trả (nếu đã biết)" : "Số tiền") + '</label><div class="row"><input id="amt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="0"><b class="muted" style="font-size:22px">đ</b></div>' + (p.lastAmt && !f.amt ? '<div class="tiny muted">Lần trước: ' + QG.fmt(p.lastAmt) + ' đ · <button class="link" data-a="useLast">Dùng số này</button></div>' : "") + "</div>";
    var tOn = (D.trips || []).some(function (t) { return tripOn(t, f.date); }), fxTop = f.fxOn || !!f.trip;
    if (fxTop) h += fxBlock(f);
    // 2. loại chi phí: gần đây + tất cả
    var rc = recentCats(7);
    if (cat && rc.indexOf(cat) < 0) rc.unshift(cat);
    h += '<div class="f"><div class="lab">Loại chi phí</div><div class="chips">' + rc.map(function (c) { return catChip(c, cat === c); }).join("") +
      '<button class="chip add" data-a="pickCat">Tất cả loại…</button></div></div>';
    // 3. ngày
    h += '<div class="seg" style="grid-template-columns:1fr 1fr 1.3fr;grid-auto-flow:row"><button class="' + (f.date === today ? "on" : "") + '" data-a="fset" data-k="date" data-v="' + today + '">Hôm nay</button><button class="' + (f.date === yest ? "on" : "") + '" data-a="fset" data-k="date" data-v="' + yest +
      '">Hôm qua</button><label class="' + (f.date !== today && f.date !== yest ? "on " : "") + 'datepick">' + (f.date !== today && f.date !== yest ? QG.dmy(f.date) : "Ngày khác") + '<input type="date" data-f="date" data-r="1" max="' + today + '" value="' + esc(f.date) + '" aria-label="Chọn ngày"></label></div>';
    if (f.date > today) h += '<div class="mhint bad">Ngày ' + QG.dmy(f.date) + ' chưa tới – chỉ ghi khoản ĐÃ trả. Khoản sắp phải trả, anh đặt Nhắc việc để app nhắc.</div>';
    // 4. tài sản bắt buộc với nhóm Xe / Nhà / Thiết bị / Học phí
    var as = cat ? assetsFor(cat.g) : [];
    if (cat && G.at && !G.opt) {
      var label = { vehicle: "Xe nào", house: "Nhà nào", device: "Thiết bị nào", member: "Cho ai" }[G.at];
      h += '<div class="f"><div class="row between"><div class="lab">' + label + "</div>" + (as.length > 1 && !f.asset ? '<span class="tiny" style="color:var(--amb)">Chọn 1 trong ' + as.length + "</span>" : "") + '</div><div class="chips">' +
        as.map(function (a) { return '<button class="chip' + (a.id === f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="' + a.id + '">' + esc(a.name) + "</button>"; }).join("") +
        (!as.length ? '<span class="tiny muted" style="align-self:center">Chưa có – </span>' : "") + '<button class="chip add" data-a="newAsset" data-v="' + G.at + '">+ Thêm</button></div></div>';
    }
    var a = QG.byId(D.assets, f.asset), isVeh = a && a.type === "vehicle";
    // 5. xăng dầu: giá 1 lít + km → tự tính
    if (cat && cat.fuel) {
      h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="grid2"><div class="f"><label class="lab" for="price">Giá 1 lít (đ)</label><input class="in" style="background:var(--bg)" id="price" inputmode="numeric" data-money="price" value="' +
        (f.price ? QG.fmt(f.price) : "") + '" placeholder="25.000"></div><div class="f"><label class="lab" for="odo">Số km đồng hồ</label><input class="in" style="background:var(--bg)" id="odo" inputmode="numeric" data-money="odo" value="' + (f.odo ? QG.fmt(f.odo) : "") + '" placeholder="' + (isVeh && QG.curOdo(D, a.id) ? QG.fmt(QG.curOdo(D, a.id)) : "12.450") + '"></div></div>' +
        '<div class="info" id="fuelCalc" style="display:none"></div></div>';
    } else if (isVeh && cat && cat.odo) {
      h += '<div class="f"><label class="lab" for="odo">Số km đồng hồ</label><input class="in" id="odo" inputmode="numeric" data-money="odo" value="' + (f.odo ? QG.fmt(f.odo) : "") + '" placeholder="' + (QG.curOdo(D, a.id) ? QG.fmt(QG.curOdo(D, a.id)) : "") + '"></div>';
    }
    // 6. việc đã làm nhờ khoản chi này (thay nhớt, đóng học phí…)
    // chuyến / dự án: tự gắn theo ngày (nếu anh chưa tự chọn), luôn hiện rõ để đổi
    if (f.tripAuto) { var at2 = autoTrip(f.date), was = f.trip; f.trip = at2 ? at2.id : ""; if (f.trip !== was) fxDefaults(f, at2); }
    if (p.planFor && !editing && !p.planSep) {
      var plq = planById(p.planFor);
      if (plq) {
        var lq = planLeft(plq.x), pdq = planPaidAmt(plq.x);
        h += '<div class="info">Ghi cho khoản dự kiến <b>“' + esc(plq.x.name) + "”</b> của " + esc(plq.t.name) + ": dự kiến " + money(+plq.x.amt || 0) + (pdq ? " · đã trả " + money(pdq) : "") + " · <b>còn " + money(lq) + "</b>. Ngày là ngày tiền thực trả – không phải ngày đi.</div>";
        if (lq > 0) h += '<button class="item" data-a="fset" data-k="planDone" data-v="' + (f.planDone ? "" : "1") + '">' + radio(!!f.planDone) + '<div class="grow"><div class="t">Đã thanh toán đủ theo số thực tế</div><div class="s">' + (f.planDone ? "Khép khoản dự kiến với số trả lần này – không còn chờ trả" : "Chỉ chọn khi giá thực tế thấp hơn dự kiến. Không chọn: trả thiếu thì phần còn lại vẫn chờ trả") + "</div></div></button>";
      }
    }
    if (editing && e0plan()) h += '<div class="tiny muted" style="padding:0 4px">Thuộc khoản dự kiến “' + esc(e0plan().x.name) + "” – sửa / xóa khoản này thì số còn phải trả tự tính lại.</div>";
    if (f.trip || tOn) h += tripRow(f);                  // đang có chuyến trong ngày này → hiện ngay để thấy rõ
    h += buyRow2(f);
    // Form mở từ lịch vừa "Đã xong": chỉ gắn vào đúng lịch đó. Đổi nhà/xe/loại chi khác lịch → bỏ liên kết.
    if (!editing && p.fromRem) {
      var fr = QG.byId(D.rems, p.fromRem);
      if (f.linkTo && (!fr || !remFits(fr, f))) { f.linkTo = ""; p.lostLink = fr ? fr.title : "lịch nhắc"; }
    }
    var rs = editing || p.fromRem ? [] : doneCands(f, p);
    if (!editing && p.fromRem) {
        var lr = f.linkTo ? QG.byId(D.rems, f.linkTo) : null;
        h += lr ? '<div class="card"><div style="font-weight:600">Ghi cho lịch “' + esc(lr.title) + '”</div><div class="tiny muted">Lịch đã chuyển sang ' + esc(lr.off ? "trạng thái xong" : "kỳ " + QG.dmy(lr.due)) + '. Khoản này chỉ lưu số tiền và gắn vào lịch này, không chuyển kỳ thêm.</div><button class="link" data-a="fset" data-k="linkTo" data-v="">Không gắn vào lịch</button></div>'
          : '<div class="card"><div style="font-weight:600">Không gắn vào lịch nhắc</div><div class="tiny muted">' + (p.lostLink ? "Anh đã đổi nhà/xe/loại chi nên khoản này không còn gắn với “" + esc(p.lostLink) + "”. " : "") + "Lịch nhắc không bị thay đổi.</div></div>";
    }
    if (!editing && !p.fromRem) {
      var key = f.cat + "|" + f.asset;
      // Mặc định "Chỉ ghi chi phí". Chỉ có lịch được chọn sẵn khi vào từ nút "Ghi đã trả".
      if (f.doneKey !== key) { f.doneKey = key; if (f.pick && !rs.some(function (r) { return r.id === f.pick; })) unpick(f); }
      if (f.pick && !QG.byId(D.rems, f.pick)) unpick(f);
      if (rs.length) {
        h += '<div class="f"><div class="lab">Khoản này trả cho lịch nhắc nào?</div><div class="list">' +
          '<button class="item" data-a="fpick" data-v="">' + radio(!f.pick) + '<div class="grow t">Chỉ ghi chi phí – không đánh dấu đã trả</div></button>' +
          rs.map(function (r) {
            var s = QG.remStatus(D, r), mine = f.pick === r.id, d0 = mine ? f.donePer[r.id] : r.due;
            return '<button class="item" data-a="fpick" data-v="' + r.id + '">' + radio(mine) + '<div class="grow"><div class="t">' + esc(r.title) + '</div><div class="s">' + esc((r.asset ? QG.assetName(D, r.asset) + " · " : "") + "Kỳ " + QG.dmy(d0)) + "</div></div>" + badge(s.level, s.text) + "</button>";
          }).join("") + "</div>";
        var pr = f.pick ? QG.byId(D.rems, f.pick) : null;
        if (pr && pickStale(f)) {
          // kỳ đã chọn được xử lý ở nơi khác (thông báo, thiết bị khác…) trong lúc form đang mở
          h += '<div class="warn" style="display:flex;flex-direction:column;gap:8px"><div><b>Kỳ ' + QG.dmy(f.donePer[pr.id]) + " đã được xử lý.</b> Lịch “" + esc(pr.title) + "” hiện " + esc(pr.off ? "đã xong/đã tắt" : "ở kỳ " + QG.dmy(pr.due)) +
            '. Lưu lúc này sẽ không đổi ngày nhắc.</div><div class="row" style="gap:8px">' + (pr.off ? "" : '<button class="btn sm" data-a="repick">Chọn kỳ ' + QG.dm(pr.due) + "</button>") + '<button class="btn sm ghost" data-a="fpick" data-v="">Chỉ ghi chi phí</button></div></div>';
          pr = null;
        }
        if (pr) {
          h += periodPick(pr, f.donePer[pr.id], "fdonePer");
          if (+pr.amt > 0 && pr.rep !== "km") {
            var perX = f.donePer[pr.id] || pr.due, paidX = paidFor(pr, perX, p.id), needX = +pr.amt - paidX;
            if (f.amt > 0 && f.amt < needX) h += '<div class="mhint warnh" style="display:flex;flex-direction:column;gap:6px;align-items:flex-start"><span>Kỳ ' + QG.dmy(perX) + " cần trả " + QG.fmt(needX) + "đ" + (paidX ? " (đã trả " + QG.fmt(paidX) + "đ)" : "") + ". " + (f.fullPay ? "Anh đã chọn: coi như <b>trả đủ kỳ này</b>." : "Lưu số này là <b>trả một phần</b> – kỳ vẫn còn " + QG.fmt(needX - f.amt) + "đ.") +
              '</span><button class="link" data-a="fullPay">' + (f.fullPay ? "Không – trả một phần" : "Đây là trả đủ kỳ này") + "</button></div>";
          }
          var per = f.donePer[pr.id] || pr.due, nx = pr.rep === "km" ? null : QG.advance(pr, QG.parseD(f.date), per);
          h += '<div class="info">Lưu xong: kỳ ' + QG.dmy(per) + " được ghi là đã trả · " + (nx ? (nx < QG.today() ? "vẫn còn kỳ " + QG.dmy(QG.ymd(nx)) + " quá hạn" : "lần tới <b>" + QG.dmy(QG.ymd(nx)) + "</b>") : pr.rep === "none" ? "lịch này kết thúc" : "tính lại theo km") + "</div>";
        }
        h += "</div>";
      }
    }
    // 7. thêm chi tiết (thu gọn)
    var sum = [];
    if (f.note) sum.push("ghi chú");
    if ((f.files || []).length) sum.push(f.files.length + " ảnh");
    if (f.multi) sum.push(f.from === f.to ? "tính cho " + QG.myLabel(f.from) : "chia " + (QG.ymDiff(f.from, f.to) + 1) + " tháng");
    var linked = editing ? linkedRem(p) : null;
    if (linked) sum.push("có lịch nhắc"); else if (f.remOn) sum.push("nhắc " + (REM_REP.filter(function (x) { return x[0] === f.remRep; })[0] || ["", ""])[1].toLowerCase());
    if (f.asset && G && (!G.at || G.opt)) sum.push(QG.assetName(D, f.asset));
    var more = p.more !== undefined ? p.more : (sum.length > 0 && editing);
    h += '<button class="pick" data-a="toggleMore">' + tile("list", "#8E8E93") + '<div class="grow"><div>Thêm chi tiết</div><div class="tiny muted">' + esc(sum.length ? sum.join(" · ") : "Chuyến/dự án, ngoại tệ, ảnh, chia nhiều tháng, ghi chú, nhắc lần sau") + '</div></div><span class="chev" style="transform:rotate(' + (more ? "-90" : "90") + 'deg)">' + ico("chev", 18) + "</span></button>";
    if (more) {
      if (!f.trip && !tOn) h += tripRow(f);
      if (!fxTop) h += fxBlock(f);
      if (cat && (!G.at || G.opt) && D.assets.length) {
        h += '<div class="f"><div class="lab">Gắn vào (không bắt buộc)</div><div class="chips"><button class="chip' + (!f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="">Không gắn</button>' +
          (G.at ? as : D.assets).map(function (x) { return '<button class="chip' + (x.id === f.asset ? " sel" : "") + '" data-a="fset" data-k="asset" data-v="' + x.id + '">' + esc(x.name) + "</button>"; }).join("") + "</div></div>";
      }
      h += '<div class="f"><label class="lab" for="note">Ghi chú</label><input class="in" id="note" data-f="note" value="' + esc(f.note) + '" placeholder="Ví dụ: thay vòi sen phòng tắm"></div>';
      h += '<div class="f"><div class="lab">Ảnh hóa đơn / chứng từ</div><div class="thumbs">' + (f.files || []).map(function (x, i) { return thumb(x, i, "fileRm"); }).join("") +
        '<button class="thumb" data-a="addFile" data-v="exp" aria-label="Thêm ảnh">' + ico("camera", 24) + "</button></div></div>";
      h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="lab" style="padding:0">Khoản này tính cho</div><div class="seg"><button class="' + (!f.multi ? "on" : "") + '" data-a="fset" data-k="multi" data-v="0">Tháng trả tiền</button><button class="' + (f.multi ? "on" : "") + '" data-a="fset" data-k="multi" data-v="1">Chọn tháng tính</button></div>';
      if (f.multi) {
        var err = QG.checkPeriod(f.from, f.to), n = QG.ymDiff(f.from, f.to) + 1;
        h += '<div class="grid2"><div class="f"><label class="lab" for="from">Từ tháng</label><input class="in" style="background:var(--bg)" type="month" id="from" data-f="from" data-r="1" value="' + esc(f.from) + '"></div><div class="f"><label class="lab" for="to">Đến tháng</label><input class="in" style="background:var(--bg)" type="month" id="to" data-f="to" data-r="1" value="' + esc(f.to) + '"></div></div>';
        if (err) h += '<div class="warn">' + esc(err) + "</div>";
        else {
          var sh = QG.shares({ amt: f.amt || 0, from: f.from, to: f.to });
          if (n === 1) h += '<div class="info">Toàn bộ <b>' + money(f.amt || 0) + "</b> tính cho <b>" + QG.myLabel(f.from) + "</b>" + (f.from !== f.date.slice(0, 7) ? " (trả tiền " + QG.myLabel(f.date.slice(0, 7)) + ")" : "") + "</div>";
          else h += '<div class="info"><b>' + n + " tháng</b> · " + QG.myLabel(f.from) + " → " + QG.myLabel(f.to) + "<br>Mỗi tháng tính <b>" + money(sh[sh.length - 1].amt) + "</b>" + (sh[0].amt !== sh[sh.length - 1].amt ? " (tháng đầu " + money(sh[0].amt) + ")" : "") + "</div>";
        }
      }
      h += "</div>";
      if (linked) {
        var ls = QG.remStatus(D, linked);
        h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row">' + tile("bell", linked.off ? "#8E8E93" : "#FF3B30") + '<div class="grow"><div style="font-weight:600">Lịch nhắc đã liên kết</div><div class="small muted">' + esc(linked.title) + " · " + esc(linked.off ? remOffText(linked) : ls.sub) + "</div></div></div>" +
          (!remFits(linked, f) ? '<div class="warn">Anh đã đổi nhà/xe/loại chi khác với lịch này – khi lưu, khoản chi sẽ được gỡ khỏi lịch (lịch không đổi).</div>' : "") +
          '<div class="tiny muted">Sửa số tiền, ngày, ghi chú của khoản này không làm đổi lịch nhắc.</div>' +
          '<div class="grid2"><button class="btn ghost" data-a="expRem" data-v="unlink">Gỡ liên kết</button><button class="btn ghost" data-a="expRem" data-v="' + (linked.off ? "on" : "off") + '">' + (linked.off ? "Bật lại lịch" : "Tắt lịch nhắc") + "</button></div>" +
          '<button class="link" data-a="expRem" data-v="edit" style="align-self:flex-start">Sửa lịch nhắc…</button></div>';
      } else if (!editing && p.fromRem) {
        // thẻ lịch đã hiện ở phần trên của form
      } else if (rs.length) {
        h += '<div class="card"><div style="font-weight:600">Nhắc lần đóng tiếp theo</div><div class="tiny muted">Đã có lịch nhắc cho loại chi này' + (f.asset ? " của " + esc(QG.assetName(D, f.asset)) : "") + ' – chọn ở mục “Khoản này trả cho lịch…” phía trên, không cần tạo lịch mới.</div></div>';
      } else if (editing && (f.linkC = linkCands(f, p)).length) {
        h += '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div style="font-weight:600">Liên kết với lịch nhắc có sẵn</div><div class="tiny muted">Chỉ liên kết để tiện xem, không đổi ngày của lịch.</div><div class="chips">' + f.linkC.map(function (r) {
          return '<button class="chip' + (f.linkTo === r.id ? " sel" : "") + '" data-a="fset" data-k="linkTo" data-v="' + (f.linkTo === r.id ? "" : r.id) + '">' + (f.linkTo === r.id ? "✓ " : "") + esc(r.title) + "</button>";
        }).join("") + "</div></div>";
      } else {
      h += '<div class="card" style="display:flex;flex-direction:column;gap:10px"><div class="row"><div class="grow"><div style="font-weight:600">Nhắc lần đóng tiếp theo</div><div class="tiny muted">Cho khoản phải trả lại: học phí, internet, bảo hiểm…</div></div><button class="switch' +
        (f.remOn ? " on" : "") + '" role="switch" aria-checked="' + (f.remOn ? "true" : "false") + '" aria-label="Nhắc lần đóng tiếp theo" data-a="fset" data-k="remOn" data-v="' + (f.remOn ? "0" : "1") + '"><i></i></button></div>';
      if (f.remOn) {
        h += '<div class="chips">' + REM_REP.filter(function (x) { return x[0] !== "nmonth" || f.multi; }).map(function (x) {
          return '<button class="chip' + (f.remRep === x[0] ? " sel" : "") + '" data-a="fset" data-k="remRep" data-v="' + x[0] + '">' + (f.remRep === x[0] ? "✓ " : "") + (x[0] === "nmonth" ? "Mỗi " + (QG.ymDiff(f.from, f.to) + 1) + " tháng" : x[1]) + "</button>";
        }).join("") + "</div>";
        h += '<div class="f"><label class="lab" for="remDate">' + (f.remRep === "none" ? "Ngày nhắc" : "Lần nhắc đầu tiên") + '</label><input class="in" style="background:var(--bg)" type="date" id="remDate" data-f="remDate" value="' + esc(f.remDate || defRemDate(f)) + '"></div>';
        h += '<div class="tiny muted">' + (f.remRep === "none" ? "Chỉ nhắc 1 lần." : "Mỗi lần bấm “Đã xong” (hoặc ghi khoản trả kỳ sau), app tự chuyển sang lần kế tiếp.") + '</div><div class="lab" style="padding:0">Báo trước</div>' + beforeChips(f.before);
      }
      h += "</div>";
      }
    }
    if (editing) {
      var rfs = refundsOf(QG.byId(D.exps, p.id) || {});
      h += '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="row between"><b>Hoàn tiền</b><button class="link" data-a="refundFor" data-v="' + p.id + '">+ Ghi hoàn tiền</button></div>' +
        (rfs.length ? '<div class="list">' + rfs.map(function (x) { return incItem(x, true); }).join("") + "</div>" : '<div class="tiny muted">Chưa có. Khi được hoàn (đổi trả, bảo hiểm chi trả…), ghi ở đây – không cộng vào lương/thưởng.</div>') + "</div>";
    }
    var foot = (editing ? '<button class="btn danger" data-a="delExp" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveExp">Lưu chi phí</button>';
    return layer(editing ? "Sửa chi phí" : "Thêm chi phí", "", h, foot);
  };
  /** Ngày nhắc lần đóng tới gợi ý theo kiểu lặp */
  function defRemDate(f) {
    if (f.multi && (f.remRep === "nmonth" || f.remRep === "none")) {
      var d = QG.parseD(f.to + "-01"); d = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      return QG.ymd(QG.addDays(d, -5));
    }
    return QG.ymd(QG.addMonths(QG.parseD(f.date), f.remRep === "year" ? 12 : 1));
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
    var t = top(), p = t.p, f = p.f, before = lastGood, msgPlanDrop = "";
    if (t.name !== "exp" || p.saving) return;
    var me = moneyErr(f);
    if (me) { var inp = document.querySelector('.layer [data-money="' + me.k + '"]'); if (inp) inp.focus(); return toast(me.msg); }
    if (f.fxOn) {
      var fa0 = parseDec(f.fxAmt), rt0 = parseDec(f.fxRate);
      if (!f.fxCur) return toast("Anh chọn loại ngoại tệ");
      if (f.fxRate && f.fxRateCur && f.fxRateCur !== f.fxCur) return toast("Tỷ giá đang nhập là của " + f.fxRateCur + " – anh nhập lại tỷ giá " + f.fxCur);
      if (!(f.amt > 0) && fxOdd(f.fxCur, rt0) && !p.fxOk) {
        var od = fxOdd(f.fxCur, rt0);
        return confirmBox("Tỷ giá 1 " + f.fxCur + " = " + fmtDec(rt0) + " đ nằm ngoài mức thường gặp (" + fmtDec(od[0]) + "–" + fmtDec(od[1]) + " đ). Vẫn lưu ước tính " + QG.fmt(Math.round(fa0 * rt0)) + " đ?", "Vẫn lưu", function () { closeSheet(); p.fxOk = true; saveExp(); });
      }
      if (!(fa0 > 0)) return toast("Anh nhập số " + f.fxCur + " đã trả");
      if (!(f.amt > 0) && !(rt0 > 0)) return toast("Nhập số VND thực trả, hoặc tỷ giá để ước tính");
    } else if (!(f.amt > 0)) return toast("Anh nhập số tiền");
    if (!f.fxOn && f.amt >= 1e9 && p.bigOk !== f.amt) {
      return confirmBox("Số tiền " + QG.fmt(f.amt) + " đ (" + QG.fmtShort(f.amt) + ") – đúng không?", "Đúng, lưu", function () { closeSheet(); p.bigOk = f.amt; saveExp(); });
    }
    if (!f.cat) return toast("Anh chọn loại chi phí");
    var cat = QG.catOf(D, f.cat), G = QG.group(cat.g);
    if (G.at && !G.opt && !f.asset && assetsFor(cat.g).length > 1) return toast("Anh chọn " + (G.at === "member" ? "cho ai" : G.at === "vehicle" ? "xe nào" : "tài sản") + " cho khoản này");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || "")) return toast("Anh chọn ngày trả tiền");
    if (f.date > QG.ymd(new Date())) return toast("Ngày trả " + QG.dmy(f.date) + " chưa tới – chỉ ghi khoản đã trả. Khoản sắp trả hãy đặt Nhắc việc");
    if (f.multi) { var perr = QG.checkPeriod(f.from, f.to); if (perr) { p.more = true; renderTop(false); return toast(perr); } }
    if (cat.fuel && f.price > 0 && (f.price < 5000 || f.price > 100000)) return toast("Giá 1 lít " + QG.fmt(f.price) + "đ có vẻ chưa đúng – anh kiểm tra lại (thường 20.000–40.000đ)");
    if (cat.fuel && f.price > f.amt) return toast("Giá 1 lít lớn hơn tổng tiền – có thể anh nhập nhầm ô");
    if (cat.fuel && f.price > 0 && f.odo && f.asset) {
      var cur = QG.curOdo(D, f.asset);
      if (!p.id && cur && f.odo < cur - 5000) return toast("Số km nhỏ hơn lần trước (" + QG.fmt(cur) + " km) – anh kiểm tra lại");
    }
    if (f.remOn && !/^\d{4}-\d{2}-\d{2}$/.test(f.remDate || defRemDate(f))) return toast("Anh chọn ngày nhắc");
    if (p.planFor && !p.id && !p.planSep) {                     // đọc lại khoản dự kiến lúc lưu (nháp cũ / luồng khác có thể đã trả)
      var plS = planById(p.planFor);
      if (!plS) { p.planFor = null; return toast("Khoản dự kiến đã bị xóa – khoản chi này sẽ ghi riêng; bấm Lưu lần nữa nếu vẫn muốn ghi"); }
      if (planPaid(plS.x)) {
        var last = planPays(plS.x).slice(-1)[0];
        return sheet("Khoản “" + plS.x.name + "” đã trả xong", '<div class="info">Đã ghi ' + money(planPaidAmt(plS.x)) + (last ? " (lần gần nhất " + QG.dmy(last.date) + ")" : "") + ". Lưu tiếp sẽ thành khoản chi thứ hai cho cùng việc.</div>" +
          '<div class="list">' + (last ? '<button class="item" data-a="planDupOpen" data-v="' + last.id + '"><div class="grow"><div class="t">Mở giao dịch đã ghi</div><div class="s">Xem / sửa khoản ' + money(+last.amt) + " – không ghi thêm</div></div></button>" : "") +
          '<button class="item" data-a="planDupSep"><div class="grow"><div class="t">Ghi khoản riêng</div><div class="s">Thêm khoản chi mới ' + money(f.amt) + ", không gắn vào khoản dự kiến</div></div></button>" +
          'data-a="sheetClose"><div class="grow"><div class="t">Thôi/div><div class="s">Quay lại form, chưa ghi gì</div></div></button></div>');
      }
    }

    // ---- ghi vào dữ liệu (nếu lưu lỗi, save() tự trả dữ liệu về như cũ) ----
    var e = p.id ? QG.byId(D.exps, p.id) : null;
    if (!e) { e = { id: QG.uid("e"), ts: Date.now() }; D.exps.push(e); }
    if (f.fxOn) {
      var fa = parseDec(f.fxAmt), rt = parseDec(f.fxRate);
      if (f.amt > 0) { e.amt = Math.round(f.amt); e.fx = { cur: f.fxCur, amt: fa, est: false }; }
      else { e.amt = Math.round(fa * rt); e.fx = { cur: f.fxCur, amt: fa, rate: rt, est: true }; }    // tỷ giá lưu theo từng khoản – đổi tỷ giá sau không làm đổi khoản này
    } else { e.amt = Math.round(f.amt); delete e.fx; }
    e.cat = f.cat; e.asset = f.asset || ""; e.date = f.date; e.note = f.note || "";
    if (f.multi) { e.from = f.from; e.to = f.to; } else { delete e.from; delete e.to; }
    if (cat.fuel && f.price > 0) e.fuel = { price: Math.round(f.price), liters: Math.round(f.amt / f.price * 100) / 100 }; else delete e.fuel;
    if (f.odo > 0) e.odo = Math.round(f.odo); else delete e.odo;
    e.files = f.files || [];
    if (f.trip && QG.byId(D.trips, f.trip)) e.trip = f.trip; else delete e.trip;
    if (e.plan) { var plT = planById(e.plan); if (plT && plT.t.id !== e.trip) { delete e.plan; msgPlanDrop = "Khoản này không còn thuộc " + plT.t.name + " – đã gỡ khỏi khoản dự kiến “" + plT.x.name + "”"; } }
    if (f.buy && QG.byId(D.buys, f.buy)) { e.buy = f.buy; e.buyPart = f.buyPart || "price"; } else { delete e.buy; delete e.buyPart; }
    // ---- lịch nhắc ----
    // Khoản đã liên kết lịch: lưu khoản chi KHÔNG đụng tới lịch (gỡ / tắt / sửa lịch là thao tác riêng).
    var r = e.rem ? QG.byId(D.rems, e.rem) : null, msg = [];
    if (r && !remFits(r, f)) { delete e.rem; msg.push("đã gỡ khỏi lịch “" + r.title + "”"); r = null; }
    else if (r) r = r;
    if (!r) {
      delete e.rem;
      var pk = !p.id && !p.fromRem && f.pick ? QG.byId(D.rems, f.pick) : null;
      if (pk && pickStale(f)) {
        // kỳ đã chọn đã được xử lý ở nơi khác → không tự đổi ngày nhắc; hỏi lại
        if (!p.id) D.exps = D.exps.filter(function (x) { return x !== e; }); else { try { D = JSON.parse(lastGood); normalize(); } catch (er) {} }
        return stalePrompt(p, pk);
      }
      var picked = pk && !pk.off && remFits(pk, f) ? [pk.id] : [];
      if (!p.id && picked.length) {
        // khoản trả cho lịch đang chạy → chuyển lịch sang kỳ kế tiếp (đúng 1 lần), liên kết nếu chỉ 1 lịch
        picked.forEach(function (rid) {
          var rr = QG.byId(D.rems, rid);
          if (!rr || rr.off) return;
          var per = (f.donePer || {})[rid] || rr.due, need = +rr.amt || 0, before0 = need ? paidFor(rr, per, e.id) : 0;
          e.remPer = per;
          if (need && rr.rep !== "km" && !f.fullPay && before0 + (+e.amt) < need) {
            // nghĩa vụ cố định trả một phần: kỳ này vẫn mở, còn đúng phần thiếu
            msg.push("trả một phần kỳ " + fd(per) + " · còn " + QG.fmt(need - before0 - e.amt) + "đ");
            return;
          }
          markDone(rr, e.odo, e.date, per);
          msg.push(rr.rep === "km" ? "đã thay ở " + QG.fmt(rr.kmLast) + " km" : "kỳ " + fd(per));
          msg.push(nextMsg(rr));
        });
        if (picked.length === 1) e.rem = picked[0];
      } else if (f.linkTo && QG.byId(D.rems, f.linkTo) && remFits(QG.byId(D.rems, f.linkTo), f)) {
        e.rem = f.linkTo;                                          // chỉ liên kết, không đổi ngày
        msg.push("gắn lịch “" + QG.byId(D.rems, f.linkTo).title + "”, không đổi ngày");
      } else if (f.remOn) {
        r = { id: QG.uid("r"), src: "exp", exp: e.id };
        D.rems.push(r);
        e.rem = r.id;
        r.title = "Đóng " + cat.name.toLowerCase();
        r.asset = e.asset; r.cat = e.cat; r.rep = f.remRep || "none"; r.due = f.remDate || defRemDate(f); r.before = f.before.slice(); r.off = false;
        r.anchor = QG.parseD(r.due).getDate();
        if (r.rep === "nmonth") r.every = QG.ymDiff(f.from, f.to) + 1;
        msg.push("nhắc " + fd(r.due));
      }
    }
    if (p.moveFrom && p.moveFrom.t === "inc") D.incs = D.incs.filter(function (x) { return x.id !== p.moveFrom.id; });      // chuyển thu → chi: thay thế, không nhân đôi
    if (p.planFor && !p.id && !p.planSep) {
      var pl = planById(p.planFor);
      if (pl) {
        e.plan = pl.x.id;
        if (f.planDone) pl.x.done = true;
        var lf = planLeft(pl.x);
        msg.push(lf ? "“" + pl.x.name + "” đã trả " + QG.fmt(planPaidAmt(pl.x)) + "đ · còn dự kiến " + QG.fmt(lf) + "đ" : "“" + pl.x.name + "” đã trả xong");
      }
    }
    p.saving = true;
    if (!save()) { p.saving = false; return; }                 // lỗi: giữ nguyên biểu mẫu để anh thử lại
    purgeFiles(p.removed);
    pop();
    // một dòng xác nhận: tiền · loại · nhà/xe/người · kỳ · lần tới
    var who = e.asset ? QG.assetName(D, e.asset) : "";
    if (e.buy) msg.push(BUY_PART[e.buyPart].split(" (")[0].toLowerCase() + " · " + QG.byId(D.buys, e.buy).name);
    if (msgPlanDrop) msg.push(msgPlanDrop);
    var head = (p.id ? "Đã lưu " : "Đã ghi ") + (e.fx ? fmtDec(e.fx.amt) + " " + e.fx.cur + " = " + (e.fx.est ? "≈ " : "") : "") + QG.fmt(e.amt) + "đ" + (e.fx && e.fx.est ? " (ước tính)" : "") + " · " + cat.name + (who ? " · " + who : "") + " · " + dayWord(e.date) + (e.trip ? " · " + tripName(e.trip) : "");
    if (e.from && QG.monthsOf(e) > 1) msg.unshift("chia " + QG.monthsOf(e) + " tháng");
    else if (e.from && e.from !== e.date.slice(0, 7)) msg.unshift("tính cho " + QG.myLabel(e.from));
    var eid = e.id, after = lastGood;
    var acts = [["Xem", function () { S.stack = []; renderTop(); A.editExp({ v: eid }); }]];
    if (!p.id) acts.push(["Hoàn tác", function () { undoTo(before, after, (e.files || []).map(function (x) { return x.file; })); }]);
    snack(head + (msg.length ? " · " + msg.join(" · ") : ""), acts);
    var ba = budAlerts(e); if (ba.length) setTimeout(function () { toast("⚠ Ngân sách " + ba.join(" · ")); }, 350);
  }
  function dayWord(d) { var t = QG.ymd(new Date()), y = QG.ymd(QG.addDays(QG.today(), -1)); return d === t ? "Hôm nay" : d === y ? "Hôm qua" : fd(d); }
  /** Ngày ngắn: dd/mm (thêm năm nếu khác năm nay) */
  function fd(s) { return s && s.slice(0, 4) !== String(new Date().getFullYear()) ? QG.dmy(s) : QG.dm(s); }
  /** Hoàn tác lần ghi vừa rồi nếu từ đó tới giờ chưa có thay đổi nào khác */
  function undoTo(before, after, files, msg) {
    if (lastGood !== after) return toast("Không hoàn tác được vì đã có thay đổi khác sau đó");
    var cur = D;
    try { D = JSON.parse(before); normalize(); } catch (e) { return; }
    if (!save()) { D = cur; return; }
    purgeFiles(files);
    refresh(); renderTab(); toast(msg || "Đã hoàn tác – khoản chi và lịch nhắc trở lại như trước");
  }
  /** Kỳ đã chọn bị xử lý ở nơi khác trong lúc form đang mở */
  function stalePrompt(p, r) {
    renderTop(false);
    var f = p.f, per = f.donePer[r.id];
    sheet("Kỳ này đã được xử lý", '<div class="small" style="line-height:1.5">Kỳ <b>' + QG.dmy(per) + "</b> của “" + esc(r.title) + "” đã được đánh dấu xong ở nơi khác (thông báo hoặc màn hình khác) trong lúc anh đang nhập. " +
      (r.off ? "Lịch hiện đã kết thúc." : "Lịch đang ở kỳ <b>" + QG.dmy(r.due) + "</b>.") + " App không tự đổi ngày nhắc.</div>" +
      '<div class="list"><button class="item" data-a="sheetFn" data-v="link"><div class="grow"><div class="t">Lưu và gắn vào lịch này</div><div class="s">Không đổi ngày nhắc</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="plain"><div class="grow"><div class="t">Chỉ lưu khoản chi</div><div class="s">Không gắn lịch</div></div></button>' +
      (r.off ? "" : '<button class="item" data-a="sheetFn" data-v="again"><div class="grow"><div class="t">Chọn lại kỳ</div><div class="s">Quay lại form để chọn kỳ ' + QG.dmy(r.due) + "</div></div></button>") + "</div>", {
      link: function () { closeSheet(); unpick(f); f.linkTo = r.id; saveExp(); },
      plain: function () { closeSheet(); unpick(f); f.linkTo = ""; saveExp(); },
      again: function () { closeSheet(); pickRem(f, QG.byId(D.rems, r.id)); renderTop(false); }
    });
  }
  /** "Lần tới …" – nói rõ nếu vẫn còn kỳ quá hạn */
  function nextMsg(r) {
    if (r.off) return "đã xong " + r.title;
    if (r.rep === "km") return "lần tới ở " + QG.fmt((+r.kmLast || 0) + (+r.kmEvery || 0)) + " km";
    return QG.parseD(r.due) < QG.today() ? "vẫn còn kỳ " + QG.dmy(r.due) + " chưa xong" : "lần tới " + QG.dmy(r.due);
  }
  /** Hoàn tất 1 kỳ của lịch. period = ngày hạn của kỳ vừa trả (mặc định kỳ cũ nhất chưa xong). */
  function markDone(r, odo, date, period) {
    if (r.rep === "km") { r.kmLast = odo || QG.curOdo(D, r.asset); return; }
    if (MONTHLY[r.rep] && r.rep !== "week" && !r.anchor) r.anchor = QG.anchorOf(r);     // giữ mốc ngày (31 → cuối tháng)
    var next = QG.advance(r, date ? QG.parseD(date) : QG.today(), period || r.due);
    if (next) r.due = QG.ymd(next); else { r.off = true; r.closed = "done"; }
    r.doneAt = QG.ymd(new Date());
  }
  /** Lịch nhắc đang liên kết với khoản chi đang sửa */
  function linkedRem(p) {
    var e = p.id ? QG.byId(D.exps, p.id) : null;
    return e && e.rem ? QG.byId(D.rems, e.rem) : null;
  }
  /** Lịch còn khớp với khoản chi: cùng loại chi, và cùng tài sản (lịch không gắn tài sản thì khớp mọi tài sản) */
  function remFits(r, f) { return (r.buy && r.buy === f.buy) || (r.cat === f.cat && (!r.asset || r.asset === (f.asset || ""))); }
  function radio(on) { return '<span class="radio' + (on ? " on" : "") + '"></span>'; }
  function remOffText(r) {
    var last = lastPaid(r);
    var t = isDoneClosed(r) ? "Đã xong" + (r.doneAt ? " " + QG.dmy(r.doneAt) : "") : "Đã tắt" + (r.offAt ? " " + QG.dmy(r.offAt) : "");
    return t + (last ? " · trả lần cuối " + QG.dmy(last.date) + " (" + QG.fmt(last.amt) + "đ)" : "");
  }
  /** Lịch kết thúc vì đã xong (nhắc 1 lần) khác với lịch bị người dùng tắt */
  function isDoneClosed(r) { return r.off && (r.closed === "done" || (!r.closed && (!r.rep || r.rep === "none") && !!r.doneAt)); }
  function lastPaid(r) {
    var es = D.exps.filter(function (e) { return e.rem === r.id; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    return es[0] || null;
  }
  /** Đã trả bao nhiêu cho 1 kỳ của lịch (tính từ các khoản chi đã ghi – xóa khoản thì tự đúng lại) */
  A.fullPay = function () { var f = top().p.f; f.fullPay = !f.fullPay; renderTop(false); };
  function paidFor(r, per, exceptId) {
    var t = 0; D.exps.forEach(function (e) { if (e.rem === r.id && e.remPer === per && e.id !== exceptId && !QG.isFuture(e)) t += +e.amt; }); return t;
  }
  function turnOff(r) { r.off = true; r.closed = "off"; r.offAt = QG.ymd(new Date()); }
  function linkCands(f, p) { return D.rems.filter(function (r) { return r.cat === f.cat && ((r.asset || "") === (f.asset || "") || !r.asset) && r.rep !== "none"; }); }

  /* =============================== TRANG: BIỂU MẪU NHẮC VIỆC =============================== */
  function newRemDraft(preset) {
    var f = { title: "", asset: "", cat: "", rep: "none", due: QG.ymd(QG.addDays(QG.today(), 1)), every: 6, ld: 15, lm: 1, kmEvery: 2000, kmLast: 0, time: "", before: [1], note: "", amt: 0 };
    if (preset) for (var k in preset) if (preset[k] != null && preset[k] !== "") f[k] = preset[k];
    if (f.asset && !f.kmLast) f.kmLast = QG.curOdo(D, f.asset);
    return f;
  }
  PAGES.rem = function (p) {
    var f = p.f, a = QG.byId(D.assets, f.asset);
    var h = "";
    if (p.heard) h += '<div class="info row" style="align-items:flex-start">' + ico("info", 18) + '<div><div class="tiny" style="font-weight:700">Anh vừa nói</div>“' + esc(p.heard) + "”</div></div>";
    if (p.vBad) h += '<div class="mhint bad">Ngày ' + esc(p.vBad) + " không có thật – anh chọn lại ngày bên dưới.</div>";
    h += '<div class="f"><label class="lab" for="title">Việc cần nhắc</label><input class="in" id="title" data-f="title" value="' + esc(f.title) + '" placeholder="Ví dụ: Đăng kiểm xe, Giỗ ông nội…"></div>';
    var rc = f.cat ? QG.catOf(D, f.cat) : null;
    h += '<div class="f"><div class="lab">Liên quan (không bắt buộc)</div><div class="list">' +
      '<button class="item" data-a="pickRemAsset">' + (a ? assetTile(a) : tile("bell", "#FF3B30")) + '<div class="grow"><div class="t">' + (a ? esc(a.name) : "Việc riêng") + '</div><div class="s">' + (a ? QG.TYPES[a.type].name : "Không gắn với nhà, xe, thiết bị hay ai") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>" +
      '<button class="item" data-a="pickRemCat">' + (rc ? catTile(rc) : tile("receipt", "#8E8E93")) + '<div class="grow"><div class="t">' + (rc ? esc(rc.name) : "Loại chi phí liên quan") + '</div><div class="s">' + (rc ? esc(QG.group(rc.g).name) + " · khi xong sẽ gợi ý ghi chi phí" : "Chọn nếu việc này có phát sinh tiền (đóng học phí, đăng kiểm…)") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button></div></div>";
    if (f.buy && QG.byId(D.buys, f.buy)) h += remBuyBlock(f);
    if (f.cat && f.rep !== "km") h += '<div class="f"><label class="lab" for="ramt">Số tiền mỗi kỳ nếu cố định (không bắt buộc)</label><input class="in" id="ramt" inputmode="numeric" data-money="amt" value="' + (f.amt ? QG.fmt(f.amt) : "") + '" placeholder="Để trống nếu mỗi kỳ khác nhau"><div class="tiny muted" style="margin-top:4px">Dùng cho “30 ngày tới cần trả”. Để trống thì app ước tính theo lần trả trước.</div></div>';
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
        (f.rep === "lunarYear" ? '<div class="f"><label class="lab" for="lm">Tháng âm lịch</label><input class="in" id="lm" type="number" min="1" max="12" data-f="lm" data-num="1" data-r="1" value="' + esc(f.lm) + '"></div>' : "") + "</div>";
      var nx = f.rep === "lunarYear" ? QG.lunarNext(+f.ld, +f.lm, QG.today()) : QG.lunarMonthlyNext(+f.ld, QG.today());
      h += nx ? '<div class="info">Lần tới: ' + WD[nx.getDay()] + ", " + QG.dmy(QG.ymd(nx)) + " dương lịch</div>" : '<div class="warn">Ngày âm lịch không hợp lệ</div>';
    } else {
      h += '<div class="grid2"><div class="f"><label class="lab" for="due">' + (f.rep === "none" ? "Ngày" : "Lần tới") + '</label><input class="in" type="date" id="due" data-f="due" value="' + esc(f.due) + '"></div>' +
        (f.rep === "nmonth" ? '<div class="f"><label class="lab" for="every">Mỗi bao nhiêu tháng</label><input class="in" type="number" min="1" max="60" id="every" data-f="every" data-num="1" value="' + esc(f.every) + '"></div>' : "") + "</div>";
    }
    if (f.rep !== "km") {
      h += '<div class="f"><label class="lab" for="time">Giờ nhắc (để trống = ' + esc(D.set.notifyAt || "08:00") + ')</label><input class="in" type="time" id="time" data-f="time" value="' + esc(f.time) + '"></div>';
      h += '<div class="lab">Báo trước</div>' + beforeChips(f.before);
    }
    h += '<div class="f"><label class="lab" for="rnote">Ghi chú</label><input class="in" id="rnote" data-f="note" value="' + esc(f.note) + '"></div>';
    h += remSummary(f, a);
    var foot = (p.id ? '<button class="btn danger" data-a="delRem" aria-label="Xóa">' + ico("trash") + "</button>" : '<button class="btn ghost" data-a="back">Hủy</button>') + '<button class="btn grow" data-a="saveRem">Lưu nhắc việc</button>';
    return layer(p.id ? "Sửa nhắc việc" : "Thêm nhắc việc", "", h, foot);
  };
  /** Tóm tắt trước khi lưu: nhắc cho ai/cái gì, kỳ nào, lần tới, báo trước */
  function remSummary(f, a) {
    var when = "", rep = f.rep === "nmonth" ? "Mỗi " + (+f.every || 1) + " tháng" : QG.REP[f.rep] || "";
    if (f.rep === "km") when = "khi xe tới " + QG.fmt((+f.kmLast || 0) + (+f.kmEvery || 0)) + " km";
    else if (f.rep === "lunarYear" || f.rep === "lunarMonth") { var nx = f.rep === "lunarYear" ? QG.lunarNext(+f.ld, +f.lm, QG.today()) : QG.lunarMonthlyNext(+f.ld, QG.today()); when = nx ? QG.dmy(QG.ymd(nx)) + " (ngày " + (+f.ld) + (f.rep === "lunarYear" ? "/" + (+f.lm) : "") + " âm lịch)" : ""; }
    else when = f.due ? WD[QG.parseD(f.due).getDay()] + ", " + QG.dmy(f.due) : "";
    var bf = (f.before || []).slice().sort(function (x, y) { return y - x; });
    var rows = [["Nhắc cho", a ? a.name : "Việc riêng"], ["Lặp lại", rep], ["Lần tới", when || "chưa chọn ngày"]];
    if (f.rep !== "km" && bf.length) rows.push(["Báo trước", bf.join(", ") + " ngày"]);
    if (f.cat) rows.push(["Khi đến hạn", "nút Đã trả (ghi chi " + QG.catOf(D, f.cat).name + ")"]);
    return '<div class="card kv remsum"><div class="tiny muted" style="font-weight:600;text-transform:uppercase;letter-spacing:.3px">Kiểm tra trước khi lưu</div>' + rows.map(function (x) { return '<div class="row between"><span class="muted">' + x[0] + "</span><span>" + esc(x[1]) + "</span></div>"; }).join("") + "</div>";
  }
  /** Lịch nhắc trả cho hồ sơ mua: giữ mã hồ sơ + loại thanh toán để khi bấm "Ghi đã trả" khoản chi vào đúng hồ sơ */
  function remBuyBlock(f) {
    var b = QG.byId(D.buys, f.buy);
    return '<div class="card" style="display:flex;flex-direction:column;gap:8px"><div class="row between"><b>' + ico("bag", 16) + " Trả cho hồ sơ mua: " + esc(b.name) + '</b><button class="link" data-a="remBuyOff">Gỡ</button></div><div class="chips">' +
      Object.keys(BUY_PART).map(function (k) { return '<button class="chip' + (f.buyPart === k ? " sel" : "") + '" data-a="remBuyPart" data-v="' + k + '">' + BUY_PART[k].split(" (")[0] + "</button>"; }).join("") +
      '</div><div class="tiny muted">Bấm “Ghi đã trả” sẽ ghi 1 khoản chi vào hồ sơ này và trừ vào số còn phải trả.</div></div>';
  }
  A.remBuyPart = function (d) { var f = top().p.f, b = QG.byId(D.buys, f.buy); f.buyPart = d.v; if (b) f.cat = buyCat(b.kind, d.v); renderTop(false); };
  A.remBuyOff = function () { var f = top().p.f; f.buy = ""; f.buyPart = ""; renderTop(false); };
  /** Gắn hồ sơ mua của lịch vào form chi */
  function applyRemBuy(f, r) {
    var b = r && r.buy ? QG.byId(D.buys, r.buy) : null;
    if (!b) return;
    var a = b.asset ? QG.byId(D.assets, b.asset) : null;
    f.buy = b.id; f.buyPart = r.buyPart || "price"; f.cat = buyCat(b.kind, f.buyPart); f.g = "lon";
    f.asset = a && a.type !== "member" ? a.id : "";
    f.note = b.name;
  }
  function saveRem() {
    var p = top().p, f = p.f;
    var me0 = moneyErr(top().p.f || {}); if (me0) return toast(me0.msg);
    if (!f.title.trim()) return toast("Anh nhập việc cần nhắc");
    if (f.rep === "km" && !(+f.kmEvery > 0)) return toast("Anh nhập số km");
    var r = p.id ? QG.byId(D.rems, p.id) : null;
    if (!r) { r = { id: QG.uid("r"), src: "user" }; D.rems.push(r); }
    var oldDue = r.due, oldRep = r.rep;
    r.title = f.title.trim(); r.asset = f.asset || ""; r.cat = f.cat || ""; r.rep = f.rep; r.note = f.note || ""; r.before = f.before.slice(); r.time = f.time || ""; r.off = false;
    if (f.buy && QG.byId(D.buys, f.buy)) { r.buy = f.buy; r.buyPart = f.buyPart || "price"; } else { delete r.buy; delete r.buyPart; }
    if (f.cat && +f.amt > 0 && f.rep !== "km") r.amt = Math.round(+f.amt); else delete r.amt;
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
      // mốc ngày: đổi ngày / kiểu lặp thì lấy ngày mới; giữ nguyên nếu chỉ sửa tên, ghi chú…
      if (f.due !== oldDue || f.rep !== oldRep || !r.anchor) r.anchor = QG.parseD(f.due).getDate();
    }
    if (!/^(month|nmonth|year)$/.test(r.rep)) delete r.anchor;
    if (p.fromNote) { var nn = QG.byId(D.notes, p.fromNote); if (nn) nn.rem = r.id; }
    if (!save()) return; pop();
    var first = !p.id && D.rems.filter(function (x) { return !x.off; }).length === 1;
    var bf = r.rep !== "km" && (r.before || []).length ? Math.max.apply(null, r.before) : 0, from = bf && r.due ? QG.ymd(QG.addDays(QG.parseD(r.due), -bf)) : "";
    toast("Đã lưu · " + nextMsg(r) + (from && from > QG.ymd(QG.today()) ? " · báo từ " + QG.dmy(from) : "") + (p.fromNote ? " · gắn với ghi chú" : ""));
    if (p.fromDid && (S.drafts || []).some(function (y) { return y.p.did === p.fromDid; }))
      snack("Đã tạo nhắc. Nháp trước đó vẫn được giữ.", [["Mở nháp", function () { A.resumeDraft({ v: p.fromDid }); }], ["Bỏ nháp", function () { forgetDraft(p.fromDid); renderTab(); }]]);
    if (first && Q && !Q.notifOk()) setTimeout(function () { Q.askNotif(); }, 600);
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
    var me0 = moneyErr(top().p.f || {}); if (me0) return toast(me0.msg);
    if (!String(f.name || "").trim()) return toast("Anh nhập tên");
    var a = p.id ? QG.byId(D.assets, p.id) : null, isNew = !a;
    if (!a) { a = { id: QG.uid("a"), type: f.type, created: new Date().toISOString() }; D.assets.push(a); }
    A_FIELDS.forEach(function (k) { var v = f[k]; if (typeof v === "string") v = v.trim(); if (v === "" || v == null || v === 0) delete a[k]; else a[k] = v; });
    if (a.type === "vehicle" && !a.vkind) a.vkind = "moto";
    if (a.type === "device" && !a.wEnd && a.buyDate && +a.wMonths > 0) a.wEnd = QG.ymd(QG.addMonths(QG.parseD(a.buyDate), +a.wMonths));
    if (!save()) return;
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
      if (!save()) return; closeSheet(); refresh();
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
    h += '<div class="f"><label class="lab" for="dref">Số hiệu / số tham chiếu (không bắt buộc)</label><input class="in" id="dref" data-f="refNo" value="' + esc(f.refNo || "") + '" placeholder="Số sổ, số khung, số phiếu BH…" autocomplete="off"></div>';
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
    d.asset = f.asset; d.kind = f.kind; d.title = f.title.trim(); d.expiry = f.expiry || ""; d.note = f.note || ""; d.files = f.files || []; d.refNo = String(f.refNo || "").trim();
    if (!save()) return;
    purgeFiles(p.removed);          // file đã bỏ khỏi hồ sơ → xóa khỏi máy sau khi lưu xong
    pop(); toast("Đã lưu hồ sơ");
  }
  /** Xóa khỏi máy các file không còn mục nào dùng – chỉ gọi SAU khi đã lưu dữ liệu thành công */
  function purgeFiles(names) {
    (names || []).forEach(function (n) { if (n && !fileInUse(n)) try { Q && Q.deleteFile(n); } catch (e) {} });
  }
  function fileInUse(n) {
    var used = false;
    // mọi nơi có tệp đính kèm – thiếu 1 nơi là dọn tệp sẽ xóa nhầm ảnh đang dùng
    ["docs", "exps", "incs", "buys", "notes", "orders", "rcpts", "stockIns", "bizExps", "loans", "lpays"].forEach(function (k) {
      (D[k] || []).forEach(function (d) { (d.files || []).forEach(function (x) { if (x.file === n) used = true; }); });
    });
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
    var row = function (act, t, title, sub, right) {
      return '<button class="item" data-a="' + act + '">' + t + '<div class="grow"><div class="t">' + title + "</div>" + (sub ? '<div class="s">' + sub + "</div>" : "") + "</div>" + (right == null ? '<span class="chev">' + ico("chev", 18) + "</span>" : right) + "</button>";
    };
    var h = "";
    h += '<div class="f"><label class="lab" for="sname">Tên hiển thị ở trang Hôm nay</label><input class="in" id="sname" data-set="name" value="' + esc(D.set.name || "") + '" placeholder="Ví dụ: anh Cường"></div>';
    var th = themeMode(), thName = { light: "Sáng", dark: "Tối", system: "Theo hệ thống" }[th];
    var lock = Q && Q.lockOn(), nok = Q ? Q.notifOk() : true, lb = Q ? Q.lastBackup() : 0, ver = Q ? Q.version() : "web";
    var bkN = Q && Q.bkFiles ? Q.bkFiles() : -1;
    h += bookBanner();
    // 1. Giao diện
    var zp = Q && Q.zoomPref ? Q.zoomPref() : 0, zn = Q && Q.zoomNow ? Q.zoomNow() : 100;
    h += '<div class="cap">Giao diện</div><div class="list">' + row("zoomSheet", tile("book", "#0A7D5F"), "Cỡ chữ", zp ? "" : "Theo cỡ chữ của máy", '<span class="muted">' + zn + '%</span><span class="chev">' + ico("chev", 18) + "</span>") + row("themeSheet", tile(th === "dark" ? "moon" : th === "light" ? "sun" : "phone2", "#5856D6"), "Giao diện", "", '<span class="muted">' + thName + '</span><span class="chev">' + ico("chev", 18) + "</span>") + "</div>";
    // 2. Nhắc & quyền
    h += '<div class="cap">Nhắc việc & quyền</div><div class="list">' +
      row(nok ? "testNotif" : "askNotif", tile("bell", "#FF3B30"), "Thông báo nhắc việc", nok ? "Đang bật · chạm để gửi thử" : "Cần bật quyền – app không báo được nhắc việc. Chạm để bật", nok ? '<span class="badge b-green">Bật</span>' : '<span class="badge b-red">Tắt</span>') +
      '<div class="item">' + tile("bell", "#FF9500") + '<div class="grow"><div class="t">Đổ chuông ngày đến hạn</div><div class="s">Chuông kêu tối đa 2 phút + hiện toàn màn hình, kể cả khi khóa máy</div></div><button class="switch' + (D.set.ring !== "off" ? " on" : "") + '" role="switch" aria-checked="' + (D.set.ring !== "off") + '" aria-label="Đổ chuông" data-a="toggleRing"><i></i></button></div>' +
      (Q && Q.exactOk && !Q.exactOk() ? row("askExact", tile("clock", "#FF3B30"), "Cần bật quyền báo đúng giờ", "Máy đang tắt “Báo thức & lời nhắc” – nhắc có thể trễ. Chạm để bật", '<span class="badge b-red">Tắt</span>') : "") +
      (D.set.ring !== "off" && Q && Q.fsOk && !Q.fsOk() ? row("askFs", tile("phone2", "#FF3B30"), "Cho phép hiện toàn màn hình", "Máy đang chặn – chạm để bật", '<span class="badge b-red">Tắt</span>') : "") +
      (D.set.ring !== "off" ? row("testRing", tile("bell", "#5856D6"), "Thử chuông báo", "Đổ chuông ngay để nghe thử") : "") +
      '<div class="item">' + tile("calendar", "#34C759") + '<div class="grow t">Giờ nhắc mặc định</div><input class="in" type="time" data-set="notifyAt" value="' + esc(D.set.notifyAt || "08:00") + '" style="width:120px;height:36px;background:var(--fill)"></div></div>';
    // 3. Bảo mật
    h += '<div class="cap">Bảo mật</div><div class="list">' +
      '<div class="item">' + tile("lock", "#8E8E93") + '<div class="grow"><div class="t">Khóa app</div><div class="s">Vân tay, khuôn mặt hoặc mật khẩu máy</div></div><button class="switch' + (lock ? " on" : "") + '" role="switch" aria-checked="' + (lock ? "true" : "false") + '" aria-label="Khóa app" data-a="toggleLock"><i></i></button></div>' +
      (lock && Q && Q.showPriv ? '<div class="item">' + tile("lock", "#8E8E93") + '<div class="grow"><div class="t">Hiện số tiền ngoài app</div><div class="s">' + (Q.showPriv() ? "Widget và màn hình khóa đang HIỆN số tiền, tên việc" : "Đang che số tiền, tên khách, tên việc trên widget và màn hình khóa") + '</div></div><button class="switch' + (Q.showPriv() ? " on" : "") + '" role="switch" aria-checked="' + Q.showPriv() + '" aria-label="Hiện số tiền ngoài app" data-a="togglePriv"><i></i></button></div>' : "") + "</div>";
    // 4. Sao lưu & khôi phục
    h += '<div class="cap">Sao lưu & khôi phục</div><div class="list">' +
      row("bkSave", tile("cloud", "#007AFF"), "Sao lưu ngay", lb ? "Gần nhất " + new Date(lb).toLocaleString("vi-VN") + (bkN >= 0 ? " · " + bkN + " ảnh/chứng từ" : "") + " · đã đọc lại kiểm tra" : "Chưa sao lưu lần nào – nên sao lưu ngay", lb ? null : '<span class="badge b-red">Chưa có</span>') +
      row("bkOpen", tile("download", "#34C759"), "Khôi phục từ file sao lưu", "Xem trước số liệu, ảnh rồi mới thay") +
      row("bkHelp", tile("info", "#8E8E93"), "Cách sao lưu & thử khôi phục an toàn", "Mật khẩu, nháp, kiểm tra bản sao lưu") + "</div>";
    // 5. Danh mục · Kinh doanh · Ghi nhanh
    h += '<div class="cap">Quản lý danh mục</div><div class="list">' + row("cats", tile("tag", "#FF2D55"), "Danh mục chi phí", "Thêm, đổi tên, ẩn loại chi phí") + "</div>";
    h += '<div class="cap">Kinh doanh</div>' + '<div class="list">' + row("bizSet", tile("briefcase", "#0A84FF"), "Kinh doanh", D.biz && D.biz.on ? "Đang bật – bán hàng, khách, công nợ, đối soát" : "Đang tắt – bật khi cần ghi bán hàng, công nợ khách") + "</div>";
    h += '<div class="cap">Ghi chi phí nhanh từ mọi nơi</div><div class="list">' +
      row("addTile", tile("receipt", "#0A7D5F"), "Thêm ô vào bảng kéo thông báo", "Đang dùng app nào cũng kéo xuống, chạm “Ghi chi phí”") +
      row("pinShortcut", tile("plus", "#0A7D5F"), "Ghim nút ra màn hình chính", "Hoặc nhấn giữ biểu tượng Quản Gia → Ghi chi phí") +
      row("widgetHelp", tile("grid", "#30B0C7"), "Widget ngoài màn hình chính", "Tổng chi tháng + nút ghi nhanh") + "</div>";
    // 6. Cập nhật & trợ giúp
    h += '<div class="cap">Cập nhật & trợ giúp</div><div class="list">' +
      '<button class="item" data-a="updCheck" id="updRow">' + tile("download", "#0A7D5F") + '<div class="grow"><div class="t">' + (updInfo && updInfo.available ? "Cập nhật lên " + esc(updInfo.latest) : "Kiểm tra cập nhật") + '</div><div class="s" id="updTxt">Phiên bản ' + esc(ver) + "</div></div>" + (updInfo && updInfo.available ? '<span class="badge b-red">Mới</span>' : '<span class="chev">' + ico("chev", 18) + "</span>") + "</button>" + row("help", tile("book", "#5856D6"), "Hướng dẫn sử dụng", "Ngắn gọn theo từng tính năng") + row("whatsNew", tile("sparkle", "#FF9500"), "Có gì mới", "Các thay đổi theo phiên bản") + "</div>";
    if (updInfo && updInfo.available && updInfo.notes) h += '<div class="card small" style="white-space:pre-wrap;line-height:1.45">' + esc(updInfo.notes) + "</div>";
    h += '<div class="small muted" style="text-align:center;line-height:1.6;padding:6px 0">Quản Gia ' + esc(ver) + ' · tác giả Tom Tom<br>Bản chính thức chỉ tải từ github.com/trancuong1982/QuanGia (nút Kiểm tra cập nhật ở trên)<br>Dữ liệu chỉ lưu trên máy của anh, không gửi đi đâu.</div>';
    return layer("Cài đặt", "", h);
  };
  /* ---------- Hướng dẫn · Có gì mới · Sao lưu an toàn ---------- */
  var HELP = [
    ["Ghi chi, ghi thu", "receipt", ["Bấm + hoặc nút mic. Chỉ cần số tiền, loại và ngày; phần nâng cao (chia nhiều tháng, ảnh, ghi chú) mở khi cần.", "Gõ số kiểu 850k, 1,5tr, 1tr5 đều được. “1.500 triệu” là mơ hồ – app sẽ hỏi lại.", "Khoản trả trước cho nhiều tháng: tiền thực chi chỉ tính tháng trả; “Chi phí tính cho tháng” chia đều các tháng."]],
    ["Lịch thu chi", "calendar", ["Thu – Chi › Lịch: số theo ngày thực trả / thực nhận. Chạm một ngày để xem các khoản và tổng của ngày đó.", "Ghi từ màn ngày: form điền sẵn đúng ngày, lưu xong quay lại đúng ngày đó."]],
    ["Nhắc việc", "bell", ["Quá hạn / Hôm nay / Sắp tới. Việc có tiền (hóa đơn): bấm “Đã trả” để ghi khoản chi. Việc không có tiền: “Đã xong” – không tạo khoản chi.", "Thông báo cần quyền của máy; nếu tắt, Cài đặt sẽ báo “Cần bật quyền”."]],
    ["Tài sản & hồ sơ", "house", ["Nhà, xe, thiết bị: bảo hành, giấy tờ, việc sắp hạn, lịch sử chi.", "Xe: km và mức tiêu hao chỉ tính từ các lần ghi đã phát sinh; km giảm bất thường sẽ được báo."]],
    ["Sổ vay & cho vay", "loan", ["Tôi cho vay / Tôi đi vay tính riêng. Gốc vay/cho vay không phải thu/chi – chỉ tiền lãi mới tính.", "Tất toán không ghi thêm tiền. Miễn lãi không được làm lãi xác nhận thấp hơn lãi đã nhận."]],
    ["Kinh doanh (bật khi cần)", "briefcase", ["Cài đặt › Kinh doanh › Bật. Sổ kinh doanh tách hẳn sổ gia đình.", "Ghi bán → Nhận tiền → app áp vào đơn (gợi ý đơn cũ trước, anh chọn lại được). Tiền dư là trả trước của khách.", "Nhắc nợ / đối soát: xuất PDF, ảnh Zalo, có QR khi còn phải chuyển; app không tự gửi."]],
    ["Bảo mật", "lock", ["Khóa app bằng vân tay/khuôn mặt/mật khẩu máy. Khi khóa, widget và màn hình khóa che số tiền, tên việc (có thể chọn hiện).", "Cập nhật chỉ nhận bản chính thức từ github.com/trancuong1982/QuanGia, có kiểm mã SHA-256 và chữ ký."]]
  ];
  PAGES.help = function () {
    return layer("Hướng dẫn sử dụng", "", HELP.map(function (x) {
      return '<div class="card"><div class="row" style="gap:10px;align-items:center">' + tile(x[1], "#0A7D5F") + "<b>" + esc(x[0]) + '</b></div><ul class="small" style="margin:8px 0 0 18px;padding:0;line-height:1.55">' + x[2].map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>";
    }).join("") + '<button class="btn out" data-a="bkHelp">Sao lưu & khôi phục an toàn</button>');
  };
  var NEWS = [
    ["2.13", ["Cài đặt nhóm lại: Giao diện, Nhắc & quyền, Bảo mật, Sao lưu (hiện lần sao lưu gần nhất), Danh mục, Kinh doanh, Cập nhật.", "Thêm Hướng dẫn sử dụng, Có gì mới.", "Lịch ngày: thêm Chênh lệch; nút Ghi thu điền đúng ngày.", "Chi tiết khách: một nút chính theo tình trạng (Nhận tiền / Cấn trả trước / Xử lý hoàn / Ghi bán).", "Nút bấm tối thiểu 44px, dễ chạm hơn."]],
    ["2.12", ["Khôi phục sao lưu an toàn: xem trước, tắt ngang vẫn giữ trọn dữ liệu cũ, từ chối file hỏng.", "Sổ hỏng không bị ghi đè; có xuất bản cứu hộ.", "Cập nhật chỉ nhận tệp chính thức (SHA-256 + chữ ký).", "Phân bổ phiếu đã hoàn, Thu ròng sau hoàn, lọc khách, QR cũ khi đã trả đủ, miễn lãi hồi tố, km tương lai."]],
    ["2.11.2", ["Chặn áp tiền trùng trong quá khứ; nháp cũ không ghi đè đơn đã đổi; QR trả một phần."]],
    ["2.11.1", ["Khóa xóa đơn có điều chỉnh/đối soát; điều chỉnh không sửa kỳ đã chốt."]],
    ["2.11", ["Sửa ngày không hợp lệ, lịch thu chi, sổ vay, đối soát đã phát hành."]]
  ];
  PAGES.whatsNew = function () {
    return layer("Có gì mới", "Đang dùng " + (Q ? Q.version() : "web"), NEWS.map(function (x) {
      return '<div class="card"><b>Quản Gia ' + esc(x[0]) + '</b><ul class="small" style="margin:8px 0 0 18px;padding:0;line-height:1.55">' + x[1].map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>";
    }).join(""));
  };
  PAGES.bkHelp = function () {
    var L = ["Sao lưu ngay: chọn Google Drive hoặc thư mục máy. App ghi xong sẽ ĐỌC LẠI file để kiểm tra rồi mới báo “Đã sao lưu”.",
      "Mật khẩu (khuyên dùng vì có giấy tờ cá nhân) mã hóa toàn bộ file. QUÊN MẬT KHẨU LÀ KHÔNG MỞ LẠI ĐƯỢC – ghi lại ở nơi an toàn.",
      "File sao lưu gồm sổ, ảnh, chứng từ, PDF đối soát. KHÔNG gồm bản nháp đang nhập dở (nháp chỉ ở trên máy này).",
      "Khôi phục: app mở và kiểm tra file trước (ngày, phiên bản, số khoản, khách, công nợ, số ảnh), anh xem rồi mới bấm Khôi phục. File hỏng / sai mật khẩu: dữ liệu hiện tại giữ nguyên.",
      "Sau khôi phục: nhắc việc và widget theo sổ mới; nháp của sổ cũ được cất riêng để xem / sao chép.",
      "Thử khôi phục an toàn: dùng một máy khác (hoặc máy mượn) cài Quản Gia, khôi phục file sao lưu và so số liệu – không thử trên máy đang dùng thật."];
    return layer("Sao lưu & khôi phục an toàn", "", '<div class="card"><ol class="small" style="margin:0 0 0 18px;padding:0;line-height:1.6">' + L.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ol></div>" +
      '<div class="grid2"><button class="btn" data-a="bkSave">Sao lưu ngay</button><button class="btn out" data-a="bkOpen">Khôi phục</button></div>');
  };
  A.help = function () { push("help", {}); };
  A.whatsNew = function () { push("whatsNew", {}); };
  A.bkHelp = function () { closeSheet(); push("bkHelp", {}); };
  PAGES.cats = function () {
    var h = '<div class="tiny muted" style="padding:0 4px;line-height:1.5">Bấm vào từng loại để đổi tên, đổi nhóm, gộp hoặc xóa. Trước khi đổi, app báo rõ ảnh hưởng tới các khoản chi, lịch nhắc và ngân sách.</div>';
    h += QG.GROUPS.map(function (g) {
      var cs = D.cats.filter(function (c) { return c.g === g.id; });
      return '<div class="f"><div class="row between" style="padding-right:4px"><div class="cap" style="margin:0">' + esc(g.name) + '</div><button class="link" data-a="addCat" data-v="' + g.id + '">+ Thêm</button></div><div class="list">' + (cs.length ? cs.map(function (c) {
        var u = catUsage(c);
        return '<button class="item" data-a="catSheet" data-v="' + c.id + '">' + catTile(c) + '<div class="grow"><div class="t' + (c.hidden ? " muted" : "") + '">' + esc(c.name) + (c.hidden ? " (đã ẩn)" : "") + '</div><div class="s">' + esc(u.n ? u.n + " khoản · " + QG.fmtShort(u.sum) : "Chưa dùng") + (u.rems.length ? " · " + u.rems.length + " lịch nhắc" : "") + (u.buds.length ? " · " + u.buds.length + " ngân sách" : "") + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
      }).join("") : '<div class="item"><div class="grow s muted">Chưa có loại nào</div></div>') + "</div></div>";
    }).join("");
    return layer("Danh mục chi phí", "", h);
  };
  function catGoneMark(c) { var k = c.g + "|" + c.name; if (QG.DEF_CATS.some(function (x) { return x[0] + "|" + x[1] === k; }) && D.set.catGone.indexOf(k) < 0) D.set.catGone.push(k); }
  /** Mọi thứ đang dùng 1 loại chi */
  function catUsage(c) {
    var ex = D.exps.filter(function (e) { return e.cat === c.id; }), sum = 0, withAsset = 0;
    ex.forEach(function (e) { sum += +e.amt || 0; if (e.asset) withAsset++; });
    return { n: ex.length, sum: sum, withAsset: withAsset, exps: ex, rems: D.rems.filter(function (r) { return r.cat === c.id; }), buds: (D.budgets || []).filter(function (b) { return b.cat === c.id; }), flags: c.fuel || c.odo };
  }
  function usageText(u) {
    var b = [];
    if (u.n) b.push(u.n + " khoản chi (" + QG.fmt(u.sum) + "đ)" + (u.withAsset ? ", trong đó " + u.withAsset + " khoản gắn xe/nhà/thiết bị/người" : ""));
    if (u.rems.length) b.push(u.rems.length + " lịch nhắc");
    if (u.buds.length) b.push(u.buds.length + " ngân sách");
    return b.length ? b.join(" · ") : "chưa dùng ở đâu";
  }
  A.catSheet = function (d) {
    var c = QG.byId(D.cats, d.v); if (!c) return;
    var u = catUsage(c), g = QG.group(c.g);
    var h = '<div class="small muted" style="line-height:1.5">Nhóm <b>' + esc(g.name) + "</b> · đang dùng: " + esc(usageText(u)) + '</div><div class="list">' +
      '<button class="item" data-a="sheetFn" data-v="ren">' + tile("pencil", "#0A7D5F") + '<div class="grow"><div class="t">Đổi tên</div><div class="s">Các khoản cũ tự hiện tên mới</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="grp">' + tile("grid", "#007AFF") + '<div class="grow"><div class="t">Chuyển sang nhóm khác</div><div class="s">Báo cáo theo nhóm sẽ đổi theo</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="merge">' + tile("arrows", "#AF52DE") + '<div class="grow"><div class="t">Gộp vào loại khác</div><div class="s">Chuyển hết khoản chi, lịch nhắc, ngân sách sang loại kia rồi xóa loại này</div></div></button>' +
      (u.n ? '<button class="item" data-a="sheetFn" data-v="hide">' + tile("x", "#8E8E93") + '<div class="grow"><div class="t">' + (c.hidden ? "Hiện lại" : "Ẩn khỏi danh sách chọn") + '</div><div class="s">Giữ nguyên lịch sử</div></div></button>' : "") +
      '<button class="item" data-a="sheetFn" data-v="del">' + tile("trash", "#FF3B30") + '<div class="grow"><div class="t">Xóa loại</div><div class="s">' + (u.n || u.rems.length || u.buds.length ? "Đang được dùng – app sẽ hỏi chuyển sang loại nào trước" : "Chưa dùng – xóa ngay") + "</div></div></button></div>";
    sheet(c.name, h, {
      ren: function () { closeSheet(); A.renCat({ v: c.id }); },
      grp: function () { closeSheet(); catMoveGroup(c); },
      merge: function () { closeSheet(); catPickTarget(c, "merge"); },
      hide: function () { closeSheet(); c.hidden = !c.hidden; if (!save()) return; refresh(); toast(c.hidden ? "Đã ẩn – lịch sử vẫn giữ" : "Đã hiện lại"); },
      del: function () { closeSheet(); catDelete(c); }
    });
  };
  /** Đổi nhóm: báo ảnh hưởng (gắn tài sản, theo dõi xăng/km) rồi mới đổi */
  function catMoveGroup(c) {
    var hs = {}, h = '<div class="list">' + QG.GROUPS.filter(function (g) { return g.id !== c.g; }).map(function (g) {
      hs[g.id] = function () {
        closeSheet();
        var u = catUsage(c), G = QG.group(g.id), notes = [], badAsset = u.exps.filter(function (e) { var a = QG.byId(D.assets, e.asset); return a && G.at && a.type !== G.at; }).length;
        notes.push("Báo cáo theo nhóm: " + (u.n ? u.n + " khoản (" + QG.fmt(u.sum) + "đ) chuyển từ “" + QG.group(c.g).name + "” sang “" + G.name + "”" : "không có khoản nào"));
        if (badAsset) notes.push(badAsset + " khoản đang gắn tài sản không thuộc nhóm mới – vẫn giữ liên kết cũ để không mất dữ liệu");
        if (c.fuel || c.odo) notes.push("Loại này đang theo dõi xăng/số km – ra khỏi nhóm Xe sẽ không hỏi số km nữa");
        if (G.at && !G.opt) notes.push("Nhóm mới yêu cầu chọn " + (QG.TYPES[G.at] ? QG.TYPES[G.at].name.toLowerCase() : "tài sản") + " khi ghi khoản mới");
        confirmBox("Chuyển “" + c.name + "” sang nhóm “" + G.name + "”?\n• " + notes.join("\n• "), "Chuyển nhóm", function () {
          catGoneMark(c); c.g = g.id; if (!G.at || G.at !== "vehicle") { delete c.fuel; delete c.odo; }
          if (!save()) return; closeSheet(); refresh(); toast("Đã chuyển sang nhóm " + G.name);
        });
      };
      return '<button class="item" data-a="sheetFn" data-v="' + g.id + '">' + tile(g.icon, g.color) + '<div class="grow t">' + esc(g.name) + "</div></button>";
    }).join("") + "</div>";
    sheet("Chuyển “" + c.name + "” sang nhóm", h, hs);
  }
  /** Chọn loại đích để gộp / chuyển trước khi xóa */
  function catPickTarget(c, why) {
    var hs = {}, h = '<div class="small muted">' + (why === "merge" ? "Gộp “" + esc(c.name) + "” vào loại:" : "Loại “" + esc(c.name) + "” đang dùng ở: " + esc(usageText(catUsage(c))) + ". Chuyển sang loại nào trước khi xóa?") + "</div>";
    QG.GROUPS.forEach(function (g) {
      var cs = D.cats.filter(function (x) { return x.g === g.id && x.id !== c.id && !x.hidden; });
      if (!cs.length) return;
      h += '<div class="cap" style="margin-bottom:-6px">' + esc(g.name) + '</div><div class="list">' + cs.map(function (x) {
        hs[x.id] = function () { closeSheet(); catMergeInto(c, x); };
        return '<button class="item" data-a="sheetFn" data-v="' + x.id + '">' + catTile(x) + '<div class="grow t">' + esc(x.name) + "</div></button>";
      }).join("") + "</div>";
    });
    sheet(why === "merge" ? "Gộp vào loại" : "Chuyển rồi xóa", h, hs);
  }
  function catMergeInto(c, x) {
    var u = catUsage(c);
    confirmBox("Chuyển " + usageText(u) + " từ “" + c.name + "” sang “" + x.name + "” (nhóm " + QG.group(x.g).name + ") rồi xóa “" + c.name + "”?" + (QG.group(x.g).id !== QG.group(c.g).id ? "\nBáo cáo theo nhóm sẽ đổi theo." : ""), "Chuyển & xóa", function () {
      u.exps.forEach(function (e) { e.cat = x.id; });
      u.rems.forEach(function (r) { r.cat = x.id; });
      u.buds.forEach(function (b) { b.cat = x.id; });
      catGoneMark(c); D.cats = D.cats.filter(function (y) { return y.id !== c.id; });
      if (!save()) return; closeSheet(); refresh(); toast("Đã chuyển sang “" + x.name + "” và xóa loại cũ");
    });
  }
  function catDelete(c) {
    var u = catUsage(c);
    if (u.n || u.rems.length || u.buds.length) {
      // không xóa dây chuyền: đề xuất chuyển sang loại khác hoặc ẩn
      return sheet("Loại đang được dùng", '<div class="small" style="line-height:1.5">“' + esc(c.name) + "” đang dùng ở: <b>" + esc(usageText(u)) + "</b>. Xóa thẳng sẽ làm các khoản này mất loại, nên app đề xuất:</div><div class=\"list\">" +
        '<button class="item" data-a="sheetFn" data-v="move"><div class="grow"><div class="t">Chuyển sang loại khác rồi xóa</div><div class="s">Khoản chi, lịch nhắc, ngân sách chuyển theo – không mất dữ liệu</div></div></button>' +
        (u.n ? '<button class="item" data-a="sheetFn" data-v="hide"><div class="grow"><div class="t">Ẩn thay vì xóa</div><div class="s">Giữ nguyên lịch sử, không hiện khi chọn loại</div></div></button>' : "") +
        '<button class="item" data-a="sheetFn" data-v="no"><div class="grow"><div class="t">Không xóa</div></div></button></div>', {
        move: function () { closeSheet(); catPickTarget(c, "del"); },
        hide: function () { closeSheet(); c.hidden = true; if (!save()) return; refresh(); toast("Đã ẩn – lịch sử vẫn giữ"); },
        no: function () { closeSheet(); }
      });
    }
    confirmBox("Xóa loại “" + c.name + "”? Loại này chưa được dùng ở đâu.", "Xóa", function () {
      catGoneMark(c); D.cats = D.cats.filter(function (y) { return y.id !== c.id; }); if (!save()) return; closeSheet(); refresh(); toast("Đã xóa loại");
    }, true);
  }

  function promptBox(title, label, val, fn, type) {
    sheet(title, '<div class="f"><label class="lab" for="pv">' + esc(label) + '</label><input class="in" id="pv" type="' + (type || "text") + '" value="' + esc(val || "") + '"></div><button class="btn" data-a="sheetFn" data-v="ok">Xong</button>', {
      ok: function () { var v = $("#pv").value; closeSheet(); fn(v); }
    });
    setTimeout(function () { var i = $("#pv"); if (i) i.focus(); }, 80);
  }

  /* =============================== hành động =============================== */
  // (A khai báo ở đầu file)
  A.tab = function (d) { S.stack = []; renderTop(); if (d.v !== S.tab) S.month = QG.ym(new Date()); setTab(d.v); };
  A.thisMonth = function () { S.month = QG.ym(new Date()); renderTab(); };
  A.goStats = function () { S.month = QG.ym(new Date()); S.moneyView = "stats"; setTab("money"); };
  A.goExps = function () { S.month = QG.ym(new Date()); S.moneyView = "book"; setTab("money"); };
  A.moneyView = function (d) { S.moneyView = d.v; renderTab(); };
  A.remView = function (d) { S.remView = d.v; renderTab(); };
  A.docsAll = function () { S.aFilter = "docs"; S.stack = []; renderTop(); setTab("assets"); };
  A.addSheet = function () {
    sheet("Ghi nhanh", '<div class="addtop"><button class="btn" data-a="sheetFn" data-v="exp">' + ico("receipt", 22) + 'Ghi chi</button><button class="btn tint" data-a="sheetFn" data-v="inc">' + ico("cash", 22) + 'Ghi thu</button><button class="btn out" data-a="sheetFn" data-v="rem">' + ico("bell", 22) + "Đặt nhắc</button></div>" +
      '<div class="cap" style="margin:4px 0 -6px;padding:0 4px">Khác</div><div class="list">' + [["voice", "mic", "#0A84FF", "Nói để ghi", "Nói “đi chợ 200 nghìn”, “nhắc đóng tiền điện ngày 20”…"], ["buy", "bag", "#A2845E", "Mua sắm lớn", "Nhà, xe, thiết bị: giá mua, cọc, các đợt trả"], ["note", "pencil", "#FF9500", "Ghi chú", "Gõ hoặc nói – chuyển thành nhắc việc khi cần"], ["doc", "doc", "#30B0C7", "Hồ sơ giấy tờ", "Chụp cà vẹt, sổ hồng, phiếu bảo hành…"], ["asset", "grid", "#FF9500", "Tài sản", "Nhà, xe, thiết bị, thành viên"]].map(function (x) {
        return '<button class="item" data-a="sheetFn" data-v="' + x[0] + '">' + tile(x[1], x[2]) + '<div class="grow"><div class="t">' + x[3] + '</div><div class="s">' + x[4] + '</div></div><span class="chev">' + ico("chev", 18) + "</span></button>";
      }).join("") + "</div>" + (A.addSheetExtra ? A.addSheetExtra() : ""), {
      voice: function () { closeSheet(); A.voice(); },
      exp: function () { closeSheet(); A.newExp({}); },
      rem: function () { closeSheet(); A.newRem({}); },
      note: function () { closeSheet(); A.newNote(); },
      inc: function () { closeSheet(); A.newInc({}); },
      buy: function () { closeSheet(); A.newBuy({}); },
      doc: function () {
        closeSheet();
        if (!D.assets.length) { toast("Thêm tài sản trước để gắn hồ sơ"); return A.newAsset({}); }
        var h = '<div class="list">' + D.assets.map(function (a) { return '<button class="item" data-a="sheetFn" data-v="' + a.id + '">' + assetTile(a) + '<div class="grow t">' + esc(a.name) + "</div></button>"; }).join("") + "</div>", hs = {};
        D.assets.forEach(function (a) { hs[a.id] = function () { closeSheet(); A.newDoc({ asset: a.id }); }; });
        sheet("Hồ sơ của…", h, hs);
      },
      asset: function () { closeSheet(); A.newAsset({}); }
    });
  };
  /** Quay lại / Hủy: form đang nhập dở thì hỏi Tiếp tục / Giữ nháp / Bỏ nháp, không bỏ ngầm */
  A.back = function () { var t = top(); if (t && isDirty(t)) return draftPrompt("back", t); pop(); };
  A.sheetClose = closeSheet;
  A.sheetFn = function (d) { var f = sheetCb[d.v]; if (f) f(); };
  A.settings = function () { push("settings"); };
  A.month = function (d) { S.month = QG.ymAdd(S.month, +d.v); renderTab(); };
  A.pickMonth = function (d) { S.month = d.v; renderTab(); };
  A.statMode = function (d) { S.statMode = d.v; renderTab(); };
  A.statBy = function (d) { S.statBy = d.v; renderTab(); };
  A.aFilter = function (d) { S.aFilter = d.v; renderTab(); };
  A.eFilter = function (d) { S.eFilter = d.v; renderTab(); };
  A.scope = function (d) { S.scope = d.v; renderTab(); };
  /* ---- chọn nhiều khoản → chuyển chuyến / đưa về thường nhật (có Hoàn tác) ---- */
  function selItem(e) {
    var on = S.sel && S.sel[e.id];
    return expItem(e, false).replace('data-a="editExp"', 'data-a="selExp"').replace('<button class="item"', '<button class="item' + (on ? " picked" : "") + '"').replace(/^(<button[^>]*>)/, "$1" + radioBox(on));
  }
  function selBar() {
    if (!S.sel || S.stack.length || S.tab !== "money" || (S.moneyView || "book") !== "book") { var o = $("#selbar"); if (o) o.remove(); return; }
    var ids = Object.keys(S.sel).filter(function (k) { return S.sel[k] && QG.byId(D.exps, k); }), sum = 0;
    ids.forEach(function (k) { sum += +QG.byId(D.exps, k).amt; });
    var b = $("#selbar"); if (!b) { b = document.createElement("div"); b.id = "selbar"; document.body.appendChild(b); }
    b.innerHTML = '<div class="grow"><b>' + ids.length + " khoản</b> · " + QG.fmt(sum) + ' đ</div><button class="btn sm ghost" data-a="selAll">' + (ids.length && S.selVisible && ids.length >= S.selVisible.length ? "Bỏ chọn" : "Chọn hết") + '</button><button class="btn sm" data-a="selMove"' + (ids.length ? "" : " disabled") + ">Chuyển…</button>";
  }
  A.selMode = function () { S.sel = S.sel ? null : {}; S.bookMode = "paid"; renderTab(); };
  A.selExp = function (d) { S.sel[d.v] = !S.sel[d.v]; renderTab(); };
  A.selDay = function (d) {
    var ids = (S.selVisible || []).filter(function (id) { var e = QG.byId(D.exps, id); return e && e.date === d.v; });
    var all = ids.every(function (id) { return S.sel[id]; });
    ids.forEach(function (id) { S.sel[id] = !all; }); renderTab();
  };
  A.selAll = function () {
    var vis = S.selVisible || [], all = vis.length && vis.every(function (id) { return S.sel[id]; });
    vis.forEach(function (id) { S.sel[id] = !all; }); renderTab();
  };
  A.selMove = function () {
    var ids = Object.keys(S.sel || {}).filter(function (k) { return S.sel[k] && QG.byId(D.exps, k); });
    if (!ids.length) return;
    var hs = {}, ts = (D.trips || []).slice().sort(function (a, b) { return a.from < b.from ? 1 : -1; });
    var h = '<div class="list"><button class="item" data-a="sheetFn" data-v="to_">' + tile("home", "#8E8E93") + '<div class="grow t">Đưa về Thường nhật</div></button>' + ts.map(function (t) {
      return '<button class="item" data-a="sheetFn" data-v="to_' + t.id + '">' + tripTile(t) + '<div class="grow"><div class="t">' + esc(t.name) + '</div><div class="s">' + esc(tripDates(t)) + "</div></div></button>";
    }).join("") + "</div>";
    [""].concat(ts.map(function (t) { return t.id; })).forEach(function (tid) { hs["to_" + tid] = function () { closeSheet(); moveConfirm(ids, tid); }; });
    sheet("Chuyển " + ids.length + " khoản sang…", h, hs);
  };
  function moveConfirm(ids, tid) {
    var t = tid ? QG.byId(D.trips, tid) : null, dest = t ? "“" + t.name + "”" : "Thường nhật";
    var ch = ids.filter(function (id) { var e = QG.byId(D.exps, id); return e && (e.trip || "") !== tid; });
    var sum = 0; ch.forEach(function (id) { sum += +QG.byId(D.exps, id).amt; });
    if (!ch.length) return toast("Các khoản đã chọn đều đang ở " + dest);
    var h = '<div class="card" style="display:flex;flex-direction:column;gap:6px"><div style="font-size:17px;font-weight:700">' + ch.length + " khoản · " + money(sum) + '</div><div class="small">Chuyển sang <b>' + esc(dest) + "</b>" +
      (ch.length < ids.length ? " (" + (ids.length - ch.length) + " khoản đã ở đó, giữ nguyên)" : "") + '</div></div><div class="tiny muted" style="line-height:1.5">Chỉ đổi nhóm. Ngày trả, số tiền, ảnh hóa đơn và lịch nhắc giữ nguyên.</div>' +
      '<div class="grid2"><button class="btn ghost" data-a="sheetClose">Hủy</button><button class="btn" data-a="sheetFn" data-v="ok">Chuyển</button></div>';
    sheet("Xác nhận chuyển", h, {
      ok: function () {
        var before = lastGood;
        ch.forEach(function (id) { var e = QG.byId(D.exps, id); if (!e) return; if (tid) e.trip = tid; else delete e.trip; });
        if (!save()) return;
        var after = lastGood;
        closeSheet(); S.sel = null; renderTab();
        snack("Đã chuyển " + ch.length + " khoản (" + QG.fmt(sum) + "đ) sang " + dest, [["Hoàn tác", function () { undoTo(before, after, [], "Đã hoàn tác – " + ch.length + " khoản về lại nhóm cũ"); }]]);
      }
    });
  }
  A.statOpen = function (d) {
    var k = d.v, id = k.slice(2), filter, title;
    if (k[0] === "t") {
      if (id === "-") { title = "Thường nhật"; filter = function (e) { return !(e.trip && QG.byId(D.trips, e.trip)); }; }
      else return push("trip", { id: id });
    } else if (k[0] === "a") { title = QG.assetName(D, id); filter = function (e) { return QG.ownerOf(D, e) === id; }; }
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
      return '<button class="opt" data-a="sheetFn" data-v="' + x[0] + '">' + tile(x[0] === "vehicle" ? "moto" : x[0], ACOL[x[0]], true) + '<div class="grow"><b>' + x[1] + '</b><div class="s">' + x[2] + "</div></div></button>";
    }).join(""), (function () { var o = {}; ["house", "vehicle", "device", "member"].forEach(function (t) { o[t] = function () { closeSheet(); push("assetForm", { f: { type: t, vkind: "moto" } }); }; }); return o; })());
  };
  A.editAsset = function (d) {
    var a = QG.byId(D.assets, d.v), f = { type: a.type };
    A_FIELDS.forEach(function (k) { f[k] = a[k] != null ? a[k] : ""; });
    push("assetForm", { id: a.id, f: f });
  };
  A.saveAsset = saveAsset;
  /** Xóa tài sản: xem trước hậu quả; GIỮ giấy tờ + ảnh (chuyển sang Giấy tờ chung) và mọi khoản chi đã ghi; có Hoàn tác */
  A.delAsset = function () {
    var id = top().p.id, a = QG.byId(D.assets, id);
    var ne = D.exps.filter(function (e) { return e.asset === id; }).length, nr = D.rems.filter(function (r) { return r.asset === id; }).length;
    var ds = D.docs.filter(function (x) { return x.asset === id; }), nf = ds.reduce(function (t, x) { return t + (x.files || []).length; }, 0);
    var kids = D.assets.filter(function (x) { return x.house === id; }).length;
    var L = [];
    if (nr) L.push("Xóa " + nr + " lịch nhắc của “" + a.name + "”");
    if (ds.length) L.push("Giữ " + ds.length + " giấy tờ" + (nf ? " (" + nf + " ảnh/tệp)" : "") + " – chuyển sang Giấy tờ chung, không mất");
    if (ne) L.push("Giữ " + ne + " khoản chi đã ghi – vẫn tính trong thống kê, chỉ bỏ gắn tài sản");
    if (kids) L.push(kids + " thiết bị đang thuộc nhà này sẽ thành thiết bị không gắn nhà");
    if (a.photo) L.push("Xóa ảnh đại diện của mục này");
    sheet("Xóa “" + a.name + "”?", '<div class="small" style="line-height:1.55">' + (L.length ? "<ul style=\"margin:0 0 0 18px;padding:0\">" + L.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "Mục này chưa có dữ liệu liên quan.") + "</div>" +
      '<button class="btn danger" data-a="sheetFn" data-v="ok">Xóa ' + esc(a.name) + '</button><button class="btn ghost" data-a="sheetFn" data-v="no">Không xóa</button>', {
      no: function () { closeSheet(); },
      ok: function () {
        var before = lastGood;
        D.rems = D.rems.filter(function (r) { return r.asset !== id; });
        D.docs.forEach(function (x) { if (x.asset === id) { x.asset = ""; x.note = (x.note ? x.note + " · " : "") + "Từ " + a.name; } });
        D.exps.forEach(function (e) { if (e.asset === id) e.asset = ""; });
        D.assets.forEach(function (x) { if (x.house === id) delete x.house; });
        D.assets = D.assets.filter(function (x) { return x.id !== id; });
        if (!save()) return;
        closeSheet();
        while (S.stack.length && (top().p.id === id || top().name === "assetForm")) S.stack.pop();
        renderTop(true); renderTab();
        var after = lastGood;                                            // ảnh đại diện chỉ xóa khỏi máy khi anh không hoàn tác (giữ tệp để Hoàn tác trả lại đủ)
        snack("Đã xóa " + a.name + (ds.length ? " · giấy tờ giữ ở Giấy tờ chung" : ""), [["Hoàn tác", function () { undoTo(before, after, [], "Đã khôi phục " + a.name); }]]);
        if (a.photo) setTimeout(function () {                     // hết thời gian Hoàn tác: dọn ảnh đại diện nếu không còn ai dùng
          if (QG.byId(D.assets, id)) return;
          var used = JSON.stringify(D).indexOf('"' + a.photo + '"') >= 0;
          if (!used) purgeFiles([a.photo]);
        }, 10000);
      }
    });
  };
  A.tplSheet = function (d) { tplSheet(d.v); };

  A.newExp = function (d) { push("exp", { f: newExpDraft({ asset: d.asset || "" }) }); };
  A.editExp = function (d) {
    var e = QG.byId(D.exps, d.v);
    if (!e) return;
    var r = e.rem ? QG.byId(D.rems, e.rem) : null;
    var f = { amt: e.amt, g: QG.catOf(D, e.cat).g, cat: e.cat, asset: e.asset || "", date: e.date, multi: !!(e.from || e.to), from: e.from || e.date.slice(0, 7), to: e.to || e.from || QG.ymAdd(e.date.slice(0, 7), 2),
      note: e.note || "", price: e.fuel ? e.fuel.price : 0, odo: e.odo || 0, files: (e.files || []).slice(), remOn: false, remRep: "month", remDate: "", before: r ? (r.before || [3]).slice() : [3], done: {}, donePer: {}, linkTo: "", trip: e.trip && QG.byId(D.trips, e.trip) ? e.trip : "", tripAuto: false, buy: e.buy && QG.byId(D.buys, e.buy) ? e.buy : "", buyPart: e.buyPart || "" };
    if (e.fx) { f.fxOn = true; f.fxTouched = true; f.fxCur = e.fx.cur; f.fxAmt = fmtDec(e.fx.amt); f.fxRate = e.fx.rate ? fmtDec(e.fx.rate) : ""; f.fxRateCur = e.fx.cur; if (e.fx.est) f.amt = 0; }
    push("exp", { id: e.id, f: f });
  };
  A.saveExp = saveExp;
  A.delExp = function () {
    var id = top().p.id, e0 = QG.byId(D.exps, id), rfs = e0 ? refundsOf(e0) : [];
    if (rfs.length) {
      // không xóa ngầm khoản hoàn: anh chọn cách xử lý liên kết
      var tot = 0; rfs.forEach(function (x) { tot += +x.amt; });
      return sheet("Khoản chi này có khoản hoàn", '<div class="small" style="line-height:1.5">“' + esc(expTitle(e0)) + "” có " + rfs.length + " khoản hoàn tiền (tổng " + QG.fmt(tot) + " đ). Xóa khoản gốc thì khoản hoàn sẽ:</div>" +
        '<div class="list"><button class="item" data-a="sheetFn" data-v="both"><div class="grow"><div class="t">Xóa cả khoản hoàn</div><div class="s">Nếu khoản chi này ghi nhầm</div></div></button>' +
        '<button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Giữ tiền đã nhận, chuyển thành Thu đột xuất</div><div class="s">Tính vào Thực thu, không còn giảm chi ròng</div></div></button>' +
        '<button class="item" data-a="sheetFn" data-v="cancel"><div class="grow"><div class="t">Không xóa</div></div></button></div>', {
        both: function () { closeSheet(); doDelExp(id, "both"); },
        keep: function () { closeSheet(); doDelExp(id, "keep"); },
        cancel: function () { closeSheet(); }
      });
    }
    confirmBox("Xóa khoản chi này?", "Xóa", function () { doDelExp(id); }, true);
  };
  function doDelExp(id, refMode) {
    {
      var e = QG.byId(D.exps, id), rr = e && e.rem ? QG.byId(D.rems, e.rem) : null, gone = [];
      if (e && refMode) refundsOf(e).forEach(function (x) {
        if (refMode === "both") { D.incs = D.incs.filter(function (y) { return y !== x; }); (x.files || []).forEach(function (f) { gone.push(f.file); }); (D.buys || []).forEach(function (b) { if (b.cancel && b.cancel.inc === x.id) delete b.cancel; }); }
        else { x.kind = "income"; x.g = "dotxuat"; x.src = ""; x.note = (x.note ? x.note + " · " : "") + "Hoàn cho khoản chi đã xóa: " + expTitle(e); delete x.ref; delete x.buyAct; }
      });
      var shared = rr && D.exps.some(function (x) { return x.id !== id && x.rem === rr.id; });
      if (rr && !shared && rr.exp === id && (!rr.rep || rr.rep === "none")) D.rems = D.rems.filter(function (r) { return r !== rr; });   // lịch lặp / lịch dùng chung vẫn giữ
      D.exps = D.exps.filter(function (x) { return x.id !== id; });
      if (!save()) return;
      purgeFiles((e && e.files || []).map(function (x) { return x.file; }).concat(gone));
      closeSheet(); pop(); toast(refMode === "both" ? "Đã xóa khoản chi và khoản hoàn" : refMode === "keep" ? "Đã xóa khoản chi · tiền hoàn chuyển thành Thu đột xuất" : "Đã xóa");
    }
  }
  A.fset = function (d) {
    var f = top().p.f, k = d.k, v = d.v;
    if (k === "multi" || k === "remOn") v = v === "1";
    f[k] = v;
    if (k === "fxCur") { f[k] = f.fxCur === v ? v : v; f.fxTouched = true; f.fxCur = ""; setFxCur(f, v, QG.byId(D.trips || [], f.trip)); }
    if (k === "g") {
      f.cat = ""; var cs = catsOf(v); if (cs.length === 1) f.cat = cs[0].id;
      var G = QG.group(v), cur = QG.byId(D.assets, f.asset);
      if (G.at && (!cur || cur.type !== G.at)) { var as = assetsFor(v); f.asset = as.length === 1 ? as[0].id : ""; }
      if (!G.at && !G.opt) { /* giữ */ }
    }
    if (k === "cat" && top().name === "exp") {
      var c = QG.catOf(D, v), GG = QG.group(c.g), cur2 = QG.byId(D.assets, f.asset);
      f.g = c.g;
      if (GG.at && !GG.opt && (!cur2 || cur2.type !== GG.at)) { var as2 = assetsFor(c.g); f.asset = as2.length === 1 ? as2[0].id : ""; }
      f.done = {};
    }
    if (k === "asset" && top().name === "exp") f.done = {};
    if ((k === "cat" || k === "asset") && top().name === "exp") fillFuelPrice(f);
    if (k === "remRep" || (k === "multi" && f.remOn)) f.remDate = defRemDate(f);
    if (k === "asset" && top().name === "rem" && v && !f.kmLast) f.kmLast = QG.curOdo(D, v);
    if (k === "rep" && v === "km" && !f.title) f.title = "Thay nhớt";
    if (k === "remOn" && v && !f.remDate) f.remDate = defRemDate(f);
    renderTop(false);
  };
  A.incMore = function () { var p = top().p; p.more = !(p.more !== undefined ? p.more : !!(p.f.src || p.f.note || (p.f.files || []).length)); renderTop(false); };
  A.toggleMore = function () { var p = top().p; p.more = !document.querySelector(".layer #note"); renderTop(false); };
  A.pickCat = function () {
    var f = top().p.f, hs = {};
    var h = "";
    QG.GROUPS.forEach(function (g) {
      var cs = catsOf(g.id);
      h += '<div class="row between" style="margin-bottom:-6px;padding-right:4px"><div class="cap" style="margin:0">' + esc(g.name) + '</div><button class="link" data-a="sheetFn" data-v="add_' + g.id + '">+ Thêm loại</button></div><div class="list">' + cs.map(function (c) {
        hs[c.id] = function () { closeSheet(); A.fset({ k: "cat", v: c.id }); };
        return '<button class="item" data-a="sheetFn" data-v="' + c.id + '">' + catTile(c) + '<div class="grow t">' + esc(c.name) + "</div>" + (c.id === f.cat ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>";
      }).join("") + "</div>";
      hs["add_" + g.id] = function () { closeSheet(); A.addCat({ v: g.id }); };
    });
    h = '<button class="link" data-a="sheetFn" data-v="manage" style="align-self:flex-end;margin:-6px 4px 0">Sửa danh mục…</button>' + h;
    hs.manage = function () { closeSheet(); A.cats(); };
    sheet("Chọn loại chi phí", h, hs);
  };
  A.fdone = function (d) { var f = top().p.f; f.done[d.v] = !f.done[d.v]; renderTop(false); };
  A.addTile = function () {
    var r = Q && Q.addTile ? Q.addTile() : "manual";
    if (r !== "asked") sheet("Thêm ô Ghi chi phí", '<div class="small" style="line-height:1.6">1. Kéo thanh thông báo xuống hết cỡ.<br>2. Bấm biểu tượng bút chì (Sửa).<br>3. Kéo ô <b>Ghi chi phí</b> (Quản Gia) lên khu vực ô đang dùng.<br>Từ đó, đang ở app nào anh cũng kéo xuống và chạm để ghi.</div><button class="btn" data-a="sheetClose">Đã hiểu</button>', {});
  };
  window.onTileResult = function (r) { toast(r === 1 || r === 2 ? "Đã thêm ô Ghi chi phí vào bảng thông báo" : "Chưa thêm ô"); };
  A.pinShortcut = function () {
    var r = Q && Q.pinShortcut ? Q.pinShortcut() : "no";
    if (r !== "asked") toast("Máy chưa hỗ trợ ghim – anh nhấn giữ biểu tượng Quản Gia để thấy “Ghi chi phí”");
  };
  A.widgetHelp = function () {
    sheet("Widget Quản Gia", '<div class="small" style="line-height:1.6">Nhấn giữ chỗ trống trên màn hình chính → <b>Widget</b> → tìm <b>Quản Gia</b>. Có 3 loại: Chi phí tháng, Sắp đến hạn, Thêm chi phí nhanh.</div><button class="btn" data-a="sheetClose">Đã hiểu</button>', {});
  };
  A.fab = function () {
    var t = top(), as = t && t.name === "asset" ? t.p.id : "";
    push("exp", { f: newExpDraft({ asset: as }) });
  };
  A.useLast = function () { var p = top().p; p.f.amt = p.lastAmt; renderTop(false); };
  /** Chọn lịch: khóa luôn mã lịch + kỳ tại thời điểm chọn */
  function pickRem(f, r, period) {
    f.pick = r.id; f.pickTag = QG.doneTag(r); f.donePer = {}; f.donePer[r.id] = period || r.due;
  }
  function unpick(f) { f.pick = ""; f.pickTag = ""; f.donePer = {}; }
  /** Lịch đã đổi kỳ kể từ lúc chọn? */
  function pickStale(f) {
    var r = f.pick ? QG.byId(D.rems, f.pick) : null;
    return !!(r && (r.off || QG.doneTag(r) !== f.pickTag));
  }
  A.fpick = function (d) {
    var f = top().p.f, r = d.v ? QG.byId(D.rems, d.v) : null;
    if (r) pickRem(f, r); else unpick(f);
    renderTop(false);
  };
  A.repick = function () { var f = top().p.f, r = QG.byId(D.rems, f.pick); if (r) pickRem(f, r); renderTop(false); };
  A.fdonePer = function (d) { var f = top().p.f; f.donePer[d.k] = d.v; renderTop(false); };
  /** Thao tác với lịch nhắc đã liên kết – mỗi nút là 1 việc riêng, lưu ngay */
  A.expRem = function (d) {
    var p = top().p, e = QG.byId(D.exps, p.id), r = linkedRem(p);
    if (!e || !r) return;
    if (d.v === "edit") return A.remSheet({ v: r.id });
    if (d.v === "unlink") {
      return confirmBox("Gỡ liên kết khoản chi này khỏi lịch “" + r.title + "”? Lịch nhắc vẫn chạy bình thường.", "Gỡ liên kết", function () {
        var e2 = QG.byId(D.exps, p.id); if (!e2) return;
        delete e2.rem; if (!save()) return; closeSheet(); renderTop(false); toast("Đã gỡ liên kết – lịch nhắc vẫn bật");
      });
    }
    if (d.v === "off") {
      return confirmBox("Tắt lịch “" + r.title + "”? App sẽ không nhắc nữa (các khoản chi vẫn giữ nguyên).", "Tắt lịch", function () {
        var r2 = QG.byId(D.rems, r.id); if (!r2) return;
        turnOff(r2); if (!save()) return; closeSheet(); renderTop(false); toast("Đã tắt lịch nhắc");
      }, true);
    }
    if (d.v === "on") { reEnable(r); if (!save()) return; renderTop(false); toast("Đã bật lại · lần tới " + QG.dmy(r.due)); }
  };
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
      var dup = D.cats.filter(function (x) { return QG.norm(x.name) === QG.norm(v); })[0];
      if (dup && dup.g === g) { toast("Đã có loại “" + dup.name + "” – em chọn loại đó"); var t0 = top(); if (t0 && t0.name === "exp") A.fset({ k: "cat", v: dup.id }); return; }
      var c = { id: QG.uid("c"), g: g, name: v };
      D.cats.push(c); if (!save()) return;
      var t = top(); if (t && t.name === "exp") { A.fset({ k: "cat", v: c.id }); return; }
      refresh();
    });
  };
  A.renCat = function (d) {
    var c = QG.byId(D.cats, d.v);
    promptBox("Đổi tên", "Tên mới", c.name, function (v) {
      v = String(v || "").trim(); if (!v || v === c.name) return;
      var dup = D.cats.filter(function (x) { return x.id !== c.id && x.g === c.g && QG.norm(x.name) === QG.norm(v); })[0];
      if (dup) return toast("Nhóm này đã có loại “" + dup.name + "” – dùng Gộp nếu muốn nhập chung");
      catGoneMark(c); c.name = v; if (!save()) return; refresh(); toast("Đã đổi tên · " + (catUsage(c).n ? "các khoản cũ hiện tên mới" : "chưa có khoản nào"));
    });
  };
  A.hideCat = function (d) {
    var c = QG.byId(D.cats, d.v), used = D.exps.some(function (e) { return e.cat === c.id; });
    if (used) c.hidden = !c.hidden; else D.cats = D.cats.filter(function (x) { return x !== c; });
    if (!save()) return; refresh();
  };
  A.cats = function () { push("cats"); };

  A.pickRemAsset = function () {
    var f = top().p.f, h = '<button class="opt' + (!f.asset ? " on" : "") + '" data-a="sheetFn" data-v="none">' + tile("bell", "#FF3B30") + '<div class="grow"><b>Việc riêng</b><div class="s">Không gắn với mục nào</div></div></button>', hs = {
      none: function () { f.asset = ""; if (f.rep === "km") f.rep = "none"; closeSheet(); renderTop(false); }
    };
    ["house", "vehicle", "device", "member"].forEach(function (t) {
      var list = D.assets.filter(function (x) { return x.type === t; });
      if (!list.length) return;
      h += '<div class="cap" style="margin-bottom:-6px">' + QG.TYPES[t].many + '</div><div class="list">' + list.map(function (x) {
        hs[x.id] = function () { f.asset = x.id; if (!f.kmLast) f.kmLast = QG.curOdo(D, x.id); if (f.rep === "km" && x.type !== "vehicle") f.rep = "none"; closeSheet(); renderTop(false); };
        return '<button class="item" data-a="sheetFn" data-v="' + x.id + '">' + assetTile(x) + '<div class="grow t">' + esc(x.name) + "</div>" + (x.id === f.asset ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>";
      }).join("") + "</div>";
    });
    sheet("Liên quan đến", h, hs);
  };
  A.pickRemCat = function () {
    var f = top().p.f, hs = { none: function () { f.cat = ""; closeSheet(); renderTop(false); } };
    var h = '<button class="opt' + (!f.cat ? " on" : "") + '" data-a="sheetFn" data-v="none">' + tile("x", "#8E8E93") + "<b>Không có chi phí</b></button>";
    QG.GROUPS.forEach(function (g) {
      var cs = catsOf(g.id);
      if (!cs.length) return;
      h += '<div class="cap" style="margin-bottom:-6px">' + esc(g.name) + '</div><div class="list">' + cs.map(function (c) {
        hs[c.id] = function () { f.cat = c.id; if (!f.title) f.title = "Đóng " + c.name.toLowerCase(); closeSheet(); renderTop(false); };
        return '<button class="item" data-a="sheetFn" data-v="' + c.id + '">' + catTile(c) + '<div class="grow t">' + esc(c.name) + "</div>" + (c.id === f.cat ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>";
      }).join("") + "</div>";
    });
    sheet("Loại chi phí liên quan", h, hs);
  };
  A.newRem = function (d) { push("rem", { f: newRemDraft({ asset: d.asset || "" }) }); };
  A.remList = function () { S.stack = []; renderTop(); setTab("rems"); };
  function reEnable(r) {
    r.off = false; delete r.closed; delete r.offAt;
    if (r.rep === "none" || r.rep === "km" || !r.due) return;
    if (MONTHLY[r.rep] && r.rep !== "week" && !r.anchor) r.anchor = QG.anchorOf(r);
    var t = QG.today(), guard = 0, n;
    while (QG.parseD(r.due) < t && guard++ < 400 && (n = QG.advance(r, t))) r.due = QG.ymd(n);
  }
  /** Bấm "Đã xong" cho 1 lịch. Luôn lấy lịch từ dữ liệu đang lưu (sau lỗi lưu, dữ liệu được nạp lại).
   *  Quá hạn từ 2 kỳ trở lên thì hỏi đã xong đến kỳ nào. */
  A.remDone = function (rid) {
    var r = QG.byId(D.rems, rid);
    if (!r || r.off) { closeSheet(); refresh(); return; }
    if (r.rep === "km") {
      closeSheet();
      promptBox("Đã làm ở bao nhiêu km?", "Số km đồng hồ lúc làm", QG.fmt(QG.curOdo(D, r.asset)), function (v) {
        var x = QG.byId(D.rems, rid); if (!x) return;
        x.kmLast = digits(v) || QG.curOdo(D, x.asset); if (!save()) return; closeSheet(); refresh(); toast("Lần tới ở " + QG.fmt(x.kmLast + x.kmEvery) + " km");
      });
      return;
    }
    var ps = duePeriods(r);
    if (ps.length < 2) return remFinish(rid, r.due);
    var hs = {}, hh = '<div class="small muted" style="line-height:1.5">“' + esc(r.title) + "” đang quá hạn " + ps.length + ' kỳ. Anh đã xong đến kỳ nào?</div><div class="list">';
    ps.forEach(function (x, i) {
      hs["p" + i] = function () { remFinish(rid, x); };
      var nx = QG.ymd(QG.advance(r, null, x)), late = QG.parseD(nx) < QG.today();
      hh += '<button class="item" data-a="sheetFn" data-v="p' + i + '"><div class="grow"><div class="t">Xong đến kỳ ' + QG.dmy(x) + (i === ps.length - 1 ? " (kỳ gần nhất)" : "") +
        '</div><div class="s">' + (late ? "Còn kỳ " + QG.dmy(nx) + " quá hạn" : "Lần tới: " + QG.dmy(nx)) + "</div></div></button>";
    });
    sheet("Chọn kỳ đã xong", hh + "</div>", hs);
  };
  /** Hoàn tất đúng 1 lần cho kỳ `period`. Nếu kỳ đó đã được ghi nhận (lịch đã qua kỳ) thì không chuyển thêm. */
  function remFinish(rid, period) {
    var r = QG.byId(D.rems, rid);
    if (!r) { closeSheet(); return; }
    if (r.off || (period && r.due && r.due > period && r.rep !== "lunarYear" && r.rep !== "lunarMonth")) {
      closeSheet(); refresh(); toast("Kỳ này đã được ghi nhận trước đó"); return;
    }
    var per0 = period || r.due, once = !r.rep || r.rep === "none";
    markDone(r, null, null, period && period !== r.due ? period : null);
    if (!save()) return;                         // lỗi: hộp thoại vẫn mở, bấm lại sẽ lấy lịch đang lưu
    r = QG.byId(D.rems, rid);
    closeSheet(); refresh();
    var m = nextMsg(r);
    toast(once || r.off ? "Đã xong · " + r.title : "Đã ghi xong kỳ " + QG.dmy(per0) + " · " + m);
    if (!r.cat) return;
    var c = QG.catOf(D, r.cat);
    sheet("Ghi chi phí luôn?", '<div class="row">' + catTile(c, true) + '<div class="grow"><b>' + esc(c.name) + '</b><div class="small muted">' + esc(r.title + (r.asset ? " · " + QG.assetName(D, r.asset) : "")) +
      '</div></div></div><div class="tiny muted">Lịch đã chuyển kỳ – ghi chi phí ở đây chỉ lưu số tiền và gắn vào đúng lịch này, không chuyển kỳ thêm.</div><div class="grid2"><button class="btn ghost" data-a="sheetClose">Để sau</button><button class="btn" data-a="sheetFn" data-v="go">Ghi chi phí</button></div>', {
      go: function () { closeSheet(); var x = QG.byId(D.rems, rid); if (!x) return; var f2 = newExpDraft({ cat: x.cat, asset: x.asset, note: x.title, linkTo: rid }); f2.trip = ""; f2.tripAuto = false; f2.fxOn = false; applyRemBuy(f2, x); push("exp", { fromRem: rid, skipRem: rid, f: f2 }); }
    });
  }
  A.remSheet = function (d) {
    var rid = d.v, r = QG.byId(D.rems, rid);
    if (!r) return;
    var s = QG.remStatus(D, r);
    var h = '<div class="card"><b>' + esc(r.title) + '</b><div class="small muted">' + esc((r.asset ? QG.assetName(D, r.asset) + " · " : "") + (r.off ? remOffText(r) : s.sub)) + "</div>" + (r.note ? '<div class="small" style="margin-top:6px">' + esc(r.note) + "</div>" : "") + "</div>";
    if (!r.off) h += '<button class="btn" data-a="sheetFn" data-v="done">' + ico("check", 18) + (r.rep === "none" ? "Đã xong" : "Đã xong – nhắc lần tới") + "</button>";
    if (r.off) h += '<button class="btn" data-a="sheetFn" data-v="on">' + (isDoneClosed(r) ? "Nhắc lại" : "Bật lại lịch") + "</button>";
    h += '<div class="grid' + (r.off ? "2" : "3") + '"><button class="btn ghost" data-a="sheetFn" data-v="edit">Sửa</button>' + (r.off ? "" : '<button class="btn ghost" data-a="sheetFn" data-v="off">Tắt lịch</button>') + '<button class="btn danger" data-a="sheetFn" data-v="del">Xóa</button></div>';
    if (!r.off && r.rep !== "none") h += '<div class="tiny muted" style="text-align:center">“Đã xong” = đã làm/đã trả kỳ này. “Tắt lịch” = không nhắc nữa.</div>';
    sheet("Nhắc việc", h, {
      done: function () { A.remDone(rid); },
      off: function () {
        confirmBox("Tắt lịch “" + r.title + "”? App sẽ không nhắc nữa. Lịch chuyển sang mục “Đã tắt”, không tính là đã trả.", "Tắt lịch", function () {
          var x = QG.byId(D.rems, rid); if (!x) return; turnOff(x); if (!save()) return; closeSheet(); refresh(); toast("Đã tắt lịch nhắc");
        }, true);
      },
      on: function () { var x = QG.byId(D.rems, rid); if (!x) return; reEnable(x); if (!save()) return; closeSheet(); refresh(); },
      edit: function () {
        closeSheet();
        var x = QG.byId(D.rems, rid); if (!x) return;
        var f = newRemDraft({});
        ["title", "asset", "cat", "rep", "due", "every", "ld", "lm", "kmEvery", "kmLast", "time", "note", "buy", "buyPart", "amt"].forEach(function (k) { if (x[k] != null) f[k] = x[k]; });
        f.before = (x.before || [1]).slice();
        push("rem", { id: rid, f: f });
      },
      del: function () {
        D.rems = D.rems.filter(function (x) { return x.id !== rid; });
        D.exps.forEach(function (e) { if (e.rem === rid) delete e.rem; });
        if (!save()) return; closeSheet(); refresh(); toast("Đã xóa nhắc việc");
      }
    });
  };
  A.saveRem = saveRem;
  A.delRem = function () {
    var id = top().p.id;
    D.rems = D.rems.filter(function (x) { return x.id !== id; });
    D.exps.forEach(function (e) { if (e.rem === id) delete e.rem; });
    if (!save()) return; pop(); toast("Đã xóa nhắc việc");
  };
  A.openUp = function (d) {
    if (d.k === "rem") return A.remSheet({ v: d.v });
    if (d.k === "warranty") return push("asset", { id: d.v.slice(1) });
    if (d.k === "doc") return A.openDoc({ v: d.v.slice(1) });
  };

  A.newDoc = function (d) {
    var a = QG.byId(D.assets, d.asset), k = QG.DOC_KINDS[a.type][0];
    push("doc", { f: { asset: a.id, kind: k, title: k, expiry: "", files: [], note: "", refNo: "" } });
  };
  A.openDoc = function (d) {
    var x = QG.byId(D.docs, d.v);
    if (!x) return;
    push("doc", { id: x.id, f: { asset: x.asset, kind: x.kind, title: x.title, expiry: x.expiry || "", files: (x.files || []).slice(), note: x.note || "", refNo: x.refNo || "" } });
  };
  A.docKind = function (d) { var f = top().p.f; var auto = !f.title || QG.DOC_KINDS.vehicle.concat(QG.DOC_KINDS.house, QG.DOC_KINDS.device, QG.DOC_KINDS.member).indexOf(f.title) >= 0; f.kind = d.v; if (auto) f.title = d.v; renderTop(false); };
  A.saveDoc = saveDoc;
  A.delDoc = function () {
    var id = top().p.id;
    confirmBox("Xóa hồ sơ này cùng các ảnh/file của nó?", "Xóa", function () {
      var x = QG.byId(D.docs, id);
      D.docs = D.docs.filter(function (y) { return y.id !== id; });
      if (!save()) return;
      purgeFiles((x.files || []).map(function (f) { return f.file; }));
      closeSheet(); pop(); toast("Đã xóa hồ sơ");
    }, true);
  };

  /* file & ảnh */
  var fileTarget = null;
  A.addFile = function (d) {
    if (!Q) return toast("Chọn ảnh chỉ dùng được trên điện thoại");
    fileTarget = { name: top().name, ctx: d.v };
    sheet("Thêm ảnh / file", '<button class="opt" data-a="sheetFn" data-v="camera">' + tile("camera", "#8E8E93") + '<b>Chụp ảnh</b></button><button class="opt" data-a="sheetFn" data-v="image">' + tile("image", "#34C759") + '<b>Chọn ảnh có sẵn</b></button><button class="opt" data-a="sheetFn" data-v="any">' + tile("doc", "#FF3B30") + "<b>Chọn file PDF</b></button>", {
      camera: function () { closeSheet(); Q.pickFile("f" + Date.now(), "camera"); },
      image: function () { closeSheet(); Q.pickFile("f" + Date.now(), "image"); },
      any: function () { closeSheet(); Q.pickFile("f" + Date.now(), "any"); }
    });
  };
  A.devPhoto = function () {
    if (!Q) return toast("Chọn ảnh chỉ dùng được trên điện thoại");
    fileTarget = { name: "devPhoto", id: top().p.id };
    sheet("Ảnh thiết bị", '<button class="opt" data-a="sheetFn" data-v="camera">' + tile("camera", "#8E8E93") + '<b>Chụp ảnh</b></button><button class="opt" data-a="sheetFn" data-v="image">' + tile("image", "#34C759") + "<b>Chọn ảnh có sẵn</b></button>", {
      camera: function () { closeSheet(); Q.pickFile("p", "camera"); }, image: function () { closeSheet(); Q.pickFile("p", "image"); }
    });
  };
  window.onFile = function (req, f, err) {
    if (err) return toast(err);
    if (!f || !fileTarget) return;
    var x = { file: f.file, mime: f.mime, name: f.name };
    if (fileTarget.name === "devPhoto") {
      var a = QG.byId(D.assets, fileTarget.id);
      if (a) { var old = a.photo; a.photo = f.file; if (!save()) return; if (old && !fileInUse(old)) try { Q.deleteFile(old); } catch (e) {} }
      refresh(); return;
    }
    var t = top();
    if (t && t.name === fileTarget.name && t.p.f) { t.p.f.files = (t.p.f.files || []).concat([x]); renderTop(false); }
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
  var VOICE_FORMS = { exp: 1, inc: 1, rem: 1, note: 1 };
  A.voice = function () {
    closeSheet();
    var t = top(); S.voiceInto = t && VOICE_FORMS[t.name] ? t : null;     // đang ở form nào thì nói để điền vào form đó
    if (!Q) {
      promptBox("Thử nhập như khi nói", "Câu nói", "Đổ xăng 80 nghìn, giá 25 nghìn một lít, đồng hồ 12.450 km", function (v) { window.onVoice(v); });
      return;
    }
    Q.voice();
  };
  function incDraftFrom(r) {
    var t = QG.ymd(new Date()), d = r.date ? QG.ymd(r.date) : t;
    return { kind: r.ikind || "income", amt: r.amt || 0, date: d > t ? t : d, g: r.g || "dotxuat", src: r.src || "", note: "", files: [], ref: "", tpl: false, tplId: "", buyAct: "" };
  }
  /** Điền kết quả nghe được vào form chi – dùng chung cho form mới và form đang mở. Không tự lưu. */
  function voiceToExp(p, r, keepAmt) {
    var f = p.f, got = [], td = QG.ymd(new Date());
    p.vErr = r.amtErr || ""; p.vBad = r.badDate || ""; p.vFuture = "";
    if (r.amt != null && !keepAmt) { f.amt = r.amt; delete f.amtRaw; got.push("số tiền"); }
    if (r.fx) { f.fxOn = true; f.fxTouched = true; setFxCur(f, r.fx.cur, QG.byId(D.trips || [], f.trip)); f.fxAmt = fmtDec(r.fx.amt); if (!keepAmt) { f.amt = 0; delete f.amtRaw; } got.push("số " + r.fx.cur); }
    var sug = V.suggest(D, r.text || "", 4);
    p.sugg = sug.map(function (x) { return x.cat.id; });
    // 2 loại đứng đầu sát điểm nhau ở 2 nhóm khác nhau → không tự chọn, để người dùng chạm chọn
    var amb = sug.length > 1 && sug[1].score >= sug[0].score * 0.85 && sug[0].cat.g !== sug[1].cat.g;
    if (r.cat && !amb) { f.cat = r.cat; f.g = QG.catOf(D, r.cat).g; got.push("loại chi"); p.newCat = ""; }
    else if (!f.cat) { p.newCat = sug.length && sug[0].score >= 8 ? "" : (r.newCat || ""); if (amb) p.vAmb = true; }
    if (r.asset) f.asset = r.asset;
    if (r.odo) { f.odo = r.odo; got.push("số km"); }
    if (r.price) { f.price = r.price; got.push("giá/lít"); }
    if (r.date) { var d = QG.ymd(r.date); if (d <= td) { f.date = d; got.push("ngày"); } else p.vFuture = d; }
    return got;
  }
  function voiceToInc(p, r) {
    var f = p.f, got = [], td = QG.ymd(new Date());
    p.vErr = r.amtErr || ""; p.vBad = r.badDate || ""; p.vFuture = "";
    if (r.amt != null) { f.amt = r.amt; delete f.amtRaw; got.push("số tiền"); }
    if (r.kind === "inc") { f.kind = r.ikind || f.kind; if (f.kind === "income") { f.g = r.g; if (r.src) f.src = r.src; } got.push("nhóm thu"); }
    if (r.date) { var d = QG.ymd(r.date); if (d <= td) { f.date = d; got.push("ngày"); } else p.vFuture = d; }
    return got;
  }
  /** Ngày chưa tới: chi → Cần trả; thu → nhắc ngày nhận (không tính vào thực thu hôm nay) */
  function futurePrompt(r, isInc, inForm) {
    var d = QG.ymd(r.date), amt = r.amt || 0;
    var title = isInc ? "Nhận " + (r.src || incG(r.g || "khac")[1].toLowerCase()) : (r.cat ? QG.catOf(D, r.cat).name : (V.phrase(r.text) || "Khoản cần trả"));
    var h = '<div class="small" style="line-height:1.5">Ngày <b>' + QG.dmy(d) + "</b> chưa tới. " + (isInc ? "Khoản thu chưa nhận không tính vào thực thu hôm nay." : "Khoản chưa trả không ghi vào chi.") + '</div><div class="list">' +
      '<button class="item" data-a="sheetFn" data-v="rem">' + tile("bell", "#FF3B30") + '<div class="grow"><div class="t">' + (isInc ? "Đặt nhắc ngày nhận " : "Tạo khoản Cần trả ngày ") + QG.dmy(d) + '</div><div class="s">' + esc(title) + (amt ? " · " + QG.fmt(amt) + "đ" : "") + "</div></div></button>" +
      '<button class="item" data-a="sheetFn" data-v="now">' + tile(isInc ? "cash" : "receipt", "#0A7D5F") + '<div class="grow"><div class="t">' + (isInc ? "Đã nhận rồi – ghi hôm nay" : "Đã trả rồi – ghi hôm nay") + "</div></div></button></div>";
    sheet("Ngày chưa tới", h, {
      rem: function () {
        closeSheet();
        var fromDid = "";
        if (inForm) {                                   // KHÔNG xóa form đang nhập: cất thành nháp riêng, chỉ bỏ khi anh tự bỏ
          var t0 = top(); stashDraft(t0); fromDid = t0.p.did;
          S.stack.splice(S.stack.indexOf(t0), 1);
        }
        var f = newRemDraft({ title: title, due: d, asset: r.asset || "" }); f.rep = "none";
        if (!isInc && r.cat) { f.cat = r.cat; if (amt) f.amt = amt; }
        push("rem", { f: f, heard: r.text, fromDid: fromDid });
      },
      now: function () {
        closeSheet();
        if (!inForm) { var x = {}; for (var k in r) x[k] = r[k]; x.date = null; return openVoiceNew(x); }
        var t1 = top(), f1 = t1.p.f, td1 = QG.ymd(new Date()), old = f1.date;
        var apply = function () { f1.date = td1; t1.p.vFuture = ""; renderTop(false); toast("Ngày: hôm nay " + QG.dmy(td1) + " – anh kiểm tra rồi Lưu"); };
        if (old && old !== td1 && t1.p.f0 && JSON.parse(t1.p.f0).date !== old) confirmBox("Anh đang chọn ngày " + QG.dmy(old) + ". Đổi sang hôm nay " + QG.dmy(td1) + "?", "Đổi sang hôm nay", apply);
        else apply();
      }
    });
  }
  function openVoiceNew(r) {
    if (r.kind === "inc") { var pi = { f: incDraftFrom(r), heard: r.text }; voiceToInc(pi, r); pi.f.date = pi.f.date > QG.ymd(new Date()) ? QG.ymd(new Date()) : pi.f.date; return push("inc", pi); }
    var fe = newExpDraft({ asset: r.asset }), pe = { f: fe, heard: r.text, neg: r.neg };
    voiceToExp(pe, r); push("exp", pe);
  }
  window.onVoice = function (text) {
    if (text === null) return toast("Máy chưa có nhận dạng giọng nói (cần app Google). Anh nhập tay giúp em.");
    if (!text) return;
    var r = V.parse(D, text), into = S.voiceInto, td = QG.ymd(new Date()); S.voiceInto = null;
    // 1. đang mở form → điền vào chính form đó (chỉ điền nháp, không tự lưu)
    if (into && S.stack.indexOf(into) >= 0 && top() === into) {
      into.p.heard = text;
      if (into.name === "note") {
        var nf = into.p.f, add = r.kind === "note" ? r.text : text;
        nf.text = (nf.text ? nf.text.replace(/\s+$/, "") + (/[.!?]$/.test(nf.text.trim()) ? " " : ". ") : "") + add;
        if (r.kind === "note" && r.due) { nf.due = QG.ymd(r.due); if (r.time) nf.time = r.time; }
        renderTop(false); return toast("Đã thêm vào ghi chú – anh kiểm tra rồi Lưu");
      }
      if (into.name === "rem") {
        var f = into.p.f;
        if (r.kind === "rem") { if (r.title) f.title = r.title; if (r.due) f.due = QG.ymd(r.due); if (r.time) f.time = r.time; }
        else f.title = text.charAt(0).toUpperCase() + text.slice(1);
        if (r.asset) f.asset = r.asset;
        into.p.vBad = r.badDate || "";
        renderTop(false); return toast(r.badDate ? "Ngày " + r.badDate + " không có thật – anh chọn lại ngày" : "Đã điền – anh kiểm tra rồi Lưu");
      }
      var isInc = into.name === "inc", other = isInc ? (r.kind === "exp" && r.sure) : r.kind === "inc";
      if (other) return mismatchPrompt(into, r);
      var got = isInc ? voiceToInc(into.p, r) : voiceToExp(into.p, r);
      renderTop(false);
      if (into.p.vFuture) return futurePrompt(r, isInc, true);
      return toast(r.amtErr ? r.amtErr : r.badDate ? "Ngày " + r.badDate + " không có thật – em giữ ngày cũ" : got.length ? "Đã điền " + got.join(", ") + " – anh kiểm tra rồi Lưu" : "Em chưa nghe ra số tiền – anh nhập giúp");
    }
    // 2. mở form mới; form đang nhập dở được giữ nháp, không mất
    S.stack.forEach(function (x) { if (isDirty(x)) stashDraft(x); });
    S.stack = S.stack.filter(function (x) { return !DRAFTABLE[x.name] && x.name !== "rem"; });
    if (r.kind === "note") return push("note", { f: { text: r.text || "", due: r.due ? QG.ymd(r.due) : "", time: r.time || "", files: [] }, heard: text, vBad: r.badDate || "" });
    if (r.kind === "rem") {
      var pre = { title: r.title, asset: r.asset, time: r.time };
      if (r.due) pre.due = QG.ymd(r.due);
      return push("rem", { f: newRemDraft(pre), heard: text, vBad: r.badDate || "" });
    }
    if (window.QBIZ && QBIZ.curBook && QBIZ.curBook() === "biz" && (r.kind === "exp" || r.kind === "inc")) return askVoiceBook(r, text);
    if (r.date && QG.ymd(r.date) > td) return futurePrompt(r, r.kind === "inc", false);
    openVoiceNew(r);
  };
  /** Mở form sổ Kinh doanh với số tiền + NGÀY đã nghe (ngày đã kiểm không ở tương lai) */
  function openBizVoice(r, text, isInc, amt, dd) {
    if (isInc) { A.newRcpt({}); var t = top(); if (t && t.name === "rcptForm") { if (amt) t.p.f.amt = amt; t.p.f.date = dd; t.p.heard = text; renderTop(false); } }
    else { A.newBizExp(); var t2 = top(); if (t2 && t2.name === "bizExp") { if (amt) t2.p.f.amt = amt; t2.p.f.date = dd; t2.p.heard = text; renderTop(false); } }
    toast("Ngày " + QG.dmy(dd) + (r.badDate ? " (ngày “" + r.badDate + "” không có thật – em giữ hôm nay)" : "") + " – anh kiểm tra rồi Lưu");
  }
  /** Đang ở sổ Kinh doanh: hỏi rõ ghi vào đâu – không tự phát sinh thu gia đình / phiếu thu khách theo phỏng đoán */
  function askVoiceBook(r, text) {
    var amt = r.amt || 0, isInc = r.kind === "inc", td = QG.ymd(new Date());
    var h = '<div class="small" style="line-height:1.5">“' + esc(text) + '”' + (amt ? " · <b>" + QG.fmt(amt) + "đ</b>" : "") + "<br>Anh đang ở <b>Sổ kinh doanh</b>. Ghi vào đâu? (chưa lưu gì – mở form để anh kiểm tra)</div><div class=\"list\">" +
      (isInc ? '<button class="item" data-a="sheetFn" data-v="biz">' + tile("cash", "#0A84FF") + '<div class="grow"><div class="t">Kinh doanh – Nhận tiền khách</div><div class="s">Mở phiếu thu, anh chọn khách / đơn</div></div></button>'
        : '<button class="item" data-a="sheetFn" data-v="biz">' + tile("receipt", "#0A84FF") + '<div class="grow"><div class="t">Kinh doanh – Chi kinh doanh</div><div class="s">Không tính vào chi tiêu gia đình</div></div></button>') +
      '<button class="item" data-a="sheetFn" data-v="fam">' + tile(isInc ? "cash" : "receipt", "#0A7D5F") + '<div class="grow"><div class="t">Sổ gia đình – ' + (isInc ? "Ghi thu" : "Ghi chi") + "</div></div></button></div>";
    sheet("Ghi vào sổ nào?", h, {
      biz: function () {
        closeSheet();
        var dd = r.date ? QG.ymd(r.date) : td;
        if (dd > td) {                                  // ngày chưa tới: KHÔNG ghi tiền, không lặng lẽ đổi thành hôm nay
          return sheet("Ngày " + QG.dmy(dd) + " chưa tới", '<div class="small" style="line-height:1.5">' + (isInc ? "Tiền khách chưa nhận" : "Khoản chi chưa trả") + " không ghi vào sổ cho ngày chưa tới.</div>" +
            '<button class="btn" data-a="sheetFn" data-v="rem">' + ico("bell", 18) + " Đặt nhắc ngày " + QG.dmy(dd) + '</button><button class="btn out" data-a="sheetFn" data-v="today">Thực ra đã ' + (isInc ? "nhận" : "trả") + " – ghi hôm nay</button>", {
            rem: function () { closeSheet(); var f = newRemDraft({ title: (isInc ? "Thu tiền khách" : "Chi kinh doanh") + (amt ? " " + QG.fmt(amt) + "đ" : ""), due: dd }); f.rep = "none"; push("rem", { f: f, heard: text }); },
            today: function () { closeSheet(); var x = {}; for (var k in r) x[k] = r[k]; x.date = null; openBizVoice(x, text, isInc, amt, td); }
          });
        }
        openBizVoice(r, text, isInc, amt, dd);
      },
      fam: function () { closeSheet(); if (r.date && QG.ymd(r.date) > td) return futurePrompt(r, isInc, false); openVoiceNew(r); }
    });
  }
  /** Lời nói ngược loại với form đang mở: hỏi đổi hay giữ. Đang sửa giao dịch cũ: chuyển giao dịch này hay tạo khoản mới. */
  function mismatchPrompt(t, r) {
    var isInc = t.name === "inc", to = isInc ? "khoản chi" : "khoản thu", editing = !!t.p.id;
    var h = '<div class="small" style="line-height:1.5">“' + esc(r.text) + "” nghe như <b>" + to + "</b>, nhưng anh đang ở form " + (isInc ? "Ghi thu" : "Ghi chi") + ".</div><div class=\"list\">";
    if (editing) h += '<button class="item" data-a="sheetFn" data-v="move"><div class="grow"><div class="t">Chuyển giao dịch này thành ' + to + '</div><div class="s">Khoản cũ được thay thế khi anh Lưu – không bị nhân đôi</div></div></button>';
    h += '<button class="item" data-a="sheetFn" data-v="new"><div class="grow"><div class="t">' + (editing ? "Tạo " + to + " mới" : "Đổi sang " + (isInc ? "Ghi chi" : "Ghi thu")) + '</div><div class="s">' + (editing ? "Giữ nguyên giao dịch đang sửa" : "Giữ số tiền và ngày anh đã nhập") + "</div></div></button>" +
      '<button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Giữ là ' + (isInc ? "khoản thu" : "khoản chi") + '</div><div class="s">Chỉ điền số tiền / ngày nghe được</div></div></button></div>';
    sheet("Thu hay chi?", h, {
      move: function () { closeSheet(); flipForm(t, r, "move"); },
      new: function () { closeSheet(); flipForm(t, r, editing ? "new" : "replace"); },
      keep: function () { closeSheet(); var x = {}; for (var k in r) x[k] = r[k]; x.kind = isInc ? "inc" : "exp"; x.cat = ""; x.ikind = null; if (isInc) voiceToInc(t.p, x); else voiceToExp(t.p, x); renderTop(false); }
    });
  }
  /** Đổi form thu ↔ chi. mode: replace (form mới chưa lưu) · new (giữ giao dịch đang sửa, mở khoản mới) · move (chuyển giao dịch đang sửa) */
  function flipForm(t, r, mode) {
    var f = t.p.f, heard = t.p.heard || (r && r.text) || "", toInc = t.name === "exp";
    if (mode === "move") {
      var src = toInc ? QG.byId(D.exps, t.p.id) : QG.byId(D.incs, t.p.id);
      if (src && toInc && (src.rem || src.buy || src.trip || refundsOf(src).length)) return toast("Khoản chi này có liên kết (nhắc việc / hồ sơ mua / chuyến / hoàn tiền) – anh tạo khoản thu mới thay vì chuyển");
      if (src && !toInc && (src.kind === "refund" || src.tpl)) return toast("Khoản thu này có liên kết – anh tạo khoản chi mới thay vì chuyển");
    }
    // giữ đúng số tiền & ngày người dùng đã chỉnh (kể cả ô tiền đã xóa trống)
    var amt = f.amtRaw != null && String(f.amtRaw).trim() === "" ? 0 : (+f.amt || 0), date = f.date, files = mode === "move" ? (f.files || []).slice() : [];
    if (mode !== "new") { S.stack.splice(S.stack.indexOf(t), 1); forgetDraft(t.p.did); }
    if (toInc) {
      var x = r && r.kind === "inc" ? r : { g: "khac", ikind: "income", src: V.phrase(heard) };
      var fi = incDraftFrom(x); fi.amt = amt; fi.date = date; fi.files = files; if (mode === "move") fi.note = f.note || "";
      push("inc", { f: fi, heard: heard, moveFrom: mode === "move" ? { t: "exp", id: t.p.id } : null });
    } else {
      var fe = newExpDraft({ date: date }), c = r && r.cat ? QG.catOf(D, r.cat) : V.guessCat(D, heard, "");
      fe.amt = amt; fe.files = files; if (mode === "move") fe.note = f.note || f.src || "";
      if (c && c.id) { fe.cat = c.id; fe.g = c.g; }
      push("exp", { f: fe, heard: heard, newCat: c ? "" : V.phrase(heard), moveFrom: mode === "move" ? { t: "inc", id: t.p.id } : null });
    }
  }
  /** Nút "Không phải – đây là khoản thu/chi" */
  A.voiceFlip = function () {
    var t = top(); if (!t) return;
    if (t.p.id) return mismatchPrompt(t, { text: t.p.heard || "", kind: t.name === "exp" ? "inc" : "exp" });
    flipForm(t, null, "replace");
  };
  /** Thêm loại chi mới theo lời nói (nhóm Khác) – chỉ khi người dùng bấm đồng ý */
  A.voiceCat = function () {
    var t = top(), nm = String(t.p.newCat || "").trim(); if (!nm) return;
    var ex = D.cats.filter(function (c) { return QG.norm(c.name) === QG.norm(nm); })[0];
    var c = ex || { id: QG.uid("c"), g: "khac", name: nm };
    if (!ex) { D.cats.push(c); if (!save()) return; }
    t.p.newCat = ""; A.fset({ k: "cat", v: c.id });
    toast((ex ? "Đã chọn loại " : "Đã thêm loại ") + "“" + c.name + "” (nhóm " + QG.group(c.g).name + ") – đổi nhóm được trong Sửa danh mục");
  };
  function heardBox(p, isInc) {
    var h = '<div class="info heard"><div class="tiny" style="font-weight:700">Em nghe được</div>“' + esc(p.heard) + "”";
    if (p.vErr) h += '<div class="mhint warnh" style="margin:2px 0">' + esc(p.vErr) + " – em để trống số tiền, anh nhập lại giúp.</div>";
    else if (p.f && !(+p.f.amt > 0) && !p.id) h += '<div class="mhint warnh" style="margin:2px 0">Em chưa nghe được số tiền – anh nhập số vào ô Số tiền. Em không đoán và không tự lưu.</div>';
    if (p.vBad) h += '<div class="mhint bad" style="margin:2px 0">Ngày ' + esc(p.vBad) + " không có thật – em giữ ngày đang chọn, anh kiểm tra lại.</div>";
    if (p.neg) h += '<div class="tiny" style="margin-top:2px">Câu có ý phủ định (“không / chưa …”) – em không tạo khoản thu.</div>';
    if (isInc) h += '<div class="tiny" style="margin-top:4px">Em hiểu là <b>khoản THU</b>. Anh kiểm tra số tiền và nhóm trước khi lưu.</div><button class="link" data-a="voiceFlip">Không phải – đây là khoản chi</button>';
    else {
      h += '<div class="tiny" style="margin-top:4px">' + (p.flipInc ? "Câu này nghe như khoản THU. " : "Em hiểu là <b>khoản CHI</b>. ") + "Anh kiểm tra số tiền và loại chi trước khi lưu.</div>";
      var sg = (p.sugg || []).map(function (id) { return QG.byId(D.cats, id); }).filter(function (c) { return c && !c.hidden; });
      if (sg.length) h += '<div class="tiny" style="font-weight:700;margin-top:4px">' + (p.vAmb && !p.f.cat ? "Có thể là – anh chạm để chọn:" : "Gợi ý theo lời nói:") + '</div><div class="chips vsug">' + sg.map(function (c) {
        return '<button class="chip' + (p.f.cat === c.id ? " sel" : "") + '" data-a="fset" data-k="cat" data-v="' + c.id + '">' + esc(c.name) + '<span class="gnm">' + esc(QG.group(c.g).name) + "</span></button>";
      }).join("") + "</div>";
      if (p.newCat && !p.f.cat) h += '<button class="chip add vcat" data-a="voiceCat">+ Thêm loại “' + esc(p.newCat) + '”</button><div class="tiny muted">Chưa có loại phù hợp – thêm loại mới để sau này lọc riêng, hoặc chọn loại có sẵn bên dưới.</div>';
      h += '<button class="link" data-a="voiceFlip">Không phải – đây là khoản thu</button>';
    }
    return h + "</div>";
  }
  /* khóa, thông báo, sao lưu, cập nhật */
  A.themeSheet = function () {
    var cur = themeMode();
    sheet("Giao diện", '<div class="list">' + [["system", "Theo hệ thống", "phone2", "Tự đổi sáng/tối theo cài đặt của máy"], ["light", "Sáng", "sun", ""], ["dark", "Tối", "moon", ""]].map(function (x) {
      return '<button class="item" data-a="sheetFn" data-v="' + x[0] + '">' + tile(x[2], "#5856D6") + '<div class="grow"><div class="t">' + x[1] + "</div>" + (x[3] ? '<div class="s">' + x[3] + "</div>" : "") + "</div>" + (cur === x[0] ? '<span style="color:var(--pri)">' + ico("check") + "</span>" : "") + "</button>";
    }).join("") + "</div>", (function () {
      var o = {};
      ["system", "light", "dark"].forEach(function (m) { o[m] = function () { try { if (Q) Q.setTheme(m); else localStorage.setItem("qg_theme", m); } catch (e) {} applyTheme(); closeSheet(); refresh(); }; });
      return o;
    })());
  };
  A.toggleLock = function () {
    if (!Q) return;
    var err = Q.setLock(!Q.lockOn());
    if (err) toast(err);
    refresh();
  };
  A.askNotif = function () { if (Q) Q.askNotif(); };
  A.toggleRing = function () { D.set.ring = D.set.ring === "off" ? "on" : "off"; if (!save()) return; refresh(); };
  A.zoomSheet = function () {
    if (!Q || !Q.setZoom) return toast("Chỉ chỉnh được trên điện thoại");
    var cur = Q.zoomPref(), L = [[0, "Theo cỡ chữ của máy (" + Q.zoomNow() + "%)"], [100, "100% – mặc định"], [115, "115%"], [130, "130% – lớn"], [150, "150%"], [175, "175%"], [200, "200% – rất lớn"]], o = {};
    sheet("Cỡ chữ", '<div class="small muted" style="line-height:1.5">Áp dụng ngay cho mọi màn. Số tiền dài sẽ tự xuống dòng, không bị cắt.</div><div class="list">' + L.map(function (x) {
      o["z" + x[0]] = function () { Q.setZoom(x[0]); closeSheet(); setTimeout(refresh, 150); };
      return '<button class="item" data-a="sheetFn" data-v="z' + x[0] + '"><div class="grow t">' + x[1] + "</div>" + (cur === x[0] ? ico("check", 18) : "") + "</button>"; }).join("") + "</div>", o);
  };
  A.togglePriv = function () { if (Q && Q.setShowPriv) { Q.setShowPriv(!Q.showPriv()); schedule(); refresh(); } };
  A.askExact = function () { if (Q && Q.askExact) Q.askExact(); };
  A.askFs = function () { if (Q && Q.askFs) Q.askFs(); };
  A.testRing = function () { if (Q && Q.testRing) { Q.testRing(); toast("Chuông sẽ kêu ngay – bấm Tắt chuông để dừng"); } };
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
  var bkPrev = null;      // bản đang xem trước khi khôi phục
  function bkAsk(r, enc) {
    var msg = "Mở “" + (r.name || "file") + "” để xem trước. Chưa thay dữ liệu nào cho tới khi anh xác nhận.";
    if (enc) {
      sheet("Khôi phục", '<div class="small" style="line-height:1.5">' + esc(msg) + '</div><div class="f"><label class="lab" for="rpw">Mật khẩu của bản sao lưu</label><input class="in" id="rpw" type="password"></div><button class="btn" data-a="sheetFn" data-v="ok">Mở để xem trước</button>', {
        ok: function () { var p = $("#rpw").value; closeSheet(); toast("Đang mở và kiểm tra…"); Q.backupPrepare(p); }
      });
    } else { toast("Đang mở và kiểm tra…"); Q.backupPrepare(""); }
  }
  /** Xem trước bản sao lưu: ngày, phiên bản, số khoản, khách, đơn, công nợ, vay, ảnh; lỗi kiểm tra → không cho khôi phục. */
  function bkPreview(r) {
    var d = null; try { d = JSON.parse(r.data || ""); } catch (e) {}
    var ck = QG.checkBook(d), c = ck.counts, m = r.meta || {};
    if (ck.errs.length) {
      Q.backupDiscard();
      return sheet("Không khôi phục được", '<div class="mhint bad" role="alert">Bản sao lưu không hợp lệ – dữ liệu hiện tại giữ nguyên.</div><div class="small" style="line-height:1.6">' + ck.errs.slice(0, 8).map(esc).join("<br>") + "</div>", {});
    }
    // số liệu xem trước tính bằng ĐÚNG hàm của app trên bản sao (không đụng sổ đang dùng)
    var cp = JSON.parse(JSON.stringify(d)), ar = 0, cr = 0, lout = 0, lin = 0, nOut = 0, nIn = 0, sumE = 0, sumI = 0;
    cp.exps.forEach(function (e) { sumE += +e.amt || 0; }); (cp.incs || []).forEach(function (x) { if (x.kind === "income") sumI += +x.amt || 0; });
    try { if (window.QB && (cp.orders || []).length) { QB.ensure(cp); var t = QB.ar(cp); ar = t.total; cr = t.credit; } } catch (e) {}
    try { if (window.QL && (cp.loans || []).length) { QL.ensure(cp); cp.loans.forEach(function (L) { if (L.void || L.closed) return; var p = QL.prinLeft(cp, L); if (p <= 0) return; if (L.dir === "out") { lout += p; nOut++; } else { lin += p; nIn++; } }); } } catch (e) {}
    var row2 = function (k, v) { return '<div class="kv"><span>' + k + "</span><b>" + v + "</b></div>"; };
    var h = '<div class="small muted" style="margin-bottom:6px">Kiểm tra xong – chưa thay gì. Xem lại rồi mới khôi phục.</div><div class="card small">' +
      row2("Ngày sao lưu", m.ts ? fd(QG.ymd(new Date(m.ts))) + " " + new Date(m.ts).toTimeString().slice(0, 5) : "Không rõ (bản cũ)") +
      row2("Phiên bản app", esc(m.ver || "Không rõ")) + (m.device ? row2("Máy", esc(m.device)) : "") +
      row2("Khoản chi · tổng", (c.exps || 0) + " · " + money(sumE)) + row2("Khoản thu nhập · tổng", (c.incs || 0) + " · " + money(sumI)) +
      row2("Nhắc việc · tài sản · giấy tờ", (c.rems || 0) + " · " + (c.assets || 0) + " · " + (c.docs || 0)) +
      (c.custs || c.orders ? row2("Khách · đơn · phiếu thu", (c.custs || 0) + " · " + (c.orders || 0) + " · " + (c.rcpts || 0)) + row2("Nợ theo đơn", money(ar)) + (cr ? row2("Trả trước chưa cấn", money(cr)) : "") : "") +
      (c.loans ? row2("Cho vay còn gốc", nOut + " khoản · " + money(lout)) + row2("Đi vay còn gốc", nIn + " khoản · " + money(lin)) : "") +
      row2("Ảnh / chứng từ", (r.files || 0) + " tệp" + (r.missing ? ' · <span class="red">thiếu ' + r.missing + "</span>" : " · đủ")) + "</div>" +
      (r.missing ? '<div class="mhint bad" role="alert">Sổ nhắc tới ' + r.missing + " ảnh/chứng từ không có trong bản sao lưu (đã thiếu từ máy cũ). Khôi phục thì các mục đó sẽ không có ảnh.</div>" : "") +
      (ck.warns.length ? '<div class="mhint">' + ck.warns.slice(0, 5).map(esc).join("<br>") + "</div>" : "") +
      '<div class="mhint bad">Toàn bộ dữ liệu hiện tại trên máy (sổ, ảnh, chứng từ) sẽ được thay bằng bản này. Nháp đang dở được cất riêng, không áp vào sổ mới.</div>' +
      '<button class="btn" data-a="sheetFn" data-v="ok">' + (r.missing ? "Vẫn khôi phục (thiếu " + r.missing + " ảnh)" : "Khôi phục bản này") + '</button><button class="btn out" data-a="sheetFn" data-v="bk">Sao lưu dữ liệu hiện tại trước</button><button class="btn ghost" data-a="sheetFn" data-v="no">Hủy</button>';
    bkPrev = r;
    sheet("Xem trước bản sao lưu", h, {
      ok: function () { closeSheet(); toast("Đang khôi phục… không thoát app"); Q.backupCommit(); },
      bk: function () { closeSheet(); Q.backupDiscard(); A.bkSave(); },
      no: function () { closeSheet(); Q.backupDiscard(); toast("Đã hủy – dữ liệu giữ nguyên"); }
    });
  }
  /** Sau khôi phục: nạp lại toàn bộ, đặt lại nhắc/widget theo sổ mới, cất nháp của sổ cũ (không tự áp vào sổ mới). */
  function afterRestore() {
    var n = isolateOldDrafts();                   // bên máy đã tăng thế hệ sổ → nháp cũ được cất riêng
    S.drafts = readDrafts();
    load(); S.stack = []; S.sel = null;
    S.month = QG.ym(new Date()); S.aFilter = "all"; S.eFilter = "all";         // bộ lọc của sổ cũ không còn nghĩa với sổ mới
    schedule();                                   // nhắc/widget theo sổ mới (bên máy đã hủy toàn bộ nhắc cũ)
    renderTop(); setTab("home");
    snack("Đã khôi phục dữ liệu" + (n ? " · " + n + " nháp của sổ trước đã được cất riêng" : ""), n ? [["Xem nháp cũ", function () { A.oldDrafts(); }]] : []);
  }
  A.oldDrafts = function () {
    var a = []; try { a = JSON.parse(localStorage.getItem("qg_drafts_prev") || "[]") || []; } catch (e) {}
    if (!a.length) return toast("Không còn nháp cũ");
    sheet("Nháp của sổ trước", '<div class="small muted" style="line-height:1.5">Nháp tạo trước khi khôi phục – chỉ xem/sao chép nội dung, không áp vào sổ hiện tại.</div><div class="list">' +
      a.map(function (x, i) { return '<div class="item"><div class="grow"><div class="t">' + esc((function () { try { return draftShort(x); } catch (e) { return x.name || "Nháp"; } })()) + '</div></div><button class="btn sm out" data-a="sheetFn" data-v="c' + i + '">Sao chép</button></div>'; }).join("") +
      '</div><button class="btn ghost" data-a="sheetFn" data-v="del">Xóa các nháp cũ</button>', (function () {
        var o = { del: function () { confirmBox("Xóa " + a.length + " nháp cũ? Không lấy lại được.", "Xóa", function () { try { localStorage.removeItem("qg_drafts_prev"); } catch (e) {} closeSheet(); toast("Đã xóa nháp cũ"); }, true); } };
        a.forEach(function (x, i) { o["c" + i] = function () { var t; try { t = draftText(x); } catch (e) { t = JSON.stringify(x.p && x.p.f); } if (Q && Q.copyText) Q.copyText(t); toast("Đã sao chép nội dung nháp"); }; });
        return o;
      })());
  };
  window.onBackup = function (r) {
    if (!r) return;
    if (r.stage === "saved") { toast("Đã sao lưu và đọc lại kiểm tra: " + (r.files || 0) + " file hồ sơ · " + r.where); refresh(); }
    else if (r.stage === "error") toast(r.msg || "Lỗi sao lưu");
    else if (r.stage === "picked") bkAsk(r, r.enc);
    else if (r.stage === "needpw") bkAsk({}, true);
    else if (r.stage === "badpw") { toast("Sai mật khẩu – dữ liệu giữ nguyên"); }
    else if (r.stage === "preview") bkPreview(r);
    else if (r.stage === "restored") afterRestore();
  };
  A.updCheck = function () {
    if (!Q) return;
    if (updInfo && updInfo.available) {
      Q.updDownload(); toast("Đang tải bản cập nhật…");
      clearInterval(updPoll);
      updPoll = setInterval(function () {
        var s = JSON.parse(Q.updState() || "{}"), t = $("#updTxt");
        if (s.p >= 0 && s.p <= 100 && t) t.textContent = "Đang tải " + s.p + "%";
        if (s.p === 101) { clearInterval(updPoll); var r = Q.updInstall(); if (r === "perm") toast("Anh cho phép Quản Gia cài ứng dụng rồi bấm Cập nhật lại"); else if (r !== "ok") toast(r || "Tệp cài không qua kiểm tra – không cài"); }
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
  // đang gõ phím: ẩn nút Nói để không che ô nhập
  document.addEventListener("focusin", function (ev) { if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName) && ev.target.type !== "date" && ev.target.type !== "month") document.body.classList.add("kb"); });
  document.addEventListener("focusout", function () { setTimeout(function () { var a = document.activeElement; if (!a || !/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) document.body.classList.remove("kb"); }, 60); });
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-a]");
    if (!t) return;
    var fn = A[t.getAttribute("data-a")];
    if (!fn) return;
    ev.preventDefault();
    var d = {}; for (var i = 0; i < t.attributes.length; i++) { var at = t.attributes[i]; if (at.name.indexOf("data-") === 0) d[at.name.slice(5)] = at.value; }
    fn(d, t);
  });
  var qT = null;
  document.addEventListener("input", function (ev) {
    var t = ev.target, tp = top();
    if (t.hasAttribute("data-aq")) { S.aq = t.value; clearTimeout(qT); qT = setTimeout(function () { var pos = t.selectionStart; renderTab(); var i = $("#aq"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }, 250); return; }
    if (t.hasAttribute("data-q")) { S.q = t.value; clearTimeout(qT); qT = setTimeout(function () { var pos = t.selectionStart; renderTab(); var i = $("#bq"); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (e) {} } }, 250); return; }
    if (t.hasAttribute("data-set")) { D.set[t.getAttribute("data-set")] = t.value.trim(); if (!save()) return; return; }
    if (!tp || !tp.p.f) return;
    var f = tp.p.f;
    if (t.hasAttribute("data-money")) { moneyInput(t, f, tp, ev); return; }
    var key = t.getAttribute("data-f");
    if (!key) return;
    f[key] = t.hasAttribute("data-num") ? (+t.value || 0) : t.value;
    if (tp.name === "exp" && key === "fxRate") f.fxRateCur = f.fxCur;
    if (tp.name === "exp" && /^fx/.test(key)) updFx(f);
    if (tp.name === "exp" && key === "fxAmt") f.fxTouched = true;
  });
  document.addEventListener("change", function (ev) {
    if (ev.target && ev.target.hasAttribute && ev.target.hasAttribute("data-money")) moneyCommit(ev.target);
    var pe = ev.target; if (pe && pe.parentNode && pe.parentNode.classList && pe.parentNode.classList.contains("pk")) pe.parentNode.querySelector(".pv").textContent = pkText(pe);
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
    if (S.stack.length) { A.back(); return true; }
    if (S.tab !== "home") { setTab("home"); return true; }
    return false;
  };
  function applyDone() {
    if (!Q || !Q.takeDone) return;
    var ids = [];
    try { ids = JSON.parse(Q.takeDone() || "[]"); } catch (e) {}
    // Mỗi mục là "lịch|kỳ". Chỉ hoàn tất khi lịch còn đúng kỳ đó → tín hiệu trùng / bấm 2 lần không nhảy 2 kỳ.
    var n = 0, seen = {};
    ids.forEach(function (raw) {
      raw = String(raw || "");
      if (seen[raw]) return; seen[raw] = 1;
      var i = raw.indexOf("|"), id = i < 0 ? raw : raw.slice(0, i), tag = i < 0 ? "" : raw;
      if (!tag && seen["#" + id]) return; seen["#" + id] = 1;       // bản cũ không có kỳ: mỗi lịch 1 lần
      var r = QG.byId(D.rems, id);
      if (!r || r.off) return;
      if (tag && QG.doneTag(r) !== tag) return;                      // kỳ đó đã được xử lý rồi
      markDone(r); n++;
    });
    if (n) {
      if (!save()) { try { Q.requeueDone && Q.requeueDone(JSON.stringify(ids)); } catch (e) {} return; }   // lưu lỗi: giữ lại để thử lần sau
      toast("Đã đánh dấu xong " + n + " việc từ thông báo");
    }
  }
  var lastHidden = 0;
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) return;
    lastHidden = Date.now();
    S.stack.forEach(function (t) { if (isDirty(t)) saveDraftStore(t); });     // app bị tắt ngầm vẫn còn bản nháp (mọi form đang mở)
  });
  window.onResumeApp = function () {
    if (lastHidden && Date.now() - lastHidden > 10 * 60000) S.month = QG.ym(new Date());   // mở lại sau 10 phút → về tháng hiện tại
    applyDone();
    if (!S.stack.length) renderTab(); else renderTop(false);
  };
  /** Đang có form chi phí nhập dở (đã gõ số tiền, ghi chú, ảnh… hoặc đã sửa khoản cũ)? */
  var DRAFTABLE = { exp: 1, inc: 1, buyForm: 1, note: 1, orderForm: 1, rcptForm: 1, adjForm: 1, loanForm: 1, lpay: 1, rem: 1, bizExp: 1 };
  var LOAN_DRAFT = { loanForm: 1, lpay: 1 };                         // nháp sổ vay: chỉ nằm trong bộ nhớ nháp, không đổi sổ
  function isDirty(t) { return !!(t && DRAFTABLE[t.name] && t.p.f0 && JSON.stringify(cleanF(t.p.f)) !== t.p.f0); }
  function draftOpen() {
    for (var i = S.stack.length - 1; i >= 0; i--) if (isDirty(S.stack[i])) return S.stack[i];
    return null;
  }
  function cleanF(f) { var o = {}; for (var k in f) if (!/^(doneKey|linkC)$/.test(k)) o[k] = f[k]; return o; }
  /* ---- bản nháp: giữ khoản đang nhập dở khi mở bất kỳ lối tắt / thông báo / widget nào ---- */
  var DEST = { newExp: "ghi khoản mới", voice: "nói để ghi khoản mới", newRem: "thêm nhắc việc", stats: "Phân tích chi phí", due: "danh sách nhắc việc",
    today: "Tổng quan", update: "Cài đặt – cập nhật" };
  var DRAFT_KIND = { exp: "Khoản chi", inc: "Khoản thu", buyForm: "Hồ sơ mua", note: "Ghi chú", orderForm: "Đơn bán", rcptForm: "Phiếu thu khách", adjForm: "Điều chỉnh đơn", loanForm: "Khoản vay mới", lpay: "Lần nhận / trả nợ", rem: "Nhắc việc / Cần trả", bizExp: "Chi kinh doanh" };
  var BIZ_DRAFT = { orderForm: 1, rcptForm: 1, adjForm: 1 };
  function draftName(x) { return x && DRAFTABLE[x.name] ? x.name : "exp"; }
  function draftLabel(p, name) {
    var f = p.f;
    if (name === "rem") return (f.title ? f.title : "chưa có tên") + (f.due ? " · " + QG.dmy(f.due) : "") + (f.amt ? " · " + QG.fmt(f.amt) + "đ" : "");
    if (name === "bizExp") return (f.amt ? QG.fmt(f.amt) + "đ" : "chưa có số tiền") + (f.cat ? " · " + f.cat : "");
    if (LOAN_DRAFT[name]) return window.QLUI && QLUI.draftLabel ? QLUI.draftLabel(name, p) : (f.amt || f.tot ? QG.fmt(f.amt || f.tot) + "đ" : "chưa có số tiền");
    if (BIZ_DRAFT[name]) return window.QBIZ && QBIZ.draftLabel ? QBIZ.draftLabel(name, p) : (f.amt || f.total ? QG.fmt(f.amt || f.total) + "đ" : "chưa có số tiền");
    if (name === "note") return (f.text ? "“" + String(f.text).slice(0, 40) + (String(f.text).length > 40 ? "…" : "") + "”" : "chưa có nội dung");
    if (name === "buyForm") return (f.name ? f.name : "chưa đặt tên") + " · " + (f.price ? "giá " + QG.fmt(f.price) + "đ" : "chưa có giá") + ((f.files || []).length ? " · " + f.files.length + " ảnh" : "");
    if (name === "inc") return (f.amt ? "+" + QG.fmt(f.amt) + "đ" : "chưa có số tiền") + " · " + (f.kind === "income" ? incG(f.g)[1] : INC_KIND[f.kind]) + ((f.files || []).length ? " · " + f.files.length + " ảnh" : "");
    return (f.amt ? QG.fmt(f.amt) + "đ" : f.amtRaw ? "“" + f.amtRaw + "”" : "chưa có số tiền") + (f.cat ? " · " + QG.catOf(D, f.cat).name : "") + (f.asset ? " · " + QG.assetName(D, f.asset) : "") + (f.buy && QG.byId(D.buys, f.buy) ? " · " + QG.byId(D.buys, f.buy).name : "");
  }
  function isEditDraft(p, n) { return !!p.id && !LOAN_DRAFT[n]; }   // lpay mang mã khoản vay, nhưng là lần trả MỚI
  function draftTitle(x) { var n = draftName(x); return DRAFT_KIND[n] + (isEditDraft(x.p, n) ? " đang sửa dở" : " đang nhập dở"); }
  /** Ảnh thêm trong lúc nhập (chưa thuộc bản ghi đã lưu) – bỏ nháp thì xóa */
  function draftNewFiles(name, p) {
    var lst = p.id && !LOAN_DRAFT[name] && name !== "adjForm" ? draftSrcList(name) : null, src = lst ? QG.byId(lst, p.id) : null, keep = {};
    if (p.id && !src && name !== "adjForm" && !LOAN_DRAFT[name]) return [];   // không tìm thấy bản gốc: KHÔNG xóa ảnh nào (an toàn hơn để sót tệp)
    ((src && src.files) || []).forEach(function (x) { keep[x.file] = 1; });
    return (p.f.files || []).map(function (x) { return x.file; }).filter(function (fn) { return fn && !keep[fn]; });
  }
  /* Nhiều bản nháp cùng lúc: mỗi form có mã riêng (did), cất thêm không ghi đè bản trước */
  function readDrafts() {
    var a = [];
    try { a = JSON.parse(localStorage.getItem("qg_drafts") || "[]") || []; } catch (e) { a = []; }
    try { var old = JSON.parse(localStorage.getItem("qg_draft") || "null"); if (old && old.p && old.p.f) { if (!old.p.did) old.p.did = QG.uid("dr"); a.push(old); } localStorage.removeItem("qg_draft"); } catch (e) {}
    return a.filter(function (x) { return x && x.p && x.p.f && x.p.did; }).map(function (x) { x.name = draftName(x); return x; });
  }
  function bookGen() { try { return Q && Q.bookGen ? String(Q.bookGen()) : "0"; } catch (e) { return "0"; } }
  var draftGen = null;                              // thế hệ sổ mà nháp đang mở thuộc về (không đọc trực tiếp từ máy khi ghi – tránh lệch giữa lúc khôi phục)
  function writeDrafts(a) { try { localStorage.setItem("qg_drafts", JSON.stringify(a)); localStorage.setItem("qg_drafts_gen", draftGen == null ? bookGen() : draftGen); } catch (e) {} }
  /** Nháp thuộc sổ có thế hệ khác (đã khôi phục sổ khác, kể cả khi app bị tắt giữa chừng) → cất sang "nháp của sổ trước", không áp vào sổ hiện tại */
  function isolateOldDrafts() {
    var g = null; try { g = localStorage.getItem("qg_drafts_gen"); } catch (e) {}
    var cur = bookGen();
    if (g == null) { draftGen = cur; try { localStorage.setItem("qg_drafts_gen", cur); } catch (e) {} return 0; }
    if (g === cur) { draftGen = cur; return 0; }
    var a = readDrafts(), prev = [];
    try { prev = JSON.parse(localStorage.getItem("qg_drafts_prev") || "[]") || []; } catch (e) {}
    if (a.length) { try { localStorage.setItem("qg_drafts_prev", JSON.stringify(prev.concat(a))); } catch (e) {} }
    draftGen = cur;
    try { localStorage.setItem("qg_drafts", "[]"); localStorage.setItem("qg_drafts_gen", cur); } catch (e) {}
    return a.length;
  }
  function saveDraftStore(t) {
    var a = readDrafts().filter(function (x) { return x.p.did !== t.p.did; });
    a.push({ name: t.name, p: t.p, at: Date.now() }); writeDrafts(a);
  }
  function forgetDraft(did) {
    if (!did) return;
    writeDrafts(readDrafts().filter(function (x) { return x.p.did !== did; }));
    S.drafts = (S.drafts || []).filter(function (x) { return x.p.did !== did; });
  }
  /** Cất bản nháp sang một bên (hiện nút "Tiếp tục" trên Tổng quan) */
  function stashDraft(t) {
    t.p.saving = false;
    S.drafts = (S.drafts || []).filter(function (x) { return x.p.did !== t.p.did; });
    S.drafts.push({ name: t.name, p: t.p, at: Date.now() }); saveDraftStore(t);
  }
  function draftPrompt(o, t) {
    t = t || draftOpen();
    var f = t.p.f, nm = t.name, back = o === "back";
    while (top() !== t) S.stack.pop();
    renderTop(false);
    var what = "Anh đang " + (isEditDraft(t.p, nm) ? "sửa dở " : "nhập dở ") + DRAFT_KIND[nm].toLowerCase() + ": " + draftLabel(t.p, nm);
    var h = '<div class="small" style="line-height:1.5">' + esc(what) + '.</div><div class="list">' +
      '<button class="item" data-a="sheetFn" data-v="keep">' + tile("pencil", "#0A7D5F") + '<div class="grow"><div class="t">Tiếp tục nhập</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="stash">' + tile("history", "#007AFF") + '<div class="grow"><div class="t">Giữ nháp và thoát' + (back ? "" : " – mở " + esc(DEST[o] || "trang chính")) + '</div><div class="s">Bấm “Tiếp tục” ở Tổng quan để quay lại – giữ cả ảnh và liên kết</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="drop">' + tile("trash", "#FF3B30") + '<div class="grow"><div class="t">Bỏ nháp' + (back ? "" : ", " + esc(DEST[o] || "mở trang chính")) + '</div><div class="s">Phần đang nhập sẽ không được lưu</div></div></button></div>';
    var after = function () { if (back) { renderTop(true); renderTab(); } else go(o); };
    sheet("Còn nội dung đang nhập dở", h, {
      keep: function () { closeSheet(); },
      stash: function () { closeSheet(); S.stack.splice(S.stack.indexOf(t), 1); stashDraft(t); after(); },
      drop: function () {
        closeSheet(); purgeFiles(draftNewFiles(nm, t.p));
        S.stack.splice(S.stack.indexOf(t), 1); forgetDraft(t.p.did); after();
      }
    });
  }
  /** Bản ghi gốc của nháp, tra ĐÚNG theo loại form (sửa đơn → đơn bán, phiếu thu → phiếu thu, điều chỉnh → đơn gốc, lần trả → khoản vay) */
  function draftSrcList(nm) {
    return { note: D.notes, inc: D.incs, buyForm: D.buys, exp: D.exps, orderForm: D.orders || [], adjForm: D.orders || [], rcptForm: D.rcpts || [], lpay: D.loans || [], rem: D.rems, bizExp: D.bizExps || [] }[nm] || null;
  }
  A.resumeDraft = function (d) {
    var x = (S.drafts || []).filter(function (y) { return y.p.did === d.v; })[0];
    if (!x) return;
    var p = x.p, nm = draftName(x), src = draftSrcList(nm);
    var gone = LOAN_DRAFT[nm] ? !!(window.QLUI && QLUI.draftGone && QLUI.draftGone(nm, p)) : !!(p.id && src && !QG.byId(src, p.id));
    if (!gone && window.QBIZ && QBIZ.draftGone) gone = QBIZ.draftGone(nm, p);       // khách / đơn của nháp đã bị xóa
    var lock = !gone && window.QBIZ && QBIZ.draftLock ? QBIZ.draftLock(nm, p) : "";  // đơn đã khóa / đổi trong lúc giữ nháp
    p.saving = false;
    // không âm thầm xóa / ghi đè nháp: giải thích, cho xem / sao chép phần đã nhập; nháp chỉ rời danh sách khi mở được hoặc anh xác nhận bỏ
    if (gone || lock) return draftTrouble(x, gone ? DRAFT_KIND[nm] + " gốc của nháp này không còn (đã bị xóa)." : lock, !gone);
    S.drafts = S.drafts.filter(function (y) { return y !== x; });
    closeSheet(); S.stack = []; push(nm, p);
  };
  function draftText(x) {
    var nm = draftName(x), f = x.p.f || {}, L = [DRAFT_KIND[nm] + ": " + draftLabel(x.p, nm)];
    (f.items || []).forEach(function (l) { if (l.name || l.item) L.push("• " + (l.name || l.item) + " × " + (l.qty || 0) + " × " + QG.fmt(l.price || 0) + "đ"); });
    ["note", "desc", "date", "due"].forEach(function (k) { if (f[k]) L.push(k + ": " + f[k]); });
    return L.join("\n");
  }
  function draftTrouble(x, why, canOpen) {
    var nm = draftName(x), txt = draftText(x), cmp = window.QBIZ && QBIZ.draftCompare ? QBIZ.draftCompare(nm, x.p) : "", view = window.QBIZ && QBIZ.draftView && nm === "orderForm";
    var h = '<div class="mhint warnh" style="line-height:1.5">' + esc(why) + " Nháp vẫn được giữ – không có gì bị ghi đè.</div>" +
      (cmp || '<div class="card small" style="white-space:pre-line;line-height:1.5">' + esc(txt) + "</div>") + '<div class="list">' +
      (canOpen && view ? '<button class="item" data-a="sheetFn" data-v="cur"><div class="grow"><div class="t" style="font-weight:700">Mở đơn hiện tại</div><div class="s">Xem số mới nhất; sửa lại phần cần</div></div></button><button class="item" data-a="sheetFn" data-v="view"><div class="grow"><div class="t">Xem nháp</div><div class="s">Chỉ xem, không có nút Lưu</div></div></button>' :
        canOpen ? '<button class="item" data-a="sheetFn" data-v="open"><div class="grow"><div class="t">Mở xem phần đã nhập</div></div></button>' : "") +
      '<button class="item" data-a="sheetFn" data-v="copy"><div class="grow"><div class="t">Sao chép nội dung nháp</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="keep"><div class="grow"><div class="t">Giữ nháp</div></div></button>' +
      '<button class="item" data-a="sheetFn" data-v="drop"><div class="grow"><div class="t" style="color:var(--red)">Bỏ nháp…</div></div></button></div>';
    sheet("Chưa mở được nháp", h, {
      open: function () { closeSheet(); S.drafts = (S.drafts || []).filter(function (y) { return y !== x; }); S.stack = []; push(nm, x.p); },
      cur: function () { closeSheet(); S.stack = []; A.openOrder({ v: x.p.id }); },          // nháp vẫn nằm trong danh sách
      view: function () { closeSheet(); S.stack = []; QBIZ.draftView(x); },
      copy: function () { if (window.Q && Q.copyText) Q.copyText(txt); else if (navigator.clipboard) navigator.clipboard.writeText(txt); toast("Đã sao chép nội dung nháp"); },
      keep: function () { closeSheet(); },
      drop: function () { closeSheet(); A.dropDraft({ v: x.p.did }); }
    });
  }
  A.dropDraft = function (d) {
    var x = (S.drafts || []).filter(function (y) { return y.p.did === d.v; })[0];
    if (!x) return;
    confirmBox("Bỏ " + DRAFT_KIND[draftName(x)].toLowerCase() + " đang nhập dở (" + draftLabel(x.p, draftName(x)) + ")?", "Bỏ nháp", function () {
      var p = x.p; purgeFiles(draftNewFiles(draftName(x), p));
      forgetDraft(p.did); closeSheet(); renderTab();
    }, true);
  };
  /** Mở đúng nơi lối tắt yêu cầu */
  function go(o) {
    S.stack = []; renderTop(); S.month = QG.ym(new Date());
    if (o === "update") { push("settings"); A.updCheck(); return; }
    if (o === "stats") { S.moneyView = "stats"; setTab("money"); return; }
    if (o === "due") { setTab("rems"); return; }
    setTab("home");
    if (o === "newExp") A.newExp({});
    else if (o === "newRem") A.newRem({});
    else if (o === "voice") setTimeout(function () { A.voice(); }, 300);
  }
  window.openFrom = function (o) {
    closeSheet(); A.closeViewer();
    if (draftOpen()) return draftPrompt(o);              // mọi lối vào đều hỏi trước, không làm mất khoản đang nhập
    go(o);
  };

  /* =============================== khởi động =============================== */
  load();
  try { console.log("QG_BOOT " + JSON.stringify({ state: bookState, exps: (D.exps || []).length, orders: (D.orders || []).length, loans: (D.loans || []).length, docs: (D.docs || []).length })); } catch (e) {}   // dòng kiểm cài đè (không có dữ liệu riêng tư, chỉ số đếm)
  var isoN = isolateOldDrafts();
  setTimeout(function () {                        // KIỂM QUY TẮC khi mở (sau khi hiện màn đầu): liên kết, tiền ở mọi mốc, trường bắt buộc – chỉ báo, không khóa
    if (bookState) return;
    try { var rk = QG.checkBook(D); bookRules = rk.errs; if (bookRules.length && S.tab === "home" && !S.stack.length) renderTab(); } catch (e) {}
  }, 800);
  S.drafts = readDrafts(); writeDrafts(S.drafts);
  if (isoN) setTimeout(function () { snack(isoN + " nháp của sổ trước (trước lần khôi phục) đã được cất riêng", [["Xem", function () { A.oldDrafts(); }]]); }, 600);
  applyDone();
  setTab("home");
  schedule();
  try {
    if (Q) {
      var o = Q.takeOpen();
      if (o) window.openFrom(o);
      var info = JSON.parse(Q.updInfo() || "{}");
      if (info.available) { updInfo = info; updBanner = "Có Quản Gia " + info.latest + " mới – chạm để cập nhật"; renderTab(); }
      // quyền thông báo: chỉ xin khi anh tạo nhắc việc đầu tiên (saveRem)
    }
  } catch (e) {}
  window.__QG_D = function () { return D; };
  window.toast2 = function (m) { snack(m, []); };
  // cho module Kinh doanh (biz.js) dùng chung khung giao diện
  window.QGA = { tabHead: tabHead, flowOf: flowOf, MICBTN: MICBTN, D: function () { return D; }, A: A, PAGES: PAGES, TABS: TABS, S: S, push: push, pop: pop, top: top, layer: layer, sheet: sheet, closeSheet: closeSheet,
    toast: toast, snack: snack, save: save, esc: esc, money: money, ico: ico, tile: tile, badge: badge, fd: fd, renderTop: renderTop, renderTab: renderTab, refresh: refresh,
    confirmBox: confirmBox, moneyErr: moneyErr, promptBox: promptBox, setTab: setTab, thumb: thumb, fileUrl: fileUrl, undoTo: undoTo, lastGood: function () { return lastGood; },
    purgeFiles: purgeFiles, expItem: expItem, incItem: incItem, newExpDraft: newExpDraft, newRemDraft: newRemDraft, perLabel: perLabel, monthHero: monthHero, catTile: catTile, flowCard: flowCard, attention: attention, recentTx: recentTx, n30Line: n30Line, draftLine: draftLine, tripLine: tripLine, isDirty: isDirty, schedule: schedule };
  if (window.QBIZ && QBIZ.init) QBIZ.init();
  // 2.16.1: các nhóm lựa chọn (chip) xếp thành lưới cột đều nhau thay vì dồn trái lởm chởm.
  // Số cột tự chọn theo chip dài nhất và bề rộng thật (2–4 cột, ưu tiên hàng cuối đầy); chỉ đổi cách xếp, không đổi dữ liệu.
  (function () {
    var busy = false;
    function lay() {
      busy = false;
      var L = document.querySelectorAll(".chips:not(.scroll)");
      for (var i = 0; i < L.length; i++) {
        var c = L[i], kids = c.children, n = kids.length, W = c.clientWidth;
        if (!n || !W) continue;
        var sig = W + "|" + n + "|" + c.textContent.length;
        if (c.getAttribute("data-cg") === sig) continue;
        c.classList.remove("cgrid"); c.classList.add("cmeasure");
        var mx = 0; for (var k = 0; k < n; k++) mx = Math.max(mx, kids[k].getBoundingClientRect().width);
        c.classList.remove("cmeasure");
        var gap = 8, fit = 1;
        for (var m = Math.min(n, 4); m >= 1; m--) if (mx * m + gap * (m - 1) <= W + 0.5) { fit = m; break; }
        var cols = fit;
        if (n >= 2 && fit < 2) cols = 2;                       // chip quá dài: 2 cột, chữ xuống dòng gọn trong ô
        else if (fit >= 3) {                                   // chọn số cột để hàng cuối ít ô trống nhất
          var best = fit, bestE = 99;
          for (var q = fit; q >= 2; q--) { var e = (q - n % q) % q; if (e < bestE) { bestE = e; best = q; } }
          cols = best;
        }
        c.classList.add("cgrid");
        c.classList.toggle("cic", !!c.querySelector(".chip .dot"));
        c.style.gridTemplateColumns = "repeat(" + cols + ",minmax(0,1fr))";
        c.setAttribute("data-cg", sig);
      }
    }
    function kick() { if (!busy) { busy = true; requestAnimationFrame(lay); } }
    try { new MutationObserver(kick).observe(document.body, { childList: true, subtree: true }); } catch (e) {}
    window.addEventListener("resize", kick); kick();
  })();
})();
