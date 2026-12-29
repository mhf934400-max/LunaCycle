#!/usr/bin/env bash
set -e

node -e "const major = Number(process.versions.node.split('.')[0]); if (major < 24) { console.error('Capacitor 9 requires Node.js 24+. Current: ' + process.version); process.exit(1); }"

npm install
npm run import:pwa
npm run build

if [ ! -d "android" ]; then
  npx cap add android
fi

node scripts/apply-android-branding.mjs
npx cap sync android

if [ -x "android/gradlew" ]; then
  echo "Building debug APK..."
  (cd android && ./gradlew assembleDebug)
  echo "APK ready at: android/app/build/outputs/apk/debug/app-debug.apk"
else
  echo "Android project ready. Open it with: npx cap open android"
fi
