package vn.tomtom.quangia;

import org.json.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.*;

/** P0-02/03: khôi phục nguyên khối + ngắt ngang từng bước + kiểm định dạng/băm + Store an toàn. Chỉ dữ liệu giả. */
public class VaultT {
  static int ok = 0, n = 0;
  static void t(String id, String name, boolean c, Object x) { n++; if (c) ok++; System.out.println((c ? "PASS " : "FAIL ") + id + " " + name + (c ? "" : " | " + x)); }
  /** Giả lập app bị tắt ngang: Error không bị catch(Exception) trong mã bắt. */
  static class Kill extends Error { Kill(String s) { super(s); } }

  static Path tmp() throws IOException { return Files.createTempDirectory("qgv"); }
  static void w(File f, String s) throws IOException { f.getParentFile().mkdirs(); Files.write(f.toPath(), s.getBytes(StandardCharsets.UTF_8)); }
  static String book(String tag, String... files) {
    JSONArray docs = new JSONArray(); for (String f : files) docs.put(new JSONObject().put("id", "d_" + f).put("file", f));
    return new JSONObject().put("v", 1).put("assets", new JSONArray()).put("exps", new JSONArray().put(new JSONObject().put("id", "e1").put("amt", 50000).put("note", tag))).put("docs", docs).toString();
  }
  /** Ảnh chụp toàn bộ thư mục (tên tương đối → sha) để so byte-identical. */
  static TreeMap<String, String> snap(File base) throws Exception {
    TreeMap<String, String> m = new TreeMap<>();
    Files.walk(base.toPath()).filter(Files::isRegularFile).forEach(p -> { try { m.put(base.toPath().relativize(p).toString(), Vault.shaFile(p.toFile())); } catch (Exception e) { throw new RuntimeException(e); } });
    return m;
  }
  static TreeMap<String, String> live(File base) throws Exception {   // chỉ phần đang dùng: sổ chính + docs
    TreeMap<String, String> m = new TreeMap<>();
    File d = new File(base, "data.json"); if (d.isFile()) m.put("data.json", Vault.shaFile(d));
    File[] ds = new File(base, "docs").listFiles(); if (ds != null) for (File f : ds) m.put("docs/" + f.getName(), Vault.shaFile(f));
    return m;
  }
  /** Sổ A: dữ liệu + 2 tệp. */
  static File setupA(String data) throws Exception {
    File b = tmp().toFile();
    Vault v = new Vault(b); v.save(data); v.setGen(5);                 // sổ A đang ở thế hệ 5 (nháp đang mở gắn thế hệ 5)
    w(new File(b, "docs/a1.jpg"), "ANH-A1-" + "x".repeat(3000)); w(new File(b, "docs/a2.pdf"), "PDF-A2");
    return b;
  }
  static byte[] zipOf(String data, String[][] files) throws Exception {
    File b = tmp().toFile(); Vault v = new Vault(b); v.save(data);
    for (String[] f : files) w(new File(b, "docs/" + f[0]), f[1]);
    ByteArrayOutputStream bo = new ByteArrayOutputStream(); v.writeZip(bo, data, null); return bo.toByteArray();
  }
  static byte[] rawZip(String[][] entries) throws Exception {        // ZIP tự ráp (để thử dữ liệu xấu)
    ByteArrayOutputStream bo = new ByteArrayOutputStream(); ZipOutputStream z = new ZipOutputStream(bo);
    for (String[] e : entries) { z.putNextEntry(new ZipEntry(e[0])); z.write(e[1].getBytes(StandardCharsets.UTF_8)); z.closeEntry(); }
    z.finish(); return bo.toByteArray();
  }
  static String restoreWithCrash(File base, byte[] zip, String step) throws Exception {
    Vault v = new Vault(base);
    v.stage(new ByteArrayInputStream(zip));
    v.crash = s -> { if (s.equals(step)) throw new Kill(s); };
    try { v.commit(); return "completed"; } catch (Kill k) { return "killed"; }
  }

  public static void main(String[] a) throws Exception { run(); System.out.println(ok + "/" + n); if (ok != n) System.exit(1); }

  public static void run() throws Exception {
    String A = book("A", "a1.jpg", "a2.pdf");
    String[][] Bf = {{"b1.jpg", "ANH-B1"}, {"b2.jpg", "ANH-B2-" + "y".repeat(5000)}};
    String B = book("B", "b1.jpg", "b2.jpg");
    byte[] zB = zipOf(B, Bf);

    // ---------- khôi phục bình thường ----------
    File base = setupA(A); TreeMap<String, String> sA = live(base);
    Vault v = new Vault(base);
    JSONObject pv = v.stage(new ByteArrayInputStream(zB));
    t("R1", "Giải nén + kiểm: chưa đụng sổ/hồ sơ đang dùng; xem trước có 2 tệp, fmt 2", live(base).equals(sA) && pv.getInt("files") == 2 && pv.getInt("fmt") == 2, pv);
    v.commit();
    t("R2", "Khôi phục xong: sổ = B, hồ sơ = đúng 2 tệp B, không còn nhật ký/thư mục tạm",
      Vault.read(new File(base, "data.json")).equals(B) && new File(base, "docs/b1.jpg").isFile() && !new File(base, "docs/a1.jpg").exists()
      && !new File(base, "restore.journal").exists() && !new File(base, "rs_new").exists() && !new File(base, "rs_old").exists(), snap(base));
    t("R3", "Bản trước (data.prev.json) = sổ A – còn đường lui", Vault.read(new File(base, "data.prev.json")).equals(A), "");
    t("R4", "Khôi phục xong: thế hệ sổ 5 → 6 (nháp sổ A được cất riêng khi mở app)", new Vault(base).gen() == 6, new Vault(base).gen());

    // ---------- ngắt ngang từng bước: JSON KHÁC và JSON GIỐNG (lỗi cũ 2.11.2) ----------
    String[] steps = {"c.prep", "c.gen", "c.swap0", "c.swap1", "c.swap2", "c.data0", "save.tmp", "save.rotated", "c.data1", "c.done", "f.0", "f.1"};
    for (int same = 0; same < 2; same++) {
      String dataB = same == 1 ? A : B;                       // same=1: bản sao lưu có sổ GIỐNG HỆT sổ hiện tại nhưng hồ sơ khác
      byte[] z = zipOf(dataB, Bf);
      for (String st : steps) {
        File bs = setupA(A); TreeMap<String, String> before = live(bs);
        TreeMap<String, String> after = new TreeMap<>(); for (String[] f : Bf) after.put("docs/" + f[0], Vault.shaHex(f[1].getBytes(StandardCharsets.UTF_8)));
        after.put("data.json", Vault.shaHex(dataB.getBytes(StandardCharsets.UTF_8)));
        String r = restoreWithCrash(bs, z, st);
        String rec = new Vault(bs).recover();                  // mở lại app
        TreeMap<String, String> now = live(bs);
        boolean doneSide = st.equals("c.done") || st.startsWith("f.");
        boolean good = doneSide ? now.equals(after) : now.equals(before);
        boolean clean = !new File(bs, "restore.journal").exists() && !new File(bs, "rs_new").exists() && !new File(bs, "rs_old").exists();
        long g = new Vault(bs).gen();
        boolean genOk = doneSide ? g == 6 : g == 5;                     // thế hệ khớp bộ dữ liệu: nháp sổ cũ dùng tiếp (5) hoặc được cất riêng (6)
        t("K" + same + "." + st, (same == 1 ? "[sổ giống, ảnh khác] " : "") + "Tắt ngang tại " + st + " → mở lại còn trọn " + (doneSide ? "bộ MỚI (thế hệ 6: nháp cũ cất riêng)" : "bộ CŨ (thế hệ 5: nháp giữ nguyên)") + ", không lẫn, dọn sạch",
          r.equals("killed") && good && clean && genOk && !rec.equals("stuck"), r + " " + rec + " gen=" + g + " " + now + " clean=" + clean);
      }
    }
    // tắt ngang 2 lần (lúc khôi phục, rồi recover chạy lại nhiều lần) – idempotent
    { File bs = setupA(A); TreeMap<String, String> before = live(bs); restoreWithCrash(bs, zB, "c.data0");
      String r1 = new Vault(bs).recover(), r2 = new Vault(bs).recover();
      t("K.rep", "Mở lại nhiều lần: lần 1 trả bộ cũ, lần 2 không làm gì", r1.equals("rolled_back") && r2.equals("none") && live(bs).equals(before), r1 + r2); }

    // ---------- lỗi đổi tên / ghi (IOException) giữa chừng → tự trả bộ cũ ----------
    for (String st : new String[]{"c.swap1", "c.swap2", "c.data0", "c.data1"}) {
      File bs = setupA(A); TreeMap<String, String> before = live(bs);
      Vault vv = new Vault(bs); vv.stage(new ByteArrayInputStream(zB));
      vv.crash = s -> { if (s.equals(st)) throw new IOException("giả lập lỗi đĩa"); };
      String msg = ""; try { vv.commit(); } catch (Exception e) { msg = e.getMessage(); }
      t("E." + st, "Lỗi ghi tại " + st + ": báo lỗi rõ, sổ + hồ sơ cũ nguyên vẹn, thế hệ sổ giữ 5, không nhật ký treo",
        msg.contains("đã trả dữ liệu cũ") && live(bs).equals(before) && new Vault(bs).gen() == 5 && !new File(bs, "restore.journal").exists(), msg);
    }
    // máy chưa có thư mục hồ sơ
    { File bs = tmp().toFile(); Vault vv = new Vault(bs); vv.save(A); TreeMap<String, String> before = live(bs);
      restoreWithCrash(bs, zB, "c.data0"); String r = new Vault(bs).recover();
      t("K.nodocs", "Máy chưa có hồ sơ, tắt ngang lúc ghi sổ → trả về đúng trạng thái cũ (không có hồ sơ)", r.equals("rolled_back") && live(bs).equals(before), live(bs)); }

    // ---------- kiểm định dạng: mọi ca bị từ chối, dữ liệu trước test byte-identical ----------
    Object[][] bad = {
      {"V1", "data.json = {}", rawZip(new String[][]{{"data.json", "{}"}})},
      {"V2", "assets không phải mảng", rawZip(new String[][]{{"data.json", "{\"v\":1,\"assets\":{}}"}})},
      {"V3", "JSON cắt cụt", rawZip(new String[][]{{"data.json", B.substring(0, B.length() / 2)}})},
      {"V4", "Không có data.json", rawZip(new String[][]{{"meta.json", "{}"}})},
      {"V5", "Tệp trùng tên trong ZIP", dupZip(B)},
      {"V6", "Tên tệp nguy hiểm (../)", rawZip(new String[][]{{"data.json", B}, {"docs/../../evil.sh", "x"}})},
      {"V7", "Tệp lạ ngoài docs/", rawZip(new String[][]{{"data.json", B}, {"lib/x.so", "x"}})},
      {"V8", "Dữ liệu từ app mới hơn (schema v=2)", rawZip(new String[][]{{"data.json", "{\"v\":2,\"assets\":[]}"}})},
      {"V9", "Định dạng sao lưu mới hơn (fmt 3)", rawZip(new String[][]{{"meta.json", "{\"app\":\"QuanGia\",\"fmt\":3}"}, {"data.json", B}})},
      {"V10", "fmt 2 thiếu manifest", rawZip(new String[][]{{"meta.json", "{\"app\":\"QuanGia\",\"fmt\":2}"}, {"data.json", B}})},
      {"V11", "Ảnh bị sửa (băm sai)", tamper(zB, "docs/b1.jpg", "ANH-GIA")},
      {"V12", "Thiếu 1 ảnh so với manifest", drop(zB, "docs/b2.jpg")},
      {"V13", "Sổ bị sửa (băm sổ sai)", tamper(zB, "data.json", B.replace("50000", "90000"))},
      {"V14", "ZIP cụt (chép dở)", Arrays.copyOf(zB, zB.length / 2)},
      {"V15", "Bản cũ fmt 1 khai 3 tệp nhưng chỉ có 1", rawZip(new String[][]{{"meta.json", "{\"app\":\"QuanGia\",\"v\":1,\"docs\":3,\"docBytes\":5}"}, {"data.json", B}, {"docs/b1.jpg", "ANH-B"}})},
    };
    for (Object[] c : bad) {
      File bs = setupA(A); TreeMap<String, String> before = snap(bs);
      String msg = ""; try { new Vault(bs).stage(new ByteArrayInputStream((byte[]) c[2])); } catch (Throwable e) { msg = String.valueOf(e.getMessage()); }
      t((String) c[0], "Từ chối: " + c[1] + " – sổ/ảnh byte-identical", !msg.isEmpty() && snap(bs).equals(before) && !new File(bs, "rs_new").exists(), msg + " " + snap(bs).keySet());
    }
    { File bs = setupA(A); Vault vv = new Vault(bs); vv.maxFile = 1000; TreeMap<String, String> before = snap(bs); String msg = "";
      try { vv.stage(new ByteArrayInputStream(zB)); } catch (Exception e) { msg = e.getMessage(); }
      t("V16", "Tệp quá lớn bất thường: từ chối, không đụng dữ liệu", msg.contains("quá lớn") && snap(bs).equals(before), msg); }
    // bản cũ hợp lệ (2.11.x, fmt 1 không manifest) vẫn khôi phục được
    { byte[] legacy = rawZip(new String[][]{{"meta.json", "{\"app\":\"QuanGia\",\"v\":1,\"docs\":1,\"docBytes\":5}"}, {"data.json", B}, {"docs/b1.jpg", "ANH-B"}});
      File bs = setupA(A); Vault vv = new Vault(bs); String msg = "";
      try { vv.stage(new ByteArrayInputStream(legacy)); vv.commit(); } catch (Exception e) { msg = e.getMessage(); }
      t("V17", "Bản sao lưu cũ hợp lệ (fmt 1): khôi phục được, đủ ảnh", msg.isEmpty() && Vault.read(new File(bs, "data.json")).equals(B) && new File(bs, "docs/b1.jpg").isFile(), msg); }

    // ---------- vỏ .qgb: mật khẩu ----------
    { File bs = tmp().toFile(); File f = new File(bs, "x.qgb");
      try (OutputStream o = new FileOutputStream(f)) { Qgb.Out q = Qgb.open(o, "MatKhauTest!"); q.body.write(zB); q.finish(); }
      String m1 = "", m2 = "", m3 = ""; byte[] back = null;
      try { Qgb.body(f, "sai").close(); } catch (Exception e) { m1 = e.getMessage(); }
      try { Qgb.body(f, "").close(); } catch (Exception e) { m2 = e.getMessage(); }
      try (InputStream in = Qgb.body(f, "MatKhauTest!")) { back = Vault.readMax(in, 1 << 26); }
      byte[] all = Files.readAllBytes(f.toPath()); all[60] ^= 1; File g = new File(bs, "y.qgb"); Files.write(g.toPath(), all);
      try { Qgb.body(g, "MatKhauTest!").close(); } catch (Exception e) { m3 = e.getMessage(); }
      t("P1", "Sai mật khẩu → BAD_PW; thiếu mật khẩu → NEED_PW; đúng mật khẩu → đọc lại y nguyên; file bị sửa 1 bit → từ chối",
        m1.equals("BAD_PW") && m2.equals("NEED_PW") && Arrays.equals(back, zB) && m3.equals("BAD_PW"), m1 + m2 + m3); }

    // ---------- Store: đọc/ghi an toàn ----------
    { File bs = tmp().toFile(); Vault vv = new Vault(bs);
      vv.save(A); vv.save(B);                                     // chính = B, prev = A
      w(new File(bs, "data.json"), B.substring(0, 40));           // bản chính hỏng (cụt)
      String[] r = vv.load();
      File[] q = bs.listFiles((d, nm) -> nm.contains(".broken_"));
      t("S1", "Bản chính hỏng → dùng bản trước (src=prev), GIỮ bản hỏng để cứu (.broken_)", r[1].equals("prev") && r[0].equals(A) && q != null && q.length == 1, r[1]);
      w(new File(bs, "data.prev.json"), "{}");
      String[] r2 = vv.load();
      t("S2", "Cả 2 bản hỏng → src=broken, trả rỗng (JS không được ghi đè bằng sổ rỗng)", r2[1].equals("broken") && r2[0].isEmpty(), r2[1]);
      t("S3", "Ghi sổ không hợp lệ ({} / không phải object) → từ chối", !vv.save("{}") && !vv.save("[]") && !vv.save("abc"), "");
      File fresh = tmp().toFile();
      t("S4", "Máy mới chưa có sổ → src=none", new Vault(fresh).load()[1].equals("none"), "");
      Vault v3 = new Vault(tmp().toFile()); v3.save(A);
      v3.crash = s -> { if (s.equals("save.rotated")) throw new Kill(s); };
      try { v3.save(B); } catch (Kill k) { }
      String[] r3 = new Vault(v3.base).load();
      t("S5", "Tắt ngang giữa lúc ghi sổ (sau khi xoay bản trước) → mở lại đọc được bản cũ nguyên vẹn", r3[0].equals(A), r3[1]);
    }
  }

  static byte[] dupZip(String B) throws Exception {
    // ZipOutputStream chặn trùng tên → tự ghép 2 ZIP entry cùng tên bằng cách đổi tên byte
    byte[] z = rawZip(new String[][]{{"data.json", B}, {"data.jsoX", B}});
    byte[] k = "data.jsoX".getBytes(StandardCharsets.UTF_8), r = "data.json".getBytes(StandardCharsets.UTF_8);
    for (int i = 0; i + k.length <= z.length; i++) { boolean m = true; for (int j = 0; j < k.length; j++) if (z[i + j] != k[j]) { m = false; break; } if (m) System.arraycopy(r, 0, z, i, r.length); }
    return z;
  }
  static Map<String, byte[]> entries(byte[] z) throws Exception {
    LinkedHashMap<String, byte[]> m = new LinkedHashMap<>();
    try (ZipInputStream in = new ZipInputStream(new ByteArrayInputStream(z))) { ZipEntry e; while ((e = in.getNextEntry()) != null) m.put(e.getName(), in.readAllBytes()); }
    return m;
  }
  static byte[] rebuild(Map<String, byte[]> m) throws Exception {
    ByteArrayOutputStream bo = new ByteArrayOutputStream(); ZipOutputStream z = new ZipOutputStream(bo);
    for (Map.Entry<String, byte[]> e : m.entrySet()) { z.putNextEntry(new ZipEntry(e.getKey())); z.write(e.getValue()); z.closeEntry(); }
    z.finish(); return bo.toByteArray();
  }
  static byte[] tamper(byte[] z, String name, String val) throws Exception { Map<String, byte[]> m = entries(z); m.put(name, val.getBytes(StandardCharsets.UTF_8)); return rebuild(m); }
  static byte[] drop(byte[] z, String name) throws Exception { Map<String, byte[]> m = entries(z); m.remove(name); return rebuild(m); }
}
