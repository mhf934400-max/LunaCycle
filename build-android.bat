@echo off
setlocal
call npm install || exit /b 1
call npm run import:pwa || exit /b 1
call npm run build || exit /b 1
if not exist "android" (
  call npx cap add android || exit /b 1
)
call node scripts/apply-android-branding.mjs || exit /b 1
call npx cap sync android || exit /b 1
if exist "android\gradlew.bat" (
  pushd android
  call gradlew.bat assembleDebug || (popd & exit /b 1)
  popd
  echo APK ready at: android\app\build\outputs\apk\debug\app-debug.apk
) else (
  echo Android project ready. Open it with: npx cap open android
)
