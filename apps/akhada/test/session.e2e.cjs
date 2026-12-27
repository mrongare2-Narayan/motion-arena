// Runs real workouts in a browser with a synthetic body (made from the Ustad's own keyframes) and a fast clock.
//   node apps/akhada/build.mjs /tmp/akhada && node apps/akhada/test/session.e2e.cjs /tmp/akhada [screenshot folder] [one part]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), shots = process.argv[3];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
let fails = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗ FAIL', m); if (!c) fails++; };
const PARTS = process.argv[4] ? [process.argv[4]] : ['baithak', 'gada_360', 'timer', 'stop', 'english'];
const MOVE_PARTS = ['baithak', 'gada_360'];
async function part(b, url, name) {
  const only = (id) => name === id;
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (!shots) await p.addInitScript(() => localStorage.setItem('akhada_settings', '{"quality":"low"}')); // plain graphics: much faster without a GPU
  if (!shots && MOVE_PARTS.includes(name)) await p.route('**/body3d.bin', r => r.fulfill({ status: 200, body: 'x' })); // the camera parts run without the 3D body (checks the 2D fallback, and is fast without a GPU); the others use it
  await p.addInitScript((l) => { if (!localStorage.getItem('akhada_app')) localStorage.setItem('akhada_app', JSON.stringify({ lang: l })); }, name === 'english' ? 'en' : 'hi');
  await p.clock.install(); await p.goto(url); await p.clock.runFor(200);
  await p.click('[data-ok18]');
  // body(): what the camera would see – the person copies whatever move is on, standing still in menus and rests
  await p.evaluate(async () => {
    const { solve, poseAt, toLandmarks } = await import('./js/guru.js'), { frameSet } = await import('./js/moves.js');
    window.__body = { on: true }; let t = 0;
    setInterval(() => {
      const r = __ak._test.run; if (!r || !__body.on) return; t += 1 / 30;
      const id = __body.mv, mv = id && __ak.MOVES[id]; if (!mv) return;
      const fr = frameSet(mv, mv.view), pose = __body.move ? poseAt(fr, t, 0.8, mv.view).pose : fr[0]; if (!__body.move) t = 0;
      __ak._test.poses([toLandmarks(solve(pose, mv.view), { noise: 0.002, rnd: Math.random, scale: 0.19, foot: 0.9 })]);
    }, 33);
  });
  const shot = async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.screenshot({ path: path.join(shots, n + '.png') }); } };
  const st = () => p.evaluate(() => __ak._test.run && __ak._test.run.state);
  const tap = (x, y) => p.mouse.click(x, y);

  // 1) one camera-counted move, start to finish
  for (const id of ['baithak', 'gada_360'].filter(only)) {
    const before = await p.evaluate(() => __ak.AK.sessions.length);
    await p.evaluate(async (id) => {
      const { startWorkout } = await import('./js/train.js'), { buildSingle } = await import('./js/plan.js');
      const plan = buildSingle(id); plan.items = plan.items.filter(x => !x.warm); // skip the warm-up here
      startWorkout({ plan, camera: false, onExit() { } }); // camera:false = do not open a real camera …
      const r = __ak._test.run; r.camera = true; r.game = null; __ak._test.fakeCamera(); // … the synthetic body replaces it
      __body.mv = id; __body.move = false;
    }, id);
    await p.clock.runFor(2600); ok(await st() === 'play', `${id}: starts once the body is seen`);
    if (id === 'gada_360') { await shot('space'); await tap(640, 650); }
    for (let i = 0, snap = 0; i < 160 && await st() === 'play'; i++) {
      await p.evaluate(() => { __body.move = !document.hidden && true; });
      await p.clock.runFor(1500);
      if (i === 0) { await shot(id + '-pick'); await p.evaluate(() => { __body.move = false; }); await tap(440, 660); await p.clock.runFor(1500); await shot(id + '-calib'); await p.clock.runFor(1500); }
      if (i === 2) await shot(id + '-demo'); if (i === 9) await shot(id + '-follow');
      if (i === 22) await shot(id + '-play');
    }
    ok(await st() === 'over', `${id}: finishes`); await p.clock.runFor(1500); await shot(id + '-over');
    await tap(640, 610); await p.clock.runFor(300);
    const s = await p.evaluate(() => __ak.AK.sessions.at(-1)), n = await p.evaluate(() => __ak.AK.sessions.length);
    ok(n === before + 1 && s.moves[id].sets.length === 2 && s.moves[id].sets.every(q => q.reps >= q.target), `${id}: saved ${JSON.stringify(s.moves[id].sets.map(q => [q.reps, q.target, +q.form.toFixed(2)]))}`);
    ok(await st() == null, `${id}: back in the menus`);
  }
  // 2) timer mode without a camera, a full programme, no body at all (times shortened)
  await p.evaluate(() => { __body.on = false; });
  if (only('timer')) {
  await p.click('[data-prog=desi]'); await p.click('[data-start=desi]'); await p.click('[data-go="0"]');
  await p.clock.runFor(3000); ok(await st() === 'play', 'timer mode starts without a camera'); await shot('timer');
  await p.evaluate(() => __back()); await p.clock.runFor(200); ok(await st() === 'pause', 'Back pauses'); await shot('pause');
  await tap(290, 380); await p.clock.runFor(200); ok(await st() === 'play', 'resume');
  await p.evaluate(() => __ak._test.run.plan.items.forEach(x => { x.target = 2; x.rest = Math.min(x.rest, 1); }));
  for (let i = 0; i < 200 && await st() === 'play'; i++) await p.clock.runFor(2000);
  ok(await st() === 'over', 'timer programme finishes'); await p.clock.runFor(1500); await tap(640, 610); await p.clock.runFor(200);
  ok(await p.evaluate(() => __ak.screen) === 'prog', 'progress screen opens'); await p.setViewportSize({ width: 393, height: 852 }); await p.evaluate(() => document.querySelector('[data-tab=prog]').click()); await shot('progress');
  }
  // 3) STOP with pain → those moves are gone next time
  if (only('stop')) {
  await p.click('[data-prog=desi]'); await p.click('[data-start=desi]'); await p.click('[data-go="0"]'); await p.clock.runFor(4000);
  await tap(1140, 55); await p.clock.runFor(300); await shot('stop'); await tap(340, 440); await p.clock.runFor(1500);
  ok(await p.evaluate(() => __ak.AK.pain.length) === 1, 'pain is saved'); await tap(640, 610); await p.clock.runFor(200);
  await p.evaluate(() => document.querySelector('[data-tab=home]').click()); ok(/मूव हटे हुए हैं/.test(await p.textContent('#app')), 'home says which moves are removed');
  }
  // 4) English: no Hindi on any screen, on the workout canvas or in the voice; the choice survives a reload
  if (only('english')) {
    const HI = /[\u0900-\u097F]/, left = async (where) => { const t = await p.evaluate(() => { document.querySelectorAll('[data-lang]').forEach(b => { b.textContent = ''; }); return document.body.innerText + [...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label')).join(' '); }); ok(!HI.test(t), `English: ${where} ${(t.match(/.*[\u0900-\u097F].*/) || [''])[0]}`); };
    await p.evaluate(() => { window.__txt = new Set(); for (const f of ['fillText', 'strokeText']) { const o = CanvasRenderingContext2D.prototype[f]; CanvasRenderingContext2D.prototype[f] = function (s, ...a) { __txt.add(String(s)); return o.call(this, s, ...a); }; } });
    await left('home'); for (const t of ['prog', 'set', 'lib']) { await p.click(`[data-tab=${t}]`); await left(t); await shot('en-' + t); }
    for (const s of ['desi', 'uttar', 'clubs', 'gada', 'mudgar', 'samtola', 'dakshin', 'modern', 'recovery']) { await p.click(`[data-sec=${s}]`); await left('library ' + s); const ids = await p.$$eval('[data-move]', e => e.map(x => x.dataset.move)); for (const id of ids) { await p.click(`[data-move="${id}"]`); await left(id); if (id === 'mudgar_single') await shot('en-move'); await p.click('[data-back]'); } }
    await p.click('[data-tab=home]'); await p.click('[data-prog=gada]'); await left('programme'); await p.click('[data-start=gada]'); await left('start sheet'); await p.click('[data-go="0"]'); await p.clock.runFor(1500);
    for (let i = 0; i < 9; i++) { await p.evaluate(() => __ak._test.run.game.key('ok')); await p.clock.runFor(700); } await shot('en-workout');
    await p.evaluate(() => __back()); await p.clock.runFor(200); await p.evaluate(() => __back()); await p.evaluate(() => __ak._test.run.game.finish()); await p.clock.runFor(1500);
    const c = await p.evaluate(() => [...__txt]); ok(c.length > 20 && !c.some(x => HI.test(x)), `English: workout (${c.length} lines) ${c.filter(x => HI.test(x)).slice(0, 3).join(' | ')}`);
    await tap(640, 610); await p.clock.runFor(300); await left('progress after a workout'); await p.click('[data-tab=set]'); await p.click('[data-lang=hi]'); await p.waitForFunction(() => window.__ak && __ak.screen === 'set' && document.documentElement.lang === 'hi'); ok(HI.test(await p.textContent('#app')), 'back to Hindi, still on the settings page');
  }
  ok(!errs.length, name + ': no page errors ' + errs.slice(0, 3).join(' | '));
  await c.close();
}
(async () => {
  await new Promise(r => srv.listen(0, r));
  const b = await chromium.launch(); // the parts do not depend on each other
  const res = await Promise.allSettled(PARTS.map(n => part(b, `http://localhost:${srv.address().port}/`, n)));
  res.forEach((x, i) => { if (x.status === 'rejected') ok(false, PARTS[i] + ': ' + x.reason.message.split('\n')[0]); });
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
