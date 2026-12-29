# LunaCycle — Capacitor 9 Android Project

Complete, ready-to-upload **Capacitor 9** Android project bundling the full **LunaCycle** web app (`pwa-source/`), native bridge (`src/native-bridge.js`), automation scripts (`scripts/`), custom moon-and-ring launcher icons (`branding/android/res/`), and a GitHub Actions APK builder (`.github/workflows/build-apk.yml`).

## Build the APK on GitHub Actions (No Local Android Studio Required)
1. Unzip `LunaCycle-Capacitor-Android-Project.zip`.
2. Create a new repository on GitHub (private or public).
3. Upload **all contents inside the unzipped folder** directly to the root of the repository — including the hidden `.github/workflows/build-apk.yml` file (enable **Hidden items** in Windows File Explorer or press `Cmd + Shift + .` on macOS, or push via `git`).
   - `.gitignore` keeps `pwa-source/` tracked so `git add .` includes it.
4. Open the **Actions** tab on GitHub and wait for **Build LunaCycle Capacitor APK** to finish (or click **Run workflow**).
5. Download **`LunaCycle-APK`** under **Artifacts**, unzip it to get **`LunaCycle-debug.apk`**, copy it to your Android phone, and install it (allow *Install unknown apps* if prompted).

## Build Locally (Node.js 24+, JDK 21, Android Studio 2026.1.4+)
- macOS / Linux: `chmod +x build-android.sh && ./build-android.sh`
- Windows: `build-android.bat`
- Or run `npm run android:setup` and `npx cap open android` to build inside Android Studio.

## Notes
- `branding/android/res/values/luna_colors.xml` uses `luna_ic_launcher_background` so it does not overwrite Capacitor's default `colors.xml` or `ic_launcher_background.xml`.
- All cycle logs stay stored locally on the phone (`localStorage`). Use **Settings → Export JSON** before uninstalling or switching from a debug-signed APK to a release-signed APK.
