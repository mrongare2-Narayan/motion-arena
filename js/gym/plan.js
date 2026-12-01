// Motion Arena – Virtual Gym: workout days, plan builder, auto-progression, profile, history, XP & analytics.
import { LIB, targetOf } from './library.js';

// ---------------- profile (saved on this device) ----------------
const PDEF = { level: 2, equip: 'dumbbell', kg: 70, sets: 0, rest: 0, warm: true, custom: [] };
export const GP = (() => { try { return { ...PDEF, ...JSON.parse(localStorage.getItem('ma_gymp') || '{}') }; } catch (e) { return { ...PDEF }; } })();
export function saveGP() { try { localStorage.setItem('ma_gymp', JSON.stringify(GP)); } catch (e) { } }
export const LEVEL_NAMES = [['Beginner', 'शुरुआती'], ['Intermediate', 'मध्यम'], ['Advanced', 'एडवांस']];

// ---------------- workout days ----------------
// list items: id | [id, {sets, bw: bodyweight swap, lvl: min level, beg: beginner swap}]
// style: 'sets' = all sets of one exercise, then the next · 'circuit' = one round of everything, repeat
export const DAYS = [
  { id: 'chest', name: 'Chest Day', hi: 'छाती', icon: '🫀', color: '#ff6b6b', style: 'sets', list: [['pushup', { beg: 'kneePushup' }], ['floorPress', { bw: 'inclinePushup' }], 'inclinePushup', ['diamondPushup', { lvl: 3 }], 'plank'] },
  { id: 'shoulder', name: 'Shoulder Day', hi: 'कंधे', icon: '🏋️', color: '#ffa94d', style: 'sets', list: ['shoulderPress', 'lateralRaise', 'frontRaise', ['uprightRow', { lvl: 2 }], ['pikePushup', { lvl: 3 }], 'pullApart'] },
  { id: 'back', name: 'Back Day', hi: 'पीठ', icon: '🦾', color: '#4dabf7', style: 'sets', list: ['bentRow', ['rdl', { bw: 'goodMorning' }], 'pullApart', 'superman', ['deadlift', { lvl: 3, bw: null }]] },
  { id: 'arms', name: 'Arm Day', hi: 'हाथ', icon: '💪', color: '#e599f7', style: 'sets', list: ['curl', 'overheadExt', 'hammerCurl', ['dips', { lvl: 2 }], 'kickback', ['diamondPushup', { lvl: 3 }]] },
  { id: 'legs', name: 'Leg Day', hi: 'पैर', icon: '🦵', color: '#69db7c', style: 'sets', list: ['squat', 'lunge', ['sumoSquat', { lvl: 2 }], 'sideLunge', 'bridge', 'calfRaise', 'wallSit'] },
  { id: 'core', name: 'Core Day', hi: 'पेट', icon: '🔥', color: '#ffd43b', style: 'sets', list: ['crunch', ['legRaise', { lvl: 2 }], 'russianTwist', 'mountainClimber', 'plank', ['sidePlank', { lvl: 2 }], 'standingCrunch'] },
  { id: 'full', name: 'Full Body', hi: 'पूरा शरीर', icon: '🏆', color: '#22e3ff', style: 'sets', list: ['squat', ['pushup', { beg: 'kneePushup' }], 'bentRow', 'shoulderPress', 'lunge', 'plank'] },
  { id: 'cardio', name: 'Cardio', hi: 'कार्डियो', icon: '❤️', color: '#ff8787', style: 'circuit', rounds: [2, 3, 3], list: ['jacks', 'highKnees', 'punches', 'buttKicks', 'standingCrunch', 'uppercut'] },
  { id: 'hiit', name: 'HIIT', hi: 'हिट', icon: '⚡', color: '#fcc419', style: 'circuit', timed: true, rounds: [2, 3, 4], work: [20, 30, 40], restW: [25, 15, 15], list: ['jacks', ['jumpSquat', { beg: 'squat' }], 'mountainClimber', ['burpee', { beg: 'standingCrunch' }], 'highKnees', 'punches'] },
  { id: 'fatloss', name: 'Fat Loss', hi: 'वज़न घटाओ', icon: '🔥', color: '#ff922b', style: 'circuit', rounds: [2, 3, 3], restX: [20, 15, 10], list: ['jacks', 'squat', 'highKnees', ['pushup', { beg: 'kneePushup' }], 'mountainClimber', 'lunge', 'plank'] },
  { id: 'strength', name: 'Strength', hi: 'ताक़त', icon: '🦍', color: '#748ffc', style: 'sets', strength: true, list: ['squat', ['pushup', { beg: 'kneePushup' }], 'shoulderPress', 'bentRow', ['rdl', { bw: 'goodMorning' }], 'curl'] },
  { id: 'mobility', name: 'Mobility', hi: 'लचीलापन', icon: '🤸', color: '#74c0fc', style: 'flow', list: ['armCircles', 'shoulderRolls', 'hipCircles', 'torsoTwist', 'sideBend', 'goodMorning', 'sideLegRaise', 'reachUp', 'sideStretchL', 'sideStretchR', 'forwardFold', 'quadStretch'] },
  { id: 'recovery', name: 'Recovery', hi: 'आराम दिवस', icon: '🌿', color: '#8ce99a', style: 'flow', list: ['breathe', 'march', 'shoulderRolls', 'hipCircles', 'reachUp', 'sideStretchL', 'sideStretchR', 'forwardFold', 'breathe'] },
];
export const dayById = (id) => id === 'custom' ? customDay() : DAYS.find(d => d.id === id);
export function customDay() {
  return { id: 'custom', name: 'My Workout', hi: 'मेरा वर्कआउट', icon: '⭐', color: '#ffe066', style: 'sets', custom: true, list: GP.custom.map(c => [c.ex, { sets: c.sets, reps: c.reps }]) };
}

// ---------------- auto progression ----------------
// After each workout: aced every set with good form → +1 step next time. Struggled → −1 step (and a bit more rest).
export function adjOf(id) { const h = hist(); return (h.prog[id] || {}).adj || 0; }
const stepOf = (e) => e.type === 'reps' ? (e.reps[1] >= 20 ? 2 : 1) : 5;
export function adjustedTarget(e, lv) {
  const base = targetOf(e, lv), a = adjOf(e.id), st = stepOf(e);
  return Math.max(Math.round(base * 0.5), Math.min(Math.round(base * 1.6), base + a * st));
}

// ---------------- build a plan ----------------
// step: { ex, set, sets, target, unit: 'reps' | 'secs', rest (after), phase: 'warm' | 'main' | 'cool', round }
const WARM = [['march', 30], ['armCircles', 20], ['hipCircles', 20]], COOL = [['reachUp', 15], ['sideStretchL', 15], ['sideStretchR', 15], ['forwardFold', 20]];
export function resolveList(day, lv = GP.level, equip = GP.equip) {
  const out = [];
  for (const it of day.list) {
    let [id, o] = Array.isArray(it) ? it : [it, {}];
    if (o.lvl && lv < o.lvl && !day.custom) continue;
    if (o.beg && lv === 1) id = o.beg;
    if (equip === 'none' && 'bw' in o) { if (!o.bw) continue; id = o.bw; }
    if (!LIB[id] || out.some(x => x.id === id && !day.custom && day.style !== 'flow')) continue;
    out.push({ id, o });
  }
  return out;
}
export function buildPlan(day, edits = {}, lv = GP.level, equip = GP.equip) {
  const steps = [], items = resolveList(day, lv, equip);
  const setsDef = GP.sets || (day.strength ? [3, 4, 5] : [2, 3, 4])[lv - 1];
  const restDef = GP.rest || (day.strength ? [75, 90, 90] : [45, 40, 35])[lv - 1] + (edits.restAdd || 0);
  const tgt = (e) => edits[e.id] != null ? edits[e.id] : (day.timed ? day.work[lv - 1] : adjustedTarget(e, lv));
  const unit = (e) => e.type === 'reps' && !day.timed ? 'reps' : 'secs';
  if (GP.warm && day.style !== 'flow') { WARM.forEach(([id, s]) => steps.push({ ex: id, target: s, unit: 'secs', rest: 0, phase: 'warm', set: 1, sets: 1 })); steps[steps.length - 1].rest = 10; }
  if (day.style === 'sets') {
    items.forEach(({ id, o }) => {
      const e = LIB[id], n = (day.custom && o.sets) || setsDef, t = day.custom && o.reps && edits[id] == null ? o.reps : tgt(e);
      for (let k = 1; k <= n; k++) steps.push({ ex: id, set: k, sets: n, target: t, unit: unit(e), rest: k < n ? restDef : Math.round(restDef * 1.3), phase: 'main' });
    });
  } else if (day.style === 'circuit') {
    const R = edits.rounds || GP.sets || day.rounds[lv - 1], rx = day.timed ? day.restW[lv - 1] : (day.restX || [25, 20, 15])[lv - 1];
    for (let r = 1; r <= R; r++) items.forEach(({ id }, i) => {
      const e = LIB[id], t = e.type === 'hold' ? targetOf(e, lv) : tgt(e);
      steps.push({ ex: id, set: r, sets: R, round: r, target: t, unit: unit(e), rest: i === items.length - 1 ? (r < R ? 60 : 0) : rx, phase: 'main' });
    });
  } else { // flow: follow-along / holds back to back
    items.forEach(({ id }) => { const e = LIB[id]; steps.push({ ex: id, set: 1, sets: 1, target: edits[id] ?? (e.type === 'reps' ? Math.round(targetOf(e, 1) * 0.8) : targetOf(e, lv)), unit: e.type === 'reps' ? 'reps' : 'secs', rest: 5, phase: 'main' }); });
  }
  if (steps.length) steps[steps.length - 1].rest = 10;
  if (GP.warm && day.style !== 'flow') COOL.forEach(([id, s]) => steps.push({ ex: id, target: s, unit: 'secs', rest: 0, phase: 'cool', set: 1, sets: 1 }));
  return { day, steps, lv, items: items.map(x => x.id), secs: planSeconds(steps) };
}
export function stepSecs(s) { const e = LIB[s.ex]; return s.unit === 'reps' ? s.target * (e.per || 0.9) * 2.6 : s.target; }
export function planSeconds(steps) { return steps.reduce((a, s) => a + stepSecs(s) + (s.rest || 0) + 3, 0); }
// single exercise: one set (or a 60 s challenge)
export function singlePlan(id, mode = 'set', lv = GP.level) {
  const e = LIB[id], day = { id: 'single', name: e.name, hi: e.hi, icon: e.icon, color: '#ffa94d', style: 'sets', list: [id] };
  const st = mode === 'challenge' ? { ex: id, set: 1, sets: 1, target: e.type === 'hold' ? 999 : 60, unit: 'secs', challenge: true, rest: 0, phase: 'main' }
    : { ex: id, set: 1, sets: 1, target: adjustedTarget(e, lv), unit: e.type === 'reps' ? 'reps' : 'secs', rest: 0, phase: 'main' };
  return { day, steps: [st], lv, items: [id], secs: planSeconds([st]), single: true };
}
// suggest today's day: the muscle group trained least recently (simple weekly split)
export function suggestDay() {
  const h = hist(), last = {};
  for (const s of h.sessions) if (s.day) last[s.day] = Math.max(last[s.day] || 0, s.t);
  const order = ['full', 'legs', 'chest', 'back', 'shoulder', 'arms', 'core', 'cardio', 'hiit'];
  const today = new Date().toISOString().slice(0, 10);
  if (h.sessions.some(s => s.d === today && s.day && !['mobility', 'recovery'].includes(s.day))) return 'mobility';
  return order.slice().sort((a, b) => (last[a] || 0) - (last[b] || 0))[0];
}

// ---------------- history, XP & personal bests ----------------
const HDEF = () => ({ v: 1, xp: 0, sessions: [], pb: {}, prog: {} });
let H = null;
export function hist() { if (H) return H; try { H = { ...HDEF(), ...JSON.parse(localStorage.getItem('ma_gym') || '{}') }; } catch (e) { H = HDEF(); } return H; }
function saveH() { try { localStorage.setItem('ma_gym', JSON.stringify(H)); } catch (e) { } }
export const levelOf = (xp) => { let lv = 1, need = 300, left = xp; while (left >= need) { left -= need; lv++; need = Math.round(need * 1.25); } return { lv, cur: left, need }; };
export const kcalOf = (met, secs, kg = GP.kg) => met * kg * secs / 3600;
// rec: { day, mins, secs, kcal, pts, ex: { id: { sets: [summary...], target } } } — saves, updates PBs & progression, returns notes
export function saveSession(rec, lv) {
  const h = hist(), notes = [], d = new Date();
  let reps = 0, good = 0, att = 0, formSum = 0, formN = 0; const muscles = {};
  for (const [id, x] of Object.entries(rec.ex)) {
    const e = LIB[id]; if (!e || e.type === 'time') continue;
    const best = Math.max(...x.sets.map(s => e.type === 'hold' ? Math.round(s.hold) : s.reps));
    for (const s of x.sets) { reps += s.reps; good += s.good; att += s.att; if (s.att || s.hold) { formSum += s.form; formN++; } }
    for (const k of e.mus.p) muscles[k] = (muscles[k] || 0) + x.sets.length;
    for (const k of e.mus.s) muscles[k] = (muscles[k] || 0) + x.sets.length * 0.5;
    const pb = h.pb[id];
    if (best > 0 && (!pb || best > pb.v)) { if (pb) notes.push(`🏅 New record: ${e.name} ${best}${e.type === 'hold' ? ' s' : ' reps'} (was ${pb.v})`); h.pb[id] = { v: best, d: d.toISOString().slice(0, 10) }; }
    // progression (only for planned sets with a rep / time target)
    if (x.target && !rec.challenge) {
      const done = x.sets.map(s => (e.type === 'hold' ? s.hold : s.reps) / x.target), form = x.sets.reduce((a, s) => a + s.form, 0) / x.sets.length;
      const pr = h.prog[id] || { adj: 0 };
      if (done.every(k => k >= 1) && form >= 0.8) { if (pr.adj < 6) { pr.adj++; notes.push(`⬆ ${e.name}: next time a bit more (great form!)`); } }
      else if (done.reduce((a, b) => a + b, 0) / done.length < 0.6 || form < 0.5) { if (pr.adj > -4) { pr.adj--; notes.push(`⬇ ${e.name}: next time a bit easier – focus on form`); } }
      h.prog[id] = pr;
    }
  }
  const form = formN ? formSum / formN : 0;
  const s = { t: Date.now(), d: d.toISOString().slice(0, 10), day: rec.day, name: rec.name, secs: Math.round(rec.secs), kcal: Math.round(rec.kcal), pts: Math.round(rec.pts), reps, good, att, form: Math.round(form * 100), muscles, lv };
  h.sessions.push(s); if (h.sessions.length > 400) h.sessions.splice(0, h.sessions.length - 400);
  const before = levelOf(h.xp).lv; h.xp += s.pts; const after = levelOf(h.xp).lv;
  if (after > before) notes.unshift(`🎉 LEVEL UP! You are now Level ${after}`);
  saveH();
  // keep the old exercise streak (home screen) going
  try { const f = JSON.parse(localStorage.getItem('ma_fit') || '{}'); f.done = (f.done || 0) + 1; f.days = f.days || {}; f.days[s.d] = true; f.mins = (f.mins || 0) + Math.round(s.secs / 60); localStorage.setItem('ma_fit', JSON.stringify(f)); } catch (e) { }
  return { s, notes };
}
export function gymStreak() {
  const ds = new Set(hist().sessions.map(s => s.d)); let n = 0; const d = new Date();
  try { const f = JSON.parse(localStorage.getItem('ma_fit') || '{}'); for (const k in f.days || {}) ds.add(k); } catch (e) { }
  if (!ds.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (ds.has(d.toISOString().slice(0, 10))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
// totals for a period: 'day' | 'week' | 'month' | 'all'
export function totals(period) {
  const h = hist(), now = new Date(), from = new Date(now);
  if (period === 'day') from.setHours(0, 0, 0, 0); else if (period === 'week') from.setDate(now.getDate() - 6); else if (period === 'month') from.setDate(now.getDate() - 29); else from.setTime(0);
  if (period !== 'day') from.setHours(0, 0, 0, 0);
  const ss = h.sessions.filter(s => s.t >= from.getTime());
  const o = { n: ss.length, secs: 0, kcal: 0, reps: 0, good: 0, att: 0, pts: 0, form: 0, muscles: {} };
  let fN = 0;
  for (const s of ss) { o.secs += s.secs; o.kcal += s.kcal; o.reps += s.reps; o.good += s.good; o.att += s.att; o.pts += s.pts; if (s.form) { o.form += s.form; fN++; } for (const k in s.muscles) o.muscles[k] = (o.muscles[k] || 0) + s.muscles[k]; }
  o.form = fN ? Math.round(o.form / fN) : 0;
  return o;
}
export function daily(n = 14) {
  const h = hist(), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); const k = d.toISOString().slice(0, 10);
    const ss = h.sessions.filter(s => s.d === k);
    out.push({ k, label: d.toLocaleDateString('en-IN', { weekday: 'narrow' }), mins: ss.reduce((a, s) => a + s.secs, 0) / 60, form: ss.length ? ss.reduce((a, s) => a + (s.form || 0), 0) / ss.length : 0 });
  }
  return out;
}
