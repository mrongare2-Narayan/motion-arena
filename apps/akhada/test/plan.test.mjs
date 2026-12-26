// Run: node apps/akhada/test/plan.test.mjs — programmes, levels, pain rules and progress.
const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
const { MOVES } = await import('../www/js/moves.js');
const P = await import('../www/js/plan.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('✗ FAIL', m); } };
for (const p of P.PROGRAMS) for (let lv = p.min || 1; lv <= 4; lv++) {
  for (const id of p.moves[lv - 1]) { ok(MOVES[id], `${p.id}: unknown move ${id}`); ok(MOVES[id].lvl <= lv, `${p.id} L${lv}: ${id} needs level ${MOVES[id].lvl}`); ok(['none', p.eq].includes(MOVES[id].eq), `${p.id}: ${id} needs other equipment`); }
  const plan = P.buildProgram(p.id, { level: lv }), m = P.planSecs(plan) / 60; ok(m > 5 && m < 45, `${p.id} L${lv}: ${m.toFixed(0)} min`);
  ok(P.buildProgram(p.id, { level: lv, camera: false }).items.every(x => x.mv.offCam && x.target > 0), `${p.id} L${lv}: timer version`);
}
ok(P.PROGRAMS.every(p => MOVES[p.face]), 'programme pictures exist');
ok(Object.values(MOVES).every(m => m.verified !== false), 'no unverified move in the public app');
ok(!/किलो|\bkg\b|जिम|सुबह/.test(JSON.stringify(MOVES)), "no trace of one person's weights or routine");
ok(P.suggested().eq === 'none', 'first suggestion needs no equipment');
// the suggestion moves on after a finished workout, and equipment programmes join once used
const set = (reps, form) => ({ reps, target: 10, form }), save = (day, o = {}) => P.saveSession({ day, name: day, secs: 600, lv: 1, moves: { baithak: { sets: [set(10, 0.95), set(10, 0.9)] } }, ...o });
const first = P.suggested().id; save(first); ok(P.suggested().id !== first, 'suggestion rotates');
save('gada'); const seen = new Set(); for (let i = 0; i < 7; i++) { const s = P.suggested().id; seen.add(s); save(s); } ok(seen.has('gada') && !seen.has('samtola'), 'used equipment joins the rotation');
ok(P.AK.prog.baithak.adj === 5, 'clean sets add reps, capped at +5');
ok(P.canLevelUp(), 'level-up offered after clean sessions'); P.setLevel(2); ok(P.level() === 2 && !P.canLevelUp(), 'not offered again at once');
P.logPain('knee'); const plan = P.buildProgram('desi'); ok(plan.skipped.includes('baithak') && !plan.items.some(x => x.mv.id === 'baithak') && plan.easy, 'knee pain removes baithak'); P.clearPain(); ok(!P.recentPain().length, 'pain can be cleared');
for (const w of ['shoulder', 'elbow', 'back', 'knee', 'wrist']) { P.logPain(w); for (const p of P.PROGRAMS) P.buildProgram(p.id); P.clearPain(); }
ok(P.streak() === 1, 'streak counts days, not sessions');
console.log(fails ? `${fails} failed` : 'plan tests passed'); process.exit(fails ? 1 : 0);
