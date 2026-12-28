// Turns the 3D man with real touch events on a phone-sized screen, on every screen that shows him, and checks names and the user's own lines.
//   node apps/akhada/build.mjs /tmp/akhada && node apps/akhada/test/touch.e2e.cjs /tmp/akhada [screenshot folder]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), shots = process.argv[3], TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0].replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); });
let fails = 0; const ok = (c, m) => { console.log(c ? '✓' : '✗ FAIL', m); if (!c) fails++; };
(async () => {
  await new Promise(r => srv.listen(0, r)); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true, locale: 'hi-IN' }), p = await c.newPage(), t = await c.newCDPSession(p), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction('window.__ak && __ak.ready3d()', null, { timeout: 15000 });
  const shot = async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await p.waitForTimeout(500); await p.screenshot({ path: path.join(shots, n + '.png') }); } };
  const touch = (type, pts) => t.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const swipe = async (x, y, dx, dy) => { await touch('touchStart', [[x, y]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[x + dx * i / 8, y + dy * i / 8]]); await touch('touchEnd', []); await p.waitForTimeout(150); };
  const turn = () => p.evaluate(() => { const a = __ak.anims.find(q => q.turn); return { yaw: a.turn.yaw, pitch: a.turn.pitch, zoom: a.turn.zoom || 1 }; });
  const spinTest = async (where, sel = 'canvas[data-spin]') => {
    await p.locator(sel).first().scrollIntoViewIfNeeded(); const q = await p.locator(sel).first().boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2;
    await swipe(x, y, 12, 0); // stops the first round by itself
    const a = (await turn()).yaw; for (let i = 0; i < 4; i++) await swipe(x + 75, y, -150, 6); const d = Math.abs((await turn()).yaw - a); ok(d >= 300, `${where}: four swipes turn him ${Math.round(d)}°`);
  };
  // names on the first screen
  await spinTest('first screen'); await p.fill('#nm', '  मोहित '); await shot('t-gate'); await p.tap('[data-ok18]');
  ok(await p.evaluate(() => __ak.AK.name) === 'मोहित', 'name from the first screen is saved'); await shot('t-home'); await spinTest('home');
  await p.tap('[data-prog=desi]'); await spinTest('programme'); await shot('t-program');
  await p.evaluate(() => __back()); await p.tap('[data-tab=lib]'); await p.tap('[data-move=baithak]'); await spinTest('move'); await shot('t-move');
  const v = await turn(); await p.tap('[data-turn="45"]'); await p.waitForTimeout(1500); ok(Math.abs((await turn()).yaw - v.yaw - 45) < 1, 'the arrow turns him 45°');
  await p.tap('.stage canvas'); await p.waitForTimeout(200); ok(await p.evaluate(() => __ak.screen) === 'big', 'a tap opens the big view'); await spinTest('big view');
  const w = await turn(); await swipe(206, 400, 0, 120); ok((await turn()).pitch > w.pitch + 20, 'up / down tilts him');
  await touch('touchStart', [[170, 400], [240, 400]]); for (let i = 1; i < 6; i++) await touch('touchMove', [[170 - i * 12, 400], [240 + i * 12, 400]]); await touch('touchEnd', []); ok((await turn()).zoom > 1.8, 'two fingers zoom'); await shot('t-big');
  // a second person, then a workout: a swipe turns the coach there too and presses nothing
  await p.evaluate(() => { __back(); __back(); }); await p.tap('[data-tab=home]'); await p.tap('[data-newname]'); await p.fill('#nm', 'प्रीति'); await p.tap('[data-savename]');
  ok(await p.evaluate(() => __ak.AK.name + __ak.AK.names.length) === 'प्रीति2', 'a second name'); await p.tap('[data-tab=set]'); await p.fill('#ln', 'भाई, तेरे को माँ की कसम'); await p.tap('[data-addline]'); ok(await p.locator('.line').count() === 1, 'own line added'); await shot('t-set');
  await p.tap('[data-tab=lib]'); await p.tap('[data-move=baithak]'); await p.tap('[data-startmv]'); await shot('t-start'); await p.tap('.sheet [data-who="0"]'); await p.waitForTimeout(100); ok(await p.evaluate(() => __ak.AK.name === 'मोहित' && !!document.querySelector('.sheet')), 'the person can be changed before the start');
  await p.setViewportSize({ width: 860, height: 412 }); await p.evaluate(() => document.querySelector('[data-go="0"]').click()); await p.waitForTimeout(1200);
  const lines = await p.evaluate(async () => {
    const { Voice, SetCoach } = await import('./js/ustad.js'), v = new Voice(), out = []; __ak.AK.mute = true; v.onLine = (x) => out.push(x);
    for (let k = 0; k < 4; k++) { const s = new SetCoach(v, 10); for (let i = 1; i <= 10; i++) { for (let n = 0; n < 90; n++) { v.tick(1 / 30); s.tick(1 / 30, i - 1, true); } s.onRep({ q: 'good' }, i); } } return out;
  });
  ok(lines.some(x => /मोहित, आखिरी है/.test(x)), 'the coach uses the name: ' + lines.find(x => /मोहित/.test(x))); ok(lines.some(x => /माँ की कसम/.test(x)), 'the coach says the own line: ' + lines.find(x => /कसम/.test(x)));
  const game = () => p.evaluate(() => { const r = __ak._test.run; return r && r.game && r.game.view; });
  await p.waitForTimeout(300);
  const g0 = await game(); await swipe(300, 230, -200, 0); const g1 = await game(); ok(g1.yaw - g0.yaw > 90, `workout: a swipe turns the coach ${Math.round(g1.yaw - g0.yaw)}° (${g0.phase})`); ok(g1.phase === g0.phase, 'and presses no button'); await shot('t-workout');
  const press = async (x, y) => { const q = await p.locator('#cv').boundingBox(); await p.touchscreen.tap(q.x + x / 1280 * q.width, q.y + y / 720 * q.height); };
  const g2 = await game(); await press(253, 130); await p.waitForTimeout(1500); ok(Math.abs((await game()).yaw - g2.yaw - 45) < 1, 'workout: the arrow turns him 45°'); await press(158, 130); await p.waitForTimeout(1500); const g3 = await game(); ok(g3.yaw - g2.yaw > 60, 'workout: 360° keeps him turning');
  ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | ')); await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('✗ FAIL', e.message.slice(0, 400)); process.exit(1); });
