// Scorer-phone screens: Camera Pairing, Scoring Console, Pre-match promo screen.
import { services, go, topbar } from '../app.js';
import { $, $$, esc, toast } from '../util.js';
import { WICKET_KINDS } from '../core/scoring-engine.js';
import { LocalCamera, wakeLock } from '../managers/camera-manager.js';
import { qrCanvas, watchUrl, cameraUrl, share, logoHTML, poweredByHTML } from '../managers/branding.js';
import { boardHTML, commentaryHTML, sheet, statusDot, confirmSheet } from './components.js';

const S = () => services.session;
const M = () => services.matches;
let scorerCam = null; // this phone's own camera (optional)

async function ensureMatch() {
  if (!M().match) await M().loadActive();
  if (!M().match) { toast('Create a match first'); go(''); return false; }
  S().start().catch((e) => toast(e.message, 'bad'));
  return true;
}
const STATUS_TEXT = { online: 'Online – devices can join', connecting: 'Connecting…', reconnecting: 'Reconnecting…', offline: 'Offline – retrying', error: 'Error', idle: 'Not started' };
function statusHTML() {
  const h = S().host; const st = h ? h.status : 'idle';
  return `<div class="status-line">${statusDot(st)}<span>${esc(STATUS_TEXT[st] || st)}</span></div>${h && h.statusDetail && st !== 'online' ? `<div class="small mut">${esc(h.statusDetail)}</div>` : ''}
  ${S().demo ? `<div class="demo-banner"><b>DEMO MODE</b> – only tabs of this browser on this device can connect, and video is not sent between them. Remove <code>?demo=1</code> for real two-phone mode.</div>` : ''}`;
}
const CAM_STATUS = { empty: ['Empty', ''], 'waiting-video': ['Connected – waiting for video', 'warn'], live: ['Live video', 'ok'], lost: ['Disconnected', 'bad'] };

function attachVideo(video, stream) { if (video.srcObject !== stream) { video.srcObject = stream || null; if (stream) video.play().catch(() => { }); } }

// ------------------------------------------------------------------ 5. Camera pairing
export async function pairing(root) {
  if (!(await ensureMatch())) return;
  const m = M().match;
  root.innerHTML = `${topbar('Camera pairing', `${m.title} · code ${m.code}`, '')}
  <div class="wrap wide"><div class="score-layout">
    <div>
      <div class="card" id="st"></div>
      <div class="video"><video id="pv" playsinline muted autoplay></video><div class="empty" id="pvEmpty">📷<b>No camera feed yet</b><span class="small">Connect a camera phone, or use this phone's camera.</span></div><div class="ovl"><span class="pill live">PROGRAMME</span></div></div>
      <div class="card"><h3 style="margin-top:0">Cameras (max 3)</h3><div id="slots" class="stack"></div>
        <div class="row" style="margin-top:10px"><button id="localCam">📱 Use this phone's camera</button></div></div>
    </div>
    <div>
      <div class="card" style="text-align:center">
        <h3 style="margin-top:0">Pair a camera phone</h3>
        <div id="camQR"></div>
        <div class="codebig">${esc(m.code)}</div>
        <p class="small mut">On the camera phone: scan this QR, or open Cricket Live → Camera studio → enter the code.</p>
      </div>
      <div class="card" style="text-align:center">
        <h3 style="margin-top:0">Viewers</h3>
        <div id="viewQR"></div>
        <p class="small"><span id="vcount">0</span> watching · <button class="ghost" id="shareW" style="min-height:36px;padding:4px 12px">Share link</button></p>
      </div>
      <div class="row"><button id="promoB">🎬 Pre-match screen</button><button class="pri" id="scoreB">Scoring console ›</button></div>
    </div>
  </div></div>`;
  const pv = $('#pv');
  const camQ = qrCanvas(cameraUrl(m.code)), viewQ = qrCanvas(watchUrl(m.code));
  if (camQ) $('#camQR').appendChild(camQ); if (viewQ) $('#viewQR').appendChild(viewQ);
  const drawStatus = () => { $('#st').innerHTML = statusHTML(); };
  const drawSlots = () => {
    const reg = S().registry; if (!reg) return;
    $('#slots').innerHTML = reg.slots.map((s) => {
      const [txt, cls] = CAM_STATUS[s.status];
      return `<div class="row" style="flex-wrap:nowrap"><div style="flex:1"><b>${s.slot}. ${esc(s.label)}</b> ${reg.program === s.slot ? '<span class="pill live">ON AIR</span>' : ''}<div class="small ${cls ? cls + 'c' : 'mut'}" style="color:var(--${cls === 'ok' ? 'ok' : cls === 'bad' ? 'bad' : cls === 'warn' ? 'warn' : 'mut'})">${esc(txt)}${s.name && s.status !== 'empty' ? ' · ' + esc(s.name) : ''}</div></div>
        ${s.stream && reg.program !== s.slot ? `<button data-live="${s.slot}" style="flex:none">Set live</button>` : ''}
        ${s.peerId && s.peerId !== 'local' && s.status !== 'live' ? `<button data-recall="${s.slot}" style="flex:none">Reconnect</button>` : ''}
        ${s.status !== 'empty' ? `<button class="ghost" data-rm="${s.slot}" style="flex:none" aria-label="Remove camera">✕</button>` : ''}</div>`;
    }).join('');
    $$('[data-live]').forEach((b) => (b.onclick = () => reg.setProgram(+b.dataset.live)));
    $$('[data-recall]').forEach((b) => (b.onclick = () => { S().requestReconnect(+b.dataset.recall); toast('Asked the camera to reconnect. If it does not, reopen the camera page on that phone.'); }));
    $$('[data-rm]').forEach((b) => (b.onclick = () => { const s = reg.get(+b.dataset.rm); if (s.peerId === 'local' && scorerCam) { scorerCam.stop(); } S().removeCamera(+b.dataset.rm); }));
    const ps = reg.programStream(); attachVideo(pv, ps); $('#pvEmpty').classList.toggle('hide', !!ps);
  };
  drawStatus(); drawSlots();
  const offs = [S().on('status', drawStatus), S().on('cameras', drawSlots), S().on('program', drawSlots), S().on('viewers', (n) => { $('#vcount').textContent = n; })];
  // registry might be created after start() resolves
  const t = setInterval(() => { if (S().registry) { drawSlots(); clearInterval(t); } }, 300);
  $('#vcount').textContent = S().broadcast ? S().broadcast.viewers().length : 0;
  $('#localCam').onclick = async () => {
    try { scorerCam = scorerCam || new LocalCamera(); const s = await scorerCam.start({ facing: 'environment' }); if (!S().useLocalCamera(s)) toast('All camera slots are in use', 'bad'); }
    catch (e) { toast(e.message, 'bad'); }
  };
  $('#shareW').onclick = async () => { const r = await share({ title: m.title, text: `Watch ${m.title} live`, url: watchUrl(m.code) }); if (r === 'copied') toast('Link copied'); };
  $('#promoB').onclick = () => go('promo');
  $('#scoreB').onclick = () => go('score');
  return () => { offs.forEach((f) => f()); clearInterval(t); };
}

// ------------------------------------------------------------------ 7. Scoring console
export async function scoring(root) {
  if (!(await ensureMatch())) return;
  const m = M().match, eng = () => M().engine;
  wakeLock.wanted = true; wakeLock.on();
  root.innerHTML = `${topbar(m.title, `Code ${m.code}`, '')}
  <div class="wrap wide"><div class="score-layout">
    <div>
      <div class="video" id="vbox"><video id="pv" playsinline muted autoplay></video><div class="empty" id="pvEmpty">🎥<span class="small">No camera. <a href="#/pair">Pair a camera</a></span></div><div class="ovl" id="ovl"></div></div>
      <div class="camstrip" id="camstrip"></div>
      <div id="net" class="small mut" style="margin-top:6px"></div>
    </div>
    <div>
      <div id="board" style="margin-top:0"></div>
      <div id="panel"></div>
      <div class="card"><h3 style="margin-top:0">Commentary</h3><div id="comm"></div></div>
    </div>
  </div></div>`;
  const pv = $('#pv');

  const drawCams = () => {
    const reg = S().registry;
    const ps = reg && reg.programStream(); attachVideo(pv, ps); $('#pvEmpty').classList.toggle('hide', !!ps);
    $('#ovl').innerHTML = ps ? '<span class="pill live">LIVE</span>' : '';
    if (!reg) return;
    $('#camstrip').innerHTML = reg.slots.map((s) => `<button data-cam="${s.slot}" class="${reg.program === s.slot ? 'prog' : ''}" ${s.stream ? '' : 'disabled'}>${s.slot}. ${esc(s.label.replace(' camera', ''))}<i>${esc(CAM_STATUS[s.status][0])}</i></button>`).join('');
    $$('[data-cam]').forEach((b) => (b.onclick = () => reg.setProgram(+b.dataset.cam)));
    const n = S().broadcast ? S().broadcast.viewers().length : 0;
    const h = S().host;
    $('#net').innerHTML = `${statusDot(h ? h.status : 'idle')} ${esc(STATUS_TEXT[h ? h.status : 'idle'] || '')} · ${n} viewer${n === 1 ? '' : 's'}${S().demo ? ' · <b class="warnc">DEMO MODE</b>' : ''}`;
  };

  const rec = async (ev) => { try { await M().record(ev); } catch (e) { toast(e.message, 'bad'); } };
  const draw = () => {
    const sum = eng().summary();
    $('#board').innerHTML = boardHTML(sum);
    $('#comm').innerHTML = commentaryHTML(sum);
    const p = $('#panel');
    if (sum.status === 'not_started' || sum.status === 'innings_break') return openersForm(p, sum);
    if (sum.status === 'completed') {
      p.innerHTML = `<div class="result">🏆 ${esc(sum.result.text)}</div>
        <div class="row"><button class="ghost" id="undo">↶ Undo last ball</button><button class="pri" id="sumB">Summary & poster ›</button></div>`;
      $('#undo').onclick = () => M().undo().catch((e) => toast(e.message, 'bad'));
      $('#sumB').onclick = () => go('summary/' + m.id);
      return;
    }
    p.innerHTML = `<div class="pad" role="group" aria-label="Scoring keys">
        <button data-r="0">0</button><button data-r="1">1</button><button data-r="2">2</button><button data-r="3">3</button>
        <button data-r="4" class="k4">4</button><button data-r="6" class="k6">6</button><button class="kx" data-x="wd">Wide</button><button class="kx" data-x="nb">No Ball</button>
        <button class="kx" data-x="b">Bye</button><button class="kx" data-x="lb">Leg Bye</button><button class="kw" id="wk">Wicket</button><button class="ku" id="undo">↶ Undo</button>
      </div>
      <div class="console-tools">
        <button id="swap">⇄ Swap strike</button><button id="chb">🎯 Change bowler</button><button id="ret">🚑 Retire</button>
        <button id="cams">🎥 Cameras</button><button id="promoB">🎬 Promo</button><button class="danger" id="endI">End innings</button>
      </div>`;
    $$('[data-r]', p).forEach((b) => (b.onclick = () => rec({ type: 'ball', runs: +b.dataset.r })));
    $$('[data-x]', p).forEach((b) => (b.onclick = () => extraSheet(b.dataset.x, rec)));
    $('#wk').onclick = () => wicketSheet(eng(), rec);
    $('#undo').onclick = async () => { try { await M().undo(); toast('Undone'); } catch (e) { toast(e.message, 'bad'); } };
    $('#swap').onclick = () => rec({ type: 'swap_strike' });
    $('#chb').onclick = () => bowlerSheet(eng(), rec, true);
    $('#ret').onclick = () => retireSheet(eng(), rec);
    $('#cams').onclick = () => go('pair');
    $('#promoB').onclick = () => go('promo');
    $('#endI').onclick = async () => { if (await confirmSheet('End this innings now?', 'Use this for a declaration or when play cannot continue. You can undo it.', 'End innings')) rec({ type: 'end_innings', reason: 'declared' }); };
    // the engine tells us what it needs next
    if (sum.needBatter) batterSheet(eng(), rec);
    else if (sum.needBowler) bowlerSheet(eng(), rec, false);
  };
  const openersForm = (p, sum) => {
    const c = eng().config;
    const batting = sum.status === 'not_started' ? c.battingFirst : sum.innings[0].bowling;
    const bowling = batting === 'A' ? 'B' : 'A';
    const opts = (arr, sel) => arr.map((n) => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('');
    const bp = c.teams[batting].players, wp = c.teams[bowling].players;
    p.innerHTML = `<div class="card">
      ${sum.status === 'innings_break' ? `<div class="result">${esc(sum.innings[0].team)} ${sum.innings[0].runs}/${sum.innings[0].wickets} · Target ${sum.innings[0].runs + 1}</div>` : ''}
      <h2>${sum.status === 'innings_break' ? '2nd innings' : 'Start match'}: ${esc(c.teams[batting].name)} batting</h2>
      <label for="os">Striker</label><select id="os">${opts(bp, bp[0])}</select>
      <label for="on">Non-striker</label><select id="on">${opts(bp, bp[1])}</select>
      <label for="ob">Opening bowler (${esc(c.teams[bowling].name)})</label><select id="ob">${opts(wp, wp[wp.length - 1])}</select>
      <div class="row" style="margin-top:14px">${sum.status === 'innings_break' ? '<button class="ghost" id="undo">↶ Undo</button>' : ''}<button class="pri" id="startI">▶ Start innings</button></div>
    </div>`;
    $('#startI').onclick = () => rec({ type: 'start_innings', striker: $('#os').value, nonStriker: $('#on').value, bowler: $('#ob').value });
    if ($('#undo')) $('#undo').onclick = () => M().undo().catch((e) => toast(e.message, 'bad'));
  };

  draw(); drawCams();
  const offs = [M().on('change', () => { document.querySelectorAll('.sheet-bg').forEach((x) => x.remove()); draw(); }), S().on('cameras', drawCams), S().on('program', drawCams), S().on('status', drawCams), S().on('viewers', drawCams)];
  const t = setInterval(drawCams, 3000);
  return () => { offs.forEach((f) => f()); clearInterval(t); wakeLock.wanted = false; wakeLock.off(); document.querySelectorAll('.sheet-bg').forEach((x) => x.remove()); };
}

// ---- sheets
function choiceButtons(items) { return `<div class="choices">${items.map(([v, l, cls]) => `<button data-v="${esc(v)}" class="${cls || ''}">${esc(l)}</button>`).join('')}</div>`; }

function extraSheet(x, rec) {
  const titles = { wd: 'Wide', nb: 'No ball', b: 'Byes', lb: 'Leg byes' };
  sheet(titles[x], (el, close) => {
    if (x === 'wd') {
      el.innerHTML = `<p class="small mut">Extra runs taken on the wide (4 = it went to the boundary).</p>${choiceButtons([[0, 'Wide'], [1, 'Wide +1'], [2, 'Wide +2'], [3, 'Wide +3'], [4, 'Wide +4']])}<button class="danger" id="wkt" style="width:100%">Wicket on this wide (stumped / run out)…</button>`;
      $$('[data-v]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'ball', extra: 'wd', runs: +b.dataset.v }); }));
      $('#wkt', el).onclick = () => { close(); wicketSheet(services.matches.engine, rec, 'wd'); };
    } else if (x === 'nb') {
      let mode = 'bat';
      const draw = () => {
        el.innerHTML = `<label>Runs on the no-ball were</label><div class="seg"><button data-m="bat" class="${mode === 'bat' ? 'on' : ''}">Off the bat</button><button data-m="b" class="${mode === 'b' ? 'on' : ''}">Byes</button><button data-m="lb" class="${mode === 'lb' ? 'on' : ''}">Leg byes</button></div>
          ${choiceButtons((mode === 'bat' ? [0, 1, 2, 3, 4, 6] : [1, 2, 3, 4]).map((r) => [r, r === 0 ? 'No ball' : `NB + ${r}`]))}
          <button class="danger" id="wkt" style="width:100%">Run out on this no-ball…</button>`;
        $$('[data-m]', el).forEach((b) => (b.onclick = () => { mode = b.dataset.m; draw(); }));
        $$('[data-v]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'ball', extra: 'nb', runs: +b.dataset.v, ...(mode !== 'bat' ? { nbBye: mode } : {}) }); }));
        $('#wkt', el).onclick = () => { close(); wicketSheet(services.matches.engine, rec, 'nb'); };
      };
      draw();
    } else {
      el.innerHTML = `${choiceButtons([1, 2, 3, 4, 5].map((r) => [r, `${r} ${x === 'b' ? 'bye' : 'leg bye'}${r > 1 ? 's' : ''}`]))}<button class="danger" id="wkt" style="width:100%">Run out while running ${x === 'b' ? 'byes' : 'leg byes'}…</button>`;
      $$('[data-v]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'ball', extra: x, runs: +b.dataset.v }); }));
      $('#wkt', el).onclick = () => { close(); wicketSheet(services.matches.engine, rec, x); };
    }
  });
}

function wicketSheet(eng, rec, presetExtra = null) {
  const st = eng.state, inn = st.innings[st.current];
  const f = { extra: presetExtra, kind: null, batter: 'striker', runs: 0, fielder: '' };
  const fielders = st.config.teams[inn.bowling].players;
  sheet(st.freeHit ? 'Wicket (FREE HIT: only run out counts)' : 'Wicket', (el, close) => {
    const draw = () => {
      const type = f.extra || 'legal';
      const kinds = Object.entries(WICKET_KINDS).filter(([k, v]) => v.on.includes(type) && (!st.freeHit || ['run_out', 'obstructing'].includes(k)));
      if (!kinds.find(([k]) => k === f.kind)) f.kind = kinds[0] ? kinds[0][0] : null;
      const K = WICKET_KINDS[f.kind] || {};
      const needF = ['caught', 'stumped', 'run_out'].includes(f.kind);
      el.innerHTML = `
        <label>Delivery</label><div class="seg">${[[null, 'Legal'], ['wd', 'Wide'], ['nb', 'No ball'], ['b', 'Bye'], ['lb', 'Leg bye']].map(([v, l]) => `<button data-e="${v || ''}" class="${(f.extra || '') === (v || '') ? 'on' : ''}">${l}</button>`).join('')}</div>
        <label>How out</label><div class="choices">${kinds.map(([k, v]) => `<button data-k="${k}" class="${f.kind === k ? 'on' : ''}">${esc(v.label)}</button>`).join('')}</div>
        ${K.chooseBatter ? `<label>Who is out?</label><div class="seg"><button data-b="striker" class="${f.batter === 'striker' ? 'on' : ''}">${esc(inn.striker)} (striker)</button><button data-b="nonStriker" class="${f.batter === 'nonStriker' ? 'on' : ''}">${esc(inn.nonStriker)}</button></div>` : ''}
        ${K.runsAllowed || f.extra ? `<label>Runs completed before the wicket</label><div class="seg">${[0, 1, 2, 3].map((r) => `<button data-rr="${r}" class="${f.runs === r ? 'on' : ''}">${r}</button>`).join('')}</div>` : ''}
        ${needF ? `<label for="fl">Fielder${f.kind === 'stumped' ? ' (keeper)' : ''}</label><select id="fl"><option value="">—</option>${fielders.map((n) => `<option ${n === f.fielder ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
        <button class="danger" id="ok" style="width:100%;margin-top:14px;min-height:54px" ${f.kind ? '' : 'disabled'}>OUT – confirm</button>`;
      $$('[data-e]', el).forEach((b) => (b.onclick = () => { f.extra = b.dataset.e || null; if (f.extra === 'b' || f.extra === 'lb') f.runs = Math.max(1, f.runs); draw(); }));
      $$('[data-k]', el).forEach((b) => (b.onclick = () => { f.kind = b.dataset.k; if (!WICKET_KINDS[f.kind].chooseBatter) f.batter = 'striker'; draw(); }));
      $$('[data-b]', el).forEach((b) => (b.onclick = () => { f.batter = b.dataset.b; draw(); }));
      $$('[data-rr]', el).forEach((b) => (b.onclick = () => { f.runs = +b.dataset.rr; draw(); }));
      if ($('#fl', el)) $('#fl', el).onchange = (e) => { f.fielder = e.target.value; };
      $('#ok', el).onclick = () => { close(); rec({ type: 'ball', runs: f.runs, ...(f.extra ? { extra: f.extra } : {}), wicket: { kind: f.kind, batter: f.batter, ...(f.fielder ? { fielder: f.fielder } : {}) } }); };
    };
    draw();
  });
}

function batterSheet(eng, rec) {
  if (document.querySelector('.sheet-bg')) return;
  const avail = eng.availableBatters();
  sheet('New batter', (el, close) => {
    el.innerHTML = `<p class="small mut">Listed in batting order.</p>${choiceButtons(avail.map((n) => [n, n]))}<button class="ghost" id="u" style="width:100%">↶ Undo the wicket</button>`;
    $$('[data-v]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'new_batter', name: b.dataset.v }); }));
    $('#u', el).onclick = () => { close(); services.matches.undo().catch((e) => toast(e.message, 'bad')); };
  });
}
function bowlerSheet(eng, rec, midOver) {
  if (!midOver && document.querySelector('.sheet-bg')) return;
  const inn = eng.state.innings[eng.state.current];
  const avail = eng.availableBowlers();
  sheet(midOver ? 'Change bowler (mid-over)' : 'Next over – choose bowler', (el, close) => {
    el.innerHTML = `${choiceButtons(avail.map((n) => { const b = inn.bowlers[n]; return [n, b ? `${n} (${Math.floor(b.balls / 6)}.${b.balls % 6}-${b.runs}-${b.wickets})` : n]; }))}
      ${inn.lastOverBowler ? `<p class="small mut">${esc(inn.lastOverBowler)} bowled the last over and can't bowl this one.</p>` : ''}
      ${midOver ? '' : '<button class="ghost" id="u" style="width:100%">↶ Undo last ball</button>'}`;
    $$('[data-v]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'new_bowler', name: b.dataset.v }); }));
    if ($('#u', el)) $('#u', el).onclick = () => { close(); services.matches.undo().catch((e) => toast(e.message, 'bad')); };
  });
}
function retireSheet(eng, rec) {
  const inn = eng.state.innings[eng.state.current];
  sheet('Retire a batter', (el, close) => {
    el.innerHTML = `${[['striker', inn.striker], ['nonStriker', inn.nonStriker]].map(([k, n]) => `<div class="row" style="margin:8px 0"><b>${esc(n)}</b><button data-k="${k}" data-o="0">Retired hurt</button><button class="danger" data-k="${k}" data-o="1">Retired out</button></div>`).join('')}
      <p class="small mut">Retired hurt is not a wicket – the batter can come back later.</p>`;
    $$('[data-k]', el).forEach((b) => (b.onclick = () => { close(); rec({ type: 'retire', batter: b.dataset.k, out: b.dataset.o === '1' }); }));
  });
}

// ------------------------------------------------------------------ Pre-match promotional screen
export async function promo(root) {
  if (!(await ensureMatch())) return;
  const m = M().match, c = m.config;
  const tossTeam = c.teams[c.toss.winner].name;
  root.innerHTML = `${topbar('Pre-match', 'Show this on a screen before the match', '..')}
  <div class="wrap" style="text-align:center">
    <div class="hero" style="padding:28px 16px">
      ${logoHTML(72)}
      <div class="mut" style="margin-top:10px;letter-spacing:2px">CRICKET LIVE STUDIO PRESENTS</div>
      <h1 style="font-size:34px;margin:10px 0">${esc(c.teams.A.name)} <span class="mut" style="font-size:22px">vs</span> ${esc(c.teams.B.name)}</h1>
      <div style="font-size:18px">${esc(m.title)}${m.venue ? ' · ' + esc(m.venue) : ''}</div>
      <div class="mut" style="margin-top:6px">${c.overs} overs a side · ${esc(tossTeam)} won the toss and chose to ${c.toss.decision}</div>
      <div style="margin:18px auto 6px" id="q"></div>
      <div><b>Scan to watch LIVE</b> · code <span style="color:var(--acc);font-weight:900;letter-spacing:3px">${esc(m.code)}</span></div>
      <div style="margin-top:14px">${poweredByHTML()}</div>
    </div>
    <div class="row" style="margin-top:12px"><button id="fs">⛶ Full screen</button><button class="pri" id="sc">Start scoring ›</button></div>
  </div>`;
  const q = qrCanvas(watchUrl(m.code), 7); if (q) $('#q').appendChild(q);
  $('#fs').onclick = () => { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen || (() => { })).call(el); };
  $('#sc').onclick = () => go('score');
}
