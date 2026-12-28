// Checks the debug APK on a running emulator or phone (needs adb and Node 22+):
//   node apps/akhada/test/device.mjs app-debug.apk <screenshot folder>
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const [apk, dir] = process.argv.slice(2), PKG = 'com.akhadafit.app'; mkdirSync(dir, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { maxBuffer: 1 << 28, timeout: 60000 }), sh = (c) => adb('shell', c).toString().trim();
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let diag = '', fails = 0; const lines = [], say = (...a) => { lines.push(a.join(' ')); console.log(...a); }, ok = (c, m) => { say(c ? '✓' : '✗ FAIL', m); if (!c) { fails++; try { say('  focus:', sh('dumpsys window | grep mCurrentFocus'), '• page:', diag); } catch (e) { } } };
const shot = (n) => writeFileSync(`${dir}/${n}.png`, adb('exec-out', 'screencap', '-p'));
let ws, n = 0; const wait = new Map();
async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const pid = sh(`pidof ${PKG}`); adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      const page = (await (await fetch('http://localhost:9333/json')).json()).find(p => p.type === 'page');
      ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
      ws.onmessage = (e) => { const d = JSON.parse(e.data); if (wait.has(d.id)) { wait.get(d.id)(d.result); wait.delete(d.id); } }; return;
    } catch (e) { await sleep(1500); }
  }
  throw new Error('page did not open');
}
const js = (expression) => new Promise((r, j) => { const id = ++n, t = setTimeout(() => j(new Error('no answer: ' + expression)), 20000); wait.set(id, (x) => { clearTimeout(t); r(x.exceptionDetails ? 'ERR ' + JSON.stringify(x.exceptionDetails).slice(0, 300) : x.result.value); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true, userGesture: true } })); });
const until = async (expr, ms, m) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await js(expr).catch(() => null); if (v === true) break; await sleep(700); }
  if (v !== true) diag = await js(`location.pathname + ' ' + (window.__ak ? __ak.screen + ' sessions=' + __ak.AK.sessions.length + ' run=' + ${state} : 'no app')`).catch(e => e.message);
  ok(v === true, `${m} (${((Date.now() - t) / 1000).toFixed(0)} s)`); return v === true; };
const click = (s) => js(`document.querySelector(${JSON.stringify(s)}).click()`), state = `(__ak._test.run||{}).state`;
const landscape = () => { const m = /cur=(\d+)x(\d+)/.exec(sh('dumpsys window displays')); return +m[1] > +m[2]; };

try {
  adb('install', '-r', '-g', apk); adb('logcat', '-c');
  sh('settings put secure immersive_mode_confirmations confirmed'); // Android's own one-time "Viewing full screen" box takes the Back key until it is closed
  ok(!/android.permission.INTERNET/.test(sh(`dumpsys package ${PKG}`)), 'no internet permission');
  // a freshly booted emulator is still busy: its home screen can hang and then jump in front of the app. Wait until it is idle.
  sh('input keyevent 3'); for (let i = 0; i < 20; i++) { const load = parseFloat(sh('cat /proc/loadavg')); if (load < 3 && !/Not Responding/.test(sh('dumpsys window | grep mCurrentFocus'))) break; if (/Not Responding/.test(sh('dumpsys window | grep mCurrentFocus'))) sh('am force-stop com.google.android.apps.nexuslauncher'); await sleep(3000); }
  say('  load before start:', sh('cat /proc/loadavg'));
  sh(`am start -W -n ${PKG}/.MainActivity`); await connect();
  if (/^try-/.test(process.argv[4])) { // looking for the cause of a graphics hang: the same walk with one thing changed
    const src = process.argv[4] === 'try-no3d' ? `const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : o.call(this, t, ...a); };`
      : `const o = WebGLRenderingContext.prototype.shaderSource; WebGLRenderingContext.prototype.shaderSource = function (s, t) { const n = t.replace(/float ql=[^]*?ballooning/, 'vec3 q=lin, n=aN;//'); if (n !== t) window.__swapped = 1; return o.call(this, s, n); };`;
    ws.send(JSON.stringify({ id: ++n, method: 'Page.enable' })); ws.send(JSON.stringify({ id: ++n, method: 'Page.addScriptToEvaluateOnNewDocument', params: { source: src } })); await sleep(500); await js('location.reload()'); await sleep(4000); say('  changed:', process.argv[4], await js('window.__swapped'));
  }
  if (process.argv[4] === 'old') { // a phone whose WebView was never updated must get a clear message, not an empty screen
    await until(`/WebView/.test(document.getElementById('app').textContent)`, 40000, 'very old WebView: asks to update'); shot('old'); throw null;
  }
  await until('!!window.__ak', 40000, 'app opens'); await sleep(1500); shot('1-gate');
  say('  WebView', await js('navigator.userAgent.match(/Chrome.[0-9.]+/)[0]'), '• Hindi voice:', await js('AkhadaNative.canSpeak()'));
  ok(await js(`document.documentElement.lang`) === 'en', 'starts in the phone language (English)'); say('  English voice:', await js('AkhadaNative.canSpeak()'));
  await click('[data-lang=hi]'); await sleep(2500); await until(`!!window.__ak && document.documentElement.lang === 'hi'`, 15000, 'switches to Hindi'); say('  Hindi voice:', await js('AkhadaNative.canSpeak()')); shot('1-gate-hi');
  await click('[data-ok18]'); await sleep(1500); await until('__ak.ready3d()', 30000, '3D body loads'); await sleep(2500); shot('2-home');
  await click('[data-tab=lib]'); await sleep(2500); await click('[data-move]'); await sleep(4000); ok(await js(`document.getElementById('cap').textContent.startsWith('1.') || /^[2-9]/.test(document.getElementById('cap').textContent)`), '3D man moves, step caption follows'); shot('2-move');
  await js(`window.__f = 0, (function k() { __f++; requestAnimationFrame(k); })()`); await sleep(3000); say('  3D screen frames per second (software graphics):', (await js('__f') / 3).toFixed(0)); await click('[data-back]'); await click('[data-tab=home]'); await sleep(800);
  // camera + AI (the emulator's software graphics cannot run the AI on the GPU, so this checks the CPU way)
  await js(`localStorage.setItem('akhada_gpu_try', '1')`);
  await click('.hero [data-start]'); await sleep(500); await click('[data-go="1"]');
  await until(`${state} === 'ready'`, 100000, 'camera and pose AI start'); await sleep(2500); ok(landscape(), 'workout is landscape');
  ok(await js('__ak._test.run.video.videoWidth > 0 && __ak._test.run.video.currentTime > 0'), 'camera picture is live'); say('  AI', await js(`(async()=>{const r=__ak._test.run;return r.msg})()`)); shot('3-ready');
  sh('input keyevent 4'); await until('!__ak._test.run', 8000, 'Back leaves the camera screen'); await sleep(1500); ok(!landscape(), 'portrait again');
  // timer mode, pause in background, resume
  await click('.hero [data-start]'); await sleep(500); await click('[data-go="0"]'); await sleep(4000); ok(await js(`${state} === 'play'`), 'timer workout runs'); shot('4-timer');
  sh('input keyevent 3'); await sleep(2500); sh(`am start -W -n ${PKG}/.MainActivity`); await sleep(2500); ok(await js(`${state} === 'pause'`), 'paused after going to the background'); shot('5-pause');
  sh('input keyevent 4'); await sleep(700); ok(await js(`${state} === 'play'`), 'Back resumes');
  for (let i = 0; i < 6; i++) { await js(`__ak._test.run.game.key('ok')`); await sleep(400); } // skip ahead past the first set: an empty workout is not saved
  await js('__ak._test.run.game.finish()'); await sleep(2500); shot('6-over'); sh('input keyevent 4'); await sleep(1500); ok(await js(`__ak.screen === 'prog' && __ak.AK.sessions.length === 1`), 'saved, progress opens'); shot('7-progress');
  // guide page and back, then saved data survives a restart
  await click('[data-tab=home]'); await click('a[href="guide.html"]'); await until(`/guide.html$/.test(location.href) && document.readyState === 'complete'`, 10000, 'guide opens'); await sleep(1000); shot('8-guide');
  sh('input keyevent 4'); await until(`!!window.__ak`, 10000, 'Back returns from the guide');
  sh(`am force-stop ${PKG}`); sh(`am start -W -n ${PKG}/.MainActivity`); await connect(); await until(`!!window.__ak && __ak.screen === 'home' && __ak.AK.sessions.length === 1`, 30000, 'record is still there after a restart');
  // camera refused
  sh(`pm revoke ${PKG} android.permission.CAMERA`); await sleep(1000); sh(`pm set-permission-flags ${PKG} android.permission.CAMERA user-set user-fixed`); sh(`am start -W -n ${PKG}/.MainActivity`); await connect(); await until('!!window.__ak', 30000, 'reopens');
  await click('.hero [data-start]'); await sleep(500); await click('[data-go="1"]'); await until(`!!document.querySelector('[data-perm]')`, 20000, 'camera refused → clear message with the timer option'); await sleep(1500); shot('9-denied');
} catch (e) { if (e) ok(false, e.message); try { shot('error'); } catch (x) { } }
let log = ''; try { log = sh('logcat -d'); } catch (e) { ok(false, 'the emulator itself stopped (see the step "Why the emulator stopped")'); console.log(lines.join('\n')); process.exit(1); } writeFileSync(`${dir}/logcat.txt`, log);
// Java crash, native crash (the WebView's graphics run inside the app process), "not responding", or killed by the system
const bad = log.split('\n').filter(l => /FATAL EXCEPTION|Fatal signal|ANR in|Render process.*(crash|kill|gone)|lowmemorykiller.*akhada/i.test(l) || (/ActivityManager|ActivityTaskManager/.test(l) && /has died|Killing/.test(l) && l.includes(PKG) && !/from pid|force.?stop|permissions? revoked/i.test(l)));
const dump = log.split('\n').filter(l => / F DEBUG /.test(l)).slice(0, 45);
ok(!bad.some(l => l.includes(PKG) || /Fatal signal.*akhada|Render process/i.test(l)), 'no crash'); say([...bad.slice(0, 15), ...dump].join('\n'));
if (fails) say('  process:', (() => { try { return sh(`pidof ${PKG}`); } catch (e) { return 'gone'; } })(), '\n' + sh('logcat -d -b events').split('\n').filter(l => /am_|wm_/.test(l) && /akhadafit|nexuslauncher/.test(l)).slice(-40).join('\n'));
say(log.split('\n').filter(l => / (E|W) Akhada/.test(l)).slice(0, 15).join('\n'));
if (process.env.GITHUB_ACTIONS) console.log(`::${fails ? 'error' : 'notice'} title=Device test::${lines.join('%0A')}`);
process.exit(fails ? 1 : 0);
