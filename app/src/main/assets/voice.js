/* Quản Gia – hiểu câu nói tiếng Việt thành khoản chi / việc cần nhắc */
(function (root) {
  "use strict";
  var QG = root.QG || (typeof require !== "undefined" ? require("./core.js") : null);

  /** "12.450" → 12450 · "1,2" → 1.2 · "1.200.000" → 1200000 */
  function toNum(s) {
    s = String(s);
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return +s.replace(/[.,]/g, "");
    return +s.replace(",", ".");
  }

  var NUM = "(\\d+(?:[.,]\\d+)*)";

  /* ---------------- số tiền: dùng CHUNG bộ đọc với ô nhập tay (QG.parseAmount) ---------------- */
  var CUR = [["KRW", /^(krw|won|uôn)\b/i], ["USD", /^(usd|đô la mỹ|đô la|đô|dollar|\$)/i], ["JPY", /^(jpy|yên nhật|yên)\b/i], ["EUR", /^(eur|euro|ơ rô)\b/i],
    ["THB", /^(thb|bạt|baht)\b/i], ["CNY", /^(cny|nhân dân tệ|tệ)\b/i], ["SGD", /^(sgd|đô sing)\b/i], ["TWD", /^(twd|đài tệ)\b/i], ["AUD", /^(aud|đô úc)\b/i], ["GBP", /^(gbp|bảng anh)\b/i]];
  var UNIT_W = "tỷ|tỉ|triệu|tr|củ|nghìn|ngàn|ngan|nghin|k|trăm";
  /** Che ngày, giờ, km, lít, năm… bằng khoảng trắng (giữ vị trí) để số trong đó không bị hiểu là tiền */
  function maskNonMoney(t) {
    var keep = function (m) { return m.replace(/[^\s]/g, " "); };
    return t
      .replace(/\b\d{1,2}\s*\/\s*\d{1,2}(\s*\/\s*\d{2,4})?\b/g, keep)                                 // 15/01/2027
      .replace(/(ngày|mùng|mồng)\s+\d{1,2}(\s+tháng\s+\d{1,2})?(\s+năm\s+\d{4})?/gi, keep)
      .replace(/tháng\s+\d{1,2}(\s+năm\s+\d{4})?/gi, keep).replace(/năm\s+\d{4}/gi, keep)
      .replace(/\b\d{1,2}\s*(giờ|h|g)\s*(\d{1,2}\s*(phút)?)?(?![a-zà-ỹ])/gi, keep)
      .replace(/\d+(?:[.,]\d+)*\s*(km|ki lô mét|cây số|lít|lit|tuổi|người|lần|kg|ký)\b/gi, keep)
      .replace(/(đồng hồ|odo|công tơ mét|số km)\s*(là\s*)?\d+(?:[.,]\d+)*/gi, keep)
      .replace(/\b(\d+)\s+(ngày|tuần|tháng)\s+nữa/gi, keep);
  }
  /** Tìm các cụm số tiền. Trả [{v, i, end, raw, cur, err}] – v: VND (hoặc số ngoại tệ nếu có cur) */
  function moneys(t) {
    var mt = maskNonMoney(t), out = [];
    var re = new RegExp("(\\d+(?:[.,]\\d+)*)\\s*(" + UNIT_W + ")?(?![a-zà-ỹ])(\\s*(rưỡi|rưởi))?", "gi"), m, run = null;
    function flush() {
      if (!run) return;
      var raw = t.slice(run.i, run.end).trim(), after = t.slice(run.end).replace(/^\s+/, ""), cur = null;
      for (var k = 0; k < CUR.length; k++) if (CUR[k][1].test(after)) { cur = CUR[k][0]; break; }
      if (cur) {
        // ngoại tệ: giữ số gốc, không nhân đơn vị VND
        var n = /^\d{1,3}([.,]\d{3})+$/.test(raw) ? +raw.replace(/[.,]/g, "") : /^\d+([.,]\d{1,2})?$/.test(raw) ? +raw.replace(",", ".") : NaN;
        var um = new RegExp("^(\\d+(?:[.,]\\d+)?)\\s*(nghìn|ngàn|k|triệu|tr)$", "i").exec(raw);
        if (um) n = +um[1].replace(",", ".") * (/^(triệu|tr)$/i.test(um[2]) ? 1e6 : 1e3);
        out.push(isNaN(n) ? { v: null, i: run.i, end: run.end, raw: raw, cur: cur, err: "Chưa rõ số " + cur + " “" + raw + "”" } : { v: n, i: run.i, end: run.end, raw: raw, cur: cur });
      } else if (run.unit || run.big) {
        var r = QG.parseAmount(raw);
        out.push(r.ok ? { v: r.v, i: run.i, end: run.end, raw: raw } : { v: null, i: run.i, end: run.end, raw: raw, err: r.msg });
      }
      run = null;
    }
    while ((m = re.exec(mt))) {
      if (!m[0].trim()) { re.lastIndex++; continue; }
      var i = m.index, end = i + m[0].replace(/\s+$/, "").length, unit = !!m[2] || !!m[3];
      var gap = run ? mt.slice(run.end, i) : "";
      if (run && /^\s*$/.test(gap) && (run.unit) && !run.closed) {      // nối "1 tỷ 200 triệu", "1 triệu 2"
        run.end = end; if (!unit) run.closed = true; run.unit = run.unit || unit; continue;
      }
      flush();
      var digits = m[1].replace(/\D/g, "");
      run = { i: i, end: end, unit: unit, big: !unit && (/^\d{1,3}([.,]\d{3})+$/.test(m[1]) || digits.length >= 4), closed: false };
    }
    flush();
    return out;
  }

  function findKm(t) {
    var m = new RegExp("(?:đồng hồ|odo|công tơ mét|số km|km)\\s*(?:là\\s*)?" + NUM, "i").exec(t)
      || new RegExp(NUM + "\\s*(?:km|ki lô mét|cây số|cây)\\b", "i").exec(t);
    return m ? { v: toNum(m[1]), i: m.index, end: m.index + m[0].length } : null;
  }
  function findLiters(t) {
    var m = new RegExp(NUM + "\\s*(?:lít|lit)\\b", "i").exec(t);
    if (!m) return null;
    var before = t.slice(Math.max(0, m.index - 12), m.index);
    if (/(một|1)\s*$/.test(before)) return null;
    return { v: toNum(m[1]), i: m.index, end: m.index + m[0].length };
  }

  /* ---------------- ngày & giờ ---------------- */
  function findDate(t, now, past) {
    now = now || QG.today();
    var y = now.getFullYear(), m, d = null;
    var s = QG.norm(t);
    if (/\bhom kia\b/.test(s)) d = QG.addDays(now, -2);
    else if (/\bhom qua\b/.test(s)) d = QG.addDays(now, -1);
    else if (/\bngay kia\b|\bngay mot\b/.test(s)) d = QG.addDays(now, 2);
    else if (/\bngay mai\b|\bmai\b/.test(s)) d = QG.addDays(now, 1);
    else if (/\bhom nay\b/.test(s)) d = now;
    if ((m = /(\d+)\s*ngay nua/.exec(s))) d = QG.addDays(now, +m[1]);
    if ((m = /(\d+)\s*tuan nua/.exec(s))) d = QG.addDays(now, 7 * m[1]);
    if ((m = /(\d+)\s*thang nua/.exec(s))) d = QG.addMonths(now, +m[1]);
    if (!d && /\btuan sau\b|\btuan toi\b/.test(s)) d = QG.addDays(now, 7);
    if ((m = /ngay (\d{1,2}) thang (\d{1,2})(?: nam (\d{4}))?/.exec(s)) || (m = /\b(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?\b/.exec(s))) {
      var dd = +m[1], mm = +m[2], yy = m[3] ? +m[3] : y;
      if (yy < 100) yy += 2000;
      d = new Date(yy, mm - 1, dd);
      if (!(mm >= 1 && mm <= 12 && dd >= 1 && d.getMonth() === mm - 1 && d.getDate() === dd)) return { bad: dd + "/" + mm + (m[3] ? "/" + m[3] : "") };   // 31/02 không có thật – không tự đổi
      if (!m[3]) {
        // khoản tiền: không nói năm thì là lần gần nhất đã qua; việc cần nhắc: lần sắp tới
        if (past && d > now) d = new Date(yy - 1, mm - 1, dd);
        if (!past && d < now) d = new Date(yy + 1, mm - 1, dd);
      }
    } else if ((m = /ngay (\d{1,2}) thang (sau|toi)/.exec(s))) {
      d = new Date(y, now.getMonth() + 1, +m[1]);
    } else if (!d && /\bthang sau\b|\bthang toi\b/.test(s)) {
      d = QG.addMonths(now, 1);
    } else if (!d && (m = /\bngay (\d{1,2})\b/.exec(s))) {
      var dn = +m[1], mo = now.getMonth();
      if (past && dn > now.getDate()) mo--;
      if (!past && dn < now.getDate()) mo++;
      d = new Date(y, mo, dn);
      if (dn < 1 || d.getDate() !== dn) return { bad: "ngày " + dn };
    }
    return d;
  }
  function findTime(t) {
    var s = QG.norm(t), m = /(\d{1,2})\s*(?:gio|h)\s*(\d{1,2})?\s*(?:phut)?\s*(sang|trua|chieu|toi|dem)?/.exec(s);
    if (!m) return "";
    var h = +m[1], mi = m[2] ? +m[2] : 0, p = m[3];
    if ((p === "chieu" || p === "toi") && h < 12) h += 12;
    if (p === "trua" && h < 11) h += 12;
    if (h > 23 || mi > 59) return "";
    return QG.pad(h) + ":" + QG.pad(mi);
  }

  /* ---------------- danh mục theo từ khóa ---------------- */
  var KEYS = [
    ["đám cưới|quà cưới|mừng cưới|đám giỗ|đám ma|phúng điếu|đám hỏi|đầy tháng|thôi nôi", "Hiếu hỉ"],
    ["xăng|dầu|đổ xăng|đổ dầu", "Xăng/Dầu"], ["thay nhớt|bảo dưỡng|bảo trì xe", "Bảo dưỡng"], ["gửi xe|giữ xe", "Gửi xe"], ["rửa xe", "Rửa xe"],
    ["đăng kiểm", "Đăng kiểm"], ["phí đường bộ", "Phí đường bộ"], ["bảo hiểm", "Bảo hiểm"], ["phụ tùng|thay lốp|vỏ xe|bình ắc quy", "Phụ tùng"],
    ["tiền điện|điện tháng|hóa đơn điện", "Điện"], ["tiền nước|nước tháng", "Nước"], ["internet|wifi|mạng nhà|cáp quang", "Internet"],
    ["sửa nhà|sửa ống|thợ điện|thợ nước", "Sửa nhà"], ["phí quản lý|phí chung cư", "Phí quản lý"], ["gas|ga nấu|bình ga|bình gas|đổi ga", "Gas"],
    ["học phí|tiền học|học chính", "Học chính"], ["tiếng anh|anh văn|ielts", "Tiếng Anh"], ["học nhạc|đàn|piano|guitar|organ", "Nhạc"],
    ["học vẽ|học bơi|năng khiếu|võ", "Năng khiếu"], ["học thêm", "Học thêm"], ["sách vở|đồ dùng học", "Đồ dùng học tập"],
    ["đi chợ|tiền chợ|mua rau|mua thịt", "Đi chợ"], ["siêu thị|bách hóa|coopmart|winmart|bigc|go!|lotte", "Siêu thị"], ["ăn ngoài|ăn tối|ăn trưa|ăn sáng|cà phê|nhà hàng", "Ăn ngoài"],
    ["đám cưới|đám giỗ|đám ma|mừng|hiếu hỉ", "Hiếu hỉ"],
    ["cước điện thoại|tiền điện thoại|nạp điện thoại|nạp thẻ|thẻ cào", "Điện thoại"], ["netflix", "Netflix"], ["youtube|spotify", "YouTube, Spotify"],
    ["4g|5g|data di động", "Internet di động"], ["truyền hình|k\\+|fpt play|vtvcab", "Truyền hình"],
    ["sửa tivi|sửa tủ|sửa máy|sửa điều hòa|sửa máy lạnh|sửa máy giặt|sửa chữa", "Sửa chữa"], ["vệ sinh máy lạnh|vệ sinh điều hòa", "Vệ sinh, bảo trì"]
  ];

  function guessCat(D, t, assetType) {
    var s = QG.norm(t), best = null;
    // danh mục người dùng tự thêm: khớp theo tên
    var sw = " " + s.replace(/[,.!?]/g, " ") + " ";
    D.cats.forEach(function (c) { var n = QG.norm(c.name); if (n.length >= 3 && sw.indexOf(" " + n + " ") >= 0 && (!best || n.length > QG.norm(best.name).length)) best = c; });
    if (best) return best;
    for (var i = 0; i < KEYS.length; i++) {
      var words = KEYS[i][0].split("|");
      for (var j = 0; j < words.length; j++) {
        // câu có dấu (giọng nói Google luôn có dấu) → so cả dấu: "vợ" ≠ "võ", "cho khách" ≠ "tiền chợ"; câu gõ không dấu mới so bỏ dấu
        var w = words[j], acc = QG.norm(t) !== String(t).toLowerCase();
        var hay = acc ? " " + String(t).toLowerCase().replace(/[,.!?]/g, " ") + " " : " " + s.replace(/[,.!?]/g, " ") + " ";
        if (hay.indexOf(" " + (acc ? w.toLowerCase() : QG.norm(w)) + " ") >= 0) {
          var name = KEYS[i][1];
          var cands = D.cats.filter(function (c) { return c.name === name; });
          if (cands.length > 1 && assetType) {
            var g = { vehicle: "xe", house: "nha", device: "tb", member: "hoc" }[assetType];
            for (var k = 0; k < cands.length; k++) if (cands[k].g === g) return cands[k];
          }
          if (cands.length) return cands[0];
        }
      }
    }
    return null;
  }

  /** Gợi ý các loại chi liên quan tới lời nói (xếp theo điểm) để chọn nhanh – không tự chọn thay người dùng */
  var GROUP_HINT = {
    hoc: ["con", "bé", "cháu", "học", "trường", "lớp", "đồ chơi", "sữa", "bỉm", "tã", "sách"],
    xe: ["xe", "xăng", "ô tô", "oto", "xe máy", "lốp", "nhớt", "garage", "gara"],
    nha: ["nhà", "điện", "nước", "phòng", "căn hộ", "chung cư"],
    tb: ["máy", "tivi", "tủ lạnh", "điều hòa", "máy lạnh", "laptop", "điện thoại", "máy giặt"],
    sinh: ["ăn", "uống", "chợ", "siêu thị", "đồ dùng", "quà", "đám", "cưới", "thuốc", "cà phê", "quần áo", "giày"],
    dv: ["gói", "tháng", "thuê bao", "đăng ký", "app"],
    lon: ["mua nhà", "mua đất", "mua xe", "nội thất", "trước bạ"],
    khac: []
  };
  var STOPW = { "tien": 1, "mua": 1, "tra": 1, "cho": 1, "cua": 1, "va": 1, "phi": 1, "khac": 0 };
  function suggest(D, t, n) {
    var acc = QG.norm(t) !== String(t).toLowerCase(), low = " " + String(t).toLowerCase().replace(/[,.!?“”"]/g, " ").replace(/\s+/g, " ") + " ";
    var hay = acc ? low : " " + QG.norm(t).replace(/[,.!?]/g, " ") + " ", cmp = function (w) { return acc ? w.toLowerCase() : QG.norm(w); };
    var sc = {}, add = function (c, v) { if (!c || c.hidden) return; sc[c.id] = (sc[c.id] || 0) + v; }, gh = {};
    D.cats.forEach(function (c) {
      if (c.hidden) return;
      var nm = cmp(c.name);
      if (nm.length >= 2 && hay.indexOf(" " + nm + " ") >= 0) add(c, 10 + nm.length / 10);
      var ws = nm.split(/[\s,\/–-]+/).filter(function (w) { return w.length >= 2 && !STOPW[QG.norm(w)]; }), hit = 0;
      ws.forEach(function (w) { if (hay.indexOf(" " + w + " ") >= 0) hit++; });
      if (hit && ws.length) add(c, 4 * hit / ws.length);
    });
    Object.keys(GROUP_HINT).forEach(function (g) { GROUP_HINT[g].forEach(function (w) { if (hay.indexOf(" " + cmp(w) + " ") >= 0) gh[g] = (gh[g] || 0) + 1; }); });
    KEYS.forEach(function (k) {
      k[0].split("|").forEach(function (w) {
        if (hay.indexOf(" " + cmp(w) + " ") >= 0) D.cats.forEach(function (c) { if (c.name === k[1]) add(c, 8); });
      });
    });
    var recent = {}; D.exps.slice(-80).forEach(function (e) { recent[e.cat] = (recent[e.cat] || 0) + 1; });
    // khớp trực tiếp (tên loại / từ khóa) xếp trước
    var ids = Object.keys(sc).filter(function (id) { return sc[id] >= 2; });
    ids.forEach(function (id) { var c = QG.byId(D.cats, id); if (c && gh[c.g]) sc[id] += gh[c.g]; });      // "sửa máy lạnh": Sửa chữa (Thiết bị) trước Sửa chữa (Xe)
    ids.sort(function (x, y) { return (sc[y] + (recent[y] || 0) / 100) - (sc[x] + (recent[x] || 0) / 100); });
    var seen = {}, out = [];
    ids.forEach(function (id) { var c = QG.byId(D.cats, id); if (!c || seen[c.id]) return; seen[c.id] = 1; out.push({ cat: c, score: Math.round(sc[id] * 10) / 10 }); });
    // khớp theo nhóm (con, nhà, xe…): mỗi nhóm chỉ gợi 1 loại hay dùng nhất của nhóm đó
    Object.keys(gh).sort(function (x, y) { return gh[y] - gh[x]; }).forEach(function (g) {
      if (out.some(function (o) { return o.cat.g === g; })) return;
      var cs = D.cats.filter(function (c) { return c.g === g && !c.hidden; }).sort(function (x, y) { return (recent[y.id] || 0) - (recent[x.id] || 0); });
      if (cs[0]) out.push({ cat: cs[0], score: gh[g], byGroup: true });
    });
    return out.slice(0, n || 4);
  }

  function guessAsset(D, t) {
    var s = " " + QG.norm(t) + " ", hit = null, len = 0;
    D.assets.forEach(function (a) {
      [a.alias, a.name].forEach(function (n) {
        n = QG.norm(n);
        if (n.length >= 2 && s.indexOf(" " + n + " ") >= 0 && n.length > len) { hit = a; len = n.length; }
      });
    });
    return hit;
  }

  /* ---------------- thu hay chi ---------------- */
  // Câu bắt đầu bằng động từ chi tiền → chắc là CHI (kể cả có chữ "lương": "trả lương giúp việc")
  var EXP_START = /^(tra|dong|nop|mua|chi|ton|mat|het|thanh toan|nap|do xang|do dau|an|uong|gui tien|chuyen tien cho|cho vay|cho muon|li xi cho|mung|bieu|sua|thue)\b/;
  var EXP_ANY = /\b(tra luong|tra tien|dong tien|cho vay|cho muon|li xi cho|tien thue nha|thue nha|thue xe|mat tien|ton tien)\b/;
  // [mẫu (không dấu), nhóm thu, loại khoản]
  var INC_KEYS = [
    [/\b(hoan tien|duoc hoan|refund|hoan lai)\b/, "khac", "refund"],
    [/\b(rut tien|rut tiet kiem|chuyen tu tai khoan|chuyen khoan noi bo|tat toan)\b/, "khac", "transfer"],
    [/\b(vay duoc|duoc cho vay|muon duoc|duoc cho muon)\b/, "khac", "loan"],
    [/\b(luong|tien luong|luong thang)\b/, "luong", "income"],
    [/\b(thuong|tien thuong|thuong tet|duoc li xi|nhan li xi)\b/, "thuong", "income"],
    [/\b(cho thue|thu tien phong|thu tien nha|tien phong tro|tien nha tro|tien thue phong)\b/, "thue", "income"],
    [/\b(lam them|ban hang|tien cong|hoa hong|freelance)\b/, "them", "income"],
    [/(^ban\b|\bban duoc\b|\btien ban\b|\bthanh ly\b)/, "dotxuat", "income"],
    [/\b(trung so|trung xo|xo so|vietlott|trung thuong|duoc cho|duoc tang|duoc bieu|duoc mung|tien lai|lai tiet kiem|co tuc|nhan duoc|duoc tien|co tien|thu nhap|thu duoc|tien ve)\b/, "dotxuat", "income"]
  ];
  // Thu chắc chắn (kiểm trước, kể cả khi có chữ "thuê", "trả"): "cho thuê nhà", "được trả lương", "khách trả tiền"
  var INC_STRONG = [
    [/\b(duoc hoan|nhan hoan|duoc tra lai tien|duoc refund)\b/, "khac", "refund"],
    [/\b(duoc tra luong|nhan luong|lanh luong|linh luong|luong ve)\b/, "luong", "income"],
    [/\b(cho thue|thu tien thue|thu tien phong|thu tien nha|tien phong tro|tien nha tro)\b/, "thue", "income"],
    [/\b(khach tra|khach chuyen|khach thanh toan|thu tien khach|nhan tien khach|nhan tien cua khach|khach gui tien|thu no|duoc tra tien|nguoi ta tra)\b/, "them", "income"]
  ];
  // Chi chắc chắn: tiền đi ra (kể cả "hoàn tiền cho khách", "trả lương giúp việc")
  var EXP_OUT = /\b(hoan (tien |lai )?cho|tra lai (tien )?cho|refund cho|tra luong|tra tien|dong tien|cho vay|cho muon|li xi cho|mat tien|ton tien)\b/;
  var NEG = /\b(khong|chua|chang|cha|ko|k)\s+(duoc\s+)?(nhan|co|lanh|linh|ve|tra)\b/;
  function incomeOf(t) {
    var s = QG.norm(t).replace(/[,.!?]/g, " ").replace(/\s+/g, " ").trim();
    if (NEG.test(s)) return { neg: true };                       // "không nhận lương" → không tạo khoản thu
    for (var i = 0; i < INC_STRONG.length; i++) if (INC_STRONG[i][0].test(s)) return { g: INC_STRONG[i][1], ikind: INC_STRONG[i][2] };
    if (EXP_OUT.test(s) || EXP_START.test(s) || EXP_ANY.test(s)) return null;
    for (var j = 0; j < INC_KEYS.length; j++) if (INC_KEYS[j][0].test(s)) return { g: INC_KEYS[j][1], ikind: INC_KEYS[j][2] };
    return null;                                           // không rõ → mặc định là CHI (đa số trường hợp)
  }
  /** Cụm từ còn lại sau khi bỏ số tiền, ngày, từ đệm – dùng làm tên loại chi mới / nguồn thu */
  var FILL = ["tien", "tra", "mua", "het", "mat", "ton", "chi", "cho", "da", "vua", "moi", "nay", "nghin", "ngan", "trieu", "tr", "k", "dong", "d", "vnd", "cu",
    "anh", "em", "toi", "minh", "la", "cua", "khoan", "nhe", "a", "co", "duoc", "nhan", "thu", "ve", "voi", "luc", "ngay", "thang", "nam", "sang", "chieu", "toi"];
  function phrase(t) {
    var words = String(t || "").replace(/hôm nay|hôm qua|hôm kia|ngày mai|ngày kia|tuần trước|tháng trước/gi, " ").replace(/\d+([.,]\d+)*/g, " ").replace(/[“”"',.!?:;()]/g, " ").split(/\s+/).filter(Boolean);
    var keep = words.filter(function (w) { return FILL.indexOf(QG.norm(w)) < 0; }).slice(0, 4);
    var p = keep.join(" ").trim();
    if (p.length < 2) return "";
    return p.charAt(0).toUpperCase() + p.slice(1);
  }

  /** Phân tích câu nói. Trả {kind:'rem'|'exp'|'inc', ...} */
  /* ---------- số đọc bằng chữ → chữ số (CHỈ khi đứng ngay trước đơn vị tiền; "năm nay" giữ nguyên) ---------- */
  var NW = { "không": 0, "một": 1, "mốt": 1, "hai": 2, "ba": 3, "bốn": 4, "tư": 4, "năm": 5, "lăm": 5, "nhăm": 5, "sáu": 6, "bảy": 7, "bẩy": 7, "tám": 8, "chín": 9 };
  var NWRE = new RegExp("((?:(?:không|một|mốt|hai|ba|bốn|tư|năm|lăm|nhăm|sáu|bảy|bẩy|tám|chín|mười|mươi|chục|trăm|linh|lẻ)\\s+)*(?:không|một|mốt|hai|ba|bốn|tư|năm|lăm|nhăm|sáu|bảy|bẩy|tám|chín|mười|mươi|chục|trăm))(?=\\s+(?:nghìn|ngàn|triệu|tỷ|tỉ|củ|k)(?![a-zà-ỹ]))", "gi");
  function wordsNum(seq) {
    var val = 0, last = null, afterTen = false, okAny = false;
    seq.toLowerCase().split(/\s+/).forEach(function (w) {
      if (w in NW) { if (afterTen) { val += NW[w]; afterTen = false; } else last = NW[w]; okAny = true; }
      else if (w === "mười") { val += 10; afterTen = true; okAny = true; }
      else if (w === "mươi" || w === "chục") { val += (last == null ? 1 : last) * 10; last = null; afterTen = true; okAny = true; }
      else if (w === "trăm") { val += (last == null ? 1 : last) * 100; last = null; afterTen = false; okAny = true; }
    });
    if (last != null) val += last;
    return okAny ? val : null;
  }
  function spellNums(t) {
    return String(t).replace(NWRE, function (m) { var v = wordsNum(m); return v == null ? m : String(v); })
      .replace(/(\d+)\s*trăm\s+(nghìn|ngàn)(?![a-zà-ỹ])/gi, function (m, a, u) { return (+a * 100) + " " + u; });
  }
  /** Câu nói → khoản. Số tiền đọc bằng chữ ("năm mươi nghìn") được hiểu như số; câu không có số tiền thì amt = null – KHÔNG đoán, không tự lưu, giữ nguyên chữ đã nghe */
  function parse(D, text, now) {
    var r = parse0(D, text, now);
    if (r && (r.kind === "exp" || r.kind === "inc") && r.amt == null) {
      var sp = spellNums(text);
      if (sp !== String(text)) { var r2 = parse0(D, sp, now); if (r2 && r2.amt != null) { r2.text = String(text).trim(); r2.heard = r2.text; return r2; } }
    }
    if (r) r.heard = String(text || "").trim();
    return r;
  }
  function parse0(D, text, now) {
    var t = String(text || "").trim();
    var s = QG.norm(t);
    var asset = guessAsset(D, t);
    // ghi chú: "ghi chú …", "ghi nhớ …", "note …", "lưu ý …", "ghi lại …"
    if (/^(ghi chu|ghi nho|ghi lai|luu y|note|memo)\b/.test(s)) {
      var body = t.replace(/^(ghi chú|ghi nhớ|ghi lại|lưu ý|note|memo)\s*(là|rằng|:)?\s*/i, "").trim();
      var nd = findDate(t, now, false), nbad = "";
      if (nd && nd.bad) { nbad = nd.bad; nd = null; }
      return { kind: "note", text: body ? body.charAt(0).toUpperCase() + body.slice(1) : "", due: nd, time: findTime(t), badDate: nbad };
    }
    if (/^(nhac|nho|hen|dat lich|len lich)\b/.test(s)) {
      var title = t.replace(/^(nhắc|nhớ|hẹn|đặt lịch|lên lịch)\s*(anh|em|tôi|mình|chị|nhé)?\s*/i, "");
      title = title.replace(/\b(vào\s+)?(lúc\s+)?\d{1,2}\s*(giờ|h)(\s*\d{1,2})?\s*(phút)?\s*(sáng|trưa|chiều|tối|đêm)?/i, "")
        .replace(/\b(vào\s+)?(ngày\s+\d{1,2}(\s+tháng\s+(\d{1,2}|sau|tới))?(\s+năm\s+\d{4})?|\d{1,2}\/\d{1,2}(\/\d{4})?|hôm nay|ngày mai|ngày kia|ngày mốt|tuần sau|tuần tới|tháng sau|tháng tới|\d+\s+(ngày|tuần|tháng)\s+nữa|mai)\b/gi, "")
        .replace(/\s{2,}/g, " ").replace(/[,.\s]+$/, "").trim();
      if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
      var rd = findDate(t, now, false), rbad = "";
      if (rd && rd.bad) { rbad = rd.bad; rd = null; }
      return { kind: "rem", title: title || "Việc cần làm", due: rd, badDate: rbad, time: findTime(t), asset: asset ? asset.id : "" };
    }
    var km = findKm(t), liters = findLiters(t);
    var ms = moneys(t).filter(function (m) { return !(km && m.i >= km.i && m.i < km.end); });
    var price = null, amt = null, fx = null, amtErr = "";
    ms.forEach(function (m) {
      var after = QG.norm(t.slice(m.end, m.end + 14)), before = QG.norm(t.slice(Math.max(0, m.i - 10), m.i));
      if (m.err) { if (!amtErr && amt == null && !fx) amtErr = m.err; return; }
      if (/^\s*(mot|1|\/)\s*(lit)/.test(after) || /gia( xang| dau)?\s*$/.test(before)) { if (!price) price = m.v; }
      else if (m.cur) { if (!fx && amt == null) fx = { cur: m.cur, amt: m.v }; }
      else if (amt == null && !fx) amt = m.v;
    });
    if (amt != null || fx) amtErr = "";
    var dt = findDate(t, now, true), badDate = "";
    if (dt && dt.bad) { badDate = dt.bad; dt = null; }
    var inc = incomeOf(t);
    if (inc && !inc.neg) {
      var src = phrase(t), ns = QG.norm(src);
      if (/^(luong|thuong|hoan|luong thang|tet|cho thue|thue)$/.test(ns) || inc.ikind !== "income") src = "";
      return { kind: "inc", amt: amt, fx: fx, amtErr: amtErr, g: inc.g, ikind: inc.ikind, src: src, date: dt, badDate: badDate, text: t };
    }
    var cat = guessCat(D, t, asset ? asset.type : "");
    var o = { kind: "exp", amt: amt, fx: fx, amtErr: amtErr, cat: cat ? cat.id : "", asset: asset ? asset.id : "", date: dt, badDate: badDate, odo: km ? km.v : null,
      price: price, liters: liters ? liters.v : null, text: t, neg: !!(inc && inc.neg) };
    var sn = QG.norm(t);
    o.sure = !!cat || EXP_OUT.test(sn) || EXP_START.test(sn) || EXP_ANY.test(sn);       // chắc là khoản chi (không chỉ là mặc định)
    if (cat && cat.fuel) {
      if (!o.price && o.amt && o.liters) o.price = Math.round(o.amt / o.liters);
      if (!o.amt && o.price && o.liters) o.amt = Math.round(o.price * o.liters);
    }
    if (!cat && !o.neg) o.newCat = phrase(t);                         // chưa có loại phù hợp → gợi ý thêm loại mới theo lời nói
    return o;
  }

  root.QGVoice = { parse: parse, spellNums: spellNums, incomeOf: incomeOf, phrase: phrase, suggest: suggest, moneys: moneys, findDate: findDate, findTime: findTime, findKm: findKm, guessCat: guessCat };
  if (typeof module !== "undefined") module.exports = root.QGVoice;
})(typeof window !== "undefined" ? window : globalThis);
