// Akhada – how every move is really done, in 3D. One list of key poses per move; body3d.js joins them into smooth motion.
//   d   seconds to the next key           s   which teaching step (moves.js "steps") this key belongs to
//   L,R hand (palm) from the middle of the shoulders [right, up, forward], turned with the chest; W: true = measured in the room instead
//   Lp,Rp where the elbow points          u / ul / ur  direction of the club from the fist to its tip (room axes)
//   hip [x, height, z]  lean / tilt / turn of the chest in degrees   lf,rf  foot [x, lift, z]   lh,rh  heel lift 0..1.5
// flow: the hands never stop (swings). Otherwise every key is reached softly, like a controlled lift.
// yaw: the best camera angle to learn the move (0 = front, 90 = from the side).
import { norm } from './rig.js';
const M3 = {};
const WIDE = { lf: [-0.42, 0, 0], rf: [0.42, 0, 0], hip: [0, 1.99, -0.02] }, STAND = { hip: [0, 2.03, 0] };
const flipV = (v) => (v ? [-v[0], v[1], v[2]] : v), PAIRS = [['L', 'R'], ['Lp', 'Rp'], ['lf', 'rf'], ['ul', 'ur'], ['Lk', 'Rk']];
export function mirror(k) { // the same pose for the other side
  const o = { ...k };
  for (const [a, b] of PAIRS) { delete o[a]; delete o[b]; if (k[b]) o[a] = flipV(k[b]); if (k[a]) o[b] = flipV(k[a]); }
  delete o.lh; delete o.rh; if (k.rh != null) o.lh = k.rh; if (k.lh != null) o.rh = k.lh; delete o.lt; delete o.rt; if (k.rt != null) o.lt = k.rt; if (k.lt != null) o.rt = k.lt;
  if (k.u) o.u = flipV(k.u); if (k.hip) o.hip = flipV(k.hip); if (k.tilt) o.tilt = -k.tilt; if (k.turn) o.turn = -k.turn; if (k.nk) o.nk = [k.nk[0], -k.nk[1], -k.nk[2]]; if (k.wr) o.wr = flipV(k.wr);
  return o;
}
const both = (R, u, x = {}) => ({ R, L: flipV(R), ...(u ? { ur: u, ul: flipV(u) } : {}), ...x }); // left hand = mirror of the right
const def = (id, o, keys) => { M3[id] = { yaw: 25, ...o, keys: keys.map(k => ({ ...(o.base || {}), ...k })) }; };
const twoHands = (p, u, gap = 0.17) => ({ L: p, R: [p[0] + u[0] * gap, p[1] + u[1] * gap, p[2] + u[2] * gap], u }); // one long handle in both fists
const UPF = { Lp: [-0.5, 0.75, 0.75], Rp: [0.5, 0.75, 0.75] }, DOWN = { Lp: [-0.45, -1, -0.1], Rp: [0.45, -1, -0.1] };

// ---------------- gada and mudgar swung with two hands ----------------
// 360: upright in front → over the shoulder → hangs down the back, elbows up → over the other shoulder → front
const ring = (len) => [
  { d: 0.75, s: 0, ...twoHands([0, -0.62, 0.52], [0, 1, 0.04]), ...DOWN },
  { d: 0.4, s: 1, ...twoHands([0.2, -0.12, 0.5], [0.34, 0.9, -0.28]), Lp: [-0.3, -1, 0.3], Rp: [0.8, -0.7, 0], turn: 5 },
  { d: 0.38, s: 1, ...twoHands([0.36, 0.3, 0.26], [0.45, 0.1, -0.9]), Lp: [0, 0.3, 1], Rp: [0.9, 0.1, 0.5], turn: 8, tilt: -2 },
  { d: 0.42, s: 2, ...twoHands([0.24, 0.54, -0.02], [0.4, -0.72, -0.56]), ...UPF, turn: 4 },
  { d: 0.42, s: 2, ...twoHands([0, 0.56, -0.06], [0, -0.95, -0.36]), ...UPF, lean: -3 },
  { d: 0.38, s: 2, ...twoHands([-0.24, 0.54, -0.02], [-0.4, -0.72, -0.56]), ...UPF, turn: -4 },
  { d: 0.4, s: 3, ...twoHands([-0.36, 0.3, 0.26], [-0.45, 0.1, -0.9]), Lp: [-0.9, 0.1, 0.5], Rp: [0, 0.3, 1], turn: -8, tilt: 2 },
  { d: 0.45, s: 3, ...twoHands([-0.2, -0.12, 0.5], [-0.34, 0.9, -0.28]), Lp: [-0.8, -0.7, 0], Rp: [0.3, -1, 0.3], turn: -5 },
];
const SWING = { flow: true, yaw: 30, base: WIDE };
def('gada_360', SWING, ring()); def('mudgar_single', SWING, ring());
const pend = [
  { d: 0.55, s: 0, ...twoHands([0, -0.9, 0.46], [0, -0.98, 0.2]) },
  { d: 0.65, s: 1, ...twoHands([0.24, -0.76, 0.56], [0.86, -0.42, 0.28]), turn: 26, tilt: 3, hip: [0.08, 1.98, 0] },
  { d: 0.55, s: 0, ...twoHands([0, -0.9, 0.46], [0, -0.98, 0.2]) },
  { d: 0.65, s: 2, ...twoHands([-0.24, -0.76, 0.56], [-0.86, -0.42, 0.28]), turn: -26, tilt: -3, hip: [-0.08, 1.98, 0] },
];
def('gada_pendulum', { ...SWING, yaw: 15 }, pend); def('mudgar_pendulum', { ...SWING, yaw: 15 }, pend);
const R0 = ring();
def('gada_1020', { ...SWING, yaw: 35 }, [ // front → behind one shoulder → front → the other
  { ...R0[0], d: 0.5 }, { ...R0[1], d: 0.4 }, { d: 0.45, s: 1, ...twoHands([0.26, 0.26, 0.24], [0.35, -0.55, -0.76]), Lp: [0.1, 0.4, 1], Rp: [0.9, 0.3, 0.5], turn: 10 }, { ...R0[1], s: 0, d: 0.4 },
  { ...R0[0], d: 0.5 }, { ...R0[7], s: 1, d: 0.4 }, { d: 0.45, s: 1, ...twoHands([-0.26, 0.26, 0.24], [-0.35, -0.55, -0.76]), Lp: [-0.9, 0.3, 0.5], Rp: [-0.1, 0.4, 1], turn: -10 }, { ...R0[7], s: 0, d: 0.4 }]);
const HOLD = (p, u) => ({ ...twoHands(p, u), ...DOWN });
def('gada_hold', { yaw: 30, base: WIDE }, [{ d: 1.6, s: 0, ...HOLD([0, -0.55, 0.6], [0, 1, 0.03]), core: 0.6 }, { d: 1.6, s: 0, ...HOLD([0, -0.53, 0.6], [0, 1, 0.05]), core: 0.7 }]);
def('mudgar_hold', { yaw: 30, base: WIDE }, [{ d: 1.6, s: 0, ...HOLD([0, -0.5, 0.5], [0, 1, 0.03]), core: 0.6 }, { d: 1.6, s: 0, ...HOLD([0, -0.48, 0.5], [0, 1, 0.05]), core: 0.7 }]);
const circleIn = [R0[0], R0[7], R0[6], R0[5], R0[4], R0[3], R0[2], R0[1]].map((k, i) => ({ ...k, s: [0, 1, 1, 1, 1, 2, 2, 2][i] }));
def('mudgar_circle_in', SWING, circleIn); def('mudgar_circle_out', SWING, R0.map((k, i) => ({ ...k, s: [0, 1, 1, 1, 1, 2, 2, 2][i] })));
// one mudgar in each hand
const REST = { p: [0.36, -0.42, 0.42], u: [0.12, 0.98, -0.12] }; // held at the chest, upright
const one = [ // right arm: drop behind the shoulder, round the back, out and up to the chest
  { d: 0.45, s: 0, R: REST.p, ur: REST.u, Rp: [0.5, -1, -0.2] },
  { d: 0.4, s: 1, R: [0.42, 0.06, 0.3], ur: [0.1, 0.5, -0.86], Rp: [0.6, -0.3, 0.9], turn: -4 },
  { d: 0.42, s: 1, R: [0.42, 0.36, 0.0], ur: [-0.22, -0.85, -0.48], Rp: [0.55, 0.7, 0.6], turn: -6 },
  { d: 0.42, s: 2, R: [0.66, 0.24, -0.06], ur: [0.62, -0.62, -0.48], Rp: [0.5, 0.3, 0.95], turn: -2 },
  { d: 0.42, s: 2, R: [1.05, -0.35, 0.3], ur: [0.92, -0.32, 0.22], Rp: [0.2, -1, 0.3], turn: 4 },
  { d: 0.42, s: 3, R: [0.62, -0.62, 0.52], ur: [0.5, 0.75, 0.42], Rp: [0.6, -0.9, -0.3] }];
const KEEP = { L: flipV(REST.p), ul: flipV(REST.u), Lp: [-0.5, -1, -0.2] };
def('mudgar_alt', { ...SWING, yaw: 25 }, [...one.map(k => ({ ...k, ...KEEP })), ...one.map(k => mirror({ ...k, ...KEEP }))]);
def('mudgar_double', { ...SWING, yaw: 25 }, one.map((k, i) => { const m = mirror(k); return { ...k, L: m.L, ul: m.ul, Lp: m.Lp, turn: 0, s: [0, 1, 1, 2, 2, 2][i] }; }));
// on the shoulder
const SHOULDER = { ...twoHands([0.27, -0.14, 0.5], [0.05, 0.48, -0.87]), Lp: [-0.3, -1, 0.35], Rp: [0.75, -0.8, 0.1] };
const step = (f, b, x) => ({ lf: [-0.22, 0, f], rf: [0.22, 0, b], ...x });
def('mudgar_carry', { flow: true, yaw: 40, base: { ...SHOULDER } }, [
  { d: 0.32, s: 1, ...step(0.55, -0.5, { rh: 0.9 }), hip: [0, 1.93, 0] }, { d: 0.32, s: 1, ...step(0.05, 0.05, { rf: [0.22, 0.24, 0.05], rh: 0.5 }), hip: [-0.05, 2.01, 0] },
  { d: 0.32, s: 0, ...step(-0.5, 0.55, { lh: 0.9 }), hip: [0, 1.93, 0] }, { d: 0.32, s: 0, ...step(0.05, 0.05, { lf: [-0.22, 0.24, 0.05], lh: 0.5 }), hip: [0.05, 2.01, 0] }]);
// ---------------- squats ----------------
const squat = (low, x0, x1, o = {}) => [{ d: 1.25, s: 0, ...WIDE, ...x0, ...(o.a || {}) }, { d: 1.0, s: 1, lf: [-0.42, 0, 0], rf: [0.42, 0, 0], hip: [0, low, -0.52], lean: 34, nk: [-22, 0, 0], toe: 20, core: 0.6, ...x1, ...(o.b || {}) }];
def('gada_squat', { yaw: 50 }, squat(1.12, SHOULDER, SHOULDER));
def('mudgar_squat', { yaw: 50 }, squat(1.12, HOLD([0, -0.5, 0.44], [0, 1, 0.02]), HOLD([0, -0.5, 0.46], [0, 1, 0.02])));
const BAR = (y, z, w = 0.4, p) => ({ L: [-w, y, z], R: [w, y, z], u: [1, 0, 0], bar: true, ...(p || DOWN) });
def('samtola_squat', { yaw: 50 }, squat(1.12, BAR(-0.14, 0.38), BAR(-0.16, 0.4)));
const RACK = BAR(-0.02, 0.36, 0.46, { Lp: [-0.25, -0.55, 1], Rp: [0.25, -0.55, 1] });
def('samtola_front_squat', { yaw: 50 }, squat(1.08, RACK, RACK, { b: { lean: 24 } }));
// ---------------- samtola ----------------
def('samtola_deadlift', { yaw: 65 }, [{ d: 1.5, s: 0, ...STAND, ...BAR(-1.12, 0.34, 0.42), squeeze: 0.7 }, { d: 1.2, s: 1, hip: [0, 1.82, -0.52], lean: 74, hb: 0.92, nk: [-28, 0, 0], ...BAR(-0.42, 1.08, 0.42, { Lp: [-1, 0, -0.4], Rp: [1, 0, -0.4] }) }]);
def('samtola_press', { yaw: 35 }, [{ d: 1.1, s: 0, ...WIDE, ...BAR(0.02, 0.46, 0.48, { Lp: [-0.3, -1, 0.35], Rp: [0.3, -1, 0.35] }) }, { d: 0.5, s: 1, ...WIDE, ...BAR(1.22, 0.18, 0.46, { Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3] }) }, { d: 1.6, s: 2, ...WIDE, ...BAR(1.22, 0.18, 0.46, { Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3] }) }]); // the bar passes in front of the face
const HINGE = { hip: [0, 1.82, -0.48], lean: 66, hb: 0.92, nk: [-26, 0, 0] };
def('samtola_row', { yaw: 65 }, [{ d: 0.9, s: 0, ...HINGE, ...BAR(-0.5, 1.02, 0.42) }, { d: 0.35, s: 1, ...HINGE, ...BAR(-0.62, 0.32, 0.42, { Lp: [-0.5, 0.1, -1], Rp: [0.5, 0.1, -1] }) }, { d: 1.3, s: 2, ...HINGE, ...BAR(-0.62, 0.32, 0.42, { Lp: [-0.5, 0.1, -1], Rp: [0.5, 0.1, -1] }) }]);
def('samtola_clean', { yaw: 60 }, [{ d: 0.7, s: 0, hip: [0, 1.6, -0.5], lean: 58, hb: 0.92, nk: [-26, 0, 0], ...BAR(-0.6, 0.95, 0.42, { Lp: [-1, 0, -0.4], Rp: [1, 0, -0.4] }) },
  { d: 0.35, s: 1, hip: [0, 2.12, 0], lh: 0.55, rh: 0.55, ...BAR(-0.42, 0.34, 0.42, { Lp: [-1, 0.5, 0], Rp: [1, 0.5, 0] }), squeeze: 1 }, { d: 0.9, s: 2, hip: [0, 1.9, -0.12], ...RACK, Lp: [-0.5, -1, 0.3], Rp: [0.5, -1, 0.3] }, { d: 1.2, s: 2, ...STAND, ...RACK, Lp: [-0.5, -1, 0.3], Rp: [0.5, -1, 0.3] }]);
const BACKBAR = { L: [-0.78, 0.1, -0.24], R: [0.78, 0.1, -0.24], u: [1, 0, 0], bar: true, Lp: [-0.5, -1, -0.2], Rp: [0.5, -1, -0.2] };
def('samtola_twist', { yaw: 20, base: { ...WIDE, ...BACKBAR } }, [{ d: 0.9, s: 0 }, { d: 0.9, s: 1, turn: 38 }, { d: 0.9, s: 0 }, { d: 0.9, s: 2, turn: -38 }]);
const OVER = { bar: true, L: [-0.48, 1.22, 0.02], R: [0.48, 1.22, 0.02], Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3] };
def('samtola_side_bend', { yaw: 10, base: { ...WIDE, ...OVER, u: [1, 0, 0] } }, [{ d: 1.1, s: 0 }, { d: 0.9, s: 1, tilt: 22, u: [0.93, -0.37, 0], hip: [-0.1, 1.99, 0] }, { d: 1.1, s: 0 }, { d: 0.9, s: 2, tilt: -22, u: [0.93, 0.37, 0], hip: [0.1, 1.99, 0] }]);
const lunge = (x, st) => { const top = { ...STAND, ...x }, low = { lf: [-0.24, 0, 0.85], rf: [0.24, 0, -0.78], rh: 0.95, hip: [0, 1.22, 0.0], lean: 6, toe: 3, ...x }; // left leg, then right leg
  return [{ d: 0.9, s: st[0], ...top, lf: [-0.24, 0, 0], rf: [0.24, 0, 0] }, { d: 0.9, s: st[1], ...low }, { d: 0.9, s: st[2], ...top, lf: [-0.24, 0, 0], rf: [0.24, 0, 0] }, { d: 0.9, s: st[1], ...low, lf: [-0.24, 0, -0.78], rf: [0.24, 0, 0.85], lh: 0.95, rh: 0 }]; };
// The traditional swing: beside one hip → up over that shoulder → behind the head → over the other shoulder → down the other side, and back again.
const bar = (L, R, x) => ({ L, R, u: norm([R[0] - L[0], R[1] - L[1], R[2] - L[2]]), bar: true, ...x }); // the bar points from the left fist to the right one
const barM = (k) => { const m = mirror(k); return { ...m, ...bar(m.L, m.R) }; };
const TS = {
  low: bar([0.24, -0.84, 0.56], [0.76, -0.8, 0.08], { ...DOWN, turn: 20, hip: [0.07, 1.96, -0.02] }),
  rise: bar([0.24, -0.2, 0.68], [0.84, -0.06, 0.28], { Lp: [-0.2, -1, 0.3], Rp: [1, -0.6, -0.2], turn: 14 }),
  over: bar([0.04, 0.62, 0.52], [0.66, 0.56, 0.06], { Lp: [-0.4, 0.3, 1], Rp: [1, 0.2, 0.3], turn: 6 }),
  top: bar([-0.3, 0.92, 0.08], [0.46, 0.72, -0.16], { Lp: [-0.7, 0.4, 0.8], Rp: [0.9, 0.4, 0.5], turn: 2 }),
  back: bar([-0.4, 0.46, -0.3], [0.4, 0.46, -0.3], { Lp: [-0.7, 0.7, 0.6], Rp: [0.7, 0.7, 0.6] }),
};
const TSM = Object.fromEntries(Object.entries(TS).map(([k, v]) => [k, barM(v)])), half1 = (a, b) => [[a.rise, 0.4], [a.over, 0.4], [a.top, 0.32], [TS.back, 0.45], [b.top, 0.32], [b.over, 0.4], [b.rise, 0.4]];
const tsKeys = (a, b) => [{ ...a.low, d: 0.45, s: 0 }, ...half1(a, b).map(([k, d], i) => ({ ...k, d, s: i < 4 ? 1 : 2 }))];
def('samtola_swing', SWING, [...tsKeys(TS, TSM), ...tsKeys(TSM, TS)]);
// … with a squat each time the samtola comes to the front
const SQF = { ...bar([-0.4, -0.5, 0.66], [0.4, -0.5, 0.66], DOWN), hip: [0, 1.2, -0.48], lean: 28, nk: [-18, 0, 0], toe: 24, core: 0.6 }, WIDER = { lf: [-0.52, 0, 0], rf: [0.52, 0, 0], hip: [0, 1.95, -0.02], toe: 24 };
const tsSquat = (a, b) => [...half1(a, b).map(([k, d], i) => ({ ...k, d: i === 6 ? 0.55 : d, s: i < 4 ? 0 : 1 })), { ...SQF, d: 0.7, s: 1 }, { ...b.low, d: 0.45, s: 2 }];
def('samtola_swing_squat', { ...SWING, base: WIDER }, [...tsSquat(TS, TSM), ...tsSquat(TSM, TS)]);
// … or with half a squat towards the side it comes down on
const tsHalf = (a, b, x) => tsKeys(a, b).map((k, i) => (i === 0 ? { ...k, d: 0.55, s: 2, hip: [-x * 0.3, 1.56, -0.24], lean: 14, nk: [-10, 0, 0] } : { ...k, s: i < 5 ? 0 : 1 }));
def('samtola_swing_half', { ...SWING, base: { ...WIDER, hip: [0, 1.95, -0.02] } }, [...tsHalf(TS, TSM, -1), ...tsHalf(TSM, TS, 1)]);
// a small circle round the head, always the same way
const HF0 = bar([-0.3, -0.3, 0.52], [0.3, -0.3, 0.52], DOWN), HK = (k) => ({ ...k, hip: WIDE.hip });
def('samtola_halo', { flow: true, yaw: 35, base: WIDE }, [{ ...HF0, d: 0.7, s: 0 }, { ...HK(TS.over), d: 0.45, s: 1 }, { ...HK(TS.top), d: 0.4, s: 1 }, { ...HK(TS.back), d: 0.4, s: 1 }, { ...HK(TSM.top), d: 0.45, s: 2 }, { ...HK(TSM.over), d: 0.7, s: 2 }]);
// low swing from side to side in front of the body: the hips turn, the back heel comes up
const SS = bar([0.26, -0.5, 0.82], [0.9, -0.36, 0.5], { ...DOWN, turn: 30, hip: [0.12, 1.98, 0], lh: 0.55 }), MID = bar([-0.36, -1.0, 0.5], [0.36, -1.0, 0.5], { ...DOWN, hip: [0, 1.86, -0.14], lean: 12 });
def('samtola_side_swing', { ...SWING, yaw: 15 }, [{ ...MID, d: 0.6, s: 0 }, { ...SS, d: 0.6, s: 1 }, { ...MID, d: 0.6, s: 0 }, { ...barM(SS), d: 0.6, s: 2 }]);
// overhead, down to one side and the other: one elbow comes to the ribs, the other arm is stretched
const SW = bar([0.02, 1.12, 0.12], [0.78, 0.5, 0.04], { Lp: [-1, 0.2, 0.4], Rp: [0.6, -1, 0.1], tilt: 4 });
def('samtola_overhead_sway', { yaw: 15, base: WIDE }, [{ ...bar([-0.48, 1.2, 0.04], [0.48, 1.2, 0.04]), Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3], d: 0.8, s: 0 }, { ...SW, d: 0.8, s: 1 }, { ...bar([-0.48, 1.2, 0.04], [0.48, 1.2, 0.04]), Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3], d: 0.8, s: 0 }, { ...barM(SW), d: 0.8, s: 2 }]);
{ const c = M3.samtola_clean.keys, p = M3.samtola_press.keys, RKF = { L: [-0.46, -0.02, 0.46], R: [0.46, -0.02, 0.46] }; // floor to overhead in one go
def('samtola_clean_press', { yaw: 50 }, [c[0], c[1], { ...c[2], ...RKF, s: 1, d: 0.5 }, { ...p[1], d: 0.9, s: 2 }, { ...c[3], ...RKF, d: 0.8, s: 2 }]); }
const BACKSQ = { ...bar([-0.52, 0.1, -0.24], [0.52, 0.1, -0.24]), Lp: [-0.6, -1, -0.1], Rp: [0.6, -1, -0.1] };
def('samtola_back_squat', { yaw: 50 }, squat(1.12, BACKSQ, BACKSQ, { b: { lean: 36 } }));
const PALMUP = { u: [-1, 0, 0], Lp: [-0.1, -1, -0.5], Rp: [0.1, -1, -0.5] };
def('samtola_curl', { yaw: 50, base: WIDE }, [{ d: 0.9, s: 0, ...BAR(-1.08, 0.42, 0.42), ...PALMUP }, { d: 0.5, s: 1, ...BAR(-0.12, 0.56, 0.42), ...PALMUP }, { d: 1.2, s: 2, ...BAR(-0.12, 0.56, 0.42), ...PALMUP }]);
def('samtola_triceps', { yaw: 60, base: WIDE }, [{ d: 1.1, s: 0, ...BAR(1.2, 0.06, 0.4, UPF) }, { d: 0.9, s: 1, ...BAR(0.5, -0.34, 0.4, UPF) }]);
def('samtola_lunge', { yaw: 55 }, lunge(BAR(-0.4, 0.42), [0, 1, 2])); def('gada_lunge', { yaw: 55 }, lunge(HOLD([0, -0.55, 0.5], [0, 1, 0.02]), [0, 1, 2]));
const HANG = { L: [-0.6, -1.12, 0.08] };
def('gada_press', { yaw: 30, base: { ...WIDE, ...HANG } }, [{ d: 1.1, s: 0, R: [0.5, 0.02, 0.32], ur: [0.05, 1, 0], Rp: [0.4, -1, 0.3] }, { d: 0.5, s: 1, R: [0.5, 1.2, 0.05], ur: [0.03, 1, 0], Rp: [1, 0, 0.3], tilt: -3 }, { d: 1.5, s: 2, R: [0.5, 1.2, 0.05], ur: [0.03, 1, 0], Rp: [1, 0, 0.3], tilt: -3 }]);
def('flow_gada', { ...SWING, yaw: 35 }, [...R0.map(k => ({ ...k, s: 0 })), { ...R0[0], d: 0.8, s: 0 }, { d: 0.9, s: 1, hip: [0, 1.14, -0.5], lean: 32, nk: [-20, 0, 0], ...HOLD([0, -0.55, 0.5], [0, 1, 0]) }]);
// ---------------- light clubs ----------------
const LOWC = { p: [0.62, -1.1, 0.12], u: [0.12, -0.98, 0.12] };
const LC = { L: flipV(LOWC.p), ul: flipV(LOWC.u) };
const big = [ // full circle out and up, then a small circle behind the head, and down the outside again
  { d: 0.42, s: 0, R: LOWC.p, ur: LOWC.u }, { d: 0.42, s: 1, R: [1.55, -0.1, 0.12], ur: [1, -0.05, 0.05], Rp: [0.2, -1, -0.4] }, { d: 0.36, s: 1, R: [0.86, 1.08, 0.08], ur: [0.3, 0.95, 0.02], Rp: [1, 0.2, 0.2] },
  { d: 0.34, s: 2, R: [0.42, 0.5, -0.02], ur: [-0.75, 0.1, -0.65], Rp: [0.8, 0.8, 0.45] }, { d: 0.34, s: 2, R: [0.36, 0.44, -0.08], ur: [-0.1, -0.95, -0.3], Rp: [0.8, 0.8, 0.45] }, { d: 0.34, s: 2, R: [0.52, 0.52, -0.04], ur: [0.85, -0.2, -0.5], Rp: [0.9, 0.6, 0.4] },
  { d: 0.34, s: 3, R: [0.98, 0.98, 0.06], ur: [0.62, 0.78, 0.0], Rp: [1, 0, 0.2] }, { d: 0.42, s: 3, R: [1.55, -0.02, 0.12], ur: [1, -0.05, 0.05], Rp: [0.2, -1, -0.4] }];
const alt = (ks) => [...ks.map(k => ({ ...k, ...LC })), ...ks.map(k => mirror({ ...k, ...LC }))];
def('club_circle', { ...SWING, yaw: 20 }, alt(big));
const PEN = { Lp: [-1, -0.2, -0.3], Rp: [1, -0.2, -0.3] };
{ const at = (d, s, a, R = 1.24) => ({ d, s, ...both([0.56, -Math.cos(a) * R, Math.sin(a) * R], [0.02, -Math.cos(a), Math.sin(a)], PEN) }); // straight arms on an arc around the shoulder
def('club_pendulum', { ...SWING, yaw: 60 }, [at(0.34, 0, -0.5, 1.22), at(0.28, 0, 0), at(0.28, 1, 0.8), at(0.4, 1, 1.5), at(0.28, 1, 0.8), at(0.28, 0, 0)]); }
const mill = [{ d: 0.4, s: 0, R: [0.3, -0.12, 0.62], ur: [-0.1, 0.98, 0.15], Rp: [0.6, -1, 0] }, { d: 0.4, s: 1, R: [0.12, 0.42, 0.34], ur: [-0.7, 0.35, -0.6], Rp: [0.6, 0.3, 1] }, { d: 0.4, s: 1, R: [0.34, 0.46, -0.06], ur: [-0.1, -0.95, -0.32], Rp: [0.8, 0.8, 0.5] },
  { d: 0.4, s: 1, R: [0.66, 0.46, 0], ur: [0.85, -0.15, -0.5], Rp: [0.95, 0.5, 0.4] }, { d: 0.4, s: 2, R: [1.35, 0.2, 0.42], ur: [0.92, 0.3, 0.2], Rp: [0.3, -1, -0.3] }, { d: 0.4, s: 2, R: [0.86, -0.62, 0.72], ur: [0.4, -0.55, 0.72], Rp: [0.5, -1, -0.3] }];
def('club_mills', { ...SWING, yaw: 25 }, [...mill.map(k => ({ ...k, ...LC })), ...mill.map(k => ({ ...mirror({ ...k, ...LC }), s: 3 }))]);
def('flow_clubs', { ...SWING, yaw: 20 }, [...alt(big).map(k => ({ ...k, s: 0 })), ...M3.club_mills.keys.map(k => ({ ...k, s: 1 }))]);
def('club_cast', { ...SWING, yaw: 40 }, alt([{ d: 0.5, s: 0, R: [0.4, -0.3, 0.55], ur: [0.05, 0.98, 0.1], Rp: [0.4, -1, 0] }, { d: 0.45, s: 1, R: [0.44, 0.3, 0.2], ur: [0, 0.2, -0.98], Rp: [0.5, 0, 1] }, { d: 0.45, s: 1, R: [0.4, 0.46, -0.08], ur: [-0.05, -0.95, -0.3], Rp: [0.6, 0.8, 0.6] }, { d: 0.35, s: 2, R: [0.44, 0.75, 0.25], ur: [0, 0.35, -0.94], Rp: [0.6, 0.3, 0.9] }, { d: 0.5, s: 2, R: [0.46, 0.78, 0.86], ur: [0, 0.75, 0.66], Rp: [0.8, -0.6, 0.2] }]));
const wheel = (n, f) => Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2, i / n));
const reach = (u) => { const r = 1.22 + 0.2 * Math.max(0, u[1]); return [0.5 + r * u[0], r * u[1], r * u[2]]; }; // straight arm; a raised arm lifts the shoulder too
// straight arm all the way round: beside the body like a wheel (opening outwards behind, where a shoulder cannot go straight back) …
def('club_front_circles', { ...SWING, yaw: 65 }, wheel(8, (a, k) => { const b = Math.max(0, -Math.sin(a)), v = [0.04 + 0.76 * b, -Math.cos(a), Math.sin(a) * (b ? 0.65 : 1)], u = norm(v); return { d: 0.3, s: k < 0.12 ? 0 : k < 0.6 ? 1 : 2, ...both(reach(u), u, { Rp: [0.6, 0.6, -0.6], Lp: [-0.6, 0.6, -0.6] }) }; }));
// … or across the front of the body, one arm at a time so the clubs never meet
def('club_side_circles', { ...SWING, yaw: 10 }, alt(wheel(8, (a, k) => { const c = Math.max(0, -Math.sin(a)), u = norm([Math.sin(a), -Math.cos(a), 0.1 + 0.8 * c]); return { d: 0.32, s: k < 0.12 ? 0 : k < 0.6 ? 1 : 2, R: reach(u), ur: u, Rp: [0.2, 0, -1] }; })));
def('club_parallel', { ...SWING, yaw: 10 }, wheel(10, (a, k) => { const x = -Math.sin(a), y = -Math.cos(a), u = [x, y, 0.12]; return { d: 0.3, s: k < 0.35 ? 0 : k < 0.65 ? 1 : 2, R: [0.42 + 0.78 * x, 0.02 + 1.0 * y, 0.5], L: [-0.42 + 0.78 * x, 0.02 + 1.0 * y, 0.5], ur: u, ul: u, turn: 10 * x, Rp: [0.5, -0.9, -0.2], Lp: [-0.5, -0.9, -0.2] }; }));
def('club_alt', { ...SWING, yaw: 20 }, wheel(8, (a, k) => { const f = (t) => ({ p: [0.62 + 0.9 * Math.max(0, Math.sin(t)) + 0.05, -1.1 * Math.cos(t), 0.14 + 0.5 * Math.max(0, -Math.sin(t))], u: [Math.sin(t) * (Math.sin(t) > 0 ? 1 : 0.25), -Math.cos(t), 0.1 + 0.6 * Math.max(0, -Math.sin(t))] }), r = f(a), l = f(a + Math.PI); return { d: 0.36, s: k < 0.5 ? 0 : 1, R: r.p, ur: r.u, L: flipV(l.p), ul: flipV(l.u) }; }));
// Karlakattai style (two hands on one club here)
def('karla_shoulder', { ...SWING, yaw: 35 }, M3.gada_1020.keys.map((k, i) => ({ ...k, s: [0, 1, 1, 1, 0, 2, 2, 2][i] })));
def('karla_across', { ...SWING, yaw: 15 }, [{ d: 0.6, s: 0, ...twoHands([-0.2, -0.76, 0.56], [-0.72, -0.62, 0.3]), turn: -26 }, { d: 0.5, s: 1, ...twoHands([0, -0.35, 0.74], [-0.1, 0.35, 0.93]) }, { d: 0.6, s: 1, ...twoHands([0.24, 0.26, 0.6], [0.55, 0.78, -0.25]), turn: 24 }, { d: 0.5, s: 2, ...twoHands([0, -0.35, 0.74], [-0.1, 0.35, 0.93]) }]);
def('karla_overhead', { ...SWING, yaw: 25 }, [{ d: 0.6, s: 0, ...HOLD([0, -0.5, 0.5], [0, 1, 0.03]) }, { d: 0.45, s: 1, ...twoHands([0.05, 0.78, 0.3], [0.45, 0.5, 0.74]), ...UPF }, { d: 0.4, s: 1, ...twoHands([0.06, 0.82, 0.08], [0.98, 0.12, -0.1]), ...UPF }, { d: 0.4, s: 1, ...twoHands([0, 0.8, 0], [0, -0.2, -0.98]), ...UPF }, { d: 0.4, s: 1, ...twoHands([-0.06, 0.82, 0.08], [-0.98, 0.12, -0.1]), ...UPF }, { d: 0.5, s: 2, ...twoHands([-0.05, 0.6, 0.4], [-0.3, 0.8, 0.5]), Lp: [-0.7, 0, 1], Rp: [0.7, 0, 1] }]);
// ---------------- body weight ----------------
const GR = 0.07; // palm height on the floor
const FL = (x, z, y = GR) => ({ W: true, flat: true, L: [-x, y, z], R: [x, y, z] });
const PF = { lf: [-0.24, 0, -2.16], rf: [0.24, 0, -2.16], lh: 1.2, rh: 1.2, toe: 0 };
const EB = { Lp: [-0.5, 0.35, -1], Rp: [0.5, 0.35, -1] };
const V = { ...PF, ...FL(0.46, 1.02), ...EB, hip: [0, 1.64, -0.42], lean: 127, hb: 1, nk: [20, 0, 0] }, LOW = { ...PF, ...FL(0.46, 1.02), ...EB, hip: [0, 0.74, -0.04], lean: 100, hb: 1, nk: [-30, 0, 0] }, COBRA = { ...PF, ...FL(0.46, 1.02), ...EB, hip: [0, 0.5, 0.02], lean: 34, hb: 1.35, nk: [-22, 0, 0], squeeze: 0.6 };
const PLANK = { ...PF, ...FL(0.46, 0.94), ...EB, hip: [0, 0.92, -0.02], lean: 74, hb: 1, nk: [-6, 0, 0], core: 0.95 };
const DIP = { ...LOW, hip: [0, 0.62, 0.0], lean: 80 };
def('dand', { yaw: 75 }, [{ d: 0.95, s: 0, ...V }, { d: 0.35, s: 1, ...LOW }, { d: 0.75, s: 1, ...DIP }, { d: 1.1, s: 2, ...COBRA }]); M3.dand.soft = 0.55;
const HF = { lf: [-0.4, 0, 0.55], lh: 0, Lk: [-0.8, 0.5, 0.6] };
def('hanuman_dand', { yaw: -70, soft: 0.55 }, [{ d: 1, s: 0, ...V, hip: [0, 1.56, -0.4], ...HF }, { d: 0.35, s: 1, ...LOW, hip: [0, 0.72, -0.2], ...HF }, { d: 0.8, s: 1, ...DIP, hip: [0, 0.68, -0.08], ...HF }, { d: 1.2, s: 2, ...COBRA, hip: [0, 0.6, 0.02], lean: 40, ...HF }]);
// knees on the floor: the shins lie flat behind
const KN = { kneel: [0.1, -0.74], lf: [-0.22, -0.05, -1.72], rf: [0.22, -0.05, -1.72], lh: 0, rh: 0, footR: 62, toe: 0, Lk: [0, -1, 0.35], Rk: [0, -1, 0.35], ...FL(0.46, 1.2) };
def('dand_knee', { yaw: 75, soft: 0.55 }, [{ d: 1, s: 0, ...V, ...KN, hip: [0, 1.0, -0.55], lean: 104 }, { d: 0.35, s: 1, ...LOW, ...KN, hip: [0, 0.64, 0.02], lean: 94 }, { d: 0.8, s: 1, ...DIP, ...KN, hip: [0, 0.56, 0.08], lean: 80 }, { d: 1.1, s: 2, ...COBRA, ...KN, hip: [0, 0.5, 0.11], lean: 44 }]);
const BENCH = { W: true, flat: true, L: [-0.46, 0.97, 1.05], R: [0.46, 0.97, 1.05], lf: [-0.24, 0, -1.55], rf: [0.24, 0, -1.55], lh: 0.8, rh: 0.8, toe: 0, ...EB, hb: 1 };
def('dand_incline', { yaw: 70, soft: 0.55, prop: 'bench' }, [{ d: 1, s: 0, ...BENCH, hip: [0, 1.72, -0.42], lean: 94 }, { d: 0.9, s: 1, ...BENCH, hip: [0, 1.22, -0.12], lean: 68 }, { d: 1.1, s: 2, ...BENCH, hip: [0, 1.28, 0.14], lean: 24, hb: 1.2, nk: [-14, 0, 0] }]);
def('plank', { yaw: 70 }, [{ d: 1.7, s: 0, ...PLANK }, { d: 1.7, s: 0, ...PLANK, hip: [0, 0.935, -0.02], core: 1 }]);
const TOP = { ...STAND, L: [-0.4, 0, 1.12], R: [0.4, 0, 1.12], Lp: [-0.5, -1, 0], Rp: [0.5, -1, 0] };
const DEEP = { hip: [0, 0.8, -0.3], lean: 14, lh: 0.7, rh: 0.7, toe: 18, L: [-0.62, -0.92, -0.42], R: [0.62, -0.92, -0.42], Lp: [-0.5, 0, -1], Rp: [0.5, 0, -1] };
def('baithak', { yaw: 50 }, [{ d: 0.9, s: 0, ...TOP }, { d: 0.9, s: 1, ...DEEP }]);
const SUP = (y, z) => ({ W: true, L: [-0.36, 2.2, 0.72], R: [0.36, 2.2, 0.72], Lp: [-0.6, -1, 0], Rp: [0.6, -1, 0] });
def('baithak_support', { yaw: 50, prop: 'rail' }, squat(1.12, SUP(), SUP(), { a: { lf: [-0.42, 0, 0], rf: [0.42, 0, 0] }, b: { lean: 24 } }));
def('wall_sit', { yaw: 60, prop: 'wall' }, [{ d: 1.8, s: 0, hip: [0, 1.13, -0.05], lean: 0, lf: [-0.3, 0, 0.88], rf: [0.3, 0, 0.88], L: [-0.4, -0.78, 0.55], R: [0.4, -0.78, 0.55], core: 0.6 }, { d: 1.8, s: 0, hip: [0, 1.12, -0.05], lf: [-0.3, 0, 0.88], rf: [0.3, 0, 0.88], L: [-0.4, -0.78, 0.55], R: [0.4, -0.78, 0.55], core: 0.7 }]);
const CR = { hip: [0, 0.86, -0.2], lean: 76, hb: 0.8, lh: 1, rh: 1, lf: [-0.3, 0, -0.1], rf: [0.3, 0, -0.1], ...FL(0.46, 1.02), nk: [-10, 0, 0] };
def('sapate', { yaw: 65, soft: 0.6 }, [{ d: 0.8, s: 0, ...TOP }, { d: 0.6, s: 0, ...DEEP }, { d: 0.6, s: 1, ...CR }, { d: 0.7, s: 1, ...V }, { d: 0.35, s: 2, ...LOW }, { d: 0.6, s: 2, ...DIP }, { d: 0.8, s: 2, ...COBRA }, { d: 0.7, s: 2, ...V }, { d: 0.7, s: 3, ...CR }]);
def('surya', { yaw: 65 }, [{ d: 1.8, s: 0, ...STAND, L: [-0.05, -0.36, 0.42], R: [0.05, -0.36, 0.42], Lp: [-1, -0.3, 0], Rp: [1, -0.3, 0], wr: [0, 3, 0.4] }, { d: 2, s: 0, ...STAND, lean: -14, nk: [-14, 0, 0], L: [-0.3, 1.2, 0], R: [0.3, 1.2, 0], Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3] },
  { d: 2, s: 1, hip: [0, 1.93, -0.28], lean: 132, hb: 0.72, nk: [18, 0, 0], ...FL(0.4, 0.42, 0.22), Lp: [-1, 0, -0.4], Rp: [1, 0, -0.4] }, { d: 1.8, s: 2, ...PLANK }, { d: 2.2, s: 3, ...COBRA }, { d: 2, s: 3, ...V }]);
// lying on the back: lean -90 = chest to the ceiling, head away along -z
const BACK = { W: true, L: [-0.62, 0.16, -0.32], R: [0.62, 0.16, -0.32], Lp: [-1, 0, 0], Rp: [1, 0, 0], hb: 1, toe: 0 };
def('leg_raise', { yaw: 75, soft: 0.3 }, [{ d: 1.3, s: 0, ...BACK, hip: [0, 0.34, 0], lean: -90, lf: [-0.16, 0.12, 1.87], rf: [0.16, 0.12, 1.87], footR: -8, airL: true, core: 0.6, Lk: [0, 1, 0.1], Rk: [0, 1, 0.1] }, { d: 0.5, s: 1, ...BACK, hip: [0, 0.34, 0], lean: -90, lf: [-0.16, 1.66, 1.28], rf: [0.16, 1.66, 1.28], footR: -8, airL: true, core: 0.9, Lk: [0, 0.7, 0.7], Rk: [0, 0.7, 0.7] }, { d: 0.5, s: 1, ...BACK, hip: [0, 0.34, 0], lean: -90, lf: [-0.16, 2.05, 0.02], rf: [0.16, 2.05, 0.02], footR: -8, airL: true, core: 0.9, Lk: [0, 0.1, -1], Rk: [0, 0.1, -1] }, { d: 1.7, s: 2, ...BACK, hip: [0, 0.34, 0], lean: -90, lf: [-0.16, 2.05, 0.02], rf: [0.16, 2.05, 0.02], footR: -8, airL: true, core: 1, Lk: [0, 0.1, -1], Rk: [0, 0.1, -1] }, { d: 0.9, s: 2, ...BACK, hip: [0, 0.34, 0], lean: -90, lf: [-0.16, 1.66, 1.28], rf: [0.16, 1.66, 1.28], footR: -8, airL: true, core: 0.9, Lk: [0, 0.7, 0.7], Rk: [0, 0.7, 0.7] }]);
def('hollow', { yaw: 75 }, [0, 0.03].map(b => ({ d: 1.6, s: 0, W: true, L: [-0.55, 0.62 + b, 0.35], R: [0.55, 0.62 + b, 0.35], Lp: [-1, 0, 0], Rp: [1, 0, 0], hip: [0, 0.34, 0], lean: -72, hb: 1.25, toe: 0, lf: [-0.16, 0.46 + b, 1.84], rf: [0.16, 0.46 + b, 1.84], footR: 20, airL: true, core: 1, Lk: [0, 1, 0.1], Rk: [0, 1, 0.1], nk: [14, 0, 0] })));
const BR = { ...BACK, lf: [-0.28, 0, 0.92], rf: [0.28, 0, 0.92], Lk: [0, 1, 0.3], Rk: [0, 1, 0.3] };
def('bridge', { yaw: 75 }, [{ d: 1, s: 0, ...BR, hip: [0, 0.34, 0.02], lean: -90 }, { d: 0.6, s: 1, ...BR, hip: [0, 1.0, 0.1], lean: -122, nk: [30, 0, 0], squeeze: 1 }, { d: 1.4, s: 2, ...BR, hip: [0, 1.0, 0.1], lean: -122, nk: [30, 0, 0], squeeze: 1 }]);
const LIE = { ...BR, hip: [0, 0.34, 0.02], lean: -90, flat: false, u: [1, 0, 0], bar: true, Lp: [-0.7, 0.5, 0.6], Rp: [0.7, 0.5, 0.6], core: 0.6 }; // on the back, the samtola goes over the head towards the floor
def('samtola_pullover', { yaw: 75 }, [{ d: 1.5, s: 0, ...LIE, L: [-0.4, 1.5, -1.05], R: [0.4, 1.5, -1.05] }, { d: 0.4, s: 1, ...LIE, L: [-0.4, 0.86, -2.05], R: [0.4, 0.86, -2.05] }, { d: 1.2, s: 2, ...LIE, L: [-0.4, 0.86, -2.05], R: [0.4, 0.86, -2.05] }]);
def('side_plank', { yaw: 0 }, [0, 0.02].map(b => ({ d: 1.7, s: 0, W: true, hip: [0, 0.78 + b, 0], tilt: 74, tb: 1, hb: 1, R: [1.09, 0.09, 0.66], Rp: [0, -1, -0.3], L: [0.8, 2.66, 0.06], Lp: [-1, 0, 0], lf: [-1.86, 0.2, 0.02], rf: [-1.72, 0.0, -0.06], lh: 0, rh: 0, toe: 0, core: 1, Lk: [0, 0, 1], Rk: [0, 0, 1] })));
def('skipping', { flow: true, yaw: 25 }, [{ d: 0.22, s: 0, ...both([0.72, -0.78, 0.22], null), hip: [0, 1.98, 0], lh: 0.3, rh: 0.3 }, { d: 0.22, s: 0, ...both([0.74, -0.74, 0.18], null), hip: [0, 2.22, 0], lf: [-0.2, 0.14, 0], rf: [0.2, 0.14, 0], lh: 0.8, rh: 0.8 }].map(k => ({ ...k, Lp: [-0.4, -0.3, -1], Rp: [0.4, -0.3, -1] })));
const GUARD = { fist: true, L: [-0.2, 0.14, 0.66], R: [0.2, 0.08, 0.5], Lp: [-0.4, -1, 0.1], Rp: [0.4, -1, 0.1], turn: 14 };
def('shadow_footwork', { yaw: 25, soft: 0.7, base: GUARD }, [{ d: 0.45, s: 0, hip: [0, 1.88, 0.1], lf: [-0.26, 0, 0.42], rf: [0.3, 0, -0.35], rh: 0.6 }, { d: 0.45, s: 0, hip: [0, 1.88, -0.2], lf: [-0.26, 0, 0.12], rf: [0.3, 0, -0.65], rh: 0.6 }, { d: 0.45, s: 1, hip: [0.3, 1.86, -0.05], lf: [-0.1, 0, 0.3], rf: [0.75, 0, -0.35], rh: 0.6 }, { d: 0.45, s: 1, hip: [-0.25, 1.86, -0.05], lf: [-0.68, 0, 0.3], rf: [0.05, 0, -0.35], rh: 0.6 }]);
const arm = (z, y = -0.92) => [0.52, y, z];
def('walk', { flow: true, yaw: 55 }, [{ d: 0.28, s: 0, lf: [-0.16, 0, 0.62], rf: [0.16, 0, -0.55], rh: 1, hip: [0, 1.92, 0], R: [0.42, -0.72, 0.6], L: [-0.56, -0.98, -0.42] }, { d: 0.28, s: 0, lf: [-0.16, 0, 0.05], rf: [0.16, 0.26, 0], rh: 0.6, hip: [-0.04, 2.02, 0], R: [0.56, -1, 0.1], L: [-0.56, -1, 0.1] },
  { d: 0.28, s: 0, lf: [-0.16, 0, -0.55], rf: [0.16, 0, 0.62], lh: 1, hip: [0, 1.92, 0], L: [-0.42, -0.72, 0.6], R: [0.56, -0.98, -0.42] }, { d: 0.28, s: 0, lf: [-0.16, 0.26, 0], rf: [0.16, 0, 0.05], lh: 0.6, hip: [0.04, 2.02, 0], L: [-0.56, -1, 0.1], R: [0.56, -1, 0.1] }]);
// ---------------- warm-up and stretch ----------------
const BK = { Lp: [-0.2, -0.3, -1], Rp: [0.2, -0.3, -1] };
const WAIST = { L: [-0.5, -0.86, 0.06], R: [0.5, -0.86, 0.06], Lp: [-1, 0, -0.5], Rp: [1, 0, -0.5] };
def('warm_neck', { yaw: 10, base: STAND }, [{ d: 1.5, s: 0, nk: [0, 0, 48] }, { d: 1, s: 0 }, { d: 1.5, s: 1, nk: [0, 0, -48] }, { d: 1, s: 1 }, { d: 1.5, s: 2, nk: [32, 0, 0] }, { d: 1.5, s: 2, nk: [-22, 0, 0] }]);
def('warm_shoulder', { flow: true, yaw: 35, base: STAND }, wheel(8, (a, k) => ({ d: 0.45, s: k < 0.35 ? 0 : k < 0.7 ? 1 : 2, ...both([0.6 + 0.42 * Math.max(0, -Math.sin(a)), -1.27 * Math.cos(a), Math.sin(a) * (Math.sin(a) > 0 ? 1.27 : 0.9)], null, { Lp: [-1, -0.15, -0.15], Rp: [1, -0.15, -0.15] }) })));
def('warm_wrist', { flow: true, yaw: 30, base: { ...STAND, ...both([0.34, -0.3, 0.82], null, DOWN) } }, wheel(8, (a, k) => ({ d: 0.28, s: k < 0.5 ? 0 : 1, wr: [Math.sin(a) * 0.8, Math.cos(a) * 0.8, 0] })));
def('warm_hip', { flow: true, yaw: 25, base: { ...WIDE, ...WAIST } }, wheel(8, (a, k) => ({ d: 0.4, s: k < 0.5 ? 0 : 1, hip: [Math.sin(a) * 0.2, 1.96, Math.cos(a) * 0.17], tilt: -Math.sin(a) * 10, lean: -Math.cos(a) * 10 })));
def('warm_ankle', { yaw: 30, base: { ...STAND, ...WAIST } }, [...wheel(6, (a) => ({ d: 0.35, s: 0, hip: [-0.12, 2.0, 0], rf: [0.4 + Math.sin(a) * 0.05, 0, 0.12 + Math.cos(a) * 0.05], rh: 0.95 + 0.15 * Math.sin(a), rt: 8 + 14 * Math.cos(a) })), ...wheel(6, (a) => ({ d: 0.35, s: 1, hip: [0.12, 2.0, 0], lf: [-0.4 - Math.sin(a) * 0.05, 0, 0.12 + Math.cos(a) * 0.05], lh: 0.95 + 0.15 * Math.sin(a), lt: 8 + 14 * Math.cos(a) }))]);
def('warm_arms', { flow: true, yaw: 20, base: STAND }, [{ d: 0.8, s: 0, ...both([1.55, 0, -0.12], null), Lp: [0, -1, -0.5], Rp: [0, -1, -0.5] }, { d: 0.8, s: 1, L: [0.3, 0.0, 0.78], R: [-0.3, -0.12, 0.66], Lp: [-1, -0.4, 0.5], Rp: [1, -0.4, 0.5] }]);
const REACH = { L: [-0.22, 1.24, 0.02], R: [0.22, 1.24, 0.02], Lp: [-1, 0, 0.3], Rp: [1, 0, 0.3] };
def('cool_stretch', { yaw: 20 }, [{ d: 1.8, s: 0, ...WIDE, ...REACH }, { d: 1.8, s: 1, ...WIDE, ...REACH, tilt: 24, hip: [-0.1, 1.99, 0] }, { d: 1.2, s: 0, ...WIDE, ...REACH }, { d: 1.8, s: 2, ...WIDE, ...REACH, tilt: -24, hip: [0.1, 1.99, 0] }, { d: 2, s: 3, hip: [0, 1.93, -0.28], lean: 128, hb: 0.72, nk: [18, 0, 0], W: true, L: [-0.3, 0.36, 0.42], R: [0.3, 0.36, 0.42] }]);
def('mobility_flow', { yaw: 35 }, [{ d: 0.8, s: 0, ...WIDE, ...both([1.2, 0.5, -0.1], null, BK) }, { d: 0.8, s: 0, ...WIDE, ...both([0.62, -1.05, -0.1], null, BK) }, { d: 0.8, s: 1, ...WIDE, ...WAIST, hip: [0.18, 1.96, 0.05], tilt: -9 }, { d: 0.8, s: 1, ...WIDE, ...WAIST, hip: [-0.18, 1.96, 0.05], tilt: 9 },
  { d: 2.4, s: 2, lf: [-0.46, 0, 0], rf: [0.46, 0, 0], toe: 28, hip: [0, 0.82, -0.42], lean: 30, nk: [-18, 0, 0], L: [-0.05, -0.42, 0.42], R: [0.05, -0.42, 0.42], Lp: [-1, -0.4, 0], Rp: [1, -0.4, 0], wr: [0, 3, 0.4] }, { d: 1.8, s: 3, ...WIDE, ...REACH }]);

export const MOTION = M3;
export const cycle3 = (id) => M3[id].keys.reduce((a, k) => a + k.d, 0);

// ---------------- joining the keys ----------------
const NUM = { lean: 0, tilt: 0, turn: 0, lh: 0, rh: 0, core: 0, squeeze: 0, hb: 0.75, tb: 0.35, footR: 0, toe: 8 }, VEC = { hip: [0, 2.03, 0], nk: [0, 0, 0], lf: [-0.3, 0, 0], rf: [0.3, 0, 0], wr: [0, 0, 0], L: [-0.62, -1.08, 0.08], R: [0.62, -1.08, 0.08], Lp: [-0.55, -0.8, -0.35], Rp: [0.55, -0.8, -0.35], Lk: null, Rk: null, ul: null, ur: null, u: null };
const cat = (a, b, c, d, t) => { const m1 = (c - a) / 2, m2 = (d - b) / 2, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2; };
export function keyAt(id, t) { // → { K: the pose in between, k: key index, step }
  const m = M3[id], ks = m.keys, n = ks.length, T = cycle3(id); let x = ((t % T) + T) % T, i = 0; while (x > ks[i].d && i < n - 1) { x -= ks[i].d; i++; }
  const e = Math.min(1, x / ks[i].d), A = ks[(i + n - 1) % n], B = ks[i], C = ks[(i + 1) % n], E = ks[(i + 2) % n], o = {};
  const soft = m.flow ? 0 : m.soft ?? 1, s = e * (1 - soft) + soft * e * e * e * (e * (6 * e - 15) + 10);
  const f = m.flow && n > 2 ? (g) => cat(g(A), g(B), g(C), g(E), e) : m.flow ? (g) => { const q = (1 - Math.cos(Math.PI * e)) / 2; return g(B) + (g(C) - g(B)) * q; } : (g) => g(B) + (g(C) - g(B)) * s;
  for (const k in NUM) if (B[k] != null || C[k] != null) o[k] = f(K => K[k] ?? NUM[k]);
  for (const k of ['lt', 'rt']) if (B[k] != null || C[k] != null) o[k] = f(K => K[k] ?? K.toe ?? 8);
  for (const k in VEC) if (B[k] || C[k]) o[k] = [0, 1, 2].map(j => f(K => (K[k] || VEC[k] || B[k] || C[k])[j]));
  // hands measured in the room on one side and from the chest on the other: body3d converts (W blends)
  o.W = !!B.W; o.W2 = !!C.W; o.flat = B.flat || C.flat ? f(K => (K.flat ? 1 : 0)) : 0; o.airL = B.airL || C.airL; o.bar = B.bar || C.bar; o.fist = B.fist && C.fist; o.kneel = B.kneel; o.e = s; o.B = B; o.C = C;
  return { K: o, k: i, step: e > 0.5 && !m.flow ? C.s : B.s };
}
