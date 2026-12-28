// Akhada – anatomical muscle map (front + back), drawn in code (no 3D engine, fast on phones).
// Shows the ESTIMATED muscle engagement of the chosen exercise: red = primary, orange = secondary, yellow = supporting.
// The glow follows the user's real movement (rep progress from the camera) – it is a visual guide, NOT a measurement.
import { _t } from './i18n.js';
import { MUSCLES } from './body.js';

// Right half of the body in a 0..440 tall box (x = 0 is the centre line). Left half is mirrored.
const SHAPES = {
  front: {
    traps: [[13, 50], [30, 60], [47, 70], [26, 72], [12, 64]],
    sideDelt: [[55, 69], [68, 76], [73, 95], [66, 110], [58, 96]],
    frontDelt: [[43, 72], [56, 73], [61, 92], [55, 110], [46, 96]],
    chest: [[3, 80], [28, 73], [47, 80], [53, 99], [42, 119], [19, 125], [3, 117]],
    biceps: [[56, 113], [66, 111], [72, 135], [69, 160], [61, 159], [55, 136]],
    forearms: [[64, 172], [77, 170], [83, 199], [81, 231], [74, 241], [68, 214], [63, 190]],
    abs1: [[3, 131], [19, 131], [20, 151], [3, 152]], abs2: [[3, 156], [20, 156], [21, 176], [3, 177]],
    abs3: [[3, 181], [21, 181], [21, 201], [3, 202]], abs4: [[3, 206], [20, 206], [15, 236], [3, 240]],
    obliques: [[23, 129], [37, 126], [39, 168], [37, 207], [25, 221], [23, 178]],
    abductors: [[35, 212], [45, 221], [45, 248], [37, 243]],
    quads: [[22, 236], [42, 235], [49, 268], [45, 311], [35, 326], [25, 321], [18, 282]],
    adductors: [[5, 244], [20, 240], [23, 280], [16, 301], [8, 271]],
    calves: [[21, 345], [38, 342], [42, 372], [36, 401], [28, 403], [22, 376]],
  },
  back: {
    traps: [[0, 52], [14, 56], [49, 71], [25, 88], [8, 120], [0, 142]],
    sideDelt: [[57, 70], [69, 78], [73, 97], [66, 109]],
    rearDelt: [[46, 73], [61, 74], [66, 92], [57, 106], [48, 93]],
    rhomboids: [[4, 92], [21, 89], [29, 108], [18, 126], [4, 129]],
    lats: [[27, 110], [48, 97], [53, 121], [43, 160], [29, 191], [17, 193], [23, 150]],
    lowerBack: [[3, 152], [14, 151], [18, 200], [14, 222], [3, 225]],
    triceps: [[56, 111], [68, 109], [72, 135], [69, 163], [61, 161], [56, 136]],
    forearms: [[64, 172], [77, 170], [83, 199], [81, 231], [74, 241], [68, 214], [63, 190]],
    abductors: [[29, 205], [44, 213], [46, 230], [33, 224]],
    glutes: [[4, 223], [29, 216], [46, 233], [44, 262], [26, 271], [6, 263]],
    hamstrings: [[12, 274], [40, 269], [45, 301], [37, 327], [26, 329], [16, 301]],
    calves: [[19, 340], [40, 337], [45, 366], [37, 396], [28, 401], [17, 368]],
  },
};
const MID = { abs1: 'abs', abs2: 'abs', abs3: 'abs', abs4: 'abs' };
// skin silhouette (right half) + limbs
const TORSO = [[0, 62], [18, 62], [50, 68], [66, 78], [62, 110], [50, 128], [40, 168], [36, 200], [44, 226], [48, 250], [30, 256], [6, 252], [0, 250]];
const LIMBS = [ // [x1,y1,x2,y2,w1,w2]
  [62, 86, 70, 168, 24, 17], [70, 168, 79, 244, 17, 11], [30, 240, 31, 332, 34, 20], [31, 332, 30, 420, 19, 10],
];
const BONES = [[0, 64, 0, 245], [30, 248, 31, 332], [31, 335, 30, 420], [60, 80, 70, 168], [70, 170, 79, 244], [18, 66, 60, 74]];

// Body shape: female = narrower shoulders, narrower waist, wider hips.
function shapeX(y, fem) {
  if (!fem) return 1;
  if (y < 135) return 0.88; if (y < 205) return 0.86 + (y - 135) / 70 * 0.04; if (y < 300) return 1.1; return 1.04;
}
const cache = new Map();
function smooth(pts, fem, flip) {
  const P = pts.map(([x, y]) => [x * shapeX(y, fem) * (flip ? -1 : 1), y]), n = P.length, path = new Path2D();
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    if (!i) path.moveTo(p1[0], p1[1]);
    path.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  path.closePath(); return path;
}
function capsule(path, [x1, y1, x2, y2, w1, w2], fem, flip) {
  const s = flip ? -1 : 1; x1 *= shapeX(y1, fem) * s; x2 *= shapeX(y2, fem) * s;
  const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a), ny = Math.cos(a), seg = new Path2D();
  seg.moveTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2); seg.lineTo(x2 + nx * w2 / 2, y2 + ny * w2 / 2);
  seg.lineTo(x2 - nx * w2 / 2, y2 - ny * w2 / 2); seg.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2); seg.closePath();
  seg.moveTo(x1 + w1 / 2, y1); seg.arc(x1, y1, w1 / 2, 0, 7); seg.moveTo(x2 + w2 / 2, y2); seg.arc(x2, y2, w2 / 2, 0, 7);
  path.addPath(seg);
}
function model(view, fem) {
  const k = view + fem; if (cache.has(k)) return cache.get(k);
  const skin = new Path2D(), muscles = [], all = new Path2D();
  for (const flip of [false, true]) {
    skin.addPath(smooth(TORSO, fem, flip));
    for (const L of LIMBS) capsule(skin, L, fem, flip);
    const hx = (flip ? -1 : 1) * 81 * shapeX(250, fem), fx = (flip ? -1 : 1) * 31 * shapeX(420, fem);
    skin.moveTo(hx + 8, 256); skin.ellipse(hx, 256, 8, 12, 0, 0, 7);
    skin.moveTo(fx + 9, 430); skin.ellipse(fx, 430, 9, 11, 0, 0, 7);
    for (const [id, pts] of Object.entries(SHAPES[view])) { const path = smooth(pts, fem, flip); muscles.push({ id: MID[id] || id, path }); all.addPath(path); }
  }
  skin.moveTo(21, 28); skin.ellipse(0, 28, fem ? 20 : 21, 25, 0, 0, 7); skin.rect(-9, 44, 18, 22);
  const bones = new Path2D();
  for (const flip of [false, true]) for (const [x1, y1, x2, y2] of BONES) { const s = flip ? -1 : 1; bones.moveTo(x1 * s * shapeX(y1, fem), y1); bones.lineTo(x2 * s * shapeX(y2, fem), y2); }
  for (let i = 0; i < 6; i++) { bones.moveTo(4, 84 + i * 13); bones.quadraticCurveTo(38, 82 + i * 13, 40 - i * 2, 100 + i * 13); bones.moveTo(-4, 84 + i * 13); bones.quadraticCurveTo(-38, 82 + i * 13, -40 + i * 2, 100 + i * 13); }
  bones.moveTo(-40, 228); bones.quadraticCurveTo(0, 270, 40, 228); bones.moveTo(15, 28); bones.ellipse(0, 28, 15, 19, 0, 0, 7);
  const m = { skin, muscles, bones, all }; cache.set(k, m); return m;
}

export const ROLE_COL = { p: [255, 45, 45], s: [255, 140, 40], t: [255, 212, 59] };
export const MODES = [['muscle', 'Muscles', _t('मांसपेशी')], ['heat', 'Heatmap', _t('हीटमैप')], ['xray', 'X-ray', _t('एक्स-रे')], ['skeleton', 'Skeleton', _t('हड्डियाँ')]];
export function roleOf(e, mid) { if (!e) return null; return e.mus.p.includes(mid) ? 'p' : e.mus.s.includes(mid) ? 's' : e.mus.t.includes(mid) ? 't' : null; }
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// o: { view, ex (id), act 0..1 (live rep progress), pulse 0..1 (rep just counted), mode, fem, sel (muscle id), t }
export function drawBody(g, cx, top, h, o = {}) {
  const e = null, view = o.view || 'front', mode = o.mode || 'muscle', M = model(view, !!o.fem), sc = h / 445, t = o.t || 0;
  const act = Math.max(0, Math.min(1, o.act ?? 0.6)), pulse = o.pulse || 0;
  g.save(); g.translate(cx, top); g.scale(sc, sc); g.lineJoin = 'round';
  // floor shadow
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(0, 440, 70, 9, 0, 0, 7); g.fill();
  // skin
  const sk = g.createLinearGradient(-90, 0, 90, 0);
  if (mode === 'muscle') { sk.addColorStop(0, '#3a2a2a'); sk.addColorStop(0.5, '#5b4140'); sk.addColorStop(1, '#3a2a2a'); }
  else if (mode === 'heat') { sk.addColorStop(0, '#22272f'); sk.addColorStop(0.5, '#323a46'); sk.addColorStop(1, '#22272f'); }
  else { sk.addColorStop(0, 'rgba(120,180,255,0.10)'); sk.addColorStop(0.5, 'rgba(160,210,255,0.22)'); sk.addColorStop(1, 'rgba(120,180,255,0.10)'); }
  g.fillStyle = sk; g.fill(M.skin);
  g.strokeStyle = mode === 'xray' || mode === 'skeleton' ? 'rgba(150,210,255,0.55)' : 'rgba(0,0,0,0.5)'; g.lineWidth = 1.6; g.stroke(M.skin);
  if (mode === 'skeleton' || mode === 'xray') { g.strokeStyle = mode === 'skeleton' ? 'rgba(235,240,255,0.9)' : 'rgba(230,240,255,0.35)'; g.lineWidth = mode === 'skeleton' ? 4 : 3; g.lineCap = 'round'; g.stroke(M.bones); }
  // muscles
  for (const mu of M.muscles) {
    const r = o.roles ? o.roles[mu.id] : roleOf(e, mu.id), sel = o.sel === mu.id;
    let fill = null, glow = 0;
    if (r) {
      const base = r === 'p' ? 0.62 + 0.38 * act : r === 's' ? 0.45 + 0.25 * act : 0.3 + 0.12 * act;
      fill = rgba(ROLE_COL[r], Math.min(1, base + pulse * 0.3)); glow = r === 'p' ? 10 + 14 * act + pulse * 12 : r === 's' ? 6 : 0;
    } else if (mode === 'muscle') fill = 'rgba(150,70,66,0.85)';
    else if (mode === 'heat') fill = 'rgba(120,130,145,0.32)';
    else if (mode === 'xray') fill = 'rgba(170,200,230,0.10)';
    else fill = null;
    if (!fill) continue;
    if (glow && o.hiQ !== false) { g.shadowColor = rgba(ROLE_COL[r], 0.9); g.shadowBlur = glow; }
    g.fillStyle = fill; g.fill(mu.path); g.shadowBlur = 0;
    g.strokeStyle = sel ? '#fff' : r ? 'rgba(255,240,220,0.55)' : 'rgba(0,0,0,0.35)'; g.lineWidth = sel ? 3 : 1; g.stroke(mu.path);
    if (r === 'p' && pulse > 0) { g.fillStyle = `rgba(255,255,255,${pulse * 0.35})`; g.fill(mu.path); }
  }
  // subtle fibre lines on muscles (premium look)
  if ((mode === 'muscle' || mode === 'heat') && o.hiQ !== false) {
    g.save(); g.clip(M.all); g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1; g.beginPath();
    for (let y = 46; y < 420; y += 6) { g.moveTo(-95, y); g.lineTo(95, y - 8); }
    g.stroke(); g.restore();
  }
  g.restore();
}
// which muscles of this exercise are shown on which view (to pick front/back automatically)
export function bestView(e) {
  if (!e) return 'front';
  const back = ['lats', 'rhomboids', 'lowerBack', 'glutes', 'hamstrings', 'triceps', 'rearDelt'];
  const sc = (ids, w) => ids.reduce((a, k) => a + (back.includes(k) ? w : -w), 0);
  return sc(e.mus.p, 2) + sc(e.mus.s, 1) > 0 ? 'back' : 'front';
}
export function drawLegend(g, x, y, ptxt, size = 15) {
  const items = [['p', 'Primary', _t('मुख्य')], ['s', 'Secondary', _t('सहायक')], ['t', 'Supporting', _t('साथ में')], [null, 'Not involved', '']];
  items.forEach(([r, en, hi], i) => {
    const yy = y + i * (size + 9);
    g.fillStyle = r ? rgba(ROLE_COL[r], 1) : 'rgba(150,160,175,0.6)'; g.beginPath(); g.arc(x + 7, yy, 7, 0, 7); g.fill();
    ptxt(g, `${en}${hi ? ' • ' + hi : ''}`, x + 20, yy, size, '#e6e9ff', 'left', '600');
  });
}
export const HONEST = 'Estimated muscle engagement • camera does not measure muscles';
export function musclesOf(e) { return e ? [...e.mus.p.map(k => [k, 'p']), ...e.mus.s.map(k => [k, 's']), ...e.mus.t.map(k => [k, 't'])].filter(([k]) => MUSCLES[k]) : []; }
