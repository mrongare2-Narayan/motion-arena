// Run: npm i -D playwright (or use a global install), start the two servers below, then: node test/cricket-e2e.mjs
//   python3 -m http.server 8123          (repo root)
//   cd cricket/server && npm install && npm start   (local signaling on :9000)
// Uses Chrome's fake camera, so three browser contexts act as scorer, camera phone and viewer.
import { chromium } from 'playwright';
const B = (process.env.BASE || 'http://localhost:8123/') + 'cricket/index.html?peerhost=localhost&peerport=9000';
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const mk = async (tag) => { const c = await browser.newContext({ viewport: { width: 400, height: 860 }, permissions: ['camera'] }); const p = await c.newPage(); p.on('console', (m) => { if (['error','warning'].includes(m.type())) errs.push('['+tag+'] '+m.text()); }); p.on('pageerror', (e) => errs.push('['+tag+'] PAGEERROR '+e.message)); return p; };
const errs = [];
const s = await mk('scorer');
await s.goto(B + '#/create');
await s.fill('#tA', 'Lions'); await s.fill('#tB', 'Tigers'); await s.click('#next');
await s.waitForSelector('[data-tab]'); await s.click('#next');
await s.waitForSelector('#create'); await s.click('[data-ov="5"]'); await s.click('#create');
await s.waitForSelector('.codebig');
await s.waitForSelector('text=Online – devices can join', { timeout: 20000 });
const code = (await s.textContent('.codebig')).trim(); console.log('code', code);
const cam = await mk('camera');
await cam.goto(B + '#/camera/' + code + '/1');
await s.waitForSelector('text=Live video', { timeout: 30000 });
console.log('scorer sees live video from camera');
await s.waitForTimeout(1500);
console.log('camera HUD:', await cam.textContent('#air'), '|', await cam.textContent('#net'));
const dims = await s.evaluate(() => { const v = document.querySelector('#pv'); return [v.videoWidth, v.videoHeight, v.readyState]; });
console.log('scorer video dims', dims);
// await s.screenshot({ path: 'r-pair.png', fullPage: true });
// await cam.screenshot({ path: 'r-cam.png' });
const viewer = await mk('viewer');
await viewer.goto(B + '#/watch/' + code);
await s.click('#scoreB'); await s.waitForSelector('#startI'); await s.click('#startI');
await s.waitForSelector('.pad');
for (const r of ['4','1','6']) await s.click('[data-r="'+r+'"]');
await viewer.waitForFunction(() => document.querySelector('#board .runs')?.textContent === '11/0', null, { timeout: 15000 });
console.log('viewer score synced 11/0');
await viewer.waitForFunction(() => document.querySelector('#v')?.videoWidth > 0, null, { timeout: 20000 });
console.log('viewer receives forwarded video', await viewer.evaluate(() => document.querySelector('#v').videoWidth));
// await viewer.screenshot({ path: 'r-viewer.png', fullPage: true });
// await s.screenshot({ path: 'r-score.png', fullPage: true });
// camera disconnect: close the camera page
await cam.context().close();
await s.waitForSelector('#camstrip >> text=Disconnected', { timeout: 25000 });
console.log('scorer shows camera Disconnected');
await viewer.waitForSelector('text=No camera on air yet', { timeout: 10000 });
console.log('viewer shows no camera');
// camera rejoins
const cam2 = await mk('camera2');
await cam2.goto(B + '#/camera/' + code + '/1');
await s.waitForSelector('#camstrip >> text=Live video', { timeout: 30000 });
console.log('camera rejoined -> live again');
await viewer.waitForFunction(() => document.querySelector('#v')?.videoWidth > 0, null, { timeout: 20000 });
console.log('viewer video back');
// scorer reload: viewer should resync
await s.reload(); await s.waitForSelector('.pad'); 
await s.click('[data-r="2"]');
await viewer.waitForFunction(() => document.querySelector('#board .runs')?.textContent === '13/0', null, { timeout: 40000 });
console.log('after scorer reload, viewer resynced 13/0');
await s.waitForSelector('#camstrip >> text=Live video', { timeout: 40000 });
console.log('after scorer reload, camera video recovered');
await viewer.waitForFunction(() => document.querySelector('#v')?.videoWidth > 0, null, { timeout: 30000 });
console.log('viewer video after scorer reload ok');
// end innings 1, play innings 2 to a result
await s.click('#endI'); await s.click('.sheet [data-c="1"]');
await s.waitForSelector('#startI'); await s.click('#startI');
await s.click('[data-r="6"]'); await s.click('[data-r="6"]'); await s.click('[data-r="2"]');
await s.waitForSelector('#sumB', { timeout: 10000 });
await viewer.waitForSelector('.result', { timeout: 15000 });
console.log('viewer result:', await viewer.textContent('.result'));
await s.click('#sumB'); await s.waitForSelector('.poster');
await s.waitForTimeout(500);
// await s.screenshot({ path: 'r-summary.png', fullPage: true });
console.log('ERRORS/WARNINGS:\n' + (errs.join('\n') || 'none'));
await browser.close();
if (errs.length) process.exit(1);
