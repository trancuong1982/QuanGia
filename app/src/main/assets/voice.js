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

  /** Tìm các số tiền trong câu. Trả [{v, i, end, unit}] */
  function moneys(t) {
    var out = [], re = new RegExp(NUM + "(?!\\d|[.,]\\d)\\s*(triệu|tr|củ|nghìn|ngàn|ngan|nghin|k|trăm|đồng|đ|vnd)?(?:\\s+" + NUM + "(?!\\d|[.,]\\d)(?!\\s*(?:km|lít|lit|cây|ki lô|giờ|h\\b)))?", "gi"), m;
    while ((m = re.exec(t))) {
      var v = toNum(m[1]), unit = (m[2] || "").toLowerCase(), tail = m[3];
      if (unit === "triệu" || unit === "tr" || unit === "củ") {
        v *= 1e6;
        if (tail) {                                   // "1 triệu 2" = 1,2 triệu · "1 triệu 250" = 1,25 triệu
          var tn = toNum(tail), digits = String(tail).replace(/\D/g, "").length;
          var rest = t.slice(m.index + m[0].length);
          if (/^\s*(nghìn|ngàn|k)/i.test(rest)) v += tn * 1000;
          else v += tn * Math.pow(10, 6 - Math.max(1, digits));
        }
      } else if (unit === "nghìn" || unit === "ngàn" || unit === "ngan" || unit === "nghin" || unit === "k") {
        v *= 1000;
      } else if (unit === "trăm") {
        v *= 100;
      } else if (!unit) {
        if (v < 1000) { re.lastIndex = m.index + m[1].length; continue; }   // số nhỏ không đơn vị → không phải tiền
      }
      out.push({ v: Math.round(v), i: m.index, end: m.index + m[0].length, unit: unit });
      if (tail && !(unit === "triệu" || unit === "tr" || unit === "củ" || /nghìn|ngàn|k/.test(unit))) re.lastIndex = m.index + m[1].length;
    }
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
  function findDate(t, now) {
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
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        d = new Date(yy, mm - 1, dd);
        if (!m[3] && d < now) d = new Date(yy + 1, mm - 1, dd);
      }
    } else if ((m = /ngay (\d{1,2}) thang (sau|toi)/.exec(s))) {
      d = new Date(y, now.getMonth() + 1, +m[1]);
    } else if (!d && /\bthang sau\b|\bthang toi\b/.test(s)) {
      d = QG.addMonths(now, 1);
    } else if (!d && (m = /\bngay (\d{1,2})\b/.exec(s))) {
      d = new Date(y, now.getMonth(), +m[1]);
      if (d < now) d = new Date(y, now.getMonth() + 1, +m[1]);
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
    D.cats.forEach(function (c) { var n = QG.norm(c.name); if (n.length >= 3 && s.indexOf(n) >= 0 && (!best || n.length > QG.norm(best.name).length)) best = c; });
    if (best) return best;
    for (var i = 0; i < KEYS.length; i++) {
      var words = KEYS[i][0].split("|");
      for (var j = 0; j < words.length; j++) {
        // từ ngắn (võ, gas…) so cả dấu để "vợ" không khớp nhầm "võ"
        var w = words[j], hay = QG.norm(w).length <= 3 ? " " + String(t).toLowerCase().replace(/[,.!?]/g, " ") + " " : " " + s.replace(/[,.!?]/g, " ") + " ";
        if (hay.indexOf(" " + (QG.norm(w).length <= 3 ? w.toLowerCase() : QG.norm(w)) + " ") >= 0) {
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
  function incomeOf(t) {
    var s = QG.norm(t).replace(/[,.!?]/g, " ").replace(/\s+/g, " ").trim();
    if (/\b(hoan tien|duoc hoan|hoan lai)\b/.test(s)) return { g: "khac", ikind: "refund" };
    if (EXP_START.test(s) || EXP_ANY.test(s)) return null;
    for (var i = 0; i < INC_KEYS.length; i++) if (INC_KEYS[i][0].test(s)) return { g: INC_KEYS[i][1], ikind: INC_KEYS[i][2] };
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
  function parse(D, text, now) {
    var t = String(text || "").trim();
    var s = QG.norm(t);
    var asset = guessAsset(D, t);
    if (/^(nhac|nho|hen|dat lich|len lich)\b/.test(s)) {
      var title = t.replace(/^(nhắc|nhớ|hẹn|đặt lịch|lên lịch)\s*(anh|em|tôi|mình|chị|nhé)?\s*/i, "");
      title = title.replace(/\b(vào\s+)?(lúc\s+)?\d{1,2}\s*(giờ|h)(\s*\d{1,2})?\s*(phút)?\s*(sáng|trưa|chiều|tối|đêm)?/i, "")
        .replace(/\b(vào\s+)?(ngày\s+\d{1,2}(\s+tháng\s+(\d{1,2}|sau|tới))?(\s+năm\s+\d{4})?|\d{1,2}\/\d{1,2}(\/\d{4})?|hôm nay|ngày mai|ngày kia|ngày mốt|tuần sau|tuần tới|tháng sau|tháng tới|\d+\s+(ngày|tuần|tháng)\s+nữa|mai)\b/gi, "")
        .replace(/\s{2,}/g, " ").replace(/[,.\s]+$/, "").trim();
      if (title) title = title.charAt(0).toUpperCase() + title.slice(1);
      return { kind: "rem", title: title || "Việc cần làm", due: findDate(t, now), time: findTime(t), asset: asset ? asset.id : "" };
    }
    var km = findKm(t), liters = findLiters(t);
    var ms = moneys(t).filter(function (m) { return !(km && m.i >= km.i && m.i < km.end); });
    var price = null, amt = null;
    ms.forEach(function (m) {
      var after = QG.norm(t.slice(m.end, m.end + 14)), before = QG.norm(t.slice(Math.max(0, m.i - 10), m.i));
      if (/^\s*(mot|1|\/)\s*(lit)/.test(after) || /gia\s*$/.test(before) || /(lit|lít)\s*$/.test(before)) { if (!price) price = m.v; }
      else if (amt == null) amt = m.v;
    });
    var inc = incomeOf(t);
    if (inc) {
      var src = phrase(t), ns = QG.norm(src);
      if (/^(luong|thuong|hoan|luong thang|tet)$/.test(ns) || inc.ikind !== "income") src = "";
      return { kind: "inc", amt: amt || (ms[0] ? ms[0].v : null), g: inc.g, ikind: inc.ikind, src: src, date: findDate(t, now), text: t };
    }
    var cat = guessCat(D, t, asset ? asset.type : "");
    var o = { kind: "exp", amt: amt, cat: cat ? cat.id : "", asset: asset ? asset.id : "", date: findDate(t, now), odo: km ? km.v : null,
      price: price, liters: liters ? liters.v : null, text: t };
    if (cat && cat.fuel) {
      if (!o.price && o.amt && o.liters) o.price = Math.round(o.amt / o.liters);
      if (!o.amt && o.price && o.liters) o.amt = Math.round(o.price * o.liters);
    }
    if (!cat) o.newCat = phrase(t);                         // chưa có loại phù hợp → gợi ý thêm loại mới theo lời nói
    return o;
  }

  root.QGVoice = { parse: parse, incomeOf: incomeOf, phrase: phrase, moneys: moneys, findDate: findDate, findTime: findTime, findKm: findKm, guessCat: guessCat };
  if (typeof module !== "undefined") module.exports = root.QGVoice;
})(typeof window !== "undefined" ? window : globalThis);
