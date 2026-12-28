// Akhada – the training log: how many kg were moved, how many rotations / reps, per day.
// kg comes from the weight the user typed in (AK.kg, one piece). Reps come from the camera. Without the camera only the time is known,
// so the count is worked out from the coach's speed and always marked as "about" (est: true).
import { _t } from './i18n.js';
import { MOVES } from './moves.js';
import { AK, saveAK, today, mine } from './plan.js';
import { cycle3 } from './motion3.js';

export const TIMER_SPEED = 0.8; // how fast the man on the screen moves during timer sets (session.js uses the same number)
// swings counted as rotations, and how many of them one round of the 3D motion holds
const ROT = { gada_360: 1, gada_1020: 2, flow_gada: 1, mudgar_single: 1, mudgar_alt: 2, mudgar_circle_in: 1, mudgar_circle_out: 1, mudgar_double: 1, club_circle: 2, club_mills: 2, club_front_circles: 1, club_side_circles: 2, club_parallel: 1, club_alt: 1, club_cast: 2, flow_clubs: 4, samtola_halo: 1, samtola_swing: 2, samtola_swing_half: 2, samtola_swing_squat: 2, karla_shoulder: 2, karla_across: 1, karla_overhead: 1 };
const PER_CYCLE = { ...ROT, gada_lunge: 2, samtola_lunge: 2, samtola_twist: 2, samtola_side_bend: 2, samtola_side_swing: 2, samtola_overhead_sway: 2, gada_pendulum: 1, mudgar_pendulum: 1 };
const PAIR = ['mudgar_double', 'club_pendulum', 'club_front_circles', 'club_parallel', 'club_alt']; // both pieces move together
export const isRot = (id) => !!ROT[id];
export const pieces = (id) => (PAIR.includes(id) ? 2 : 1);
export const kgOf = (eq) => (eq && eq !== 'none' ? +(AK.kg || {})[eq] || 0 : 0);
export const KG_STEP = { club: 0.5, karla: 0.5, mudgar: 0.5, gada: 0.5, samtola: 1 }, KG_START = { club: 1, karla: 2, mudgar: 3, gada: 3, samtola: 5 };
export function setKg(eq, kg) { AK.kg = { ...(AK.kg || {}), [eq]: Math.max(0, Math.min(60, Math.round(kg * 2) / 2)) }; saveAK(); }

// weights typed in after the workout: complete today's entries that had none
export function fillKg() { for (const s of mine()) if (s.d === today()) for (const l of linesOf(s)) if (l.mv.eq !== 'none' && !l.kg && kgOf(l.mv.eq)) s.kg = { ...(s.kg || {}), [l.mv.eq]: kgOf(l.mv.eq) }; saveAK(); }

const NOLOG = (mv) => !mv || mv.sec.includes('recovery') && mv.id !== 'surya' && mv.id !== 'walk' && mv.id !== 'bridge';
// one saved workout → its lines
export function linesOf(s) {
  const out = [];
  for (const [id, x] of Object.entries(s.moves || {})) {
    const mv = MOVES[id]; if (NOLOG(mv)) continue; const l = { id, mv, reps: 0, est: false, secs: 0, rot: isRot(id), kg: mv.eq === 'none' ? 0 : +(s.kg || {})[mv.eq] || 0, sets: x.sets.length };
    for (const q of x.sets) {
      if (mv.kind === 'hold' || mv.offCam) { l.secs += q.hold || q.secs || 0; l.hold = true; }
      else if (q.timer) { l.secs += q.secs || 0; l.est = true; l.reps += Math.floor((q.secs || 0) * TIMER_SPEED / cycle3(id)) * (PER_CYCLE[id] || 1); }
      else l.reps += q.reps || 0;
    }
    l.vol = l.hold ? 0 : l.reps * l.kg * pieces(id); out.push(l);
  }
  return out;
}
export function totals(sessions) {
  const t = { kg: 0, rot: 0, reps: 0, mins: 0, est: false, noKg: false };
  for (const s of sessions) { t.mins += s.manual ? 0 : s.mins || 0; for (const l of linesOf(s)) { t.kg += l.vol; if (l.rot) t.rot += l.reps; else t.reps += l.hold ? 0 : l.reps; if (l.est && l.reps) t.est = true; if (l.mv.eq !== 'none' && !l.kg && l.reps) t.noKg = true; } }
  return t;
}
export function byDay(sessions) { const m = new Map(); for (const s of sessions) { if (!m.has(s.d)) m.set(s.d, []); m.get(s.d).push(s); } return [...m.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)); }
// something done away from the app, typed in by hand
export function addManual(id, reps, kg) {
  const mv = MOVES[id]; if (!mv || !(reps > 0)) return null;
  const s = { d: today(), t: Date.now(), day: 'manual', name: _t('खुद लिखा'), who: AK.name, mins: 0, manual: true, moves: { [id]: { sets: [{ reps: Math.round(reps), form: 1, target: 0, typed: true }] } }, kg: mv.eq !== 'none' ? { [mv.eq]: kg } : {}, stopped: false, lv: AK.level };
  AK.sessions.push(s); saveAK(); return s;
}
export const num = (n) => (Math.round(n * 10) / 10).toLocaleString('en-IN');
