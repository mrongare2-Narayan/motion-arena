// Run: node apps/akhada/test/detect.test.mjs — checks the Akhada rep detector with synthetic bodies made from the Ustad's own
// keyframes (animated, with camera noise, hidden hands behind the head, half reps and the person leaving the frame).
// This proves the counting logic; it does NOT replace testing in front of a real camera.
let T = 0; globalThis.performance = { now: () => T * 1000 };
globalThis.localStorage = { getItem: () => null, setItem: () => { } };
const { Player } = await import('../www/js/engine.js');
const { MOVES, CORE_IDS, frameSet } = await import('../www/js/moves.js');
await import('../www/js/library2.js');
const { solve, poseAt, cycleSecs, toLandmarks } = await import('../www/js/guru.js');
const { PhaseCounter } = await import('../www/js/detect.js');

let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; } else { fails++; console.log('  ✗ FAIL', msg); } };

// Feed an animation into a fresh player + counter. Returns the counter.
function run(mv, frames, view, secs, o = {}) {
  const p = new Player(0), det = mv.det, c = o.counter || new PhaseCounter(det);
  const fps = o.fps || 30, dt = 1 / fps;
  const stand = frames[0];
  // 1 s standing still first (baselines), like the calibration step
  const steps = Math.round(secs * fps), pre = o.pre ?? fps;
  for (let i = -pre; i < steps; i++) {
    T += dt;
    const tt = i < 0 ? 0 : i * dt;
    if (o.gap && tt >= o.gap[0] && tt < o.gap[1]) { c.update(p, dt); continue; } // person out of frame: no landmarks
    const { pose } = i < 0 ? { pose: stand } : poseAt(frames, tt, o.speed || 1, view);
    const J = solve(pose, view);
    const hide = {};
    const eq = pose.eq || {};
    // behind the body → the camera loses the hand(s)
    if (eq.back && !eq.handsVis && o.hideBehind !== false) { hide[15] = 0.2; hide[16] = 0.2; }
    if (eq.backL && o.hideBehind !== false) hide[15] = 0.2;
    if (eq.backR && o.hideBehind !== false) hide[16] = 0.2;
    if (o.mod) o.mod(J, tt);
    p.feed(toLandmarks(J, { hide, noise: o.noise ?? 0.004, rnd, scale: o.scale ?? 0.2, foot: 0.93 }));
    c.update(p, dt);
  }
  return c;
}
const reps = (c) => c.st.reps;
const perCycle = (mv) => mv.det.perCycle || (mv.det.sides && mv.det.sides.length > 1 ? 2 : 1);

const P2 = Object.keys(MOVES).filter(id => !CORE_IDS.includes(id) && MOVES[id].det && MOVES[id].mode !== 'timer');
console.log('Phase 2 camera-judged moves:', P2.join(', '));
for (const id of [...CORE_IDS, ...P2]) {
  const mv = MOVES[id]; if (mv.det.kind === 'hold' || mv.kind === 'hold') continue;
  const view = mv.view, fr = frameSet(mv, view), cyc = cycleSecs(fr);
  // 1) clean reps at demo speed
  const N = 5, c1 = run(mv, fr, view, cyc * N + 0.4);
  const want = N * perCycle(mv);
  ok(reps(c1) >= want - 1 && reps(c1) <= want, `${id}: ${N} cycles → ${reps(c1)} reps (want ${want}) partial ${c1.st.partial} fast ${c1.st.fast}`);
  // 2) slower (real people are slower than the demo)
  const c2 = run(mv, fr, view, cyc * 1.6 * 4 + 0.4, { speed: 1 / 1.6 });
  ok(reps(c2) >= 4 * perCycle(mv) - 1 && reps(c2) <= 4 * perCycle(mv), `${id}: slow 4 cycles → ${reps(c2)}`);
  // 3) half rep: go to the middle keyframe and straight back → never counted
  const mid = Math.max(1, Math.floor((fr.length / perCycle(mv)) / 2));
  // 2-keyframe moves: only go half-way to the end position
  const midPose = (fr.length === 2 || mv.det.perCycle) ? poseAt(fr, (fr[0].d || 1) * 0.5, 1, view).pose : fr[mid];
  const half = [fr[0], midPose].map(f => ({ ...f, d: 1.0 }));
  const c3 = run(mv, half, view, 2 * 3 + 0.3);
  ok(reps(c3) === 0, `${id}: half reps (start→${mid}→start ×3) counted ${reps(c3)} (must be 0), partial=${c3.st.partial}`);
  // 4) person leaves the frame in the middle of a rep → that rep is not guessed
  const c4 = run(mv, fr, view, cyc * 3 + 0.4, { gap: [cyc * 1.3, cyc * 1.3 + 2.0] });
  ok(reps(c4) <= 3 * perCycle(mv) - 1, `${id}: out of frame mid-rep → ${reps(c4)} reps (< ${3 * perCycle(mv)})`);
  // 5) way too fast (3× demo speed) → swings not counted as good reps
  const c5 = run(mv, fr, view, cyc / 3 * 4 + 0.3, { speed: 3 });
  ok(reps(c5) <= 1 * perCycle(mv), `${id}: 3× speed → ${reps(c5)} counted, ${c5.st.fast} too fast`);
  console.log(`✓ ${id.padEnd(17)} reps ${reps(c1)}/${want}  slow ${reps(c2)}  half→${reps(c3)} (partial ${c3.st.partial})  gap→${reps(c4)}  fast→${reps(c5)}`);
}

// 6) hands visible the whole time (no occlusion) must still count behind-head moves
for (const id of ['club_circle', 'gada_360', 'mudgar_alt']) {
  const mv = MOVES[id], fr = frameSet(mv, 'front'), cyc = cycleSecs(fr);
  const c = run(mv, fr, 'front', cyc * 3 + 0.3, { hideBehind: false });
  ok(reps(c) >= 3 * perCycle(mv) - 1, `${id}: hands never hidden → ${reps(c)}`);
}
// 7) gada 360 direction is reported (alternate each set)
{
  const mv = MOVES.gada_360, fr = frameSet(mv, 'front');
  const c = run(mv, fr, 'front', cycleSecs(fr) * 2 + 0.3);
  ok(c.dir === 1, `gada_360 direction = ${c.dir} (expected 1 = over the right shoulder first)`);
  const rev = [fr[0], fr[3], fr[2], fr[1]];
  const c2 = run(mv, rev, 'front', cycleSecs(rev) * 2 + 0.3);
  ok(c2.dir === -1 && reps(c2) >= 1, `gada_360 reverse direction = ${c2.dir}, reps ${reps(c2)}`);
}
// 8) plank hold: straight body holds, sagging hips are flagged and stop the timer
{
  const mv = MOVES.plank, fr = frameSet(mv, 'side');
  const c = run(mv, fr, 'side', 6, { pre: 0 });
  ok(c.st.hold > 4.5, `plank: held ${c.st.hold.toFixed(1)} s of 6`);
  const sag = run(mv, fr, 'side', 6, { pre: 0, mod: (J) => { for (const k of ['lh', 'rh', 'hm']) J[k].y += 0.35; } });
  ok(sag.st.hold < 1, `plank sagging: held ${sag.st.hold.toFixed(1)} s (must stop)`);
}
// 9) squat: shallow squat (knees barely bend) is a half rep
{
  const mv = MOVES.samtola_squat, fr = frameSet(mv, 'front');
  const shallow = [fr[0], { ...fr[1], ll: [10, -16], rl: [10, -16], tf: 0.8 }];
  const c = run(mv, shallow, 'front', cycleSecs(shallow) * 3 + 0.3);
  ok(reps(c) === 0, `squat: shallow ×3 → ${reps(c)} counted`);
}
// 10) deadlift seen from the front is refused politely (needs side view)
{
  const mv = MOVES.samtola_deadlift, fr = frameSet(mv, 'front');
  const c = run(mv, fr, 'front', cycleSecs(fr) * 3);
  ok(reps(c) === 0 && c.gateMsg, `deadlift front view → ${reps(c)} reps, says "${c.gateMsg && c.gateMsg.hi}"`);
}
// 8b) every hold move (core + library) holds when the pose is kept
for (const id of Object.keys(MOVES).filter(id => MOVES[id].det && (MOVES[id].det.kind === 'hold' || MOVES[id].kind === 'hold'))) {
  const mv = MOVES[id], fr = frameSet(mv, mv.view);
  const c = run(mv, fr, mv.view, 6, { pre: 0 });
  ok(c.st.hold > 4, `${id}: held ${c.st.hold.toFixed(1)} s of 6`);
  console.log(`✓ ${id.padEnd(17)} hold ${c.st.hold.toFixed(1)} s`);
}
// 8c) every timer move has a reason why the camera can't judge it, and a time
for (const id of Object.keys(MOVES).filter(id => MOVES[id].mode === 'timer')) {
  const mv = MOVES[id];
  ok(mv.whyTimer && (mv.secs || mv.reps), `${id}: timer move needs whyTimer + secs`);
}
// 8d) every move has the required teaching info
for (const [id, mv] of Object.entries(MOVES)) {
  const miss = ['name', 'hi', 'eq', 'sec', 'steps', 'breath', 'view', 'mus', 'easier', 'harder'].filter(k => !mv[k] || (Array.isArray(mv[k]) && !mv[k].length));
  if (!mv.offCam) ok(!miss.length && frameSet(mv, mv.view).length, `${id}: missing ${miss.join(',') || 'frames'}`);
}
// 11) low confidence → no form feedback
{
  const mv = MOVES.club_pendulum, fr = frameSet(mv, 'front');
  const c = new PhaseCounter(mv.det);
  run(mv, fr, 'front', 3, { counter: c, mod: (J) => { J.ls.x += 0; }, noise: 0.004 });
  const p = new Player(0);
  for (let i = 0; i < 60; i++) { T += 1 / 30; const J = solve(fr[0], 'front'); const hide = {}; for (const k of [11, 12, 13, 14, 15, 16, 23, 24]) hide[k] = 0.35; p.feed(toLandmarks(J, { hide })); c.update(p, 1 / 30); }
  ok(c.lowConf, 'blurry/dark camera → lowConf flag set');
}
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
