# Whetstone for Android

An Android app that runs Whetstone entirely on the phone, with a copy of the home server's words, phrases and one user's stars and scores. It needs no network, no server and no sign-in.

## How it works

- The app is the web app from `apps/web`, packaged with Capacitor.
- `src/native-speaker.ts` takes the place of the browser's speech, which Android's web view does not have. It reads words aloud with the phone's text-to-speech engine.
- `src/local-backend.ts` takes the place of the server. It answers the same `/api` requests with the same rules: the shared Zod schemas, answer matching, masking, clamped scores and duplicate checks.
- `data/seed.json` is a copy of the database, made by `scripts/export-data.ps1`. The app loads it on first start and from then on keeps everything in the phone's local storage.
- Changes made on the phone stay on the phone. They are never sent back to the home server, and changes on the server do not reach the phone.
- There is one user, so Sign out is hidden.

## Layout

```
src/main.ts             starts the web app with the local back end
src/local-backend.ts    the API, answered on the phone
src/native-speaker.ts   pronunciation, spoken by the phone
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

## Build and run

See [Android app](../README.md#android-app-sdk-build) in the main README.
