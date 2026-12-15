// 6. Camera preview / camera phone (Phone 1). Shows the local preview and, separately, whether the video
// is actually reaching the scorer phone – the two are never confused.
import { services, go } from '../app.js';
import { CONFIG } from '../config.js';
import { $, esc, toast } from '../util.js';
import { LocalCamera, wakeLock } from '../managers/camera-manager.js';
import { MatchClient } from '../managers/signaling-manager.js';
import { statusDot } from './components.js';

export async function cameraScreen(root, code, slotArg) {
  const cam = new LocalCamera();
  const name = localStorage.getItem('cl.camname') || ('Camera ' + Math.floor(Math.random() * 900 + 100));
  localStorage.setItem('cl.camname', name);
  const client = new MatchClient(code, { role: 'camera', name, slot: +slotArg || 1 });
  let slotLabel = '', onAir = false, receiving = false, ended = false;
  root.innerHTML = `<div class="cam-full">
    <video id="v" playsinline muted autoplay></video>
    <div class="hud"><span class="pill" id="net"></span><span class="pill" id="air"></span></div>
    <div class="empty" id="empty" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center;padding:20px">
      <div style="font-size:48px">🎥</div><b style="font-size:20px">Camera phone · match ${esc(code)}</b>
      <div class="mut small" id="why"></div>
      <button class="pri" id="start" style="font-size:20px;min-height:60px;padding:12px 28px">Start camera</button>
      <a href="#/" class="small">← Cricket Live home</a>
    </div>
    <div class="bar">
      <button id="toggle">⏹ Stop</button><button id="flip">🔄 Flip</button><select id="dev" style="flex:1 1 140px;min-height:46px"></select><button id="exit" class="ghost">Exit</button>
    </div>
    <div id="detail" class="small" style="position:absolute;left:10px;right:10px;top:calc(48px + var(--safe-t));color:#ddd;text-shadow:0 1px 2px #000"></div>
  </div>`;
  const v = $('#v');
  const show = () => {
    const st = client.status;
    const label = { connected: 'Connected to scorer', connecting: 'Connecting…', reconnecting: 'Reconnecting…', 'not-found': 'Scorer not found', offline: 'No internet', rejected: 'Rejected', idle: 'Not connected' }[st] || st;
    $('#net').innerHTML = `${statusDot(st)} ${esc(label)}${client.demo ? ' · DEMO' : ''}`;
    const sending = client.outCall && client.outCall.peerConnection && ['connected', 'completed'].includes(client.outCall.peerConnection.iceConnectionState);
    let air;
    if (!cam.running) air = 'Camera off';
    else if (client.demo) air = 'Preview only – demo mode cannot send video';
    else if (st !== 'connected') air = 'Preview only – not sent';
    else if (receiving && onAir) air = 'ON AIR';
    else if (receiving || sending) air = `✓ Sending to scorer${slotLabel ? ' · ' + slotLabel : ''}`;
    else air = 'Starting video link…';
    $('#air').textContent = air;
    $('#air').className = 'pill ' + (air.includes('ON AIR') ? 'live' : air.startsWith('✓') ? 'ok' : 'warn');
    $('#detail').textContent = st !== 'connected' && client.statusDetail ? client.statusDetail : '';
    $('#empty').classList.toggle('hide', cam.running);
    $('#toggle').textContent = cam.running ? '⏹ Stop' : '▶ Start';
  };
  const start = async () => {
    if (!cam.supported) { $('#why').textContent = cam.unsupportedReason; return; }
    try {
      const s = await cam.start({ deviceId: $('#dev').value || '' });
      v.srcObject = s; v.play().catch(() => { });
      client.setOutgoingStream(s);
      wakeLock.wanted = true; wakeLock.on();
      const devs = await cam.devices();
      const cur = (s.getVideoTracks()[0].getSettings() || {}).deviceId;
      $('#dev').innerHTML = `<option value="">Auto (${cam.facing === 'user' ? 'front' : 'rear'})</option>` + devs.map((d) => `<option value="${esc(d.id)}" ${d.id === cur && $('#dev').value ? 'selected' : ''}>${esc(d.label)}</option>`).join('');
    } catch (e) { $('#why').textContent = e.message; toast(e.message, 'bad'); }
    show();
  };
  const stop = () => { cam.stop(); client.stopStream(); client.send({ t: 'cam-stopped' }); v.srcObject = null; show(); };
  cam.on('ended', () => { client.stopStream(); client.send({ t: 'cam-stopped' }); toast('Camera stopped by the system – tap Start to resume', 'bad'); show(); });
  client.on('status', show);
  client.on('message', (m) => {
    if (m.t === 'welcome') { slotLabel = m.label || ''; toast(`Paired as ${m.label || 'camera'}${m.title ? ' · ' + m.title : ''}`); }
    if (m.t === 'onair') { onAir = m.onAir; receiving = m.receiving; slotLabel = m.label; }
    if (m.t === 'recall' && cam.running) client.setOutgoingStream(cam.stream);
    show();
  });
  $('#start').onclick = start;
  $('#toggle').onclick = () => (cam.running ? stop() : start());
  $('#flip').onclick = async () => { try { $('#dev').value = ''; const s = await cam.flip(); v.srcObject = s; client.setOutgoingStream(s); } catch (e) { toast(e.message, 'bad'); } show(); };
  $('#dev').onchange = start;
  $('#exit').onclick = () => go('');
  if (!cam.supported) $('#why').textContent = cam.unsupportedReason;
  // Android/iOS may stop the camera when the app goes to the background – restart when visible again
  const onVis = () => { if (document.visibilityState === 'visible' && !ended && v.srcObject && !cam.running) start(); };
  document.addEventListener('visibilitychange', onVis);
  client.start();
  start(); // browsers ask for permission here; if blocked, the Start button stays visible
  const t = setInterval(show, 1000);
  show();
  return () => { ended = true; clearInterval(t); document.removeEventListener('visibilitychange', onVis); cam.stop(); client.stop(); wakeLock.wanted = false; wakeLock.off(); };
}
