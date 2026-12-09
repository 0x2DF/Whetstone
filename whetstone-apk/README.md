# Whetstone for Android

An Android app that runs Whetstone entirely on the phone, with a copy of the home server's words, phrases and one user's stars and scores. It needs no network, no server and no sign-in.

## How it works

- The app is the web app from `apps/web`, unchanged, packaged with Capacitor.
- `src/local-backend.ts` takes the place of the server. It answers the same `/api` requests with the same rules: the shared Zod schemas, answer matching, masking, clamped scores and duplicate checks.
- `data/seed.json` is a copy of the database, made by `scripts/export-data.ps1`. The app loads it on first start and from then on keeps everything in the phone's local storage.
- Changes made on the phone stay on the phone. They are never sent back to the home server, and changes on the server do not reach the phone.
- There is one user, so Sign out is hidden.

## Layout

```
src/main.ts             starts the web app with the local back end
src/local-backend.ts    the API, answered on the phone
src/store.ts            the saved state and the first-start seed
src/apk.scss            hides Sign out
scripts/export-data.ps1 copies the database into data/seed.json
scripts/export.sql      the read-only query it runs
scripts/copy-web.mjs    copies the web app's page and pictures before each build
scripts/serve.mjs       serves the built app on http://localhost:4300 to try in a browser
scripts/make-icons.py   makes the launcher icons and splash picture from the site's favicon
android/                the Android project made by Capacitor
```

`data/`, `dist/`, `web-copy/` and the Android build output are not committed. The seed file holds an email address and personal scores.

## Needs

- The repository's own `npm install`, run in the repository root.
- Microsoft OpenJDK 21: `winget install Microsoft.OpenJDK.21`
- The Android SDK with platform 37 and build tools, in `%USERPROFILE%\Android\Sdk`. Android Studio installs these, or the command-line tools with `sdkmanager`.
- The app running in Docker, to export the data.

Set these in each new PowerShell window, or once in Windows settings:

```powershell
$env:JAVA_HOME = "C:\Program Files\Microsoft\jdk-21.0.13.103-hotspot"
```

```powershell
$env:ANDROID_HOME = "$env:USERPROFILE\Android\Sdk"
```

## Build

From this folder:

```powershell
npm install
```

Copy the data. With one user it is chosen for you; otherwise add `-Email name@example.com`:

```powershell
npm run export-data
```

Build the app and the APK:

```powershell
npm run build:apk
```

The APK is `android\app\build\outputs\apk\debug\app-debug.apk`.

## Install

Copy the APK to the phone and open it. Android asks once to allow installs from the app that opened it, such as Files.

With USB debugging on, this installs it from the PC instead:

```powershell
& "$env:USERPROFILE\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
```

Installing a newer APK over the old one keeps the phone's data. To start again from a fresh copy of the database, export it, rebuild, then clear the app's storage in Android's settings for Whetstone before opening it.

The APK is signed with a debug key made on this PC. It installs on your own devices, but is not suitable for the Play Store, and an APK built on another PC cannot update it without uninstalling first.
