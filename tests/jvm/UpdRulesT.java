package vn.tomtom.quangia;
import org.json.*;
import java.util.*;
/** Test JVM cho UpdRules (chạy: xem jvmtest/run.sh). */
public class UpdRulesT {
  static int ok=0, n=0;
  static void t(String id, String name, boolean c, Object x){ n++; if(c) ok++; System.out.println((c?"PASS ":"FAIL ")+id+" "+name+(c?"":" | "+x)); }
  static JSONObject rel(String tag, String name, String url, String dg, long size){
    return new JSONObject().put("tag_name",tag).put("draft",false).put("prerelease",false).put("body","x").put("assets", new JSONArray().put(new JSONObject().put("name",name).put("browser_download_url",url).put("digest",dg).put("size",size)));
  }
  public static void main(String[] a) throws Exception { run(); System.out.println(ok+"/"+n); if (ok!=n) System.exit(1); }
  public static void run() throws Exception {
    String S="f2e1612c490d4ec68efcfd24007c755199706951ecf4a16b7d11c7764b92c4d9", K="4e9ac6d4f12655f41d1d93b4bda617250bdfaddfc963515025b22509e728c24b";
    String U="https://github.com/trancuong1982/QuanGia/releases/download/v2.12/QuanGia.apk";
    UpdRules.Rel r=UpdRules.parse(rel("v2.12","QuanGia.apk",U,"sha256:"+S,559914));
    t("U1","Metadata đúng: nhận, lấy SHA-256 và dung lượng", r.ok && r.sha.equals(S) && r.size==559914 && r.ver.equals("2.12"), r.err);
    t("U2","Link ở kho khác: từ chối", !UpdRules.parse(rel("v2.12","QuanGia.apk",U.replace("trancuong1982","attacker"),"sha256:"+S,559914)).ok, "");
    t("U3","Tệp tên khác (QuanGia-2.12-rc1.apk): từ chối", !UpdRules.parse(rel("v2.12","QuanGia-2.12-rc1.apk",U,"sha256:"+S,559914)).ok, "");
    t("U4","Thiếu digest: từ chối, lý do rõ (không coi là đã mới nhất)", UpdRules.parse(rel("v2.12","QuanGia.apk",U,"",559914)).err.contains("SHA-256"), "");
    JSONObject d=rel("v2.12","QuanGia.apk",U,"sha256:"+S,559914); d.put("draft",true);
    t("U5","Bản nháp/prerelease: từ chối", !UpdRules.parse(d).ok, "");
    t("U6","Tag lạ (v2.12-rc1): từ chối", !UpdRules.parse(rel("v2.12-rc1","QuanGia.apk",U,"sha256:"+S,559914)).ok, "");
    t("U7","Chuyển hướng: github.com/objects.githubusercontent.com được; http, host lạ, cổng lạ, *.githubusercontent.com khác bị chặn",
      UpdRules.hostOk(U) && UpdRules.hostOk("https://objects.githubusercontent.com/x") && UpdRules.hostOk("https://release-assets.githubusercontent.com/x")
      && !UpdRules.hostOk("http://github.com/x") && !UpdRules.hostOk("https://evil.com/x") && !UpdRules.hostOk("https://raw.githubusercontent.com/x")
      && !UpdRules.hostOk("https://github.com:8443/x") && !UpdRules.hostOk("https://github.com.evil.com/x"), "");
    Set<String> k=Set.of(K), other=Set.of("00".repeat(32));
    String P="vn.tomtom.quangia";
    t("V1","Tệp đúng mọi điều kiện: đạt", UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,S,S,k,k,k).isEmpty(), "");
    t("V2","Tệp thiếu/truncated: từ chối", UpdRules.verify(P,P,50,49,"2.12","2.12",559000,559914,S,S,k,k,k).contains("không đủ"), "");
    t("V3","Sai băm: từ chối", UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,"ab".repeat(32),S,k,k,k).contains("SHA-256"), "");
    t("V4","Sai package: từ chối", !UpdRules.verify("com.evil",P,50,49,"2.12","2.12",559914,559914,S,S,k,k,k).isEmpty(), "");
    t("V5","versionCode không mới hơn: từ chối", !UpdRules.verify(P,P,49,49,"2.12","2.12",559914,559914,S,S,k,k,k).isEmpty(), "");
    t("V6","versionName khác tag: từ chối", !UpdRules.verify(P,P,50,49,"2.13","2.12",559914,559914,S,S,k,k,k).isEmpty(), "");
    t("V7","Khóa ký lạ (không trong danh sách duyệt): từ chối", UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,S,S,other,other,k).contains("danh sách"), "");
    t("V8","Khóa duyệt nhưng không nối tiếp khóa đang cài: từ chối", UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,S,S,k,k,other).contains("nối tiếp"), "");
    t("V9","Nhiều người ký/không đọc được chữ ký: từ chối", !UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,S,S,Set.of(K,"00".repeat(32)),k,k).isEmpty() && !UpdRules.verify(P,P,50,49,"2.12","2.12",559914,559914,S,S,Set.of(),k,k).isEmpty(), "");
  }
}
