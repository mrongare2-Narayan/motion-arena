// Motion Arena – Virtual Gym menu screens: gym home, workout-day preview, exercise library, exercise details, progress.
// All drawn on the TV canvas with ui.btn (works with remote, mouse/touch and hand hover).
import { W, H, S, txt, ptxt, rrect, drawDemo, say } from '../engine.js';
import { LIB, GROUPS, MUSCLES, byGroup, exercisesFor, muscleNames } from './library.js';
import { GP, saveGP, DAYS, dayById, buildPlan, singlePlan, suggestDay, adjOf, hist, levelOf, gymStreak, totals, daily, LEVEL_NAMES } from './plan.js';
import { drawBody, drawLegend, bestView, MODES, HONEST, musclesOf } from './bodymap.js';
import { gymRunner } from './runner.js';

export const GYM_STATES = ['gymday', 'gymlib', 'gymex', 'gymstats'];
const st = { day: null, edits: {}, group: 'chest', ex: 'squat', exFrom: 'gymlib', muscle: null, mode: 0, period: 'week', t: 0 };
const EQ = { none: 'Bodyweight', dumbbell: 'Dumbbells', band: 'Band', chair: 'Chair', bed: 'Bed / sofa' };
const fmtMin = (s) => `${Math.round(s / 60)} min`;
const short = (e) => e.name.split(' / ')[0];

export function gymScreens(A) {
  const { g, ui } = A;
  const seg = (id, x, y, w, h, label, on, color = '#ff9a3b', size = 16) => ui.btn(id, x, y, w, h, { label, size, r: 12, solid: on ? color : 'rgba(255,255,255,0.1)', color });
  const defOf = (plan, make) => ({
    id: 'gym_' + plan.day.id, sec: 'exercise', name: plan.day.name, hi: plan.day.hi, icon: plan.day.icon,
    how: plan.single ? `${LIB[plan.items[0]].cue}.` : `${plan.items.length} exercises • about ${fmtMin(plan.secs)}. Rep counter checks every rep: half reps and bad-form reps are not counted.`,
    howHi: plan.single ? LIB[plan.items[0]].cueHi : 'हर रेप चेक होगा – आधा या गलत रेप नहीं गिना जाएगा', setup: LIB[plan.items[0]].setup,
    make,
  });
  const startDay = (day) => { const edits = { ...st.edits }; const plan = buildPlan(day, edits); A.startGame(defOf(plan, (c) => gymRunner(c, buildPlan(day, edits)))); };
  const startSingle = (id, mode) => { const plan = singlePlan(id, mode); A.startGame(defOf(plan, (c) => gymRunner(c, singlePlan(id, mode)))); };
  const openDay = (d) => { st.day = d.id; st.edits = {}; A.go('gymday'); };
  const openEx = (id, from) => { st.ex = id; st.exFrom = from; st.muscle = null; A.go('gymex'); };

  // ---------------- gym home ----------------
  function home() {
    A.bgMenu('#1a0f05', '#2e1208');
    const h = hist(), L = levelOf(h.xp), wk = totals('week'), sk = gymStreak();
    A.header('🏋️ VIRTUAL GYM • जिम', `Level ${L.lv}  •  🔥 ${sk}-day streak  •  This week: ${wk.n} workouts, ${fmtMin(wk.secs)}, ${wk.good} good reps`, '#ff9a3b');
    g.fillStyle = 'rgba(255,255,255,0.12)'; rrect(g, W / 2 - 150, 96, 300, 6, 3); g.fill(); g.fillStyle = '#ffe066'; rrect(g, W / 2 - 150, 96, 300 * L.cur / L.need, 6, 3); g.fill();
    // workout days
    ptxt(g, 'WORKOUT DAYS • दिन चुनो', 32, 120, 15, '#ffd2a6', 'left', '800');
    const days = GP.custom.length ? [...DAYS, dayById('custom')] : DAYS;
    const cols = 5, tw = 162, th = 86, gx = 8, gy = 8, x0 = 28, y0 = 134;
    days.forEach((d, i) => { if (ui.btn('gd_' + d.id, x0 + (i % cols) * (tw + gx), y0 + Math.floor(i / cols) * (th + gy), tw, th, { icon: d.icon, label: d.name, sub: d.hi, size: 17, iconSize: 34, color: d.color })) openDay(d); });
    // right column: today's pick + library + progress
    const rx = 878, rw = 374, sug = dayById(suggestDay());
    if (ui.btn('g_today', rx, 112, rw, 132, { layout: 'card', icon: sug.icon, label: `Today: ${sug.name}`, sub: 'आज का सुझाव', desc: 'Picked from what you trained least recently', size: 24, color: '#7dff7d', bg: 'rgba(125,255,125,0.16)' })) openDay(sug);
    if (ui.btn('g_lib', rx, 254, rw, 62, { icon: '📚', label: 'Exercise Library', sub: `${Object.values(LIB).length} exercises • muscles`, size: 20, iconSize: 34 })) A.go('gymlib');
    if (ui.btn('g_stats', rx, 324, rw, 62, { icon: '📈', label: 'My Progress', sub: 'history • records • charts', size: 20, iconSize: 34 })) A.go('gymstats');
    // quick challenges
    ptxt(g, '⚡ QUICK CHALLENGES • 60 s max reps / longest hold', 32, 436, 15, '#ffd2a6', 'left', '800');
    [['squat', 'Squat'], ['pushup', 'Push-up'], ['plank', 'Plank'], ['jacks', 'Jacks'], ['curl', 'Curls'], ['burpee', 'Burpee']].forEach(([id, l], i) => {
      if (ui.btn('gc_' + id, 28 + i * 206, 450, 198, 64, { icon: LIB[id].icon, label: `${l} Challenge`, size: 16, iconSize: 30, note: hist().pb[id] ? `🏆 ${hist().pb[id].v}` : '' })) startSingle(id, 'challenge');
    });
    // profile
    g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, 24, 528, W - 48, 148, 16); g.fill();
    ptxt(g, 'MY PROFILE • प्रोफ़ाइल', 40, 548, 14, '#ffd2a6', 'left', '800');
    ptxt(g, 'Level', 40, 584, 16, '#ffe066', 'left', '800');
    LEVEL_NAMES.forEach(([en], i) => { if (seg('gl' + i, 110 + i * 132, 564, 126, 40, en, GP.level === i + 1)) { GP.level = i + 1; saveGP(); } });
    ptxt(g, 'Equipment', 530, 584, 16, '#ffe066', 'left', '800');
    [['none', '🙌 Bodyweight'], ['dumbbell', '🏋️ Dumbbells / bottles']].forEach(([v, l], i) => { if (seg('ge' + v, 630 + i * 180, 564, 174, 40, l, GP.equip === v)) { GP.equip = v; saveGP(); } });
    ptxt(g, 'Body model', 1000, 584, 16, '#ffe066', 'left', '800');
    [[false, '♂ Male'], [true, '♀ Female']].forEach(([v, l], i) => { if (seg('gf' + i, 1100 + i * 76, 564, 72, 40, l, !!GP.fem === v, '#ff9a3b', 14)) { GP.fem = v; saveGP(); } });
    ptxt(g, 'Weight', 40, 636, 16, '#ffe066', 'left', '800');
    [50, 60, 70, 80, 90, 100].forEach((v, i) => { if (seg('gk' + v, 110 + i * 70, 616, 64, 40, `${v} kg`, GP.kg === v, '#ff9a3b', 14)) { GP.kg = v; saveGP(); } });
    ptxt(g, 'Warm-up', 560, 636, 16, '#ffe066', 'left', '800');
    [[true, 'On'], [false, 'Off']].forEach(([v, l], i) => { if (seg('gw' + i, 650 + i * 70, 616, 64, 40, l, GP.warm === v)) { GP.warm = v; saveGP(); } });
    ptxt(g, 'Rest', 820, 636, 16, '#ffe066', 'left', '800');
    [[0, 'Auto'], [30, '30s'], [45, '45s'], [60, '60s'], [90, '90s']].forEach(([v, l], i) => { if (seg('gr' + v, 870 + i * 74, 616, 68, 40, l, GP.rest === v, '#ff9a3b', 14)) { GP.rest = v; saveGP(); } });
    A.credit();
  }

  // ---------------- workout day preview (edit + start) ----------------
  function day() {
    const d = dayById(st.day); if (!d) return A.go('exercise');
    A.bgMenu('#160b1f', '#2a0f12');
    const plan = buildPlan(d, st.edits), main = plan.steps.filter(s => s.phase === 'main');
    A.header(`${d.icon} ${d.name} • ${d.hi}`, `≈ ${fmtMin(plan.secs)}  •  ${plan.items.length} exercises  •  ${LEVEL_NAMES[GP.level - 1][0]}  •  ${GP.equip === 'none' ? 'Bodyweight' : 'Dumbbells / bottles'}`, d.color);
    const x0 = 28, rw = 820;
    g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, x0, 100, rw, 560, 18); g.fill();
    ptxt(g, 'EXERCISE', x0 + 20, 120, 13, '#8fa3c8', 'left', '800'); ptxt(g, 'MUSCLES', x0 + 330, 120, 13, '#8fa3c8', 'left', '800'); ptxt(g, d.style === 'circuit' ? 'ROUNDS × WORK' : 'SETS × REPS', x0 + 560, 120, 13, '#8fa3c8', 'left', '800');
    const rows = plan.items, rh = Math.min(62, 520 / Math.max(1, rows.length));
    rows.forEach((id, i) => {
      const e = LIB[id], s = main.find(q => q.ex === id), y = 136 + i * rh;
      if (ui.btn('dr_' + id, x0 + 10, y, 310, rh - 6, { icon: e.icon, label: short(e), sub: e.hi + (e.view === 'side' ? '  📱side' : ''), size: 17, iconSize: 28, color: d.color })) openEx(id, 'gymday');
      ptxt(g, muscleNames(e.mus.p), x0 + 330, y + rh / 2 - 12, 14, '#ff8a8a', 'left', '700');
      ptxt(g, muscleNames(e.mus.s).slice(0, 34), x0 + 330, y + rh / 2 + 8, 13, '#ffbe7a', 'left', '600');
      const unit = s.unit === 'reps' ? '' : 's', a = adjOf(id);
      txt(g, `${s.sets} × ${s.target}${unit}`, x0 + 610, y + rh / 2 - 3, 22, '#fff');
      if (a && !d.timed) ptxt(g, a > 0 ? `⬆ +${a}` : `⬇ ${a}`, x0 + 610, y + rh / 2 + 18, 11, a > 0 ? '#7dff9a' : '#ffb347', 'center', '800');
      const step = s.unit === 'reps' ? (s.target >= 20 ? 2 : 1) : 5;
      if (ui.btn('dm_' + id, x0 + 680, y + 4, 54, rh - 14, { label: '−', size: 22, r: 10 })) st.edits[id] = Math.max(step, s.target - step);
      if (ui.btn('dp_' + id, x0 + 740, y + 4, 54, rh - 14, { label: '+', size: 22, r: 10 })) st.edits[id] = s.target + step;
    });
    if (!rows.length) txt(g, 'Add exercises from the Library ➕', x0 + rw / 2, 300, 26, '#ffe066');
    // right: settings + start
    const sx = 872, sw = 380;
    g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, sx, 100, sw, 380, 18); g.fill();
    const lab = (t, y) => ptxt(g, t, sx + 18, y, 15, '#ffe066', 'left', '800');
    lab(d.style === 'circuit' ? 'Rounds' : 'Sets', 130);
    [[0, 'Auto'], [2, '2'], [3, '3'], [4, '4'], [5, '5']].forEach(([v, l], i) => { if (seg('ds' + v, sx + 18 + i * 70, 144, 64, 40, l, GP.sets === v, d.color)) { GP.sets = v; saveGP(); } });
    lab('Rest between sets', 206);
    [[0, 'Auto'], [30, '30s'], [45, '45s'], [60, '60s'], [90, '90s']].forEach(([v, l], i) => { if (seg('dt' + v, sx + 18 + i * 70, 220, 64, 40, l, GP.rest === v, d.color)) { GP.rest = v; saveGP(); } });
    lab('Level', 282);
    LEVEL_NAMES.forEach(([en], i) => { if (seg('dl' + i, sx + 18 + i * 116, 296, 110, 40, en, GP.level === i + 1, d.color, 14)) { GP.level = i + 1; saveGP(); st.edits = {}; } });
    lab('Equipment', 358);
    [['none', 'Bodyweight'], ['dumbbell', 'Dumbbells/bottles']].forEach(([v, l], i) => { if (seg('de' + v, sx + 18 + i * 174, 372, 168, 40, l, GP.equip === v, d.color, 14)) { GP.equip = v; saveGP(); } });
    ptxt(g, `Warm-up ${GP.warm ? 'ON' : 'OFF'} • change on gym home`, sx + 18, 440, 13, '#aab', 'left', '600');
    if (rows.length && ui.btn('d_go', sx, 494, sw, 120, { layout: 'card', icon: '▶️', label: 'START WORKOUT', sub: 'शुरू करो', size: 28, color: '#7dff7d', bg: 'rgba(125,255,125,0.2)' })) startDay(d);
    if (d.custom && ui.btn('d_clear', sx, 622, sw, 44, { label: '🗑 Clear My Workout', size: 17, r: 12 })) { GP.custom = []; saveGP(); A.go('exercise'); }
    ptxt(g, 'Tap an exercise to see how-to & muscles • −/+ change reps', x0 + 20, 676, 14, '#aab', 'left', '600');
    A.credit(H - 14);
  }

  // ---------------- exercise library ----------------
  function lib() {
    A.bgMenu('#0b1622', '#1a1030');
    A.header('📚 EXERCISE LIBRARY • व्यायाम', 'Pick a muscle group, then an exercise', '#4dabf7');
    const tw = 118, x0 = (W - (GROUPS.length * tw + (GROUPS.length - 1) * 6)) / 2;
    GROUPS.forEach(([id, en, hi, col], i) => { if (ui.btn('lg_' + id, x0 + i * (tw + 6), 100, tw, 56, { label: en, size: en.length > 12 ? 12 : 14, r: 12, solid: st.group === id ? col : 'rgba(255,255,255,0.08)', color: col })) st.group = id; });
    const list = byGroup(st.group), col = (GROUPS.find(x => x[0] === st.group) || [])[3];
    const cols = 4, w = 296, h = 104, gx = 12, gy = 12, lx = (W - (cols * w + (cols - 1) * gx)) / 2;
    list.forEach((e, i) => {
      const pb = hist().pb[e.id];
      if (ui.btn('le_' + e.id, lx + (i % cols) * (w + gx), 176 + Math.floor(i / cols) * (h + gy), w, h, { icon: e.icon, label: short(e), sub: `${e.hi}  •  ${'★'.repeat(e.lvl)}${e.equip !== 'none' ? '  •  ' + EQ[e.equip] : ''}`, size: 18, iconSize: 40, color: col, note: (e.view === 'side' ? '📱 side  ' : '') + (pb ? `🏆 ${pb.v}` : '') })) openEx(e.id, 'gymlib');
    });
    A.credit();
  }

  // ---------------- exercise details + muscle map + info panel ----------------
  function exScreen() {
    const e = LIB[st.ex]; if (!e) return A.go('gymlib');
    st.t += ui.dt || 0.016;
    A.bgMenu('#0c0a18', '#1d0c14');
    A.header(`${e.icon} ${e.name}`, `${e.hi}  •  ${['Beginner', 'Intermediate', 'Advanced'][e.lvl - 1]}  •  ${EQ[e.equip]}  •  ${e.view === 'side' ? 'Side view' : 'Front view'}`, '#ff8a8a');
    // left: muscle map front + back
    g.fillStyle = 'rgba(20,10,20,0.55)'; rrect(g, 20, 96, 430, 520, 18); g.fill();
    ptxt(g, 'MUSCLES INVOLVED • Primary muscles targeted', 36, 114, 13, '#c9a8a8', 'left', '800');
    const mode = MODES[st.mode][0], act = 0.55 + 0.45 * (0.5 - 0.5 * Math.cos(st.t * 2.2));
    drawBody(g, 125, 128, 360, { view: 'front', ex: e.id, act, mode, fem: GP.fem, sel: st.muscle, t: st.t, hiQ: S.hiQ });
    drawBody(g, 335, 128, 360, { view: 'back', ex: e.id, act, mode, fem: GP.fem, sel: st.muscle, t: st.t, hiQ: S.hiQ });
    ptxt(g, 'FRONT', 125, 500, 11, '#8fa3c8', 'center', '800'); ptxt(g, 'BACK', 335, 500, 11, '#8fa3c8', 'center', '800');
    MODES.forEach(([id, en], i) => { if (seg('xm' + id, 32 + i * 103, 516, 97, 36, en, st.mode === i, '#ff6b6b', 14)) st.mode = i; });
    if (seg('xfem', 32, 560, 97, 36, GP.fem ? '♀ Female' : '♂ Male', false, '#ff6b6b', 14)) { GP.fem = !GP.fem; saveGP(); }
    ptxt(g, HONEST, 140, 578, 11, '#9a8080', 'left', '600');
    ptxt(g, 'Visual guide based on the exercise', 140, 596, 11, '#9a8080', 'left', '600');
    [['#ff2d2d', 'Primary'], ['#ff8c28', 'Secondary'], ['#ffd43b', 'Supporting'], ['#8a94a6', 'Not involved']].forEach(([c, l], i) => { g.fillStyle = c; g.beginPath(); g.arc(40 + i * 104, 640, 6, 0, 7); g.fill(); ptxt(g, l, 50 + i * 104, 640, 12, '#dfe8ff', 'left', '700'); });
    // middle: muscle buttons + details
    const mx = 466;
    ptxt(g, 'Tap a muscle for info:', mx, 112, 14, '#ffe066', 'left', '800');
    musclesOf(e).slice(0, 8).forEach(([id, r], i) => {
      const c = r === 'p' ? '#ff4040' : r === 's' ? '#ff8c28' : '#ffd43b';
      if (ui.btn('xmu_' + id, mx + (i % 2) * 196, 126 + Math.floor(i / 2) * 44, 190, 38, { label: (r === 'p' ? '🔴 ' : r === 's' ? '🟠 ' : '🟡 ') + MUSCLES[id].name.split(' (')[0], size: 14, r: 10, solid: st.muscle === id ? c : 'rgba(255,255,255,0.08)', color: c })) st.muscle = st.muscle === id ? null : id;
    });
    let y = 126 + Math.ceil(Math.min(8, musclesOf(e).length) / 2) * 44 + 14;
    if (st.muscle) y = infoPanel(mx, y, e);
    else {
      ptxt(g, 'HOW TO DO IT', mx, y, 13, '#8fa3c8', 'left', '800'); y += 22;
      (e.steps || []).forEach((l, i) => { ptxt(g, `${i + 1}. ${l}`, mx, y, 16, '#fff', 'left', '600'); y += 24; });
      const mistakes = (e.faults || []).filter((f, i, a) => a.findIndex(q => q.en === f.en) === i).slice(0, 3);
      if (mistakes.length || e.partial) { y += 6; ptxt(g, 'THE COACH WILL WATCH FOR', mx, y, 13, '#8fa3c8', 'left', '800'); y += 22; }
      if (e.partial) { ptxt(g, `• ${e.partial.en} (half reps don't count)`, mx, y, 14, '#ffb347', 'left', '600'); y += 21; }
      mistakes.forEach(f => { ptxt(g, `• ${f.en.replace(/ – rep not counted| ! Rep not counted|! Rep not counted/i, '')}${f.sev >= 2 ? ' (rep not counted)' : ''}`.slice(0, 60), mx, y, 14, f.sev >= 2 ? '#ff8a8a' : '#ffe066', 'left', '600'); y += 21; });
      y += 6; ptxt(g, '⚠ ' + (e.safety || ''), mx, y, 14, '#ffd2a6', 'left', '600'); y += 24;
      if (e.easier) { ptxt(g, `Easier: ${short(LIB[e.easier])}`, mx, y, 14, '#9dffb0', 'left', '700'); }
      if (e.harder) { ptxt(g, `Harder: ${short(LIB[e.harder])}`, mx + 200, y, 14, '#ff9a9a', 'left', '700'); }
    }
    // right: demo + actions
    const rx = 880;
    g.fillStyle = 'rgba(0,0,0,0.3)'; rrect(g, rx, 96, 372, 250, 18); g.fill();
    drawDemo(g, e.demo, st.t, rx + 186, 112, e.wide ? 160 : 220, '#cfe3ff', 8, e.per || 1);
    if (e.setup) ptxt(g, '📱 ' + e.setup.split(' • ')[0], rx + 186, 334, 13, '#7dff9a', 'center', '700');
    const tgt = e.type === 'reps' ? `${buildPlanTarget(e)} reps` : `${buildPlanTarget(e)} s`;
    if (e.type !== 'time') {
      if (ui.btn('x_set', rx, 360, 372, 78, { icon: '▶️', label: `Do 1 set (${tgt})`, sub: 'एक सेट करो', size: 20, iconSize: 36, color: '#7dff7d' })) startSingle(e.id, 'set');
      if (ui.btn('x_ch', rx, 446, 372, 70, { icon: '⚡', label: e.type === 'hold' ? 'Max hold challenge' : '60 s challenge', sub: hist().pb[e.id] ? `Record: ${hist().pb[e.id].v}` : 'चैलेंज', size: 18, iconSize: 30, color: '#ffe066' })) startSingle(e.id, 'challenge');
    } else if (ui.btn('x_set', rx, 360, 372, 78, { icon: '▶️', label: 'Follow along', size: 20, iconSize: 36, color: '#7dff7d' })) startSingle(e.id, 'set');
    const inMy = GP.custom.findIndex(c => c.ex === e.id);
    if (ui.btn('x_add', rx, 524, 372, 62, { icon: inMy >= 0 ? '✅' : '➕', label: inMy >= 0 ? 'In My Workout (remove)' : 'Add to My Workout', size: 17, iconSize: 28 })) {
      if (inMy >= 0) GP.custom.splice(inMy, 1); else GP.custom.push({ ex: e.id, sets: 3, reps: buildPlanTarget(e) }); saveGP();
    }
    if (GP.custom.length && ui.btn('x_my', rx, 594, 372, 50, { label: `⭐ Open My Workout (${GP.custom.length})`, size: 16, r: 12 })) openDay(dayById('custom'));
    A.credit(H - 12);
  }
  const buildPlanTarget = (e) => { const p = singlePlan(e.id, 'set'); return p.steps[0].target; };
  function infoPanel(x, y, e) {
    const m = MUSCLES[st.muscle], r = e.mus.p.includes(st.muscle) ? 'Primary' : e.mus.s.includes(st.muscle) ? 'Secondary' : 'Supporting';
    g.fillStyle = 'rgba(255,60,60,0.10)'; rrect(g, x - 8, y - 8, 404, 330, 14); g.fill();
    txt(g, m.name, x + 4, y + 12, 22, '#fff', 'left'); y += 40;
    ptxt(g, `${m.hi}  •  ${r} muscle in ${short(e)}`, x + 4, y, 15, r === 'Primary' ? '#ff6b6b' : r === 'Secondary' ? '#ffa94d' : '#ffd43b', 'left', '800'); y += 26;
    ptxt(g, 'Function: ' + m.fn, x + 4, y, 14, '#dfe8ff', 'left', '600'); y += 30;
    const tr = exercisesFor(st.muscle), beg = tr.p.filter(q => q.lvl === 1).map(short), adv = tr.p.filter(q => q.lvl >= 2).map(short);
    ptxt(g, 'TRAINED BY', x + 4, y, 12, '#8fa3c8', 'left', '800'); y += 22;
    for (const [lbl, arr, c] of [['Beginner', beg, '#9dffb0'], ['Advanced', adv, '#ff9a9a'], ['Also helps', tr.s.map(short), '#ccd']]) {
      if (!arr.length) continue;
      const line = `${lbl}: ${arr.slice(0, 4).join(', ')}`;
      ptxt(g, line.length > 56 ? line.slice(0, 55) + '…' : line, x + 4, y, 14, c, 'left', '700'); y += 24;
    }
    return y;
  }

  // ---------------- progress / analytics ----------------
  function stats() {
    A.bgMenu('#0b1622', '#0d2a24');
    const h = hist(), L = levelOf(h.xp), sk = gymStreak();
    A.header('📈 MY PROGRESS • प्रगति', `Level ${L.lv} (${L.cur}/${L.need} XP)  •  🔥 ${sk}-day streak  •  ${h.sessions.length} workouts saved`, '#7dff9a');
    [['day', 'Today'], ['week', '7 days'], ['month', '30 days'], ['all', 'All time']].forEach(([v, l], i) => { if (seg('sp' + v, 32 + i * 118, 100, 112, 40, l, st.period === v, '#7dff9a', 15)) st.period = v; });
    const T = totals(st.period);
    const kpi = [['Workouts', T.n], ['Minutes', Math.round(T.secs / 60)], ['Good reps', T.good], ['Form', T.form ? T.form + '%' : '–'], ['kcal (est.)', Math.round(T.kcal)], ['Points', T.pts]];
    kpi.forEach(([l, v], i) => { const x = 32 + i * 136; g.fillStyle = 'rgba(255,255,255,0.06)'; rrect(g, x, 152, 128, 76, 14); g.fill(); ptxt(g, l, x + 12, 170, 12, '#8fa3c8', 'left', '800'); ptxt(g, String(v), x + 12, 202, 26, '#fff', 'left', '800'); });
    // 14-day chart
    const D = daily(14), cx = 32, cy = 248, cw = 808, ch = 190, mx = Math.max(10, ...D.map(d => d.mins));
    g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, cx, cy, cw, ch + 50, 14); g.fill();
    ptxt(g, 'MINUTES PER DAY (last 14 days)  •  dot = form %', cx + 14, cy + 18, 12, '#8fa3c8', 'left', '800');
    const bw = (cw - 40) / 14;
    D.forEach((d, i) => {
      const x = cx + 20 + i * bw, bh = (ch - 40) * d.mins / mx, by = cy + ch;
      g.fillStyle = i === 13 ? '#7dff9a' : '#3fbf74'; if (bh > 0) { rrect(g, x + 6, by - bh, bw - 12, bh, 6); g.fill(); }
      if (d.mins) ptxt(g, `${Math.round(d.mins)}`, x + bw / 2, by - bh - 10, 11, '#dfe8ff', 'center', '700');
      if (d.form) { g.fillStyle = '#ffe066'; g.beginPath(); g.arc(x + bw / 2, cy + 40 + (ch - 70) * (1 - d.form / 100), 4, 0, 7); g.fill(); }
      ptxt(g, d.label, x + bw / 2, by + 16, 12, '#aab', 'center', '700');
    });
    if (!h.sessions.length) txt(g, 'No workouts yet – start one from the Gym! 💪', cx + cw / 2, cy + 110, 22, '#ffe066');
    // muscles trained (heat body)
    const rx = 860; g.fillStyle = 'rgba(20,10,20,0.5)'; rrect(g, rx, 152, 392, 336, 14); g.fill();
    ptxt(g, `MUSCLES TRAINED (${st.period === 'day' ? 'today' : st.period === 'all' ? 'all time' : st.period === 'week' ? '7 days' : '30 days'})`, rx + 14, 170, 12, '#c9a8a8', 'left', '800');
    const mv = T.muscles, top = Math.max(1, ...Object.values(mv)), roles = {};
    for (const k in mv) roles[k] = mv[k] >= top * 0.6 ? 'p' : mv[k] >= top * 0.25 ? 's' : 't';
    drawBody(g, rx + 105, 184, 290, { view: 'front', roles, act: 0.8, mode: 'heat', fem: GP.fem, hiQ: S.hiQ });
    drawBody(g, rx + 290, 184, 290, { view: 'back', roles, act: 0.8, mode: 'heat', fem: GP.fem, hiQ: S.hiQ });
    ptxt(g, '🔴 most sets  🟠 some  🟡 a little  ⚪ not trained', rx + 196, 478, 12, '#ccd', 'center', '700');
    // records + recent
    const by = 500; g.fillStyle = 'rgba(255,255,255,0.05)'; rrect(g, 32, by, 600, 176, 14); g.fill(); rrect(g, 648, by, 604, 176, 14); g.fill();
    ptxt(g, '🏆 PERSONAL RECORDS (best set)', 46, by + 18, 12, '#8fa3c8', 'left', '800');
    Object.entries(h.pb).sort((a, b) => b[1].d.localeCompare(a[1].d)).slice(0, 6).forEach(([id, pb], i) => { const e = LIB[id]; if (!e) return; ptxt(g, `${e.icon} ${short(e)}`, 46 + (i % 2) * 290, by + 48 + Math.floor(i / 2) * 40, 15, '#fff', 'left', '700'); ptxt(g, `${pb.v}${e.type === 'hold' ? ' s' : ''}`, 300 + (i % 2) * 290, by + 48 + Math.floor(i / 2) * 40, 18, '#ffe066', 'right', '800'); });
    ptxt(g, '🗓 RECENT WORKOUTS', 662, by + 18, 12, '#8fa3c8', 'left', '800');
    h.sessions.slice(-5).reverse().forEach((s, i) => ptxt(g, `${s.d.slice(5)}  ${s.name || s.day}  •  ${Math.round(s.secs / 60)} min  •  ${s.good}/${s.att} reps  •  form ${s.form}%  •  ${s.kcal} kcal`.slice(0, 74), 662, by + 46 + i * 26, 14, '#dfe8ff', 'left', '600'));
    A.credit(H - 10);
  }
  return {
    draw(state) { if (state === 'exercise') home(); else if (state === 'gymday') day(); else if (state === 'gymlib') lib(); else if (state === 'gymex') exScreen(); else if (state === 'gymstats') stats(); },
    backTo(state) { return state === 'gymex' ? st.exFrom : 'exercise'; },
    startDay, startSingle, st, GP,
  };
}
