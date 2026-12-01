// Motion Arena – Virtual Gym workout runner: sets → reps → rest → next exercise, live coach, scoring, muscle map.
// Plugs into tv.js like any game: returns { update, draw, key, over, scores, finish, drawSummary }.
import { W, H, S, clamp, txt, ptxt, rrect, bg, sfx, say, drawDemo, drawAvatar } from '../engine.js';
import { LIB, MUSCLES } from './library.js';
import { RepCounter, Coach } from './counter.js';
import { GP, saveGP, kcalOf, saveSession, levelOf, hist, LEVEL_NAMES } from './plan.js';
import { drawBody, drawLegend, bestView, HONEST, MODES } from './bodymap.js';

const PANEL = { x: 16, y: 84, w: 790, h: 444 }, RP = { x: 822, y: 84, w: 442, h: 444 };
const KQ = { good: ['GOOD REP', '#7dff9a'], ok: ['REP ✓ (form tip)', '#ffe066'], partial: ['HALF REP ✗', '#ffb347'], bad: ['NOT COUNTED ✗', '#ff6b6b'], unsafe: ['UNSAFE ⚠', '#ff3b3b'], fast: ['TOO FAST ✗', '#ff6b6b'] };
const PHASE = { rest: ['Start position', 'शुरुआती पोज़'], down: ['Eccentric ⬇', 'नीचे / खिंचाव'], bottom: ['Full range ✓', 'पूरी रेंज'], up: ['Concentric ⬆', 'वापस ऊपर'] };
const short = (e) => e.name.split(' / ')[0];

export function gymRunner(ctx, plan, opt = {}) {
  const ps = ctx.players, n = ps.length, steps = plan.steps, lv = plan.lv;
  const G = { scores: ps.map(() => 0), over: false, noBest: true };
  const coach = ps.map(() => new Coach(say));
  const rec = ps.map(() => ({ day: plan.day.id === 'single' ? null : plan.day.id, name: plan.day.name, secs: 0, kcal: 0, pts: 0, ex: {}, challenge: !!steps[0].challenge }));
  let idx = -1, phase = 'intro', pt = 0, introT = 0, total = 0, clock = 0, cnt = [], flash = ps.map(() => null), lastSet = null, mode = 0, viewFlip = false, pulse = ps.map(() => 0), result = null;
  const cur = () => steps[idx];
  const ex = () => LIB[cur().ex];
  function begin(i) {
    idx = i; pt = 0;
    if (idx >= steps.length) return finish();
    const s = cur(), e = ex(), first = !steps[idx - 1] || steps[idx - 1].ex !== s.ex || s.round;
    cnt = ps.map(() => new RepCounter(e, lv));
    phase = 'intro'; introT = first ? (e.view === 'side' || e.floor ? 8 : 5) : 3;
    if (s.phase !== 'main' && !first) introT = 1;
    const what = s.unit === 'reps' ? `${s.target} reps` : s.challenge ? (e.type === 'hold' ? 'hold as long as you can' : '60 seconds, as many as you can') : `${s.target} seconds`;
    say(`${short(e)}${s.sets > 1 ? `, ${s.round ? 'round' : 'set'} ${s.set} of ${s.sets}` : ''}. ${what}`);
  }
  function startWork() { phase = 'work'; pt = 0; sfx('go'); }
  function endSet(skipped) {
    const s = cur(), e = ex();
    lastSet = ps.map((p, i) => {
      const sm = cnt[i].summary(); sm.secs = pt;
      const r = rec[i];
      // a set skipped before doing anything is not recorded (so it can't lower next time's targets)
      if (!(skipped && !sm.att && sm.hold < 1) && e.type !== 'time') (r.ex[s.ex] = r.ex[s.ex] || { target: s.challenge ? 0 : s.target, sets: [] }).sets.push(sm);
      r.pts += sm.pts; r.kcal += kcalOf(e.met, pt); G.scores[i] = Math.round(r.pts);
      return sm;
    });
    if (s.rest > 0 && idx < steps.length - 1) { phase = 'rest'; pt = 0; sfx('good'); say(`Set complete. Rest ${s.rest} seconds`); }
    else begin(idx + 1);
  }
  function finish() {
    if (G.over) return;
    G.over = true; phase = 'done'; sfx('win'); say('Workout complete. Well done!');
    ps.forEach((p, i) => { rec[i].secs = total; rec[i].kcal += kcalOf(1.5, Math.max(0, total - activeT)); });
    const xp0 = hist().xp;
    const did = Object.values(rec[0].ex).some(x => x.sets.some(q => q.att || q.hold >= 1));
    const saved = did ? saveSession(rec[0], lv) : { notes: ['Nothing was recorded – no history saved'] };
    result = { saved, xp0, lvl: levelOf(hist().xp) };
    G.summary = ['done'];
  }
  G.finish = () => { if (phase === 'work' && pt > 3) endSet(); finish(); };
  G.key = (a) => {
    if (a === 'right' || a === 'ok') { if (G.over) return false; sfx('select'); if (phase === 'intro') startWork(); else if (phase === 'work') endSet(true); else begin(idx + 1); return true; }
    if (a === 'up') { mode = (mode + 1) % MODES.length; return true; }
    if (a === 'down') { viewFlip = !viewFlip; return true; }
    if (a === 'left') { GP.fem = !GP.fem; saveGP(); return true; }
    return false;
  };
  let activeT = 0;
  begin(0);
  G.update = (dt) => {
    if (G.over) return;
    total += dt; clock += dt; pt += dt;
    coach.forEach(c => c.tick(dt)); pulse = pulse.map(v => Math.max(0, v - dt * 2.5));
    const s = cur(), e = ex();
    if (phase === 'intro') { const left = introT - pt; if (left < 3 && Math.ceil(left) !== Math.ceil(left + dt)) sfx('tick'); if (pt >= introT) startWork(); return; }
    if (phase === 'rest') {
      const left = s.rest - pt; if (left < 3.5 && Math.ceil(left) !== Math.ceil(left + dt)) sfx('tick');
      if (Math.abs(left - 6) < dt) { const nx = steps[idx + 1]; if (nx) say(nx.ex === s.ex ? `Get ready. Set ${nx.set}` : `Next: ${short(LIB[nx.ex])}`); }
      if (pt >= s.rest) begin(idx + 1);
      return;
    }
    activeT += dt;
    let allDone = true;
    ps.forEach((p, i) => {
      const c = cnt[i];
      if (!p.present) { allDone = false; return; }
      c.update(p, dt);
      const reps = coach[i].feed(c.events, c.reps);
      for (const r of reps) {
        flash[i] = { ...r, t: clock };
        if (r.q === 'good' || r.q === 'ok') { sfx('rep'); pulse[i] = 1; if (n === 1 && (!coach[i].cur || coach[i].cur.pri < 2 || r.q === 'good')) say(String(r.n)); ctx.fx.text(`+${r.pts}`, PANEL.x + p.f.nose.x * PANEL.w / W, PANEL.y + p.f.nose.y * PANEL.h / H - 40, r.q === 'good' ? '#7dff9a' : '#ffe066', 34); }
        else sfx('bad');
      }
      G.scores[i] = Math.round(rec[i].pts + c.st.pts);
      const st = c.st;
      const reached = s.unit === 'reps' ? st.reps >= s.target : e.type === 'hold' && !s.challenge ? st.hold >= s.target : false;
      if (reached && !c.doneT) { c.doneT = clock; sfx('good'); coach[i].push({ pri: 3, en: 'Set complete! 💪', hi: 'सेट पूरा!', kind: 'good' }); }
      if (!c.doneT) allDone = false;
    });
    let fin = false;
    if (e.type === 'time') fin = pt >= s.target;
    else if (s.unit === 'secs' && !s.challenge) fin = pt >= s.target;
    else if (s.challenge && e.type === 'hold') fin = pt > 8 && cnt.every(c => !c.holding && c.st.hold > 2) || pt > 300;
    else if (s.challenge) fin = pt >= s.target;
    else fin = (allDone && clock - Math.max(...cnt.map(c => c.doneT || 0)) > 1.2) || pt > (s.unit === 'reps' ? s.target * (e.per || 0.9) * 4 + 30 : s.target * 2.5 + 20);
    if (e.type === 'time' || s.unit === 'secs') { const left = (s.challenge && e.type === 'hold' ? 1e9 : s.target) - pt; if (left < 3.5 && Math.ceil(left) !== Math.ceil(left + dt)) sfx('tick'); }
    if (fin) endSet();
  };

  // ---------------- drawing ----------------
  G.draw = (g) => {
    if (G.over) { bg(g, '#0b1a2a', '#141032'); return; }
    const s = cur(), e = ex(), dayCol = plan.day.color || '#22e3ff', warm = s.phase !== 'main';
    bg(g, '#0a0d1c', '#141a33');
    // top: title + progress strip
    const x0 = 140, x1 = W - 200, ws = (x1 - x0) / steps.length;
    steps.forEach((q, k) => { g.fillStyle = k < idx ? (q.phase === 'main' ? dayCol : '#7ab') : k === idx ? '#fff' : 'rgba(255,255,255,0.14)'; g.fillRect(x0 + k * ws + 0.5, 16, Math.max(1, ws - 1), 8); });
    const sub = warm ? (s.phase === 'warm' ? 'Warm-up • वार्म-अप' : 'Cool-down • कूल-डाउन') : `${s.round ? 'Round' : 'Set'} ${s.set}/${s.sets}`;
    txt(g, `${e.icon} ${e.name}`, x0, 50, 28, '#fff', 'left');
    ptxt(g, `${plan.day.name}  •  ${sub}  •  ${LEVEL_NAMES[lv - 1][0]}`, x0, 76, 17, dayCol, 'left', '700');
    if (phase === 'rest') return drawRest(g, s);
    drawLive(g, s, e);
    drawMap(g, e);
    drawBottom(g, s, e);
    if (phase === 'intro') drawIntro(g, s, e);
  };
  function panel(g, P, title, col = 'rgba(255,255,255,0.05)') {
    g.fillStyle = col; rrect(g, P.x, P.y, P.w, P.h, 18); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 2; g.stroke();
    if (title) ptxt(g, title, P.x + 14, P.y + 18, 14, '#8fa3c8', 'left', '800');
  }
  function drawLive(g, s, e) {
    const P = PANEL;
    panel(g, P, '● LIVE POSE TRACKING', 'rgba(10,20,40,0.75)');
    g.save(); rrect(g, P.x, P.y, P.w, P.h, 18); g.clip();
    // floor grid
    g.strokeStyle = 'rgba(80,140,255,0.08)'; g.lineWidth = 1; g.beginPath();
    for (let i = 1; i < 12; i++) { g.moveTo(P.x + i * P.w / 12, P.y); g.lineTo(P.x + i * P.w / 12, P.y + P.h); }
    for (let i = 1; i < 7; i++) { g.moveTo(P.x, P.y + i * P.h / 7); g.lineTo(P.x + P.w, P.y + i * P.h / 7); }
    g.stroke();
    const k = P.w / W, map = (q) => ({ x: P.x + q.x * k, y: P.y + q.y * P.h / H });
    ps.forEach((p, i) => { if (p.present) drawAvatar(g, p, { map, scale: k, alpha: 0.95, label: n > 1 }); });
    // rep flash
    ps.forEach((p, i) => {
      const f = flash[i]; if (!f || clock - f.t > 1.1 || !p.present) return;
      const [lbl, col] = KQ[f.q] || KQ.bad, a = 1 - (clock - f.t) / 1.1, q = map(p.f.nose);
      g.globalAlpha = a; txt(g, lbl, q.x, Math.max(P.y + 40, q.y - 70 - (1 - a) * 30), 30, col); g.globalAlpha = 1;
    });
    // how-to demo (small, top-right corner of the live panel)
    g.fillStyle = 'rgba(0,0,0,0.35)'; rrect(g, P.x + P.w - 150, P.y + 10, 140, 150, 14); g.fill();
    drawDemo(g, e.demo, clock, P.x + P.w - 80, P.y + 22, e.wide ? 90 : 120, '#cfe3ff', 5, e.per || 1);
    ptxt(g, 'HOW TO', P.x + P.w - 80, P.y + 150, 12, '#8fa3c8', 'center', '800');
    g.restore();
    // ROM meter (left edge of panel) for player 1
    const c = cnt[0];
    if (c && e.type === 'reps' && phase === 'work') {
      const mx = P.x + 18, my = P.y + 50, mh = P.h - 110, v = clamp(c.prog, 0, 1.15);
      g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, mx, my, 16, mh, 8); g.fill();
      const col = v >= 0.93 ? '#7dff9a' : v >= 0.5 ? '#ffe066' : '#22e3ff';
      g.fillStyle = col; rrect(g, mx, my + mh * (1 - Math.min(1, v)), 16, mh * Math.min(1, v), 8); g.fill();
      g.fillStyle = '#fff'; g.fillRect(mx - 6, my + mh * 0.07, 28, 3);
      ptxt(g, 'RANGE', mx + 8, my + mh + 16, 11, '#8fa3c8', 'center', '800');
    }
    // coach message (bottom of live panel)
    ps.forEach((p, i) => {
      const m = coach[i].cur; let msg = m, kind = m && m.kind;
      if (!m && phase === 'work') msg = { en: e.cue, hi: e.cueHi }, kind = 'cue';
      if (!msg) return;
      const bw = n > 1 ? P.w / 2 - 16 : P.w - 24, bx = n > 1 ? P.x + 8 + i * (P.w / 2) : P.x + 12, by = P.y + P.h - 78;
      const bgc = { unsafe: 'rgba(200,20,20,0.9)', warn: 'rgba(170,70,0,0.88)', tip: 'rgba(120,95,0,0.88)', good: 'rgba(20,120,60,0.88)', cue: 'rgba(0,0,0,0.55)' }[kind] || 'rgba(0,0,0,0.6)';
      g.fillStyle = bgc; rrect(g, bx, by, bw, 66, 14); g.fill();
      const big = kind !== 'cue';
      ptxt(g, (kind === 'unsafe' ? '⚠ ' : kind === 'good' ? '✓ ' : kind === 'cue' ? '🗣 ' : '🧑‍🏫 ') + msg.en, bx + 14, by + 22, big ? (n > 1 ? 18 : 23) : 17, '#fff', 'left', '800');
      ptxt(g, msg.hi || '', bx + 14, by + 48, big ? (n > 1 ? 16 : 19) : 15, '#ffe9a8', 'left', '700');
    });
  }
  function drawMap(g, e) {
    const P = RP; panel(g, P, 'MUSCLES INVOLVED • मांसपेशियाँ', 'rgba(20,10,20,0.55)');
    const c = cnt[0], act = e.type === 'hold' ? (c && c.holding ? 0.9 + 0.1 * Math.sin(clock * 6) : 0.35) : e.type === 'time' ? 0.5 + 0.2 * Math.sin(clock * 3) : clamp(c ? c.prog : 0, 0, 1);
    const v0 = bestView(e), view = viewFlip ? (v0 === 'front' ? 'back' : 'front') : v0;
    drawBody(g, P.x + 150, P.y + 34, 380, { view, ex: e.id, act: phase === 'work' ? act : 0.55, pulse: pulse[0], mode: MODES[mode][0], fem: GP.fem, t: clock, hiQ: S.hiQ });
    ptxt(g, view === 'front' ? 'FRONT' : 'BACK', P.x + 150, P.y + 424, 12, '#8fa3c8', 'center', '800');
    // legend + names
    drawLegend(g, P.x + 268, P.y + 50, ptxt, 14);
    let y = P.y + 160;
    for (const [r, ids] of [['p', e.mus.p], ['s', e.mus.s]]) for (const id of ids.slice(0, 3)) {
      if (!MUSCLES[id] || y > P.y + 330) continue;
      ptxt(g, (r === 'p' ? '🔴 ' : '🟠 ') + MUSCLES[id].name.split(' (')[0], P.x + 268, y, 15, '#fff', 'left', '700'); y += 24;
    }
    ptxt(g, `▲ ${MODES[mode][1]} • ▼ front/back`, P.x + 268, P.y + 370, 12, '#8fa3c8', 'left', '700');
    ptxt(g, 'Estimated muscle engagement', P.x + 268, P.y + 394, 12, '#c9a8a8', 'left', '700');
    ptxt(g, '(not measured by camera)', P.x + 268, P.y + 412, 11, '#9a8080', 'left', '600');
  }
  function drawBottom(g, s, e) {
    const y = 540, h = 170;
    g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, 16, y, W - 32, h, 18); g.fill();
    // per player: reps ring + form
    ps.forEach((p, i) => {
      const c = cnt[i], st = c.st, sm = c.summary(), x = 30 + i * 330;
      const isHold = e.type === 'hold', isTime = e.type === 'time';
      let k, big, small;
      if (isTime) { k = pt / s.target; big = `${Math.max(0, Math.ceil(s.target - pt))}`; small = 'seconds'; }
      else if (isHold) { k = s.challenge ? Math.min(1, st.hold / 60) : st.hold / s.target; big = s.challenge ? `${Math.floor(st.hold)}` : `${Math.max(0, Math.ceil(s.target - st.hold))}`; small = c.holding ? 'HOLD ✓ रुको' : 'get in pose'; }
      else { k = s.unit === 'reps' ? st.reps / s.target : pt / s.target; big = `${st.reps}`; small = s.unit === 'reps' ? `/ ${s.target} reps` : 'reps'; }
      const cx = x + 72, cy = y + h / 2, R = 58;
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.stroke();
      g.strokeStyle = c.doneT ? '#7dff9a' : isHold && !c.holding ? '#ff9a6b' : p.color; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(k, 0, 1)); g.stroke(); g.lineCap = 'butt';
      txt(g, c.doneT ? '✔' : big, cx, cy - 8, 46, '#fff');
      ptxt(g, small, cx, cy + 26, 13, '#dfe8ff', 'center', '700');
      const tx = x + 148;
      if (n > 1 || true) ptxt(g, p.name.slice(0, 12), tx, y + 24, 16, p.color, 'left', '800');
      if (!isTime) {
        ptxt(g, `FORM ${sm.att || sm.hold ? Math.round(sm.form * 100) + '%' : '–'}`, tx, y + 52, 20, sm.form >= 0.8 ? '#7dff9a' : sm.form >= 0.5 ? '#ffe066' : sm.att ? '#ff8a6b' : '#aab', 'left', '800');
        if (!isHold) ptxt(g, `✓ ${st.good}  ~ ${st.ok}  ½ ${st.partial}  ✗ ${st.bad + st.unsafe + st.fast}`, tx, y + 80, 15, '#cfd6ff', 'left', '700');
        ptxt(g, `⭐ ${G.scores[i]} pts`, tx, y + 106, 16, '#ffe066', 'left', '800');
        if (st.combo > 2) ptxt(g, `🔥 combo ×${st.combo}`, tx, y + 132, 15, '#ffb347', 'left', '800');
      }
      if (!p.present) ptxt(g, 'Come in view', tx, y + 150, 15, '#ffb3b3', 'left', '800');
    });
    // shared tiles: phase, timer, workout progress
    const bx = 30 + n * 330;
    const c = cnt[0], tr = c && c.tr[c.sides.find(k => c.tr[k].st !== 'rest') || c.sides[0]];
    let ph = e.type === 'hold' ? (c.holding ? ['Holding ✓', 'रुके रहो'] : ['Get into position', 'पोज़ में आओ']) : e.type === 'time' ? ['Follow along', 'साथ में करो'] : PHASE[tr ? tr.st : 'rest'];
    if (c && c.gateMsg) ph = ['Get into position', 'पोज़िशन में आओ'];
    if (flash[0] && clock - flash[0].t < 0.6 && (flash[0].q === 'good' || flash[0].q === 'ok')) ph = ['Rep completed ✓', 'रेप पूरा'];
    tile(g, bx, y + 14, 210, 66, 'PHASE', ph[0], ph[1]);
    const tleft = e.type === 'time' || (s.unit === 'secs' && !(s.challenge && e.type === 'hold')) ? `${Math.max(0, Math.ceil(s.target - pt))} s left` : fmt(pt);
    tile(g, bx, y + 90, 210, 66, 'SET TIMER', tleft, `Total ${fmt(total)}`);
    const mainSteps = steps.filter(q => q.phase === 'main'), di = mainSteps.indexOf(s), exList = [...new Set(mainSteps.map(q => q.ex))], ei = exList.indexOf(s.ex);
    const px = bx + 226, pw = W - 46 - px;
    tile(g, px, y + 14, pw, 66, 'WORKOUT PROGRESS', s.phase === 'main' ? `Exercise ${ei + 1}/${exList.length} • ${s.round ? 'Round' : 'Set'} ${s.set}/${s.sets}` : s.phase === 'warm' ? 'Warm-up' : 'Cool-down', '');
    g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, px + 14, y + 62, pw - 28, 8, 4); g.fill();
    g.fillStyle = plan.day.color || '#22e3ff'; rrect(g, px + 14, y + 62, (pw - 28) * clamp((idx + 1) / steps.length, 0, 1), 8, 4); g.fill();
    const nx = steps.slice(idx + 1).find(q => q.ex !== s.ex || q.set !== s.set);
    tile(g, px, y + 90, pw, 66, 'NEXT ▸', nx ? `${LIB[nx.ex].icon} ${short(LIB[nx.ex])} ${nx.unit === 'reps' ? '×' + nx.target : nx.target + 's'}` : '🏁 Finish', e.setup && e.view === 'side' ? '📱 side view' : '');
  }
  function tile(g, x, y, w, h, label, val, sub) {
    g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, x, y, w, h, 12); g.fill();
    ptxt(g, label, x + 12, y + 14, 11, '#8fa3c8', 'left', '800');
    ptxt(g, val, x + 12, y + 37, val.length > 26 ? 15 : 18, '#fff', 'left', '800');
    if (sub) ptxt(g, sub, x + 12, y + 56, 13, '#ffe9a8', 'left', '600');
  }
  function drawIntro(g, s, e) {
    const left = Math.max(0, introT - pt);
    g.fillStyle = 'rgba(5,8,20,0.82)'; rrect(g, 120, 150, 640, 330, 24); g.fill();
    txt(g, `Get ready: ${short(e)}`, 440, 196, 34, '#fff');
    ptxt(g, e.hi, 440, 232, 22, '#ffe066', 'center', '700');
    const what = s.unit === 'reps' ? `${s.target} reps` : s.challenge ? (e.type === 'hold' ? 'Hold as long as you can' : '60 s – max reps') : `${s.target} seconds`;
    txt(g, what + (s.sets > 1 ? `  •  ${s.round ? 'Round' : 'Set'} ${s.set}/${s.sets}` : ''), 440, 272, 26, plan.day.color || '#22e3ff');
    (e.steps || []).slice(0, 3).forEach((l, i) => ptxt(g, `${i + 1}. ${l}`, 160, 312 + i * 26, 17, '#dfe8ff', 'left', '600'));
    if (e.setup) ptxt(g, '📱 ' + e.setup, 440, 400, 17, '#7dff9a', 'center', '700');
    txt(g, `${Math.ceil(left)}`, 440, 446, 40, '#ffe066');
    ptxt(g, 'OK / → = start now', 740, 466, 13, '#8fa3c8', 'right', '700');
  }
  function drawRest(g, s) {
    const left = Math.max(0, s.rest - pt), nx = steps[idx + 1], e2 = nx && LIB[nx.ex];
    panel(g, { x: 16, y: 96, w: 600, h: 600 }, '');
    txt(g, s.round && nx && nx.round !== s.round ? 'ROUND BREAK • थोड़ा आराम' : 'REST • आराम', 316, 140, 40, '#fff');
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 18; g.beginPath(); g.arc(316, 300, 105, 0, 7); g.stroke();
    g.strokeStyle = plan.day.color || '#22e3ff'; g.lineCap = 'round'; g.beginPath(); g.arc(316, 300, 105, -Math.PI / 2, -Math.PI / 2 + 6.283 * (left / s.rest)); g.stroke(); g.lineCap = 'butt';
    txt(g, `${Math.ceil(left)}`, 316, 296, 84, '#fff');
    ptxt(g, '💧 Sip water, breathe deep • पानी पी लो, गहरी साँस', 316, 440, 19, '#cfe', 'center', '700');
    // last set result
    if (lastSet) lastSet.forEach((sm, i) => {
      const y = 490 + i * 90, e = ex();
      g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, 40, y, 552, 80, 14); g.fill();
      ptxt(g, `${ps[i].name} – last set`, 56, y + 18, 15, ps[i].color, 'left', '800');
      const main = e.type === 'hold' ? `Held ${Math.round(sm.hold)} s` : e.type === 'time' ? 'Done ✓' : `${sm.reps} reps counted  (✓${sm.good} ~${sm.ok} ½${sm.partial} ✗${sm.bad})`;
      ptxt(g, main, 56, y + 44, 19, '#fff', 'left', '800');
      if (e.type !== 'time') ptxt(g, `Form ${Math.round(sm.form * 100)}%  •  +${sm.pts} pts${sm.rom ? `  •  Range ${Math.round(Math.min(1, sm.rom) * 100)}%` : ''}${sm.cons ? `  •  Steady ${Math.round(sm.cons * 100)}%` : ''}`, 56, y + 66, 15, '#ffe9a8', 'left', '700');
    });
    // next up + its muscles
    if (e2) {
      panel(g, { x: 632, y: 96, w: 632, h: 600 }, 'NEXT UP • अगला');
      txt(g, `${e2.icon} ${short(e2)}`, 948, 140, 32, '#fff');
      ptxt(g, `${e2.hi}  •  ${nx.unit === 'reps' ? nx.target + ' reps' : nx.target + ' s'}${nx.sets > 1 ? `  •  ${nx.round ? 'Round' : 'Set'} ${nx.set}/${nx.sets}` : ''}`, 948, 176, 19, '#ffe066', 'center', '700');
      drawDemo(g, e2.demo, clock, 760, 220, e2.wide ? 200 : 300, '#cfe3ff', 7, e2.per || 1);
      drawBody(g, 1110, 205, 330, { view: bestView(e2), ex: e2.id, act: 0.6 + 0.2 * Math.sin(clock * 2), mode: MODES[mode][0], fem: GP.fem, t: clock, hiQ: S.hiQ });
      if (e2.setup) ptxt(g, '📱 ' + e2.setup, 948, 560, 17, '#7dff9a', 'center', '700');
      (e2.steps || []).slice(0, 2).forEach((l, i) => ptxt(g, `${i + 1}. ${l}`, 660, 600 + i * 26, 16, '#dfe8ff', 'left', '600'));
      ptxt(g, 'Skip ▸ = start now', 1250, 676, 13, '#8fa3c8', 'right', '700');
    }
  }
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  // ---------------- end-of-workout report ----------------
  G.drawSummary = (g) => {
    bg(g, '#0b1a2a', '#141032');
    const R = rec[0], sv = result && result.saved;
    txt(g, plan.single ? `${plan.day.icon} ${plan.day.name}` : `🏆 ${plan.day.name} COMPLETE • शाबाश!`, W / 2, 44, 36, '#fff');
    // player totals
    ps.forEach((p, i) => {
      const r = rec[i], all = Object.values(r.ex).flatMap(x => x.sets), reps = all.reduce((a, s) => a + s.reps, 0), att = all.reduce((a, s) => a + s.att, 0), good = all.reduce((a, s) => a + s.good, 0);
      const forms = all.filter(s => s.att || s.hold), form = forms.length ? forms.reduce((a, s) => a + s.form, 0) / forms.length : 0;
      const x = n > 1 ? 40 + i * 610 : 40, w = n > 1 ? 590 : 1200;
      g.fillStyle = 'rgba(255,255,255,0.06)'; rrect(g, x, 76, w, 84, 16); g.fill();
      ptxt(g, p.name, x + 16, 96, 16, p.color, 'left', '800');
      const items = [['⭐ Points', Math.round(r.pts)], ['✓ Reps', `${reps}${att ? ' / ' + att : ''}`], ['🎯 Form', `${Math.round(form * 100)}%`], ['🔥 kcal', Math.round(r.kcal)], ['⏱ Time', fmt(total)]];
      const cw = (w - 32) / items.length;
      items.forEach(([l, v], k) => { ptxt(g, l, x + 16 + k * cw, 118, 14, '#8fa3c8', 'left', '800'); ptxt(g, String(v), x + 16 + k * cw, 142, 24, '#fff', 'left', '800'); });
    });
    // per exercise table (player 1)
    let y = 186;
    ptxt(g, 'EXERCISE', 56, y, 13, '#8fa3c8', 'left', '800'); ptxt(g, 'SETS (counted reps / held s)', 380, y, 13, '#8fa3c8', 'left', '800'); ptxt(g, 'FORM', 820, y, 13, '#8fa3c8', 'left', '800'); ptxt(g, 'HALF / NOT COUNTED', 920, y, 13, '#8fa3c8', 'left', '800');
    y += 24;
    const rows = Object.entries(R.ex).filter(([id]) => LIB[id].group !== 'warmup' || plan.day.style === 'flow');
    for (const [id, x] of rows.slice(0, 7)) {
      const e = LIB[id], form = x.sets.reduce((a, s) => a + s.form, 0) / x.sets.length;
      ptxt(g, `${e.icon} ${short(e)}`, 56, y, 18, '#fff', 'left', '700');
      ptxt(g, x.sets.map(s => e.type === 'hold' ? Math.round(s.hold) + 's' : s.reps).join('  •  ') + (x.target ? `   (target ${x.target})` : ''), 380, y, 17, '#dfe8ff', 'left', '700');
      ptxt(g, `${Math.round(form * 100)}%`, 820, y, 18, form >= 0.8 ? '#7dff9a' : form >= 0.5 ? '#ffe066' : '#ff8a6b', 'left', '800');
      if (e.type === 'reps') ptxt(g, `½ ${x.sets.reduce((a, s) => a + s.partial, 0)}   ✗ ${x.sets.reduce((a, s) => a + s.bad, 0)}`, 920, y, 17, '#ffb3a0', 'left', '700');
      y += 30;
    }
    if (rows.length > 7) ptxt(g, `+ ${rows.length - 7} more`, 56, y, 15, '#aab', 'left', '700');
    // XP + notes (right of the Play again / Menu buttons area)
    if (result) {
      const L = result.lvl;
      ptxt(g, `LEVEL ${L.lv}  •  +${Math.round(R.pts)} XP`, 40, 632, 18, '#ffe066', 'left', '800');
      g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, 40, 650, 260, 12, 6); g.fill();
      g.fillStyle = '#ffe066'; rrect(g, 40, 650, 260 * L.cur / L.need, 12, 6); g.fill();
      ptxt(g, `${L.cur} / ${L.need} XP to next level`, 40, 680, 13, '#aab', 'left', '600');
      (sv.notes || []).slice(0, 4).forEach((t, i) => ptxt(g, t.length > 46 ? t.slice(0, 45) + '…' : t, 1240, 616 + i * 24, 15, '#e6e9ff', 'right', '700'));
      if (n > 1) ptxt(g, `History saved for ${ps[0].name}`, 40, 704, 12, '#889', 'left', '600');
    }
  };
  return G;
}
