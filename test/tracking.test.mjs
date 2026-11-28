// Run: node test/tracking.test.mjs  — checks the player tracker with made-up bodies (no camera needed).
import { PlayerTracker } from '../js/tracking.js';
let T = 0; // fake clock (seconds)
globalThis.performance = { now: () => T * 1000 };
// body centred at x (0..1), size s (torso ~ s*0.2 of frame height), shirt colour, visibility tweaks
function body(x, { s = 1, shirt = [200, 30, 30], pants = [20, 20, 80], vis = 99, hipVis = 99, colors = true, y = 0.62 } = {}) {
  const u = 0.2 * s, ax = 9 / 16, a = [];
  const P = new Array(33).fill(null).map(() => [x, y - u, vis]);
  const set = (i, px, py, v = vis) => P[i] = [px, py, v];
  set(23, x - 0.3 * u * ax, y, hipVis); set(24, x + 0.3 * u * ax, y, hipVis);
  set(11, x - 0.42 * u * ax, y - u); set(12, x + 0.42 * u * ax, y - u); set(0, x, y - 1.4 * u);
  set(13, x - 0.5 * u * ax, y - 0.45 * u); set(14, x + 0.5 * u * ax, y - 0.45 * u);
  set(15, x - 0.55 * u * ax, y); set(16, x + 0.55 * u * ax, y);
  set(25, x - 0.3 * u * ax, y + 0.9 * u, hipVis); set(26, x + 0.3 * u * ax, y + 0.9 * u, hipVis);
  set(27, x - 0.3 * u * ax, y + 1.8 * u, hipVis); set(28, x + 0.3 * u * ax, y + 1.8 * u, hipVis);
  for (const [px, py, v] of P) a.push(Math.round(px * 1000), Math.round(py * 1000), v);
  if (colors) a.push(...shirt, ...pants, 1);
  return a;
}
const A = { shirt: [210, 40, 40], pants: [30, 30, 90] };   // player: red shirt, blue jeans
const B = { shirt: [240, 240, 235], pants: [60, 50, 40] }; // bystander: white kurta, brown pants
const C = { shirt: [40, 160, 60], pants: [30, 30, 30] };   // 2nd player: green shirt
let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const run = (tr, secs, fn) => { let last; for (let i = 0; i < secs * 60; i++) { T += 1 / 60; last = tr.update(fn(i / 60)); } return last; };
const who = (out) => Object.fromEntries(out.map(o => [o.slot, o.a]));

// 1. one person + a duplicate skeleton of the same person → one player
{ const tr = new PlayerTracker(2); const out = run(tr, 1, () => [body(0.5, A), body(0.505, { ...A, vis: 80 })]); ok(out.length === 1 && tr.dbg.dup === 1, '1 person with a duplicate skeleton = 1 player'); }
// 2. half a person at the edge (no hips, shoulders weak) → ignored, not a player, no crash
{ const tr = new PlayerTracker(2); const out = run(tr, 1, () => [body(0.5, A), body(0.99, { ...B, vis: 30, hipVis: 5 })]); ok(out.length === 1, 'half-visible person at the edge is ignored'); }
// 3. nobody → no output, no crash
{ const tr = new PlayerTracker(2); const out = run(tr, 1, () => []); ok(out.length === 0, 'nobody in view: no players, no crash'); }
// 4. 1P locked: bystander walks in, walks right in front of the player, player hidden 1 s, bystander stays
{
  const tr = new PlayerTracker(2);
  run(tr, 2, () => [body(0.5, A)]);
  ok(tr.lock(1), 'lock 1 player');
  const pid = tr.slots[0].id;
  let stolen = false;
  run(tr, 2, (t) => { const r = [body(0.5, A), body(0.95 - t * 0.2, B)]; return r; }); // walks in
  run(tr, 1, (t) => [body(0.52, { ...B, s: 1.15 })]).forEach(o => { if (o.slot === 0) stolen = true; }); // stands in front, player hidden
  ok(!stolen, 'bystander standing in front is NOT taken as the player');
  const back = run(tr, 1, () => [body(0.5, A), body(0.75, B)]);
  ok(back.length === 1 && back[0].a[0] === body(0.5, A)[0] && tr.slots[0].id === pid, 'player re-found when visible again (same id), bystander still ignored');
  // player leaves for 4 s, only the bystander is in view
  let took = false; run(tr, 4, () => [body(0.5, B)]).forEach(o => took = true);
  ok(!took, 'player away 4 s: bystander alone still not taken');
  const ret = run(tr, 0.5, () => [body(0.3, A), body(0.6, B)]);
  ok(ret.length === 1 && ret[0].slot === 0 && Math.abs(ret[0].a[0] - body(0.3, A)[0]) < 2, 'player comes back at a different spot: re-acquired');
}
// 5. 2P: players swap places (walk past each other) → keep their own slots
{
  const tr = new PlayerTracker(2);
  run(tr, 2, () => [body(0.3, A), body(0.7, C)]);
  ok(tr.lock(2), 'lock 2 players'); const [i0, i1] = tr.slots.map(s => s.id);
  let bad = 0;
  run(tr, 3, (t) => { const k = t / 3; return [body(0.3 + 0.4 * k, A), body(0.7 - 0.4 * k, C)]; }).forEach(() => { });
  const out = run(tr, 0.2, () => [body(0.7, A), body(0.3, C)]);
  const w = who(out);
  ok(w[0] && w[1] && w[0].at(-7) === A.shirt[0] && w[1].at(-7) === C.shirt[0] && tr.slots[0].id === i0 && tr.slots[1].id === i1, 'two players cross over: each keeps their own slot');
  // 3rd person walks in during 2P game
  const o3 = run(tr, 1, () => [body(0.7, A), body(0.3, C), body(0.5, B)]);
  ok(o3.length === 2 && !o3.some(o => o.a.at(-7) === B.shirt[0]), '3rd person in a 2P game is ignored');
}
// 6. old phone page (no colours): bystander walking in while the player is there is still ignored
{
  const tr = new PlayerTracker(2);
  run(tr, 2, () => [body(0.5, { colors: false })]); tr.lock(1);
  const out = run(tr, 2, (t) => [body(0.5, { colors: false }), body(0.9 - t * 0.15, { colors: false })]);
  ok(out.length === 1 && Math.abs(out[0].a[0] - 500) < 3, 'no colour info: bystander next to the player ignored');
}
// 7. free mode (menus): 2 people → 2 slots, left person = P1
{ const tr = new PlayerTracker(2); const out = run(tr, 0.5, () => [body(0.7, C), body(0.3, A)]); const w = who(out); ok(w[0] && w[0].at(-7) === A.shirt[0], 'menu: left person is Player 1'); }
console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
