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
const turnBy = (v) => { // rotation vector (axis × degrees) → matrix
  const a = len(v), k = a > 1e-6 ? v.map(x => x / a) : [1, 0, 0], c = Math.cos(a * D), q = Math.sin(a * D), t = 1 - c, [x, y, z] = k;
  return [t * x * x + c, t * x * y - q * z, t * x * z + q * y, t * x * y + q * z, t * y * y + c, t * y * z - q * x, t * x * z - q * y, t * y * z + q * x, t * z * z + c];
};
const soft = (x, m) => m * Math.tanh(x / m), step01 = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; // soft limit of a joint; smooth step
const around = (n0, n1, ax) => Math.atan2(dot(cross(n0, n1), ax), dot(n0, n1)) / D; // how far n0 must turn around ax to reach n1, in degrees
export const quat = (m) => { // rotation matrix → quaternion [x,y,z,w]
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
// A real arm twists evenly along its length. The file has two bones per half of the arm; here each half is cut into four slices that share the twist.
const SLICES = 4, OLD = /^([lr])(ua|fa)[12]$/;
export function sliceArms(m) { // m: { head, N, pos, bi, bw } → bone list and vertex weights with four slices per half arm (called once after loading)
  const old = m.head.bones, bones = old.filter(b => !OLD.test(b)); for (const s of 'lr') for (const h of ['ua', 'fa']) for (let i = 0; i < SLICES; i++) bones.push(s + h + i);
  const ix = Object.fromEntries(bones.map((b, i) => [b, i])), J = m.head.joints, ends = {}; for (const s of 'lr') { ends[s + 'ua'] = [J[s + 's'], J[s + 'e']]; ends[s + 'fa'] = [J[s + 'e'], J[s + 'w']]; }
  for (let v = 0; v < m.N; v++) {
    const w = {}, p = [m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]];
    for (let i = 0; i < 4; i++) {
      const x = m.bw[v * 4 + i]; if (!x) continue; const b = old[m.bi[v * 4 + i]], q = OLD.exec(b); if (!q) { w[b] = (w[b] || 0) + x; continue; }
      const [a, e] = ends[q[1] + q[2]], d = sub(e, a), t = Math.max(0, Math.min(1, dot(sub(p, a), d) / dot(d, d))) * (SLICES - 1), k = Math.min(SLICES - 2, Math.floor(t));
      for (const [n, y] of [[k, 1 - (t - k)], [k + 1, t - k]]) w[q[1] + q[2] + n] = (w[q[1] + q[2] + n] || 0) + x * y;
    }
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0) || 1; // heaviest bone first (the shader takes its side of the rotation as reference)
    for (let i = 0; i < 4; i++) { m.bi[v * 4 + i] = top[i] ? ix[top[i][0]] : 0; m.bw[v * 4 + i] = top[i] ? Math.round(top[i][1] / sum * 255) : 0; }
  }
  return bones;
}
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
  const Rc = bodyRot(P.lean, P.tilt, P.turn), Rp = bodyRot(P.lean * (P.hb ?? 0.75), P.tilt * (P.tb ?? 0.35), P.turn * P.bend * 0.3), Rs = half(Rp, Rc);
  bone('pelvis', Rp, rig.hm, P.hip); bone('spine', Rs, J0.spine, at('pelvis', J0.spine)); bone('chest', Rc, J0.chest, at('spine', J0.chest));
  const Rn = mul(Rc, bodyRot(P.nk[0] * 0.5, P.nk[1] * 0.5, P.nk[2] * 0.5)), Rh = mul(Rc, bodyRot(...P.nk));
  bone('neck', Rn, J0.neck, at('chest', J0.neck)); bone('head', Rh, J0.head, at('neck', J0.head));
  J.sm = at('chest', rig.sm); J.hm = P.hip; J.head = at('head', mix(J0.head, J0.top, 0.45)); let miss = 0; const grip = {}, dirs = {}, arm = {};
  for (const s of 'lr') {
    const X = s === 'l' ? -1 : 1, r = rig[s], U = s.toUpperCase(), h = P[U] || [X * 0.62, -1.08, 0.08], w = P.W; // hand: chest axes, or the room's axes for floor work (W)
    const tgt = w ? h : add(J.sm, app(Rc, h)), ax = (v) => (w ? v : app(Rc, v));
    // club direction: always in the room's axes turned with the chest's twist
    const u = P['u' + s] || P.u; dirs[s] = u ? norm(app(P.uw ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : ry(P.turn), u)) : null;
    const pole = ax(P[U + 'p'] || [X * 0.55, -0.8, -0.35]), flat = +P.flat || 0, inv = tr(Rc); // flat = palm on the floor (0..1)
    let S, a, fd, wr = add(tgt, [0, 0.06, -0.1], flat), Rua, Rfa, Rha, tw = 0, ft = 0, hd, el = 0, fw = 0, hd0 = null;
    for (let k = 0; k < 4; k++) { // shoulder blade ↔ arm ↔ wrist depend on each other: a few rounds settle them
      // the shoulder blade follows the UPPER ARM: still while the arm hangs, about one third of the lift above that, forward when reaching across
      bone(s + 'clav', mul(Rc, mul(rz(X * (4 + 30 * el)), ry(-X * 16 * fw))), J0[s + 'clav'], at('chest', J0[s + 'clav'])); S = at(s + 'clav', J0[s + 's']);
      // the palm is the target; the wrist sits a little before it (or above it on the floor)
      { const free = hd0 ? sub(tgt, hd0) : add(tgt, norm(sub(tgt, S)), -PALM); wr = mix(free, add(tgt, [0, 0.06, -0.1]), flat); }
      a = ik(S, wr, rig.ua, rig.fa, pole); fd = norm(sub(a.end, a.mid)); const ud = norm(sub(a.mid, S)), lu = app(inv, ud);
      el += ((step01(lu[1], -0.75, 0.75)) - el) * (k ? 0.7 : 1); fw += (Math.max(-0.7, Math.min(1, lu[2] * 0.8 - X * lu[0] * 0.5 + 0.35)) * (1 - 0.6 * el) - fw) * (k ? 0.7 : 1);
      // twist of the upper arm away from its easy position; a straight arm needs none, a bent one turns the elbow to where the pose wants it
      const Rsw = mul(swing(app(Rc, r.uaD), ud), Rc), n0 = app(Rsw, r.armN), bent = step01(Math.acos(Math.max(-1, Math.min(1, dot(ud, fd)))) / D, 8, 40);
      tw = around(sub(n0, ud.map(x => x * dot(ud, n0))), a.n, ud) * bent; const nn = app(turnBy(ud.map(x => x * tw)), sub(n0, ud.map(x => x * dot(ud, n0)))), n = bent > 0.999 ? a.n : nn;
      Rua = align(r.uaD, r.armN, ud, n); Rfa = align(r.faD, r.armN, fd, n);
      // hand: from its easy position it turns only as far as needed for the handle; the forearm twists, the wrist bends a little, the fingers give the rest
      const h0 = app(Rfa, r.haN), hf = app(Rfa, r.haD); let want = [0, 0, 0];
      if (flat > 0.02) { const hb = norm(mix(fd, [X * -0.12, -0.12, 1], flat)), hn = norm(mix(h0, [-X, 0, 0], Math.min(1, flat * 1.5))); Rha = align(r.haD, r.haN, hb, hn); ft = around(sub(h0, fd.map(x => x * dot(fd, h0))), sub(hn, fd.map(x => x * dot(fd, hn))), fd); }
      else {
        const base = mul(swing(hf, fd), Rfa), b0 = app(base, r.haN);
        if (dirs[s]) { let u = dirs[s]; if (P.bar) u = u.map(x => x * -X); const c = cross(b0, u), th = Math.atan2(len(c), dot(b0, u)) / D; want = norm(c).map(x => x * (len(c) > 1e-4 ? th * (1 - step01(th, 135, 180)) : 0)); }
        ft = soft(dot(want, fd), 88); let bend = sub(want, fd.map(x => x * dot(want, fd))); const bl = len(bend); bend = bl > 1e-4 ? bend.map(x => x / bl * soft(bl, 42)) : [0, 0, 0];
        Rha = mul(turnBy(bend), mul(turnBy(fd.map(x => x * ft)), base)); if (P.wr) Rha = mul(swing(app(Rha, r.haD), norm(add(app(Rha, r.haD), ax([P.wr[0] * X, P.wr[1], P.wr[2] || 0])))), Rha);
      }
      hd = norm(app(Rha, r.haD)); hd0 = add(hd.map(x => x * PALM), app(Rha, r.palm), 0.035);
    }
    miss = Math.max(miss, a.miss); wr = a.end;
    for (let i = 0; i < SLICES; i++) { // the twist grows evenly from the shoulder to the elbow, and from the elbow to the wrist
      const t = i / (SLICES - 1), ud = norm(sub(a.mid, S)); bone(s + 'ua' + i, mul(turnBy(ud.map(x => x * -tw * (1 - (0.15 + 0.85 * t)))), Rua), J0[s + 's'], S); bone(s + 'fa' + i, mul(turnBy(fd.map(x => x * ft * t)), Rfa), J0[s + 'e'], a.mid);
    }
    bone(s + 'hand', Rha, J0[s + 'w'], wr); arm[s] = { tw, ft, wb: Math.acos(Math.max(-1, Math.min(1, dot(hd, fd)))) / D };
    J[s + 's'] = S; J[s + 'e'] = a.mid; J[s + 'w'] = wr; grip[s] = add(add(wr, hd, PALM), app(Rha, r.palm), 0.035);
    // leg
    const f = P[s + 'f'], hl = P[s + 'h'], toe = P[s + 't'] ?? P.toe, Rf = mul(ry(X * toe), rx(Math.min(100, hl * 62))); // hl = heel lift 0..1.5
    const ball = [0, -rig.ank + 0.03, 0.3], ank = add(add([f[0], rig.ank + (f[1] || 0), f[2]], app(ry(X * toe), ball)), app(Rf, ball), -1);
    const H = at('pelvis', J0[s + 'h']), kp = P[U + 'k'] || app(ry(X * (toe + 8)), [0, 0.12, 1]), g = ik(H, ank, rig.th, rig.sh, kp); miss = Math.max(miss, g.miss * (P.airL ? 0 : 1));
    const Rth = align(r.thD, r.thN, sub(g.mid, H), g.n), Rts = mul(swing(app(Rp, r.thD), sub(g.mid, H)), Rp);
    bone(s + 'th1', half(Rts, Rth, 0.5), J0[s + 'h'], H); bone(s + 'th2', Rth, J0[s + 'h'], H); bone(s + 'sh', align(r.shD, r.shN, sub(g.end, g.mid), g.n), J0[s + 'k'], g.mid); bone(s + 'foot', P.footR ? mul(M[s + 'sh'].R, rx(P.footR)) : Rf, J0[s + 'a'], g.end);
    J[s + 'h'] = H; J[s + 'k'] = g.mid; J[s + 'a'] = g.end;
  }
  return { M, J, grip, dirs, arm, miss, K: P, up: app(Rc, [0, 1, 0]), Rc };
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
