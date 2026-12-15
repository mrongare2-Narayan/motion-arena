# 🏏 Cricket Live Studio (Motion Arena module)

Ball-by-ball cricket scoring, phone cameras over WebRTC, a live viewer page and a branded result poster.
Plain HTML/CSS/vanilla JS, no build step, no new frontend dependencies. It reuses `../lib/peerjs.min.js` and
`../lib/qrcode.js`, which Motion Arena already ships. Existing games are untouched. The only change outside this
folder is the **Sports → Cricket Live** card on the root `index.html`.

Open it at `https://<your-site>/cricket/` (or from Motion Arena home → 🏆 Sports → Cricket Live).

## Folder structure

```
cricket/
  index.html                 single-page app (hash routes: #/create, #/score, #/camera/123456, #/watch/123456 …)
  css/cricket.css            dark broadcast theme, mobile-first, safe-area aware
  js/config.js               brand, signaling server, TURN, camera slots, viewer limit, ad slots (no secrets)
  js/app.js                  services + router + top bar
  js/util.js                 tiny helpers (emitter, DOM, toast)
  js/core/scoring-engine.js  ⭐ pure scoring engine (no DOM) – event-sourced, undo, results
  js/adapters/
    storage.js               storage adapter (localStorage now; swap for native storage later)
    camera.js                camera adapter (MediaDevices now; swap for a native camera plugin later)
    signaling-peerjs.js      real signaling adapter (PeerJS / WebRTC)
    signaling-local.js       DEMO adapter (BroadcastChannel, same browser only, no video)
  js/managers/
    match-manager.js         create/load/save/list matches, owns the engine
    signaling-manager.js     MatchHost (scorer) / MatchClient (camera, viewer): heartbeats, auto-reconnect
    camera-manager.js        LocalCamera + CameraRegistry (3 slots, programme feed) + wake lock
    broadcast-manager.js     pushes score to everyone, forwards programme video to viewers
    scorer-session.js        glues match + host + cameras + broadcast on the scorer phone
    branding.js              logo, "Powered by", QR codes, share, result poster (canvas)
  js/ui/                     screens: setup.js, studio.js (pairing/scoring/promo), camera.js, viewer.js, summary.js, components.js
  server/                    OPTIONAL self-hosted signaling server (Node, PeerJS protocol)
../test/cricket-scoring.test.mjs   scoring engine tests (node, no browser)
../test/cricket-e2e.mjs            end-to-end test: scorer + camera + viewer in 3 browser contexts with a fake camera
```

## Screens

1. **Home**: create, join, camera studio, live broadcast, history, and continue an unfinished match.
2. **Create match**: team names, short names, title, venue.
3. **Team selection**: squad (up to 16), tick the playing XI, reorder the batting order.
4. **Match setup**: overs, toss winner and decision, free hit, max overs per bowler, wide/no-ball runs.
5. **Camera pairing**: QR code and 6-digit code for camera phones, 3 camera slots, "use this phone's camera", viewer QR.
6. **Camera preview**: runs on the camera phone. Shows the full-screen preview, front/rear and device choice, start/stop, connection state and whether the scorer is *actually receiving* the video.
7. **Scoring console**: big keypad (0 1 2 3 4 6 Wide, No Ball, Bye, Leg Bye, Wicket, Undo), a camera switcher, strike swap, bowler change, retire and end innings.
8. **Viewer**: video with a score bug, scoreboard, last six balls, commentary, scorecard, share button and QR code.
9. **Match summary**: result, full scorecard, fall of wickets, a branded poster to download or share, and the size of the audit log.
10. **Match history**: every match saved on this phone, with resume or delete.
11. **Pre-match promo**: branded screen with both teams, toss result and a "scan to watch" QR code.

## Scoring rules implemented

The engine lives in `js/core/scoring-engine.js` and has 71 tests in `test/cricket-scoring.test.mjs`.

- Only legal deliveries count towards the 6-ball over. Wides and no-balls are re-bowled.
- **Wide**: 1 run plus any runs taken, all counted as wides and charged to the bowler. It is not a ball faced. Only stumped, hit wicket, run out or obstructing can happen on a wide.
- **No-ball**: 1 run penalty. Runs off the bat go to the batter, and the delivery counts as a ball faced. Byes or leg-byes on a no-ball go to b/lb and are not charged to the bowler. Only run out or obstructing can happen on a no-ball. The next ball is a **free hit** (configurable), and the free hit carries over if that ball is a wide or no-ball.
- **Bye / Leg-bye**: counted separately as legal balls and balls faced. They are not charged to the bowler.
- **Strike**: rotates on odd runs actually run (penalty runs don't count) and at the end of every over.
- **Wickets**: bowled, caught, LBW, stumped, hit wicket, run out and obstructing. Only the right types get bowler credit. For a run out you choose **which batter** is out and how many runs were completed first. Under the 2022 Laws, after a catch the new batter takes strike.
- **Retirements**: retired hurt (not a wicket, the batter can return) and retired out.
- **Bowlers**: nobody can bowl two overs in a row. There is an optional limit on overs per bowler, mid-over bowler changes are allowed, and maidens are calculated.
- **Innings ends** on all out (XI − 1 wickets), overs complete, target reached, or a manual declaration.
- **Calculated stats**: runs, wickets, overs, CRR, RRR, target, need X off Y, batter runs/balls/4s/6s/SR, bowler O-M-R-W/economy/wides/no-balls, extras breakdown, fall of wickets, last six balls, commentary, and the result (won by runs, by wickets with balls left, or tie).
- **Event sourcing**: the match is `config + log`. Every action is an event, and the state is always rebuilt by replaying the log. **Undo** is itself an event, so it restores the exact previous state and the correction stays in the audit log. An illegal event is rejected and nothing is recorded.

## How the phones connect (honest version)

- The **scorer phone is the host**. Camera phones and viewers connect to the peer id `ma-cricket-<6-digit code>`.
- **Signaling** (the WebRTC handshake) uses a PeerJS server. The default is the free public PeerJS cloud (`0.peerjs.com`), the same one Motion Arena already uses. After pairing, video and score data go **directly phone to phone** over WebRTC.
- **Video path**: camera phone → scorer phone (WebRTC). The scorer phone then forwards the chosen programme camera to viewers, up to `CONFIG.viewers.maxVideo` (default 3). Each extra viewer uses more of the scorer phone's upload bandwidth. Viewers beyond the limit still get the live score.
- **Score sync**: after every event the scorer sends the full `config + log` snapshot. Viewers rebuild the scoreboard with the same engine, so the numbers always match. If a viewer reconnects or the scorer phone reloads, the next snapshot brings everyone back in sync.
- **Robustness**: a heartbeat every 3 s marks a device lost after 10 s. Clients reconnect automatically with backoff. A camera that drops can rejoin into its old slot, and the programme switches to any live camera when the on-air one is lost. When the scorer phone reloads, it re-registers the same code and the cameras re-send their video. The scorer can also ask a camera to reconnect. The camera and scorer screens use a wake lock so the screen stays on.
- **Demo mode** (`?demo=1`) connects tabs of **one browser on one device** with BroadcastChannel. The score syncs but no video is sent. It is clearly labelled everywhere it is active and should not be mistaken for two-phone mode.
- **What was tested**: in Chrome with a fake camera and a local signaling server, using 3 separate browser contexts (`test/cricket-e2e.mjs`): the camera reaches the scorer, the scorer forwards video to the viewer, the score syncs, a dropped camera is detected and rejoins, and the scorer phone reloads and recovers. This has **not yet been tested on two real Android phones over real Wi-Fi or mobile data**. Please do that before release (see below).

## Setup

1. Host the repo on any HTTPS static host. GitHub Pages already works for Motion Arena. **The camera needs HTTPS** (or `localhost`).
2. Open `https://<site>/cricket/`.
3. Optional, recommended for a release: run your own signaling server and TURN server (see below), then put them in `js/config.js`:
   ```js
   signaling: { host: 'signal.example.com', port: 443, path: '/', secure: true,
                iceServers: [{ urls: 'stun:stun.l.google.com:19302' },
                             { urls: 'turn:turn.example.com:3478', username: 'cricket', credential: '…' }] }
   ```
   You can also pass `?peerhost=…&peerport=…` in the URL for a quick test. The QR codes carry those settings to the other phones.

### Own signaling server (optional)
```
cd cricket/server && npm install && PORT=9000 npm start
```
This is a small PeerJS server (`server.js`). It only handles the handshake, never video or scores. Host it on Render, Railway, Fly.io or a VPS behind HTTPS. Then you no longer depend on the free public PeerJS server, which has no uptime guarantee.

### TURN server (strongly recommended)
About 10–20% of real-world connections, especially on **mobile data or carrier-grade NAT**, cannot go phone to phone and need a TURN relay. PeerJS's built-in defaults include a public TURN server, but it is shared and has no guarantee. For a release, run **coturn** on a small VPS or use a paid TURN service (Twilio, Metered, Cloudflare), and put it in `iceServers`. Short-lived TURN credentials should come from your server. **Never ship a paid TURN secret in frontend code.**

## Two-phone test (Phone 1 = camera, Phone 2 = scorer)

1. Put both phones on the **same Wi-Fi** for the first test. Open the site in Chrome on both.
2. **Phone 2**: Cricket Live → Create match → enter teams → players → setup → **Create match**. The pairing screen shows a QR code and a 6-digit code, and the status should say "Online – devices can join".
3. **Phone 1**: scan the QR code, or go to Cricket Live → Camera studio → enter the code. Allow the camera. The top-right pill must change from "Preview only – not sent" to "✓ Sending to scorer", then **ON AIR**.
4. **Phone 2**: slot "Main camera" shows **Live video** and the preview plays. Tap **Scoring console** → choose openers → score.
5. Optional: open the viewer link or QR code on a third device or laptop. The score updates on every ball.
6. Disconnect test: lock Phone 1 or turn its Wi-Fi off. Phone 2 shows **Disconnected** within about 10 s. Turn it back on and the camera reconnects by itself (or tap **Reconnect**).
7. Repeat on **mobile data** for one phone. If it never connects there, you need a TURN server.

Automated checks: `node test/cricket-scoring.test.mjs` and `node test/cricket-e2e.mjs`. The second one needs Playwright, a static server and the local signaling server; see the header of that file.

## Known limitations

- The scorer phone is the single source of truth. There is no cloud database, so if that phone is lost the match only exists in its browser storage. Scores keep working offline on that phone, but devices can't pair without internet.
- Viewer video is forwarded by the scorer phone, so it is limited to a few viewers. Big audiences need a media server or YouTube.
- There is no audio, because cameras send video only. That avoids feedback and saves bandwidth.
- iPhone Safari works for scoring and viewing. As a camera it must stay in the foreground, since iOS stops the camera in the background.
- **YouTube Live is not implemented.** Browsers can't send RTMP; see the plan below.
- Players are identified by name within a team, so names must be unique per team.
- There is no DLS, no penalty runs (5-run awards) and no super over yet. The engine is built so these can be added as new event types.

## Future: three cameras

The architecture is already in place: `CameraRegistry` has 3 slots (Main, Side, Boundary), slot preference is sent in the camera QR code and join screen, and the programme can be switched with `replaceTrack` without renegotiation. To scale up:
1. Test 3 camera phones into one scorer on good Wi-Fi. That is 3 incoming 720p streams, which is fine on mid-range phones. Lower the camera resolution in `adapters/camera.js` if it heats up.
2. Add camera thumbnails with `RTCRtpReceiver.getStats()` showing bitrate and packet loss for each slot.
3. If the scorer phone struggles, move programme switching to a small SFU (LiveKit, mediasoup, Janus). Camera phones publish there, and the scorer only sends "switch to camera N".

## Future: YouTube integration

1. Add a server-side media component, for example LiveKit Egress, or mediasoup/Janus plus FFmpeg. It receives the programme WebRTC stream, draws the score overlay (from the same event log) and pushes **RTMPS** to YouTube.
2. The YouTube stream key stays on the server. The app only calls your API with "start/stop broadcast for match X".
3. Use the YouTube Live Streaming API with OAuth so each organiser can go live on their own channel.
4. `BroadcastManager.youtube()` returns `available: false` until this exists, and the UI never claims otherwise.

## Future: Android / iOS apps (Capacitor)

The code is already split so the web app can be wrapped:
- **Core logic has no browser APIs.** The scoring engine runs in Node, a browser or a WebView.
- **Device access sits behind adapters.** Swap in `adapters/camera.js` for a native camera or streaming plugin if needed, `adapters/storage.js` for Capacitor Preferences or SQLite, and the signaling adapter for your own server. Business logic does not change.
- **All endpoints are in `config.js`.** Hash routing works from a local `file://` or `capacitor://` origin, and the layout uses `env(safe-area-inset-*)`.

Steps:
1. Run `npm i @capacitor/core @capacitor/cli @capacitor/android`, then `npx cap init`. Use the repo root as `webDir`, or copy `cricket/`, `lib/` and `assets/` into a `www/` folder, and set the start page to `cricket/index.html`.
2. Add `CAMERA`, `INTERNET` and `WAKE_LOCK` permissions to `AndroidManifest.xml`. Android WebView needs `onPermissionRequest` granted; Capacitor's BridgeWebChromeClient handles that.
3. Build a signed AAB in Android Studio and upload it to Play Console.
4. For iOS, run `npx cap add ios` and add an `NSCameraUsageDescription`. WKWebView supports getUserMedia/WebRTC on iOS 14.3+.

## Play Store release checklist (for the Sunday target)

Must do before uploading:
- [ ] **Own signaling server + TURN.** Don't ship an app that depends only on the free public PeerJS server.
- [ ] **Two real phones**, tested on Wi-Fi *and* mobile data, through the 7 steps above.
- [ ] **Real brand logo**: set `CONFIG.brand.logoUrl`, plus an app icon and a 512×512 store icon.
- [ ] **Capacitor wrap** and a signed AAB, with target API level at Google Play's current minimum.
- [ ] **Privacy policy URL** stating that the camera is used, video goes peer-to-peer and nothing is stored on servers. Fill in the Data Safety form to match.
- [ ] Content rating questionnaire, store listing text and screenshots.
- [ ] Ads (later): set `CONFIG.ads.enabled = true` and provide `window.CricketLiveAds.render(el, slot)`. `[data-ad-slot]` placeholders already sit on the home, viewer and summary screens. Ads mean updating the Data Safety form and the "contains ads" declaration.

⚠️ **Timing**: if the Play Console account is a *personal* account created after November 2023, Google requires a **closed test with at least 12 testers for 14 continuous days** before you can apply for production access ([Google Play Help](https://support.google.com/googleplay/android-developer/answer/14151465)). In that case "upload by Sunday" realistically means starting the closed test on Sunday, not a public launch. Organisation accounts are exempt.
