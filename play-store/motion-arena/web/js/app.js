// Motion Arena, Play Store edition – game screen: connection, menu, game runner.
// Forked from js/tv.js (the website): games + Dance Studio only, no gym / yoga / Akhada / payment screens.
// play.html      = camera and game on this device (the Android app)
// play.html?tv=1 = big screen; another phone is the camera
import { W, H, S, saveSettings, nameOf, Player, FX, now, clamp, lerp, txt, ptxt, rrect, emoji, bg, sparkle, drawAvatar, sfx, say, unlockAudio, COLORS } from './engine.js';
import { UI, drawCursor, handCursor } from './ui.js';
import { GAMES } from './games.js';
import { Dance } from './dance.js';
import { PlayerTracker } from './tracking.js';
import { VideoReceiver } from './videodance.js';
import { Voice } from './mantra.js';
const Q = new URLSearchParams(location.search);
// LOCAL = this device is both the camera and the game screen. Otherwise we are a TV waiting for a phone.
const SIM = !!Q.get('sim'), LOCAL = !Q.get('tv') && !SIM, NATIVE = !!window.MANative;
const cv = document.getElementById('cv'); cv.width = W; cv.height = H;
const g = cv.getContext('2d');
function fit() { const s = Math.min(innerWidth / W, innerHeight / H); cv.style.width = W * s + 'px'; cv.style.height = H * s + 'px'; }
addEventListener('resize', fit); fit();

const players = [new Player(0), new Player(1)];
const fx = new FX();
const ui = new UI(g);
let state = 'home', stT = 0, def = null, game = null, ctx = null, active = [], readyT = 0, lastFrame = now(), noBodyT = 0, results = null, skipPair = LOCAL;
let lastSec = 'arena', pickSlot = 0, resetArm = false, readyPhase = 'choose', lostT = 0;
const best = (() => { try { return JSON.parse(localStorage.getItem('ma_best') || '{}'); } catch (e) { return {}; } })();
const saveBest = () => { try { localStorage.setItem('ma_best', JSON.stringify(best)); } catch (e) { } };
// ---------------- activities ----------------
const ARENA = GAMES.map(x => ({ ...x, sec: 'arena' }));
// ---------------- pose input routing ----------------
// Every camera frame goes through a PlayerTracker (js/tracking.js): it drops half-visible and duplicate bodies,
// keeps each person on the same player slot, and – once a game starts – ignores anyone who isn't playing.
const sources = new Map(); // id -> {tp}
const trackers = new Map(); // source id (or 'main') -> PlayerTracker
let lockK = 0; // 0 = free (menus); 1 or 2 = players fixed for the current game
function trackerFor(id, n) {
  let tr = trackers.get(id);
  if (!tr || tr.n !== n) { tr = new PlayerTracker(n); trackers.set(id, tr); if (lockK) tr._relock = true; }
  return tr;
}
function onPoses(srcId, poses) {
  const t = now(), src = sources.get(srcId) || { tp: -99 }; sources.set(srcId, src);
  if (poses && poses.length) src.tp = t;
  const live = [...sources.entries()].filter(([, s]) => t - s.tp < 2);
  if (live.length >= 2) { // two phones each seeing someone → one player per phone (each phone follows its own person)
    const slot = live.findIndex(([id]) => id === srcId) % 2, tr = trackerFor(srcId, 1);
    if (tr._relock && tr.present(0, t)) { tr._relock = false; tr.lock(1); }
    for (const o of tr.update(poses, t)) players[slot].feed(o.a);
    return;
  }
  const tr = trackerFor('main', 2);
  for (const o of tr.update(poses, t)) players[o.slot].feed(o.a);
}
const mainTracker = () => trackers.get('main');
const twoPhones = () => [...sources.values()].filter(s => now() - s.tp < 2).length >= 2;
// Fix who is playing. Returns false while not enough people are in view.
function lockPlayers(k) {
  if (twoPhones()) { lockK = k; trackers.forEach((tr, id) => { if (id !== 'main' && tr.present(0)) tr.lock(1); }); return true; }
  const tr = mainTracker(); if (!tr) return false;
  if (!tr.lock(k, (i) => players[i].reset())) return false;
  lockK = k; return true;
}
function unlockPlayers() { lockK = 0; trackers.forEach(tr => { tr.unlock(); tr._relock = false; }); }

// ---------------- connection (phone → TV over WebRTC via PeerJS) ----------------
let code = null, peer = null, conns = [], netStatus = 'Connecting to internet…', qrImg = null, phoneUrl = '';
function makeQR(text, ec = 'M') {
  try {
    const q = window.qrcode(0, ec); q.addData(text); q.make();
    const n = q.getModuleCount(), s = 8, c = document.createElement('canvas'); c.width = c.height = (n + 6) * s;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + 3) * s, (r + 3) * s, s, s);
    return c;
  } catch (e) { return null; }
}
let idRetries = 0, restartT = null;
function restartPeer(ms) { clearTimeout(restartT); restartT = setTimeout(() => { try { peer && peer.destroy(); } catch (e) { } startPeer(); }, ms); }
const curName = () => def ? def.name : state === 'dance' ? 'Dance Studio' : 'Menu';
function startPeer() {
  if (!window.Peer) { netStatus = 'Network library missing'; return; }
  if (!code) { try { code = localStorage.getItem('ma_code6'); } catch (e) { } }
  if (!code) code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000); // 6 digits: many families share the pairing server
  const ph = Q.get('peerhost'), pp = Q.get('peerport');
  phoneUrl = new URL('camera.html?code=' + code + (ph ? '&peerhost=' + ph + '&peerport=' + (pp || 9000) : ''), location.href).href;
  qrImg = makeQR(phoneUrl);
  const p = peer = new window.Peer('motionarena-app-' + code, peerOpts());
  p.on('open', () => { if (p !== peer) return; idRetries = 0; netStatus = 'ready'; try { localStorage.setItem('ma_code6', code); } catch (e) { } });
  p.on('error', (e) => {
    if (p !== peer) return;
    console.warn('peer error', e.type, e);
    if (e.type === 'unavailable-id') {
      if (++idRetries > 4) { idRetries = 0; code = null; try { localStorage.removeItem('ma_code6'); } catch (er) { } }
      netStatus = 'Reserving code…'; restartPeer(3000); return;
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { netStatus = 'No internet for pairing – retrying…'; restartPeer(4000); }
  });
  p.on('disconnected', () => { if (p === peer && !p.destroyed) setTimeout(() => { try { if (p === peer && p.disconnected && !p.destroyed) p.reconnect(); } catch (e) { } }, 1000); });
  p.on('connection', (c) => {
    c.on('open', () => { c._last = now(); conns.push(c); sfx('good'); c.send({ t: 'hi', game: curName(), names: [nameOf(0), nameOf(1)] }); });
    c.on('data', (d) => {
      if (!d) return; c._last = now();
      if (d.t === 'pose') onPoses(c.peer, d.p);
      else if (d.t === 'stats') c._stats = d;
      else if (d.t === 'vmeta' || d.t === 'vrec' || d.t === 'vchunk' || d.t === 'vend') onVideoPart(c, d);
      else if (d.t === 'names' && Array.isArray(d.names)) { setNames(d.names); try { c.send({ t: 'namesAck' }); } catch (e) { } }
    });
    c.on('close', () => { conns = conns.filter(x => x !== c); sources.delete(c.peer); });
    c.on('error', () => { conns = conns.filter(x => x !== c); });
  });
}
// A dance video sent from the phone (moves already learned on the phone), in pieces.
const vRecv = new VideoReceiver();
let vRecvPct = -1;
function onVideoPart(c, d) {
  const r = vRecv.take(d); if (!r) return;
  if (d.t === 'vmeta' && (state === 'home' || state === 'arena')) goDance();
  if (r.progress != null) { const pct = Math.floor(r.progress * 100); if (pct !== vRecvPct) { vRecvPct = pct; dance.msg = `📥 Receiving “${r.title}” from phone… ${pct}%`; } }
  if (r.done) {
    vRecvPct = -1;
    dance.receiveVideo(r.done).then(ok => { try { c.send({ t: 'vdone', ok }); } catch (e) { } });
  }
}
function setNames(arr) { S.names = [0, 1].map(i => String(arr[i] || '').replace(/[<>]/g, '').trim().slice(0, 14)); saveSettings(); fx.text('✓ Names saved', W / 2, 120, '#7dff7d', 36); }
function peerOpts() { const h = Q.get('peerhost'); return h ? { debug: 1, host: h, port: +(Q.get('peerport') || 9000), path: '/', secure: location.protocol === 'https:' && h !== 'localhost' } : { debug: 1 }; }
const tellPhones = (msg) => conns.forEach(c => { try { c.open && c.send(msg); } catch (e) { } });
// Archery game: only the loudness of this device's mic is used. Speech recognition is switched off in this edition,
// so no sound ever leaves the device. Without a mic the game falls back to holding the pose.
const voice = new Voice(); voice.localBad = voice.remoteBad = true;
const endGame = () => { try { game && game.end && game.end(); } catch (e) { } };
setInterval(() => {
  tellPhones({ t: 'hb' });
  for (const c of conns) if (now() - (c._last || 0) > 8) { try { c.close(); } catch (e) { } sources.delete(c.peer); c._gone = true; }
  conns = conns.filter(c => !c._gone);
}, 1000);

// ---------------- local camera / simulator modes ----------------
let localPreview = null, sim = null;
let camFacing = 'user', camBusy = false;
async function startLocalCamera(facing = camFacing) {
  if (camBusy) return; camBusy = true; camFacing = facing;
  try {
    const { startCamera, createTracker, pack, sampleColors, camInfo } = await import('./pose.js');
    const video = localVideo || (localVideo = document.createElement('video')); video.setAttribute('playsinline', '');
    camStatus = 'Starting camera…';
    const stream = await startCamera(video, facing); localCam = camInfo(stream, video);
    const tr = tracker || (tracker = await createTracker(3, (s) => { aiMsg = s; if (camStatus !== 'ok') camStatus = s; }, S.model));
    camStatus = 'ok'; localPreview = video; camBusy = false;
    if (document.hidden) stopLocalCamera(); // app was left while the camera was starting
    if (camLoop) return; camLoop = true;
    let lastT = -1;
    const loop = () => {
      // every new camera frame (up to 60 fps) goes through the AI (paused while the dance video is being learned)
      if (video.currentTime !== lastT && !window.__maLearning) { lastT = video.currentTime; localN++; try { const r = tr.detect(video); if (r) onPoses('local', pack(r, sampleColors(video, r))); } catch (e) { console.warn(e); } }
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop); else setTimeout(loop, 33);
    };
    loop();
  } catch (e) {
    console.warn('local camera failed', e); camStatus = null; localPreview = null; camBusy = false;
    showCamError(e);
  }
}
function stopLocalCamera() { if (localVideo && localVideo.srcObject) { localVideo.srcObject.getTracks().forEach(t => t.stop()); localVideo.srcObject = null; } localPreview = null; }
// Leaving the app switches the camera off and pauses the game; coming back switches it on again.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (state === 'play') { state = 'pause'; ui.focus = null; } if (LOCAL) stopLocalCamera(); }
  else { keepAwake(); if (LOCAL && !camErrBox) startLocalCamera(); }
});
let camErrBox = null;
function showCamError(e) {
  if (camErrBox) camErrBox.remove();
  const n = e && e.name, denied = n === 'NotAllowedError' || n === 'SecurityError';
  const msg = denied ? 'Motion Arena needs the camera to see your moves. Please allow the camera.' : n === 'NotReadableError' || n === 'AbortError' ? 'Another app is using the camera. Close it and try again.' : 'The camera did not start (' + ((e && e.message) || n || 'unknown error') + ').';
  const msgHi = denied ? 'खेलने के लिए कैमरा की अनुमति दें।' : 'दूसरी कैमरा ऐप बंद करके फिर कोशिश करें।';
  const d = camErrBox = document.createElement('div'); d.className = 'camerr';
  d.innerHTML = '<div><div style="font-size:52px">📷</div><p></p><p style="color:#ffe066"></p><button data-a="retry">Try again</button> <button data-a="set">Open app settings</button> <button data-a="home">Back</button></div>';
  const p = d.querySelectorAll('p'); p[0].textContent = msg; p[1].textContent = msgHi;
  const b = (a) => d.querySelector('[data-a=' + a + ']');
  const close = () => { d.remove(); camErrBox = null; };
  b('retry').onclick = () => { close(); startLocalCamera(); };
  b('set').style.display = NATIVE && denied ? '' : 'none'; b('set').onclick = () => { close(); window.MANative.openSettings(); };
  b('home').onclick = () => { location.href = 'index.html'; };
  document.body.appendChild(d); b('retry').focus();
}
let camStatus = null, localVideo = null, tracker = null, camLoop = false, localCam = '', localN = 0, aiMsg = '';
async function startSim() {
  const { Sim } = await import('./sim.js'); sim = new Sim(); netStatus = 'sim';
  setInterval(() => { sim.step(1 / 30); onPoses('sim', sim.poses()); }, 33);
}

// ---------------- navigation ----------------
const MENUS = ['home', 'arena', 'dance'];
function go(s) { if (game && MENUS.includes(s)) endGame(); state = s; stT = 0; ui.focus = null; ui.lock = Math.max(ui.lock, 0.5); if (MENUS.includes(s)) { def = null; game = null; unlockPlayers(); players.forEach(p => p.adapt = false); tellPhones({ t: 'hi', game: 'Menu' }); } }
// keep = same players again (Play again / Restart): skip the 1P/2P question, keep them locked.
function startGame(d, keep = false) {
  endGame();
  def = d; lastSec = d.sec || lastSec; state = 'ready'; stT = 0; readyT = 0; fx.p = []; fx.t = []; ui.focus = null;
  if (keep && lockK) readyPhase = 'count'; else { unlockPlayers(); readyPhase = 'choose'; }
  tellPhones({ t: 'hi', game: def.name }); goFull();
}
function goDance() { def = null; lastSec = 'home'; unlockPlayers(); state = 'dance'; dance.enter(); tellPhones({ t: 'hi', game: 'Dance Studio' }); goFull(); }
function back() {
  if (state === 'play') { state = 'pause'; ui.focus = null; sfx('select'); return; }
  if (state === 'pause') { state = 'play'; return; }
  if (state === 'ready' || state === 'over') { go(def && def.sec ? def.sec : 'home'); return; }
  if (state === 'dance') { if (dance.input('back') === 'exit') { dance.exit(); go('home'); } return; }
  if (nameForm.style.display === 'block') { hideNameForm(); return; }
  if (state !== 'home') go('home'); else if (!Q.get('tv')) location.href = 'index.html';
}
function act(a) {
  unlockAudio();
  if (a === 'back') return back();
  if (state === 'dance') { if (dance.input(a) === 'exit') { dance.exit(); go('home'); } return; }
  if (state === 'play') { if (game && game.key) game.key(a); return; }
  if (a === 'ok') { goFull(); ui.press(); } else ui.nav(a);
}
function goFull() {
  if (NATIVE) return; // the app is always full screen
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => { });
    }
  } catch (e) { }
}
addEventListener('keydown', (e) => {
  if (nameForm.style.display === 'block' || camErrBox) return;
  const k = e.key, kc = e.keyCode;
  if (k === 'd' || k === 'D') { S.debug = !S.debug; saveSettings(); return; }
  const playingSim = sim && (state === 'play' || (state === 'ready' && readyPhase !== 'choose') || (state === 'dance' && /rec|play|count/.test(dance.view) && k !== 'Enter'));
  let a = null;
  if (k === 'ArrowLeft') a = 'left'; else if (k === 'ArrowRight') a = 'right'; else if (k === 'ArrowUp') a = 'up'; else if (k === 'ArrowDown') a = 'down';
  else if (k === 'Enter' || k === ' ' || kc === 23 || kc === 66) a = 'ok';
  else if (k === 'Escape' || k === 'Backspace' || k === 'GoBack' || k === 'BrowserBack' || kc === 4 || kc === 10009) a = 'back';
  if (!a) return;
  if (playingSim && a !== 'back') return; // arrows drive the fake body in sim mode
  e.preventDefault(); act(a);
});
window.__maBack = () => act('back'); // Android back button (called by the app)
if (!NATIVE) { history.pushState({ ma: 1 }, ''); addEventListener('popstate', () => { act('back'); history.pushState({ ma: 1 }, ''); }); }
cv.addEventListener('click', (e) => {
  unlockAudio(); if (!SIM) goFull();
  const r = cv.getBoundingClientRect(); ui.tap((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H);
});

// name typing box (TV remote keyboard / laptop)
const nameForm = document.createElement('div');
nameForm.style.cssText = 'position:fixed;display:none;z-index:6;left:50%;top:50%;transform:translate(-50%,-50%);background:#171a3d;color:#fff;padding:20px;border-radius:16px;width:min(520px,90vw);font:18px system-ui,sans-serif;box-shadow:0 10px 40px #000';
nameForm.innerHTML = '<b style="font-size:22px">✏️ Player name / खिलाड़ी का नाम</b><input id="nm-in" maxlength="14" style="display:block;width:100%;box-sizing:border-box;font-size:24px;padding:10px;border-radius:10px;border:1px solid #445;background:#0a0c22;color:#fff;margin:12px 0">' +
  '<button id="nm-ok" style="font-size:20px;font-weight:700;padding:10px 18px;border-radius:10px;border:0;background:#22e3ff">Save</button> <button id="nm-x" style="font-size:20px;padding:10px 18px;border-radius:10px;border:0;background:#2a2f63;color:#fff">Cancel</button>';
document.body.appendChild(nameForm);
const nmIn = nameForm.querySelector('#nm-in');
function showNameForm(i) { pickSlot = i; nmIn.value = S.names[i] && !/^Player \d$/.test(S.names[i]) ? S.names[i] : ''; nameForm.style.display = 'block'; setTimeout(() => nmIn.focus(), 50); }
function hideNameForm() { nameForm.style.display = 'none'; }
function saveNameForm() { const a = [...S.names]; a[pickSlot] = nmIn.value; setNames(a); hideNameForm(); }
nameForm.querySelector('#nm-ok').onclick = saveNameForm; nameForm.querySelector('#nm-x').onclick = hideNameForm;
nmIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') saveNameForm(); if (e.key === 'Escape') hideNameForm(); });

// ---------------- shared drawing ----------------
function connected() { return camStatus === 'ok' || netStatus === 'sim' || conns.length > 0; }
function statusChip() {
  const n = players.filter(p => p.present).length;
  let s;
  if (netStatus === 'sim') s = '';
  else if (camStatus) s = camStatus === 'ok' ? '📷 Camera ✓' : '📷 ' + camStatus;
  else if (conns.length) s = `📱 ${conns.length} phone${conns.length > 1 ? 's' : ''} ✓`;
  else s = netStatus === 'ready' ? `📱 Code ${code}` : '📡 ' + netStatus;
  ptxt(g, s, W - 28, 30, 19, conns.length || netStatus === 'sim' || camStatus === 'ok' ? '#9dffb0' : '#ffd27d', 'right', '700');
  ptxt(g, n ? players.filter(p => p.present).map(p => '🧍 ' + p.name).join('   ') : '🧍 nobody in view', W - 28, 56, 18, n ? '#fff' : '#ffb3b3', 'right', '700');
}
function header(title, sub, color = '#fff') {
  if (ui.btn('back', 24, 18, 150, 58, { icon: '◀', label: 'Back', size: 24 })) back();
  txt(g, title, W / 2, 42, 40, color);
  if (sub) ptxt(g, sub, W / 2, 80, 19, '#c9d2ff', 'center', '600');
  statusChip();
}
function credit(y = H - 22) {
  ptxt(g, LOCAL ? '✋ Raise a hand & hold it on a button  •  or tap the screen' : '✋ Raise a hand & hold it on a button  •  or use the TV remote', W / 2, y, 17, '#8f96c8', 'center', '600');
}
function drawQR(c, x, y, s) { if (!c) return; g.imageSmoothingEnabled = false; g.drawImage(c, x, y, s, s); g.imageSmoothingEnabled = true; }
function tile(id, d, x, y, w, h, color, note) {
  return ui.btn(id, x, y, w, h, { icon: d.icon, label: d.name, sub: d.hi, size: w < 210 ? 19 : 21, iconSize: Math.min(54, h * 0.5), color, note });
}
function bgMenu(a, b) { bg(g, a, b); sparkle(g, ui.t); players.forEach(p => p.present && drawAvatar(g, p, { alpha: 0.18 })); }

// ---------------- screens ----------------
const SECTIONS = [
  { id: 'arena', icon: '🎮', label: 'Games', sub: 'खेल', desc: `${ARENA.length} motion games • 1–2 players`, color: '#22e3ff' },
  { id: 'dance', icon: '💃', label: 'Dance Studio', sub: 'डांस', desc: 'Dance to your own videos & get scored', color: '#ff4fa3' },
];
function drawHome() {
  bgMenu('#0d0f2b', '#2b145a');
  const t = ui.t;
  if (S.hiQ) { g.save(); g.globalAlpha = 0.5 + 0.3 * Math.sin(t * 2); txt(g, 'MOTION ARENA', W / 2, 60, 62, '#22e3ff'); g.restore(); }
  txt(g, 'MOTION ARENA', W / 2, 58, 62, '#fff');
  ptxt(g, 'Your body is the controller • आपका शरीर ही कंट्रोलर है', W / 2, 108, 22, '#c9b8ff', 'center', '600');
  statusChip();
  const cw = 440, gap = 36, x0 = (W - 2 * cw - gap) / 2;
  if (!connected() && !skipPair) { drawPairing(43); return; }
  SECTIONS.forEach((s, i) => {
    if (ui.btn('sec_' + s.id, x0 + i * (cw + gap), 146, cw, 330, { layout: 'card', icon: s.icon, label: s.label, sub: s.sub, desc: s.desc, color: s.color, size: 46, bg: hexBg(s.color, 0.18), bg2: 'rgba(255,255,255,0.03)' })) s.id === 'dance' ? goDance() : go(s.id);
  });
  const small = [['players', '👤', 'Players', 'खिलाड़ी'], ['settings', '⚙️', 'Settings', 'सेटिंग'], ['exit', '🏠', Q.get('tv') ? 'Phone camera' : 'Start page', Q.get('tv') ? 'फ़ोन जोड़ो' : 'पहला पेज']];
  const sw = (2 * cw + gap - 40) / 3;
  small.forEach(([id, ic, l, sb], i) => { if (ui.btn('h_' + id, x0 + i * (sw + 20), 506, sw, 84, { icon: ic, label: l, sub: sb, size: 24, iconSize: 44 })) { if (id !== 'exit') go(id); else if (Q.get('tv')) go('pair'); else location.href = 'index.html'; } });
  if (!players.some(p => p.present)) ptxt(g, 'Stand 2–3 m from the camera, whole body in view • कैमरे के सामने पूरा शरीर दिखे', W / 2, 636, 22, '#ffe066', 'center', '700');
  credit();
}
function hexBg(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function drawPairing(x0) {
  g.fillStyle = 'rgba(8,10,30,0.92)'; rrect(g, x0, 118, W - 2 * x0, 420, 26); g.fill();
  g.strokeStyle = '#22e3ff'; g.lineWidth = 3; g.stroke();
  txt(g, 'Connect your phone camera', x0 + 360, 160, 36, '#fff');
  txt(g, 'फ़ोन को कैमरा बनाओ', x0 + 360, 202, 30, '#ffe066');
  ['1. Phone & TV on the same Wi‑Fi', '2. Motion Arena app → Connect to TV →', '   type this code (or scan the QR)', '3. Place the phone at waist height,', '   2–3 m away, full body visible'].forEach((l, i) => ptxt(g, l, x0 + 40, 252 + i * 36, 24, '#dfe8ff', 'left', '600'));
  txt(g, `CODE  ${code || '…'}`, x0 + 360, 452, 48, '#22e3ff');
  if (qrImg) { g.fillStyle = '#fff'; g.fillRect(W - x0 - 330, 136, 300, 300); drawQR(qrImg, W - x0 - 330, 136, 300); }
  ptxt(g, phoneUrl.replace(/^https?:\/\//, ''), W - x0 - 180, 456, 14, '#9fb3ff', 'center', '600');
  ptxt(g, netStatus === 'ready' ? 'Waiting for phone… फ़ोन का इंतज़ार' : netStatus, W - x0 - 180, 480, 18, '#aaa', 'center', '600');
  if (state === 'home' && ui.btn('skip', x0 + 160, 482, 400, 46, { label: 'Look around first ▸', size: 20, r: 14 })) skipPair = true;
}
function drawPair() { // pairing/help screen reachable from the home menu
  bgMenu('#0d0f2b', '#1b2a5a');
  header('📱 Phone camera', '');
  const x0 = 43;
  drawPairing(x0);
  credit();
}
function drawArena() {
  bgMenu('#0d0f2b', '#10304f');
  header('🎮 GAMES • खेल', 'Pick a game • 1 or 2 players (stand side by side)', '#22e3ff');
  const cols = 5, tw = 232, th = 108, gx = 14, gy = 12, x0 = (W - (cols * tw + (cols - 1) * gx)) / 2, y0 = 102;
  ARENA.forEach((d, i) => { if (tile('g_' + d.id, d, x0 + (i % cols) * (tw + gx), y0 + Math.floor(i / cols) * (th + gy), tw, th, '#22e3ff', best[d.id] ? `🏆 ${best[d.id]}` : '')) startGame(d); });
  credit();
}
function wrap(s, n) { const out = []; let cur = ''; for (const w of s.split(' ')) { if ((cur + ' ' + w).trim().length > n) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; } if (cur.trim()) out.push(cur.trim()); return out; }
const CHIPS = ['Papa', 'Mummy', 'Bhaiya', 'Didi', 'Dada', 'Dadi', 'Mom', 'Dad', 'Champ', 'Star', 'Friend', 'Guest'];
function drawPlayers() {
  bgMenu('#0d0f2b', '#2b145a');
  header('👤 PLAYERS • खिलाड़ी', 'Choose a player, then pick or type a name');
  [0, 1].forEach(i => {
    const x = 120 + i * 540, on = pickSlot === i;
    if (ui.btn('slot' + i, x, 110, 500, 150, { draw: (gg, b, o, foc) => {
      gg.fillStyle = on ? hexBg(COLORS[i], 0.3) : 'rgba(255,255,255,0.07)'; rrect(gg, b.x, b.y, b.w, b.h, 22); gg.fill();
      gg.lineWidth = foc || on ? 5 : 2; gg.strokeStyle = foc || on ? COLORS[i] : 'rgba(255,255,255,0.2)'; gg.stroke();
      if (b.k > 0) { gg.fillStyle = 'rgba(255,224,102,0.3)'; gg.fillRect(b.x, b.y + b.h - 10, b.w * b.k, 10); }
      ptxt(gg, `PLAYER ${i + 1} ${i ? '(right side)' : '(left side)'}`, b.x + 24, b.y + 30, 18, COLORS[i], 'left', '800');
      txt(gg, nameOf(i), b.x + 24, b.y + 82, 46, '#fff', 'left');
      ptxt(gg, players[i].present ? '🟢 in view' : '⚪ not in view', b.x + b.w - 20, b.y + 30, 17, '#ccd', 'right', '700');
      if (on) ptxt(gg, '◀ selected', b.x + b.w - 20, b.y + 125, 17, '#ffe066', 'right', '800');
    } })) pickSlot = i;
    if (ui.btn('type' + i, x, 270, 240, 52, { label: '⌨️ Type name', size: 20, r: 14 })) showNameForm(i);
    if (ui.btn('clr' + i, x + 260, 270, 240, 52, { label: '↺ Reset', size: 20, r: 14 })) { const a = [...S.names]; a[i] = ''; setNames(a); }
  });
  ptxt(g, `Quick names for ${nameOf(pickSlot)} slot  •  जल्दी से नाम चुनो`, W / 2, 352, 19, '#ffe066', 'center', '800');
  CHIPS.forEach((c, i) => { if (ui.btn('chip' + c, 120 + (i % 6) * 175, 374 + Math.floor(i / 6) * 70, 160, 58, { label: c, size: 22, r: 16, color: COLORS[pickSlot] })) { const a = [...S.names]; a[pickSlot] = c; setNames(a); pickSlot = 1 - pickSlot; } });
  credit();
}
function drawSettings() {
  bgMenu('#0d0f2b', '#1d2b4a');
  header('⚙️ SETTINGS • सेटिंग', `Speed: ${fpsShow} fps  •  Graphics now: ${S.hiQ ? 'High' : 'Low (fast)'}`);
  const row = (y, label, hi, opts, cur, set) => {
    ptxt(g, label, 70, y + 18, 22, '#fff', 'left', '800'); ptxt(g, hi, 70, y + 44, 17, '#ffe066', 'left', '600');
    opts.forEach(([v, l], i) => { if (ui.btn(`st_${label}_${i}`, 430 + i * 200, y + 4, 186, 54, { label: l, size: 20, r: 14, solid: cur === v ? '#22e3ff' : 'rgba(255,255,255,0.1)' })) { set(v); saveSettings(); } });
  };
  row(100, 'Motion sensitivity', 'High = छोटी हरकत भी गिनेगा', [[0.8, 'Low'], [1, 'Normal'], [1.25, 'High'], [1.5, 'Max']], S.sens, v => S.sens = v);
  row(180, 'Hand select time', 'हाथ रखकर बटन चुनने का समय', [[2, 'Slow 2 s'], [1.3, 'Normal'], [0.9, 'Fast']], S.dwell, v => S.dwell = v);
  row(260, 'Graphics', 'अटक रहा है? Low चुनो', [['auto', 'Auto'], ['high', 'High'], ['low', 'Low (fast)']], S.quality, v => { S.quality = v; S.hiQ = v !== 'low'; });
  row(340, 'Sound', 'आवाज़', [[true, 'On'], [false, 'Off']], S.sound, v => S.sound = v);
  row(420, 'Voice coach', 'बोलकर बताएगा', [[true, 'On'], [false, 'Off']], S.voice, v => { S.voice = v; if (v) say('Voice coach on'); });
  if (LOCAL) {
    row(500, 'Camera', 'Front = स्क्रीन आपकी तरफ़', [['user', 'Front'], ['environment', 'Back']], camFacing, v => { if (v !== camFacing) { saveCam(v); startLocalCamera(v); } });
    row(580, 'AI tracking', 'फ़ोन गरम हो? Fast चुनो', [['auto', 'Auto'], ['lite', 'Fast'], ['full', 'Accurate']], S.model, v => { S.model = v; if (tracker) tracker.use(v === 'auto' ? 'full' : v); });
  }
  if (ui.btn('reset', 1040, 584, 210, 54, { label: resetArm ? '⚠️ Press again' : '🗑 Clear scores', size: 19, r: 14, color: '#ff6b6b' })) {
    if (resetArm) { for (const k in best) delete best[k]; saveBest(); resetArm = false; fx.text('Cleared', W / 2, 600, '#fff', 36); } else resetArm = true;
  }
  credit();
}
// Before every game: 1) choose 1 or 2 players, 2) stand in view → players get locked, 3) countdown.
// Once locked, anyone else who walks in is ignored until you go back to the menu.
function drawReady(dt) {
  bg(g, '#101a3a', '#0c4b6b'); sparkle(g, ui.t);
  const present = players.filter(p => p.present);
  if (ui.btn('back', 24, 18, 150, 58, { icon: '◀', label: 'Back', size: 24 })) { back(); return; }
  emoji(g, def.icon, W / 2, 84, 72);
  txt(g, `${def.name} • ${def.hi}`, W / 2, 160, 46, '#fff');
  wrap(def.how, 82).slice(0, 2).forEach((l, i) => ptxt(g, l, W / 2, 208 + i * 30, 22, '#dfe8ff', 'center', '600'));
  ptxt(g, def.howHi, W / 2, 274, 22, '#ffe066', 'center', '700');
  if (def.setup) ptxt(g, '📱 ' + def.setup, W / 2, 306, 20, '#7dff9a', 'center', '700');
  if (readyPhase === 'choose') {
    present.forEach(p => drawAvatar(g, p, { alpha: 0.25 }));
    txt(g, 'How many players? • कितने खिलाड़ी?', W / 2, 362, 34, '#fff');
    const opts = [[1, '👤', '1 Player', 'अकेले खेलो'], [2, '👥', '2 Players', 'दो लोग साथ में']];
    opts.forEach(([k, ic, l, sb], i) => {
      if (ui.btn('np' + k, W / 2 - 430 + i * 450, 400, 410, 170, { layout: 'card', icon: ic, label: l, sub: sb, size: 34, color: COLORS[i] })) {
        S.np = k; saveSettings(); readyPhase = 'wait'; readyT = 0; ui.focus = null; sfx('select');
      }
    });
    if (!ui.focus && ui.cur == null) ui.focus = 'np' + (S.np === 2 ? 2 : 1);
    ptxt(g, `${present.length ? present.length + ' in view now' : 'nobody in view yet'} • raise a hand & hold it on a card, or use the remote`, W / 2, 610, 19, '#c9d2ff', 'center', '600');
    return;
  }
  const k = S.np === 2 ? 2 : 1;
  if (ui.btn('npchg', W - 230, 18, 206, 58, { label: (k === 2 ? '👥 2P' : '👤 1P') + ' • change', size: 20, r: 14 })) { unlockPlayers(); readyPhase = 'choose'; ui.focus = null; return; }
  if (readyPhase === 'wait') {
    present.forEach(p => drawAvatar(g, p, { alpha: 0.6 }));
    readyT = 0;
    if (present.length >= k && lockPlayers(k)) { readyPhase = 'count'; lostT = 0; sfx('good'); }
    else {
      const need = k === 2 ? '2 people: stand side by side, whole body visible' : 'Stand in front of the camera, whole body visible';
      txt(g, need, W / 2, 420, 32, '#ffb3b3');
      txt(g, k === 2 ? 'दोनों साथ में खड़े हो जाओ, पूरा शरीर दिखे' : 'कैमरे के सामने खड़े हो जाओ, पूरा शरीर दिखे', W / 2, 466, 30, '#ffb3b3');
      ptxt(g, `${present.length} of ${k} in view`, W / 2, 530, 24, '#fff', 'center', '800');
    }
    return;
  }
  // count: players locked
  const act = players.slice(0, k);
  act.forEach(p => p.present && drawAvatar(g, p, { alpha: 0.9, label: true }));
  drawIgnored(0.35);
  lostT = act.every(p => p.present) ? 0 : lostT + dt;
  if (lostT > 1.2) { unlockPlayers(); readyPhase = 'wait'; return; } // someone left before start – pick again
  readyT += dt;
  act.forEach(p => p.present && p.calibrate(0.15));
  const left = 3.5 - readyT;
  if (Math.ceil(left) !== Math.ceil(left + dt) && left > 0 && left < 3) sfx('tick');
  if (left > 3) txt(g, 'Stand still… सीधे खड़े रहो', W / 2, 430, 40, '#fff');
  else {
    const f = left - Math.floor(left);
    g.strokeStyle = '#22e3ff'; g.lineWidth = 12; g.beginPath(); g.arc(W / 2, 440, 80, -Math.PI / 2, -Math.PI / 2 + 6.283 * f); g.stroke();
    txt(g, `${Math.max(1, Math.ceil(left))}`, W / 2, 440, 110, '#fff');
  }
  txt(g, k === 2 ? `🔒 2 PLAYERS: ${act[0].name} (left) vs ${act[1].name} (right)` : `🔒 1 PLAYER: ${act[0].name} • others will be ignored`, W / 2, 586, 26, '#7dff7d');
  ptxt(g, 'Locked till you go back to the menu • अब कोई और आए तो गेम उसे नहीं पकड़ेगा', W / 2, 622, 19, '#c9d2ff', 'center', '600');
  if (left <= 0) {
    active = act;
    active.forEach(p => p.calibrate(1));
    ctx = { players: active, fx, flash: 0, ui, voice, video: localPreview, tracker, others: () => { const tr = mainTracker(); return tr && lockK && now() - (tr.dbg.t || 0) < 0.5 ? tr.dbg.ignored.filter(o => o.why === 'not a player').length : 0; } };
    game = def.make(ctx); state = 'play'; sfx('go'); noBodyT = 0;
  }
}
// People the camera sees who are NOT players (bystanders) – drawn as faint grey outlines so it's clear they don't count.
const GBONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [23, 24], [11, 23], [12, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
function drawSkel(a, color, alpha, lw = 4) {
  g.save(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath();
  for (const [p, q] of GBONES) { if (a[p * 3 + 2] < 30 || a[q * 3 + 2] < 30) continue; g.moveTo(a[p * 3] / 1000 * W, a[p * 3 + 1] / 1000 * H); g.lineTo(a[q * 3] / 1000 * W, a[q * 3 + 1] / 1000 * H); }
  g.stroke(); g.restore();
}
function drawIgnored(alpha) {
  const tr = mainTracker(); if (!tr || !lockK || now() - (tr.dbg.t || 0) > 0.5) return;
  for (const o of tr.dbg.ignored) if (o.why === 'not a player') { drawSkel(o.d.a, '#aab', alpha); ptxt(g, '✋ not playing', o.d.cx, o.d.box[1] - 18, 18, '#ccd', 'center', '700'); }
}
function drawPlay(dt, cur) {
  game.update(Math.min(dt, 0.05)); fx.update(dt);
  game.draw(g); fx.draw(g);
  if (ctx.flash > 0) { g.fillStyle = `rgba(255,60,60,${ctx.flash})`; g.fillRect(0, 0, W, H); ctx.flash -= dt; }
  noBodyT = active.some(p => p.present) ? 0 : noBodyT + dt;
  if (noBodyT <= 1.5 && active.length > 1) active.forEach((p, i) => { if (now() - p.lastSeen > 1.5) txt(g, `${p.name}: come back in view • वापस आओ`, i ? W * 0.75 : W * 0.25, H - 40, 26, p.color); });
  if (noBodyT > 1.5) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, H / 2 - 60, W, 120); txt(g, 'Come back in view • कैमरे के सामने आओ', W / 2, H / 2, 40, '#ffe066'); }
  // pause button (hold hand on it, or Back on the remote); routine also gets a Skip button
  if (ui.btn('pause', 14, 12, 104, 62, { label: '❚❚', size: 26, r: 16, dwell: 1.6, bg: 'rgba(0,0,0,0.35)', bg2: 'rgba(0,0,0,0.35)' })) { state = 'pause'; ui.focus = null; }
  if (game.key && !game.over && !game.noSkip && ui.btn('skipstep', W - 186, 44, 170, 52, { label: 'Skip ▸', size: 22, r: 16, dwell: 1.6, bg: 'rgba(0,0,0,0.35)', bg2: 'rgba(0,0,0,0.35)' })) game.key('right');
  if (game.over) {
    endGame();
    state = 'over'; stT = 0; ui.focus = null;
    const sc = game.scores.map(s => Math.floor(s)), top = Math.max(...sc);
    const isBest = !game.noBest && top > 0 && top > (best[def.id] || 0);
    if (isBest) { best[def.id] = top; saveBest(); }
    results = { sc, isBest, summary: game.summary }; sfx('win'); fx.confetti(isBest ? 140 : 60);
  }
}
function drawPause() {
  game.draw(g);
  g.fillStyle = 'rgba(5,5,20,0.8)'; g.fillRect(0, 0, W, H);
  txt(g, '⏸ PAUSED • रुका हुआ', W / 2, 150, 56, '#fff');
  ptxt(g, def.name, W / 2, 210, 26, '#c9d2ff', 'center', '700');
  const opts = [['resume', '▶️', 'Resume', 'जारी रखो'], ['restart', '🔁', 'Restart', 'फिर से'], ['menu', '🏠', 'Menu', 'मेन्यू']];
  if (game.finish) opts.splice(2, 0, ['finish', '🏁', 'Finish & save', 'खत्म करो']);
  const bw = opts.length > 3 ? 280 : 320, gap = opts.length > 3 ? 20 : 40, bx = (W - (opts.length * bw + (opts.length - 1) * gap)) / 2;
  opts.forEach(([id, ic, l, sb], i) => {
    if (ui.btn('p_' + id, bx + i * (bw + gap), 300, bw, 140, { layout: 'card', icon: ic, label: l, sub: sb, size: 30 })) {
      if (id === 'resume') state = 'play'; else if (id === 'restart') startGame(def, true); else if (id === 'finish') { game.finish(); state = 'play'; } else go(def.sec || 'home');
    }
  });
  players.forEach(p => p.present && drawAvatar(g, p, { alpha: 0.3 }));
}
function drawOver(dt) {
  fx.update(dt); game.draw(g);
  g.fillStyle = 'rgba(5,5,20,0.84)'; g.fillRect(0, 0, W, H);
  const r = results;
  if (game.drawSummary) game.drawSummary(g);
  else if (r.summary) {
    txt(g, '🏆 WELL DONE • शाबाश!', W / 2, 80, 50, '#fff');
    r.summary.forEach((l, i) => ptxt(g, l.length > 90 ? l.slice(0, 88) + '…' : l, W / 2, 150 + i * 40, i === 0 ? 30 : 22, i === 0 ? '#ffe066' : '#e6e9ff', 'center', '700'));
    if (r.isBest) txt(g, '🏆 NEW BEST! नया रिकॉर्ड: ' + Math.max(...r.sc), W / 2, 440, 34, '#ffe066');
  } else {
    txt(g, 'GAME OVER • खेल खत्म', W / 2, 90, 54, '#fff');
    r.sc.forEach((s, i) => {
      const x = r.sc.length > 1 ? W / 2 + (i ? 240 : -240) : W / 2;
      txt(g, active[i].name, x, 190, 40, active[i].color);
      txt(g, `${s}`, x, 280, 110, '#fff');
    });
    if (r.sc.length > 1) txt(g, r.sc[0] === r.sc[1] ? 'DRAW! बराबर' : `${active[r.sc[0] > r.sc[1] ? 0 : 1].name} WINS! 🏆`, W / 2, 400, 48, '#ffe066');
    else txt(g, r.isBest ? '🏆 NEW BEST! नया रिकॉर्ड' : `Best: ${best[def.id] || 0}`, W / 2, 400, 42, '#ffe066');
  }
  fx.draw(g);
  players.forEach(p => p.present && drawAvatar(g, p, { alpha: 0.35 }));
  if (stT > 1.2) {
    if (ui.btn('again', W / 2 - 340, 500, 320, 100, { layout: 'card', icon: '🔁', label: 'Play again', size: 28 })) startGame(def, true);
    if (ui.btn('omenu', W / 2 + 20, 500, 320, 100, { layout: 'card', icon: '☰', label: 'Menu', size: 28 })) go(def.sec || 'home');
  }
}
function drawDanceExtra() {
  // motion-selectable Back / Stop for the Dance Studio
  const v = dance.view;
  if (v === 'list' || v === 'result') { if (ui.btn('dback', 20, 14, 130, 54, { label: '◀ Back', size: 22, r: 14 })) { if (v === 'result') dance.input('back'); else { dance.exit(); go('home'); } } }
  else if (v === 'learn') { if (ui.btn('dlback', 20, 14, 130, 54, { label: '◀ Back', size: 22, r: 14, dwell: 1.8 })) dance.input('back'); }
  else if (v === 'rec' || v === 'play') { if (ui.btn('dstop', W / 2 - 80, H - 66, 160, 54, { label: '■ Stop', size: 22, r: 14, dwell: 1.8, bg: 'rgba(0,0,0,0.4)' })) dance.input('back'); }
}

// ---------------- main loop ----------------
let emaDt = 1 / 60, slowT = 0, fastT = 0, fpsShow = 60, fpsN = 0, fpsT = 0, errT = 0;
function frame() {
  const t = now(), dt = Math.min(0.1, t - lastFrame); lastFrame = t; stT += dt;
  // adaptive graphics: drop effects if the TV can't keep up
  emaDt = lerp(emaDt, dt, 0.05); fpsN++; if (t - fpsT > 1) { fpsShow = fpsN; fpsN = 0; fpsT = t; }
  if (S.quality === 'auto') {
    if (emaDt > 1 / 38) { slowT += dt; fastT = 0; if (slowT > 3 && S.hiQ) { S.hiQ = false; slowT = 0; } }
    else if (emaDt < 1 / 55) { fastT += dt; slowT = 0; if (fastT > 10 && !S.hiQ) { S.hiQ = true; fastT = 0; } }
  } else S.hiQ = S.quality !== 'low';
  try {
    const raw = handCursor(players, netStatus === 'sim');
    let cur = raw;
    if (state === 'play' && raw && !(game && game.freeCursor) && !(raw.y < 210 && (raw.x < 300 || raw.x > W - 300))) cur = null; // during play only the corner buttons react
    if (nameForm.style.display === 'block') cur = null;
    ui.begin(dt, cur);
    switch (state) {
      case 'home': drawHome(); break;
      case 'arena': drawArena(); break;
      case 'players': drawPlayers(); break;
      case 'settings': drawSettings(); break;
      case 'pair': drawPair(); break;
      case 'ready': drawReady(dt); break;
      case 'play': drawPlay(dt, cur); break;
      case 'pause': drawPause(); break;
      case 'over': drawOver(dt); break;
      case 'dance': dance.frame(g, dt); drawDanceExtra(); break;
    }
    if (state !== 'play' && state !== 'over') { fx.update(dt); fx.draw(g); }
    ui.end({ cursor: state !== 'dance' || !!ui.hov });
    if (S.debug) drawDebug();
    if (localPreview && localPreview.readyState >= 2 && (state === 'home' || state === 'ready')) { g.save(); g.globalAlpha = 0.8; g.translate(W - 20, 90); g.scale(-1, 1); g.drawImage(localPreview, 0, 0, 160, 120); g.restore(); }
  } catch (e) { if (t - errT > 2) { console.error(e); errT = t; } txt(g, 'Error: ' + e.message, W / 2, H / 2, 24, '#f55'); }
  requestAnimationFrame(frame);
}

// Debug overlay (Settings → Debug info, or key D): camera/AI speed, how many bodies were seen, who is who.
let lnT = now(), lnN = 0, lnFps = 0;
function drawDebug() {
  const t = now();
  if (t - lnT >= 1) { lnFps = Math.round((localN - lnN) / (t - lnT)); lnN = localN; lnT = t; }
  const tr = mainTracker(), d = tr ? tr.dbg : null;
  // every body the AI found: players get a coloured box + id, others a grey outline + reason
  if (d && t - (d.t || 0) < 0.5) {
    for (const o of d.ignored) { drawSkel(o.d.a, '#889', 0.7, 3); ptxt(g, '✗ ' + o.why, o.d.cx, Math.max(20, o.d.box[1] - 44), 16, '#ffb3b3', 'center', '700'); }
    tr.slots.forEach((s, i) => {
      if (!s || t - s.seen > 0.7) return;
      const p = players[i]; if (!p.lm) return;
      const xs = p.lm.filter(q => q.v > 0.3).map(q => q.x), ys = p.lm.filter(q => q.v > 0.3).map(q => q.y);
      if (!xs.length) return;
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      g.strokeStyle = p.color; g.lineWidth = 2; g.strokeRect(x0 - 10, y0 - 10, x1 - x0 + 20, y1 - y0 + 20);
      ptxt(g, `P${i + 1} #${s.id}${tr.locked ? ' 🔒' : ''}${s.col ? '' : ' (no colour)'}`, x0 - 8, y0 - 22, 16, p.color, 'left', '800');
    });
  }
  const st = conns.map(c => c._stats).find(x => x);
  const lines = [
    `TV ${fpsShow} fps • poses in ${d ? d.rate.toFixed(0) : 0}/s • bodies ${d ? d.raw : 0} → players ${d ? d.used : 0}, ignored ${d ? d.ignored.length : 0} (dup ${d ? d.dup : 0})`,
    `Mode: ${lockK ? '🔒 locked ' + lockK + 'P' : 'free (menu)'} • slots: ${tr ? tr.slots.map((s, i) => 'P' + (i + 1) + '=' + (s ? '#' + s.id + (t - s.seen < 0.7 ? '' : ' lost ' + (t - s.seen).toFixed(0) + 's') : '–')).join('  ') : '–'}${twoPhones() ? ' • 2 phones' : ''}`,
    st ? `Phone: camera ${st.cam || '?'} • AI ${st.fps} fps, ${st.ms} ms • model ${st.model}` : tracker ? `This device: camera ${localCam} • AI ${lnFps} fps, ${tracker.ms.toFixed(0)} ms • model ${tracker.model} ${tracker.delegate}` : 'No camera stats yet',
  ];
  g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(8, H - 104, 820, 90);
  lines.forEach((l, i) => ptxt(g, l, 18, H - 86 + i * 27, 16, i === 2 ? '#9dffb0' : '#fff', 'left', '700'));
}

// Dance Studio keeps its own list UI; give it the shared hand cursor + dwell.
let dw = { key: null, t: 0 };
function doDwell(key, dt, fn) {
  if (key == null) { dw = { key: null, t: 0 }; return 0; }
  if (dw.key !== key) dw = { key, t: 0 };
  dw.t += dt;
  if (dw.t >= S.dwell) { dw = { key: null, t: -0.6 }; fn(); return 0; }
  return Math.max(0, dw.t / S.dwell);
}
const dance = new Dance({ players, fx, cursor: () => ui.cur, takeClick: () => { const c = ui.click; ui.click = null; return c; }, doDwell, drawCursor: (c, k) => drawCursor(g, c, k), canvas: cv, tellPhones, youtube: false });
// ---------------- start ----------------
function saveCam(v) { camFacing = v; try { localStorage.setItem('ma_cam', v); } catch (e) { } }
try { const c = localStorage.getItem('ma_cam'); if (c === 'user' || c === 'environment') camFacing = c; } catch (e) { }
let wakeLock = null;
async function keepAwake() { // the Android app keeps the screen on by itself
  if (NATIVE) return;
  try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { }
}
unlockAudio(); keepAwake();
if (SIM) startSim(); else if (LOCAL) startLocalCamera(); else startPeer();
window.__ma = { get camStatus() { return camStatus; }, get state() { return state; }, get game() { return game; }, get code() { return code; }, get conns() { return conns.length; }, get sim() { return sim; }, players, go, goDance, startGame, act, ARENA, S, ui };
frame();
