// Akhada – saved data, levels and workout programmes.
// Everything is stored on this device (localStorage 'akhada_app'). Nothing leaves the phone.
import { MOVES, LEVELS } from './moves.js';
import './library2.js';

const KEY = 'akhada_app';
const DEF = () => ({ v: 1, ok18: false, lang: null, level: 1, mute: false, marker: null, model: 'auto', cam: 'user', sessions: [], prog: {}, pain: [], dir: {}, kg: {}, seenSetup: false, lvlAsk: 0, name: '', names: [], lines: [] });
export const AK = (() => { try { return { ...DEF(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return DEF(); } })();
export function saveAK() { try { localStorage.setItem(KEY, JSON.stringify(AK)); } catch (e) { } }
export function wipeAK() { try { localStorage.removeItem(KEY); localStorage.removeItem('akhada_settings'); } catch (e) { } }

// ---------- who is training: the coach uses this name; every person has their own log ----------
export const NAME_MAX = 20, LINE_MAX = 80, LINES_MAX = 10;
const clean = (x, n) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, n).trim();
const whoOf = (s) => s.who || AK.names[0] || ''; // workouts from before the first name belong to the first person
export const mine = () => AK.sessions.filter(s => whoOf(s) === AK.name);
export function pickName(n) { if (AK.names.includes(n)) { AK.name = n; saveAK(); } }
export function addName(x) { const n = clean(x, NAME_MAX); if (!n) return false; if (!AK.names.includes(n)) AK.names.push(n); AK.name = n; saveAK(); return true; }
export function renameTo(x) { // corrects the current name; the log moves with it
  const n = clean(x, NAME_MAX), old = AK.name; if (!n || !old) return false; if (n === old) return true; if (AK.names.includes(n)) return false;
  for (const s of AK.sessions) if (whoOf(s) === old) s.who = n;
  AK.names[AK.names.indexOf(old)] = n; AK.name = n; saveAK(); return true;
}
export function removeName(n) { // with that person's log
  AK.sessions = AK.sessions.filter(s => whoOf(s) !== n); for (const s of AK.sessions) s.who = whoOf(s);
  AK.names = AK.names.filter(x => x !== n); AK.name = AK.names[0] || ''; saveAK();
}
export function addLine(x) { const t = clean(x, LINE_MAX); if (!t || AK.lines.includes(t) || AK.lines.length >= LINES_MAX) return false; AK.lines.push(t); saveAK(); return true; }
export function removeLine(i) { AK.lines.splice(i, 1); saveAK(); }

const DAY = 86400000;
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---------- level: the user picks it; the app only suggests moving up ----------
export const level = () => Math.max(1, Math.min(LEVELS.length, AK.level || 1));
export function setLevel(n) { AK.level = Math.max(1, Math.min(LEVELS.length, n)); AK.lvlAsk = AK.sessions.length; saveAK(); }
export const setsFor = (lv) => [2, 3, 3, 4][lv - 1];
// average form (0..1) of the camera-counted sets in a list of sessions; null when nothing was counted
export function formOf(sessions) {
  const f = sessions.flatMap(s => Object.values(s.moves || {}).flatMap(x => x.sets.filter(q => !q.timer && !q.typed).map(q => q.form)));
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null;
}
// 5+ sessions at this level with clean form and no recent pain → offer the next level (asked again only after 5 more)
export function canLevelUp() {
  const lv = level(); if (lv >= LEVELS.length || recentPain().length) return false;
  const all = mine(); if (all.length < 5 || AK.sessions.length - (AK.lvlAsk || 0) < 5) return false;
  const last = all.slice(-5); if (last.some(s => s.lv !== lv || s.stopped)) return false;
  const f = formOf(last); return f != null && f >= 0.8;
}

// ---------- pain: reported only when the user presses STOP during a workout ----------
const PAIN_AVOID = {
  shoulder: (mv) => mv.swing || /press|halo|cast|mill|clean|sway|triceps|pullover|back_squat|dand|sapate|surya/.test(mv.id),
  elbow: (mv) => ['club', 'mudgar', 'gada', 'karla'].includes(mv.eq) || /dand|press|sapate|surya|curl|triceps|pullover|sway|samtola_swing/.test(mv.id),
  back: (mv) => /deadlift|row|clean|gada|mudgar|twist|side_bend|samtola_swing|side_swing|sway|back_squat|pullover|sapate|dand|surya/.test(mv.id),
  knee: (mv) => /squat|baithak|lunge|sapate|swing_half|clean_press|wall_sit|skipping|footwork/.test(mv.id),
  wrist: (mv) => mv.eq !== 'none' || /dand|plank|sapate|surya/.test(mv.id),
};
export const PAIN_NAMES = [['none', 'कोई दर्द नहीं'], ['shoulder', 'कंधा'], ['elbow', 'कोहनी'], ['back', 'कमर'], ['knee', 'घुटना'], ['wrist', 'कलाई']];
export const painHi = (id) => (PAIN_NAMES.find(p => p[0] === id) || [0, id])[1];
export function logPain(where) { AK.pain.push({ t: Date.now(), where }); if (AK.pain.length > 30) AK.pain.shift(); saveAK(); }
export const recentPain = (days = 5) => [...new Set(AK.pain.filter(p => Date.now() - p.t < days * DAY).map(p => p.where))];
export function clearPain() { AK.pain = []; saveAK(); }

// ---------- programmes ----------
// moves: one list per level. Front-view moves come first, side-view moves after, so the phone is moved only once.
export const PROGRAMS = [
  { id: 'full', hi: 'पूरा शरीर', en: 'Full body', eq: 'none', desc: 'बैठक, दंड और पेट, एक ही बार में', face: 'dand',
    moves: [['baithak', 'shadow_footwork', 'dand_knee', 'plank'], ['baithak', 'skipping', 'dand', 'plank'], ['baithak', 'skipping', 'dand', 'sapate', 'plank'], ['baithak', 'skipping', 'hanuman_dand', 'sapate', 'plank']] },
  { id: 'desi', hi: 'दंड-बैठक', en: 'Dand-baithak', eq: 'none', desc: 'पहलवानों की असली कसरत', face: 'baithak',
    moves: [['baithak', 'baithak_support', 'dand_knee', 'dand_incline'], ['baithak', 'dand', 'dand_knee', 'wall_sit'], ['baithak', 'dand', 'sapate', 'wall_sit'], ['baithak', 'hanuman_dand', 'dand', 'sapate']] },
  { id: 'core', hi: 'पेट और कमर', en: 'Core', eq: 'none', desc: 'प्लैंक, ब्रिज और पेट के मूव', face: 'plank',
    moves: [['plank', 'hollow', 'bridge'], ['side_plank', 'plank', 'leg_raise', 'bridge'], ['side_plank', 'plank', 'leg_raise', 'hollow', 'bridge'], ['side_plank', 'plank', 'leg_raise', 'hollow', 'bridge']] },
  { id: 'legs', hi: 'पैर और दम', en: 'Legs and stamina', eq: 'none', desc: 'बैठक, वॉल सिट और रस्सी कूद', face: 'wall_sit',
    moves: [['baithak_support', 'shadow_footwork', 'wall_sit', 'bridge'], ['baithak', 'skipping', 'wall_sit', 'bridge'], ['baithak', 'skipping', 'shadow_footwork', 'wall_sit', 'bridge'], ['baithak', 'skipping', 'shadow_footwork', 'wall_sit', 'bridge']] },
  { id: 'mobility', hi: 'लचीलापन', en: 'Mobility', eq: 'none', desc: 'हल्का दिन: खिंचाव और सूर्य नमस्कार', face: 'surya', light: true,
    moves: [['mobility_flow', 'surya'], ['mobility_flow', 'surya'], ['mobility_flow', 'surya', 'bridge'], ['mobility_flow', 'surya', 'bridge']] },
  { id: 'clubs', hi: 'क्लब / जोड़ी', en: 'Indian clubs', eq: 'club', desc: 'कंधे और कलाई, हल्के क्लब से', face: 'club_circle',
    moves: [['club_circle', 'club_pendulum'], ['club_circle', 'club_pendulum', 'club_mills', 'club_side_circles'], ['club_circle', 'club_mills', 'club_cast', 'club_alt'], ['club_circle', 'club_mills', 'club_cast', 'flow_clubs']] },
  { id: 'gada', hi: 'गदा', en: 'Gada', eq: 'gada', desc: 'हनुमान गदा के झूले और 360', face: 'gada_360',
    moves: [['gada_hold', 'gada_pendulum', 'plank'], ['gada_pendulum', 'gada_1020', 'gada_360', 'plank'], ['gada_1020', 'gada_360', 'gada_squat', 'plank'], ['gada_360', 'gada_squat', 'flow_gada', 'gada_lunge', 'plank']] },
  { id: 'karla', hi: 'करलाकट्टई', en: 'Karlakattai style', eq: 'karla', desc: 'दक्षिण के क्लब स्विंग', face: 'karla_shoulder',
    moves: [['karla_shoulder', 'baithak'], ['karla_shoulder', 'karla_across', 'baithak'], ['karla_shoulder', 'karla_across', 'karla_overhead', 'baithak'], ['karla_shoulder', 'karla_across', 'karla_overhead', 'baithak']] },
  { id: 'mudgar', hi: 'मुगदर', en: 'Mudgar', eq: 'mudgar', min: 2, desc: 'पीठ, कंधे और पकड़', face: 'mudgar_single',
    moves: [null, ['mudgar_hold', 'mudgar_pendulum', 'mudgar_single', 'baithak'], ['mudgar_single', 'mudgar_alt', 'mudgar_squat', 'baithak'], ['mudgar_single', 'mudgar_alt', 'mudgar_double', 'mudgar_squat']] },
  { id: 'samtola', hi: 'समतोला', en: 'Samtola', eq: 'samtola', min: 2, desc: 'लकड़ी के बारबेल से पूरा शरीर', face: 'samtola_press',
    moves: [null, ['samtola_squat', 'samtola_side_swing', 'samtola_press', 'samtola_deadlift', 'samtola_row'], ['samtola_front_squat', 'samtola_swing', 'samtola_press', 'samtola_row', 'samtola_lunge', 'samtola_clean_press'], ['samtola_front_squat', 'samtola_swing_squat', 'samtola_deadlift', 'samtola_clean_press', 'samtola_pullover']] },
  { id: 'samtola_swing', hi: 'समतोला स्विंग', en: 'Samtola swings', eq: 'samtola', min: 2, desc: 'घुमाना और दाएँ-बाएँ: कंधे, कमर और दम', face: 'samtola_swing',
    moves: [null, ['samtola_side_swing', 'samtola_overhead_sway', 'samtola_swing', 'samtola_side_bend'], ['samtola_side_swing', 'samtola_swing', 'samtola_swing_half', 'samtola_halo', 'samtola_twist'], ['samtola_swing', 'samtola_swing_half', 'samtola_swing_squat', 'samtola_halo', 'samtola_twist']] },
];
const WARM = ['warm_neck', 'warm_shoulder', 'warm_wrist', 'warm_hip', 'warm_ankle', 'warm_arms'];
export const programOf = (id) => PROGRAMS.find(p => p.id === id);

// Suggested workout: take turns between the body-weight programmes plus any equipment programme the user has done
// before (so nobody is asked what they own). Longest-not-done first; a finished programme is not suggested twice a day.
export function suggested() {
  const ss = mine(), last = (id) => ss.reduce((a, s, i) => (s.day === id && !s.stopped ? i + 1 : a), 0);
  const used = new Set(ss.map(s => (programOf(s.day) || {}).eq)); // equipment, so its other programmes join too
  const pool = PROGRAMS.filter(p => (p.eq === 'none' || used.has(p.eq)) && level() >= (p.min || 1));
  return pool.reduce((b, p) => (last(p.id) < last(b.id) ? p : b));
}

// target reps (or seconds) for a move: adds reps slowly after clean sets, backs off after poor ones
export function repsFor(mv, lv = level()) {
  if (mv.kind === 'hold' || mv.mode === 'timer') return (mv.secs || [30, 40, 45, 60])[lv - 1];
  const base = mv.reps[lv - 1], pr = AK.prog[mv.id];
  return pr ? Math.max(Math.ceil(base * 0.6), base + (pr.adj || 0)) : base;
}
// The same move without the camera: a guided timer (used when the camera is off, blocked or not wanted).
export function noCam(mv, target) {
  const secs = mv.kind === 'hold' || mv.mode === 'timer' ? target : Math.round(target * (mv.tempo || 2.5) * 1.2 / 5) * 5;
  return { mv: { ...mv, mode: 'timer', offCam: true }, target: secs };
}
const item = (id, o) => ({ mv: MOVES[id], sets: 1, target: MOVES[id].secs[0], rest: 0, warm: true, ...o });
function finishPlan(plan, camera) {
  if (!camera) plan.items = plan.items.map(it => ({ ...it, ...noCam(it.mv, it.target) }));
  return plan;
}
export function buildProgram(id, opt = {}) {
  const P = programOf(id), lv = Math.max(P.min || 1, opt.level || level()), pains = recentPain(), sets = P.light ? 1 : setsFor(lv);
  const bad = (mv) => pains.some(k => PAIN_AVOID[k] && PAIN_AVOID[k](mv));
  const ids = P.moves[lv - 1], keep = ids.filter(k => !bad(MOVES[k])), skipped = ids.filter(k => bad(MOVES[k]));
  const items = [
    ...WARM.map(k => item(k)),
    ...keep.map(k => ({ mv: MOVES[k], sets, target: repsFor(MOVES[k], lv), rest: MOVES[k].eq === 'none' ? 40 : 60, dir: AK.dir[k] || 1 })),
    item('cool_stretch'),
  ];
  return finishPlan({ day: { id: P.id, title: P.en, thi: P.hi }, items, main: keep.length, skipped, lv, easy: pains.length > 0 }, opt.camera !== false);
}
export function buildSingle(id, opt = {}) {
  const mv = MOVES[id], lv = Math.max(level(), mv.lvl || 1);
  const warm = mv.eq !== 'none' ? ['warm_shoulder', 'warm_wrist', 'warm_arms'].map(k => item(k)) : [];
  const items = [...warm, { mv, sets: mv.offCam || mv.group ? 1 : setsFor(level()), target: mv.offCam ? 30 * 60 : repsFor(mv, lv), rest: mv.eq === 'none' ? 40 : 60, dir: AK.dir[id] || 1 }];
  return finishPlan({ day: { id: 'single', title: mv.name, thi: mv.hi }, items, main: 1, skipped: [], lv: level(), easy: recentPain().length > 0 }, opt.camera !== false);
}
export function planSecs(plan) {
  return plan.items.reduce((a, it) => {
    const mv = it.mv, one = mv.kind === 'hold' || mv.mode === 'timer' ? it.target : it.target * (mv.tempo || 2.5) * 1.15;
    return a + it.sets * (one + 5) + (it.sets - 1) * it.rest + (it.warm ? 0 : 20);
  }, 0);
}

// ---------- saving a session ----------
export function saveSession(rec) {
  const s = { d: today(), t: Date.now(), day: rec.day, name: rec.name, mins: Math.max(1, Math.round(rec.secs / 60)), moves: rec.moves, stopped: !!rec.stopped, lv: rec.lv, who: AK.name, kg: { ...(AK.kg || {}) } };
  AK.sessions.push(s); if (AK.sessions.length > 400) AK.sessions.shift();
  for (const [id, x] of Object.entries(rec.moves)) {
    const mv = MOVES[id]; if (!mv || mv.kind === 'hold' || mv.mode === 'timer') continue;
    const sets = x.sets.filter(q => !q.timer); if (!sets.length) continue;
    const f = sets.reduce((a, q) => a + q.form, 0) / sets.length, hit = sets.every(q => q.reps >= q.target);
    const pr = AK.prog[id] = AK.prog[id] || { adj: 0 };
    if (f >= 0.8 && hit) pr.adj = Math.min(5, (pr.adj || 0) + 1);
    else if (f < 0.6) pr.adj = Math.max(-3, (pr.adj || 0) - 1);
    if (mv.altDir) AK.dir[id] = -(AK.dir[id] || 1); // gada / mudgar 360: change direction next time
  }
  saveAK();
  return s;
}

// ---------- progress ----------
export function weekStart(now = new Date()) { const m = new Date(now); m.setDate(now.getDate() - ((now.getDay() + 6) % 7)); return m; }
// muscles trained this week (Mon–Sun) → load per muscle (for the body map)
export function weekLoad() {
  const from = today(weekStart()), load = {};
  for (const s of mine()) {
    if (s.d < from) continue;
    for (const [id, x] of Object.entries(s.moves || {})) {
      const mv = MOVES[id]; if (!mv || !mv.mus) continue;
      const n = x.sets.length;
      for (const k of mv.mus.p) load[k] = (load[k] || 0) + n;
      for (const k of mv.mus.s) load[k] = (load[k] || 0) + n * 0.5;
      for (const k of mv.mus.t || []) load[k] = (load[k] || 0) + n * 0.2;
    }
  }
  return load;
}
export function rolesOf(load) {
  const r = {};
  for (const [k, v] of Object.entries(load)) r[k] = v >= 6 ? 'p' : v >= 2.5 ? 's' : v > 0 ? 't' : null;
  return r;
}
// days trained in a row; one rest day in between does not break it
export function streak() {
  const days = new Set(mine().map(s => s.d)), d = new Date(); let n = 0, gap = 0;
  for (let i = 0; i < 400; i++) {
    if (days.has(today(d))) { n++; gap = 0; } else if (i > 0 && ++gap > 1) break;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
