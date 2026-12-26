# Akhada (Play Store app)

Standalone app: the Ustad shows desi exercises, coaches in Hindi, and the phone camera counts reps. Separate from Motion Arena: nothing here changes the live site.

| Folder | What |
|---|---|
| `www/` | The app (plain HTML/JS): `index.html`, `guide.html` (how to use), `privacy.html` |
| `android/` | Android wrapper, package `com.akhadafit.app`. Only permission: camera. No internet permission |
| `store/` | Play Store text (`listing.md`), icon, and `make.cjs` for the pictures |
| `test/` | `plan.test.mjs`, `detect.test.mjs` (Node), `session.e2e.cjs` (browser), `device.mjs` (emulator or phone) |

`node apps/akhada/build.mjs <out>` puts the pages and the pose AI files from `lib/` into one folder.
GitHub Actions ("Akhada Android app") builds an **unsigned** `.aab` and a debug `.apk`, and runs the emulator tests.
Sign the `.aab` with the upload key (`jarsigner`). The key is never stored here, because this repository is public.
For an update, raise `versionCode` and `versionName` in `android/app/build.gradle` and `VERSION` in `www/js/app.js`.
