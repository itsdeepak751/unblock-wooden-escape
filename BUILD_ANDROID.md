# Building for Android

The Android app is a Capacitor 7 shell around the same `dist/` bundle used by
the web and desktop builds. The native project is already committed under
`android/`, with generated launcher icons, splash screens and a dark wooden
window background.

## Current status

A debug APK **has been built and signature-verified on this machine**:

| Property | Value |
| --- | --- |
| File | `release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk` |
| Size | 4.86 MB (5,097,018 bytes) |
| Package | `com.unblockstudio.woodenescape` |
| Version | 1.0 (versionCode 1) |
| SDKs | minSdk 23, targetSdk/compileSdk 35 |
| Signature | Android debug key, v1 + v2 schemes verified |
| SHA-256 | `BC1B0917938A078DC3572B65A7736FCDE44290723B7733FCCEE84DB9053FD5FE` |

The build used a portable JDK 21 and Android SDK in the gitignored
`.toolchain/` folder, so no system-wide changes or admin rights were needed.
The APK has not been installed on a physical phone or emulator here; installation
instructions are below.

The newest Android command-line-tools ships an `android.exe` CLI that this host's
application-control policy blocks (os error 4551). The older Java-based
`sdkmanager` from command-line-tools build `13114758` works normally and is what
the recipe below uses.

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20+ | same as the web build |
| JDK | 21 | Capacitor 7 compiles its Android module with Java 21 source level |
| Android SDK | API 35 | `compileSdk`/`targetSdk` are 35, `minSdk` is 23 |
| Build tools | 35.0.0 | installed with the SDK |
| `adb` | platform-tools | optional, for installing over USB |

Android Studio is not required; the command-line SDK is enough. After installing
it (or extracting the portable copy described below), set:

```powershell
# Windows (example; adjust the SDK path)
setx ANDROID_HOME "$env:LOCALAPPDATA\Android\Sdk"
setx ANDROID_SDK_ROOT "%ANDROID_HOME%"
setx JAVA_HOME "C:\Program Files\Eclipse Adoptium\jdk-21.0.13.9-hotspot"
```

Open a new terminal so the variables are visible. Verify:

```powershell
java -version
adb version
```

The Kotlin/Gradle build itself downloads its dependencies on first run (network
required once); the resulting app is fully offline.

## Portable toolchain (no installer, no admin)

This is the exact recipe used to produce the APK in `release/`. Everything stays
inside `E:\unblock-wooden-escape\.toolchain`, which is gitignored.

```powershell
cd E:\unblock-wooden-escape
mkdir .toolchain

# JDK 21 (Temurin)
curl.exe -L --fail -o .toolchain\jdk21.zip `
  "https://api.adoptium.net/v3/binary/latest/21/ga/windows/x64/jdk/hotspot/normal/eclipse"
tar -xf .toolchain\jdk21.zip -C .toolchain

# Android command-line tools (Java-based sdkmanager build)
curl.exe -L --fail -o .toolchain\cmdline-tools.zip `
  "https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip"
mkdir .toolchain\sdk\cmdline-tools
tar -xf .toolchain\cmdline-tools.zip -C .toolchain\sdk\cmdline-tools
Rename-Item .toolchain\sdk\cmdline-tools\cmdline-tools .toolchain\sdk\cmdline-tools\latest

# Point the build at the portable toolchain for this shell only
$env:JAVA_HOME = "$PWD\.toolchain\jdk-21.0.13+9"
$env:ANDROID_HOME = "$PWD\.toolchain\sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME

# Accept licences, then install the packages Capacitor needs
[System.IO.File]::WriteAllText("$PWD\.toolchain\yes.txt", ("y`r`n" * 80))
cmd /c ".\.toolchain\sdk\cmdline-tools\latest\bin\sdkmanager.bat --sdk_root=`"$env:ANDROID_HOME`" --licenses < .toolchain\yes.txt"
cmd /c ".\.toolchain\sdk\cmdline-tools\latest\bin\sdkmanager.bat --sdk_root=`"$env:ANDROID_HOME`" `"platform-tools`" `"platforms;android-35`" `"build-tools;35.0.0`" < .toolchain\yes.txt"
```

The JDK folder name depends on the release (`jdk-21.0.13+9` at the time of
writing). Check it with `Get-ChildItem .toolchain -Directory`.

## Build the debug APK

From the repository root:

```powershell
npm install
npm run build                 # production web bundle -> dist/
npx cap sync android          # copy dist/ + plugins into android/
npm run android:assets        # regenerate launcher/splash art (optional)

# With the portable toolchain, set JAVA_HOME / ANDROID_HOME first (above)
cd android
.\gradlew.bat assembleDebug
```

Output:

```
android\app\build\outputs\apk\debug\app-debug.apk
```

The build is incremental; a warm build takes about 10 seconds, a cold clean
build about 50 seconds after Gradle itself has been downloaded.

Shortcut from the root (does the web build, sync, Gradle, and copies the APK to
`release/`):

```powershell
npm run android:apk
```

The `android:apk` script expects `JAVA_HOME` and `ANDROID_HOME` to be set, or a
system-installed JDK/SDK. With the portable toolchain from above:

```powershell
$env:JAVA_HOME = "$PWD\.toolchain\jdk-21.0.13+9"
$env:ANDROID_HOME = "$PWD\.toolchain\sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:apk
```

Install and launch on a connected device or emulator:

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
adb shell am start -n com.unblockstudio.woodenescape/.MainActivity
```

### Install on your phone without USB

The built APK is copied to `release/UNBLOCK-Wooden-Escape-1.0.0-debug.apk`.
Any of these works:

1. **LAN download** — copy it into `dist/` and open
   `http://<pc-lan-ip>:4173/unblock-wooden-escape.apk` in the phone browser
   while `npm run preview:lan` is running.
2. **USB / cloud** — transfer the file with Explorer, Google Drive, or any file
   transfer app.

On the phone, open the downloaded file and allow **Install unknown apps** for the
browser or file manager when prompted. The APK is signed with the standard debug
key, so no extra certificate is needed. After installation the app runs entirely
from its own assets and does not need the PC or a network connection.

Or open the native project directly:

```powershell
npm run cap:open   # Android Studio
```

## How the shell is configured

`capacitor.config.json`:

```json
{
  "appId": "com.unblockstudio.woodenescape",
  "appName": "UNBLOCK Wooden Escape",
  "webDir": "dist",
  "server": { "androidScheme": "https" },
  "android": { "backgroundColor": "#120B06", "allowMixedContent": false }
}
```

- `androidScheme: "https"` keeps `localStorage` on a secure origin and matches
  browser behaviour. The content is served from the APK's assets, not the
  network.
- `appId` is also the Java package and the Gradle `applicationId`.
- Version metadata lives in `android/app/build.gradle` (`versionCode 1`,
  `versionName "1.0"`). Bump both for every store upload.
- `@capacitor/app` is installed and `App.js` wires the hardware back button to
  the in-game back behaviour (pause dialog, then the previous screen).

### Icons and splash

Capacitor generates placeholder art. It is replaced by our own rasterizer:

```powershell
npm run android:assets
```

This writes every `mipmap-*/ic_launcher*.png` (including the adaptive foreground
and round icon), all `drawable*/splash.png` sizes, and sets
`ic_launcher_background` to `#1A0F08`. The artwork is generated by
`scripts/lib/icon-art.mjs`; there are no binary source images to maintain.

## Release build

1. Create a keystore (keep it out of version control):

   ```powershell
   keytool -genkeypair -v -keystore unblock-release.jks -keyalg RSA `
     -keysize 2048 -validity 10000 -alias unblock
   ```

2. Add `android/keystore.properties` (already covered by `.gitignore`):

   ```properties
   storeFile=../../unblock-release.jks
   storePassword=…
   keyAlias=unblock
   keyPassword=…
   ```

3. Add a `signingConfigs.release` block to `android/app/build.gradle` that reads
   those properties, and reference it from `buildTypes.release`.

4. Build:

   ```powershell
   cd android
   .\gradlew.bat assembleRelease
   ```

Output: `android/app/build/outputs/apk/release/app-release.apk` (or an `.aab`
with `bundleRelease` for Google Play).

5. Verify the signature before publishing:

   ```powershell
   apksigner verify --print-certs app-release.apk
   ```

Never commit the keystore or its passwords.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `JAVA_HOME is not set` | Install JDK 21 and set `JAVA_HOME` to its root |
| `SDK location not found` | Set `ANDROID_HOME`, or create `android/local.properties` with `sdk.dir=C\:\\path\\to\\Sdk` |
| `error: invalid source release: 21` | The build is using an older JDK; point `JAVA_HOME` at JDK 21 |
| `Unsupported class file major version` | Gradle is running on the wrong JDK; point `JAVA_HOME` at JDK 21 |
| `An Application Control policy has blocked this file` from `android.exe` | Use the Java-based `sdkmanager` from command-line-tools build 13114758 instead of the new Android CLI |
| White screen after launch | Run `npm run build && npx cap sync android` again; check `adb logcat` for asset errors |
| Changes not appearing | Capacitor copies `dist/`; a dev server URL is not used in this configuration |
| Build fails on `compileSdk 35` | Install Android SDK Platform 35 and Build-Tools 35.0.0 |

The app requests only `INTERNET` (Capacitor's default) and makes no network
calls; it can be shipped without a privacy policy beyond the store's standard
data-safety declaration.
