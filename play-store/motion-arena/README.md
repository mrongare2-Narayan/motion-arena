# Motion Arena, Google Play edition

A standalone Android app with the 21 arena games and Dance Studio. No gym, yoga, Akhada or payment screens, and nothing
in here changes the live website.

- `web/` start page, game screen (`js/app.js`, forked from `js/tv.js`), TV camera page, help, privacy policy.
- `build-web.sh <out>` joins `web/` with the shared game files from the repository root (`js/`, `lib/`).
- `android/` small Java app that shows those pages full screen. Everything except TV pairing works offline.
- `listing/` texts, icon, banner, screenshots and Play Console answers.
- `test/emulator_test.py` smoke test, run by `.github/workflows/motion-arena-android.yml` on Android 12 and 16.

**Release:** raise `versionCode` in `android/app/build.gradle`, push, download the `app` artifact of the workflow run and sign
`app-release.aab` with the upload key (`jarsigner -keystore upload.jks -sigalg SHA256withRSA -digestalg SHA-256 app-release.aab upload`).
The upload key is not in this repository, because it is public.

**Hosted TV page:** the output of `build-web.sh` belongs in the `game/` folder of the `gh-pages` branch. The app, the listing and
the privacy policy link point to `https://mrongare2-narayan.github.io/motion-arena/game/`.
