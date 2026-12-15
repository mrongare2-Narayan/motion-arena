// 8. Live viewer screen. Joins the match as a viewer, rebuilds the score from the scorer's event log
// and plays the programme video when the scorer forwards it.
import { go, topbar, fillAds } from '../app.js';
import { $, $$, esc, toast } from '../util.js';
import { MatchClient } from '../managers/signaling-manager.js';
import { engineFromSnapshot } from '../managers/match-manager.js';
import { share, watchUrl, qrCanvas, poweredByHTML } from '../managers/branding.js';
import { boardHTML, commentaryHTML, scorecardHTML, statusDot } from './components.js';

export async function viewerScreen(root, code) {
  const client = new MatchClient(code, { role: 'viewer', name: 'viewer' });
  let snap = null, tab = 'live', videoState = 'none';
  try { snap = JSON.parse(sessionStorage.getItem('cl.snap.' + code) || 'null'); } catch (e) { }
  root.innerHTML = `${topbar('Live match', `Code ${code}`, '')}
  <div class="wrap wide"><div class="viewer-layout">
    <div>
      <div class="video"><video id="v" playsinline autoplay muted></video>
        <div class="empty" id="empty"><div style="font-size:40px">📺</div><b id="vmsg">Waiting for video…</b><span class="small" id="vsub"></span></div>
        <div class="ovl"><span class="pill live hide" id="livePill">LIVE</span></div>
        <div class="scorebug hide" id="bug"></div>
        <div class="bug">${poweredByHTML()}</div>
      </div>
      <div class="status-line small" id="net" style="margin:8px 0"></div>
    </div>
    <div>
      <div id="board"></div>
      <div class="seg" style="margin-top:10px"><button data-t="live" class="on">Commentary</button><button data-t="card">Scorecard</button></div>
      <div id="tabBody" class="card"></div>
      <div data-ad-slot="viewer-banner"></div>
      <div class="row"><button id="shareB" class="pri">📤 Share match</button><button id="qrB">QR code</button></div>
      <div id="qrBox" class="card hide" style="text-align:center"></div>
    </div>
  </div></div>`;
  const v = $('#v');
  const draw = () => {
    const st = client.status;
    const label = { connected: 'Connected · live updates', connecting: 'Connecting to the scorer…', reconnecting: 'Reconnecting…', 'not-found': 'Match not found yet', offline: 'No internet', idle: '' }[st] || st;
    $('#net').innerHTML = `${statusDot(st)} ${esc(label)}${client.demo ? ' · <b class="warnc">DEMO MODE</b>' : ''} ${st !== 'connected' && client.statusDetail ? `<span class="mut">– ${esc(client.statusDetail)}</span>` : ''}`;
    if (!snap) { $('#board').innerHTML = '<div class="board mut">Waiting for the score…</div>'; $('#tabBody').innerHTML = ''; return; }
    let sum;
    try { sum = engineFromSnapshot(snap).summary(); } catch (e) { console.error(e); return; }
    $('.top .title b').textContent = snap.title || 'Live match';
    $('#board').innerHTML = boardHTML(sum) + (sum.result ? `<div class="result">🏆 ${esc(sum.result.text)}</div>` : sum.status === 'innings_break' ? '<div class="result">Innings break</div>' : '');
    $('#tabBody').innerHTML = tab === 'live' ? commentaryHTML(sum) : scorecardHTML(sum);
    const i = sum.innings[sum.current];
    $('#bug').classList.toggle('hide', !i || !v.srcObject);
    if (i) $('#bug').textContent = `${i.short} ${i.runs}/${i.wickets} (${i.overs})`;
  };
  const drawVideo = () => {
    const has = !!v.srcObject;
    $('#empty').classList.toggle('hide', has); $('#livePill').classList.toggle('hide', !has);
    const msgs = { none: ['No camera on air yet', 'The scorer has not connected a camera.'], full: ['Video is full', 'The scorer phone is already sending video to the maximum number of viewers. Live score still updates.'], demo: ['No video in demo mode', 'Demo mode only syncs the score between tabs.'], live: ['Connecting video…', ''] };
    const [a, b] = msgs[videoState] || msgs.none; $('#vmsg').textContent = a; $('#vsub').textContent = b;
  };
  client.on('status', draw);
  client.on('message', (m) => {
    if (m.t === 'match') { snap = m.snap; try { sessionStorage.setItem('cl.snap.' + code, JSON.stringify(snap)); } catch (e) { } draw(); }
    if (m.t === 'video') {
      videoState = m.state;
      if (m.state === 'none') v.srcObject = null;
      // the scorer swapped the camera track inside the existing call → show it again
      if (m.state === 'live' && !v.srcObject && lastStream) { v.srcObject = lastStream; v.play().catch(() => { }); }
      drawVideo(); draw();
    }
  });
  let lastStream = null;
  client.on('stream', (s) => { lastStream = s; v.srcObject = s; v.play().catch(() => { }); videoState = 'live'; drawVideo(); draw(); });
  client.on('stream-end', () => { lastStream = null; v.srcObject = null; drawVideo(); draw(); });
  $$('[data-t]').forEach((b) => (b.onclick = () => { tab = b.dataset.t; $$('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  $('#shareB').onclick = async () => { const r = await share({ title: snap ? snap.title : 'Cricket Live', text: 'Watch this cricket match live', url: watchUrl(code) }); if (r === 'copied') toast('Link copied'); };
  $('#qrB').onclick = () => { const b = $('#qrBox'); b.classList.toggle('hide'); if (!b.firstChild) { const q = qrCanvas(watchUrl(code)); if (q) b.appendChild(q); } };
  client.start(); draw(); drawVideo(); fillAds(root);
  return () => client.stop();
}
