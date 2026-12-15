# Motion Arena – phone camera + Android TV motion games

Your body is the controller. Any smartphone's (Android / iPhone) front camera tracks your body with on‑device AI
(MediaPipe Pose) and sends only body points (no video) over Wi‑Fi to the TV, where your
stick‑figure copies every move. Four sections – **Arena** (21 games), **Exercise** (virtual gym: rep counting, workout days, muscle map),
**Yoga** (guided flow, asanas, breathing) and **Dance Studio** – for 1 or 2 players. Every button can be chosen with the
TV remote **or by raising a hand and holding it on the button** (pause during a game: hold the hand on ⏸ top‑left).

Made with ❤️ by Mohit · Like the game? Contribute for future development 🙏 UPI: `7387302451@ybl` (QR: `assets/support-qr.png`).

## Files
- `index.html` – start page (choose TV / phone / one‑device / keyboard demo)
- `tv.html` – the arena for the TV (menu, games, QR pairing)
- `phone.html` – the camera page for the phone
- `js/` – game code, `lib/` – offline copies of the AI model and libraries

## 1. Put it online (one time)
The phone camera only works on an **https://** website, so host this folder for free:
- **GitHub Pages:** create a repo, upload this folder, Settings → Pages → Deploy from branch `main` / root.
- **Netlify Drop:** open app.netlify.com/drop and drag this folder in (free account keeps it online).

You will get a link like `https://yourname.github.io/motion-arena/`.

## 2. Setup / सेटअप
1. TV aur phone **ek hi Wi‑Fi** par hon. (दोनों एक ही वाई‑फ़ाई पर)
2. **TV:** Play Store se **TV Bro** (ya koi bhi Chrome‑based browser) install karo. Apna link kholo → **“This is the TV”**. QR code aur 4‑digit code dikhega.
3. **Phone:** Chrome se QR scan karo (ya link kholo → “This is the phone camera” → code daalo). **Camera allow** karo.
4. **Phone ko rakho:** landscape (आड़ा), kamar ki unchai par, TV ke paas, aapki taraf. 2–3 meter peeche khade ho – **sir se pair tak** dikhna chahiye. Charger laga do. “🌙 Screen dim” se screen kaali kar sakte ho, camera chalta rahega.
5. **Khelo:** game chunne ke liye haath upar karke game tile par 1–2 second rakho, ya TV remote ke arrow + OK. **Back** = menu.

**2 players:** dono log phone ke frame mein side‑by‑side khade ho jao (left = P1 blue, right = P2 pink). Game shuru hote waqt jitne log dikhte hain utne players ban jaate hain. Do phone bhi jod sakte ho – har phone ek player.

## If the TV browser doesn't work / अगर टीवी पर न चले
- **Cable mode (`tv.html?cable=1`):** phone plugged into the TV with a USB‑C → HDMI cable (phone must support DisplayPort Alt Mode / video out). Phone runs camera + AI + game; TV shows the phone screen. Start screen lets you pick front/back camera, then goes fullscreen, locks landscape and keeps the screen awake. No Wi‑Fi pairing. Camera can be switched later in Settings.
- **Cast mode:** phone par “One device mode” kholo, phone stand par player ki taraf rakho, aur phone screen ko TV par **Cast / Screen mirror** karo.
- **Laptop:** laptop HDMI se TV par lagao, laptop par “This is the TV” kholo.
- Pairing needs internet once (free PeerJS server, 0.peerjs.com). After pairing, data goes directly phone → TV on your Wi‑Fi.

## 🏏 Sports – Cricket Live Studio
Separate module in `cricket/` (home → 🏆 Sports → Cricket Live): ball-by-ball scoring, phone cameras over WebRTC,
live viewer link, result poster. It does not touch the games. Setup, two-phone test and limitations: [`cricket/README.md`](cricket/README.md).
Tests: `node test/cricket-scoring.test.mjs`.

## Mantra voice check (Dhanush Astra)
- The TV/phone reads the mantra aloud once (Hindi voice), then listens. Speech recognition (`hi-IN`) turns your voice into text and it is fuzzy-matched against the mantra (Devanagari → simple sound key), so small pronunciation differences are fine.
- **Where the mic is:** Cable mode / One device mode → that device's mic. TV + phone mode → the **phone's** mic (a 🎤 banner shows on the phone; tap it if the phone asks). Allow the microphone once when asked.
- **No speech recognition** (Firefox, some TV browsers) → "speak loudly" mode (mic level). **No mic at all** → hold the pose 3 s. After 2 misses in a row it switches to "speak loudly" so children never get stuck.
- Mantras used: ॐ नमः शिवाय, ॐ सूर्याय नमः, ॐ अग्नये नमः, ॐ वरुणाय नमः, ॐ वायवे नमः, ॐ नमो भगवते वासुदेवाय, and Gita 4.8, 2.23, 2.47 (first lines), each shown with transliteration and meaning.

## Arena games
| # | Game | Move |
|---|------|------|
| 🆕 | 🏹 Dhanush Astra – धनुष अस्त्र शक्ति | Archery: one arm straight = bow, pull the other hand back to your chin, move it away = shoot (full draw = faster arrow). Round 1 side targets, Round 2 moving targets, Round 3 flying discs (bullseye = more points). Then the **Maha-Asura** attacks the ashram's diyas behind a shield: a **mantra + pose** appears – hold the pose and **say the mantra aloud** (mic, Hindi speech recognition) → divine astra breaks his shield, then shoot him. 1–2 players |
| 🆕 | 🔫 Robo Raid – रोबो रेड | 10-stage side-scrolling blaster across 5 alien planets: point an arm to aim + fire, step right to run, jump, squat to duck. Every stage harder with its own boss; a bigger gun every 2 stages (Blaster → Double → Plasma → Triple Storm → Mega Laser); life bar (❤ 10/10) + 3 lives; Giant / Mini powers; both hands up = SUPER BLAST; background music; continue from your best stage. 1–2 players |
| 🆕 | 🎯 Laser Gallery – लेज़र निशाना | Point your arm like a laser at pop-up robots and UFOs (gold = +40), don't hit the pink friendly aliens. 60 s |
| 🆕 | 🤠 Quick Draw – फुर्ती मुकाबला | Arms down… on FIRE! point first. 5 rounds vs a robot (gets faster) or vs player 2; too early = foul |
| 1 | 🏃 Jungle Dash – जंगल दौड़ | Step left/right to change lane, jump over logs, squat under branches |
| 2 | 🍉 Slice Storm – फल काटो | Swipe hands fast through fruit, avoid bombs |
| 3 | 🧱 Shape Gate – दीवार का छेद | Make the pose cut in the wall before it hits you |
| 4 | 🤸 Jack Attack – जंपिंग जैक | Jumping jacks in 45 s |
| 5 | 🏗️ Squat Tower – स्क्वाट टावर | Each squat adds a block |
| 6 | 🫧 Bubble Pop – बुलबुले फोड़ो | Touch bubbles, gold +5, red spiky −3 |
| 7 | 🧤 Goal Guard – गोलकीपर | Block the ball at the ring |
| 8 | 🥊 Punch Pads – मुक्का पैड | Punch targets around you, build combos |
| 9 | 🐦 Sky Glider – उड़ती चिड़िया | Flap arms (up → down) to fly through gaps |
| 10 | ☄️ Meteor Dodge – उल्का से बचो | Dodge meteors with your body, grab stars |
| 11 | 🧘 Yoga Freeze – योग फ्रीज़ | Hold 8 yoga poses for 3 s each |
| 12 | 🏁 Sprint Race – दौड़ रेस | Run in place with high knees, 60 m race |
| 13 | 🧺 Fruit Basket – फल पकड़ो | Step left/right to catch fruit in your basket, avoid bombs |
| 14 | 🪢 Skip Rope – रस्सी कूद | Jump each time the rope reaches your feet |
| 15 | 👑 Raja Bole – राजा बोले | Simon‑says: do the pose only when “Raja bole” |
| 16 | 🎨 Paint Splash – रंग भरो | Paint the wall with your hands (2P: most colour wins) |
| 17 | 🎈 Balloon Keep‑Up – गुब्बारा | Keep balloons in the air with hands/head |

## 💪 Exercise – Virtual Gym
- **Workout days:** Chest, Shoulder, Back, Arm, Leg, Core, Full Body, Cardio, HIIT, Fat Loss, Strength, Mobility,
  Recovery + **My Workout** (your own list from the library). Warm‑up → sets × reps with rest → cool‑down.
  Change sets, rest, level, equipment (bodyweight / dumbbells or water bottles) and reps (−/+) before starting.
- **56 exercises** (js/gym/library.js), each with muscles, how‑to, safety tips and form checks.
- **Rep counter** (js/gym/counter.js): every rep must go through the full range and come back.
  Half reps, cheating (swinging, elbows flying up, sagging hips, knees caving in) and too‑fast reps are shown
  but **not counted**. The AI coach shows one tip at a time (English + Hindi) and speaks the count.
- **Muscle map** (js/gym/bodymap.js): front/back body, red = main muscles, orange = secondary, yellow = supporting,
  glowing with your movement. It is an *estimate* from the exercise – the camera does not measure muscles.
- **Progress:** points, XP & level, form %, calories (estimate from body weight), records, 14‑day chart, muscles
  trained this week. Targets go up a little when you ace a workout and down when you struggle.
- Side‑view exercises (push‑ups, plank, rows…): put the phone low and to your side.
- Tests: `node test/gym.test.mjs` (simulated bodies: full, half, cheated and fast reps).

## 🧘 Yoga
Yoga Flow (11 asanas with holds + breathing), Yoga Freeze game, Breathing (2 min), or practise one asana.

## ⚙️ Settings & players
Motion sensitivity (Low/Normal/High/Max), hand‑select time, graphics (Auto lowers effects on slow TVs), sound, voice.
Player names: TV → Players (quick names or type), or the Players box on the phone page.

## Performance / many users
- Everything is a static website. The pose AI runs on each phone, the drawing runs on each TV – the web host only serves
  files, so many families can play at the same time without slowing each other down.
- Phone: camera asks for 1280×720 at up to 60 fps; the AI runs on every new camera frame (or 30/s in 🔋 Saver).
  AI model: Auto = *full* model on the GPU (steps down to *lite* by itself if the phone is too slow), Fast = lite,
  Accurate = full, Max = heavy (30 MB, slowest). Change with the 🎯 AI button on the phone page (or TV Settings in cable / one‑device mode).

## 🧍 Player detection – who is who
- Before every game the TV asks **1 Player or 2 Players**. When the right number of people stand in view, the players
  get **locked** (🔒). Anyone else who walks in (bringing tea, talking) is shown as a grey "not playing" outline and ignored.
- If a locked player steps out and comes back, they are found again by their clothes colour + size (the phone sends
  shirt/pants colour with each body). Play again / Restart keeps the same players. Going back to a menu unlocks.
- Half‑visible bodies (only an arm/head at the edge) and duplicate skeletons of one person are dropped (js/tracking.js).
- 🐞 Debug info (TV Settings, or key **D**): TV fps, poses per second, camera size/fps, AI ms + model, bodies seen →
  players, ignored people with the reason, and each player's id.
- Test: `node test/tracking.test.mjs`.
- The only shared online piece is the free PeerJS pairing server (0.peerjs.com) used for the first handshake. If it is
  down or busy, pairing fails (games keep working once connected). For heavy use, run your own (see below).

## 💃 Dance Studio – गाने के स्टेप्स सीखो
Menu ke neeche **DANCE STUDIO** chuno.
1. **Song add karo:** phone page par “Dance Studio” box mein YouTube link paste karke *Send to TV* dabao (YouTube → Share → Copy link). Ya TV par “+ Add YouTube song” mein link type karo.
2. **● Record (ek baar):** jo dance jaanta hai, woh video ke saath poora dance kare. Phone uske steps ko video ke time ke saath save kar leta hai. Video khatam hote hi ya OK/Back dabane par save ho jaata hai.
3. **▶ Practice:** video baayein (left) chalega, daayein (right) aapki stick figure aur ek **safed parchhai (white shadow)** jo recorded steps dikhati hai. Usse match karo.
   - Har 2 second ke move par **PERFECT / GREAT / OK / MISS** aur “Fix: Left forearm” jaisa hint milega.
   - Remote **↑/↓ = speed** (0.5x, 0.75x, 1x) – dheere seekhne ke liye.
   - End mein % score aur best score. 2 log ek saath practice kar sakte hain.
- YouTube ka video seedha AI se nahi padha ja sakta, isliye steps ek baar record karne padte hain.
- Kuch videos doosri sites par chalne nahi dete (“blocks playing on other sites”) – us gaane ka doosra upload try karo.
- Songs aur recordings TV ke browser mein save hote hain.

### 📁 Apna dance video (AI khud steps seekhta hai)
Koi bhi dance video (MP4, jaise download kiya hua gaana) daalo – **record karne ki zaroorat nahi**. Wahi pose AI video ko ek baar fast‑forward mein dekhta hai aur dancer ke haath‑pair ki position har ~0.07 second save kar leta hai. Yahi “sahi moves” ban jaate hain. Phir aap video ke saath naachte ho aur har 2 second ke move ka score milta hai.
- **Cable mode / laptop / one‑device:** Dance Studio → **“+ 📁 Add your dance video”** → *Choose video* → *Learn moves*. Progress bar khatam hote hi **▶ Practice**.
- **TV + phone:** phone page par **“📁 Dance to your own video”** box → video chuno → *Learn moves + send to TV*. Phone ka AI steps seekhta hai (fast), phir video + steps Wi‑Fi se TV par chale jaate hain.
- Mirror ki tarah copy karo: dancer screen ke jis taraf ka haath uthaye, aap bhi usi taraf ka haath uthao.
- Best results: ek dancer, sir se pair tak dikhe, saamne se shoot kiya ho. 360p/480p file kaafi hai (chhoti file jaldi bhejti hai).
- Video aur moves us device ke browser storage (IndexedDB) mein save hote hain. 🤖 Learn = dobara seekhna, 🗑 = delete.

## Try without a camera
Open `tv.html?sim=1` on a computer: ←/→ move, ↑ jump, ↓ squat, 1/2/3/4 arms, Q/E lean, K one leg,
J jumping jacks, R run, F flap, P add player 2, mouse = right hand.

## Optional: your own pairing server
Run `npx peerjs --port 9000` on a computer and open `tv.html?peerhost=<computer-ip>&peerport=9000`
(the QR code passes it to the phone automatically).
