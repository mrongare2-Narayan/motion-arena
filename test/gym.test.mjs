// Run: node test/gym.test.mjs — checks the Virtual Gym rep counter with simulated 3D bodies (no camera needed).
let T = 0; globalThis.performance = { now: () => T * 1000 };
const { Player } = await import('../js/engine.js');
const { LIB } = await import('../js/gym/library.js');
const { RepCounter } = await import('../js/gym/counter.js');

const D = Math.PI / 180, GROUND = 1.75, SC = 320, CX = 640, OY = 40;
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const noise = (a) => (rnd() + rnd() + rnd() - 1.5) * a;
const v3 = (x, y, z) => ({ x, y, z });
const add = (a, b, k = 1) => v3(a.x + b.x * k, a.y + b.y * k, a.z + b.z * k);
const TH = 0.45, SH = 0.43, TO = 0.5, UA = 0.3, FA = 0.28;

// Standing body with options. Angles in degrees. y is down, z towards the camera (front view) / right (side view).
function body(o = {}) {
  const sq = o.squat || 0, leanF = (o.lean ?? sq * 35) * D, J = {};
  for (const [s, sx] of [['l', -1], ['r', 1]]) {
    const ft = o.feet ? o.feet * sx : 0.1 * sx;
    const knee = (o.knee && o.knee[s]) || 0; // high knee lift (0..1)
    const an = v3(ft, GROUND - (o.calf || 0) - (o.jump || 0), 0);
    const phi = sq * 35 * D, th = (sq * 95 + knee * 90) * D;
    const kn = knee ? null : add(an, v3(o.kneeIn ? -sx * o.kneeIn : 0, -Math.cos(phi) * SH, Math.sin(phi) * SH));
    J['a' + s] = an; J['k' + s] = kn; J._th = th;
  }
  const hipY = GROUND - (o.jump || 0) - (Math.cos(sq * 35 * D) * SH + Math.cos(sq * 95 * D) * TH);
  const hipZ = Math.sin(sq * 35 * D) * SH - Math.sin(sq * 95 * D) * TH;
  const hm = v3(0, hipY + (o.drop || 0), hipZ);
  for (const [s, sx] of [['l', -1], ['r', 1]]) {
    J['h' + s] = add(hm, v3(0.1 * sx, 0, 0));
    if (!J['k' + s]) { const k = o.knee[s] * 90 * D; J['k' + s] = add(J['h' + s], v3(0, Math.cos(k) * TH, Math.sin(k) * TH)); J['a' + s] = add(J['k' + s], v3(0, SH, 0)); }
    if (o.abd && o.abd[s]) { const a = o.abd[s] * D; J['k' + s] = add(J['h' + s], v3(sx * Math.sin(a) * TH, Math.cos(a) * TH, 0)); J['a' + s] = add(J['h' + s], v3(sx * Math.sin(a) * (TH + SH), Math.cos(a) * (TH + SH), 0)); }
  }
  const sm = add(hm, v3(o.tilt || 0, -Math.cos(leanF) * TO, Math.sin(leanF) * TO));
  J.nose = add(sm, v3(o.tilt || 0, -0.2, 0.05));
  for (const [s, sx] of [['l', -1], ['r', 1]]) {
    const sh = add(sm, v3(0.19 * sx, 0, 0)); J['s' + s] = sh;
    const a = (o.arm && o.arm[s]) ?? 8, f = (o.curl && o.curl[s]) || 0, up = (o.upper && o.upper[s]) || 0;
    // upper arm: abducted sideways by a°, or swung forward by `up`°
    const ua = up ? v3(0, Math.cos(up * D), Math.sin(up * D)) : v3(sx * Math.sin(a * D), Math.cos(a * D), 0);
    const el = add(sh, ua, UA); J['e' + s] = el;
    // forearm: continues the upper arm, then bends forward by f°
    const fd = f ? v3(0, Math.cos((f + up) * D), Math.sin((f + up) * D)) : ua;
    J['w' + s] = add(el, fd, FA);
  }
  return J;
}
// push-up / plank in side view: elbow angle e, hip sag (m, + = down)
function pushup(e, sag = 0) {
  const L = Math.sqrt(UA * UA + FA * FA - 2 * UA * FA * Math.cos(e * D)); // shoulder–wrist distance
  const w = v3(0, GROUND, -0.75), sh = v3(0, GROUND - L, -0.75), an = v3(0, GROUND - 0.05, 0.85);
  const hp = add(add(sh, add(an, sh, -1), 0.3), v3(0, sag, 0));
  const kn = add(hp, add(an, hp, -1), 0.52);
  // elbow: point at distance UA from shoulder, FA from wrist, bent backwards (towards feet)
  const t = (UA * UA - FA * FA + L * L) / (2 * L), hgt = Math.sqrt(Math.max(0, UA * UA - t * t));
  const el = v3(0, sh.y + t, sh.z + hgt);
  const J = { nose: add(sh, v3(0, 0.02, -0.25)) };
  for (const s of ['l', 'r']) Object.assign(J, { ['s' + s]: sh, ['e' + s]: el, ['w' + s]: w, ['h' + s]: hp, ['k' + s]: kn, ['a' + s]: an });
  return J;
}
const IDX = { nose: 0, sl: 11, sr: 12, el: 13, er: 14, wl: 15, wr: 16, hl: 23, hr: 24, kl: 25, kr: 26, al: 27, ar: 28 };
function pack(J, view, nz) {
  const a = new Array(99).fill(0);
  for (let k = 0; k < 33; k++) { a[k * 3] = 500; a[k * 3 + 1] = 300; a[k * 3 + 2] = 99; }
  for (const [n, k] of Object.entries(IDX)) {
    const p = J[n]; const x = view === 'side' ? CX + p.z * SC + (n.endsWith('l') ? -2 : 2) : CX + p.x * SC, y = OY + p.y * SC;
    a[k * 3] = Math.round((x + noise(nz)) / 1280 * 1000); a[k * 3 + 1] = Math.round((y + noise(nz)) / 720 * 1000);
  }
  for (const [k, n] of [[29, 'al'], [30, 'ar'], [31, 'al'], [32, 'ar']]) { a[k * 3] = a[IDX[n] * 3]; a[k * 3 + 1] = a[IDX[n] * 3 + 1] + 5; }
  return a;
}
// run an exercise: fn(t) → pose; returns counter summary
function run(id, secs, fn, { view = 'front', nz = 2.5, lv = 2 } = {}) {
  const p = new Player(0), c = new RepCounter(LIB[id], lv);
  for (let i = 0; i < secs * 30; i++) { T += 1 / 30; p.feed(pack(fn(i / 30), view, nz)); c.update(p, 1 / 30); c.events.length = 0; }
  return c.summary();
}
const wave = (t, per) => 0.5 - 0.5 * Math.cos((t % per) / per * 2 * Math.PI); // 0→1→0 every `per` s
let fails = 0;
const ok = (c, m, s) => { console.log((c ? '✓ ' : '✗ ') + m + (s ? `  [reps ${s.reps}, good ${s.good}, ok ${s.ok}, partial ${s.partial}, bad ${s.bad}, hold ${s.hold ? s.hold.toFixed(1) : 0}]` : '')); if (!c) fails++; };

let s;
s = run('squat', 25.5, t => body({ squat: t < 0.5 ? 0 : wave(t - 0.5, 2.5) }));
ok(s.reps === 10 && s.good >= 9, 'Squats (front): 10 full reps → 10 counted', s);
s = run('squat', 25.5, t => body({ squat: t < 0.5 ? 0 : 0.5 * wave(t - 0.5, 2.5) }));
ok(s.reps === 0 && s.partial >= 8, 'Squats: 10 half squats → 0 counted, flagged as half reps', s);
s = run('squat', 20.5, t => body({ squat: t < 0.5 ? 0 : wave(t - 0.5, 2.5) }), { view: 'side' });
ok(s.reps === 8, 'Squats (side view): 8 reps → 8 counted', s);
s = run('squat', 25.5, t => body({ squat: t < 0.5 ? 0 : wave(t - 0.5, 2.5), kneeIn: 0.16 * wave(t - 0.5, 2.5) }));
ok(s.reps < 10 && s.bad + s.ok >= 9, 'Squats with knees caving in → warned / not all counted as good', s);
s = run('squat', 12, t => body({}));
ok(s.reps === 0 && s.partial === 0, 'Standing still 12 s with jitter → 0 squats, 0 false half reps', s);
s = run('curl', 25.5, t => { const k = t < 0.5 ? 0 : 135 * wave(t - 0.5, 2.5); return body({ curl: { l: k, r: k } }); });
ok(s.reps === 10, 'Biceps curls, both arms together: 10 → 10 (not 20)', s);
s = run('curl', 25.5, t => { const k = t < 0.5 ? 0 : 135 * wave(t - 0.5, 2.5); return Math.floor((t - 0.5) / 2.5) % 2 ? body({ curl: { r: k } }) : body({ curl: { l: k } }); });
ok(s.reps === 10, 'Alternating curls: 5 left + 5 right → 10', s);
s = run('curl', 25.5, t => { const k = t < 0.5 ? 0 : 100 * wave(t - 0.5, 2.5); return body({ curl: { l: k, r: k } }); });
ok(s.reps === 0 && s.partial >= 8, 'Half curls → 0 counted, half reps flagged', s);
s = run('curl', 25.5, t => { const k = t < 0.5 ? 0 : wave(t - 0.5, 2.5); return body({ upper: { l: 80 * k, r: 80 * k }, curl: { l: 80 * k, r: 80 * k } }); });
ok(s.reps === 0, 'Curls cheated by swinging the elbows up → not counted', s);
s = run('curl', 12, t => body({}));
ok(s.reps === 0 && s.partial === 0, 'Arms hanging still 12 s → 0 curls', s);
s = run('pushup', 21, t => pushup(t < 1 ? 165 : 165 - 85 * wave(t - 1, 2.5)), { view: 'side' });
ok(s.reps === 8 && s.good >= 7, 'Push-ups (side): 8 → 8', s);
s = run('pushup', 21, t => pushup(t < 1 ? 165 : 165 - 85 * wave(t - 1, 2.5), 0.2), { view: 'side' });
ok(s.good === 0 && s.bad >= 7, 'Push-ups with sagging hips → not counted', s);
s = run('pushup', 21, t => pushup(t < 1 ? 165 : 165 - 40 * wave(t - 1, 2.5)), { view: 'side' });
ok(s.reps === 0, 'Tiny push-ups (only 40° bend) → 0 counted', s);
s = run('lateralRaise', 25.5, t => { const a = 8 + (t < 0.5 ? 0 : 82 * wave(t - 0.5, 2.5)); return body({ arm: { l: a, r: a } }); });
ok(s.reps === 10, 'Lateral raises: 10 → 10', s);
s = run('lateralRaise', 10.5, t => { const a = 8 + (t < 0.5 ? 0 : 82 * wave(t - 0.5, 0.5)); return body({ arm: { l: a, r: a } }); });
ok(s.good === 0, 'Lateral raises flung super fast (0.5 s each) → not counted as good', s);
s = run('shoulderPress', 25.5, t => { const k = t < 0.5 ? 0 : wave(t - 0.5, 2.5); const a = 100 + 70 * k; return body({ arm: { l: a, r: a }, curl: { l: 0, r: 0 } , press: k }); });
// shoulder press uses a dedicated pose: elbows out at shoulder height then straight up
s = run('shoulderPress', 25.5, t => {
  const k = t < 0.5 ? 0 : wave(t - 0.5, 2.5), J = body({});
  for (const [sd, sx] of [['l', -1], ['r', 1]]) {
    const sh = J['s' + sd], ua = (95 - 75 * k) * D; // upper arm angle from horizontal-out to near vertical
    J['e' + sd] = add(sh, v3(sx * Math.cos(ua - 0.0) * UA * (1 - k * 0.6), -Math.sin(ua * 0 + k * 1.4) * UA, 0));
    J['w' + sd] = add(sh, v3(sx * 0.2 * (1 - k * 0.5), -(0.12 + k * 0.45), 0));
    J['e' + sd] = add(sh, v3(sx * (0.28 - 0.18 * k), -(0.0 + 0.27 * k), 0));
  }
  return J;
});
ok(s.reps === 10, 'Shoulder press: 10 → 10', s);
s = run('jacks', 15.2, t => { const k = t < 0.2 ? 0 : wave(t - 0.2, 1.0); return body({ arm: { l: 8 + 165 * k, r: 8 + 165 * k }, feet: 0.1 + 0.25 * k }); });
ok(s.reps === 15, 'Jumping jacks: 15 → 15', s);
s = run('highKnees', 12.2, t => { const k = t < 0.2 ? 0 : wave(t - 0.2, 0.6); const L = Math.floor((t - 0.2) / 0.6) % 2; return body({ knee: { l: L ? 0 : k, r: L ? k : 0 } }); });
ok(s.reps === 20, 'High knees: 20 lifts → 20', s);
s = run('lunge', 20.5, t => { const k = t < 0.5 ? 0 : wave(t - 0.5, 2.5); return body({ drop: 0.4 * k, squat: 0.0001 }); });
ok(s.reps === 8, 'Lunges (hip drops): 8 → 8', s);
s = run('sideLegRaise', 20.5, t => { const k = t < 0.5 ? 0 : wave(t - 0.5, 2); const L = Math.floor((t - 0.5) / 2) % 2; return body({ abd: L ? { r: 3 + 40 * k } : { l: 3 + 40 * k } }); });
ok(s.reps === 10, 'Side leg raises: 10 → 10', s);
s = run('calfRaise', 20.5, t => body({ calf: t < 0.5 ? 0 : 0.07 * wave(t - 0.5, 2) }));
ok(s.reps === 10, 'Calf raises: 10 → 10', s);
s = run('calfRaise', 12, t => body({}));
ok(s.reps === 0 && s.partial === 0, 'Standing still → 0 calf raises', s);
s = run('plank', 12, t => pushup(165), { view: 'side' });
ok(s.hold > 11, 'Plank held 12 s → timer ~12 s', s);
s = run('plank', 12, t => pushup(165, 0.22), { view: 'side' });
ok(s.hold < 1, 'Plank with sagging hips → timer does not run', s);
s = run('plank', 8, t => body({}), { view: 'side' });
ok(s.hold < 0.1, 'Standing (not in plank) → plank timer does not run', s);
s = run('squat', 25.5, t => body({ squat: t < 0.5 ? 0 : wave(t - 0.5, 2.5) }), { nz: 6 });
ok(s.reps === 10, 'Squats with heavy landmark jitter (±6 px) → still exactly 10', s);
// every exercise in the library runs on standing / squatting / lying bodies without errors and without phantom reps
{
  let bad = [];
  for (const id of Object.keys(LIB)) {
    try {
      const a = run(id, 6, t => body({}), { nz: 2 }), b = run(id, 4, t => pushup(165), { view: 'side', nz: 2 });
      if (a.reps || b.reps) bad.push(`${id}: ${a.reps}/${b.reps} reps while still`);
      run(id, 5, t => body({ squat: wave(t, 2.5), arm: { l: 90 * wave(t, 2), r: 90 * wave(t, 2) } }));
    } catch (e) { bad.push(id + ': ' + e.message); }
  }
  ok(!bad.length, `All ${Object.keys(LIB).length} exercises: no crash, no reps while holding still` + (bad.length ? ' → ' + bad.join('; ') : ''));
}
console.log(fails ? `\n${fails} FAILED` : '\nAll gym tests passed');
process.exit(fails ? 1 : 0);
