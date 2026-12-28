// Run: node apps/akhada/test/motion3.test.mjs — every move has a 3D motion that a real body can do: hands and feet reach, nothing goes through the floor, no jumps.
import { readFileSync } from 'node:fs';
globalThis.localStorage = { getItem: () => null, setItem: () => { } };
await import('../www/js/plan.js'); const { MOVES } = await import('../www/js/moves.js'), { MOTION, keyAt, cycle3 } = await import('../www/js/motion3.js'), R = await import('../www/js/rig.js');
const f = readFileSync(new URL('../www/img/body3d.bin', import.meta.url)), rig = R.makeRig(JSON.parse(f.subarray(4, 4 + f.readUInt32LE(0)).toString()));
let fails = 0, worst = 0; const ok = (c, m) => { if (!c) { fails++; console.log('✗ FAIL', m); } }, dist = (a, b) => R.len(R.sub(a, b));
for (const id of Object.keys(MOVES)) {
  ok(MOTION[id], id + ' has no 3D motion'); if (!MOTION[id]) continue; const T = cycle3(id), n = MOVES[id].steps.length; let last = null, miss = 0, low = 9, jump = 0;
  for (let i = 0; i <= T * 30; i++) {
    const q = keyAt(id, i / 30); if (q.K.W !== q.K.W2) { last = null; continue; } const S = R.solve3(rig, q.K);
    ok(q.step >= 0 && q.step < n, `${id} step ${q.step}`); miss = Math.max(miss, S.miss); for (const p of [S.J.lk, S.J.rk, S.J.le, S.J.re, S.J.lw, S.J.rw, S.J.hm, S.J.head]) low = Math.min(low, p[1]);
    for (const m of Object.values(S.M)) for (const x of [...m.R, ...m.p]) if (!Number.isFinite(x)) { ok(false, id + ' NaN'); break; }
    if (last) for (const k of ['le', 're', 'lw', 'rw', 'lk', 'rk', 'head']) jump = Math.max(jump, dist(S.J[k], last.J[k])); last = S;
  }
  worst = Math.max(worst, miss); ok(miss < 0.05, `${id}: hand or foot cannot reach, ${miss.toFixed(2)}`); ok(low > 0.03, `${id}: below the floor ${low.toFixed(2)}`); ok(jump < 0.42, `${id}: jumps ${jump.toFixed(2)}`);
}
console.log(fails ? `${fails} failed` : `✓ ${Object.keys(MOVES).length} motions fine, worst reach error ${worst.toFixed(3)}`); process.exit(fails ? 1 : 0);
