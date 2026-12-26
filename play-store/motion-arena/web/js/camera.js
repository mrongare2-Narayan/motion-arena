// Motion Arena, Play Store edition – this phone is the camera, the TV shows the game (play.html?tv=1).
// Only body points (numbers) go to the TV, over a direct WebRTC link. Based on the website's phone.html.
import { startCamera, createTracker, pack, drawPreview, sampleColors } from './pose.js';
const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const TV_URL = 'mrongare2-narayan.github.io/motion-arena/game';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { } } };
const video = document.createElement('video'); video.setAttribute('playsinline', ''); video.muted = true;
const pv = $('pv'), N_POSES = 3; // up to 3 people, so the TV can ignore someone walking past
let facing = ls.get('ma_cam') === 'environment' ? 'environment' : 'user';
let tracker = null, conn = null, peer = null, gameName = '', last = [], looping = false, learning = false, camOn = false, starting = false;
let aiPref = ls.get('ma_model6') || 'auto';
const AIL = { auto: '🎯 AI: Auto', lite: '🎯 AI: Fast', full: '🎯 AI: Accurate' };
if (!AIL[aiPref]) aiPref = 'auto';
$('url').textContent = window.MANative ? TV_URL : (location.host + location.pathname.replace(/\/[^/]*$/, ''));
$('aiBtn').textContent = AIL[aiPref];
$('code').value = (Q.get('code') || ls.get('ma_phone_code6') || '').replace(/\D/g, '').slice(0, 6);
const setSt = (s, cls = 'mut') => { $('st').textContent = s; $('st').className = cls; };
const setCam = (s, cls = 'mut') => { $('cst').textContent = '📷 ' + s; $('cst').className = cls; };

// ---------- camera + AI ----------
async function initCam() {
  await startCamera(video, facing);
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480;
  pv.width = 480; pv.height = Math.round(480 * vh / vw); pv.style.aspectRatio = vw + '/' + vh;
  camOn = true; $('camStart').style.display = $('camSet').style.display = 'none';
}
function stopCam() { camOn = false; if (video.srcObject) { video.srcObject.getTracks().forEach(t => t.stop()); video.srcObject = null; } }
async function init() {
  if (starting) return; starting = true;
  try {
    setCam('Starting camera… कैमरा चालू हो रहा है');
    if (!camOn) await initCam();
    if (document.hidden) { stopCam(); return; }
    if (!looping) { looping = true; schedule(); }
    if (!tracker) tracker = await createTracker(N_POSES, (s) => setCam(s), aiPref);
    setCam('Camera and AI ready ✓ कैमरा तैयार', 'ok'); wake();
  } catch (e) { fail(e); } finally { starting = false; }
}
function fail(e) {
  console.warn(e);
  const n = e && e.name, denied = n === 'NotAllowedError' || n === 'SecurityError';
  setCam(denied ? 'Please allow the camera. कैमरा की अनुमति दें।' : n === 'NotReadableError' || n === 'AbortError' ? 'Another app is using the camera. Close it and try again.' : 'Camera did not start: ' + ((e && e.message) || n), 'bad');
  $('camStart').style.display = ''; $('camSet').style.display = denied && window.MANative ? '' : 'none';
}
let lastVidT = -1, frames = 0, fps = 0, fpsT = performance.now(), preT = 0, badgeT = 0, dimmed = false;
function schedule() { if (video.requestVideoFrameCallback && camOn) video.requestVideoFrameCallback(tick); else setTimeout(tick, 33); }
function tick() {
  const t = performance.now();
  if (camOn && video.readyState >= 2 && video.currentTime !== lastVidT && !learning) {
    lastVidT = video.currentTime;
    if (tracker) { try { const r = tracker.detect(video); if (r) last = pack(r, sampleColors(video, r)); } catch (e) { console.warn(e); } }
    frames++;
    if (conn && conn.open && !(conn.dataChannel && conn.dataChannel.bufferedAmount > 16384)) { try { conn.send({ t: 'pose', p: last }); } catch (e) { } }
  }
  if (t - fpsT > 1000) { fps = Math.round(frames * 1000 / (t - fpsT)); frames = 0; fpsT = t; }
  if (!dimmed && camOn && t - preT > 80) { preT = t; drawPreview(pv, video, last); }
  if (t - badgeT > 500) { badgeT = t; $('badge').textContent = `${conn && conn.open ? '🟢 TV' : '🔴 TV'} · ${last.length} 🧍 · ${fps} fps${gameName ? ' · ' + gameName : ''}`; }
  schedule();
}

// ---------- link to the TV ----------
let retryT = null, lastHb = 0;
function scheduleRetry(ms) { clearTimeout(retryT); retryT = setTimeout(connect, ms); }
function connect() {
  clearTimeout(retryT);
  const code = $('code').value.trim();
  if (!/^\d{6}$/.test(code)) { setSt('Type the 6‑digit code shown on the TV • टीवी वाला 6 अंकों का कोड डालें', 'bad'); return; }
  if (conn) { const c = conn; conn = null; try { c.close(); } catch (e) { } }
  const go = () => {
    setSt('Connecting to TV ' + code + '…');
    const c = conn = peer.connect('motionarena-app-' + code, { serialization: 'json' });
    c.on('open', () => { if (c !== conn) return; lastHb = performance.now(); ls.set('ma_phone_code6', code); setSt('Connected ✓ Now look at the TV • जुड़ गया! अब टीवी देखो', 'ok'); });
    c.on('data', (d) => {
      if (c !== conn || !d) return; lastHb = performance.now();
      if (d.t === 'hi') gameName = d.game;
      if (d.t === 'vdone') { $('vst').textContent = d.ok ? '✓ Ready on the TV! Press ▶ Practice there.' : '✗ The TV could not save it (storage full?)'; $('vst').className = d.ok ? 'ok' : 'bad'; }
    });
    c.on('close', () => { if (c !== conn) return; conn = null; setSt('TV disconnected, retrying… दोबारा जोड़ रहे हैं', 'bad'); scheduleRetry(2000); });
    c.on('error', () => { });
    setTimeout(() => { if (c === conn && !c.open) { setSt('TV is not answering, retrying… Is the TV page open?', 'bad'); scheduleRetry(0); } }, 9000);
  };
  if (peer && peer.open && !peer.disconnected && !peer.destroyed) { go(); return; }
  if (peer) try { peer.destroy(); } catch (e) { }
  setSt('Connecting…');
  const h = Q.get('peerhost');
  const p = peer = new window.Peer(h ? { debug: 1, host: h, port: +(Q.get('peerport') || 9000), path: '/', secure: false } : { debug: 1 });
  p.on('open', () => { if (p === peer) go(); });
  p.on('error', (e) => {
    if (p !== peer) return;
    setSt(e.type === 'peer-unavailable' ? 'No TV found with code ' + code + '. Check the code and the TV page.' : 'No internet for pairing, retrying… (' + e.type + ')', 'bad');
    scheduleRetry(3000);
  });
}
setInterval(() => {
  if (!conn || !conn.open) return;
  try { conn.send({ t: 'hb' }); } catch (e) { }
  if (performance.now() - lastHb > 4500 && !document.hidden) { setSt('Lost the TV, reconnecting…', 'bad'); scheduleRetry(0); }
}, 1000);

// ---------- send a dance video ----------
let vCancel = false;
$('vfile').onchange = () => { const f = $('vfile').files[0]; if (!f) return; $('vst').className = 'ok'; $('vst').textContent = '✓ ' + f.name + ' (' + (f.size / 1e6).toFixed(0) + ' MB)'; if (!$('vtitle').value) $('vtitle').value = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40); };
$('vstop').onclick = () => { vCancel = true; };
$('vsend').onclick = async () => {
  const f = $('vfile').files[0], say = (s, cls = 'mut') => { $('vst').textContent = s; $('vst').className = cls; };
  if (!f) return say('First choose a video • पहले वीडियो चुनो', 'bad');
  if (!(conn && conn.open)) return say('First connect to the TV • पहले टीवी से जोड़ो', 'bad');
  if (learning) return;
  learning = true; vCancel = false; $('vsend').disabled = true; $('vstop').style.display = ''; $('vbarw').style.display = 'block';
  const bar = (p) => { $('vbar').style.width = Math.round(p * 100) + '%'; };
  try {
    const { learnVideo, sendVideo } = await import('./videodance.js');
    $('vprev').style.display = 'block';
    const r = await learnVideo(f, { onStatus: (s) => say(s), cancelled: () => vCancel, onProgress: (p) => { bar(p); say('🤖 Learning moves… ' + Math.round(p * 100) + '%'); }, show: (v) => { $('vprev').innerHTML = ''; $('vprev').appendChild(v); } });
    $('vprev').style.display = 'none'; learning = false; bar(0);
    if (!(conn && conn.open)) throw new Error('TV disconnected. Connect again and retry.');
    await sendVideo(conn, f, $('vtitle').value, r.rec, (p) => { bar(p); say('📤 Sending to TV… ' + Math.round(p * 100) + '%'); if (vCancel) throw new Error('cancel'); });
    say('Saving on TV…');
  } catch (e) { say(e && e.message === 'cancel' ? 'Stopped.' : '✗ ' + ((e && e.message) || e), 'bad'); }
  finally { learning = false; $('vsend').disabled = false; $('vstop').style.display = 'none'; $('vprev').style.display = 'none'; }
};

// ---------- buttons ----------
$('go').onclick = connect;
$('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') { $('code').blur(); connect(); } });
$('camStart').onclick = init;
$('camSet').onclick = () => window.MANative.openSettings();
$('flip').onclick = async () => { facing = facing === 'user' ? 'environment' : 'user'; ls.set('ma_cam', facing); try { await initCam(); } catch (e) { fail(e); } };
$('aiBtn').onclick = () => { const o = Object.keys(AIL); aiPref = o[(o.indexOf(aiPref) + 1) % o.length]; ls.set('ma_model6', aiPref); $('aiBtn').textContent = AIL[aiPref]; if (tracker) tracker.use(aiPref === 'auto' ? 'full' : aiPref); };
$('dim').onclick = () => { dimmed = true; $('dimOverlay').style.display = 'flex'; };
$('dimOverlay').onclick = () => { dimmed = false; $('dimOverlay').style.display = 'none'; };
async function wake() { if (window.MANative) return; try { await navigator.wakeLock.request('screen'); } catch (e) { } }
// Camera off whenever the app is not on screen
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); else init(); });
window.__cam = { get conn() { return !!(conn && conn.open); }, get tracker() { return !!tracker; } };
init(); if (Q.get('code')) connect();
