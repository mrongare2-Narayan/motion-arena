// Akhada – the Ustad (guru) figure: a small 2D skeleton driven by joint ANGLES (forward kinematics), so every
// keyframe keeps real limb lengths and in-between frames look natural. Also draws the wooden equipment in his hands.
//
// A pose (one keyframe) in one camera view:
//   t   torso angle (deg). Front view: sideways tilt (+ = towards screen right). Side view: forward lean (+ = towards +x, he faces right).
//   la, ra  arms [upper, elbow]: upper = absolute angle (0 = hanging down, 90 = out to the side (front) / forward (side), 180 = straight up).
//           elbow = extra bend added to get the forearm angle (forearm = upper + elbow). Negative bends towards the body midline / backwards.
//   ll, rl  legs [thigh, knee]: thigh absolute angle (0 = down, + = outwards (front) / forwards (side)); knee = extra bend (side view: negative = shin goes back).
//   x   hip shift (torso units), hf  hands touch the floor too (floor poses), heel  heels raised (0..1)
//   eq  equipment: { a: angle of the stick from grip to tip (0 = down, 180 = up), al / ar for one in each hand, back: draw behind the body }
// Units: torso length (mid-shoulder → mid-hip) = 1. In the app's mirror view the person's LEFT side is on the screen LEFT.
import { lerp, clamp } from '../engine.js';

export const BODY = { shW: 0.42, hipW: 0.2, neck: 0.16, head: 0.27, ua: 0.6, fa: 0.55, th: 0.88, sh: 0.88, foot: 0.24 };
const D = Math.PI / 180;
const dirF = (a, sx) => ({ x: sx * Math.sin(a * D), y: Math.cos(a * D) }); // front view: sx = -1 left arm (screen left), +1 right
const dirS = (a) => ({ x: Math.sin(a * D), y: Math.cos(a * D) });          // side view, facing +x

// Solve one keyframe into joint positions (torso units, hip centre at x = pose.x, ground at y = 0).
export function solve(pose, view = 'front') {
  const P = { t: 0, la: [8, 0], ra: [8, 0], ll: [3, 0], rl: [3, 0], x: 0, ...pose };
  const side = view === 'side', J = {};
  const hm = { x: P.x || 0, y: 0 };
  const ts = side ? 1 : (P.ts ?? 1); // front view: torso foreshortening (bending towards the camera)
  const td = { x: Math.sin(P.t * D) * ts, y: -Math.cos(P.t * D) * ts };
  const sm = { x: hm.x + td.x, y: hm.y + td.y };
  // perpendicular (for shoulder / hip width in front view)
  const px = -td.y, py = td.x;
  const shW = side ? 0.06 : BODY.shW, hpW = side ? 0.04 : BODY.hipW;
  J.ls = { x: sm.x - px * shW, y: sm.y - py * shW }; J.rs = { x: sm.x + px * shW, y: sm.y + py * shW };
  J.lh = { x: hm.x - px * hpW, y: hm.y - py * hpW }; J.rh = { x: hm.x + px * hpW, y: hm.y + py * hpW };
  J.neck = { x: sm.x + td.x * BODY.neck, y: sm.y + td.y * BODY.neck };
  J.head = { x: sm.x + td.x * (BODY.neck + BODY.head * 0.95) + (side ? 0.06 : 0), y: sm.y + td.y * (BODY.neck + BODY.head * 0.95) };
  for (const s of ['l', 'r']) {
    const sx = s === 'l' ? -1 : 1, arm = P[s + 'a'], leg = P[s + 'l'];
    const sh = J[s + 's'], tg = P[s + 'w'];
    if (tg) { // hand target (relative to mid-shoulder) → 2-link IK, elbow on the side given by the bend preference
      const w = { x: sm.x + tg[0], y: sm.y + tg[1] };
      const e = ik(sh, w, BODY.ua, BODY.fa, bendVec(P[s + 'b'], sx, side));
      J[s + 'e'] = e.el; J[s + 'w'] = e.w;
    } else {
      const d1 = side ? dirS(arm[0]) : dirF(arm[0], sx), d2 = side ? dirS(arm[0] + arm[1]) : dirF(arm[0] + arm[1], sx);
      J[s + 'e'] = { x: sh.x + d1.x * BODY.ua, y: sh.y + d1.y * BODY.ua };
      J[s + 'w'] = { x: J[s + 'e'].x + d2.x * BODY.fa, y: J[s + 'e'].y + d2.y * BODY.fa };
    }
    const l1 = side ? dirS(leg[0]) : dirF(leg[0], sx), l2 = side ? dirS(leg[0] + leg[1]) : dirF(leg[0] + leg[1], sx);
    const hp = J[s + 'h'], tf = side ? 1 : (P.tf ?? 1);
    J[s + 'k'] = { x: hp.x + l1.x * BODY.th * tf, y: hp.y + l1.y * BODY.th * tf };
    J[s + 'a'] = { x: J[s + 'k'].x + l2.x * BODY.sh, y: J[s + 'k'].y + l2.y * BODY.sh };
  }
  // put the lowest foot (and the hands, for floor poses) on the ground
  let low = Math.max(J.la.y, J.ra.y);
  if (P.hf) low = Math.max(low, J.lw.y, J.rw.y);
  low += (P.heel || 0) * 0.12;
  for (const k in J) J[k].y -= low;
  J.sm = { x: (J.ls.x + J.rs.x) / 2, y: (J.ls.y + J.rs.y) / 2 }; J.hm = { x: (J.lh.x + J.rh.x) / 2, y: (J.lh.y + J.rh.y) / 2 };
  J.pose = P; J.view = view;
  return J;
}

// elbow side preference → a direction the elbow should point to
function bendVec(b, sx, side) {
  if (Array.isArray(b)) return { x: b[0], y: b[1] };
  switch (b || (side ? 'down' : 'out')) {
    case 'up': return { x: side ? -0.2 : sx * 0.35, y: -1 };
    case 'down': return { x: side ? -0.15 : sx * 0.3, y: 1 };
    case 'back': return { x: -1, y: 0.3 };
    case 'front': return { x: 1, y: 0.2 };
    default: return { x: sx, y: 0.35 }; // out
  }
}
function ik(s, w, a, b, pref) {
  let dx = w.x - s.x, dy = w.y - s.y, d = Math.hypot(dx, dy) || 1e-6;
  const dm = clamp(d, Math.abs(a - b) + 1e-3, a + b - 1e-3);
  if (dm !== d) { dx *= dm / d; dy *= dm / d; d = dm; }
  const base = Math.atan2(dy, dx), off = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const e1 = { x: s.x + Math.cos(base + off) * a, y: s.y + Math.sin(base + off) * a };
  const e2 = { x: s.x + Math.cos(base - off) * a, y: s.y + Math.sin(base - off) * a };
  const sc = (e) => (e.x - s.x) * pref.x + (e.y - s.y) * pref.y;
  return { el: sc(e1) >= sc(e2) ? e1 : e2, w: { x: s.x + dx, y: s.y + dy } };
}
const lerpAng = (a, b, t) => a + (b - a) * t;
function mixPose(A, B, t, view) {
  const o = {};
  const keys = new Set([...Object.keys(A), ...Object.keys(B)]);
  const DEF = { t: 0, la: [8, 0], ra: [8, 0], ll: [3, 0], rl: [3, 0], x: 0, heel: 0, tf: 1, ts: 1 };
  for (const k of keys) {
    if (k === 'eq') continue;
    if (k === 'lb' || k === 'rb') { const sx = k === 'lb' ? -1 : 1, va = bendVec(A[k], sx, view === 'side'), vb = bendVec(B[k], sx, view === 'side'); o[k] = [lerp(va.x, vb.x, t), lerp(va.y, vb.y, t)]; continue; }
    const a = A[k] ?? DEF[k], b = B[k] ?? DEF[k];
    if (Array.isArray(a)) o[k] = [lerpAng(a[0], b[0], t), lerpAng(a[1], b[1], t)];
    else if (typeof a === 'number') o[k] = lerpAng(a, b ?? a, t);
    else o[k] = t < 0.5 ? a : b;
  }
  if (A.eq || B.eq) {
    const ea = A.eq || B.eq, eb = B.eq || A.eq, e = {};
    for (const k of ['a', 'al', 'ar']) if (ea[k] != null) e[k] = lerpAng(ea[k], eb[k] ?? ea[k], t);
    e.back = t < 0.5 ? ea.back : eb.back; e.handsVis = t < 0.5 ? ea.handsVis : eb.handsVis; e.backL = t < 0.5 ? ea.backL : eb.backL; e.backR = t < 0.5 ? ea.backR : eb.backR;
    o.eq = e;
  }
  return o;
}
// frames: [{ d: seconds for the move INTO the next frame, ...pose }]. Returns the in-between pose at time t (loops).
export function poseAt(frames, t, speed = 1, view = 'front') {
  if (frames.length === 1) return { pose: frames[0], k: 0, e: 0 };
  const tot = frames.reduce((a, f) => a + (f.d || 1), 0) / speed;
  let x = ((t % tot) + tot) % tot, k = 0;
  while (x > (frames[k].d || 1) / speed) { x -= (frames[k].d || 1) / speed; k++; }
  const e = x / ((frames[k].d || 1) / speed), s = e * e * (3 - 2 * e);
  return { pose: mixPose(frames[k], frames[(k + 1) % frames.length], s, view), k, e };
}
export const cycleSecs = (frames, speed = 1) => frames.reduce((a, f) => a + (f.d || 1), 0) / speed;

// ---------------- equipment ----------------
// Lengths in torso units (real sizes: torso ≈ 50 cm). len = grip → tip.
export const EQUIP = {
  club: { name: 'Indian club / Jori', hi: 'क्लब (जोड़ी)', len: 1.05, kg: '2 kg जोड़ी', icon: '🪵', col: '#b5703a' },
  mudgar: { name: 'Mudgar', hi: 'मुगदर', len: 1.45, kg: '4.5 kg हर एक', icon: '🏏', col: '#7b4524' },
  gada: { name: 'Hanuman gada', hi: 'हनुमान गदा', len: 1.5, kg: '5 kg • 2.5 ft', icon: '🔨', col: '#8a5a2b' },
  samtola: { name: 'Samtola', hi: 'समतोला', len: 1.7, kg: '6 kg', icon: '🏋️', col: '#9b6233' },
  karla: { name: 'Club (karlakattai style)', hi: 'क्लब (करलाकट्टई जैसा)', len: 1.05, kg: '2 kg क्लब', icon: '🪵', col: '#b5703a' },
  none: { name: 'No equipment', hi: 'बिना सामान', len: 0, kg: '', icon: '🙌', col: '#fff' },
};

function wood(g, x0, y0, x1, y1, col) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, shade(col, 1.25)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, 0.7));
  return gr;
}
export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = clamp(Math.round((n >> 16) * k), 0, 255), g = clamp(Math.round(((n >> 8) & 255) * k), 0, 255), b = clamp(Math.round((n & 255) * k), 0, 255);
  return `rgb(${r},${g},${b})`;
}
// Draw one piece of equipment. (x,y) = grip in pixels, a = angle (0 = pointing down, 180 = up), s = pixels per torso unit.
export function drawEquip(g, type, x, y, a, s, opt = {}) {
  const E = EQUIP[type]; if (!E || !E.len) return;
  const dx = Math.sin(a * D), dy = Math.cos(a * D), nx = -dy, ny = dx; // along / across
  const L = E.len * s, col = opt.color || E.col, al = opt.alpha ?? 1;
  g.save(); g.globalAlpha *= al; g.lineCap = 'round'; g.lineJoin = 'round';
  const at = (u, v) => [x + dx * u + nx * v, y + dy * u + ny * v];
  const outline = 'rgba(40,20,5,0.85)';
  if (type === 'club' || type === 'karla' || type === 'mudgar') {
    // bottle shape: knob, thin handle, swelling body, rounded end
    const big = type === 'mudgar' ? 0.27 : 0.17, neck = type === 'mudgar' ? 0.06 : 0.045;
    const pts = [[-0.1, 0.07], [-0.06, neck], [0.22, neck], [0.45, big * 0.7], [0.72, big], [0.92, big * 0.92], [1.0, big * 0.5], [1.02, 0]];
    g.beginPath();
    const P = pts.map(([u, v]) => at(u * L, v * s));
    const Q = pts.slice().reverse().map(([u, v]) => at(u * L, -v * s));
    [...P, ...Q].forEach(([px, py], i) => i ? g.lineTo(px, py) : g.moveTo(px, py));
    g.closePath();
    const [ax, ay] = at(0.6 * L, -big * s), [bx, by] = at(0.6 * L, big * s);
    g.fillStyle = wood(g, ax, ay, bx, by, col); g.fill();
    g.strokeStyle = outline; g.lineWidth = Math.max(1.5, s * 0.025); g.stroke();
    // saffron band + grain
    g.strokeStyle = '#ff9933'; g.lineWidth = Math.max(2, s * 0.05);
    const [b1x, b1y] = at(0.5 * L, -big * 0.78 * s), [b2x, b2y] = at(0.5 * L, big * 0.78 * s);
    g.beginPath(); g.moveTo(b1x, b1y); g.lineTo(b2x, b2y); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = Math.max(1, s * 0.02);
    const [h1x, h1y] = at(0.3 * L, -big * 0.3 * s), [h2x, h2y] = at(0.9 * L, -big * 0.55 * s);
    g.beginPath(); g.moveTo(h1x, h1y); g.lineTo(h2x, h2y); g.stroke();
  } else if (type === 'gada') {
    const [ex, ey] = at(L * 0.82, 0);
    g.strokeStyle = outline; g.lineWidth = s * 0.13; g.beginPath(); g.moveTo(...at(-0.08 * L, 0)); g.lineTo(ex, ey); g.stroke();
    g.strokeStyle = wood(g, ...at(0, -0.05 * s), ...at(0, 0.05 * s), col); g.lineWidth = s * 0.09; g.beginPath(); g.moveTo(...at(-0.08 * L, 0)); g.lineTo(ex, ey); g.stroke();
    const [cx, cy] = at(L * 0.9, 0), r = s * 0.3;
    const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
    gr.addColorStop(0, '#ffd27a'); gr.addColorStop(0.45, '#d58a2a'); gr.addColorStop(1, '#6b3a12');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.strokeStyle = outline; g.lineWidth = Math.max(1.5, s * 0.025); g.stroke();
    // ridges on the head
    g.strokeStyle = 'rgba(90,40,10,0.6)'; g.lineWidth = Math.max(1, s * 0.02);
    for (const k of [-0.55, 0, 0.55]) { g.beginPath(); g.ellipse(cx, cy, r * Math.abs(Math.cos(k * 1.4)) + 0.5, r, Math.atan2(dy, dx), 0, 7); g.stroke(); }
    const [tx, ty] = at(L * 1.22, 0); g.fillStyle = '#ffcc55'; g.beginPath(); g.arc(tx, ty, s * 0.06, 0, 7); g.fill();
  } else if (type === 'samtola') {
    // wooden bar held across both hands: drawn centred on (x,y), along angle a (90 = horizontal)
    const half = L / 2;
    const [p0x, p0y] = at(-half, 0), [p1x, p1y] = at(half, 0);
    if (opt.endOn) { // side view: the bar points at the camera
      const r = s * 0.22, gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 2, x, y, r);
      gr.addColorStop(0, '#e2a066'); gr.addColorStop(1, '#6b3a12'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = outline; g.lineWidth = 2; g.stroke(); g.fillStyle = '#ff9933'; g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill();
    } else {
      g.strokeStyle = outline; g.lineWidth = s * 0.12; g.beginPath(); g.moveTo(p0x, p0y); g.lineTo(p1x, p1y); g.stroke();
      g.strokeStyle = wood(g, ...at(0, -0.05 * s), ...at(0, 0.05 * s), col); g.lineWidth = s * 0.08; g.beginPath(); g.moveTo(p0x, p0y); g.lineTo(p1x, p1y); g.stroke();
      for (const u of [-half, half]) {
        const [cx, cy] = at(u * 0.92, 0), r = s * 0.24;
        g.save(); g.translate(cx, cy); g.rotate(Math.atan2(dy, dx));
        const gr = g.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, '#e2a066'); gr.addColorStop(1, '#6b3a12');
        g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * 0.55, r, 0, 0, 7); g.fill(); g.strokeStyle = outline; g.lineWidth = 2; g.stroke();
        g.fillStyle = '#ff9933'; g.fillRect(-r * 0.12, -r, r * 0.24, r * 2);
        g.restore();
      }
    }
  }
  g.restore();
}
// Where the tip of a held piece is (for drawing swing paths)
export function equipTip(type, J, s = 1) {
  const E = EQUIP[type], eq = J.pose.eq; if (!E || !E.len || !eq) return null;
  const tip = (w, a) => ({ x: w.x + Math.sin(a * D) * E.len, y: w.y + Math.cos(a * D) * E.len });
  if (eq.al != null || eq.ar != null) return { l: eq.al != null ? tip(J.lw, J.view === 'side' ? eq.al : -eq.al) : null, r: eq.ar != null ? tip(J.rw, eq.ar) : null };
  const w = { x: (J.lw.x + J.rw.x) / 2, y: (J.lw.y + J.rw.y) / 2 };
  return { c: type === 'samtola' ? w : tip(w, eq.a) };
}

// ---------------- the Ustad himself ----------------
const SKIN = '#c98652', SKIN_D = '#8a5530', LANGOT = '#ff8c1a', SASH = '#c62828';
function limb(g, a, b, w, col, edge) {
  g.strokeStyle = edge; g.lineWidth = w + 3; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
}
// Draw the Ustad. (cx, footY) = ground point under the hips, s = pixels per torso unit.
// opt: equip (type), alpha, ghost (single colour, see-through), color, glow, highlight: { joint: '#hex' }
export function drawGuru(g, J, cx, footY, s, opt = {}) {
  const side = J.view === 'side', P = (q) => ({ x: cx + q.x * s, y: footY + q.y * s });
  const j = {}; for (const k of ['head', 'neck', 'ls', 'rs', 'le', 're', 'lw', 'rw', 'lh', 'rh', 'lk', 'rk', 'la', 'ra', 'sm', 'hm']) j[k] = P(J[k]);
  const ghost = !!opt.ghost, gc = opt.color || '#ffffff';
  const skin = ghost ? gc : SKIN, edge = ghost ? 'rgba(0,0,0,0.25)' : 'rgba(60,30,10,0.9)', far = ghost ? gc : SKIN_D;
  const eq = J.pose.eq, et = opt.equip;
  g.save(); g.globalAlpha = opt.alpha ?? 1; g.lineCap = 'round'; g.lineJoin = 'round';
  if (opt.glow) { g.shadowColor = opt.glow; g.shadowBlur = s * 0.25; }
  const drawEq = (back) => {
    if (!eq || !et || et === 'none') return;
    const eo = { alpha: ghost ? 0.9 : 1, color: ghost ? gc : undefined, endOn: side && et === 'samtola' };
    if (eq.al != null && !!(eq.backL ?? eq.back) === back) drawEquip(g, et, j.lw.x, j.lw.y, side ? eq.al : -eq.al, s, eo);
    if (eq.ar != null && !!(eq.backR ?? eq.back) === back) drawEquip(g, et, j.rw.x, j.rw.y, eq.ar, s, eo);
    if (eq.a != null && !!eq.back === back) drawEquip(g, et, (j.lw.x + j.rw.x) / 2, (j.lw.y + j.rw.y) / 2, eq.a, s, eo);
  };
  drawEq(true);
  const W = (k) => k * s;
  const hl = opt.highlight || {};
  const col = (k, base) => hl[k] || base;
  // far side limbs first (side view: left side is the far side)
  if (side) {
    limb(g, j.lh, j.lk, W(0.25), col('lk', far), edge); limb(g, j.lk, j.la, W(0.19), col('la', far), edge);
    limb(g, j.ls, j.le, W(0.19), col('le', far), edge); limb(g, j.le, j.lw, W(0.15), col('lw', far), edge);
  }
  // torso (chest + belly)
  const tw = side ? 0.2 : 0;
  g.fillStyle = ghost ? gc : SKIN; g.strokeStyle = edge; g.lineWidth = 2;
  g.beginPath();
  if (side) {
    const d = { x: j.sm.x - j.hm.x, y: j.sm.y - j.hm.y }, L = Math.hypot(d.x, d.y) || 1, nx = -d.y / L, ny = d.x / L;
    const q = (p, k) => ({ x: p.x + nx * W(k), y: p.y + ny * W(k) });
    const a = q(j.sm, 0.24), b = q(j.sm, -0.2), c = q(j.hm, -0.17), e = q(j.hm, 0.2);
    g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(e.x, e.y);
  } else {
    const off = (p, q, k) => ({ x: p.x + (p.x - q.x) * k, y: p.y + (p.y - q.y) * k });
    const a = off(j.ls, j.rs, 0.12), b = off(j.rs, j.ls, 0.12), c = off(j.rh, j.lh, 0.35), e = off(j.lh, j.rh, 0.35);
    g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(e.x, e.y);
  }
  g.closePath(); g.fill(); g.stroke();
  if (!ghost) { // chest + belly shading (original simple pehlwan look)
    g.strokeStyle = 'rgba(110,60,25,0.55)'; g.lineWidth = Math.max(1.5, W(0.03));
    const m = { x: (j.sm.x * 0.62 + j.hm.x * 0.38), y: (j.sm.y * 0.62 + j.hm.y * 0.38) };
    if (!side) { g.beginPath(); g.arc(m.x - W(0.16), m.y - W(0.05), W(0.16), 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.arc(m.x + W(0.16), m.y - W(0.05), W(0.16), 0.2, Math.PI - 0.2); g.stroke(); }
  }
  // langot + sash
  if (!ghost) {
    const d = { x: j.sm.x - j.hm.x, y: j.sm.y - j.hm.y }, L = Math.hypot(d.x, d.y) || 1, ux = d.x / L, uy = d.y / L, nx = -uy, ny = ux;
    const wd = side ? 0.22 : 0.32;
    const p = (k, u) => ({ x: j.hm.x + nx * W(k) + ux * W(u), y: j.hm.y + ny * W(k) + uy * W(u) });
    g.fillStyle = SASH; g.beginPath(); [p(-wd, 0.2), p(wd, 0.2), p(wd, 0.08), p(-wd, 0.08)].forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill();
    g.fillStyle = LANGOT; g.beginPath(); [p(-wd, 0.09), p(wd, 0.09), p(wd * 0.8, -0.12), p(0, -0.24), p(-wd * 0.8, -0.12)].forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill();
    g.strokeStyle = edge; g.lineWidth = 1.5; g.stroke();
  }
  // near legs / both legs (front)
  const legs = side ? ['r'] : ['l', 'r'];
  for (const s2 of legs) { limb(g, j[s2 + 'h'], j[s2 + 'k'], W(0.27), col(s2 + 'k', skin), edge); limb(g, j[s2 + 'k'], j[s2 + 'a'], W(0.2), col(s2 + 'a', skin), edge); }
  // feet
  for (const s2 of side ? ['l', 'r'] : ['l', 'r']) {
    const a = j[s2 + 'a'], fx = side ? W(BODY.foot) : (s2 === 'l' ? -W(0.08) : W(0.08));
    g.strokeStyle = ghost ? gc : (side && s2 === 'l' ? far : SKIN_D); g.lineWidth = W(0.12); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x + fx, a.y + W(0.02)); g.stroke();
  }
  // head
  const hr = W(BODY.head);
  if (!ghost) { g.fillStyle = SKIN; g.beginPath(); g.arc(j.neck.x, j.neck.y, W(0.1), 0, 7); g.fill(); }
  g.fillStyle = ghost ? gc : SKIN; g.beginPath(); g.arc(j.head.x, j.head.y, hr, 0, 7); g.fill(); g.strokeStyle = edge; g.lineWidth = 2; g.stroke();
  if (!ghost) {
    // short black hair on top
    g.fillStyle = '#1d140e'; g.beginPath(); g.arc(j.head.x, j.head.y, hr, Math.PI * 1.08, Math.PI * 1.92); g.closePath(); g.fill();
    const fx = side ? hr * 0.45 : 0;
    // tilak
    g.strokeStyle = '#e53935'; g.lineWidth = Math.max(2, hr * 0.12); g.beginPath(); g.moveTo(j.head.x + fx, j.head.y - hr * 0.55); g.lineTo(j.head.x + fx, j.head.y - hr * 0.25); g.stroke();
    // eyes
    g.fillStyle = '#1d140e';
    if (side) { g.beginPath(); g.arc(j.head.x + hr * 0.55, j.head.y - hr * 0.1, hr * 0.1, 0, 7); g.fill(); }
    else { g.beginPath(); g.arc(j.head.x - hr * 0.35, j.head.y - hr * 0.08, hr * 0.1, 0, 7); g.arc(j.head.x + hr * 0.35, j.head.y - hr * 0.08, hr * 0.1, 0, 7); g.fill(); }
    // big curled moustache
    g.strokeStyle = '#1d140e'; g.lineWidth = Math.max(2.5, hr * 0.17);
    const my = j.head.y + hr * 0.3, mx = j.head.x + (side ? hr * 0.5 : 0);
    g.beginPath(); g.moveTo(mx, my); g.quadraticCurveTo(mx - hr * 0.5, my + hr * 0.12, mx - hr * 0.7, my - hr * 0.18); g.stroke();
    if (!side) { g.beginPath(); g.moveTo(mx, my); g.quadraticCurveTo(mx + hr * 0.5, my + hr * 0.12, mx + hr * 0.7, my - hr * 0.18); g.stroke(); }
  }
  // arms (near arm last)
  const arms = side ? ['r'] : ['l', 'r'];
  for (const s2 of arms) { limb(g, j[s2 + 's'], j[s2 + 'e'], W(0.2), col(s2 + 'e', skin), edge); limb(g, j[s2 + 'e'], j[s2 + 'w'], W(0.16), col(s2 + 'w', skin), edge); }
  // fists
  g.fillStyle = ghost ? gc : SKIN_D;
  for (const s2 of ['l', 'r']) { g.beginPath(); g.arc(j[s2 + 'w'].x, j[s2 + 'w'].y, W(0.09), 0, 7); g.fill(); }
  g.shadowBlur = 0;
  drawEq(false);
  g.restore();
  return j;
}

// Convert a solved pose into fake camera landmarks (for tests and the "how the camera sees it" preview).
// Returns flat ints [x,y,vis]*33 in 0..1000 like pack() – already mirrored.
const LM_OF = { 0: 'head', 11: 'ls', 12: 'rs', 13: 'le', 14: 're', 15: 'lw', 16: 'rw', 23: 'lh', 24: 'rh', 25: 'lk', 26: 'rk', 27: 'la', 28: 'ra' };
export function toLandmarks(J, o = {}) {
  const cx = o.cx ?? 0.5, foot = o.foot ?? 0.9, sc = o.scale ?? 0.17, hide = o.hide || {}, noise = o.noise || 0, rnd = o.rnd || Math.random;
  const ar = 720 / 1280;
  const out = new Array(99).fill(0);
  const put = (k, q, v) => {
    const nx = (cx + q.x * sc * ar + (rnd() - 0.5) * noise * ar), ny = (foot + q.y * sc + (rnd() - 0.5) * noise);
    out[k * 3] = Math.round(nx * 1000); out[k * 3 + 1] = Math.round(ny * 1000);
    out[k * 3 + 2] = Math.round((hide[k] != null ? hide[k] : (nx < 0 || nx > 1 || ny < 0 || ny > 1 ? 0.1 : v)) * 100);
  };
  for (let k = 0; k < 33; k++) {
    const name = LM_OF[k];
    let q;
    if (name) q = J[name];
    else if (k <= 10) q = { x: J.head.x + (k % 2 ? -0.05 : 0.05) * (k > 0 ? 1 : 0), y: J.head.y - 0.02 };
    else if (k === 17 || k === 19 || k === 21) q = J.lw;
    else if (k === 18 || k === 20 || k === 22) q = J.rw;
    else if (k === 29 || k === 31) q = J.la;
    else q = J.ra;
    const hk = (k === 17 || k === 19 || k === 21) ? 15 : (k === 18 || k === 20 || k === 22) ? 16 : k;
    put(k, q, hide[hk] != null ? hide[hk] : 0.95);
  }
  return out;
}
