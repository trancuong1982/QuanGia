#!/bin/sh
# Test JVM cho phần thuần Java (UpdRules, Vault, Qgb). Cần mã nguồn org.json (github.com/stleary/JSON-java) biên dịch vào $JVMTEST/ojson.
J="${JVMTEST:-/home/claude/jvmtest}"
R="$(cd "$(dirname "$0")/../.." && pwd)"
P="$R/app/src/main/java/vn/tomtom/quangia"
cd "$J" && rm -rf out && mkdir out
javac -nowarn -encoding UTF-8 -cp ojson -d out "$P/UpdRules.java" "$P/Vault.java" "$P/Qgb.java" "$R"/tests/jvm/*.java 2>&1 | grep -v "^Picked\|^Note"
for c in "$@"; do java -Dstdout.encoding=UTF-8 -cp out:ojson vn.tomtom.quangia.$c 2>&1 | grep -v "^Picked"; done
