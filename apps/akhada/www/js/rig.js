// Akhada – 3D skeleton: turns one key pose (motion3.js) into a rotation + position for every bone of the 3D body.
// Units: torso length (mid-shoulder → mid-hip) = 1, x = screen right, y = up, z = towards the viewer (the man looks along +z).
// 'l' = the arm / leg on the screen's left. Feet and hands are placed by position (inverse kinematics), so planted feet never slide.
const D = Math.PI / 180;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
// 3×3 matrices, row by row
export const mul = (A, B) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(A[r * 3] * B[c] + A[r * 3 + 1] * B[c + 3] + A[r * 3 + 2] * B[c + 6]); return o; };
export const app = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
export const tr = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
const rx = (a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const ry = (a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rz = (a) => { const c = Math.cos(a * D), s = Math.sin(a * D); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
// lean = bend forward, tilt = bend to the screen's right, turn = twist to the screen's right
const bodyRot = (lean, tilt, turn) => mul(rz(-tilt), mul(rx(lean), ry(turn)));
const frame = (dir, n) => { const a = norm(dir), b = norm(sub(n, a.map(x => x * dot(a, n)))), c = cross(a, b); return [a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]; };
const align = (d0, n0, d1, n1) => mul(frame(d1, n1), tr(frame(d0, n0)));
const swing = (a, b) => { // shortest turn from direction a to b
  a = norm(a); b = norm(b); const v = cross(a, b), c = dot(a, b), k = 1 / Math.max(1e-4, 1 + c);
  return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[0] * v[1] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[0] * v[2] * k - v[1], v[1] * v[2] * k + v[0], v[2] * v[2] * k + c];
};
const quat = (m) => { // rotation matrix → quaternion [x,y,z,w]
  const t = m[0] + m[4] + m[8]; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s]; }
  return q;
};
export const half = (A, B, t = 0.5) => { // rotation between A and B
  const a = quat(A); let b = quat(B); if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0) b = b.map(x => -x);
  let q = a.map((x, i) => x + (b[i] - x) * t); const l = Math.hypot(...q) || 1; q = q.map(x => x / l); const [x, y, z, w] = q;
  return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
};

// the body's own measurements (from tools/bake-body.py; body3d.js replaces them with the ones in the file)
export const PALM = 0.13; // wrist → middle of the fist
export function makeRig(head) {
  const J = head.joints, L = (a, b) => len(sub(J[a], J[b])), mid = (a, b) => mix(J[a], J[b], 0.5);
  const R = { J, bones: head.bones, sm: mid('ls', 'rs'), hm: mid('lh', 'rh'), ua: L('rs', 're'), fa: L('re', 'rw'), th: L('rh', 'rk'), sh: L('rk', 'ra'), ank: J.ra[1] };
  for (const s of 'lr') {
    const u = sub(J[s + 'e'], J[s + 's']), f = sub(J[s + 'w'], J[s + 'e']);
    R[s] = { uaD: u, faD: f, armN: cross(u, f), thD: sub(J[s + 'k'], J[s + 'h']), shD: sub(J[s + 'a'], J[s + 'k']), haD: sub(J[s + 'f'], J[s + 'w']), haN: sub(J[s + 'f2'], J[s + 'f5']) };
    R[s].palm = norm(cross(R[s].haN, R[s].haD)).map(x => x * (s === 'l' ? 1 : -1)); R[s].thN = cross([0, 0, 1], R[s].thD); R[s].shN = cross([0, 0, 1], R[s].shD);
  }
  return R;
}
function ik(s, t, a, b, pole) { // two-bone reach: returns the middle joint, the end that can be reached and the hinge direction
  let d = sub(t, s), L = len(d) || 1e-6; const m = Math.min(Math.max(L, Math.abs(a - b) + 0.02), (a + b) * 0.998), dir = d.map(x => x / L), miss = Math.abs(L - m);
  let p = sub(pole, dir.map(x => x * dot(dir, pole))); if (len(p) < 1e-3) p = sub([0, 0, 1], dir.map(x => x * dir[2])); p = norm(p);
  const c = (a * a + m * m - b * b) / (2 * a * m), h = a * Math.sqrt(Math.max(0, 1 - c * c));
  return { mid: add(add(s, dir, a * c), p, h), end: add(s, dir, m), n: cross(p, dir), miss };
}

// key pose → { M: bone → {R, p (position), o (rest position)}, joints, grips, club directions, how far a hand / foot missed its target }
export function solve3(rig, K) {
  const P = { hip: [0, 2.03, 0], lean: 0, tilt: 0, turn: 0, bend: 0.5, nk: [0, 0, 0], lf: [-0.3, 0, 0], rf: [0.3, 0, 0], lh: 0, rh: 0, toe: 8, ...K }, M = {}, J = {}, J0 = rig.J;
  const bone = (n, R, o, p) => { M[n] = { R, o, p }; }, at = (n, q) => add(M[n].p, app(M[n].R, sub(q, M[n].o)));
  if (P.kneel) { const k = [0, P.kneel[0], P.kneel[1]], d = norm(sub(P.hip, k)), r = Math.sqrt(rig.th * rig.th - 0.0009); P.hip = add(k, d, r); } // knees stay on the floor, the hips turn around them
  // trunk: the hips take part of the bend (P.bend), the chest all of it
  const Rc = bodyRot(P.lean, P.tilt, P.turn), Rp = bodyRot(P.lean * (P.hb ?? 0.75), P.tilt * 0.35, P.turn * P.bend * 0.3), Rs = half(Rp, Rc);
  bone('pelvis', Rp, rig.hm, P.hip); bone('spine', Rs, J0.spine, at('pelvis', J0.spine)); bone('chest', Rc, J0.chest, at('spine', J0.chest));
  const Rn = mul(Rc, bodyRot(P.nk[0] * 0.5, P.nk[1] * 0.5, P.nk[2] * 0.5)), Rh = mul(Rc, bodyRot(...P.nk));
  bone('neck', Rn, J0.neck, at('chest', J0.neck)); bone('head', Rh, J0.head, at('neck', J0.head));
  J.sm = at('chest', rig.sm); J.hm = P.hip; J.head = at('head', mix(J0.head, J0.top, 0.45)); let miss = 0; const grip = {}, dirs = {};
  for (const s of 'lr') {
    const X = s === 'l' ? -1 : 1, r = rig[s], U = s.toUpperCase(), h = P[U] || [X * 0.62, -1.08, 0.08], w = P.W; // hand: chest axes, or the room's axes for floor work (W)
    const tgt = w ? h : add(J.sm, app(Rc, h)), ax = (v) => (w ? v : app(Rc, v));
    // club direction: always in the room's axes turned with the chest's twist
    const u = P['u' + s] || P.u; dirs[s] = u ? norm(app(P.uw ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : ry(P.turn), u)) : null;
    // shoulder blade follows the arm
    const s0 = at('chest', J0[s + 's']), v = app(tr(Rc), sub(tgt, s0)), up = Math.max(0, Math.min(1, (v[1] + 0.35) / 1.3)), fw = Math.max(-0.6, Math.min(1, v[2] / 1.1)) * (1 - up * 0.6);
    bone(s + 'clav', mul(Rc, mul(rz(X * 24 * up), ry(-X * 14 * fw))), J0[s + 'clav'], at('chest', J0[s + 'clav']));
    const S = at(s + 'clav', J0[s + 's']), pole = ax(P[U + 'p'] || [X * 0.55, -0.8, -0.35]);
    // the palm is the target; the wrist sits a little before it along the forearm (or above it on the floor)
    const flat = +P.flat || 0, fore = rig.fa + PALM * (1 - flat); // flat = palm on the floor (0..1)
    const a = ik(S, add(tgt, [0, 0.06, -0.1], flat), rig.ua, fore, pole), fd = norm(sub(a.end, a.mid)), wr = add(a.mid, fd, rig.fa); miss = Math.max(miss, a.miss);
    const Rua = align(r.uaD, r.armN, sub(a.mid, S), a.n), Rsw = mul(swing(app(Rc, r.uaD), sub(a.mid, S)), Rc), Rfa = align(r.faD, r.armN, fd, a.n);
    let hd = flat ? norm(mix(fd, [X * -0.12, -0.12, 1], flat)) : fd, hn; if (P.wr) hd = norm(add(hd, ax([P.wr[0] * X, P.wr[1], P.wr[2] || 0])));
    if (flat > 0.02) hn = norm(mix(app(Rfa, r.haN), [-X, 0, 0], Math.min(1, flat * 1.5))); else if (dirs[s]) { // a fist holds the handle across: when the club hangs in line with the arm the wrist bends
      const c = dot(dirs[s], fd); hn = dirs[s]; let q = sub(fd, hn.map(x => x * c)); const side = ax([0, 0.15, 1]), k = Math.min(1, Math.max(0, Math.abs(c) - 0.45) / 0.5);
      q = add(norm(q), sub(side, hn.map(x => x * dot(side, hn))), k * 1.5); hd = norm(mix(fd, norm(q), k * 0.75));
    } else hn = app(Rfa, r.haN);
    const Rha = align(r.haD, r.haN, hd, hn);
    bone(s + 'ua1', half(Rsw, Rua, 0.45), J0[s + 's'], S); bone(s + 'ua2', Rua, J0[s + 's'], S); bone(s + 'fa1', Rfa, J0[s + 'e'], a.mid);
    bone(s + 'fa2', half(Rfa, mul(swing(app(Rha, r.haD), app(Rfa, r.haD)), Rha), 0.55), J0[s + 'e'], a.mid); bone(s + 'hand', Rha, J0[s + 'w'], wr);
    J[s + 's'] = S; J[s + 'e'] = a.mid; J[s + 'w'] = wr; grip[s] = add(add(wr, norm(hd), PALM), app(Rha, r.palm), 0.035);
    // leg
    const f = P[s + 'f'], hl = P[s + 'h'], toe = P[s + 't'] ?? P.toe, Rf = mul(ry(X * toe), rx(Math.min(100, hl * 62))); // hl = heel lift 0..1.5
    const ball = [0, -rig.ank + 0.03, 0.3], ank = add(add([f[0], rig.ank + (f[1] || 0), f[2]], app(ry(X * toe), ball)), app(Rf, ball), -1);
    const H = at('pelvis', J0[s + 'h']), kp = P[U + 'k'] || app(ry(X * (toe + 8)), [0, 0.12, 1]), g = ik(H, ank, rig.th, rig.sh, kp); miss = Math.max(miss, g.miss * (P.airL ? 0 : 1));
    const Rth = align(r.thD, r.thN, sub(g.mid, H), g.n), Rts = mul(swing(app(Rp, r.thD), sub(g.mid, H)), Rp);
    bone(s + 'th1', half(Rts, Rth, 0.5), J0[s + 'h'], H); bone(s + 'th2', Rth, J0[s + 'h'], H); bone(s + 'sh', align(r.shD, r.shN, sub(g.end, g.mid), g.n), J0[s + 'k'], g.mid); bone(s + 'foot', P.footR ? mul(M[s + 'sh'].R, rx(P.footR)) : Rf, J0[s + 'a'], g.end);
    J[s + 'h'] = H; J[s + 'k'] = g.mid; J[s + 'a'] = g.end;
  }
  return { M, J, grip, dirs, miss, K: P, up: app(Rc, [0, 1, 0]), Rc };
}

// ---------------- how hard each muscle works in this pose (0..1), from the joint angles – an estimate, not a measurement ----------------
const angle = (a, b, c) => { const u = norm(sub(a, b)), v = norm(sub(c, b)); return Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / D; };
const c1 = (x) => Math.max(0, Math.min(1, x));
export function effort(S) {
  const J = S.J, o = {}, K = S.K, floor = !!K.flat, inv = tr(S.Rc);
  const lean = Math.acos(Math.max(-1, Math.min(1, S.up[1]))) / D, max = (f) => Math.max(f('l'), f('r'));
  const knee = max(s => c1((180 - angle(J[s + 'h'], J[s + 'k'], J[s + 'a'])) / 95)), hip = max(s => c1((180 - angle(J.sm, J[s + 'h'], J[s + 'k'])) / 95));
  const elb = max(s => c1((180 - angle(J[s + 's'], J[s + 'e'], J[s + 'w'])) / 105)), h = { l: app(inv, sub(J.lw, J.ls)), r: app(inv, sub(J.rw, J.rs)) };
  const high = max(s => c1((h[s][1] + 0.6) / 1.5)), front = max(s => c1(h[s][2] / 0.9) * c1((h[s][1] + 1.15) / 0.8)), out = max(s => c1(((s === 'l' ? -1 : 1) * h[s][0]) / 0.95) * c1((h[s][1] + 1.2) / 0.9));
  const behind = max(s => c1((0.3 - h[s][2]) / 0.6) * c1((h[s][1] + 1.1) / 0.9)), tw = c1((Math.abs(K.tilt) + Math.abs(K.turn)) / 25);
  o.quads = knee; o.glutes = Math.max(hip * 0.9, knee * 0.8, K.squeeze || 0); o.hamstrings = Math.max(hip * 0.8, c1(lean / 70), K.squeeze || 0); o.adductors = knee; o.abductors = Math.max(knee, 0.5);
  o.calves = Math.max(K.lh || 0, K.rh || 0, knee * 0.5); o.lowerBack = c1(lean / 60); o.abs = Math.max(floor ? 0.8 : 0.35, tw * 0.6, K.core || 0); o.obliques = Math.max(tw, K.core || 0, 0.3 * out);
  o.chest = floor ? Math.max(elb, 0.35) : Math.max(front * 0.8, 0.3); o.triceps = floor ? Math.max(elb, 0.35) : Math.max(high * (0.5 + elb * 0.5), 0.25); o.biceps = Math.max(elb * 0.9, 0.25);
  o.frontDelt = floor ? Math.max(0.4, elb * 0.9) : Math.max(front, high * 0.8); o.sideDelt = Math.max(out, high * 0.75); o.rearDelt = Math.max(behind, out * 0.7); o.traps = Math.max(high, 0.35);
  o.lats = Math.max(behind, 0.3); o.rhomboids = Math.max(behind, elb * lean / 70); o.forearms = S.dirs.r || S.dirs.l ? 0.6 + 0.4 * Math.max(out, front, behind) : 0.4;
  return o;
}
