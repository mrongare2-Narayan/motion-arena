// Akhada menu screens (all on the TV / phone canvas, usable with remote, touch and hand-hover):
//   akgate  adult gate        akhada  daily screen (today's plan)     aksec  one section's moves
//   akmove  move details      akcheck evening check-in                akstats progress + charts      akset settings
import { W, H, S, txt, ptxt, rrect } from '../engine.js';
import { MOVES, SECTIONS, LEVELS, movesIn, frameSet, hasView, targetOf } from './moves.js';
import { solve, poseAt, drawGuru, EQUIP } from './guru.js';
import { AK, saveAK, weekNo, setWeek, level, levelInfo, buildToday, planSecs, dayOf, WEEK, checkinToday, saveCheckin, PAIN_NAMES, GYM_GROUPS, SLEEP, weekLoad, rolesOf, logBody, lastBody, streak, setsFor, repsFor, today } from './plan.js';
import { akhadaSession } from './session.js';
import { MARKER_COLORS } from './marker.js';
import { bgAkhada, woodPanel, stars, starsOf, SAFFRON, CREAM, GOOD, BAD } from './theme.js';
import { drawBody } from '../gym/bodymap.js';
import { MUSCLES } from '../gym/library.js';

export const AK_STATES = ['akgate', 'akhada', 'aksec', 'akmove', 'akcheck', 'akstats', 'akset'];
const st = { gateOK: false, q: null, sec: 'uttar', mv: 'club_circle', view: 'front', t: 0, ci: null, after: null, day: null, kg: null, waist: null, from: 'aksec' };
const fmtMin = (s) => `${Math.round(s / 60)} मिनट`;

export function akhadaScreens(A) {
  const { g, ui } = A;
  const seg = (id, x, y, w, h, label, on, color = SAFFRON, size = 18) => ui.btn(id, x, y, w, h, { label, size, r: 12, solid: on ? color : 'rgba(255,255,255,0.1)', color });
  const back = (to = 'home') => { if (ui.btn('akback', 20, 30, 150, 56, { icon: '◀', label: 'Back', size: 22, r: 14 })) A.go(to); };
  const header = (title, sub) => { txt(g, title, W / 2, 52, 40, CREAM); if (sub) ptxt(g, sub, W / 2, 88, 18, SAFFRON, 'center', '700'); };
  const def = (plan, name, hi) => ({
    id: 'akhada_' + (plan.day ? plan.day.id : 'x'), sec: 'akhada', name, hi, icon: '🔥', solo: true,
    how: 'Ustad guides every exercise: pick up → space check → calibrate → demo → follow me → reps. Big red STOP is always on screen.',
    howHi: 'उस्ताद हर कसरत सिखाएगा। तेज़ दर्द हो तो लाल STOP दबाओ।', setup: 'Phone at waist height, 2.5 m away • फ़ोन कमर की ऊँचाई पर, ढाई मीटर दूर',
    make: (c) => akhadaSession(c, plan),
  });
  const startToday = () => {
    const plan = buildToday(st.day || dayOf().id);
    if (!plan.items.length) return;
    A.startGame(def(plan, `Akhada: ${plan.day.title}`, plan.day.thi));
  };
  const startSingle = (id) => {
    const mv = MOVES[id], lv = level(), w = weekNo();
    const warm = ['warm_shoulder', 'warm_wrist', 'warm_arms'].filter(k => MOVES[k] && mv.eq !== 'none').map(k => ({ mv: MOVES[k], sets: 1, target: MOVES[k].secs[0], rest: 0, warm: true }));
    const item = { mv, sets: mv.mode === 'timer' ? 1 : setsFor(w), target: repsFor(mv, lv), rest: mv.eq === 'none' ? 40 : 60, dir: AK.dir[id] || 1 };
    const plan = { day: { id: 'single', title: mv.name, thi: mv.hi }, items: [...warm, item], notes: [], w, lv };
    A.startGame(def(plan, mv.name, mv.hi));
  };
  const lockOf = (mv) => {
    const w = weekNo(), lv = level();
    if (mv.eq === 'mudgar' && w <= 2) return 'हफ़्ता 1–2 में मुगदर नहीं – पहले क्लब';
    if ((mv.minWeek || 1) > w) return `हफ़्ता ${mv.minWeek} से`;
    if ((mv.lvl || 1) > lv) return `${LEVELS[(mv.lvl || 1) - 1].hi} लेवल पर खुलेगा`;
    return null;
  };

  // ---------------- adult gate ----------------
  function gate() {
    bgAkhada(g); back('home');
    if (!st.q) { const a = 6 + Math.floor(Math.random() * 7), b = 6 + Math.floor(Math.random() * 6), ans = a * b; const opts = [ans, ans + (Math.random() < 0.5 ? 6 : -4), ans + 11].sort(() => Math.random() - 0.5); st.q = { a, b, ans, opts }; }
    woodPanel(g, 160, 110, W - 320, 560, { title: 'सिर्फ़ बड़ों के लिए • ADULTS ONLY (18+)' });
    txt(g, '🔞 अखाड़ा सिर्फ़ बड़ों के लिए', W / 2, 180, 42, CREAM);
    ptxt(g, 'गदा, मुगदर, क्लब और समतोला भारी लकड़ी के सामान हैं।', W / 2, 232, 22, '#ffe2b0', 'center', '700');
    ptxt(g, 'बच्चे इन्हें न उठाएँ, न घुमाएँ। कसरत के समय बच्चे और जानवर दूर रहें।', W / 2, 266, 22, '#ffe2b0', 'center', '700');
    ptxt(g, 'Heavy wooden equipment. Children must never lift or swing it.', W / 2, 300, 17, '#d9b48a', 'center', '600');
    txt(g, `आगे जाने के लिए: ${st.q.a} × ${st.q.b} = ?`, W / 2, 370, 34, '#fff');
    st.q.opts.forEach((o, i) => {
      if (ui.btn('gq' + i, W / 2 - 330 + i * 230, 410, 200, 90, { label: String(o), size: 40, r: 18, color: SAFFRON })) {
        if (o === st.q.ans) { st.gateOK = true; st.q = null; A.go('akhada'); }
        else { st.q = null; A.go('home'); }
      }
    });
    ptxt(g, 'सही जवाब = मैं 18+ हूँ और सारी सुरक्षा बातें मानूँगा', W / 2, 540, 18, '#ffcf99', 'center', '700');
    ptxt(g, 'छाती में दर्द, चक्कर, या कोई चोट/बीमारी हो तो पहले डॉक्टर से पूछें। ये ऐप डॉक्टर या कोच की जगह नहीं है।', W / 2, 600, 16, '#d9b48a', 'center', '600');
  }

  // ---------------- daily screen ----------------
  function home() {
    if (!st.gateOK) return A.go('akgate');
    if (!AK.start) { AK.start = today(); saveAK(); }
    bgAkhada(g); back('home');
    const info = levelInfo(), ci = checkinToday();
    header('🔥 अखाड़ा • AKHADA', `हफ़्ता ${info.w}  •  लेवल ${info.lv}: ${info.L.name} (${info.L.hi})  •  🔥 ${streak()} दिन लगातार`);
    // day picker
    const sel = st.day || dayOf().id;
    WEEK.slice(1).concat(WEEK[0]).forEach((d, i) => { if (seg('akd' + d.id, 40 + i * 116, 112, 110, 44, (d.id === dayOf().id ? '• ' : '') + d.hi.slice(0, 4), sel === d.id, SAFFRON, 17)) st.day = d.id; });
    const plan = buildToday(sel);
    // today's card
    woodPanel(g, 30, 166, 800, 470, { title: sel === dayOf().id ? 'आज का अखाड़ा • TODAY' : `${plan.day.hi} का अखाड़ा` });
    txt(g, `${plan.day.icon} ${plan.day.thi}`, 56, 214, 32, CREAM, 'left');
    if (plan.items.length) {
      const eqs = [...new Set(plan.items.filter(x => !x.warm).map(x => x.mv.eq))].filter(e => e && e !== 'none');
      ptxt(g, `सामान: ${eqs.length ? eqs.map(e => (EQUIP[e] || {}).hi).join(', ') : 'बिना सामान'}  •  लगभग ${fmtMin(planSecs(plan))}`, 56, 250, 18, SAFFRON, 'left', '800');
      const main = plan.items.filter(x => !x.warm);
      main.slice(0, 7).forEach((x, i) => {
        const y = 290 + i * 40;
        ptxt(g, `${x.mv.icon || '•'} ${x.mv.hi}`, 56, y, 21, '#fff', 'left', '800');
        const unit = x.mv.kind === 'hold' || x.mv.mode === 'timer' ? `${x.target >= 60 ? Math.round(x.target / 60) + ' मिनट' : x.target + ' सेकंड'}` : `${x.target} बार`;
        ptxt(g, `${x.sets} × ${unit}${x.light ? '  (हल्का)' : ''}${x.mv.mode === 'timer' ? '  ⏱' : '  📷'}`, 520, y, 19, '#ffe2b0', 'left', '700');
      });
      if (main.length > 7) ptxt(g, `+ ${main.length - 7} और`, 56, 290 + 7 * 40, 16, '#d9b48a', 'left', '700');
      ptxt(g, 'वार्म-अप पहले, कूल-डाउन आख़िर में  •  📷 = कैमरा गिनेगा  ⏱ = गाइडेड टाइमर', 56, 590, 15, '#d9b48a', 'left', '600');
      (plan.notes || []).slice(0, 2).forEach((n, i) => ptxt(g, '💡 ' + (n.length > 70 ? n.slice(0, 69) + '…' : n), 56, 560 - (plan.notes.length - 1 - i) * 24 - 2, 15, '#9dffb0', 'left', '700'));
    } else (plan.notes || []).forEach((n, i) => ptxt(g, n, 56, 300 + i * 34, 22, '#ffe2b0', 'left', '700'));
    // start
    if (plan.items.length) {
      const needCi = !ci && sel === dayOf().id;
      if (ui.btn('akstart', 30, 646, 800, 66, { label: needCi ? '▶ शुरू करो (पहले 3 सवाल)' : '▶ शुरू करो • START', size: 30, r: 18, solid: '#c4531a', color: SAFFRON })) {
        if (needCi) { st.after = 'start'; A.go('akcheck'); } else startToday();
      }
    }
    // right column
    const rx = 846, rw = 410;
    if (ui.btn('akci', rx, 166, rw, 72, { icon: ci ? '✅' : '📝', label: ci ? 'आज का हाल दर्ज' : 'आज का हाल बताओ', sub: ci ? `नींद: ${(SLEEP.find(s => s[0] === ci.sleep) || [])[1] || ''}` : 'नींद, दर्द, सुबह जिम', size: 20, iconSize: 34, color: GOOD })) { st.after = null; A.go('akcheck'); }
    woodPanel(g, rx, 246, rw, 250, { title: 'इस हफ़्ते की मांसपेशियाँ', fill: 'rgba(30,10,4,0.7)' });
    const roles = rolesOf(weekLoad());
    drawBody(g, rx + 110, 270, 220, { view: 'front', roles, mode: 'muscle', act: 0.6, t: ui.t, hiQ: S.hiQ });
    drawBody(g, rx + 300, 270, 220, { view: 'back', roles, mode: 'muscle', act: 0.6, t: ui.t, hiQ: S.hiQ });
    ptxt(g, '🔴 ज़्यादा  🟠 मध्यम  🟡 हल्का', rx + rw / 2, 486, 13, '#ffcf99', 'center', '700');
    if (ui.btn('aklib', rx, 504, rw, 64, { icon: '📚', label: 'पूरी लाइब्रेरी', sub: '9 अखाड़े • सारे मूव', size: 20, iconSize: 32 })) A.go('aksec');
    if (ui.btn('akst', rx, 576, rw / 2 - 4, 64, { icon: '📈', label: 'प्रगति', size: 20, iconSize: 30 })) A.go('akstats');
    if (ui.btn('akse', rx + rw / 2 + 4, 576, rw / 2 - 4, 64, { icon: '⚙️', label: 'सेटिंग', size: 20, iconSize: 30 })) A.go('akset');
    ptxt(g, info.why, rx + rw / 2, 660, 14, '#ffd9a8', 'center', '700');
    ptxt(g, 'रविवार आराम • शनिवार सिर्फ़ पैदल', rx + rw / 2, 684, 14, '#d9b48a', 'center', '600');
  }

  // ---------------- sections + move list ----------------
  function sec() {
    bgAkhada(g); back('akhada');
    header('📚 अखाड़ा लाइब्रेरी', 'सेक्शन चुनो, फिर मूव');
    SECTIONS.forEach((s, i) => { if (ui.btn('aks_' + s.id, 24 + (i % 9) * 137, 112, 131, 74, { label: s.icon + ' ' + s.hi.split(' (')[0], size: 15, r: 14, solid: st.sec === s.id ? s.color : 'rgba(255,255,255,0.08)', color: s.color })) st.sec = s.id; });
    const S0 = SECTIONS.find(s => s.id === st.sec);
    ptxt(g, `${S0.name} – ${S0.desc}`, 30, 208, 17, SAFFRON, 'left', '800');
    const list = movesIn(st.sec);
    const cols = 4, tw = 300, th = 92;
    list.slice(0, 20).forEach((mv, i) => {
      const x = 24 + (i % cols) * (tw + 10), y = 226 + Math.floor(i / cols) * (th + 8), lock = lockOf(mv);
      if (ui.btn('akm_' + mv.id, x, y, tw, th, { icon: lock ? '🔒' : mv.icon || '•', label: mv.hi.length > 20 ? mv.hi.slice(0, 19) + '…' : mv.hi, sub: (mv.mode === 'timer' ? '⏱ टाइमर' : '📷 कैमरा') + (mv.verified === false ? ' • coach से पूछें' : '') + (lock ? ' • ' + lock : ''), size: 17, iconSize: 32, color: S0.color })) { st.mv = mv.id; st.view = mv.view; st.from = 'aksec'; A.go('akmove'); }
    });
    if (!list.length) ptxt(g, 'इस सेक्शन में अभी कोई मूव नहीं', W / 2, 400, 22, '#ffe2b0', 'center', '700');
    if (st.sec === 'dakshin') ptxt(g, 'स्रोत: Om Shiva Yoga (Karlakattai page), Wikipedia "Indian club" – पारंपरिक नाम नहीं गढ़े गए। बाक़ी के लिए अपने कोच से पूछें।', W / 2, 700, 14, '#ffd9a8', 'center', '700');
  }

  // ---------------- one move: animation + everything about it ----------------
  function move() {
    const mv = MOVES[st.mv]; if (!mv) return A.go('aksec');
    bgAkhada(g); back(st.from);
    header(`${mv.icon || ''} ${mv.hi}`, `${mv.name}  •  ${(EQUIP[mv.eq] || EQUIP.none).hi} ${mv.eq === 'mudgar' ? (mv.pair ? '(जोड़ी, 4.5 kg हर एक)' : '(एक, 4.5 kg)') : (EQUIP[mv.eq] || {}).kg || ''}`);
    // animation
    woodPanel(g, 24, 110, 470, 520, { title: st.view === 'side' ? 'साइड से' : 'सामने से' });
    const view = hasView(mv, st.view) ? st.view : hasView(mv, 'front') ? 'front' : 'side';
    const fr = frameSet(mv, view), J = solve(poseAt(fr, ui.t, 0.7, view).pose, view);
    drawGuru(g, J, 259, 590, 105, { equip: mv.eq });
    if (hasView(mv, 'front') && hasView(mv, 'side') && ui.btn('akv', 330, 120, 150, 40, { label: '⇄ ' + (st.view === 'side' ? 'सामने' : 'साइड'), size: 16, r: 12 })) st.view = st.view === 'side' ? 'front' : 'side';
    // info
    const x = 510; let y = 124;
    woodPanel(g, x, 110, 746, 520, {});
    const row = (label, val, col = '#fff') => { if (!val) return; ptxt(g, label, x + 20, y, 14, '#ffcf99', 'left', '800'); const lines = wrapN(val, 64); lines.slice(0, 2).forEach((l, i) => ptxt(g, l, x + 150, y + i * 22, 17, col, 'left', '700')); y += 22 * Math.min(2, lines.length) + 8; };
    row('मांसपेशियाँ', mv.mus ? [...mv.mus.p, ...mv.mus.s].map(k => (MUSCLES[k] || { hi: k }).hi).join(', ') : '');
    row('कैमरा', mv.standHi);
    row('मोड', mv.mode === 'timer' ? `⏱ गाइडेड टाइमर – ${mv.whyTimer || 'कैमरा इसे भरोसे से नहीं परख सकता'}` : '📷 कैमरा हर रेप गिनेगा, आधा रेप नहीं गिना जाएगा');
    (mv.steps || []).slice(0, 4).forEach((s, i) => row(i === 0 ? 'कैसे करें' : '', `${i + 1}. ${s.hi}`));
    row('साँस', mv.breath);
    const mistakes = mv.mistakes || (mv.det && mv.det.faults ? mv.det.faults.map(f => f.hi) : []);
    row('गलतियाँ', mistakes.slice(0, 4).join(' • '), '#ffb3a0');
    row('आसान', mv.easier, '#9dffb0');
    row('कठिन', mv.harder, '#ffd23f');
    if (mv.source) row('स्रोत', mv.source, '#9fd8ff');
    if (mv.verified === false) row('ध्यान', 'coach से पूछें – ये मूव किसी भरोसेमंद स्रोत से पक्का नहीं हुआ', '#ff9a7a');
    // start
    const lock = lockOf(mv);
    if (lock) { g.fillStyle = 'rgba(0,0,0,0.5)'; rrect(g, 24, 642, 1232, 66, 16); g.fill(); ptxt(g, `🔒 अभी नहीं – ${lock}. (सुरक्षा के लिए)`, W / 2, 675, 22, '#ffd9a8', 'center', '800'); }
    else if (mv.verified !== false && ui.btn('akgo', 24, 642, 1232, 66, { label: `▶ ये मूव करो • ${mv.mode === 'timer' ? targetOf(mv, level()) + ' सेकंड' : setsFor(weekNo()) + ' सेट × ' + repsFor(mv, level()) + (mv.kind === 'hold' ? ' सेकंड' : ' बार')}`, size: 26, r: 18, solid: '#c4531a', color: SAFFRON })) startSingle(mv.id);
  }
  const wrapN = (s, n) => { const out = []; let cur = ''; for (const w of String(s).split(' ')) { if ((cur + ' ' + w).trim().length > n && cur) { out.push(cur.trim()); cur = w; } else cur += ' ' + w; } if (cur.trim()) out.push(cur.trim()); return out; };

  // ---------------- evening check-in ----------------
  function check() {
    bgAkhada(g); back('akhada');
    if (!st.ci) st.ci = { ...(checkinToday() || { sleep: 'good', pain: 'none', gym: [] }) };
    const c = st.ci;
    header('📝 आज का हाल', 'उस्ताद इसी से आज का वज़न तय करेगा');
    woodPanel(g, 60, 110, W - 120, 520, {});
    ptxt(g, '1. कल रात नींद कैसी थी?', 90, 150, 24, CREAM, 'left', '800');
    SLEEP.forEach(([id, hi], i) => { if (seg('cs' + id, 90 + i * 250, 170, 236, 56, hi, c.sleep === id, SAFFRON, 22)) c.sleep = id; });
    ptxt(g, '2. कहीं दर्द है?', 90, 262, 24, CREAM, 'left', '800');
    PAIN_NAMES.forEach(([id, hi], i) => { if (seg('cp' + id, 90 + i * 182, 282, 172, 56, hi, c.pain === id, id === 'none' ? '#2f8f3a' : '#b0301a', 20)) c.pain = id; });
    ptxt(g, '3. सुबह जिम में कौन सी मांसपेशियाँ चलाईं? (कई चुन सकते हो)', 90, 374, 24, CREAM, 'left', '800');
    GYM_GROUPS.forEach(([id, hi], i) => { const on = c.gym.includes(id); if (seg('cg' + id, 90 + i * 182, 394, 172, 56, (on ? '✓ ' : '') + hi, on, '#4a8fd8', 20)) c.gym = on ? c.gym.filter(x => x !== id) : [...c.gym, id]; });
    if (seg('cgnone', 90, 462, 260, 48, 'आज जिम नहीं गया', !c.gym.length, '#4a8fd8', 18)) c.gym = [];
    ptxt(g, c.pain !== 'none' ? '⚠ दर्द वाले हिस्से के मूव आज हटा दिए जाएँगे। तेज़ या बढ़ता दर्द हो तो कसरत न करें, डॉक्टर से पूछें।' : 'जिन मांसपेशियों पर सुबह ज़ोर लगा, आज उनके मूव हल्के रहेंगे।', 90, 560, 17, c.pain !== 'none' ? '#ffb3a0' : '#9dffb0', 'left', '700');
    if (ui.btn('cisave', W / 2 - 220, 644, 440, 66, { label: st.after === 'start' ? '✓ सेव करो और शुरू करो' : '✓ सेव करो', size: 26, r: 18, solid: '#2f8f3a', color: GOOD })) {
      saveCheckin(c); st.ci = null;
      if (st.after === 'start') { st.after = null; startToday(); } else A.go('akhada');
    }
  }

  // ---------------- progress ----------------
  function stats() {
    bgAkhada(g); back('akhada');
    header('📈 प्रगति • PROGRESS', `${AK.sessions.length} सेशन  •  हफ़्ता ${weekNo()}`);
    const ss = AK.sessions.slice(-20);
    // form score per session
    chart(30, 110, 600, 250, 'फ़ॉर्म स्कोर (हर सेशन) %', ss.map(s => { const all = Object.values(s.moves || {}).flatMap(x => x.sets.filter(q => !q.timer)); return all.length ? Math.round(all.reduce((a, q) => a + q.form, 0) / all.length * 100) : null; }), ss.map(s => s.d.slice(5)), 0, 100, 'line');
    // reps per week (last 8 weeks)
    const wk = []; const now = new Date();
    for (let k = 7; k >= 0; k--) { const a = new Date(now); a.setDate(now.getDate() - ((now.getDay() + 6) % 7) - 7 * k); const b = new Date(a); b.setDate(a.getDate() + 7); const A0 = today(a), B0 = today(b); wk.push({ l: A0.slice(5), v: AK.sessions.filter(s => s.d >= A0 && s.d < B0).reduce((t, s) => t + Object.values(s.moves || {}).reduce((u, x) => u + x.sets.reduce((v, q) => v + (q.timer ? 0 : q.reps || 0), 0), 0), 0) }); }
    chart(650, 110, 600, 250, 'हर हफ़्ते के कुल रेप', wk.map(w => w.v), wk.map(w => w.l), 0, Math.max(10, ...wk.map(w => w.v)), 'bar');
    // body: weight and waist (separate charts – never two scales on one chart)
    const body = AK.body.slice(-12);
    const kgs = body.map(b => b.kg), ws = body.map(b => b.waist), lbl = body.map(b => b.d.slice(5));
    const kv = kgs.filter(Boolean), wv = ws.filter(Boolean);
    chart(30, 376, 400, 230, 'वज़न (kg)', kgs, lbl, kv.length ? Math.min(...kv) - 2 : 60, kv.length ? Math.max(...kv) + 2 : 90, 'line');
    chart(446, 376, 400, 230, 'कमर (cm)', ws, lbl, wv.length ? Math.min(...wv) - 2 : 70, wv.length ? Math.max(...wv) + 2 : 100, 'line');
    // weekly entry
    woodPanel(g, 862, 376, 388, 330, { title: 'इस हफ़्ते दर्ज करो' });
    const lb = lastBody(); if (st.kg == null) st.kg = lb.kg; if (st.waist == null) st.waist = lb.waist;
    const stepper = (id, y, label, val, unit, step, set) => {
      ptxt(g, label, 882, y, 18, CREAM, 'left', '800');
      if (ui.btn(id + 'm', 990, y - 24, 56, 48, { label: '−', size: 28, r: 12 })) set(-step);
      ptxt(g, `${val.toFixed(step < 1 ? 1 : 0)} ${unit}`, 1100, y, 24, '#fff', 'center', '800');
      if (ui.btn(id + 'p', 1160, y - 24, 56, 48, { label: '+', size: 28, r: 12 })) set(step);
    };
    stepper('bkg', 440, 'वज़न', st.kg, 'kg', 0.5, (d) => st.kg = Math.max(30, Math.min(200, st.kg + d)));
    stepper('bwa', 510, 'कमर', st.waist, 'cm', 0.5, (d) => st.waist = Math.max(50, Math.min(160, st.waist + d)));
    ptxt(g, 'कमर: नाभि के पास, साँस छोड़कर नापो', 882, 556, 14, '#d9b48a', 'left', '600');
    if (ui.btn('bsave', 882, 580, 348, 60, { label: '✓ सेव करो', size: 24, r: 16, solid: '#2f8f3a', color: GOOD })) { logBody(st.kg, st.waist); A.fx && A.fx.text('✓ सेव', 1056, 560, GOOD, 30); }
    const last = AK.sessions[AK.sessions.length - 1];
    ptxt(g, last ? `आख़िरी सेशन: ${last.d} • ${last.mins} मिनट${last.stopped ? ' • बीच में रोका' : ''}` : 'अभी कोई सेशन नहीं – आज से शुरू करो!', 30, 640, 17, '#ffe2b0', 'left', '700');
    const pains = AK.pain.slice(-3).map(p => `${new Date(p.t).toISOString().slice(5, 10)} ${(PAIN_NAMES.find(x => x[0] === p.where) || [0, p.where])[1]}`);
    if (pains.length) ptxt(g, `दर्द दर्ज: ${pains.join(', ')}`, 30, 672, 15, '#ffb3a0', 'left', '700');
  }
  function chart(x, y, w, h, title, vals, labels, lo, hi, kind) {
    woodPanel(g, x, y, w, h, { title, fill: 'rgba(30,10,4,0.75)', border: 4 });
    const px = x + 46, py = y + 40, pw = w - 66, ph = h - 76, n = vals.length;
    // recessive grid + axis labels
    g.strokeStyle = 'rgba(255,220,180,0.12)'; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const yy = py + ph * k / 4; g.beginPath(); g.moveTo(px, yy); g.lineTo(px + pw, yy); g.stroke(); ptxt(g, String(Math.round(hi - (hi - lo) * k / 4)), px - 8, yy, 12, '#cfa77f', 'right', '600'); }
    if (!vals.some(v => v != null && v !== 0)) { ptxt(g, 'अभी डेटा नहीं', x + w / 2, y + h / 2 + 10, 18, '#d9b48a', 'center', '700'); return; }
    const X = (i) => px + (n <= 1 ? pw / 2 : pw * i / (n - 1)), Y = (v) => py + ph * (1 - (v - lo) / Math.max(1e-6, hi - lo));
    if (kind === 'bar') {
      const bw = Math.max(6, pw / n - 6);
      vals.forEach((v, i) => { const bx = px + (pw / n) * i + 3, by = Y(v); g.fillStyle = SAFFRON; rrect(g, bx, by, bw, py + ph - by, 4); g.fill(); if (i === n - 1 && v) ptxt(g, String(v), bx + bw / 2, by - 10, 13, CREAM, 'center', '800'); });
    } else {
      g.strokeStyle = SAFFRON; g.lineWidth = 2; g.beginPath(); let st0 = false;
      vals.forEach((v, i) => { if (v == null) return; st0 ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)); st0 = true; }); g.stroke();
      vals.forEach((v, i) => { if (v == null) return; g.fillStyle = '#2a0c04'; g.beginPath(); g.arc(X(i), Y(v), 6, 0, 7); g.fill(); g.fillStyle = SAFFRON; g.beginPath(); g.arc(X(i), Y(v), 4.5, 0, 7); g.fill(); });
      const li = vals.map((v, i) => v != null ? i : -1).filter(i => i >= 0).pop();
      if (li != null) ptxt(g, String(vals[li]), X(li), Y(vals[li]) - 14, 13, CREAM, 'center', '800');
    }
    // first / last labels only (no clutter)
    if (labels.length) { ptxt(g, labels[0] || '', px, py + ph + 16, 11, '#cfa77f', 'left', '600'); ptxt(g, labels[labels.length - 1] || '', px + pw, py + ph + 16, 11, '#cfa77f', 'right', '600'); }
  }

  // ---------------- settings ----------------
  function settings() {
    bgAkhada(g); back('akhada');
    header('⚙️ अखाड़ा सेटिंग', '');
    woodPanel(g, 60, 110, W - 120, 560, {});
    const w = weekNo();
    ptxt(g, 'मैं किस हफ़्ते में हूँ?', 90, 160, 22, CREAM, 'left', '800');
    if (ui.btn('wkm', 420, 134, 60, 52, { label: '−', size: 30, r: 12 })) setWeek(Math.max(1, w - 1));
    txt(g, `हफ़्ता ${w}`, 560, 160, 30, '#fff');
    if (ui.btn('wkp', 640, 134, 60, 52, { label: '+', size: 30, r: 12 })) setWeek(Math.min(52, w + 1));
    ptxt(g, 'नए हो तो हफ़्ता 1 रखो। लेवल फ़ॉर्म अच्छा होने पर ही खुलेगा।', 730, 160, 15, '#d9b48a', 'left', '600');
    ptxt(g, 'रंगीन टेप ट्रैकिंग (क्लब/गदा की नोक पर टेप)', 90, 236, 22, CREAM, 'left', '800');
    const opts = [[null, 'बंद']].concat(Object.entries(MARKER_COLORS).map(([k, v]) => [k, v.hi]));
    opts.forEach(([k, l], i) => { if (seg('mk' + (k || 'off'), 90 + i * 150, 256, 140, 50, l, AK.marker === k, k ? MARKER_COLORS[k].col : '#666', 19)) { AK.marker = k; saveAK(); } });
    ptxt(g, 'चमकीला टेप नोक पर लपेटो। सिर्फ़ उसी डिवाइस पर चलता है जिसमें कैमरा है (cable / one-device मोड)। कपड़े उस रंग के न हों।', 90, 330, 15, '#d9b48a', 'left', '600');
    ptxt(g, 'मुगदर का वज़न', 90, 390, 22, CREAM, 'left', '800');
    [[4.5, '4.5 kg हर एक (जोड़ी 9 kg)'], [2.25, '2.25 kg हर एक (जोड़ी 4.5 kg)']].forEach(([v, l], i) => { if (seg('mw' + i, 300 + i * 330, 366, 320, 50, l, AK.mudgarEach === v, SAFFRON, 18)) { AK.mudgarEach = v; saveAK(); EQUIP.mudgar.kg = v + ' kg हर एक'; } });
    ptxt(g, 'उस्ताद की आवाज़', 90, 466, 22, CREAM, 'left', '800');
    [[false, '🔊 चालू'], [true, '🔇 बंद']].forEach(([v, l], i) => { if (seg('mu' + i, 300 + i * 170, 442, 160, 50, l, !!AK.mute === v, SAFFRON, 20)) { AK.mute = v; saveAK(); } });
    ptxt(g, 'AI मॉडल: मुख्य Settings → "AI model" (Auto = full, तेज़ फ़ोन पर heavy; 20 FPS से कम हो तो lite)', 90, 530, 16, '#d9b48a', 'left', '600');
    ptxt(g, 'सारा डेटा सिर्फ़ इसी फ़ोन पर रहता है।', 90, 560, 16, '#d9b48a', 'left', '600');
    if (ui.btn('akreset', 90, 590, 300, 56, { label: 'सारा अखाड़ा डेटा मिटाओ', size: 17, r: 12, dwell: 3 })) { if (st.confirmReset && ui.t - st.confirmReset < 4) { localStorage.removeItem('ma_akhada'); location.reload(); } else st.confirmReset = ui.t; }
    if (st.confirmReset && ui.t - st.confirmReset < 4) ptxt(g, 'पक्का? 4 सेकंड में फिर से दबाओ', 410, 618, 16, '#ff9a7a', 'left', '800');
  }

  return {
    draw(state) {
      st.t = ui.t;
      switch (state) {
        case 'akgate': gate(); break;
        case 'akhada': home(); break;
        case 'aksec': sec(); break;
        case 'akmove': move(); break;
        case 'akcheck': check(); break;
        case 'akstats': stats(); break;
        case 'akset': settings(); break;
      }
    },
    backTo(state) { return state === 'akmove' ? st.from : state === 'akgate' || state === 'akhada' ? 'home' : 'akhada'; },
    enter() { return st.gateOK ? 'akhada' : 'akgate'; },
    st, startSingle: (id) => startSingle(id), startToday: () => startToday(),
  };
}
