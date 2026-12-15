// Screens: Home, Create Match, Team Selection, Match Setup, Join Match, Match History.
import { services, go, topbar, fillAds } from '../app.js';
import { CONFIG } from '../config.js';
import { $, $$, esc, toast } from '../util.js';
import { logoHTML } from '../managers/branding.js';
import { confirmSheet } from './components.js';

const MAX_SQUAD = 16;
function blankDraft() {
  const squad = () => Array.from({ length: 11 }, () => ({ name: '', xi: true }));
  return { title: '', venue: '', teams: { A: { name: '', short: '', squad: squad() }, B: { name: '', short: '', squad: squad() } }, overs: 10, toss: { winner: 'A', decision: 'bat' }, rules: { freeHit: true, wideRuns: 1, noBallRuns: 1, maxOversPerBowler: 0 } };
}
async function draft() { return (await services.matches.loadDraft()) || blankDraft(); }
const saveDraft = (d) => services.matches.saveDraft(d);
const teamName = (d, k) => d.teams[k].name || (k === 'A' ? 'Team A' : 'Team B');
const xiOf = (t) => t.squad.map((p, i) => ({ ...p, name: p.name.trim() || `Player ${i + 1}` })).filter((p) => p.xi).map((p) => p.name);

// ------------------------------------------------------------------ 1. Home
export async function home(root) {
  const active = await services.storage.get('active');
  const m = active ? await services.storage.get('match.' + active) : null;
  const resumable = m && services.matches; // shown as "Continue scoring"
  root.innerHTML = `${topbar('Cricket Live', 'PLAY › SPORTS › CRICKET LIVE', null)}
  <div class="wrap">
    <div class="hero">
      <div class="row" style="flex-wrap:nowrap;gap:12px">${logoHTML(52)}<div><h1>Cricket <em>Live</em> Studio</h1><div class="mut">Score ball by ball. Stream phone cameras. Share the match.</div></div></div>
    </div>
    <div class="tiles">
      <a class="tile big" href="#/create"><i>🏏</i><b>Create match</b><span>This phone becomes the scorer</span></a>
      ${resumable ? `<a class="tile big" href="#/score" id="resume"><i>▶️</i><b>Continue: ${esc(m.title)}</b><span>Code ${esc(m.code)} · back to the scoring console</span></a>` : ''}
      <a class="tile" href="#/join"><i>🔗</i><b>Join match</b><span>Camera phone or viewer</span></a>
      <a class="tile" href="#/join" data-role="camera"><i>🎥</i><b>Camera studio</b><span>Use this phone as a camera</span></a>
      <a class="tile" href="#/join" data-role="viewer"><i>📺</i><b>Live broadcast</b><span>Watch a match by code</span></a>
      <a class="tile" href="#/history"><i>📜</i><b>Match history</b><span>Results &amp; scorecards</span></a>
    </div>
    <div data-ad-slot="home-banner"></div>
    <div class="card small mut">
      <b style="color:var(--fg)">How two-phone mode works</b><br>
      1. Phone 2 (scorer): <b>Create match</b> → a 6-digit code and QR appear.<br>
      2. Phone 1 (camera): <b>Camera studio</b> → scan the QR or type the code → allow the camera.<br>
      3. The video reaches the scorer over WebRTC. Viewers join with the same code.<br>
      Pairing needs internet once (${CONFIG.signaling.mode === 'local' ? '<b class="warnc">demo mode is on: only tabs of this browser connect</b>' : 'PeerJS signaling server'}). Both phones on the same Wi-Fi gives the best video.
    </div>
    <p class="small mut" style="text-align:center"><a href="../index.html">← Back to Motion Arena</a></p>
  </div>`;
  $$('[data-role]', root).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); sessionStorage.setItem('cl.role', a.dataset.role); go('join'); }));
  fillAds(root);
}

// ------------------------------------------------------------------ 2. Create match
export async function createMatch(root) {
  const d = await draft();
  root.innerHTML = `${topbar('Create match', 'Step 1 of 3 · Teams', '')}
  <div class="wrap">
    <div class="card stack">
      <label for="tA">Team A name</label><input id="tA" maxlength="24" placeholder="e.g. Shivaji Nagar XI" value="${esc(d.teams.A.name)}">
      <label for="sA">Team A short name</label><input id="sA" maxlength="4" placeholder="SNX" value="${esc(d.teams.A.short)}">
      <label for="tB">Team B name</label><input id="tB" maxlength="24" placeholder="e.g. Kothrud Kings" value="${esc(d.teams.B.name)}">
      <label for="sB">Team B short name</label><input id="sB" maxlength="4" placeholder="KK" value="${esc(d.teams.B.short)}">
      <label for="title">Match title (optional)</label><input id="title" maxlength="40" placeholder="Sunday Cup – Final" value="${esc(d.title)}">
      <label for="venue">Venue (optional)</label><input id="venue" maxlength="40" placeholder="Ground name" value="${esc(d.venue)}">
    </div>
    <div class="row"><button class="ghost" id="reset">Clear</button><button class="pri" id="next">Next: players ›</button></div>
  </div>`;
  const read = () => {
    d.teams.A.name = $('#tA').value.trim(); d.teams.A.short = $('#sA').value.trim().toUpperCase();
    d.teams.B.name = $('#tB').value.trim(); d.teams.B.short = $('#sB').value.trim().toUpperCase();
    d.title = $('#title').value.trim(); d.venue = $('#venue').value.trim();
  };
  $$('input', root).forEach((i) => i.addEventListener('change', () => { read(); saveDraft(d); }));
  $('#reset').onclick = async () => { await services.matches.clearDraft(); createMatch(root); };
  $('#next').onclick = async () => {
    read();
    if (!d.teams.A.name || !d.teams.B.name) return toast('Enter both team names', 'bad');
    if (d.teams.A.name.toLowerCase() === d.teams.B.name.toLowerCase()) return toast('Team names must be different', 'bad');
    await saveDraft(d); go('teams');
  };
}

// ------------------------------------------------------------------ 3. Team selection (squad, playing XI, batting order)
export async function teamSelection(root) {
  const d = await draft();
  let tab = sessionStorage.getItem('cl.tab') || 'A';
  const draw = () => {
    const t = d.teams[tab];
    const xi = t.squad.filter((p) => p.xi).length;
    root.innerHTML = `${topbar('Team selection', 'Step 2 of 3 · Players & playing XI', 'create')}
    <div class="wrap">
      <div class="seg" role="tablist">${['A', 'B'].map((k) => `<button class="${k === tab ? 'on' : ''}" data-tab="${k}">${esc(teamName(d, k))}</button>`).join('')}</div>
      <div class="card">
        <div class="row" style="justify-content:space-between"><b style="flex:none">Squad · tick the playing XI</b><span class="pill ${xi >= 2 ? 'ok' : 'bad'}" style="flex:none">XI: ${xi}</span></div>
        <p class="small mut" style="margin:6px 0 10px">Order = batting order (use ↑ to move a player up). Empty names become “Player n”.</p>
        <div class="plist">${t.squad.map((p, i) => `<div class="prow"><span class="num">${i + 1}</span><input type="checkbox" data-xi="${i}" ${p.xi ? 'checked' : ''} aria-label="In playing XI"><input type="text" data-name="${i}" maxlength="20" placeholder="Player ${i + 1}" value="${esc(p.name)}"><button class="ghost" data-up="${i}" aria-label="Move up" ${i ? '' : 'disabled'} style="min-height:42px;padding:6px 12px">↑</button></div>`).join('')}</div>
        <div class="row" style="margin-top:10px"><button class="ghost" id="add" ${t.squad.length >= MAX_SQUAD ? 'disabled' : ''}>+ Add player</button><button class="ghost" id="del" ${t.squad.length <= 2 ? 'disabled' : ''}>− Remove last</button></div>
      </div>
      <div class="row"><button class="pri" id="next">Next: match setup ›</button></div>
    </div>`;
    $$('[data-tab]', root).forEach((b) => (b.onclick = () => { tab = b.dataset.tab; sessionStorage.setItem('cl.tab', tab); draw(); }));
    $$('[data-name]', root).forEach((i) => i.addEventListener('input', () => { t.squad[+i.dataset.name].name = i.value; saveDraft(d); }));
    $$('[data-xi]', root).forEach((i) => i.addEventListener('change', () => { t.squad[+i.dataset.xi].xi = i.checked; saveDraft(d); draw(); }));
    $$('[data-up]', root).forEach((b) => (b.onclick = () => { const i = +b.dataset.up; [t.squad[i - 1], t.squad[i]] = [t.squad[i], t.squad[i - 1]]; saveDraft(d); draw(); }));
    $('#add').onclick = () => { t.squad.push({ name: '', xi: false }); saveDraft(d); draw(); };
    $('#del').onclick = () => { t.squad.pop(); saveDraft(d); draw(); };
    $('#next').onclick = () => {
      for (const k of ['A', 'B']) {
        const names = xiOf(d.teams[k]);
        if (names.length < 2) return toast(`${teamName(d, k)}: pick at least 2 players`, 'bad');
        const dup = names.find((n, i) => names.findIndex((x) => x.toLowerCase() === n.toLowerCase()) !== i);
        if (dup) return toast(`${teamName(d, k)}: “${dup}” appears twice`, 'bad');
      }
      const a = xiOf(d.teams.A).length, b = xiOf(d.teams.B).length;
      if (a !== b) return toast(`Both teams need the same number in the XI (${a} vs ${b})`, 'bad');
      go('setup');
    };
  };
  draw();
}

// ------------------------------------------------------------------ 4. Match setup (overs, toss, rules) → create
export async function matchSetup(root) {
  const d = await draft();
  const per = xiOf(d.teams.A).length;
  const segBtns = (name, opts, val) => opts.map(([v, l]) => `<button data-${name}="${v}" class="${String(v) === String(val) ? 'on' : ''}">${esc(l)}</button>`).join('');
  const draw = () => {
    root.innerHTML = `${topbar('Match setup', 'Step 3 of 3 · Overs, toss & rules', 'teams')}
    <div class="wrap">
      <div class="card">
        <label>Overs per innings</label>
        <div class="seg">${segBtns('ov', [[2, '2'], [5, '5'], [6, '6'], [10, '10'], [20, '20']], d.overs)}</div>
        <label for="ovc">Custom overs</label><input id="ovc" type="number" inputmode="numeric" min="1" max="50" value="${d.overs}">
        <p class="small mut">${per} players per side → innings ends at ${per - 1} wickets.</p>
      </div>
      <div class="card">
        <label>Toss won by</label>
        <div class="seg">${segBtns('tw', [['A', teamName(d, 'A')], ['B', teamName(d, 'B')]], d.toss.winner)}</div>
        <label>Elected to</label>
        <div class="seg">${segBtns('td', [['bat', '🏏 Bat'], ['bowl', '🎯 Bowl']], d.toss.decision)}</div>
        <p class="small" id="bf"></p>
      </div>
      <div class="card">
        <label>Rules</label>
        <div class="prow"><input type="checkbox" id="fh" ${d.rules.freeHit ? 'checked' : ''}><label for="fh" style="margin:0;color:var(--fg)">Free hit after a no-ball</label></div>
        <label for="mx">Max overs per bowler (0 = no limit)</label><input id="mx" type="number" inputmode="numeric" min="0" max="20" value="${d.rules.maxOversPerBowler || 0}">
        <label for="wr">Runs for a wide / no-ball</label><select id="wr"><option value="1">1 (standard)</option><option value="2" ${d.rules.wideRuns === 2 ? 'selected' : ''}>2 (some local leagues)</option></select>
      </div>
      <button class="pri" id="create" style="width:100%;min-height:56px;font-size:18px">Create match ✓</button>
    </div>`;
    const bat = d.toss.decision === 'bat' ? d.toss.winner : (d.toss.winner === 'A' ? 'B' : 'A');
    $('#bf').innerHTML = `<b>${esc(teamName(d, bat))}</b> will bat first.`;
    $$('[data-ov]', root).forEach((b) => (b.onclick = () => { d.overs = +b.dataset.ov; saveDraft(d); draw(); }));
    $$('[data-tw]', root).forEach((b) => (b.onclick = () => { d.toss.winner = b.dataset.tw; saveDraft(d); draw(); }));
    $$('[data-td]', root).forEach((b) => (b.onclick = () => { d.toss.decision = b.dataset.td; saveDraft(d); draw(); }));
    $('#ovc').onchange = (e) => { d.overs = Math.max(1, Math.min(50, +e.target.value || 1)); saveDraft(d); draw(); };
    $('#fh').onchange = (e) => { d.rules.freeHit = e.target.checked; saveDraft(d); };
    $('#mx').onchange = (e) => { d.rules.maxOversPerBowler = Math.max(0, +e.target.value || 0); saveDraft(d); };
    $('#wr').onchange = (e) => { d.rules.wideRuns = d.rules.noBallRuns = +e.target.value; saveDraft(d); };
    $('#create').onclick = async () => {
      try {
        const cfg = {
          title: d.title, venue: d.venue, overs: d.overs, toss: d.toss, rules: d.rules, playersPerSide: per,
          teams: { A: { name: teamName(d, 'A'), short: d.teams.A.short, players: xiOf(d.teams.A) }, B: { name: teamName(d, 'B'), short: d.teams.B.short, players: xiOf(d.teams.B) } },
        };
        services.session.stop();
        await services.matches.create(cfg);
        await services.matches.clearDraft();
        go('pair');
      } catch (e) { toast(e.message, 'bad'); }
    };
  };
  draw();
}

// ------------------------------------------------------------------ Join match (camera or viewer)
export async function joinMatch(root, codeArg) {
  let role = sessionStorage.getItem('cl.role') || 'camera';
  const draw = () => {
    root.innerHTML = `${topbar('Join match', 'Enter the 6-digit match code', '')}
    <div class="wrap">
      <div class="card">
        <label>Join as</label>
        <div class="seg"><button data-r="camera" class="${role === 'camera' ? 'on' : ''}">🎥 Camera phone</button><button data-r="viewer" class="${role === 'viewer' ? 'on' : ''}">📺 Viewer</button></div>
        <label for="code">Match code</label>
        <input id="code" inputmode="numeric" maxlength="6" placeholder="123456" value="${esc(codeArg || '')}" style="font-size:28px;letter-spacing:8px;text-align:center">
        ${role === 'camera' ? `<label>Camera position</label><div class="seg">${CONFIG.cameras.slots.map((l, i) => `<button data-s="${i + 1}" class="${i === 0 ? 'on' : ''}">${esc(l.replace(' camera', ''))}</button>`).join('')}</div>` : ''}
        <button class="pri" id="go" style="width:100%;margin-top:14px;min-height:54px">${role === 'camera' ? 'Open camera & connect' : 'Watch live'}</button>
        <p class="small mut">Tip: scanning the QR code on the scorer phone opens this automatically.</p>
      </div>
    </div>`;
    let slot = 1;
    $$('[data-r]', root).forEach((b) => (b.onclick = () => { role = b.dataset.r; sessionStorage.setItem('cl.role', role); draw(); }));
    $$('[data-s]', root).forEach((b) => (b.onclick = () => { slot = +b.dataset.s; $$('[data-s]', root).forEach((x) => x.classList.toggle('on', x === b)); }));
    $('#go').onclick = () => {
      const c = $('#code').value.replace(/\D/g, '');
      if (c.length !== 6) return toast('The match code has 6 digits', 'bad');
      go(role === 'camera' ? `camera/${c}/${slot}` : `watch/${c}`);
    };
  };
  draw();
}

// ------------------------------------------------------------------ Match history
export async function history(root) {
  const list = await services.matches.list();
  root.innerHTML = `${topbar('Match history', `${list.length} match${list.length === 1 ? '' : 'es'} on this phone`, '')}
  <div class="wrap">
    ${list.map((m) => {
      const s = m.summary, i = s ? s.innings : [];
      return `<div class="card">
        <div class="row" style="justify-content:space-between"><b style="flex:1">${esc(m.title)}</b><span class="pill ${s && s.status === 'completed' ? 'ok' : 'warn'}" style="flex:none">${s ? esc(s.status.replace('_', ' ')) : '?'}</span></div>
        <div class="small mut">${new Date(m.createdAt).toLocaleString()} · code ${esc(m.code)}</div>
        <div style="margin:6px 0">${i.map((x) => `${esc(x.team)} <b>${x.runs}/${x.wickets}</b> (${x.overs})`).join(' · ') || '<span class="mut">Not started</span>'}</div>
        ${s && s.result ? `<div class="small warnc"><b>${esc(s.result.text)}</b></div>` : ''}
        <div class="row" style="margin-top:8px"><button data-open="${m.id}">Scorecard</button><button data-resume="${m.id}" ${s && s.status === 'completed' ? 'class="ghost"' : 'class="pri"'}>${s && s.status === 'completed' ? 'Open console' : 'Resume'}</button><button class="danger" data-del="${m.id}" style="flex:0 0 auto">🗑</button></div>
      </div>`;
    }).join('') || '<div class="card mut">No matches yet. Create one from the home screen.</div>'}
  </div>`;
  $$('[data-open]', root).forEach((b) => (b.onclick = () => go('summary/' + b.dataset.open)));
  $$('[data-resume]', root).forEach((b) => (b.onclick = async () => { services.session.stop(); await services.matches.load(b.dataset.resume); go('score'); }));
  $$('[data-del]', root).forEach((b) => (b.onclick = async () => { if (!(await confirmSheet('Delete this match?', 'The scorecard and ball-by-ball log are removed from this phone.', 'Delete'))) return; if (services.matches.match && services.matches.match.id === b.dataset.del) services.session.stop(); await services.matches.remove(b.dataset.del); history(root); }));
}
