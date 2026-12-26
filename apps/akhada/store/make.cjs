// Store pictures and guide photos, taken from the real app (built folder) with a synthetic body and sample history.
//   node apps/akhada/build.mjs /tmp/akhada && node apps/akhada/store/make.cjs /tmp/akhada <out folder>
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [root, out] = process.argv.slice(2).map(x => path.resolve(x)), img = path.join(__dirname, '../www/img');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
const seed = () => {
  const day = 86400000, S = (n, f) => ({ reps: n, target: n, form: f, good: n }), M = [['full', 'पूरा शरीर', ['baithak', 'dand', 'plank']], ['core', 'पेट और कमर', ['plank']], ['gada', 'गदा', ['gada_pendulum', 'gada_360', 'baithak']], ['desi', 'दंड-बैठक', ['baithak', 'dand']]];
  const sessions = [13, 12, 10, 9, 7, 6, 5, 3, 2, 1].map((n, i) => { const [d, name, mv] = M[i % 4], t = new Date(Date.now() - n * day); return { d: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`, t: +t, day: d, name, mins: 14 + i % 5, lv: 2, moves: Object.fromEntries(mv.map(k => [k, { sets: [S(10, 0.8 + i * 0.015), S(10, 0.8 + i * 0.015), S(10, 0.78 + i * 0.015)] }])) }; });
  localStorage.setItem('akhada_app', JSON.stringify({ ok18: true, level: 2, sessions, lvlAsk: 9 }));
};
(async () => {
  fs.mkdirSync(out, { recursive: true }); await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch();
  const open = async (o) => { const c = await b.newContext(o), p = await c.newPage(); await p.addInitScript(seed); await p.goto(url); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(900); return p; };
  const portrait = async () => {
    const p = await open({ viewport: { width: 405, height: 720 }, deviceScaleFactor: 8 / 3 }), shot = async (n) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(out, n + '.png') }); };
    await shot('phone-1-home'); await p.screenshot({ path: path.join(img, 'g-home.jpg'), quality: 80, scale: 'device', type: 'jpeg' });
    await p.click('[data-prog=gada]'); await shot('phone-4-gada'); await p.click('[data-back]');
    await p.click('[data-tab=lib]'); await shot('phone-5-library'); await p.click('[data-tab=prog]'); await shot('phone-6-progress');
  };
  const land = async (id, name, tap, runs) => {
    const p = await open({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    await p.evaluate(async (id) => {
      const { solve, poseAt, toLandmarks } = await import('./js/guru.js'), { frameSet } = await import('./js/moves.js'), { startWorkout } = await import('./js/train.js'), { buildSingle } = await import('./js/plan.js');
      const plan = buildSingle(id); plan.items = plan.items.filter(x => !x.warm); startWorkout({ plan, camera: false, onExit() { } });
      const r = __ak._test.run, mv = __ak.MOVES[id], fr = frameSet(mv, mv.view), t0 = performance.now(); r.camera = true; r.game = null; __ak._test.fakeCamera();
      setInterval(() => { const g = r.game, t = window.__go ? (performance.now() - window.__go) / 1000 : 0; __ak._test.poses([toLandmarks(solve(t ? poseAt(fr, t, 0.9, mv.view).pose : fr[0], mv.view), { noise: 0.001, rnd: Math.random, scale: 0.21, foot: 0.93 })]); }, 40);
    }, id);
    await p.waitForFunction(() => __ak._test.run.state === 'play'); await p.evaluate(() => { __ak._test.run.camera = false; }); const key = () => p.evaluate(() => __ak._test.run.game.key('ok'));
    if (tap) await key(); await key(); await key(); // space check, pick up, stand in view → demo
    await p.waitForTimeout(1900); if (tap) await p.screenshot({ path: path.join(out, `phone-3-demo.png`) });
    await key(); await key(); await key(); await p.evaluate(() => { window.__go = performance.now(); }); // demo, follow, countdown → counting
    await p.waitForFunction((n) => +(__ak._test.run.game.reps()) >= n, runs, { timeout: 60000 }); await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(out, name + '.png') }); if (id === 'gada_360') await p.screenshot({ path: path.join(img, 'g-play.jpg'), quality: 80, type: 'jpeg', scale: 'css' });
  };
  const art = async () => {
    const p = await open({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 });
    await p.evaluate(async () => {
      const { solve, poseAt, drawGuru } = await import('./js/guru.js'), { frameSet, MOVES } = await import('./js/moves.js');
      document.body.innerHTML = '<div style="position:fixed;inset:0;background:linear-gradient(#4a1a0d,#a2472a 78%,#7d3018 78.2%)"><canvas id="a" width="1024" height="500" style="position:absolute"></canvas><div style="position:absolute;left:64px;top:118px"><div style="font:800 118px/1 \'Baloo 2\'">अखाड़ा</div><div style="font:700 40px/1.35 \'Baloo 2\';margin-top:14px">उस्ताद सिखाए, कैमरा गिने</div><div style="font:600 29px/1.4 \'Baloo 2\';color:#ffcf99">दंड, बैठक, गदा, मुगदर</div></div></div>';
      const g = document.getElementById('a').getContext('2d'), G = (id, t, x, s, y = 438) => drawGuru(g, solve(poseAt(frameSet(MOVES[id], 'front'), t, 1, 'front').pose, 'front'), x, y, s, { equip: MOVES[id].eq });
      G('gada_360', 0.1, 800, 92);
    });
    await p.screenshot({ path: path.join(out, 'feature-graphic-1024x500.png') });
  };
  await Promise.all([portrait(), land('gada_360', 'phone-2-gada-count', true, 2), land('baithak', 'phone-7-baithak-count', false, 4), art()]);
  fs.copyFileSync(path.join(img, 'icon-512.png'), path.join(out, 'app-icon-512.png')); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
