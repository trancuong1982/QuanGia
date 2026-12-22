package vn.tomtom.quangia;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Set;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Lưu trữ an toàn (không phụ thuộc Android – có test JVM + test ngắt ngang từng bước).
 *
 *  Sổ:      data.json (chính) + data.prev.json (bản trước). Ghi: tmp → fsync → xoay prev → đổi tên; kiểm kết quả TỪNG bước.
 *           Đọc: chỉ nhận JSON object có mảng "assets"; chính hỏng → giữ nguyên bản hỏng (data.broken_*.json) và dùng prev.
 *  Hồ sơ:   docs/
 *  Khôi phục = giao dịch có nhật ký bền (restore.journal, ghi nguyên khối):
 *     PREP  : đã giải nén + kiểm đủ vào rs_new/ (data.json, docs/, manifest băm từng tệp), đã chụp bản cũ vào rs_old/
 *     SWAP  : đang đổi thư mục docs          → mở lại: TRẢ VỀ bộ cũ
 *     DATA  : đang ghi sổ mới                → mở lại: TRẢ VỀ bộ cũ
 *     DONE  : sổ + docs mới đã khớp manifest → mở lại: chỉ dọn rs_old
 *  Không bao giờ xác định "xong" chỉ bằng băm JSON; mọi lần trả về đều đối chiếu manifest của từng bộ.
 *  Nếu trả về thất bại: GIỮ nhật ký + mọi thư mục, báo trạng thái "cần xử lý" – không xóa gì. */
public final class Vault {
    final File base;
    /** Điểm ngắt dùng cho test ngắt ngang (null khi chạy thật). */
    interface Crash { void at(String step) throws IOException; }
    Crash crash = null;

    public Vault(File base) { this.base = base; }

    static final int SCHEMA_MAX = 1;            // phiên bản dữ liệu cao nhất bản app này hiểu
    static final int FMT = 2;                   // định dạng bản sao lưu (2 = có manifest băm)
    static final long MAX_DATA = 50_000_000L, MAX_FILE = 200_000_000L, MAX_TOTAL = 2_000_000_000L;
    static final int MAX_ENTRIES = 20_000;
    long maxFile = MAX_FILE, maxTotal = MAX_TOTAL;   // giới hạn (test có thể hạ xuống)

    File data() { return new File(base, "data.json"); }
    File prev() { return new File(base, "data.prev.json"); }
    File docs() { return new File(base, "docs"); }
    File journal() { return new File(base, "restore.journal"); }
    File rsNew() { return new File(base, "rs_new"); }
    File rsOld() { return new File(base, "rs_old"); }
    File genFile() { return new File(base, "book.gen"); }

    /** Thế hệ sổ (tăng mỗi lần thay sổ bằng khôi phục). -1 = chưa có tệp (máy cũ chưa chuyển). Nháp / nhắc / "Đã xong" gắn thế hệ này. */
    public synchronized long gen() {
        String s = read(genFile()).trim();
        try { return s.isEmpty() ? -1 : Long.parseLong(s); } catch (Exception e) { return -1; }
    }
    public synchronized void setGen(long g) throws IOException { writeAtomic(genFile(), String.valueOf(g).getBytes(StandardCharsets.UTF_8)); }

    private void hit(String step) throws IOException { if (crash != null) crash.at(step); }

    /* =========================== sổ =========================== */

    /** Bản sổ hợp lệ? (JSON object có mảng assets) – không kiểm nghiệp vụ, phần đó JS kiểm. */
    static boolean sane(String s) {
        if (s == null || s.length() < 2 || s.charAt(0) != '{') return false;
        try { return new JSONObject(s).optJSONArray("assets") != null; } catch (Exception e) { return false; }
    }

    /** Đọc sổ. src: main | prev | none (chưa có sổ – máy mới) | broken (có tệp nhưng không bản nào đọc được). */
    public synchronized String[] load() {
        File f = data(), p = prev();
        String a = read(f), b = read(p);
        if (sane(a)) return new String[]{a, "main"};
        if (!f.exists() && sane(b)) {               // lần ghi trước bị tắt ngang sau khi xoay bản trước: bản trước là bản đúng cuối cùng
            try { copy(p, f); if (sane(read(f))) return new String[]{b, "main"}; } catch (Exception ignored) {}
            return new String[]{b, "prev"};
        }
        if (f.exists()) quarantine(f);              // giữ bản hỏng để cứu, không ghi đè/xóa
        if (sane(b)) return new String[]{b, "prev"};
        if (p.exists()) quarantine(p);
        return new String[]{"", f.exists() || p.exists() ? "broken" : "none"};
    }

    void quarantine(File f) {
        try {
            File q = new File(base, f.getName().replace(".json", "") + ".broken_" + System.currentTimeMillis() + ".json");
            copy(f, q);
        } catch (Exception ignored) {}
    }

    /** Ghi sổ nguyên khối. Trả true chỉ khi tệp chính đã là đúng nội dung mới. */
    public synchronized boolean save(String json) {
        if (!sane(json)) return false;
        File f = data(), p = prev(), tmp = new File(base, "data.tmp");
        try {
            writeSync(tmp, json.getBytes(StandardCharsets.UTF_8));
            hit("save.tmp");
            if (f.isFile()) {
                if (sane(read(f))) {                                    // chỉ xoay bản chính khi nó còn tốt
                    if (p.exists() && !p.delete()) throw new IOException("không xóa được bản trước");
                    if (!f.renameTo(p)) throw new IOException("không xoay được bản trước");
                } else { quarantine(f); if (!f.delete()) throw new IOException("không thay được bản hỏng"); }
            }
            hit("save.rotated");
            if (!tmp.renameTo(f)) {
                if (!f.exists() && p.isFile()) copy(p, f);              // trả lại bản chính cũ
                throw new IOException("không đổi tên được");
            }
            return json.equals(read(f));
        } catch (Exception e) {
            tmp.delete();
            return false;
        }
    }

    /* =========================== sao lưu =========================== */

    /** Ghi ZIP: meta.json, manifest.json, data.json, docs/*. Trả số tệp hồ sơ. Lấy CÙNG một ảnh chụp sổ + danh sách hồ sơ. */
    public int writeZip(OutputStream body, String data, JSONObject metaExtra) throws Exception {
        if (!sane(data)) throw new Exception("Sổ hiện tại không hợp lệ – không sao lưu");
        File[] ds = docs().listFiles();
        TreeMap<String, File> files = new TreeMap<>();
        if (ds != null) for (File f : ds) if (f.isFile() && safeName(f.getName())) files.put(f.getName(), f);
        JSONObject man = new JSONObject().put("data", shaHex(data.getBytes(StandardCharsets.UTF_8)));
        JSONObject fm = new JSONObject();
        long nb = 0;
        for (File f : files.values()) { fm.put(f.getName(), new JSONObject().put("sha", shaFile(f)).put("size", f.length())); nb += f.length(); }
        man.put("files", fm);
        JSONObject meta = metaExtra == null ? new JSONObject() : metaExtra;
        meta.put("app", "QuanGia").put("v", 1).put("fmt", FMT).put("schema", new JSONObject(data).optInt("v", 1))
            .put("docs", files.size()).put("docBytes", nb);
        if (!meta.has("ts")) meta.put("ts", System.currentTimeMillis());
        ZipOutputStream zip = new ZipOutputStream(body);
        put(zip, "meta.json", meta.toString().getBytes(StandardCharsets.UTF_8));
        put(zip, "manifest.json", man.toString().getBytes(StandardCharsets.UTF_8));
        put(zip, "data.json", data.getBytes(StandardCharsets.UTF_8));
        byte[] buf = new byte[65536];
        for (File f : files.values()) {
            zip.putNextEntry(new ZipEntry("docs/" + f.getName()));
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            try (InputStream in = new FileInputStream(f)) { int r; while ((r = in.read(buf)) > 0) { zip.write(buf, 0, r); md.update(buf, 0, r); } }
            zip.closeEntry();
            if (!hex(md.digest()).equals(fm.getJSONObject(f.getName()).getString("sha"))) throw new Exception("Tệp " + f.getName() + " thay đổi trong lúc sao lưu – thử lại");
        }
        zip.finish();
        return files.size();
    }

    static void put(ZipOutputStream z, String n, byte[] b) throws IOException { z.putNextEntry(new ZipEntry(n)); z.write(b); z.closeEntry(); }

    /* =========================== khôi phục =========================== */

    /** Giải nén + kiểm cấu trúc vào rs_new/. Không đụng sổ/hồ sơ đang dùng. Trả thông tin để xem trước.
     *  Lỗi → ném Exception (lý do tiếng Việt), rs_new bị dọn, dữ liệu hiện tại nguyên vẹn. */
    public synchronized JSONObject stage(InputStream body) throws Exception {
        if (journal().exists()) throw new Exception("Lần khôi phục trước chưa xử lý xong – mở lại app để hoàn tất trước");
        File st = rsNew();
        deleteTree(st);
        File sd = new File(st, "docs");
        if (!sd.mkdirs()) throw new Exception("Không tạo được thư mục tạm");
        try {
            String data = null, meta = null, man = null;
            Set<String> seen = new HashSet<>();
            TreeMap<String, String[]> got = new TreeMap<>();   // tên → {sha, size}
            long total = 0; int n = 0;
            try (ZipInputStream zip = new ZipInputStream(body)) {
                ZipEntry e; byte[] buf = new byte[65536];
                while ((e = zip.getNextEntry()) != null) {
                    String name = e.getName();
                    if (++n > MAX_ENTRIES) throw new Exception("Bản sao lưu có quá nhiều tệp");
                    if (!seen.add(name)) throw new Exception("Bản sao lưu có tệp trùng tên (" + name + ")");
                    if (e.isDirectory()) { if (name.equals("docs/")) continue; throw new Exception("Bản sao lưu có thư mục lạ"); }
                    if (name.equals("data.json")) data = new String(readMax(zip, MAX_DATA), StandardCharsets.UTF_8);
                    else if (name.equals("meta.json")) meta = new String(readMax(zip, 100_000), StandardCharsets.UTF_8);
                    else if (name.equals("manifest.json")) man = new String(readMax(zip, 20_000_000), StandardCharsets.UTF_8);
                    else if (name.startsWith("docs/") && safeName(name.substring(5))) {
                        File f = new File(sd, name.substring(5));
                        MessageDigest md = MessageDigest.getInstance("SHA-256"); long w = 0;
                        try (FileOutputStream o = new FileOutputStream(f)) {
                            int r;
                            while ((r = zip.read(buf)) > 0) {
                                w += r; total += r;
                                if (w > maxFile || total > maxTotal) throw new Exception("Bản sao lưu quá lớn bất thường");
                                o.write(buf, 0, r); md.update(buf, 0, r);
                            }
                            o.getFD().sync();
                        }
                        got.put(name.substring(5), new String[]{hex(md.digest()), String.valueOf(w)});
                    } else throw new Exception("Bản sao lưu có tệp không hợp lệ (" + name + ")");
                }
            }
            if (data == null) throw new Exception("Bản sao lưu không có dữ liệu");
            if (!sane(data)) throw new Exception("Dữ liệu trong bản sao lưu không đúng định dạng sổ Quản Gia");
            JSONObject d = new JSONObject(data);
            int schema = d.optInt("v", 1);
            if (schema > SCHEMA_MAX) throw new Exception("Bản sao lưu từ phiên bản app mới hơn – cập nhật app rồi khôi phục");
            JSONObject m = meta == null ? new JSONObject() : new JSONObject(meta);
            if (!"QuanGia".equals(m.optString("app", "QuanGia"))) throw new Exception("Không phải bản sao lưu Quản Gia");
            int fmt = m.optInt("fmt", 1);
            if (fmt > FMT) throw new Exception("Bản sao lưu từ phiên bản app mới hơn – cập nhật app rồi khôi phục");
            int bad = 0;
            if (fmt >= 2) {
                if (man == null) throw new Exception("Bản sao lưu thiếu danh mục kiểm tra");
                JSONObject mo = new JSONObject(man), fm = mo.getJSONObject("files");
                if (!mo.getString("data").equals(shaHex(data.getBytes(StandardCharsets.UTF_8)))) throw new Exception("Dữ liệu sổ không khớp mã kiểm tra");
                if (fm.length() != got.size()) throw new Exception("Bản sao lưu thiếu ảnh/chứng từ (" + got.size() + "/" + fm.length() + " tệp)");
                for (Iterator<String> it = fm.keys(); it.hasNext(); ) {
                    String k = it.next(); String[] g = got.get(k);
                    JSONObject x = fm.getJSONObject(k);
                    if (g == null || !g[0].equals(x.getString("sha")) || Long.parseLong(g[1]) != x.getLong("size")) bad++;
                }
                if (bad > 0) throw new Exception(bad + " ảnh/chứng từ trong bản sao lưu bị hỏng hoặc không khớp");
            } else {                                                  // bản cũ (≤2.11): chỉ có số tệp + tổng byte
                long gb = 0; for (String[] g : got.values()) gb += Long.parseLong(g[1]);
                if (m.has("docs") && (m.optInt("docs") != got.size() || m.optLong("docBytes") != gb))
                    throw new Exception("Bản sao lưu thiếu ảnh/chứng từ (" + got.size() + "/" + m.optInt("docs") + " tệp)");
            }
            // manifest của bộ mới (tự tính) – dùng khi xác nhận/khôi phục giữa chừng
            JSONObject nm = new JSONObject().put("data", shaHex(data.getBytes(StandardCharsets.UTF_8)));
            JSONObject nf = new JSONObject(); for (String k : got.keySet()) nf.put(k, new JSONObject().put("sha", got.get(k)[0]).put("size", Long.parseLong(got.get(k)[1])));
            nm.put("files", nf);
            writeSync(new File(st, "manifest.json"), nm.toString().getBytes(StandardCharsets.UTF_8));
            writeSync(new File(st, "data.json"), data.getBytes(StandardCharsets.UTF_8));
            // tệp sổ nhắc tới nhưng bản sao lưu không có
            int missing = 0;
            java.util.regex.Matcher mm = java.util.regex.Pattern.compile("\"(?:file|photo)\":\"([A-Za-z0-9_-]{1,64}\\.[a-z0-9]{1,5})\"").matcher(data);
            HashSet<String> ref = new HashSet<>();
            while (mm.find()) if (ref.add(mm.group(1)) && !got.containsKey(mm.group(1))) missing++;
            return new JSONObject().put("meta", m).put("files", got.size()).put("missing", missing).put("fmt", fmt).put("schema", schema);
        } catch (Exception e) {
            deleteTree(st);
            throw e;
        }
    }

    /** Dữ liệu sổ trong bộ đã giải nén (để JS kiểm nghiệp vụ + xem trước). */
    public String stagedData() { return read(new File(rsNew(), "data.json")); }
    public void discardStage() { if (!journal().exists()) deleteTree(rsNew()); }

    /** Thay sổ + hồ sơ bằng bộ đã giải nén. Ném Exception nếu không xong (đã trả bộ cũ, hoặc báo cần xử lý). */
    public synchronized void commit() throws Exception {
        File st = rsNew(), old = rsOld(), sd = new File(st, "docs");
        if (journal().exists()) throw new Exception("Lần khôi phục trước chưa xử lý xong");
        JSONObject nm = new JSONObject(read(new File(st, "manifest.json")));
        String nd = read(new File(st, "data.json"));
        if (!verifySet(sd, nd, nm)) throw new Exception("Bộ khôi phục không còn nguyên vẹn – dữ liệu hiện tại giữ nguyên");
        // chụp bộ cũ: sổ (bản chính đang đọc được) + manifest hồ sơ cũ
        deleteTree(old);
        if (!old.mkdirs()) throw new Exception("Không tạo được thư mục tạm – dữ liệu hiện tại giữ nguyên");
        String[] cur = load();
        boolean hadDocs = docs().isDirectory();
        writeSync(new File(old, "data.json"), cur[0].getBytes(StandardCharsets.UTF_8));
        writeSync(new File(old, "manifest.json"), manifest(docs(), cur[0]).toString().getBytes(StandardCharsets.UTF_8));
        long g0 = Math.max(0, gen());
        JSONObject j = new JSONObject().put("gen", System.currentTimeMillis()).put("hadDocs", hadDocs).put("oldSrc", cur[1]).put("oldGen", g0);
        try {
            phase(j, "PREP"); hit("c.prep");
            setGen(g0 + 1); hit("c.gen");                 // thế hệ mới TRƯỚC khi đụng sổ/hồ sơ: tắt ngang từ đây vẫn biết nháp/nhắc cũ là của sổ trước
            phase(j, "SWAP"); hit("c.swap0");
            if (hadDocs && !docs().renameTo(new File(old, "docs"))) throw new IOException("Không thay được thư mục hồ sơ");
            hit("c.swap1");
            if (!sd.renameTo(docs())) throw new IOException("Không thay được thư mục hồ sơ");
            hit("c.swap2");
            phase(j, "DATA"); hit("c.data0");
            if (!save(nd)) throw new IOException("Không ghi được dữ liệu");
            hit("c.data1");
            if (!verifySet(docs(), load()[0], nm)) throw new IOException("Kiểm tra sau khôi phục không khớp");
            phase(j, "DONE"); hit("c.done");
        } catch (Exception e) {
            rollbackOrFlag();
            throw new Exception((e.getMessage() == null ? "Lỗi khôi phục" : e.getMessage()) + " – đã trả dữ liệu cũ, không mất gì");
        }
        try { finish(); } catch (Exception ignored) {}   // đã xong; dọn dở thì lần mở sau dọn tiếp (nhật ký DONE)
    }

    void rollbackOrFlag() throws Exception {
        String r = recover();
        if (!"rolled_back".equals(r) && !"none".equals(r)) throw new Exception("Khôi phục dở dang – app giữ nguyên các bản để xử lý, không xóa gì. Mở lại app.");
    }

    void finish() throws IOException {
        hit("f.0");
        deleteTree(rsOld());
        hit("f.1");
        deleteTree(rsNew());
        if (!journal().delete() && journal().exists()) throw new IOException("không xóa được nhật ký");
    }

    void phase(JSONObject j, String ph) throws Exception { j.put("phase", ph); writeAtomic(journal(), j.toString().getBytes(StandardCharsets.UTF_8)); }

    /** Gọi khi mở app. Trả: none | finished | rolled_back | stuck (giữ nguyên mọi thứ, cần người dùng xử lý). */
    public synchronized String recover() {
        File jf = journal();
        if (!jf.exists()) { deleteTree(rsNew()); deleteTree(rsOld()); new File(base, "data.tmp").delete(); return "none"; }
        try {
            JSONObject j = new JSONObject(read(jf));
            String ph = j.optString("phase");
            File old = rsOld(), st = rsNew();
            JSONObject nm = jsonOr(new File(st, "manifest.json"));
            if ("DONE".equals(ph)) {
                if (nm == null || verifySet(docs(), load()[0], nm)) { finish(); return "finished"; }
                return "stuck";
            }
            // chưa xong → trả bộ cũ
            JSONObject om = jsonOr(new File(old, "manifest.json"));
            String od = read(new File(old, "data.json"));
            if (om == null) {                                  // chưa kịp chụp bộ cũ = chưa đụng gì
                if ("PREP".equals(ph) || ph.isEmpty()) { if (j.has("oldGen")) setGen(j.getLong("oldGen")); deleteTree(old); deleteTree(st); jf.delete(); return "rolled_back"; }
                return "stuck";
            }
            File oldDocs = new File(old, "docs");
            boolean hadDocs = j.optBoolean("hadDocs", true);
            if (oldDocs.isDirectory()) {                       // hồ sơ cũ đang nằm ở rs_old/docs → đưa docs hiện tại (bộ mới) về chỗ tạm rồi trả bộ cũ
                if (docs().exists()) {
                    File park = new File(st, "docs");
                    if (park.exists()) { File p2 = new File(st, "docs_" + System.currentTimeMillis()); if (!docs().renameTo(p2)) return "stuck"; }
                    else if (!docs().renameTo(park)) return "stuck";
                }
                if (!oldDocs.renameTo(docs())) return "stuck";
            } else if (!hadDocs && docs().exists() && nm != null && sameFiles(docs(), nm)) {
                if (!docs().renameTo(new File(st, "docs"))) return "stuck";
            }
            // hồ sơ hiện tại phải đúng bộ cũ
            if (!sameFiles(docs().exists() ? docs() : null, om)) return "stuck";
            // sổ: đưa về bản cũ nếu khác
            if (!od.isEmpty()) {
                String now = load()[0];
                if (!od.equals(now) && !save(od)) return "stuck";
                if (!od.equals(load()[0])) return "stuck";
            } else if (nm != null && data().isFile() && nm.getString("data").equals(shaHex(read(data()).getBytes(StandardCharsets.UTF_8)))) {
                // máy chưa có sổ (hoặc sổ cũ hỏng – đã giữ bản .broken_) → cất sổ vừa khôi phục dở sang tệp riêng, không xóa
                if (!data().renameTo(new File(base, "data.rolledback_" + System.currentTimeMillis() + ".json"))) return "stuck";
            }
            if (j.has("oldGen")) setGen(j.getLong("oldGen"));   // trả bộ cũ → trả cả thế hệ cũ (nháp của sổ cũ vẫn dùng tiếp)
            deleteTree(old); deleteTree(st);
            if (!jf.delete()) return "stuck";
            return "rolled_back";
        } catch (Exception e) { return "stuck"; }
    }

    /** Bản cứu hộ: ZIP nguyên trạng mọi tệp trong thư mục dữ liệu (không đọc nội dung, không sửa). Trả số tệp. */
    static int rescueZip(File base, OutputStream out) throws IOException {
        ZipOutputStream z = new ZipOutputStream(out);
        int n = addTree(z, base, "");
        z.finish();
        return n;
    }
    static int addTree(ZipOutputStream z, File dir, String pfx) throws IOException {
        int n = 0; File[] k = dir.listFiles(); if (k == null) return 0;
        byte[] buf = new byte[65536];
        for (File f : k) {
            if (f.isDirectory()) { n += addTree(z, f, pfx + f.getName() + "/"); continue; }
            z.putNextEntry(new ZipEntry(pfx + f.getName()));
            try (InputStream in = new FileInputStream(f)) { int r; while ((r = in.read(buf)) > 0) z.write(buf, 0, r); }
            z.closeEntry(); n++;
        }
        return n;
    }

    /* =========================== kiểm tra =========================== */

    JSONObject manifest(File dir, String data) throws Exception {
        JSONObject fm = new JSONObject();
        File[] ds = dir.isDirectory() ? dir.listFiles() : null;
        if (ds != null) for (File f : ds) if (f.isFile()) fm.put(f.getName(), new JSONObject().put("sha", shaFile(f)).put("size", f.length()));
        return new JSONObject().put("data", shaHex(data.getBytes(StandardCharsets.UTF_8))).put("files", fm);
    }

    /** Thư mục có đúng các tệp trong manifest (tên, cỡ, băm) – không thiếu, không thừa. dir = null nghĩa là không có thư mục. */
    boolean sameFiles(File dir, JSONObject man) throws Exception {
        JSONObject fm = man.getJSONObject("files");
        File[] ds = dir == null ? null : dir.listFiles();
        int n = 0;
        if (ds != null) for (File f : ds) {
            if (!f.isFile()) return false;
            n++;
            JSONObject x = fm.optJSONObject(f.getName());
            if (x == null || x.getLong("size") != f.length() || !x.getString("sha").equals(shaFile(f))) return false;
        }
        return n == fm.length();
    }

    boolean verifySet(File dir, String data, JSONObject man) throws Exception {
        return man.getString("data").equals(shaHex(data.getBytes(StandardCharsets.UTF_8))) && sameFiles(dir, man);
    }

    /* =========================== tiện ích =========================== */

    static boolean safeName(String n) { return n != null && n.matches("[A-Za-z0-9_-]{1,64}\\.[a-z0-9]{1,5}"); }

    static String read(File f) {
        if (f == null || !f.isFile()) return "";
        try (InputStream in = new FileInputStream(f)) { return new String(readMax(in, MAX_DATA), StandardCharsets.UTF_8); } catch (Exception e) { return ""; }
    }

    static JSONObject jsonOr(File f) { try { String s = read(f); return s.isEmpty() ? null : new JSONObject(s); } catch (Exception e) { return null; } }

    static byte[] readMax(InputStream in, long max) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[16384]; int n; long t = 0;
        while ((n = in.read(buf)) > 0) { t += n; if (t > max) throw new Exception("Tệp quá lớn"); bo.write(buf, 0, n); }
        return bo.toByteArray();
    }

    static void writeSync(File f, byte[] b) throws IOException {
        try (FileOutputStream o = new FileOutputStream(f)) { o.write(b); o.getFD().sync(); }
    }

    /** Ghi nguyên khối: tmp → fsync → đổi tên. */
    static void writeAtomic(File f, byte[] b) throws IOException {
        File t = new File(f.getPath() + ".tmp");
        writeSync(t, b);
        if (!t.renameTo(f)) { t.delete(); throw new IOException("không ghi được " + f.getName()); }
    }

    static void copy(File a, File b) throws IOException {
        try (InputStream in = new FileInputStream(a); FileOutputStream o = new FileOutputStream(b)) {
            byte[] buf = new byte[65536]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); o.getFD().sync();
        }
    }

    static String shaFile(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(f)) { byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) md.update(b, 0, n); }
        return hex(md.digest());
    }

    static String shaHex(byte[] b) throws Exception { return hex(MessageDigest.getInstance("SHA-256").digest(b)); }

    static String hex(byte[] h) { StringBuilder b = new StringBuilder(); for (byte x : h) b.append(String.format("%02x", x)); return b.toString(); }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] k = f.listFiles();
        if (k != null) for (File x : k) deleteTree(x);
        f.delete();
    }
}
