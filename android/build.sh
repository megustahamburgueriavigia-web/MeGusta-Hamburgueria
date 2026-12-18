#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${BUILD_TOOLS:?}" "${ANDROID_JAR:?}" "${ECJ:?}" "${KEYSTORE:?}" "${PASSFILE:?}"
out=$(mktemp -d)
mkdir -p "$out/classes"
java -jar "$ECJ" -proc:none -encoding UTF-8 -8 -bootclasspath "$ANDROID_JAR" -d "$out/classes" Painel.java
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$out" "$out/classes/br/com/megusta/vigia/painel/Painel.class"
"$BUILD_TOOLS/aapt" package -f -M AndroidManifest.xml -S res -I "$ANDROID_JAR" -F "$out/base.apk"
(cd "$out" && zip -q base.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$out/base.apk" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out "$out/MeGusta-Painel.apk" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$out/MeGusta-Painel.apk"
echo "$out/MeGusta-Painel.apk"
