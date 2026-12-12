// Akhada – saved data, levels, weekly plan and the smart coach (evening check-in → today's load).
// Everything is stored on this device (localStorage 'ma_akhada'). Nothing leaves the phone.
import { MOVES, LEVELS } from './moves.js';
import './library2.js';

const KEY = 'ma_akhada';
const DEF = () => ({ start: null, mute: false, marker: null, mudgarEach: 4.5, sessions: [], body: [], prog: {}, checkin: null, pain: [], earned: 1, dir: {}, model: 'auto' });
export const AK = (() => { try { return { ...DEF(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { return DEF(); } })();
export function saveAK() { try { localStorage.setItem(KEY, JSON.stringify(AK)); } catch (e) { } }

const DAY = 86400000;
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dateOf = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export function weekNo(now = new Date()) {
  if (!AK.start) return 1;
  return Math.max(1, Math.floor((dateOf(today(now)) - dateOf(AK.start)) / (7 * DAY)) + 1);
}
export function setWeek(n) { const d = new Date(); d.setDate(d.getDate() - (n - 1) * 7); AK.start = today(d); saveAK(); }
export const weekLevel = (w) => (w <= 2 ? 1 : w <= 6 ? 2 : w <= 10 ? 3 : 4);
export const setsFor = (w) => (w <= 2 ? 2 : w <= 6 ? 3 : 4);

// ---------- level unlocking: time AND good form AND no recent pain ----------
const recentPain = (days = 7) => AK.pain.some(p => (Date.now() - p.t) < days * DAY);
function avgForm(filter, n = 5) {
  const rows = [];
  for (const s of AK.sessions.slice().reverse()) for (const [id, x] of Object.entries(s.moves || {})) if (filter(id)) rows.push(...x.sets.map(q => q.form));
  const r = rows.slice(0, n * 3);
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
}
export function earnedLevel() {
  let lv = 1;
  const n = AK.sessions.length, f = avgForm(() => true);
  if (n >= 3 && f >= 0.7) lv = 2;
  if (n >= 8 && f >= 0.75) lv = 3;
  if (lv === 3 && avgForm(id => (MOVES[id] || {}).lvl === 3) >= 0.85) lv = 4;
  return lv;
}
export function level() {
  const w = weekNo(), byWeek = weekLevel(w);
  let lv = Math.min(byWeek, Math.max(AK.earned || 1, earnedLevel()));
  if (recentPain()) lv = Math.min(lv, Math.max(1, (AK.earned || 1) - 0)); // never move up while in pain
  return lv;
}
export function levelInfo() {
  const w = weekNo(), lv = level(), byWeek = weekLevel(w), e = earnedLevel();
  let why = '';
  if (byWeek > lv) why = e < byWeek ? `अगला लेवल: अच्छा फ़ॉर्म चाहिए (अभी ${Math.round(avgForm(() => true) * 100)}%)` : recentPain() ? 'दर्द की वजह से लेवल रुका है' : '';
  else if (lv < 4) why = `अगला लेवल हफ़्ता ${[0, 3, 7, 11][lv]} से (अच्छे फ़ॉर्म के साथ)`;
  return { lv, w, L: LEVELS[lv - 1], why };
}

// ---------- the weekly plan (evening 30–35 min; morning is gym) ----------
// Mon gada + core · Tue mudgar + legs · Wed light clubs + mobility · Thu samtola full body · Fri dand-baithak + karlakattai · Sat walk · Sun rest
export const WEEK = [
  { id: 'sun', name: 'Sunday', hi: 'रविवार', title: 'Rest day', thi: 'आराम का दिन', icon: '😴', rest: true },
  { id: 'mon', name: 'Monday', hi: 'सोमवार', title: 'Gada + Core', thi: 'गदा + पेट', icon: '🔨', color: '#e0a030' },
  { id: 'tue', name: 'Tuesday', hi: 'मंगलवार', title: 'Mudgar + Legs', thi: 'मुगदर + पैर', icon: '🏏', color: '#b0603a' },
  { id: 'wed', name: 'Wednesday', hi: 'बुधवार', title: 'Light clubs + Mobility', thi: 'हल्के क्लब + मोबिलिटी', icon: '🪵', color: '#d08a4a' },
  { id: 'thu', name: 'Thursday', hi: 'गुरुवार', title: 'Samtola full body', thi: 'समतोला – पूरा शरीर', icon: '🏋️', color: '#c9772f' },
  { id: 'fri', name: 'Friday', hi: 'शुक्रवार', title: 'Dand-baithak + Karlakattai', thi: 'दंड-बैठक + करलाकट्टई', icon: '🐍', color: '#e85a4f' },
  { id: 'sat', name: 'Saturday', hi: 'शनिवार', title: 'Walk 30 min', thi: '30 मिनट पैदल', icon: '🚶', walk: true },
];
// move lists per day and level (moves above the current level / week are skipped automatically)
const DAY_MOVES = {
  mon: { 1: ['club_circle', 'gada_hold', 'gada_pendulum', 'plank', 'hollow'], 2: ['club_circle', 'gada_pendulum', 'gada_1020', 'gada_360', 'plank', 'leg_raise'], 3: ['club_circle', 'gada_360', 'gada_squat', 'plank', 'leg_raise', 'side_plank'], 4: ['club_circle', 'gada_360', 'gada_lunge', 'flow_gada', 'plank', 'side_plank'] },
  tue: { 1: ['club_pendulum', 'baithak', 'wall_sit', 'bridge'], 2: ['mudgar_hold', 'mudgar_pendulum', 'mudgar_single', 'samtola_squat', 'baithak'], 3: ['mudgar_single', 'mudgar_alt', 'samtola_squat', 'samtola_lunge', 'baithak'], 4: ['mudgar_alt', 'mudgar_double', 'mudgar_squat', 'samtola_lunge', 'sapate'] },
  wed: { 1: ['club_circle', 'club_pendulum', 'mobility_flow'], 2: ['club_circle', 'club_pendulum', 'club_mills', 'mobility_flow'], 3: ['club_circle', 'club_mills', 'club_cast', 'mobility_flow'], 4: ['club_circle', 'club_mills', 'club_cast', 'flow_clubs', 'mobility_flow'] },
  thu: { 1: ['baithak', 'dand', 'plank', 'club_pendulum'], 2: ['samtola_deadlift', 'samtola_squat', 'samtola_press', 'samtola_row', 'plank'], 3: ['samtola_deadlift', 'samtola_front_squat', 'samtola_press', 'samtola_row', 'samtola_clean', 'plank'], 4: ['samtola_clean', 'samtola_front_squat', 'samtola_press', 'samtola_halo', 'samtola_twist', 'plank'] },
  fri: { 1: ['dand', 'baithak', 'karla_shoulder', 'shadow_footwork'], 2: ['dand', 'baithak', 'karla_shoulder', 'karla_across', 'skipping'], 3: ['dand', 'baithak', 'sapate', 'karla_shoulder', 'karla_across', 'karla_overhead'], 4: ['hanuman_dand', 'sapate', 'karla_shoulder', 'karla_across', 'karla_overhead', 'skipping'] },
};
const WARM = ['warm_neck', 'warm_shoulder', 'warm_wrist', 'warm_hip', 'warm_ankle', 'warm_arms'];
const COOL = ['cool_stretch'];

// body regions → moves that load them (used when pain is reported, or when the morning gym already loaded them)
const PAIN_AVOID = {
  shoulder: (mv) => mv.swing || /press|halo|cast|mill|clean|dand/.test(mv.id),
  elbow: (mv) => mv.eq === 'club' || mv.eq === 'mudgar' || mv.eq === 'gada' || /dand|press/.test(mv.id),
  back: (mv) => /deadlift|row|clean|gada|mudgar|twist|side_bend/.test(mv.id),
  knee: (mv) => /squat|baithak|lunge|sapate|wall_sit|skipping|footwork/.test(mv.id),
  wrist: (mv) => mv.eq !== 'none' || /dand|plank/.test(mv.id),
};
export const PAIN_NAMES = [['none', 'कोई दर्द नहीं'], ['shoulder', 'कंधा'], ['elbow', 'कोहनी'], ['back', 'कमर'], ['knee', 'घुटना'], ['wrist', 'कलाई']];
export const GYM_GROUPS = [
  ['chest', 'छाती', ['chest']], ['back', 'पीठ', ['lats', 'rhomboids', 'lowerBack']], ['shoulders', 'कंधे', ['frontDelt', 'sideDelt', 'rearDelt', 'traps']],
  ['arms', 'हाथ', ['biceps', 'triceps', 'forearms']], ['legs', 'पैर', ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors']], ['core', 'पेट', ['abs', 'obliques']],
];
export const SLEEP = [['good', 'अच्छी 😊'], ['ok', 'ठीक-ठाक 😐'], ['poor', 'खराब 😴']];

export const checkinToday = () => AK.checkin && AK.checkin.d === today() ? AK.checkin : null;
export function saveCheckin(c) { AK.checkin = { ...c, d: today() }; if (c.pain && c.pain !== 'none') AK.pain.push({ t: Date.now(), where: c.pain, from: 'checkin' }); saveAK(); }
export function logPain(where) { AK.pain.push({ t: Date.now(), where }); if (AK.pain.length > 60) AK.pain.shift(); saveAK(); }

// target reps for a move today (adds reps slowly, drops when form was poor)
export function repsFor(mv, lv) {
  const base = (mv.kind === 'hold' || mv.mode === 'timer') ? (mv.secs || [30, 40, 45, 60])[lv - 1] : mv.reps[lv - 1];
  const pr = AK.prog[mv.id];
  if (!pr || mv.kind === 'hold' || mv.mode === 'timer') return base;
  return Math.max(Math.ceil(base * 0.6), base + (pr.adj || 0));
}

// ---------- today's session ----------
export function dayOf(date = new Date()) { return WEEK[date.getDay()]; }
export function buildToday(dayId = dayOf().id, opt = {}) {
  const day = WEEK.find(d => d.id === dayId) || WEEK[1];
  const w = opt.week || weekNo(), lv = opt.level || level();
  const ci = opt.checkin !== undefined ? opt.checkin : checkinToday();
  const notes = [];
  if (day.rest) return { day, items: [], notes: ['आज आराम। शरीर आराम में ही बनता है। चाहो तो हल्की रिकवरी कर लो।'], w, lv };
  if (day.walk) return { day, items: MOVES.walk ? [{ mv: MOVES.walk, sets: 1, target: 30 * 60, rest: 0 }] : [], notes: ['आज सिर्फ़ 30 मिनट तेज़ पैदल चलो। कोई वज़न नहीं।'], w, lv };
  let ids = (DAY_MOVES[day.id] && (DAY_MOVES[day.id][lv] || DAY_MOVES[day.id][1])) || [];
  let sets = setsFor(w), repK = 1;
  // safety rules: weeks 1–2 clubs only (no mudgar), gada slow practice only
  ids = ids.filter(id => MOVES[id]).filter(id => {
    const mv = MOVES[id];
    if (w <= 2 && mv.eq === 'mudgar') return false;
    if ((mv.minWeek || 1) > w) return false;
    if ((mv.lvl || 1) > lv) return false;
    return true;
  });
  if (w <= 2 && day.id === 'tue' && !ids.includes('club_pendulum')) ids.unshift('club_pendulum');
  if (w <= 2) notes.push('हफ़्ता 1–2: सिर्फ़ क्लब, मुगदर नहीं। गदा सिर्फ़ धीरे अभ्यास।');
  let skip = [];
  if (ci) {
    if (ci.sleep === 'poor') { sets = Math.max(1, sets - 1); repK = 0.8; notes.push('नींद खराब थी – आज एक सेट कम और रेप थोड़े कम।'); }
    if (ci.pain && ci.pain !== 'none') {
      const bad = PAIN_AVOID[ci.pain] || (() => false);
      skip = ids.filter(id => bad(MOVES[id])); ids = ids.filter(id => !bad(MOVES[id]));
      sets = Math.max(1, sets - 1); repK = Math.min(repK, 0.8);
      notes.push(`${(PAIN_NAMES.find(p => p[0] === ci.pain) || [])[1] || ''} में दर्द – उसे लोड करने वाले मूव हटा दिए। तेज़ दर्द हो तो आज न करें, डॉक्टर से पूछें।`);
      if (!ids.length) ids = ['mobility_flow'].filter(id => MOVES[id]);
    }
  }
  const gymMus = new Set((ci && ci.gym || []).flatMap(g => (GYM_GROUPS.find(x => x[0] === g) || [0, 0, []])[2]));
  const items = [];
  for (const id of WARM) if (MOVES[id]) items.push({ mv: MOVES[id], sets: 1, target: MOVES[id].secs[0], rest: 0, warm: true });
  for (const id of ids) {
    const mv = MOVES[id];
    let s = mv.mode === 'timer' && mv.group === 'recovery' ? 1 : sets, k = repK, light = false;
    if (mv.mus && mv.mus.p.some(x => gymMus.has(x))) { s = Math.max(1, s - 1); k *= 0.75; light = true; }
    const tgt = mv.kind === 'hold' || mv.mode === 'timer' ? repsFor(mv, lv) : Math.max(3, Math.round(repsFor(mv, lv) * k));
    items.push({ mv, sets: s, target: tgt, rest: mv.eq === 'none' ? 40 : 60, light, dir: AK.dir[id] || 1 });
  }
  if (gymMus.size) notes.push('सुबह जिम में जो मांसपेशियाँ चलीं, उनके मूव आज हल्के रखे हैं।');
  for (const id of COOL) if (MOVES[id]) items.push({ mv: MOVES[id], sets: 1, target: MOVES[id].secs[0], rest: 0, warm: true });
  return { day, items, notes, w, lv, skip };
}
export function planSecs(plan) {
  return plan.items.reduce((a, it) => {
    const mv = it.mv, one = mv.kind === 'hold' || mv.mode === 'timer' ? it.target : it.target * (mv.tempo || 2.5) * 1.15;
    return a + it.sets * (one + 8) + (it.sets - 1) * it.rest + (it.warm ? 0 : 25);
  }, 0);
}

// ---------- saving a session ----------
export function saveSession(rec) {
  const s = { d: today(), t: Date.now(), day: rec.day, mins: Math.round(rec.secs / 60), moves: rec.moves, stopped: !!rec.stopped, lv: rec.lv };
  AK.sessions.push(s); if (AK.sessions.length > 400) AK.sessions.shift();
  // progression per move: good form → +1 rep next time (slowly, max +5); poor form → back off
  for (const [id, x] of Object.entries(rec.moves)) {
    const mv = MOVES[id]; if (!mv || mv.kind === 'hold' || mv.mode === 'timer') continue;
    const f = x.sets.reduce((a, q) => a + q.form, 0) / Math.max(1, x.sets.length);
    const hit = x.sets.every(q => q.reps >= q.target);
    const pr = AK.prog[id] = AK.prog[id] || { adj: 0 };
    if (f >= 0.8 && hit) pr.adj = Math.min(5, (pr.adj || 0) + 1);
    else if (f < 0.6) pr.adj = Math.max(-3, (pr.adj || 0) - 1);
    pr.form = f; pr.d = s.d;
    if (mv.altDir) AK.dir[id] = -(AK.dir[id] || 1); // gada / mudgar 360: change direction next time
  }
  AK.earned = Math.max(AK.earned || 1, earnedLevel());
  saveAK();
  return s;
}
export function logBody(kg, waist) {
  const d = today(), cur = AK.body.find(b => b.d === d);
  if (cur) { if (kg) cur.kg = kg; if (waist) cur.waist = waist; } else AK.body.push({ d, kg: kg || null, waist: waist || null });
  saveAK();
}
export const lastBody = () => { const kg = [...AK.body].reverse().find(b => b.kg), w = [...AK.body].reverse().find(b => b.waist); return { kg: kg ? kg.kg : 75, waist: w ? w.waist : 85 }; };

// muscles trained this week (Mon–Sun) → load per muscle (for the body map)
export function weekLoad() {
  const now = new Date(), mon = new Date(now); mon.setDate(now.getDate() - ((now.getDay() + 6) % 7)); const from = today(mon);
  const load = {};
  for (const s of AK.sessions) {
    if (s.d < from) continue;
    for (const [id, x] of Object.entries(s.moves || {})) {
      const mv = MOVES[id]; if (!mv || !mv.mus) continue;
      const n = x.sets.length;
      for (const k of mv.mus.p) load[k] = (load[k] || 0) + n * 1;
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
export function streak() {
  const days = new Set(AK.sessions.map(s => s.d)); let n = 0; const d = new Date();
  if (!days.has(today(d))) d.setDate(d.getDate() - 1);
  while (days.has(today(d)) || d.getDay() === 0) { if (days.has(today(d))) n++; d.setDate(d.getDate() - 1); if (n > 400) break; }
  return n;
}
