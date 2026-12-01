// Motion Arena – Virtual Gym exercise library.
// Every exercise is plain data + a few small functions, so adding one never touches the engine:
//   val(m, s, b)   → one number that moves from `from` (start position) to `to` (full range of motion)
//   gate(m)        → null when the body is in the right position, else a message (counting pauses)
//   faults[]       → form checks: sev 1 = minor (rep counts, fewer points) · 2 = major (rep NOT counted) · 3 = unsafe
//   base{}         → personal baselines learnt while the user stands at the start position
// m = body features from feats() below, s = side ('l' / 'r' / 'c'), b = baselines.
import { angle, dist, TEMPLATES, POSES } from '../engine.js';

// ---------------- body features (computed once per frame per player) ----------------
const SIDE_KEYS = { l: [11, 13, 15, 23, 25, 27, 29], r: [12, 14, 16, 24, 26, 28, 30] };
const deg = (r) => r * 57.2958;
export function feats(p) {
  const lm = p.lm, f = p.f, T = f.T;
  const sd = {};
  for (const s of ['l', 'r']) {
    const [sh, el, wr, hp, kn, an, he] = SIDE_KEYS[s].map(k => lm[k]);
    sd[s] = {
      sh, el, wr, hp, kn, an, he,
      elbow: angle(sh, el, wr), upperArm: angle(hp, sh, el), arm: angle(hp, sh, wr),
      knee: angle(hp, kn, an), hip: angle(sh, hp, kn), line: angle(sh, hp, an),
      wh: (hp.y - wr.y) / Math.max(20, hp.y - sh.y), // wrist height: 0 = hip level, 1 = shoulder level, ~2 = overhead
      shin: dist(kn, an), thighV: kn.y - hp.y,
      vis: sh.v + el.v + wr.v + hp.v + kn.v + an.v,
      // hip above (−) / below (+) the straight shoulder→ankle line (plank, push-up), in torso lengths
      sag: sagOf(sh, hp, an, T), sagK: sagOf(sh, hp, kn, T),
      abd: deg(Math.atan2(Math.abs(an.x - hp.x), Math.max(1, an.y - hp.y))), // leg out to the side (°)
    };
  }
  const side = sd.l.vis >= sd.r.vis ? 'l' : 'r';
  const sw = dist(f.ls, f.rs), hw = Math.max(8, dist(f.lh, f.rh));
  const lean = deg(Math.atan2(Math.abs(f.sm.x - f.hm.x), f.hm.y - f.sm.y)); // 0 upright … 90 lying
  const ankY = (f.la.y + f.ra.y) / 2, wm = { x: (f.lw.x + f.rw.x) / 2, y: (f.lw.y + f.rw.y) / 2 };
  return {
    p, f, T, sd, side, S: sd[side], view: sw < 0.42 * T ? 'side' : 'front', lean, sw, hw, ankY, wm,
    kneeIn: Math.abs(f.lk.x - f.rk.x) / Math.max(8, Math.abs(f.la.x - f.ra.x)),
    feetW: Math.abs(f.la.x - f.ra.x) / hw,
    tilt: (f.sm.x - f.hm.x) / T,
    thighV: (sd.l.thighV + sd.r.thighV) / 2,
    vis: (k) => lm[k].v,
  };
}
function sagOf(a, h, z, T) {
  const dx = z.x - a.x; if (Math.abs(dx) < 5) return 0;
  const t = (h.x - a.x) / dx, y = a.y + t * (z.y - a.y);
  return (h.y - y) / T;
}
const other = (s) => (s === 'l' ? 'r' : 'l');

// ---------------- extra demo figures (stick-figure keyframes) ----------------
const SIDE = { head: [0.08, 0.25], ls: [0, 0.75], rs: [0, 0.75], le: [0.02, 1.4], re: [0.02, 1.4], lw: [0.05, 2.0], rw: [0.05, 2.0], lh: [0, 1.8], rh: [0, 1.8], lk: [0.06, 2.6], rk: [0.06, 2.6], la: [0, 3.4], ra: [0, 3.4] };
const HINGE = { ...SIDE, head: [0.95, 1.12], ls: [0.65, 1.22], rs: [0.65, 1.22], le: [0.66, 1.85], re: [0.66, 1.85], lw: [0.66, 2.45], rw: [0.66, 2.45], lh: [-0.1, 1.85], rh: [-0.1, 1.85], lk: [0.08, 2.6], rk: [0.08, 2.6] };
const LIE = { head: [-1.75, 3.1], ls: [-1.3, 3.2], rs: [-1.3, 3.2], le: [-0.75, 3.28], re: [-0.75, 3.28], lw: [-0.2, 3.3], rw: [-0.2, 3.3], lh: [0, 3.2], rh: [0, 3.2], lk: [0.65, 2.6], rk: [0.65, 2.6], la: [1.15, 3.35], ra: [1.15, 3.35] };
const PU = TEMPLATES.pushUp;
Object.assign(TEMPLATES, {
  curlUp: { le: [-0.48, 1.4], re: [0.48, 1.4], lw: [-0.5, 0.85], rw: [0.5, 0.85] },
  pressDown: { le: [-0.95, 1.05], re: [0.95, 1.05], lw: [-0.85, 0.35], rw: [0.85, 0.35] },
  pressUp: { le: [-0.62, 0.12], re: [0.62, 0.12], lw: [-0.5, -0.5], rw: [0.5, -0.5] },
  frontUp: { le: [-0.45, 0.95], re: [0.45, 0.95], lw: [-0.42, 0.78], rw: [0.42, 0.78] },
  uprightUp: { le: [-0.9, 0.65], re: [0.9, 0.65], lw: [-0.22, 0.95], rw: [0.22, 0.95] },
  triDown: { le: [-0.38, -0.05], re: [0.38, -0.05], lw: [-0.15, 0.4], rw: [0.15, 0.4] },
  triUp: { le: [-0.38, -0.05], re: [0.38, -0.05], lw: [-0.25, -0.7], rw: [0.25, -0.7] },
  apartIn: { le: [-0.42, 0.85], re: [0.42, 0.85], lw: [-0.35, 0.8], rw: [0.35, 0.8] },
  calfUp: { head: [0, 0.1], ls: [-0.4, 0.6], rs: [0.4, 0.6], le: [-0.5, 1.25], re: [0.5, 1.25], lw: [-0.55, 1.85], rw: [0.55, 1.85], lh: [-0.28, 1.65], rh: [0.28, 1.65], lk: [-0.3, 2.45], rk: [0.3, 2.45], la: [-0.3, 3.22], ra: [0.3, 3.22] },
  legOutL: { lk: [-0.62, 2.55], la: [-1.0, 3.25] },
  legOutR: { rk: [0.62, 2.55], ra: [1.0, 3.25] },
  kickL: { la: [-0.35, 2.05] }, kickR: { ra: [0.35, 2.05] },
  sideStand: SIDE,
  hinge: HINGE,
  rowUp: { ...HINGE, le: [0.3, 1.5], re: [0.3, 1.5], lw: [0.6, 1.8], rw: [0.6, 1.8] },
  kickIn: { ...HINGE, le: [0.25, 1.55], re: [0.25, 1.55], lw: [0.6, 1.95], rw: [0.6, 1.95] },
  kickOut: { ...HINGE, le: [0.25, 1.55], re: [0.25, 1.55], lw: [-0.35, 1.7], rw: [-0.35, 1.7] },
  gmUp: { ...SIDE, le: [0.35, 0.45], re: [0.35, 0.45], lw: [0.1, 0.2], rw: [0.1, 0.2] },
  gmDown: { ...HINGE, le: [1.0, 0.95], re: [1.0, 0.95], lw: [0.95, 1.05], rw: [0.95, 1.05] },
  lungeDown: { ...SIDE, head: [0.08, 0.8], ls: [0, 1.3], rs: [0, 1.3], le: [0.02, 1.9], re: [0.02, 1.9], lw: [0.04, 2.45], rw: [0.04, 2.45], lh: [0, 2.35], rh: [0, 2.35], lk: [0.78, 2.45], la: [0.78, 3.4], rk: [-0.45, 3.2], ra: [-1.15, 3.35] },
  dipUp: { head: [0.05, 0.95], ls: [0, 1.45], rs: [0, 1.45], le: [-0.25, 1.95], re: [-0.25, 1.95], lw: [-0.4, 2.35], rw: [-0.4, 2.35], lh: [0.05, 2.3], rh: [0.05, 2.3], lk: [0.85, 2.35], rk: [0.85, 2.35], la: [0.9, 3.4], ra: [0.9, 3.4] },
  dipDown: { head: [0.05, 1.4], ls: [0, 1.9], rs: [0, 1.9], le: [-0.5, 1.85], re: [-0.5, 1.85], lw: [-0.4, 2.35], rw: [-0.4, 2.35], lh: [0.05, 2.75], rh: [0.05, 2.75], lk: [0.85, 2.6], rk: [0.85, 2.6], la: [0.95, 3.4], ra: [0.95, 3.4] },
  lie: LIE,
  bridgeUp: { ...LIE, lh: [0, 2.6], rh: [0, 2.6], lk: [0.65, 2.35], rk: [0.65, 2.35] },
  situpUp: { ...LIE, head: [-0.4, 1.95], ls: [-0.32, 2.4], rs: [-0.32, 2.4], le: [0.05, 2.55], re: [0.05, 2.55], lw: [0.3, 2.35], rw: [0.3, 2.35] },
  crunchUp: { ...LIE, head: [-1.35, 2.65], ls: [-1.0, 2.9], rs: [-1.0, 2.9], le: [-0.55, 3.0], re: [-0.55, 3.0], lw: [-0.1, 2.95], rw: [-0.1, 2.95] },
  legsFlat: { ...LIE, lk: [0.8, 3.25], rk: [0.8, 3.25], la: [1.6, 3.3], ra: [1.6, 3.3] },
  legsUp: { ...LIE, lk: [0.3, 2.45], rk: [0.3, 2.45], la: [0.5, 1.65], ra: [0.5, 1.65] },
  floorDown: { ...LIE, le: [-1.3, 3.3], re: [-1.3, 3.3], lw: [-1.3, 2.8], rw: [-1.3, 2.8] },
  floorUp: { ...LIE, le: [-1.3, 2.75], re: [-1.3, 2.75], lw: [-1.3, 2.2], rw: [-1.3, 2.2] },
  climbL: { ...PU, lk: [-0.35, 2.95], la: [0.25, 3.3] },
  climbR: { ...PU, rk: [-0.35, 2.95], ra: [0.25, 3.3] },
  kneePushUp: { ...PU, lk: [1.0, 3.35], rk: [1.0, 3.35], la: [1.6, 3.0], ra: [1.6, 3.0] },
  kneePushDown: { ...TEMPLATES.pushDown, lk: [1.0, 3.35], rk: [1.0, 3.35], la: [1.6, 3.0], ra: [1.6, 3.0] },
  pikeUp: { head: [-0.95, 3.0], ls: [-0.85, 2.6], rs: [-0.85, 2.6], le: [-0.95, 3.0], re: [-0.95, 3.0], lw: [-1.05, 3.4], rw: [-1.05, 3.4], lh: [0, 1.75], rh: [0, 1.75], lk: [0.45, 2.6], rk: [0.45, 2.6], la: [0.9, 3.4], ra: [0.9, 3.4] },
  pikeDown: { head: [-1.05, 3.3], ls: [-0.75, 2.9], rs: [-0.75, 2.9], le: [-0.45, 3.1], re: [-0.45, 3.1], lw: [-1.05, 3.4], rw: [-1.05, 3.4], lh: [0, 1.95], rh: [0, 1.95], lk: [0.45, 2.7], rk: [0.45, 2.7], la: [0.9, 3.4], ra: [0.9, 3.4] },
  superman: { head: [-1.6, 2.75], ls: [-1.15, 2.95], rs: [-1.15, 2.95], le: [-1.65, 2.7], re: [-1.65, 2.7], lw: [-2.1, 2.55], rw: [-2.1, 2.55], lh: [0.2, 3.25], rh: [0.2, 3.25], lk: [0.95, 3.15], rk: [0.95, 3.15], la: [1.7, 2.95], ra: [1.7, 2.95] },
  sidePlank: { head: [-1.4, 1.55], ls: [-1.0, 1.95], rs: [-1.0, 1.95], le: [-1.05, 2.6], re: [-1.0, 1.3], lw: [-0.6, 2.65], rw: [-1.0, 0.75], lh: [0.2, 2.6], rh: [0.2, 2.6], lk: [0.9, 2.95], rk: [0.9, 2.95], la: [1.6, 3.35], ra: [1.6, 3.35] },
  twistL: { head: [0, 1.0], ls: [-0.4, 1.5], rs: [0.4, 1.5], le: [-0.75, 2.0], re: [-0.2, 2.0], lw: [-0.9, 2.3], rw: [-0.75, 2.3], lh: [-0.3, 2.6], rh: [0.3, 2.6], lk: [-0.35, 2.2], rk: [0.35, 2.2], la: [-0.35, 3.0], ra: [0.35, 3.0] },
  twistR: { head: [0, 1.0], ls: [-0.4, 1.5], rs: [0.4, 1.5], re: [0.75, 2.0], le: [0.2, 2.0], rw: [0.9, 2.3], lw: [0.75, 2.3], lh: [-0.3, 2.6], rh: [0.3, 2.6], lk: [-0.35, 2.2], rk: [0.35, 2.2], la: [-0.35, 3.0], ra: [0.35, 3.0] },
  sideLungeL: { lh: [-0.4, 2.2], rh: [0.15, 2.2], ls: [-0.5, 1.2], rs: [0.3, 1.2], head: [-0.15, 0.7], lk: [-1.1, 2.5], la: [-1.15, 3.4], rk: [0.6, 2.8], ra: [0.9, 3.4], le: [-0.6, 1.8], lw: [-0.3, 1.6], re: [0.4, 1.8], rw: [0.05, 1.6] },
  sideLungeR: { rh: [0.4, 2.2], lh: [-0.15, 2.2], rs: [0.5, 1.2], ls: [-0.3, 1.2], head: [0.15, 0.7], rk: [1.1, 2.5], ra: [1.15, 3.4], lk: [-0.6, 2.8], la: [-0.9, 3.4], re: [0.6, 1.8], rw: [0.3, 1.6], le: [-0.4, 1.8], lw: [-0.05, 1.6] },
  upperL: { le: [-0.55, 1.05], lw: [-0.35, 0.35] }, upperR: { re: [0.55, 1.05], rw: [0.35, 0.35] },
  hipCircle1: { lh: [-0.45, 1.8], rh: [0.15, 1.8], lw: [-0.3, 1.75], rw: [0.3, 1.75], le: [-0.6, 1.4], re: [0.6, 1.4] },
  hipCircle2: { lh: [-0.15, 1.8], rh: [0.45, 1.8], lw: [-0.3, 1.75], rw: [0.3, 1.75], le: [-0.6, 1.4], re: [0.6, 1.4] },
  twistStandL: { le: [-0.95, 0.85], re: [0.05, 0.9], lw: [-1.35, 0.85], rw: [-0.45, 0.85] },
  twistStandR: { re: [0.95, 0.85], le: [-0.05, 0.9], rw: [1.35, 0.85], lw: [0.45, 0.85] },
  quadL: { lk: [-0.3, 2.6], la: [-0.35, 1.95], lw: [-0.45, 2.0], le: [-0.55, 1.45], re: [0.95, 0.9], rw: [1.35, 0.7] },
});

// ---------------- muscles (ids are used by the muscle map) ----------------
export const MUSCLES = {
  chest: { name: 'Chest (Pectorals)', hi: 'छाती', fn: 'Pushes the arms forward and across the body.' },
  frontDelt: { name: 'Front Shoulder', hi: 'कंधा (आगे)', fn: 'Lifts the arm forward and overhead.' },
  sideDelt: { name: 'Side Shoulder', hi: 'कंधा (साइड)', fn: 'Lifts the arm out to the side.' },
  rearDelt: { name: 'Rear Shoulder', hi: 'कंधा (पीछे)', fn: 'Pulls the arm backward; keeps shoulders healthy.' },
  biceps: { name: 'Biceps', hi: 'बाइसेप्स', fn: 'Bends the elbow and turns the palm up.' },
  triceps: { name: 'Triceps', hi: 'ट्राइसेप्स', fn: 'Straightens the elbow (pushing and pressing).' },
  forearms: { name: 'Forearms & Grip', hi: 'कलाई / पकड़', fn: 'Grip strength; helps bend the elbow.' },
  abs: { name: 'Abs (Rectus abdominis)', hi: 'पेट', fn: 'Bends the trunk forward and keeps the core tight.' },
  obliques: { name: 'Obliques', hi: 'साइड पेट', fn: 'Twists and bends the trunk to the side.' },
  traps: { name: 'Trapezius', hi: 'ट्रैप्स', fn: 'Lifts and pulls the shoulder blades together.' },
  lats: { name: 'Lats (Latissimus dorsi)', hi: 'पीठ (लैट्स)', fn: 'Pulls the arms down and back (rows, pull-ups).' },
  rhomboids: { name: 'Upper back (Rhomboids)', hi: 'ऊपरी पीठ', fn: 'Squeezes the shoulder blades together; better posture.' },
  lowerBack: { name: 'Lower back (Erector spinae)', hi: 'कमर', fn: 'Keeps the spine straight; lifts the trunk from bent.' },
  glutes: { name: 'Glutes', hi: 'कूल्हे', fn: 'Extends the hip: standing up, climbing, jumping.' },
  abductors: { name: 'Outer hip (Glute medius)', hi: 'बाहरी कूल्हा', fn: 'Lifts the leg sideways; keeps knees from caving in.' },
  quads: { name: 'Quadriceps', hi: 'जांघ (आगे)', fn: 'Straightens the knee: squats, lunges, stairs.' },
  adductors: { name: 'Inner thigh (Adductors)', hi: 'अंदरूनी जांघ', fn: 'Pulls the legs together; stabilises squats.' },
  hamstrings: { name: 'Hamstrings', hi: 'जांघ (पीछे)', fn: 'Bends the knee and extends the hip.' },
  calves: { name: 'Calves', hi: 'पिंडली', fn: 'Lifts the heel: walking, running, jumping.' },
};

// ---------------- groups (library tabs) ----------------
export const GROUPS = [
  ['chest', 'Chest', 'छाती', '#ff6b6b'], ['shoulders', 'Shoulders', 'कंधे', '#ffa94d'], ['back', 'Back', 'पीठ', '#4dabf7'],
  ['biceps', 'Biceps', 'बाइसेप्स', '#e599f7'], ['triceps', 'Triceps', 'ट्राइसेप्स', '#b197fc'], ['legs', 'Legs', 'पैर', '#69db7c'],
  ['glutes', 'Glutes & Calves', 'कूल्हे/पिंडली', '#38d9a9'], ['core', 'Core & Abs', 'पेट', '#ffd43b'], ['cardio', 'Cardio & HIIT', 'कार्डियो', '#ff8787'],
  ['warmup', 'Warm-up & Stretch', 'वार्म-अप', '#74c0fc'],
];

// ---------------- the exercises ----------------
const PUSH_GATE = (min) => (m) => m.lean < min ? { en: 'Get into position, side-on to the camera', hi: 'पोज़िशन में आओ, कैमरे की तरफ़ साइड से' } : null;
const SIDE_VIEW = 'Phone low, at your side (side view) • फ़ोन नीचे, साइड में रखो';
const FLOOR_VIEW = 'Phone on the floor, 2 m to your side • फ़ोन ज़मीन पर, साइड में';
const SAG = [
  { id: 'sag', test: (m) => m.S.sag > 0.3, sev: 2, en: 'Hips sagging! Rep not counted', hi: 'कमर नीचे गिर रही है' },
  { id: 'sag1', test: (m) => m.S.sag > 0.17, sev: 1, en: 'Tighten your core, hips up a little', hi: 'पेट टाइट, कमर थोड़ी ऊपर' },
  { id: 'pike', test: (m) => m.S.sag < -0.3, sev: 1, en: 'Hips too high – make a straight line', hi: 'कमर बहुत ऊपर, सीधी लाइन बनाओ' },
];
const SWING = [
  { id: 'swing2', test: (m) => m.lean > 25, sev: 2, en: "Don't swing your body – rep not counted", hi: 'शरीर मत झुलाओ' },
  { id: 'swing', test: (m) => m.lean > 14, sev: 1, en: 'Keep your body still, core tight', hi: 'शरीर स्थिर, पेट टाइट' },
];
const UPRIGHT_LEAN = (deg, en = 'Keep your chest up', hi = 'छाती ऊपर रखो') => ({ id: 'lean', at: 'peak', test: (m) => m.lean > deg, sev: 1, en, hi });

export const LIB = {};
const add = (id, o) => { LIB[id] = { id, mode: 'single', type: 'reps', view: 'front', minT: 0.8, lvl: 1, equip: 'none', faults: [], per: 0.9, ...o }; };

// ===== CHEST =====
add('pushup', {
  name: 'Push-ups', hi: 'पुश-अप', icon: '💪', group: 'chest', view: 'side', setup: SIDE_VIEW, lvl: 2, floor: true,
  mus: { p: ['chest', 'triceps'], s: ['frontDelt', 'abs'], t: ['obliques', 'glutes', 'quads'] },
  gate: PUSH_GATE(42), val: (m) => m.S.elbow, from: 155, to: 95, toLv: [105, 95, 85], need: ['arm', 'legC'], minT: 0.9,
  faults: SAG, partial: { en: 'Half push-up – chest lower', hi: 'आधा पुश-अप, और नीचे जाओ' },
  reps: [6, 10, 15], met: 8, demo: ['pushUp', 'pushDown'], wide: true, per: 1.0, easier: 'kneePushup', harder: 'diamondPushup',
  cue: 'Hands under shoulders, body straight, chest down, push up', cueHi: 'हाथ कंधों के नीचे, शरीर सीधा, नीचे जाओ और ऊपर',
  steps: ['Hands a bit wider than shoulders', 'Body straight from head to heels', 'Lower chest till elbows bend ~90°, push back up'],
  safety: 'Stop if you feel wrist or shoulder pain. Knee push-ups are fine.',
});
add('kneePushup', {
  name: 'Knee Push-ups', hi: 'घुटने टेककर पुश-अप', icon: '🙇', group: 'chest', view: 'side', setup: SIDE_VIEW, lvl: 1, floor: true,
  mus: { p: ['chest', 'triceps'], s: ['frontDelt'], t: ['abs'] },
  gate: PUSH_GATE(45), val: (m) => m.S.elbow, from: 155, to: 100, toLv: [110, 100, 90], need: ['arm'], minT: 0.8,
  faults: [{ id: 'sag', test: (m) => m.S.sagK > 0.3, sev: 2, en: 'Hips sagging! Straight line knees-to-head', hi: 'कमर सीधी रखो' }, { id: 'pike', test: (m) => m.S.sagK < -0.35, sev: 1, en: 'Lower your hips', hi: 'कमर नीचे करो' }],
  partial: { en: 'Go lower – chest towards floor', hi: 'और नीचे जाओ' }, reps: [6, 10, 14], met: 5, demo: ['kneePushUp', 'kneePushDown'], wide: true, harder: 'pushup',
  cue: 'Knees on the floor, body straight from knees to head', cueHi: 'घुटने ज़मीन पर, घुटनों से सिर तक सीधा',
  steps: ['Knees down, hands under shoulders', 'Keep hips in line', 'Chest down, push up'], safety: 'Use a mat or folded towel under the knees.',
});
add('inclinePushup', {
  name: 'Incline Push-ups', hi: 'इनक्लाइन पुश-अप', icon: '🛏️', group: 'chest', view: 'side', setup: SIDE_VIEW + ' • hands on bed / sofa', lvl: 1,
  mus: { p: ['chest'], s: ['triceps', 'frontDelt'], t: ['abs'] }, equip: 'bed',
  gate: PUSH_GATE(20), val: (m) => m.S.elbow, from: 155, to: 100, toLv: [110, 100, 90], need: ['arm'], minT: 0.8, faults: SAG.slice(0, 2),
  reps: [8, 12, 15], met: 4, demo: ['pushUp', 'pushDown'], wide: true, harder: 'pushup',
  cue: 'Hands on a bed or sofa edge, body straight, chest to the edge', cueHi: 'हाथ बेड/सोफ़े पर, शरीर सीधा',
  steps: ['Hands on a sturdy bed / sofa edge', 'Walk feet back, body straight', 'Lower chest to the edge, push away'], safety: 'Make sure the surface does not slide.',
});
add('diamondPushup', {
  name: 'Diamond Push-ups', hi: 'डायमंड पुश-अप', icon: '💎', group: 'triceps', view: 'side', setup: SIDE_VIEW, lvl: 3, floor: true,
  mus: { p: ['triceps', 'chest'], s: ['frontDelt'], t: ['abs'] },
  gate: PUSH_GATE(42), val: (m) => m.S.elbow, from: 155, to: 100, toLv: [110, 100, 90], need: ['arm'], minT: 0.9, faults: SAG,
  reps: [4, 8, 12], met: 8, demo: ['pushUp', 'pushDown'], wide: true, easier: 'kneePushup',
  cue: 'Hands close together under your chest, elbows back', cueHi: 'हाथ पास-पास छाती के नीचे',
  steps: ['Thumbs and index fingers make a diamond', 'Elbows go back, close to body', 'Chest to hands, push up'], safety: 'Hard on wrists – warm up first.',
});
add('floorPress', {
  name: 'Dumbbell Floor Press', hi: 'फ़्लोर प्रेस', icon: '🏋️', group: 'chest', view: 'side', setup: FLOOR_VIEW, lvl: 1, equip: 'dumbbell', floor: true,
  mus: { p: ['chest', 'triceps'], s: ['frontDelt'], t: [] },
  gate: (m) => m.lean < 55 ? { en: 'Lie on your back, side-on to the camera', hi: 'पीठ के बल लेटो, साइड से' } : null,
  val: (m) => m.S.elbow, from: 100, to: 155, toLv: [145, 155, 160], need: ['arm'], minT: 0.9,
  reps: [8, 12, 15], met: 4, demo: ['floorDown', 'floorUp'], wide: true,
  cue: 'Lie on your back, press the weights straight up, lower till elbows touch the floor', cueHi: 'लेटकर वज़न ऊपर दबाओ, कोहनी ज़मीन तक लाओ',
  steps: ['Lie on back, knees bent', 'Elbows on floor at 45° from body', 'Press up until arms are straight'], safety: 'No dumbbells? Use filled water bottles.',
});

// ===== SHOULDERS =====
add('shoulderPress', {
  name: 'Shoulder Press', hi: 'शोल्डर प्रेस', icon: '🏋️', group: 'shoulders', mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['frontDelt', 'sideDelt'], s: ['triceps', 'traps'], t: ['abs'] },
  side: (m, s) => m.sd[s].wr.y < m.sd[s].sh.y + 0.15 * m.T, // hand at least up near the shoulder
  val: (m, s) => m.sd[s].wh, from: 1.25, to: 1.95, toLv: [1.85, 1.95, 2.05], need: ['arm'], minT: 0.9,
  faults: [{ id: 'lock', at: 'max', test: (m, s) => m.sd[s].elbow < 140, sev: 1, en: 'Straighten your arms at the top', hi: 'ऊपर हाथ पूरे सीधे करो' }, ...SWING],
  partial: { en: 'Push all the way up', hi: 'पूरा ऊपर तक दबाओ' }, sym: { en: 'Press both arms evenly', hi: 'दोनों हाथ बराबर' },
  reps: [8, 12, 15], met: 5, demo: ['pressDown', 'pressUp'], harder: 'pikePushup',
  cue: 'Weights at ear level, press straight up overhead, lower slowly', cueHi: 'वज़न कान के पास से सीधा ऊपर दबाओ',
  steps: ['Hold weights at shoulder / ear level', 'Press up until arms are straight', 'Lower with control to ear level'], safety: "Don't arch your lower back. Use bottles if you have no dumbbells.",
});
add('lateralRaise', {
  name: 'Lateral Raises', hi: 'लेटरल रेज़', icon: '🦅', group: 'shoulders', mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['sideDelt'], s: ['frontDelt', 'traps'], t: [] },
  val: (m, s) => m.sd[s].arm, from: 25, to: 80, toLv: [70, 80, 85], need: ['arm'], minT: 0.9,
  faults: [{ id: 'high', at: 'peak', test: (m, s) => m.sd[s].arm > 118, sev: 1, en: 'Stop at shoulder height', hi: 'कंधे की ऊँचाई पर रुको' },
    { id: 'bend', at: 'peak', test: (m, s) => m.sd[s].elbow < 125, sev: 1, en: 'Keep arms almost straight', hi: 'हाथ लगभग सीधे रखो' }, ...SWING],
  partial: { en: 'Raise arms higher – to shoulder level', hi: 'हाथ कंधे तक उठाओ' }, sym: { en: 'Lift both arms evenly', hi: 'दोनों हाथ बराबर उठाओ' },
  reps: [10, 12, 15], met: 3.5, demo: ['base', 'tpose'],
  cue: 'Arms out to the sides up to shoulder height, lower slowly', cueHi: 'हाथ साइड से कंधे तक उठाओ, धीरे नीचे',
  steps: ['Stand tall, weights by your sides', 'Lift arms out to shoulder height', 'Lower slowly, no swinging'], safety: 'Use light weights. Bottles work great.',
});
add('frontRaise', {
  name: 'Front Raises', hi: 'फ़्रंट रेज़', icon: '🙋', group: 'shoulders', mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['frontDelt'], s: ['sideDelt', 'chest'], t: ['abs'] },
  val: (m, s) => m.sd[s].wh, from: 0.2, to: 0.9, toLv: [0.8, 0.9, 0.95], need: ['arm'], minT: 0.9,
  faults: [{ id: 'high', at: 'peak', test: (m, s) => m.sd[s].wh > 1.55, sev: 1, en: 'Stop at shoulder height', hi: 'कंधे की ऊँचाई पर रुको' }, ...SWING],
  partial: { en: 'Lift to shoulder height', hi: 'कंधे तक उठाओ' }, reps: [10, 12, 15], met: 3.5, demo: ['base', 'frontUp'],
  cue: 'Raise the weights in front of you to shoulder height', cueHi: 'वज़न सामने कंधे तक उठाओ',
  steps: ['Weights in front of thighs', 'Lift straight arms to shoulder height', 'Lower with control'], safety: 'Keep the core tight; no leaning back.',
});
add('uprightRow', {
  name: 'Upright Rows', hi: 'अपराइट रो', icon: '⬆️', group: 'shoulders', mode: 'either', lvl: 2, equip: 'dumbbell',
  mus: { p: ['sideDelt', 'traps'], s: ['biceps', 'frontDelt'], t: ['forearms'] },
  val: (m, s) => m.sd[s].wh, from: 0.2, to: 0.75, toLv: [0.7, 0.75, 0.8], need: ['arm'], minT: 0.9,
  faults: [{ id: 'elb', at: 'peak', test: (m, s) => m.sd[s].el.y > m.sd[s].wr.y + 0.1 * m.T, sev: 1, en: 'Lead with your elbows – elbows above hands', hi: 'कोहनी हाथों से ऊपर' },
    { id: 'high', at: 'peak', test: (m, s) => m.sd[s].wh > 1.2, sev: 1, en: 'Only up to chest height', hi: 'सिर्फ़ छाती तक' }],
  reps: [10, 12, 15], met: 4, demo: ['base', 'uprightUp'],
  cue: 'Pull the weights up along your body to chest height, elbows high', cueHi: 'वज़न शरीर के पास से छाती तक खींचो',
  steps: ['Weights in front of thighs', 'Pull up close to the body, elbows lead', 'Stop at chest height, lower slowly'], safety: 'Stop if you feel a pinch in the shoulder.',
});
add('pikePushup', {
  name: 'Pike Push-ups', hi: 'पाइक पुश-अप', icon: '🔺', group: 'shoulders', view: 'side', setup: SIDE_VIEW, lvl: 3, floor: true,
  mus: { p: ['frontDelt', 'sideDelt'], s: ['triceps', 'traps'], t: ['abs'] },
  gate: (m) => m.S.hip > 125 ? { en: 'Hips up – make an upside-down V', hi: 'कमर ऊपर, उल्टा V बनाओ' } : null,
  val: (m) => m.S.elbow, from: 155, to: 100, toLv: [115, 100, 90], need: ['arm', 'legC'], minT: 1.0,
  reps: [5, 8, 12], met: 7, demo: ['pikeUp', 'pikeDown'], wide: true, easier: 'shoulderPress',
  cue: 'Hips high like a V, bend elbows to bring your head to the floor', cueHi: 'कमर ऊपर V जैसा, सिर ज़मीन की ओर',
  steps: ['Hands and feet on floor, hips high', 'Bend elbows, head goes towards the floor', 'Push back up'], safety: 'Go slow; do not drop onto your head.',
});

// ===== BACK =====
add('bentRow', {
  name: 'Bent-over Rows', hi: 'बेंट-ओवर रो', icon: '🚣', group: 'back', view: 'side', setup: SIDE_VIEW, mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['lats', 'rhomboids'], s: ['biceps', 'rearDelt'], t: ['lowerBack', 'forearms'] },
  gate: (m) => m.lean < 28 ? { en: 'Bend forward from the hips, back flat', hi: 'कमर से आगे झुको, पीठ सीधी' } : null,
  val: (m, s) => m.sd[s].elbow, from: 150, to: 95, toLv: [105, 95, 85], need: ['arm'], minT: 0.9,
  faults: [{ id: 'up', test: (m) => m.lean < 22, sev: 1, en: 'Stay bent over', hi: 'झुके रहो' }],
  partial: { en: 'Pull elbows further back', hi: 'कोहनी और पीछे खींचो' }, reps: [8, 12, 15], met: 5, demo: ['hinge', 'rowUp'],
  cue: 'Bend forward, pull the weights to your belly, squeeze your back', cueHi: 'आगे झुककर वज़न पेट की ओर खींचो',
  steps: ['Knees soft, bend forward ~45°, back flat', 'Pull elbows back to your hips', 'Lower slowly till arms are straight'], safety: 'Keep the back flat, never rounded. Bottles / a bag work too.',
});
add('pullApart', {
  name: 'Band Pull-Apart / Reverse Fly', hi: 'पुल-अपार्ट', icon: '↔️', group: 'back', mode: 'single', lvl: 1, equip: 'band',
  mus: { p: ['rearDelt', 'rhomboids'], s: ['traps'], t: ['sideDelt'] },
  val: (m) => Math.abs(m.f.lw.x - m.f.rw.x) / Math.max(10, m.sw), from: 1.3, to: 3.0, toLv: [2.6, 3.0, 3.4], need: ['armL', 'armR'], minT: 0.8,
  faults: [{ id: 'h', test: (m) => Math.abs(m.f.lw.y - m.f.ls.y) > 0.6 * m.T || Math.abs(m.f.rw.y - m.f.rs.y) > 0.6 * m.T, sev: 1, en: 'Keep arms at shoulder height', hi: 'हाथ कंधे की ऊँचाई पर' }],
  partial: { en: 'Pull arms wider apart', hi: 'हाथ और खोलो' }, reps: [12, 15, 20], met: 3, demo: ['apartIn', 'tpose'],
  cue: 'Arms straight in front at shoulder height, pull them wide apart', cueHi: 'हाथ सामने, फिर दोनों तरफ़ खोलो',
  steps: ['Hold a band (or towel / light bottles) in front', 'Pull hands wide to the sides', 'Squeeze shoulder blades, return slowly'], safety: 'Keep shoulders down, away from ears.',
});
add('rdl', {
  name: 'Romanian Deadlift', hi: 'रोमानियन डेडलिफ़्ट', icon: '🏋️', group: 'back', view: 'side', setup: SIDE_VIEW, lvl: 2, equip: 'dumbbell',
  mus: { p: ['hamstrings', 'glutes'], s: ['lowerBack'], t: ['forearms', 'traps'] },
  val: (m) => m.S.hip, from: 165, to: 110, toLv: [120, 110, 100], need: ['legC'], minT: 1.2,
  faults: [{ id: 'knee', test: (m) => m.S.knee < 125, sev: 1, en: 'Push hips back – knees only slightly bent', hi: 'कमर पीछे, घुटने थोड़े मुड़े' }],
  partial: { en: 'Hinge a bit deeper', hi: 'थोड़ा और झुको' }, reps: [8, 10, 12], met: 5, demo: ['sideStand', 'hinge'], harder: 'deadlift',
  cue: 'Push hips back, slide weights down your legs, stand up squeezing glutes', cueHi: 'कमर पीछे धकेलो, वज़न पैरों के साथ नीचे',
  steps: ['Stand tall, weights in front', 'Push hips back, back flat, knees soft', 'Stand up by squeezing glutes'], safety: 'Never round your back. Start light.',
});
add('deadlift', {
  name: 'Deadlift', hi: 'डेडलिफ़्ट', icon: '🏋️‍♂️', group: 'back', view: 'side', setup: SIDE_VIEW, lvl: 3, equip: 'dumbbell',
  mus: { p: ['glutes', 'hamstrings', 'lowerBack'], s: ['quads', 'traps'], t: ['forearms', 'abs'] },
  val: (m) => m.S.hip, from: 165, to: 100, toLv: [110, 100, 90], need: ['legC'], minT: 1.2,
  reps: [6, 8, 10], met: 6, demo: ['sideStand', 'squat'], easier: 'rdl',
  cue: 'Hips back and down, flat back, lift by driving through the floor', cueHi: 'पीठ सीधी, ज़मीन धकेलकर उठो',
  steps: ['Feet hip-width, weights in front', 'Hips back & down, chest up, back flat', 'Drive up, lock hips at top'], safety: 'Flat back always. Stop if your lower back hurts.',
});
add('goodMorning', {
  name: 'Good Mornings', hi: 'गुड मॉर्निंग', icon: '🌅', group: 'back', view: 'side', setup: SIDE_VIEW, lvl: 1,
  mus: { p: ['hamstrings', 'lowerBack'], s: ['glutes'], t: ['abs'] },
  val: (m) => m.S.hip, from: 165, to: 115, toLv: [125, 115, 105], need: ['legC'], minT: 1.2,
  faults: [{ id: 'knee', test: (m) => m.S.knee < 125, sev: 1, en: 'Hips back, knees only slightly bent', hi: 'कमर पीछे, घुटने हल्के' }],
  reps: [10, 12, 15], met: 3.5, demo: ['gmUp', 'gmDown'],
  cue: 'Hands behind head, hinge forward from the hips, back flat', cueHi: 'हाथ सिर के पीछे, कमर से आगे झुको',
  steps: ['Hands behind head', 'Push hips back, bow forward, back flat', 'Stand up tall'], safety: 'Go only as low as you can keep your back flat.',
});
add('superman', {
  name: 'Superman Hold', hi: 'सुपरमैन', icon: '🦸', group: 'back', type: 'hold', view: 'side', setup: FLOOR_VIEW, lvl: 1, floor: true,
  mus: { p: ['lowerBack', 'glutes'], s: ['rhomboids', 'hamstrings'], t: ['rearDelt'] },
  hold: (m) => m.lean > 55 && m.S.sh.y < m.S.hp.y - 0.08 * m.T && m.S.an.y < m.S.kn.y + 0.05 * m.T,
  need: ['legC'], secs: [15, 25, 35], met: 3, demo: ['superman'], wide: true,
  cue: 'Lie on your belly, lift arms, chest and legs off the floor', cueHi: 'पेट के बल लेटो, हाथ-पैर-छाती ऊपर उठाओ',
  steps: ['Lie face down, arms forward', 'Lift arms, chest and legs together', 'Hold, breathe, look at the floor'], safety: 'Keep the neck neutral; small lift is enough.',
});

// ===== BICEPS =====
const CURL = {
  group: 'biceps', mode: 'either', lvl: 1, equip: 'dumbbell', mus: { p: ['biceps'], s: ['forearms'], t: ['frontDelt'] },
  // wrist height works in front AND side view (the 2-D elbow angle hides the forearm when it points at the camera)
  val: (m, s) => m.sd[s].wh, from: 0.15, to: 0.72, toLv: [0.65, 0.72, 0.78], need: ['arm'], minT: 0.9,
  faults: [{ id: 'elb2', test: (m, s) => m.sd[s].upperArm > 70 || (m.view === 'front' && m.sd[s].el.y - m.sd[s].sh.y < 0.25 * m.T), sev: 2, en: 'Elbow is lifting – rep not counted', hi: 'कोहनी ऊपर मत उठाओ' },
    { id: 'elb', test: (m, s) => m.sd[s].upperArm > 40 || (m.view === 'front' && m.sd[s].el.y - m.sd[s].sh.y < 0.42 * m.T), sev: 1, en: 'Keep elbows pinned to your sides', hi: 'कोहनी शरीर से चिपकाकर रखो' }, ...SWING],
  partial: { en: 'Half curl – squeeze all the way up', hi: 'आधा कर्ल, पूरा ऊपर लाओ' }, top: { en: 'Straighten arms fully at the bottom', hi: 'नीचे हाथ पूरा सीधा करो' },
  reps: [10, 12, 15], met: 3.5,
};
add('curl', { ...CURL, name: 'Biceps Curls', hi: 'बाइसेप्स कर्ल', icon: '💪', demo: ['base', 'curlUp'],
  cue: 'Elbows by your sides, curl the weights up to your shoulders, lower slowly', cueHi: 'कोहनी स्थिर, वज़न कंधे तक, धीरे नीचे',
  steps: ['Stand tall, palms facing forward', 'Curl up, elbows stay at your sides', 'Lower slowly till arms are straight'], safety: 'No swinging. Water bottles or a bag work if you have no dumbbells.' });
add('hammerCurl', { ...CURL, name: 'Hammer Curls', hi: 'हैमर कर्ल', icon: '🔨', mus: { p: ['biceps', 'forearms'], s: [], t: ['frontDelt'] }, demo: ['base', 'curlUp'],
  cue: 'Palms facing each other, curl up, elbows still', cueHi: 'हथेलियाँ आमने-सामने, ऊपर लाओ',
  steps: ['Palms face your body (like holding a hammer)', 'Curl up, elbows stay still', 'Lower slowly'], safety: 'Keep wrists straight.' });

// ===== TRICEPS =====
add('overheadExt', {
  name: 'Overhead Triceps Extension', hi: 'ओवरहेड ट्राइसेप्स', icon: '🙆', group: 'triceps', mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['triceps'], s: [], t: ['abs', 'frontDelt'] },
  side: (m, s) => m.sd[s].el.y < m.sd[s].sh.y - 0.05 * m.T,
  val: (m, s) => m.sd[s].elbow, from: 80, to: 150, toLv: [140, 150, 160], need: ['arm'], minT: 0.9,
  faults: [{ id: 'swing', test: (m) => m.lean > 15, sev: 1, en: "Don't arch your back – core tight", hi: 'कमर मत मोड़ो' }],
  partial: { en: 'Straighten arms fully overhead', hi: 'हाथ ऊपर पूरे सीधे करो' }, reps: [10, 12, 15], met: 3.5, demo: ['triDown', 'triUp'],
  cue: 'Elbows up by your ears, lower the weight behind your head, then straighten', cueHi: 'कोहनी कान के पास, वज़न सिर के पीछे, फिर सीधा',
  steps: ['Hold one weight with both hands overhead', 'Bend elbows – weight goes behind the head', 'Straighten up; elbows stay pointing up'], safety: 'Go slow behind the head.',
});
add('kickback', {
  name: 'Triceps Kickbacks', hi: 'ट्राइसेप्स किकबैक', icon: '🦵', group: 'triceps', view: 'side', setup: SIDE_VIEW, mode: 'either', lvl: 1, equip: 'dumbbell',
  mus: { p: ['triceps'], s: ['rearDelt'], t: ['lowerBack'] },
  gate: (m) => m.lean < 28 ? { en: 'Bend forward from the hips', hi: 'कमर से आगे झुको' } : null,
  val: (m, s) => m.sd[s].elbow, from: 90, to: 150, toLv: [140, 150, 160], need: ['arm'], minT: 0.8,
  partial: { en: 'Straighten the arm fully back', hi: 'हाथ पीछे पूरा सीधा करो' }, reps: [10, 12, 15], met: 3, demo: ['kickIn', 'kickOut'],
  cue: 'Bend forward, upper arm still, straighten the arm back', cueHi: 'आगे झुको, हाथ पीछे सीधा करो',
  steps: ['Bend forward, back flat', 'Elbow high, close to your side', 'Straighten arm back, squeeze, return'], safety: 'Keep the back flat.',
});
add('dips', {
  name: 'Chair Dips', hi: 'चेयर डिप्स', icon: '🪑', group: 'triceps', view: 'side', setup: SIDE_VIEW + ' • use a strong chair', lvl: 2, equip: 'chair',
  mus: { p: ['triceps'], s: ['chest', 'frontDelt'], t: [] },
  gate: (m) => m.lean > 40 ? { en: 'Hands on the chair behind you, body upright', hi: 'हाथ पीछे कुर्सी पर, शरीर सीधा' } : null,
  val: (m) => m.S.elbow, from: 160, to: 100, toLv: [110, 100, 90], need: ['arm'], minT: 0.9,
  faults: [{ id: 'deep', at: 'peak', test: (m) => m.S.elbow < 70, sev: 1, en: 'Not too deep – protect your shoulders', hi: 'बहुत नीचे मत जाओ' }],
  partial: { en: 'Lower until elbows are at 90°', hi: 'कोहनी 90° तक मोड़ो' }, reps: [8, 12, 15], met: 5, demo: ['dipUp', 'dipDown'],
  cue: 'Hands on a chair behind you, bend elbows to lower, push back up', cueHi: 'कुर्सी पर हाथ पीछे, नीचे जाओ, ऊपर आओ',
  steps: ['Sit on the chair edge, hands beside hips', 'Slide off, lower by bending elbows', 'Push up till arms are straight'], safety: 'Chair against a wall so it cannot slide.',
});

// ===== LEGS =====
const SQ_BASE = { thV: { k: (m) => m.thighV, env: 'max' } };
const SQ_VAL = (m, s, b) => m.thighV / Math.max(10, b.thV);
const VALGUS = [
  { id: 'valgus2', at: 'peak', test: (m) => m.view === 'front' && m.vis(27) > 0.5 && m.vis(28) > 0.5 && m.kneeIn < 0.62, sev: 2, en: "Knees caving in! Push them out – rep not counted", hi: 'घुटने अंदर आ रहे हैं, बाहर रखो' },
  { id: 'valgus', at: 'peak', test: (m) => m.view === 'front' && m.vis(27) > 0.5 && m.vis(28) > 0.5 && m.kneeIn < 0.8, sev: 1, en: "Don't let your knees collapse inward", hi: 'घुटने अंदर मत आने दो' },
];
add('squat', {
  name: 'Squats', hi: 'स्क्वाट', icon: '🏋️', group: 'legs', lvl: 1,
  mus: { p: ['quads', 'glutes'], s: ['hamstrings', 'adductors'], t: ['abs', 'lowerBack', 'calves'] },
  base: SQ_BASE, val: SQ_VAL, from: 0.95, to: 0.45, toLv: [0.55, 0.45, 0.32], need: ['legL', 'legR'], minT: 1.0,
  faults: [...VALGUS, UPRIGHT_LEAN(55), { id: 'hips', test: (m) => m.view === 'front' && Math.abs(m.f.lh.y - m.f.rh.y) > 0.22 * m.T, sev: 1, en: 'Keep your hips level', hi: 'कूल्हे बराबर रखो' }],
  partial: { en: 'Half squat – go deeper', hi: 'आधा स्क्वाट, और नीचे जाओ' },
  reps: [10, 15, 20], met: 5, demo: ['base', 'squat'], per: 1.1, easier: 'wallSit', harder: 'jumpSquat',
  cue: 'Feet shoulder-width, hips back and down like sitting, then stand tall', cueHi: 'कुर्सी पर बैठने जैसा नीचे जाओ, फिर सीधे खड़े हो',
  steps: ['Feet shoulder-width, toes slightly out', 'Hips back & down, chest up, knees follow toes', 'Push through heels to stand tall'], safety: 'Heels stay on the floor. Knees in line with toes.',
});
add('sumoSquat', {
  name: 'Sumo Squats', hi: 'सूमो स्क्वाट', icon: '🤼', group: 'legs', lvl: 1,
  mus: { p: ['quads', 'adductors', 'glutes'], s: ['hamstrings'], t: ['abs', 'calves'] },
  gate: (m) => m.vis(27) > 0.5 && m.feetW < 1.6 ? { en: 'Feet wider than shoulders, toes out', hi: 'पैर चौड़े करो' } : null,
  base: SQ_BASE, val: SQ_VAL, from: 0.95, to: 0.5, toLv: [0.6, 0.5, 0.38], need: ['legL', 'legR'], minT: 1.0, faults: VALGUS.slice(),
  partial: { en: 'Go deeper', hi: 'और नीचे' }, reps: [10, 15, 20], met: 5, demo: ['star', 'squat'], per: 1.1,
  cue: 'Wide stance, toes out, sit straight down', cueHi: 'पैर चौड़े, सीधे नीचे बैठो',
  steps: ['Feet wide, toes turned out', 'Sit straight down, knees out', 'Stand up squeezing inner thighs'], safety: 'Knees follow toes.',
});
add('jumpSquat', {
  name: 'Jump Squats', hi: 'जंप स्क्वाट', icon: '🦘', group: 'cardio', lvl: 3,
  mus: { p: ['quads', 'glutes'], s: ['calves', 'hamstrings'], t: ['abs'] },
  base: { ...SQ_BASE, ank: { k: (m) => m.ankY, env: 'max' } }, val: SQ_VAL, from: 0.95, to: 0.55, toLv: [0.65, 0.55, 0.45], need: ['legL', 'legR'], minT: 0.7,
  req: [{ val: (m, s, b) => (b.ank - m.ankY) / Math.max(10, b.thV), min: 0.12, sev: 1, en: 'Explode up – jump!', hi: 'ज़ोर से ऊपर कूदो' }],
  faults: VALGUS.slice(), reps: [8, 12, 15], met: 8, demo: ['squat', 'star'], per: 0.6, easier: 'squat',
  cue: 'Squat down, jump up explosively, land softly', cueHi: 'नीचे बैठो, ज़ोर से कूदो, धीरे उतरो',
  steps: ['Squat down', 'Jump straight up', 'Land softly on the balls of your feet'], safety: 'Land softly with knees bent. Skip if knees hurt.',
});
add('lunge', {
  name: 'Lunges', hi: 'लंज', icon: '🚶', group: 'legs', lvl: 2,
  mus: { p: ['quads', 'glutes'], s: ['hamstrings', 'adductors'], t: ['calves', 'abs'] },
  base: { hipY: { k: (m) => m.f.hm.y, env: 'min' }, thV: SQ_BASE.thV },
  val: (m, s, b) => (m.f.hm.y - b.hipY) / Math.max(10, b.thV), from: 0.05, to: 0.45, toLv: [0.35, 0.45, 0.55], need: ['legL', 'legR'], minT: 1.0,
  faults: [{ id: 'lean', test: (m) => m.lean > 30, sev: 1, en: 'Keep your torso upright', hi: 'शरीर सीधा रखो' }],
  partial: { en: 'Go lower – back knee towards the floor', hi: 'और नीचे, पीछे का घुटना ज़मीन की ओर' },
  reps: [8, 12, 16], met: 5, demo: ['sideStand', 'lungeDown'], easier: 'squat',
  cue: 'Step back (or forward), lower the back knee towards the floor, alternate legs', cueHi: 'एक पैर पीछे, घुटना नीचे, फिर पैर बदलो',
  steps: ['Stand tall', 'Step back, both knees bend to ~90°', 'Push back up, switch legs'], safety: 'Front knee stays over the ankle.',
});
add('sideLunge', {
  name: 'Side Lunges', hi: 'साइड लंज', icon: '↔️', group: 'legs', lvl: 2,
  mus: { p: ['quads', 'adductors', 'glutes'], s: ['hamstrings'], t: ['abductors'] },
  base: { hipY: { k: (m) => m.f.hm.y, env: 'min' }, thV: SQ_BASE.thV },
  val: (m, s, b) => (m.f.hm.y - b.hipY) / Math.max(10, b.thV), from: 0.05, to: 0.3, toLv: [0.25, 0.3, 0.4], need: ['legL', 'legR'], minT: 1.0,
  reps: [8, 12, 16], met: 5, demo: ['sideLungeL', 'base', 'sideLungeR', 'base'],
  cue: 'Big step to the side, sit into that hip, other leg straight', cueHi: 'साइड में बड़ा कदम, उस तरफ़ बैठो',
  steps: ['Feet together', 'Step wide to one side, bend that knee', 'Push back, switch sides'], safety: 'Keep the bent knee over the toes.',
});
add('wallSit', {
  name: 'Wall Sit', hi: 'वॉल सिट', icon: '🧱', group: 'legs', type: 'hold', view: 'side', setup: SIDE_VIEW + ' • back on a wall', lvl: 1,
  mus: { p: ['quads'], s: ['glutes'], t: ['calves', 'abs'] },
  hold: (m) => (m.S.kn.y - m.S.hp.y) < 0.45 * Math.max(10, m.S.shin), need: ['legC'], secs: [20, 35, 50], met: 4, demo: ['squat'],
  cue: 'Back against a wall, slide down till thighs are flat, hold', cueHi: 'दीवार से पीठ लगाकर बैठो, रुको',
  steps: ['Back flat on a wall', 'Slide down till knees ~90°', 'Hold, breathe'], safety: 'Knees above ankles, not past toes.',
});

// ===== GLUTES & CALVES =====
add('bridge', {
  name: 'Glute Bridges', hi: 'ग्लूट ब्रिज', icon: '🌉', group: 'glutes', view: 'side', setup: FLOOR_VIEW, lvl: 1, floor: true,
  mus: { p: ['glutes'], s: ['hamstrings'], t: ['lowerBack', 'abs'] },
  gate: (m) => m.lean < 50 ? { en: 'Lie on your back, knees bent, side-on', hi: 'पीठ के बल लेटो, घुटने मोड़ो' } : null,
  base: { hipA: { k: (m) => m.S.hip, env: 'min' } }, val: (m, s, b) => m.S.hip - b.hipA, from: 3, to: 28, toLv: [22, 28, 34], need: ['legC'], minT: 0.9,
  partial: { en: 'Push hips higher – squeeze glutes', hi: 'कमर और ऊपर, कूल्हे टाइट' }, reps: [10, 15, 20], met: 3.5, demo: ['lie', 'bridgeUp'], wide: true,
  cue: 'Lying on your back, knees bent, push your hips up to the ceiling', cueHi: 'लेटकर कमर ऊपर उठाओ',
  steps: ['Lie on back, feet flat near hips', 'Drive hips up, squeeze glutes', 'Lower slowly'], safety: 'Push through heels; don’t over-arch the back.',
});
add('calfRaise', {
  name: 'Calf Raises', hi: 'काफ़ रेज़', icon: '🦶', group: 'glutes', lvl: 1,
  mus: { p: ['calves'], s: [], t: ['abs'] },
  base: { ank: { k: (m) => m.ankY, env: 'max' }, thV: SQ_BASE.thV },
  val: (m, s, b) => (b.ank - m.ankY) / Math.max(10, b.thV), from: 0.015, to: 0.1, toLv: [0.08, 0.1, 0.13], pmin: 0.7, need: ['legL', 'legR'], minT: 0.8,
  faults: [{ id: 'knee', test: (m) => m.thighV < 0.8 * m.sd.l.shin, sev: 1, en: "Legs straight – don't bend the knees", hi: 'घुटने सीधे रखो' }],
  reps: [12, 18, 25], met: 3, demo: ['base', 'calfUp'], per: 0.7,
  cue: 'Rise up on your toes as high as you can, lower slowly', cueHi: 'पंजों पर ऊपर उठो, धीरे नीचे',
  steps: ['Stand tall, feet hip-width', 'Lift heels high', 'Pause, lower slowly'], safety: 'Hold a wall for balance if needed.',
});
add('sideLegRaise', {
  name: 'Side Leg Raises', hi: 'साइड लेग रेज़', icon: '🦵', group: 'glutes', mode: 'alt', lvl: 1,
  mus: { p: ['abductors'], s: ['glutes'], t: ['obliques'] },
  side: (m, s) => m.sd[s].an.y < m.sd[other(s)].an.y + 0.05 * m.T || m.sd[s].abd > 12, // the moving leg
  val: (m, s) => m.sd[s].abd, from: 9, to: 32, toLv: [25, 32, 40], need: ['leg'], minT: 0.6,
  faults: [{ id: 'lean', test: (m) => Math.abs(m.tilt) > 0.3, sev: 1, en: "Stand tall – don't lean", hi: 'सीधे खड़े रहो' }],
  partial: { en: 'Lift the leg higher', hi: 'पैर और ऊपर उठाओ' }, reps: [10, 14, 20], met: 3, demo: ['base', 'legOutL', 'base', 'legOutR'],
  cue: 'Stand tall, lift one leg out to the side, alternate', cueHi: 'सीधे खड़े होकर एक पैर साइड में उठाओ',
  steps: ['Hold a wall if needed', 'Lift leg straight out to the side', 'Lower slowly, switch legs'], safety: 'Keep toes pointing forward.',
});

// ===== CORE =====
add('plank', {
  name: 'Plank', hi: 'प्लैंक', icon: '🧱', group: 'core', type: 'hold', view: 'side', setup: SIDE_VIEW, lvl: 1, floor: true,
  mus: { p: ['abs', 'obliques'], s: ['frontDelt', 'glutes'], t: ['quads', 'lowerBack'] },
  hold: (m) => m.lean > 42, need: ['legC'], faults: SAG, secs: [20, 40, 60], met: 3.5, demo: ['plank'], wide: true, easier: 'kneePushup',
  cue: 'Forearms on the floor, body straight like a plank', cueHi: 'कोहनी ज़मीन पर, शरीर बिल्कुल सीधा',
  steps: ['Elbows under shoulders', 'Body straight head to heels', 'Squeeze core & glutes, breathe'], safety: "Don't hold your breath. Drop to knees if the back sags.",
});
add('sidePlank', {
  name: 'Side Plank', hi: 'साइड प्लैंक', icon: '📐', group: 'core', type: 'hold', lvl: 2, setup: 'Face the camera • कैमरे की तरफ़ मुँह', floor: true,
  mus: { p: ['obliques'], s: ['abs', 'abductors'], t: ['sideDelt'] },
  hold: (m) => m.lean > 40 && m.lean < 88, need: ['legL', 'legR'],
  faults: [{ id: 'hip', test: (m) => Math.max(m.sd.l.line, m.sd.r.line) < 148, sev: 2, en: 'Lift your hips – straight line', hi: 'कमर ऊपर उठाओ' }],
  secs: [15, 25, 40], met: 3.5, demo: ['sidePlank'], wide: true,
  cue: 'On one forearm, hips up, body in a straight line', cueHi: 'एक कोहनी पर, कमर ऊपर, शरीर सीधा',
  steps: ['Elbow under shoulder, feet stacked', 'Lift hips off the floor', 'Hold, then switch sides'], safety: 'Bottom knee down to make it easier.',
});
add('crunch', {
  name: 'Crunches', hi: 'क्रंच', icon: '🔥', group: 'core', view: 'side', setup: FLOOR_VIEW, lvl: 1, floor: true,
  mus: { p: ['abs'], s: ['obliques'], t: [] },
  base: { lean: { k: (m) => m.lean, env: 'max' } }, val: (m, s, b) => b.lean - m.lean, from: 3, to: 18, toLv: [13, 18, 24], need: ['legC'], minT: 0.8,
  partial: { en: 'Lift shoulders higher off the floor', hi: 'कंधे और ऊपर उठाओ' }, reps: [12, 18, 25], met: 3.5, demo: ['lie', 'crunchUp'], wide: true, harder: 'situp',
  cue: 'Lie on your back, knees bent, curl shoulders off the floor', cueHi: 'लेटकर कंधे ऊपर उठाओ',
  steps: ['Lie on back, knees bent', 'Hands on chest or by ears', 'Curl shoulders up, lower slowly'], safety: "Don't pull your neck with your hands.",
});
add('situp', {
  name: 'Sit-ups', hi: 'सिट-अप', icon: '🧎', group: 'core', view: 'side', setup: FLOOR_VIEW, lvl: 2, floor: true,
  mus: { p: ['abs'], s: ['obliques'], t: ['quads'] },
  val: (m) => m.lean, from: 72, to: 35, toLv: [45, 35, 25], need: ['legC'], minT: 1.0,
  partial: { en: 'Sit all the way up', hi: 'पूरा ऊपर बैठो' }, reps: [8, 12, 20], met: 4, demo: ['lie', 'situpUp'], wide: true, easier: 'crunch',
  cue: 'Lie down, knees bent, sit all the way up, lower slowly', cueHi: 'लेटो, पूरा उठकर बैठो, धीरे लेटो',
  steps: ['Lie on back, knees bent, feet flat', 'Curl up to sitting', 'Lower slowly back down'], safety: 'Hook feet under a sofa if needed.',
});
add('legRaise', {
  name: 'Leg Raises', hi: 'लेग रेज़', icon: '🦵', group: 'core', view: 'side', setup: FLOOR_VIEW, lvl: 2, floor: true,
  mus: { p: ['abs'], s: ['obliques'], t: ['quads'] },
  gate: (m) => m.lean < 55 ? { en: 'Lie on your back, side-on to the camera', hi: 'पीठ के बल लेटो' } : null,
  val: (m) => m.S.line, from: 160, to: 115, toLv: [125, 115, 100], need: ['legC'], minT: 1.0,
  faults: [{ id: 'knee', test: (m) => m.S.knee < 135, sev: 1, en: 'Keep your legs straight', hi: 'पैर सीधे रखो' }],
  partial: { en: 'Lift legs higher', hi: 'पैर और ऊपर' }, reps: [8, 12, 15], met: 4, demo: ['legsFlat', 'legsUp'], wide: true,
  cue: 'Lie on your back, lift straight legs up, lower slowly', cueHi: 'लेटकर सीधे पैर ऊपर उठाओ',
  steps: ['Lie flat, hands under hips', 'Lift straight legs to vertical', 'Lower slowly, heels just above floor'], safety: 'Press lower back into the floor.',
});
add('mountainClimber', {
  name: 'Mountain Climbers', hi: 'माउंटेन क्लाइंबर', icon: '⛰️', group: 'core', view: 'side', setup: SIDE_VIEW, mode: 'alt', lvl: 2, floor: true,
  mus: { p: ['abs', 'quads'], s: ['frontDelt', 'obliques'], t: ['chest', 'glutes'] },
  gate: PUSH_GATE(45), val: (m, s) => m.sd[s].hip, from: 155, to: 110, toLv: [120, 110, 100], pmin: 0.65, need: ['leg'], minT: 0.25,
  reps: [16, 24, 36], met: 8, demo: ['climbL', 'climbR'], wide: true, per: 0.35,
  cue: 'Push-up position, drive knees to chest one after another', cueHi: 'पुश-अप पोज़ में घुटने छाती की ओर बारी-बारी',
  steps: ['Hands under shoulders, body straight', 'Drive one knee to chest', 'Switch quickly, like running'], safety: 'Keep hips low and shoulders over hands.',
});
add('russianTwist', {
  name: 'Russian Twists', hi: 'रशियन ट्विस्ट', icon: '🌀', group: 'core', mode: 'alt', lvl: 2, setup: 'Sit facing the camera • कैमरे की तरफ़ बैठो',
  mus: { p: ['obliques'], s: ['abs'], t: ['lowerBack'] },
  val: (m, s) => (s === 'l' ? m.f.hm.x - m.wm.x : m.wm.x - m.f.hm.x) / m.T, from: 0.08, to: 0.4, toLv: [0.32, 0.4, 0.5], pmin: 0.6, need: ['armL', 'armR'], minT: 0.4,
  reps: [12, 20, 30], met: 4, demo: ['twistL', 'twistR'], per: 0.6,
  cue: 'Sit leaning back a little, twist hands from side to side', cueHi: 'थोड़ा पीछे झुककर हाथ दाएँ-बाएँ घुमाओ',
  steps: ['Sit, knees bent, lean back slightly', 'Hold hands / a weight together', 'Touch beside one hip, then the other'], safety: 'Keep the back straight, not rounded.',
});
add('standingCrunch', {
  name: 'Standing Knee-to-Elbow', hi: 'खड़े होकर क्रंच', icon: '🦿', group: 'core', mode: 'alt', lvl: 1,
  mus: { p: ['abs', 'obliques'], s: [], t: ['quads'] },
  val: (m, s) => dist(m.sd[s].el, m.sd[other(s)].kn) / m.T, from: 1.2, to: 0.65, toLv: [0.75, 0.65, 0.5], need: ['armL', 'armR', 'legL', 'legR'], minT: 0.4,
  partial: { en: 'Bring knee and elbow closer', hi: 'घुटना और कोहनी पास लाओ' }, reps: [12, 20, 30], met: 4, demo: ['handsHead', 'crunchL', 'handsHead', 'crunchR'], per: 0.6,
  cue: 'Hands at head, bring knee up to the opposite elbow, alternate', cueHi: 'घुटना ऊपर उठाकर उल्टी कोहनी से मिलाओ',
  steps: ['Hands behind head', 'Lift one knee, twist the opposite elbow down', 'Switch sides'], safety: 'Move with control.',
});
add('sideBend', {
  name: 'Side Bends', hi: 'साइड बेंड', icon: '🌙', group: 'core', mode: 'alt', lvl: 1,
  mus: { p: ['obliques'], s: ['abs'], t: ['lowerBack'] },
  val: (m, s) => (s === 'l' ? -m.tilt : m.tilt), from: 0.06, to: 0.25, toLv: [0.2, 0.25, 0.32], need: ['armL', 'armR'], minT: 0.6,
  reps: [10, 14, 20], met: 3, demo: ['leanL', 'base', 'leanR', 'base'],
  cue: 'Bend to one side, come back up, then the other side', cueHi: 'एक तरफ़ झुको, सीधे, फिर दूसरी तरफ़',
  steps: ['Feet hip-width (a weight in one hand is optional)', 'Slide hand down the side of the leg', 'Come up, switch sides'], safety: 'Bend sideways only, not forward.',
});

// ===== CARDIO / HIIT / BOXING =====
add('jacks', {
  name: 'Jumping Jacks', hi: 'जंपिंग जैक', icon: '🤸', group: 'cardio', lvl: 1,
  mus: { p: ['calves', 'abductors'], s: ['sideDelt', 'quads'], t: ['abs', 'glutes'] },
  val: (m) => {
    const arm = ((m.sd.l.wh + m.sd.r.wh) / 2 - 0.3) / 1.4;
    if (m.vis(27) < 0.4 || m.vis(28) < 0.4) return arm;
    return Math.min(arm, (m.feetW - 1.4) / 1.0);
  }, from: 0.05, to: 0.85, pmin: 0.5, need: ['armL', 'armR'], minT: 0.35,
  partial: { en: 'Arms all the way up, feet wide', hi: 'हाथ पूरे ऊपर, पैर चौड़े' }, reps: [20, 30, 45], met: 8, demo: ['base', 'star'], per: 0.45,
  cue: 'Jump feet apart and hands over head, then back together', cueHi: 'हाथ ऊपर और पैर खोलो, फिर बंद',
  steps: ['Stand, feet together', 'Jump: feet wide, hands meet overhead', 'Jump back'], safety: 'Land softly. Step-jacks (no jump) are fine.',
});
add('highKnees', {
  name: 'High Knees', hi: 'हाई नीज़', icon: '🏃', group: 'cardio', mode: 'alt', lvl: 1,
  mus: { p: ['quads', 'calves'], s: ['abs'], t: ['glutes'] },
  base: SQ_BASE, val: (m, s, b) => 1 - m.sd[s].thighV / Math.max(10, b.thV), from: 0.1, to: 0.6, toLv: [0.5, 0.6, 0.72], pmin: 0.6, need: ['leg'], minT: 0.2,
  partial: { en: 'Knees higher – up to hip height', hi: 'घुटने कमर तक' }, reps: [30, 40, 60], met: 8, demo: ['kneeL', 'kneeR'], per: 0.35,
  cue: 'Run in place, knees up to hip height', cueHi: 'एक जगह दौड़ो, घुटने कमर तक',
  steps: ['Run on the spot', 'Knees up to hip height', 'Pump your arms'], safety: 'Stay on the balls of your feet.',
});
add('buttKicks', {
  name: 'Butt Kicks', hi: 'बट किक', icon: '🦶', group: 'cardio', mode: 'alt', lvl: 1,
  mus: { p: ['hamstrings', 'calves'], s: ['quads'], t: ['glutes'] },
  base: { shV: { k: (m) => (m.sd.l.an.y - m.sd.l.kn.y + m.sd.r.an.y - m.sd.r.kn.y) / 2, env: 'max' } },
  val: (m, s, b) => 1 - (m.sd[s].an.y - m.sd[s].kn.y) / Math.max(10, b.shV), from: 0.12, to: 0.6, toLv: [0.5, 0.6, 0.7], pmin: 0.6, need: ['leg'], minT: 0.2,
  reps: [30, 40, 60], met: 7, demo: ['kickL', 'kickR'], per: 0.35,
  cue: 'Jog in place, kick your heels up to your bum', cueHi: 'एक जगह दौड़ो, एड़ी पीछे कूल्हे तक',
  steps: ['Jog on the spot', 'Heels kick up behind you', 'Stay light and quick'], safety: 'Keep knees pointing down.',
});
add('burpee', {
  name: 'Burpees', hi: 'बर्पी', icon: '💥', group: 'cardio', lvl: 3,
  mus: { p: ['quads', 'chest'], s: ['glutes', 'triceps', 'frontDelt'], t: ['abs', 'calves'] },
  base: { tall: { k: (m) => m.ankY - m.f.nose.y, env: 'max' }, floor: { k: (m) => m.ankY, env: 'max' } },
  val: (m, s, b) => 1 - (b.floor - m.f.nose.y) / Math.max(10, b.tall), from: 0.1, to: 0.6, toLv: [0.55, 0.6, 0.65], need: ['head'], minT: 1.2,
  partial: { en: 'All the way down to the floor', hi: 'पूरा नीचे ज़मीन तक' }, top: { en: 'Stand up fully', hi: 'पूरा खड़े हो जाओ' },
  reps: [6, 10, 15], met: 10, demo: ['base', 'squat', 'pushUp', 'squat', 'armsUp'], per: 0.5, easier: 'squat',
  cue: 'Squat, hands down, jump feet back, jump in, stand and reach up', cueHi: 'बैठो, पैर पीछे, फिर आगे, खड़े होकर हाथ ऊपर',
  steps: ['Squat, hands on the floor', 'Jump or step feet back to plank', 'Jump in, stand up, hands up'], safety: 'Step back instead of jumping to make it easier.',
});
add('punches', {
  name: 'Side Punches', hi: 'साइड मुक्के', icon: '🥊', group: 'cardio', mode: 'alt', lvl: 1,
  mus: { p: ['frontDelt', 'triceps'], s: ['obliques', 'chest'], t: ['abs'] },
  side: (m, s) => Math.abs(m.sd[s].wr.y - m.sd[s].sh.y) < 0.75 * m.T,
  val: (m, s) => dist(m.sd[s].wr, m.sd[s].sh) / m.T, from: 0.55, to: 1.05, toLv: [0.95, 1.05, 1.15], pmin: 0.7, need: ['arm'], minT: 0.15,
  reps: [30, 40, 60], met: 7, demo: ['punchL', 'punchR'], per: 0.4,
  cue: 'Fists at chin, punch out to the left and right, fast', cueHi: 'मुट्ठी ठोड़ी पर, बाएँ-दाएँ तेज़ मुक्के',
  steps: ['Guard up, fists at chin', 'Punch straight out to the side', 'Snap back to guard'], safety: "Don't lock the elbow hard.",
});
add('uppercut', {
  name: 'Uppercuts', hi: 'अपरकट', icon: '👊', group: 'cardio', mode: 'alt', lvl: 1,
  mus: { p: ['frontDelt', 'biceps'], s: ['obliques'], t: ['abs'] },
  side: (m, s) => m.sd[s].elbow < 135,
  val: (m, s) => m.sd[s].wh, from: 0.75, to: 1.35, pmin: 0.7, need: ['arm'], minT: 0.15,
  reps: [30, 40, 60], met: 7, demo: ['base', 'upperL', 'base', 'upperR'], per: 0.4,
  cue: 'Bent arm, punch upward to chin height, alternate', cueHi: 'मुड़े हाथ से ऊपर की ओर मुक्का',
  steps: ['Guard up', 'Drive fist upward, elbow bent', 'Alternate fast'], safety: 'Twist from the hips, not the back.',
});

// ===== WARM-UP / MOBILITY / STRETCH (follow-along or holds) =====
const T_ = (id, o) => add(id, { group: 'warmup', type: 'time', lvl: 1, mus: { p: [], s: [], t: [] }, met: 3, secs: [30, 30, 30], ...o });
T_('march', { name: 'March in Place', hi: 'कदमताल', icon: '🚶', demo: ['kneeL', 'base', 'kneeR', 'base'], per: 0.4, mus: { p: [], s: ['quads', 'calves'], t: [] }, cue: 'Easy marching, swing your arms', cueHi: 'आराम से कदमताल करो', steps: ['March on the spot', 'Swing arms', 'Breathe easy'] });
T_('armCircles', { name: 'Arm Circles', hi: 'हाथ घुमाओ', icon: '🔄', demo: ['tpose', 'circle1', 'tpose', 'circle2'], per: 0.35, mus: { p: [], s: ['sideDelt', 'frontDelt'], t: [] }, cue: 'Arms out wide, make circles forward then back', cueHi: 'हाथ फैलाकर गोले बनाओ', steps: ['Arms out to sides', 'Small circles, then bigger', 'Reverse direction'] });
T_('shoulderRolls', { name: 'Shoulder Rolls', hi: 'कंधे घुमाओ', icon: '🤷', demo: ['base', 'shrug'], per: 0.6, mus: { p: [], s: ['traps'], t: [] }, cue: 'Roll your shoulders up, back and down', cueHi: 'कंधे ऊपर-पीछे-नीचे घुमाओ', steps: ['Shoulders up to ears', 'Roll them back', 'And down'] });
T_('hipCircles', { name: 'Hip Circles', hi: 'कमर घुमाओ', icon: '⭕', demo: ['hipCircle1', 'base', 'hipCircle2', 'base'], per: 0.5, mus: { p: [], s: ['obliques'], t: ['glutes'] }, cue: 'Hands on hips, draw big circles with your hips', cueHi: 'कमर पर हाथ, कमर से गोले बनाओ', steps: ['Hands on hips', 'Big slow circles', 'Change direction'] });
T_('torsoTwist', { name: 'Torso Twists', hi: 'धड़ घुमाओ', icon: '🌪️', demo: ['twistStandL', 'twistStandR'], per: 0.6, mus: { p: [], s: ['obliques'], t: [] }, cue: 'Arms up at chest height, twist left and right', cueHi: 'हाथ छाती पर, दाएँ-बाएँ घूमो', steps: ['Feet planted', 'Turn the upper body side to side', 'Let arms swing'] });
T_('breathe', { name: 'Deep Breathing', hi: 'गहरी साँस', icon: '🌬️', demo: ['base', 'armsUp'], per: 4, met: 1.5, breath: true, cue: 'Breathe in as the circle grows, out as it shrinks', cueHi: 'गोला बड़ा हो तो साँस लो, छोटा हो तो छोड़ो', steps: ['Stand or sit tall', 'In through the nose 4 s', 'Out slowly 5 s'] });
const H_ = (id, o) => add(id, { group: 'warmup', type: 'hold', lvl: 1, met: 2.5, need: ['armL', 'armR'], secs: [20, 25, 30], ...o });
H_('reachUp', { name: 'Overhead Stretch', hi: 'ऊपर खिंचाव', icon: '🙆', hold: (m) => POSES.armsUp.check(m.p), demo: ['mountain'], mus: { p: [], s: ['lats', 'abs'], t: [] }, cue: 'Reach both hands up high and stretch', cueHi: 'दोनों हाथ ऊपर खींचो', steps: ['Hands overhead', 'Stretch tall', 'Breathe'] });
H_('sideStretchL', { name: 'Side Stretch (left)', hi: 'बाएँ खिंचाव', icon: '↖️', hold: (m) => m.tilt < -0.2, demo: ['leanL'], mus: { p: [], s: ['obliques', 'lats'], t: [] }, cue: 'Arm over head, lean to one side and hold', cueHi: 'एक तरफ़ झुककर रुको', steps: ['Arm overhead', 'Lean to the side', 'Hold, breathe'] });
H_('sideStretchR', { name: 'Side Stretch (right)', hi: 'दाएँ खिंचाव', icon: '↗️', hold: (m) => m.tilt > 0.2, demo: ['leanR'], mus: { p: [], s: ['obliques', 'lats'], t: [] }, cue: 'Now the other side', cueHi: 'अब दूसरी तरफ़', steps: ['Arm overhead', 'Lean to the side', 'Hold, breathe'] });
H_('forwardFold', { name: 'Forward Fold', hi: 'आगे झुको', icon: '🙇', hold: (m) => POSES.fold.check(m.p), demo: ['fold'], mus: { p: [], s: ['hamstrings', 'lowerBack'], t: [] }, cue: 'Bend forward, let your hands hang down', cueHi: 'आगे झुककर हाथ नीचे लटकाओ', steps: ['Soft knees', 'Fold forward from hips', 'Relax neck & arms'] });
H_('quadStretch', { name: 'Quad Stretch', hi: 'जांघ खिंचाव', icon: '🦩', hold: (m) => POSES.oneLeg.check(m.p), need: ['legL', 'legR'], demo: ['quadL'], mus: { p: [], s: ['quads'], t: [] }, cue: 'Stand on one leg, pull the other heel to your bum', cueHi: 'एक पैर पर खड़े होकर दूसरी एड़ी पीछे खींचो', steps: ['Hold a wall if needed', 'Pull heel to glutes', 'Knees together, switch after'] });

// ---------------- lookups ----------------
export const byGroup = (g) => Object.values(LIB).filter(e => e.group === g);
export const targetOf = (e, lv) => e.type === 'reps' ? e.reps[lv - 1] : e.secs[lv - 1];
export const muscleNames = (ids) => ids.map(k => MUSCLES[k] ? MUSCLES[k].name.split(' (')[0] : k).join(', ');
// Which exercises train a muscle (for the muscle info panel)
export function exercisesFor(mid) {
  const out = { p: [], s: [] };
  for (const e of Object.values(LIB)) { if (e.mus.p.includes(mid)) out.p.push(e); else if (e.mus.s.includes(mid)) out.s.push(e); }
  return out;
}
