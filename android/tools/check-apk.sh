#!/usr/bin/env bash
# Stops the build if the finished app would leak something or ask for more than it should.
set -euo pipefail
apk="$1"; bt=$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1); n=0
ok(){ echo "PASS  $1"; }; bad(){ echo "FAIL  $1"; n=1; }
b=$("$bt/aapt2" dump badging "$apk"); p=$(echo "$b" | grep "^uses-permission" | sed "s/.*name='\([^']*\)'.*/\1/" | sort | tr '\n' ' ')
[ "$p" = "android.permission.VIBRATE " ] && ok "only permission is vibration" || bad "permissions: $p"
echo "$b" | grep -q "targetSdkVersion:'36'" && ok "targets Android 16" || bad "target version"
echo "$b" | grep -q "application-debuggable" && bad "debugging is on" || ok "debugging is off"
d=$(mktemp -d); unzip -q "$apk" -d "$d"; w="$d/assets/index.html"
[ "$(find "$d/assets" -type f | wc -l)" = 1 ] && ok "one page inside, nothing extra" || bad "extra files in assets"
grep -qE "https?://" "$w" && bad "web address in page" || ok "no web address in the page"
grep -q "Content-Security-Policy" "$w" && ok "page is locked against outside content" || bad "no content policy"
grep -qE "/\* |sourceMappingURL" "$w" && bad "comments or source map left" || ok "no comments or source map"
grep -rqlE "BEGIN (RSA |EC )?PRIVATE KEY|AIza[0-9A-Za-z_-]{30}|gh[pousr]_[0-9A-Za-z]{30}" "$d" && bad "secret found" || ok "no secrets found"
strings "$d"/classes.dex | grep -q "GameFiles" && bad "class names not shortened" || ok "code names shortened"
"$bt/apksigner" verify --print-certs "$apk" | grep "SHA-256" || bad "not signed"
"$bt/zipalign" -c -P 16 4 "$apk" && ok "aligned" || bad "alignment"
echo "size $(stat -c %s "$apk") bytes"; sha256sum "$apk"; exit $n
