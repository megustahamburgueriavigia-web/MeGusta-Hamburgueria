#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${BUILD_TOOLS:?}" "${ANDROID_JAR:?}" "${ECJ:?}" "${KEYSTORE:?}" "${PASSFILE:?}"
out=$(mktemp -d)
mkdir -p "$out/classes"
java -jar "$ECJ" -proc:none -encoding UTF-8 -8 -bootclasspath "$ANDROID_JAR" -d "$out/classes" Painel.java Alertas.java
"$BUILD_TOOLS/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$out" "$out/classes/br/com/megusta/vigia/painel/"*.class
: "${BUNDLETOOL:?}"
mkdir -p "$out/base/manifest" "$out/base/dex" "$out/base/assets/painel" "$out/base/assets/assets"
cp "$out/classes.dex" "$out/base/dex/"
cp ../dist/painel/index.html "$out/base/assets/painel/"
cp ../dist/{access.js,painel.webmanifest,icon-*.png,privacidade.html} "$out/base/assets/"
cp ../dist/assets/*.{js,css} "$out/base/assets/assets/"
"$BUILD_TOOLS/aapt2" compile --dir res -o "$out/resources.zip"
for kind in apk bundle; do
  args=()
  if [ "$kind" = bundle ]; then args+=(--proto-format); fi
  "$BUILD_TOOLS/aapt2" link "${args[@]}" -I "$ANDROID_JAR" --manifest AndroidManifest.xml -o "$out/$kind.zip" "$out/resources.zip"
done
(cd "$out" && zip -q apk.zip classes.dex && cd base && zip -qr ../apk.zip assets)
"$BUILD_TOOLS/zipalign" -f 4 "$out/apk.zip" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out "$out/MeGusta-Painel.apk" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose "$out/MeGusta-Painel.apk"
node ../scripts/check-links.mjs "$out/MeGusta-Painel.apk"
(cd "$out/base" && unzip -q ../bundle.zip && mv AndroidManifest.xml manifest/ && zip -qr ../base.zip .)
java -jar "$BUNDLETOOL" build-bundle --modules="$out/base.zip" --output="$out/MeGusta-Painel.aab"
java -m jdk.jartool/sun.security.tools.jarsigner.Main -keystore "$KEYSTORE" -storepass:file "$PASSFILE" "$out/MeGusta-Painel.aab" painel
java -jar "$BUNDLETOOL" validate --bundle="$out/MeGusta-Painel.aab"
echo "$out"
