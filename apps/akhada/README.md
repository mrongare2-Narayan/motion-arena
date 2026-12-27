# Akhada (Play Store app)

Standalone app: a 3D coach shows desi exercises (turn him with a finger, working muscles glow), coaches in Hindi, the phone camera counts reps, and a daily log adds up kg, rotations and reps. Separate from Motion Arena: nothing here changes the live site.

| Folder | What |
|---|---|
| `www/` | The app (plain HTML/JS): `index.html`, `guide.html` (how to use), `privacy.html` |
| `android/` | Android wrapper, package `com.akhadafit.app`. Only permission: camera. No internet permission |
| `store/` | Play Store text (`listing.md`), icon, and `make.cjs` for the pictures |
| `tools/` | `bake-body.py` makes `www/img/body3d.bin`, the 3D body: MakeHuman base mesh and shape targets, released by their makers as CC0 (see the script) |
| `test/` | `plan.test.mjs`, `i18n.test.mjs`, `detect.test.mjs`, `motion3.test.mjs` (Node), `session.e2e.cjs` (browser), `device.mjs` (emulator or phone) |

3D: `body3d.js` (WebGL drawing, heat), `rig.js` (bones, arms and legs that reach, effort per muscle), `motion3.js` (key poses of every move), `log.js` (kg and rotations). 
Languages: the text in the code is Hindi; `en.js` has the English for every line and `i18n.js` puts it in place. After changing any Hindi line run `node apps/akhada/test/i18n.test.mjs --list` to see what needs English.

Without WebGL the older 2D figure (`guru.js`) is shown.

`node apps/akhada/build.mjs <out>` puts the pages and the pose AI files from `lib/` into one folder.
GitHub Actions ("Akhada Android app") builds an **unsigned** `.aab` and a debug `.apk`, and runs the emulator tests.
Sign the `.aab` with the upload key (`jarsigner`). The key is never stored here, because this repository is public.
For an update, raise `versionCode` and `versionName` in `android/app/build.gradle` and `VERSION` in `www/js/app.js`.
