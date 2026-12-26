// Akhada – body features (joint angles, heights) and muscle names used by the rep detector and the muscle map.
import { angle, dist } from './engine.js';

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
