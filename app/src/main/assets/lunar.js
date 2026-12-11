/* Âm lịch Việt Nam - thuật toán thiên văn (theo Hồ Ngọc Đức), múi giờ +7 */
(function (root) {
  var PI = Math.PI, TZ = 7.0;
  var INT = Math.floor;

  function jdFromDate(dd, mm, yy) {
    var a = INT((14 - mm) / 12), y = yy + 4800 - a, m = mm + 12 * a - 3;
    var jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
    if (jd < 2299161) jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
    return jd;
  }

  function jdToDate(jd) {
    var a, b, c;
    if (jd > 2299160) { a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT((b * 146097) / 4); }
    else { b = 0; c = jd + 32082; }
    var d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
    return [e - INT((153 * m + 2) / 5) + 1, m + 3 - 12 * INT(m / 10), b * 100 + d - 4800 + INT(m / 10)];
  }

  function newMoon(k) {
    var T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
    var Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
    Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
    var M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
    var Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
    var F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
    var C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
    C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
    C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
    C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
    C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
    C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
    C1 = C1 + 0.0010 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
    var deltat = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
                         : -0.000278 + 0.000265 * T + 0.000262 * T2;
    return Jd1 + C1 - deltat;
  }

  /* Kinh độ mặt trời (radian, 0..2PI) tại ngày Julius jdn (thời điểm 0h giờ địa phương) */
  function sunLongitudeRad(jdn) {
    var T = (jdn - 2451545.5 - TZ / 24) / 36525, T2 = T * T, dr = PI / 180;
    var M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
    var L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
    var DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
    DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
    var L = (L0 + DL) * dr;
    L = L - PI * 2 * INT(L / (PI * 2));
    return L;
  }
  function getSunLongitude(jdn) { return INT(sunLongitudeRad(jdn) / PI * 6); }
  function getNewMoonDay(k) { return INT(newMoon(k) + 0.5 + TZ / 24); }

  function getLunarMonth11(yy) {
    var off = jdFromDate(31, 12, yy) - 2415021;
    var k = INT(off / 29.530588853);
    var nm = getNewMoonDay(k);
    if (getSunLongitude(nm) >= 9) nm = getNewMoonDay(k - 1);
    return nm;
  }

  function getLeapMonthOffset(a11) {
    var k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5), last, i = 1;
    var arc = getSunLongitude(getNewMoonDay(k + i));
    do { last = arc; i++; arc = getSunLongitude(getNewMoonDay(k + i)); } while (arc != last && i < 14);
    return i - 1;
  }

  function solar2Lunar(dd, mm, yy) {
    var dayNumber = jdFromDate(dd, mm, yy);
    var k = INT((dayNumber - 2415021.076998695) / 29.530588853);
    var monthStart = getNewMoonDay(k + 1);
    if (monthStart > dayNumber) monthStart = getNewMoonDay(k);
    if (monthStart > dayNumber) monthStart = getNewMoonDay(k - 1);   // sửa lỗi biên (vd 7/5/2054, 9/4/2062)
    var a11 = getLunarMonth11(yy), b11 = a11, lunarYear;
    if (a11 >= monthStart) { lunarYear = yy; a11 = getLunarMonth11(yy - 1); }
    else { lunarYear = yy + 1; b11 = getLunarMonth11(yy + 1); }
    var lunarDay = dayNumber - monthStart + 1;
    var diff = INT((monthStart - a11) / 29);
    var lunarLeap = 0, lunarMonth = diff + 11;
    if (b11 - a11 > 365) {
      var leapMonthDiff = getLeapMonthOffset(a11);
      if (diff >= leapMonthDiff) { lunarMonth = diff + 10; if (diff == leapMonthDiff) lunarLeap = 1; }
    }
    if (lunarMonth > 12) lunarMonth -= 12;
    if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;
    return { day: lunarDay, month: lunarMonth, year: lunarYear, leap: lunarLeap, jd: dayNumber };
  }

  /** Âm → dương. Trả [d, m, y] hoặc null nếu ngày âm không tồn tại (tháng nhuận sai, ngày 30 của tháng thiếu…). */
  function lunar2Solar(lDay, lMonth, lYear, lLeap) {
    var a11, b11;
    if (lMonth < 11) { a11 = getLunarMonth11(lYear - 1); b11 = getLunarMonth11(lYear); }
    else { a11 = getLunarMonth11(lYear); b11 = getLunarMonth11(lYear + 1); }
    var k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
    var off = lMonth - 11; if (off < 0) off += 12;
    if (b11 - a11 > 365) {
      var leapOff = getLeapMonthOffset(a11), leapMonth = leapOff - 2; if (leapMonth < 0) leapMonth += 12;
      if (lLeap && lMonth != leapMonth) return null;
      if (lLeap || off >= leapOff) off += 1;
    } else if (lLeap) return null;
    var r = jdToDate(getNewMoonDay(k + off) + lDay - 1);
    var back = solar2Lunar(r[0], r[1], r[2]);
    if (back.day != lDay || back.month != lMonth || back.year != lYear || !!back.leap != !!lLeap) return null;
    return r;
  }

  var CAN = ["Giáp", "Ất", "Bính", "Đinh", "Mậu", "Kỷ", "Canh", "Tân", "Nhâm", "Quý"];
  var CHI = ["Tý", "Sửu", "Dần", "Mão", "Thìn", "Tỵ", "Ngọ", "Mùi", "Thân", "Dậu", "Tuất", "Hợi"];
  var TIETKHI = ["Xuân phân", "Thanh minh", "Cốc vũ", "Lập hạ", "Tiểu mãn", "Mang chủng",
    "Hạ chí", "Tiểu thử", "Đại thử", "Lập thu", "Xử thử", "Bạch lộ",
    "Thu phân", "Hàn lộ", "Sương giáng", "Lập đông", "Tiểu tuyết", "Đại tuyết",
    "Đông chí", "Tiểu hàn", "Đại hàn", "Lập xuân", "Vũ thủy", "Kinh trập"];
  var GIO_HD = ["110100101100", "001101001011", "110011010010", "101100110100", "001011001101", "010010110011"];

  function canChiYear(y) { return CAN[(y + 6) % 10] + " " + CHI[(y + 8) % 12]; }
  function canChiMonth(m, y) { return CAN[(y * 12 + m + 3) % 10] + " " + CHI[(m + 1) % 12]; }
  function canChiDay(jd) { return CAN[(jd + 9) % 10] + " " + CHI[(jd + 1) % 12]; }
  function tietKhi(jd) { return TIETKHI[INT(sunLongitudeRad(jd + 1) / PI * 12)]; }
  function gioHoangDao(jd) {
    var chiDay = (jd + 1) % 12, s = GIO_HD[chiDay % 6], out = [];
    for (var i = 0; i < 12; i++) if (s.charAt(i) == "1") {
      out.push(CHI[i] + " (" + ((i * 2 + 23) % 24) + "-" + ((i * 2 + 1) % 24) + "h)");
    }
    return out;
  }
  function canChiHour(jd, hour) { // giờ Tý bắt đầu 23h
    var chiIdx = INT(((hour + 1) % 24) / 2);
    var d = hour >= 23 ? jd + 1 : jd; // 23h thuộc giờ Tý của ngày hôm sau
    var canIdx = (2 * ((d + 9) % 10) + chiIdx) % 10;
    return CAN[canIdx] + " " + CHI[chiIdx];
  }


  /* ---------- Xem ngày theo tuổi (lịch vạn niên truyền thống) ---------- */
  var NAP_AM = ["Hải Trung Kim", "Lư Trung Hỏa", "Đại Lâm Mộc", "Lộ Bàng Thổ", "Kiếm Phong Kim", "Sơn Đầu Hỏa",
    "Giản Hạ Thủy", "Thành Đầu Thổ", "Bạch Lạp Kim", "Dương Liễu Mộc", "Tuyền Trung Thủy", "Ốc Thượng Thổ",
    "Tích Lịch Hỏa", "Tùng Bách Mộc", "Trường Lưu Thủy", "Sa Trung Kim", "Sơn Hạ Hỏa", "Bình Địa Mộc",
    "Bích Thượng Thổ", "Kim Bạch Kim", "Phú Đăng Hỏa", "Thiên Hà Thủy", "Đại Trạch Thổ", "Thoa Xuyến Kim",
    "Tang Đố Mộc", "Đại Khê Thủy", "Sa Trung Thổ", "Thiên Thượng Hỏa", "Thạch Lựu Mộc", "Đại Hải Thủy"];
  var THAN = [["Thanh Long", 1], ["Minh Đường", 1], ["Thiên Hình", 0], ["Chu Tước", 0], ["Kim Quỹ", 1], ["Kim Đường", 1],
    ["Bạch Hổ", 0], ["Ngọc Đường", 1], ["Thiên Lao", 0], ["Huyền Vũ", 0], ["Tư Mệnh", 1], ["Câu Trần", 0]];
  var THAN_START = { 2: 0, 8: 0, 3: 2, 9: 2, 4: 4, 10: 4, 5: 6, 11: 6, 6: 8, 0: 8, 7: 10, 1: 10 };
  var TRUC = [["Kiến", 0, "Hợp xuất hành, gặp gỡ; kỵ động thổ"], ["Trừ", 1, "Hợp trừ bỏ việc cũ, chữa bệnh, dọn dẹp"],
    ["Mãn", 1, "Hợp cầu tài, mở cửa hàng, nhập kho"], ["Bình", 0, "Bình thường, hợp sửa sang, việc nhỏ"],
    ["Định", 1, "Hợp ký kết, giao dịch, nhập học"], ["Chấp", 1, "Hợp lập khế ước, xây dựng, tuyển người"],
    ["Phá", -1, "Kỵ việc lớn, chỉ hợp phá dỡ"], ["Nguy", -1, "Nên thận trọng, tránh việc mạo hiểm"],
    ["Thành", 1, "Hợp khai trương, cưới hỏi, nhập trạch"], ["Thâu", 0, "Hợp thu hoạch, thu nợ; kỵ khai trương"],
    ["Khai", 1, "Hợp khai trương, nhập trạch, cầu tài"], ["Bế", -1, "Kỵ khởi công, khai trương"]];
  var MUC = ["", "Xấu", "Kém", "Bình thường", "Khá", "Tốt"];

  function tietMonthChi(jd) { // tháng theo tiết khí: Lập xuân (315°) bắt đầu tháng Dần
    var deg = sunLongitudeRad(jd + 0.5) * 180 / PI;
    return (2 + INT(((deg - 315 + 360) % 360) / 30)) % 12;
  }
  function tuoi(dd, mm, yy) {
    var L = solar2Lunar(dd, mm, yy), y = L.year;
    return { lunarYear: y, canChi: canChiYear(y), chi: (y + 8) % 12, chiName: CHI[(y + 8) % 12],
      menh: NAP_AM[INT((((y - 4) % 60) + 60) % 60 / 2)], lunar: L };
  }
  function danhGia(dd, mm, yy, chiTuoi) {
    var L = solar2Lunar(dd, mm, yy), jd = L.jd, dchi = (jd + 1) % 12;
    var mchi = (L.month + 1) % 12, than = THAN[(dchi - THAN_START[mchi] + 12) % 12];
    var tr = TRUC[(dchi - tietMonthChi(jd) + 12) % 12];
    var score = 3, ly = [];
    score += than[1] ? 1 : -1;
    ly.push({ ok: than[1] ? 1 : -1, t: "Ngày " + (than[1] ? "Hoàng đạo" : "Hắc đạo") + " (" + than[0] + ")",
      n: than[1] ? "Ngày tốt, thuận cho nhiều việc" : "Không hợp việc lớn, khai trương" });
    score += tr[1];
    ly.push({ ok: tr[1], t: "Trực " + tr[0], n: tr[2] });
    var res = { L: L, canChiNgay: canChiDay(jd), than: than[0], hoangDao: !!than[1], truc: tr[0] };
    if (chiTuoi != null) {
      var diff = (dchi - chiTuoi + 12) % 12, ten = CHI[chiTuoi];
      if (diff === 6) { score -= 2; res.xung = true; ly.push({ ok: -1, t: "Xung tuổi " + ten, n: "Ngày " + CHI[dchi] + " xung " + ten + " – nên tránh việc quan trọng" }); }
      else if ((dchi + chiTuoi) % 12 === 1) { score += 1; ly.push({ ok: 1, t: "Lục hợp với tuổi " + ten, n: CHI[dchi] + " – " + ten + " hợp nhau" }); }
      else if (dchi % 4 === chiTuoi % 4 && dchi !== chiTuoi) { score += 1; ly.push({ ok: 1, t: "Tam hợp với tuổi " + ten, n: CHI[dchi] + " – " + ten + " cùng nhóm tam hợp" }); }
      else ly.push({ ok: 0, t: "Không xung tuổi " + ten, n: "Ngày " + CHI[dchi] + " – tuổi " + ten + " bình hòa" });
      res.gioTot = gioTotTheoTuoi(jd, chiTuoi);
    }
    if (res.xung) score = Math.min(score, 2);
    score = Math.max(1, Math.min(5, score));
    res.diem = score; res.muc = MUC[score]; res.lyDo = ly;
    return res;
  }
  function gioTotTheoTuoi(jd, chiTuoi) {
    var s = GIO_HD[((jd + 1) % 12) % 6], out = [];
    for (var i = 0; i < 12; i++) if (s.charAt(i) == "1" && (i - chiTuoi + 12) % 12 !== 6)
      out.push(CHI[i] + " (" + ((i * 2 + 23) % 24) + "–" + ((i * 2 + 1) % 24) + "h)");
    return out;
  }
  function isoWeek(dd, mm, yy) {
    var d = new Date(Date.UTC(yy, mm - 1, dd)), day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d - y0) / 86400000 + 1) / 7);
  }


  /* ---------- Lịch vạn niên chi tiết: 28 tú, giờ hắc đạo, hướng xuất hành, tuổi xung, sao tốt/xấu ----------
     Quy tắc sao tốt/xấu (Ngọc Hạp Thông Thư) theo bảng đối chiếu với dữ liệu lịch vạn niên phổ biến
     (lichvannien.net / xemlicham.com), mỗi sao một luật: tháng âm → chi ngày (mc) / can ngày (mn) /
     can hoặc chi (mx: <10 là can, ≥10 là chi+10) / chu kỳ JD (j60, j12) / tháng tiết khí (tp). Mang tính tham khảo văn hóa dân gian. */
  var SAO = [["Cát Khánh",1,"mc",[[9],[2],[11],[4],[1],[6],[3],[8],[5],[10],[7],[0]]],["Dân Nhật (Thời Đức)",1,"mc",[[6],[6],[6],[9],[9],[9],[0],[0],[0],[3],[3],[3]]],["Dịch Mã",1,"mc",[[8],[5],[2],[11],[8],[5],[2],[11],[8],[5],[2],[11]]],["Giải Thần",1,"mc",[[8],[8],[10],[10],[0],[0],[2],[2],[4],[4],[6],[6]]],["Hoàng Ân",1,"mc",[[10],[1],[2],[5],[9],[3],[0],[6],[11],[4],[8],[7]]],["Hoạt Điệu",1,"mc",[[5],[10],[7],[0],[9],[2],[11],[4],[1],[6],[3],[8]]],["Kính Tâm",1,"mc",[[7],[1],[8],[2],[9],[3],[10],[4],[11],[5],[0],[6]]],["Lộc Khố",1,"mc",[[4],[5],[6],[7],[8],[9],[10],[11],[0],[1],[2],[3]]],["Lục Hợp",1,"mc",[[11],[10],[9],[8],[7],[6],[5],[4],[3],[2],[1],[0]]],["Minh Tinh",1,"mc",[[8],[10],[0],[2],[4],[6],[8],[10],[0],[2],[4],[6]]],["Mãn Đức Tinh",1,"mc",[[2],[7],[4],[9],[6],[11],[8],[1],[10],[3],[0],[5]]],["Mẫu Thương",1,"mc",[[0,11],[0,11],[0,11],[2,3],[2,3],[2,3],[1,4],[1,4],[1,4],[8,9],[8,9],[8,9]]],["Nguyệt Giải",1,"mc",[[8],[8],[9],[9],[10],[10],[11],[11],[6],[6],[7],[7]]],["Nguyệt Không",1,"mn",[[8],[6],[2],[0],[8],[6],[2],[0],[8],[6],[2],[0]]],["Nguyệt Tài",1,"mc",[[6],[5],[5],[7],[9],[11],[6],[5],[5],[7],[9],[11]]],["Nguyệt Ân",1,"mn",[[2],[3],[6],[5],[4],[7],[8],[9],[6],[1],[0],[7]]],["Nguyệt Đức",1,"mn",[[2],[0],[8],[6],[2],[0],[8],[6],[2],[0],[8],[6]]],["Nguyệt Đức Hợp",1,"mn",[[7],[5],[3],[1],[7],[5],[3],[1],[7],[5],[3],[1]]],["Ngũ Phú",1,"mc",[[11],[2],[5],[8],[11],[2],[5],[8],[11],[2],[5],[8]]],["Phúc Hậu",1,"mc",[[2],[2],[2],[5],[5],[5],[8],[8],[8],[11],[11],[11]]],["Phúc Sinh",1,"mc",[[9],[3],[10],[4],[11],[5],[0],[6],[1],[7],[2],[8]]],["Phổ Hộ (Hội Hộ)",1,"mc",[[8],[2],[9],[3],[10],[4],[11],[5],[0],[6],[1],[7]]],["Quan Nhật",1,"mc",[[],[3],[],[],[6],[],[],[9],[],[],[0],[]]],["Sinh Khí",1,"mc",[[0],[1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[11]]],["Tam Hợp",1,"mc",[[6,10],[7,11],[0,8],[1,9],[2,10],[3,11],[0,4],[1,5],[2,6],[3,7],[4,8],[5,9]]],["Thiên Hỷ",1,"mc",[[10],[11],[0],[1],[2],[3],[4],[5],[6],[7],[8],[9]]],["Thiên Mã (Lộc Mã)",1,"mc",[[6],[8],[10],[0],[2],[4],[6],[8],[10],[0],[2],[4]]],["Thiên Phú",1,"mc",[[4],[5],[6],[7],[8],[9],[10],[11],[0],[1],[2],[3]]],["Thiên Phúc",1,"mn",[[5],[4],[],[7,9],[6,8],[],[1],[0],[],[3],[2],[]]],["Thiên Quan",1,"mc",[[10],[0],[2],[4],[6],[8],[10],[0],[2],[4],[6],[8]]],["Thiên Quý",1,"mn",[[0,1],[0,1],[0,1],[2,3],[2,3],[2,3],[6,7],[6,7],[6,7],[8,9],[8,9],[8,9]]],["Thiên Thành",1,"mc",[[7],[9],[11],[1],[3],[5],[7],[9],[11],[1],[3],[0]]],["Thiên Thụy",1,"j60",[25,26,28,37,59]],["Thiên Tài",1,"mc",[[4],[6],[8],[10],[0],[2],[4],[6],[8],[10],[0],[2]]],["Thiên Ân",1,"j60",[0,11,12,13,14,15,19,26,27,28,29,30,57,58]],["Thiên Đức",1,"mx",[[3],[18],[8],[7],[21],[0],[9],[12],[2],[1],[15],[6]]],["Thiên Đức Hợp",1,"mx",[[8],[15],[3],[2],[12],[5],[4],[21],[7],[6],[18],[1]]],["Thánh Tâm",1,"mc",[[11],[5],[0],[6],[1],[7],[2],[8],[3],[9],[4],[10]]],["Tuế Hợp",1,"mc",[[1],[0],[11],[10],[9],[8],[7],[6],[5],[4],[3],[2]]],["Tục Thế",1,"mc",[[1],[7],[2],[8],[3],[9],[4],[10],[5],[11],[6],[0]]],["U Vi Tinh",1,"mc",[[11],[4],[1],[6],[3],[8],[5],[10],[7],[0],[9],[2]]],["Yếu Yên (Thiên Quý)",1,"mc",[[2],[8],[3],[9],[4],[10],[5],[11],[6],[0],[7],[1]]],["Âm Đức",1,"mc",[[9],[7],[5],[3],[1],[11],[9],[7],[5],[3],[1],[11]]],["Ích Hậu",1,"mc",[[0],[6],[1],[7],[2],[8],[3],[9],[4],[10],[5],[11]]],["Đại Hồng Sa",1,"mc",[[0,1],[0,1],[0,1],[4,5],[4,5],[4,5],[6,7],[6,7],[6,7],[8,10],[8,10],[8,10]]],["Địa Tài",1,"mc",[[5],[7],[9],[11],[1],[3],[5],[7],[9],[11],[1],[3]]],["Băng Tiêu Ngọa Hãm",0,"mc",[[5],[0],[1],[2],[3],[10],[11],[6],[7],[8],[9],[4]]],["Cô Thần",0,"mc",[[10],[11],[0],[1],[2],[3],[4],[5],[6],[7],[8],[9]]],["Cửu Không",0,"mc",[[4],[1],[10],[7],[3],[0],[9],[6],[2],[11],[8],[5]]],["Hoang Vu",0,"mc",[[1,5,9],[1,5,9],[1,5,9],[0,4,8],[0,4,8],[0,4,8],[3,7,11],[3,7,11],[3,7,11],[2,6,10],[2,6,10],[2,6,10]]],["Hoàng Sa",0,"mc",[[6],[2],[0],[6],[2],[0],[6],[2],[0],[6],[2],[0]]],["Hà Khôi (Cẩu Giảo)",0,"mc",[[11],[6],[1],[8],[3],[10],[5],[0],[7],[2],[9],[4]]],["Hỏa Tai",0,"mc",[[1],[7],[2],[8],[3],[9],[4],[10],[5],[11],[6],[0]]],["Không Phòng",0,"mc",[[4],[5],[0],[10],[11],[7],[2],[3],[6],[8],[9],[1]]],["Kiếp Sát",0,"mc",[[11],[8],[5],[2],[11],[8],[5],[2],[11],[8],[5],[2]]],["Ly Sàng",0,"mc",[[9],[9],[9],[2,6],[2,6],[2,6],[10],[10],[10],[5],[5],[5]]],["Lôi Công",0,"mc",[[2],[11],[5],[8],[2],[11],[5],[8],[2],[11],[5],[8]]],["Lỗ Ban Sát",0,"mc",[[0],[0],[0],[3],[3],[3],[6],[6],[6],[9],[9],[9]]],["Lục Bất Thành",0,"mc",[[2],[6],[10],[5],[9],[1],[8],[0],[4],[11],[3],[7]]],["Nguyệt Hình",0,"mc",[[5],[0],[4],[8],[6],[1],[2],[9],[7],[11],[3],[10]]],["Nguyệt Hư (Nguyệt Sát)",0,"mc",[[1],[10],[7],[4],[1],[10],[7],[4],[1],[10],[7],[4]]],["Nguyệt Hỏa (Độc Hỏa)",0,"mc",[[5],[4],[3],[2],[1],[0],[11],[10],[9],[8],[7],[6]]],["Nguyệt Kiến Chuyển Sát",0,"mc",[[3],[3],[3],[6],[6],[6],[9],[9],[9],[0],[0],[0]]],["Nguyệt Phá",0,"tp",6],["Nguyệt Yếm Đại Họa",0,"mc",[[10],[9],[8],[7],[6],[5],[4],[3],[2],[1],[0],[11]]],["Ngũ Hư",0,"mc",[[5],[9],[1],[8],[0],[4],[11],[3],[7],[2],[6],[10]]],["Ngũ Quỹ",0,"mc",[[6],[2],[4],[9],[3],[8],[1],[5],[0],[11],[7],[10]]],["Nhân Cách",0,"mc",[[9],[7],[5],[3],[1],[11],[9],[7],[5],[3],[1],[11]]],["Phi Ma Sát (Tai Sát)",0,"mc",[[0],[9],[6],[3],[0],[9],[6],[3],[0],[9],[6],[3]]],["Phủ Đầu Sát",0,"mc",[[4],[4],[4],[7],[7],[7],[9],[9],[9],[0],[0],[0]]],["Quả Tú",0,"mc",[[4],[5],[6],[7],[8],[9],[10],[11],[0],[1],[2],[3]]],["Quỷ Khốc",0,"j12",[9]],["Sát Chủ",0,"mc",[[5],[0],[7],[3],[8],[10],[1],[11],[6],[9],[2],[4]]],["Tam Tang",0,"mc",[[4],[4],[4],[7],[7],[7],[10],[10],[10],[1],[1],[1]]],["Thiên Cương (Diệt Môn)",0,"mc",[[5],[0],[7],[2],[9],[4],[11],[6],[1],[8],[3],[10]]],["Thiên Hỏa",0,"mc",[[0],[3],[6],[9],[0],[3],[6],[9],[0],[3],[6],[9]]],["Thiên Lại",0,"mc",[[9],[6],[3],[0],[9],[6],[3],[0],[9],[6],[3],[0]]],["Thiên Ngục",0,"mc",[[0],[3],[6],[9],[0],[3],[6],[9],[0],[3],[6],[9]]],["Thiên Tặc",0,"mc",[[4],[9],[2],[7],[0],[5],[10],[3],[8],[1],[6],[11]]],["Thiên Ôn",0,"mc",[[7],[10],[4],[2],[6],[0],[9],[8],[5],[11],[1],[3]]],["Thần Cách",0,"mc",[[5],[3],[1],[11],[9],[7],[5],[3],[1],[11],[9],[7]]],["Thổ Cẩm",0,"mc",[[11],[11],[11],[2],[2],[2],[5],[5],[5],[8],[8],[8]]],["Thổ Phủ",0,"mc",[[2],[3],[4],[5],[6],[7],[8],[9],[10],[11],[0],[1]]],["Thổ Ôn (Thiên Cẩu)",0,"mc",[[4],[5],[6],[7],[8],[9],[10],[11],[0],[1],[2],[3]]],["Thụ Tử",0,"mc",[[10],[4],[11],[5],[0],[6],[1],[7],[2],[8],[3],[9]]],["Tiểu Hao",0,"mc",[[5],[6],[7],[8],[9],[10],[11],[0],[1],[2],[3],[4]]],["Tiểu Hồng Sa",0,"mc",[[5],[9],[1],[5],[9],[1],[5],[9],[1],[5],[9],[1]]],["Trùng Phục",0,"mn",[[6],[7],[5],[8],[9],[4],[0],[1],[5],[8],[9],[5]]],["Trùng Tang",0,"mn",[[0],[1],[5],[2],[3],[5],[6],[7],[5],[8],[9],[5]]],["Tội Chỉ",0,"mc",[[6],[0],[7],[1],[8],[2],[9],[3],[10],[4],[11],[5]]],["Tứ Thời Cô Quả",0,"mc",[[1],[1],[1],[4],[4],[4],[7],[7],[7],[10],[10],[10]]],["Vãng Vong (Thổ Kỵ)",0,"mc",[[2],[5],[8],[11],[3],[6],[9],[0],[4],[7],[10],[1]]],["Đại Hao (Tử Khí, Quan Phú)",0,"mc",[[6],[7],[8],[9],[10],[11],[0],[1],[2],[3],[4],[5]]],["Địa Phá",0,"mc",[[11],[0],[1],[2],[3],[4],[5],[6],[7],[8],[9],[10]]],["Địa Tặc",0,"mc",[[1],[0],[11],[10],[9],[8],[7],[6],[5],[4],[3],[2]]]];
  var TU = [
    ["Giác", "Giác Mộc Giao", 1, "Khởi công mọi việc, cưới hỏi, xây dựng, thi cử", "Chôn cất, sửa mộ"],
    ["Cang", "Cang Kim Long", 0, "Cắt may áo màn", "Cưới hỏi, xây dựng, khai trương, chôn cất"],
    ["Đê", "Đê Thổ Lạc", 0, "", "Khởi công, cưới hỏi, chôn cất, đi đường thủy"],
    ["Phòng", "Phòng Nhật Thố", 1, "Khởi công, cưới hỏi, xuất hành, chôn cất, nhậm chức", ""],
    ["Tâm", "Tâm Nguyệt Hồ", 0, "", "Khởi công, cưới hỏi, chôn cất, kiện tụng"],
    ["Vĩ", "Vĩ Hỏa Hổ", 1, "Khởi công, cưới hỏi, chôn cất, trổ cửa, đào ao, khai mương", "Đóng giường, đi thuyền"],
    ["Cơ", "Cơ Thủy Báo", 1, "Khởi tạo, chôn cất, trổ cửa, khai trương, xuất hành, tháo nước", "Đóng giường, đi thuyền"],
    ["Đẩu", "Đẩu Mộc Giải", 1, "Khởi tạo, xây dựng, sửa mộ, trổ cửa, tháo nước, may cắt", ""],
    ["Ngưu", "Ngưu Kim Ngưu", 0, "Đi thuyền, cắt may", "Khởi công, cưới hỏi, trổ cửa, làm thủy lợi, xuất hành"],
    ["Nữ", "Nữ Thổ Bức", 0, "Kết màn, may áo", "Khởi công, cưới hỏi, chôn cất, trổ cửa, kiện tụng"],
    ["Hư", "Hư Nhật Thử", 0, "", "Khởi công, cưới hỏi, khai trương, trổ cửa, đào kênh"],
    ["Nguy", "Nguy Nguyệt Yến", 0, "Lót giường", "Dựng nhà, trổ cửa, tháo nước, đào mương, đi thuyền"],
    ["Thất", "Thất Hỏa Trư", 1, "Khởi công, cưới hỏi, chôn cất, trổ cửa, tháo nước, đi thuyền", ""],
    ["Bích", "Bích Thủy Du", 1, "Khởi công, cưới hỏi, chôn cất, khai trương, xuất hành", ""],
    ["Khuê", "Khuê Mộc Lang", 0, "Dựng nhà, nhập học, cắt áo", "Chôn cất, khai trương, trổ cửa, tháo nước, đào ao"],
    ["Lâu", "Lâu Kim Cẩu", 1, "Khởi công, cưới hỏi, trổ cửa, cắt áo", "Đóng giường, đi thuyền"],
    ["Vị", "Vị Thổ Trĩ", 1, "Khởi tạo, cưới hỏi, chôn cất, gieo trồng", "Đi thuyền"],
    ["Mão", "Mão Nhật Kê", 0, "Xây dựng, tạo tác", "Chôn cất, cưới hỏi, trổ cửa, khai trương, xuất hành"],
    ["Tất", "Tất Nguyệt Ô", 1, "Khởi công, cưới hỏi, chôn cất, khai trương, xuất hành, đào kênh", "Đi thuyền"],
    ["Chủy", "Chủy Hỏa Hầu", 0, "", "Khởi công, chôn cất, nhậm chức, nhập học"],
    ["Sâm", "Sâm Thủy Viên", 1, "Khởi công, nhập học, mở cửa, may áo, đi thuyền", "Cưới hỏi, chôn cất, đóng giường"],
    ["Tỉnh", "Tỉnh Mộc Hãn", 1, "Khởi công, trổ cửa, tháo nước, nhập học, thi cử", "Chôn cất, may áo"],
    ["Quỷ", "Quỷ Kim Dương", 0, "Chôn cất, chặt cỏ phá đất, cắt áo", "Khởi công, cưới hỏi, trổ cửa, đào ao giếng, xây tường"],
    ["Liễu", "Liễu Thổ Chương", 0, "", "Khởi công, cưới hỏi, chôn cất, trổ cửa, đào ao"],
    ["Tinh", "Tinh Nhật Mã", 0, "Xây phòng mới", "Chôn cất, cưới hỏi, khai thông đường nước"],
    ["Trương", "Trương Nguyệt Lộc", 1, "Khởi công, cưới hỏi, chôn cất, trổ cửa, nhập học", "Làm hoặc sửa thuyền"],
    ["Dực", "Dực Hỏa Xà", 0, "Cắt áo", "Chôn cất, xây cất, cưới hỏi, trổ cửa"],
    ["Chẩn", "Chẩn Thủy Dẫn", 1, "Khởi công, cưới hỏi, chôn cất, nhập học, xuất hành", "Đi thuyền"]];
  var TRUC_VIEC = { // nên làm | không nên làm (theo 12 trực)
    "Kiến": ["Xuất hành, gặp gỡ, cầu tài", "Động thổ, đào giếng, chôn cất"],
    "Trừ": ["Dọn dẹp, chữa bệnh, cúng giải", "Cưới hỏi, xuất hành xa"],
    "Mãn": ["Cầu tài, khai trương, nhập kho, cúng tế", "Kiện tụng, chôn cất, nhậm chức"],
    "Bình": ["Sửa sang, nhập kho, bồi đắp, lót giường", "Đào mương, khoan giếng, khai thông nước"],
    "Định": ["Ký kết, giao dịch, cưới hỏi, nhập học", "Kiện tụng, xuất hành xa, chữa bệnh"],
    "Chấp": ["Lập khế ước, xây dựng, tuyển người", "Dời nhà, xuất hành, xuất tiền của"],
    "Phá": ["Phá dỡ nhà cũ, chữa bệnh", "Cưới hỏi, khai trương, ký kết, xuất hành"],
    "Nguy": ["Cúng tế, việc nhỏ", "Việc mạo hiểm, leo cao, đi thuyền, khởi công lớn"],
    "Thành": ["Khai trương, cưới hỏi, nhập trạch, nhập học", "Kiện tụng, tranh chấp"],
    "Thâu": ["Thu hoạch, thu nợ, nhập kho, mua hàng", "Khai trương, chôn cất, xuất hành"],
    "Khai": ["Khai trương, nhập trạch, cưới hỏi, cầu tài", "Chôn cất"],
    "Bế": ["Đắp đê, lấp hố, xây tường", "Khai trương, khởi công, xuất hành"] };
  var HY = ["Đông Bắc", "Tây Bắc", "Tây Nam", "Chính Nam", "Đông Nam", "Đông Bắc", "Tây Bắc", "Tây Nam", "Chính Nam", "Đông Nam"];
  var TAI = ["Đông Nam", "Đông Nam", "Chính Đông", "Chính Đông", "Chính Nam", "Chính Nam", "Tây Nam", "Tây Nam", "Chính Tây", "Chính Tây"];
  // Hạc thần: Kỷ Dậu(45) bắt đầu; 8 hướng lần lượt 6/5 ngày (tổng 44), 16 ngày lên trời (Quý Tỵ – Mậu Thân)
  var HAC = [["Đông Bắc", 6], ["Chính Đông", 5], ["Đông Nam", 6], ["Chính Nam", 5], ["Tây Nam", 6], ["Chính Tây", 5], ["Tây Bắc", 6], ["Chính Bắc", 5]];
  // Tuổi kỵ với ngày (đều có địa chi xung với chi ngày): (1) can bị can ngày khắc (can ngày + 4);
  // (2) tuổi có hành nạp âm bị hành nạp âm của ngày khắc. Khớp 11/12 ngày đối chiếu xemlicham.com
  // (ngày lệch duy nhất nguồn ghi "Giáp Ngọ" – chi Ngọ không xung Tuất, nhiều khả năng lỗi gõ).
  var NAP_HANH = "KHMTKHNTKMNTHMNKHMTKHNTKMNTHMN", HANH_KHAC = { K: "M", M: "T", T: "N", N: "H", H: "K" };
  function tuoiKy(can, chi, idx60) {
    var xc = (chi + 6) % 12, c1 = (can + 4) % 10, out = [CAN[c1] + " " + CHI[xc]];
    for (var k = 0; k < 60; k++) if (k % 12 === xc && k % 10 !== c1 && HANH_KHAC[NAP_HANH.charAt(idx60 >> 1)] === NAP_HANH.charAt(k >> 1))
      out.push(CAN[k % 10] + " " + CHI[xc]);
    return out;
  }
  function hacThan(idx60) {
    var k = (idx60 - 45 + 60) % 60;
    for (var i = 0; i < HAC.length; i++) { if (k < HAC[i][1]) return HAC[i][0]; k -= HAC[i][1]; }
    return "";
  }
  function chiTiet(dd, mm, yy) {
    var L = solar2Lunar(dd, mm, yy), jd = L.jd, can = (jd + 9) % 10, chi = (jd + 1) % 12, idx60 = (jd + 49) % 60;
    var g = danhGia(dd, mm, yy, null), m = L.month;
    var gio = function (good) {
      var s = GIO_HD[chi % 6], out = [];
      for (var i = 0; i < 12; i++) if ((s.charAt(i) == "1") === good)
        out.push({ cc: CAN[(2 * can + i) % 10] + " " + CHI[i], h: ((i * 2 + 23) % 24) + "h–" + ((i * 2 + 1) % 24) + "h" });
      return out;
    };
    var tot = [], xau = [];
    for (var i = 0; i < SAO.length; i++) {
      var s = SAO[i], k = s[2], hit = false;
      if (k === "mc") hit = s[3][m - 1].indexOf(chi) >= 0;
      else if (k === "mn") hit = s[3][m - 1].indexOf(can) >= 0;
      else if (k === "mx") hit = s[3][m - 1].indexOf(can) >= 0 || s[3][m - 1].indexOf(chi + 10) >= 0;
      else if (k === "j60") hit = s[3].indexOf(jd % 60) >= 0;
      else if (k === "j12") hit = s[3].indexOf(jd % 12) >= 0;
      else if (k === "tp") hit = chi === (tietMonthChi(jd) + s[3]) % 12; // theo tháng tiết khí (Nguyệt Phá = xung chi tháng)
      if (hit) (s[1] ? tot : xau).push(s[0]);
    }
    var tu = TU[((jd + 11) % 28 + 28) % 28], tv = TRUC_VIEC[g.truc] || ["", ""];
    return { L: L, ngay: CAN[can] + " " + CHI[chi], thang: canChiMonth(L.month, L.year), nam: canChiYear(L.year),
      napAm: NAP_AM[INT(idx60 / 2)], tietKhi: tietKhi(jd), truc: g.truc, than: g.than, hoangDao: g.hoangDao,
      tu: { ten: tu[0], day: tu[1], tot: !!tu[2], nen: tu[3], ky: tu[4] }, trucViec: { nen: tv[0], ky: tv[1] },
      gioTot: gio(true), gioXau: gio(false),
      huong: { hy: HY[can], tai: TAI[can], hac: hacThan(idx60) },
      xung: tuoiKy(can, chi, idx60),
      saoTot: tot, saoXau: xau };
  }

  root.Lunar = {
    jdFromDate: jdFromDate, jdToDate: jdToDate, solar2Lunar: solar2Lunar, lunar2Solar: lunar2Solar,
    canChiYear: canChiYear, canChiMonth: canChiMonth, canChiDay: canChiDay,
    canChiHour: canChiHour, tietKhi: tietKhi, gioHoangDao: gioHoangDao,
    tuoi: tuoi, danhGia: danhGia, chiTiet: chiTiet, isoWeek: isoWeek, CHI: CHI
  };
  if (typeof module !== "undefined") module.exports = root.Lunar;
})(typeof window !== "undefined" ? window : globalThis);
