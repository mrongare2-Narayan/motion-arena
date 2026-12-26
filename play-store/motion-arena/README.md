# Motion Arena, Google Play edition

A standalone Android app with the 21 arena games and Dance Studio. No gym, yoga, Akhada or payment screens, and nothing
in here changes the live website.

- `web/` start page, game screen (`js/app.js`, forked from `js/tv.js`), TV camera page, help, privacy policy.
- `build-web.sh <out>` joins `web/` with the shared game files from the repository root (`js/`, `lib/`).
- `android/` small Java app that shows those pages full screen. Everything except TV pairing works offline.
- `listing/` texts, icon, banner, screenshots and Play Console answers.
- `test/emulator_test.py` smoke test, run by `.github/workflows/motion-arena-android.yml` on Android 12 and 16.

**Release:** raise `versionCode` in `android/app/build.gradle`, push, save the log of the workflow's `build` job and run
`sign_bundle.py <log> <upload.jks> <password file> <out.aab>`. It rebuilds the bundle, checks that every file matches the tested build, and signs it.
The upload key is not in this repository, because it is public.

**Hosted TV page:** the output of `build-web.sh` belongs in the `game/` folder of the `gh-pages` branch. The app, the listing and
the privacy policy link point to `https://mrongare2-narayan.github.io/motion-arena/game/`.
