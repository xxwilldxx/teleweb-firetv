#!/usr/bin/env bash
# Compile l'APK sans Gradle : aapt2 (ressources) → javac → d8 (dex) → zipalign → apksigner.
# Usage : ./build.sh            → build/teleweb.apk
#         ./build.sh install    → compile puis installe sur le Firestick (FIRESTICK=ip:port)
set -euo pipefail
cd "$(dirname "$0")"

SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk-17}"
export PATH="$JAVA_HOME/bin:$PATH"   # d8 et apksigner appellent « java »
OUTILS="$SDK/build-tools/34.0.0"
ANDROID_JAR="$SDK/platforms/android-34/android.jar"
ADB="$SDK/platform-tools/adb"
FIRESTICK="${FIRESTICK:-192.168.0.4:5555}"
VERSION_CODE="${VERSION_CODE:-$(date +%y%m%d%H)}"

rm -rf build && mkdir -p build/gen build/classes

"$OUTILS/aapt2" compile --dir res -o build/res.zip
"$OUTILS/aapt2" link -o build/sans-dex.apk -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml -A assets --java build/gen build/res.zip \
  --rename-manifest-package fr.walid.teleweb3 \
  --min-sdk-version 25 --target-sdk-version 34 \
  --version-code "$VERSION_CODE" --version-name "0.1.$VERSION_CODE"

"$JAVA_HOME/bin/javac" -source 8 -target 8 -Xlint:-options -encoding UTF-8 \
  -bootclasspath "$ANDROID_JAR" -d build/classes \
  $(find src build/gen -name '*.java')
"$OUTILS/d8" --release --min-api 25 --lib "$ANDROID_JAR" --output build \
  $(find build/classes -name '*.class')

cp build/sans-dex.apk build/non-aligne.apk
(cd build && zip -q -j non-aligne.apk classes.dex)
"$OUTILS/zipalign" -f 4 build/non-aligne.apk build/aligne.apk

# Clé de signature locale, créée une fois (ne pas la perdre : elle permet les mises à jour)
if [ ! -f cle-signature.jks ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore cle-signature.jks -alias teleweb \
    -storepass teleweb -keypass teleweb -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=TeleWeb" >/dev/null 2>&1
fi
"$OUTILS/apksigner" sign --ks cle-signature.jks --ks-pass pass:teleweb \
  --out build/teleweb.apk build/aligne.apk
echo "APK : $(pwd)/build/teleweb.apk"

if [ "${1:-}" = "install" ]; then
  "$ADB" connect "$FIRESTICK" >/dev/null
  "$ADB" -s "$FIRESTICK" install -r build/teleweb.apk
fi
