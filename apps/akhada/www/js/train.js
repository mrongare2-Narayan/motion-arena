// Akhada – runs one workout on the canvas: camera + pose AI → player → akhadaSession (session.js).
//   load (camera / AI starting) → ready (stand in view) → play ⇄ pause → over
import { _t } from './i18n.js';
import { W, H, S, Player, FX, now, clamp, lerp, txt, ptxt, sfx, unlockAudio, drawAvatar } from './engine.js';
import { UI, handCursor } from './ui.js';
import { PlayerTracker } from './tracking.js';
import { akhadaSession } from './session.js';
import { AK } from './plan.js';
import { bgAkhada, woodPanel, CREAM, GOOD, SAFFRON } from './theme.js';
import { startCamera, createTracker, pack, sampleColors } from './pose.js';
import { workoutMode, reAwake } from './device.js';

const cv = document.getElementById('cv'); cv.width = W; cv.height = H;
const g = cv.getContext('2d'), ui = new UI(g), box = document.getElementById('train');
const player = new Player(0), fx = new FX();
let run = null;          // the workout on screen (null = menus are showing)
let ai = null, aiModel = null; // pose model, kept between workouts

function fit() { const s = Math.min(innerWidth / W, innerHeight / H); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; }
addEventListener('resize', fit);
cv.addEventListener('click', (e) => { unlockAudio(); if (turned) { turned = false; return; } const r = cv.getBoundingClientRect(); ui.tap((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H); });
// a finger that slides over the picture turns the 3D coach; a short tap still presses buttons
let hold = null, turned = false;
cv.addEventListener('pointerdown', (e) => { turned = false; hold = { id: e.pointerId, x: e.clientX, y: e.clientY, on: false }; });
cv.addEventListener('pointermove', (e) => {
  if (!hold || e.pointerId !== hold.id || !run || run.state !== 'play' || !run.game || !run.game.turn) return;
  if (!hold.on && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) < 12) return;
  if (!hold.on) { hold.on = turned = true; try { cv.setPointerCapture(e.pointerId); } catch (x) { } }
  const k = W / cv.clientWidth; run.game.turn((e.clientX - hold.x) * k, (e.clientY - hold.y) * k); hold.x = e.clientX; hold.y = e.clientY;
});
for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => { hold = null; });
export const training = () => !!run;

// opt: { plan, camera: true|false, onExit(done), onNoCamera(reason) }
export function startWorkout(opt) {
  unlockAudio(); box.hidden = false; fit(); workoutMode(true);
  run = { ...opt, state: 'load', t: 0, msg: _t('कैमरा खुल रहा है…'), video: null, tracker: new PlayerTracker(1), readyT: 0, last: now(), ctx: null, game: null, slow: 0, ema: 1 / 60, err: 0 };
  player.reset(); fx.p = []; fx.t = []; ui.focus = null;
  if (opt.camera) openCamera(run); else begin(run);
  requestAnimationFrame(() => frame(run));
}
export function stopWorkout(done = false) {
  const r = run; if (!r) return;
  run = null; closeCamera(r); try { r.game && r.game.hush && r.game.hush(); } catch (e) { }
  box.hidden = true; workoutMode(false); r.onExit && r.onExit(done);
}
// Back button / Esc. Returns true when it was used here.
export function trainBack() {
  if (!run) return false;
  if (run.state === 'play') pause(run); else if (run.state === 'pause') resume(run); else stopWorkout(run.state === 'over');
  return true;
}

// ---------------- camera ----------------
async function openCamera(r) {
  try {
    const video = r.video = document.createElement('video'); video.setAttribute('playsinline', '');
    await startCamera(video, AK.cam);
    if (run !== r) return closeCamera(r);
    if (!ai || aiModel !== AK.model) { if (ai) ai.close(); ai = null; const t = await createTracker(3, (s) => { r.msg = s; }, AK.model); ai = t; aiModel = AK.model; }
    if (run !== r) return closeCamera(r);
    r.camOK = true; if (r.state === 'load') { r.state = 'ready'; r.readyT = 0; }
    if (document.hidden) { closeCamera(r); r.camOK = false; r.away = true; return; }
    pump(r, video);
  } catch (e) {
    console.warn('camera / AI failed', e);
    if (run !== r) return;
    const why = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied' : e && ['NotFoundError', 'NotReadableError', 'OverconstrainedError', 'AbortError'].includes(e.name) ? 'camera' : 'ai';
    closeCamera(r);
    if (r.game) { pause(r); r.camLost = true; return; } // came back from the background and the camera did not reopen
    run = null; box.hidden = true; workoutMode(false); r.onNoCamera && r.onNoCamera(why);
  }
}
function pump(r, video) {
  let lastT = -1;
  const loop = () => {
    if (run !== r || r.video !== video || !video.srcObject) return;
    if (video.currentTime !== lastT) {
      lastT = video.currentTime;
      try { const res = ai.detect(video); if (res) onPoses(r, pack(res, sampleColors(video, res))); } catch (e) { if (now() - r.err > 3) { r.err = now(); console.warn('pose', e); } }
    }
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop); else setTimeout(loop, 33);
  };
  loop();
}
function onPoses(r, poses) { for (const o of r.tracker.update(poses, now())) player.feed(o.a); }
function closeCamera(r) { const v = r.video; if (v && v.srcObject) { v.srcObject.getTracks().forEach(t => t.stop()); v.srcObject = null; } }
// App sent to the background: free the camera and pause; when it comes back, open the camera again.
document.addEventListener('visibilitychange', () => {
  const r = run; if (!r) return;
  if (document.hidden) { if (r.state === 'play') pause(r); if (r.camera && r.camOK) { closeCamera(r); r.camOK = false; r.away = true; } }
  else { reAwake(); r.last = now(); if (r.away) { r.away = false; openCamera(r); } }
});

// ---------------- flow ----------------
function begin(r) {
  const others = () => (r.tracker.locked && now() - (r.tracker.dbg.t || 0) < 0.5 ? r.tracker.dbg.ignored.filter(o => o.why === 'not a player').length : 0);
  r.ctx = { players: [player], fx, ui, get video() { return r.camera ? r.video : null; }, get tracker() { return r.camera ? ai : null; }, others };
  r.game = akhadaSession(r.ctx, r.plan); r.state = 'play'; r.t = 0;
}
function pause(r) { r.state = 'pause'; r.t = 0; ui.focus = null; r.game.hush(); }
function resume(r) { r.state = 'play'; r.last = now(); if (r.camLost) { r.camLost = false; openCamera(r); } }

function frame(r) {
  if (run !== r) return;
  const t = now(), dt = Math.min(0.1, t - r.last); r.last = t; r.t += dt;
  // drop the glow effects when the phone cannot keep up
  r.ema = lerp(r.ema, dt, 0.05); r.slow = r.ema > 1 / 38 ? r.slow + dt : 0; if (r.slow > 3) S.hiQ = false;
  try {
    let cur = r.camera ? handCursor([player]) : null;
    if (r.state === 'play' && cur && !r.game.freeCursor && !(cur.y < 210 && (cur.x < 300 || cur.x > W - 300))) cur = null; // while moving, only the corner buttons react
    ui.begin(dt, cur);
    if (r.state === 'load') drawLoad(r); else if (r.state === 'ready') drawReady(r, dt); else if (r.state === 'play') drawPlay(r, dt); else if (r.state === 'pause') drawPause(r); else drawOver(r, dt);
    if (run === r) ui.end();
  } catch (e) { if (t - r.err > 2) { console.error(e); r.err = t; } }
  requestAnimationFrame(() => frame(r));
}
const backBtn = (label = _t('◀ वापस')) => { if (ui.btn('tback', 20, 18, 160, 60, { label, size: 24, r: 14, noHand: true })) stopWorkout(false); };
function drawLoad(r) {
  bgAkhada(g); backBtn();
  txt(g, r.msg, W / 2, H / 2 - 10, 38, CREAM);
  g.strokeStyle = SAFFRON; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2, H / 2 + 90, 34, r.t * 4, r.t * 4 + 4.2); g.stroke();
}
function drawCam(r) {
  const v = r.video; if (!v || v.readyState < 2) return;
  const ar = v.videoWidth / v.videoHeight || 16 / 9; let w = W, h = w / ar; if (h > H) { h = H; w = h * ar; }
  g.save(); g.translate(W / 2 + w / 2, (H - h) / 2); g.scale(-1, 1); g.globalAlpha = 0.6; g.drawImage(v, 0, 0, w, h); g.restore();
}
function drawReady(r, dt) {
  bgAkhada(g); drawCam(r); backBtn();
  if (player.present) drawAvatar(g, player, { alpha: 0.6, color: GOOD, fill: '#1d5a2a' });
  woodPanel(g, 200, 500, W - 400, 170, {});
  if (r.tracker.present(0)) {
    r.readyT += dt; player.calibrate(0.15);
    txt(g, _t('दिख गए! सीधे खड़े रहो…'), W / 2, 560, 44, GOOD);
    g.fillStyle = GOOD; g.fillRect(240, 620, (W - 480) * clamp(r.readyT / 1.6, 0, 1), 12);
    if (r.readyT > 1.6 && r.tracker.lock(1)) { player.calibrate(1); sfx('good'); begin(r); }
  } else {
    r.readyT = 0;
    txt(g, _t('कैमरे के सामने खड़े हो जाओ'), W / 2, 555, 44, CREAM);
    ptxt(g, _t('सिर से पैर तक पूरा शरीर दिखना चाहिए'), W / 2, 612, 28, '#ffe2b0', 'center', '700');
  }
}
function drawPlay(r, dt) {
  const G = r.game;
  G.update(Math.min(dt, 0.05)); fx.update(dt); G.draw(g); fx.draw(g);
  if (ui.btn('pause', 14, 12, 104, 62, { label: '❚❚', size: 26, r: 16, dwell: 1.6, bg: 'rgba(0,0,0,0.35)', bg2: 'rgba(0,0,0,0.35)' })) pause(r);
  if (G.over) { r.state = 'over'; r.t = 0; ui.focus = null; if (!G.stopped) fx.confetti(80); }
}
function drawPause(r) {
  // the workout is only a backdrop here: its own buttons must not take the tap
  const tap = ui.click, cur = ui.cur, ok = ui.ok; ui.click = null; ui.cur = null; ui.ok = false;
  r.game.draw(g); ui.btns = []; ui.click = tap; ui.cur = cur; ui.ok = ok;
  g.fillStyle = 'rgba(20,6,2,0.85)'; g.fillRect(0, 0, W, H);
  txt(g, _t('रुका हुआ है'), W / 2, 160, 60, CREAM);
  if (r.camLost) ptxt(g, _t('कैमरा बंद हो गया था। जारी रखो दबाओ, फिर से खुलेगा।'), W / 2, 225, 26, '#ffd9a8', 'center', '700');
  [['resume', '▶️', _t('जारी रखो')], ['finish', '🏁', _t('खत्म करो, सेव करो')], ['quit', '🏠', _t('बिना सेव बाहर')]].forEach(([id, icon, label], i) => {
    if (ui.btn('p_' + id, 130 + i * 350, 290, 320, 180, { layout: 'card', icon, label, size: 28, color: SAFFRON })) {
      if (id === 'resume') resume(r); else if (id === 'finish') { r.game.finish(); r.state = 'play'; } else stopWorkout(false);
    }
  });
}
function drawOver(r, dt) {
  fx.update(dt); r.game.update(dt); r.game.drawSummary(g); fx.draw(g);
  if (r.t > 0.8 && run === r && ui.btn('done', W / 2 - 220, 560, 440, 100, { label: _t('✓ हो गया'), size: 36, r: 20, solid: '#2f8f3a', color: GOOD })) stopWorkout(true);
}
// test hook: feed fake bodies without a camera
export const _test = { get run() { return run; }, player, ui, fakeCamera() { const r = run; r.camOK = true; r.state = 'ready'; }, poses: (a) => run && onPoses(run, a) };
