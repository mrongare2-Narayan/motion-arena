// Akhada – the menu screens (plain HTML, phone held upright). The workout itself runs on a canvas in train.js.
import { _t, lang, isEn, locale, localize, HI } from './i18n.js';
import { MOVES, SECTIONS, LEVELS, movesIn, frameSet, hasView } from './moves.js';
import { solve, poseAt, drawGuru, EQUIP } from './guru.js';
import { mine, pickName, addName, renameTo, removeName, addLine, removeLine, NAME_MAX, LINE_MAX, LINES_MAX, AK, saveAK, wipeAK, level, setLevel, setsFor, canLevelUp, formOf, recentPain, clearPain, painHi, PROGRAMS, PAIN_NAMES, programOf, suggested, buildProgram, buildSingle, planSecs, repsFor, weekLoad, rolesOf, streak, today, weekStart } from './plan.js';
import { MARKER_COLORS } from './marker.js';
import { drawBody, ROLE_COL } from './bodymap.js';
import { MUSCLES } from './body.js';
import { S, saveSettings } from './engine.js';
import { canSpeak, speak, latin } from './speech.js';
import { load3d, ready3d, wait3d, on3d, drawMove3d, drawStanding, Heat, info3d } from './body3d.js';
import { totals, linesOf, byDay, kgOf, setKg, fillKg, addManual, num, KG_STEP, KG_START, pieces } from './log.js';
import { startWorkout, trainBack, training, _test } from './train.js';
import { forgetGpuCrash } from './pose.js';
import { inApp, openAppSettings } from './device.js';

const LANG_HI = '\u0939\u093f\u0902\u0926\u0940'; // the name of the language stays in its own script in both languages
const VERSION = '1.3';
localize(MOVES, SECTIONS, LEVELS, PROGRAMS, PAIN_NAMES, EQUIP, MUSCLES, MARKER_COLORS);
document.documentElement.lang = lang;
const app = document.getElementById('app'), nav = document.getElementById('nav');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mins = (s) => _t`${Math.max(1, Math.round(s / 60))} मिनट`;
const eqHi = (e) => (e === 'none' ? _t('बिना सामान') : (EQUIP[e] || {}).hi);
const amount = (mv, n) => (mv.kind === 'hold' || mv.mode === 'timer' ? (n >= 120 ? _t`${Math.round(n / 60)} मिनट` : _t`${n} सेकंड`) : _t`${n} बार`);
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', lib: '<path d="M5 4h6v16H5zM14 4.5l4.5-1 2 15.5-4.5 1z"/>',
  prog: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>', set: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// ---------------- the coach in menus: every <canvas data-mv> shows that move ----------------
// 3D man when the phone can draw him, the simple 2D figure until he is loaded (or when WebGL is missing).
let anims = [], thumbs = [];
const FLOOR = [0.45, 0.22, 0.12, 0.55];
const fit = (c) => { const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (w && (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr))) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); } return [w, h, dpr]; };
function paint3d(a, t, still) { // returns false when 3D is not available
  if (!ready3d()) return wait3d(); const [w, h, k] = fit(a.c); if (!w) return true; const g = a.c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  const T = a.turn, S = drawMove3d(g, a.mv, 0, 0, w, h, k, { t, yaw: T ? T.yaw : undefined, pitch: T ? T.pitch : undefined, heat: still ? {} : a.heat, trail: !still, floor: still ? null : FLOOR, zoom: still ? 1.25 : (T && T.zoom) || 1 });
  if (S && T && a.onStep && S.step !== a.step) { a.step = S.step; a.onStep(S.step); }
  return !!S;
}
function paintGuru(c, mv, view, t, thumb) {
  const [w, h, dpr] = fit(c); if (!w) return;
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const v = hasView(mv, view) ? view : hasView(mv, 'front') ? 'front' : 'side', fr = frameSet(mv, v);
  // lying / floor moves are wide, standing ones are tall: fit the whole movement in the box
  const B = c._box && c._boxV === v ? c._box : (c._boxV = v, c._box = bounds(fr, v, mv.eq));
  const pad = thumb ? 3 : 14, s = Math.min((w - 2 * pad) / (B.x1 - B.x0), (h - 2 * pad) / (B.y1 - B.y0), thumb ? 99 : h / 3.9);
  drawGuru(g, solve(poseAt(fr, t, 0.7, v).pose, v), w / 2 - (B.x0 + B.x1) / 2 * s, h - pad - B.y1 * s, s, { equip: mv.eq });
}
function bounds(fr, v, eq) {
  const b = { x0: 9, y0: 9, x1: -9, y1: 0.12 }, cyc = fr.reduce((a, f) => a + (f.d || 1), 0), L = (EQUIP[eq] || {}).len || 0;
  for (let i = 0; i < 16; i++) {
    const J = solve(poseAt(fr, cyc * i / 16, 1, v).pose, v);
    for (const k of ['head', 'ls', 'rs', 'le', 're', 'lw', 'rw', 'lh', 'rh', 'lk', 'rk', 'la', 'ra']) {
      const r = k === 'head' ? 0.32 : (k === 'lw' || k === 'rw') && L ? L * 0.8 : 0.2, q = J[k];
      b.x0 = Math.min(b.x0, q.x - r); b.x1 = Math.max(b.x1, q.x + r); b.y0 = Math.min(b.y0, q.y - r); if (r < 0.4) b.y1 = Math.max(b.y1, q.y + 0.12);
    }
  }
  return b;
}
function setupCanvases(root) {
  anims = anims.filter(a => a.c.isConnected); thumbs = thumbs.filter(a => a.c.isConnected);
  root.querySelectorAll('canvas[data-mv]').forEach(c => {
    const mv = MOVES[c.dataset.mv], view = c.dataset.view || mv.view;
    if (c.hasAttribute('data-still')) { if (!ready3d() && !wait3d()) paintGuru(c, mv, view, (frameSet(mv, view)[0].d || 1) * +c.dataset.still, true); thumbs.push({ c, mv }); }
    else anims.push({ c, mv, view, heat: new Heat(), t: 0, rate: 0.85, turn: { yaw: info3d.yaw(mv.id), pitch: 8, spin: 0 } });
  });
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let last = 0;
function tick(ms) {
  if (!training() && !document.hidden && ms - last > 30) {
    const dt = Math.min(0.1, (ms - last) / 1000); last = ms;
    for (const a of anims) if (a.c.isConnected) { if (!a.stop) a.t += dt * a.rate; if (a.turn && a.turn.spin && !(drag && drag.a === a)) turnBy(a.turn, dt); if (a.turn && a.turn.go) { const q = Math.abs(a.turn.go) < 0.5 ? a.turn.go : a.turn.go * Math.min(1, dt * 9); a.turn.yaw += q; a.turn.go -= q; } if (a.draw) a.draw(a); else if (!paint3d(a, a.t)) paintGuru(a.c, a.mv, a.view, a.t); }
    if (ready3d()) for (let n = 0; n < 3 && thumbs.length; n++) { const a = thumbs.shift(); if (a.c.isConnected) paint3d(a, info3d.cycle(a.mv.id) * 0.3, true); } // small pictures: a few per frame, so scrolling stays smooth
  }
  requestAnimationFrame(tick);
}
load3d().then(() => { if (!ready3d()) { setupCanvases(app); app.querySelectorAll('[data-no3d]').forEach(e => { e.hidden = false; }); } });
on3d(() => { app.querySelectorAll('[data-need3d]').forEach(e => { e.hidden = false; }); });
// turn the man with a finger (left/right all the way round, up/down a little) – vertical swipes still scroll the page
// One finger turns him, two fingers zoom, a short tap opens the big full-screen view.
let drag = null, slid = false; const fingers = new Map();
const turnOf = (c) => anims.find(a => a.c === c), gapOf = () => { const [p, q] = [...fingers.values()]; return Math.hypot(p.x - q.x, p.y - q.y) || 1; };
document.addEventListener('pointerdown', (e) => {
  const c = e.target.closest && e.target.closest('canvas[data-spin]'), a = c && turnOf(c); if (!a || !a.turn || !ready3d()) return;
  if (!drag || drag.a !== a) fingers.clear(); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); spinning(a, 0);
  drag = { a, far: drag && drag.a === a && fingers.size > 1, gap: fingers.size > 1 ? gapOf() : 0, zoom: a.turn.zoom || 1 }; try { c.setPointerCapture(e.pointerId); } catch (x) { }
});
document.addEventListener('pointermove', (e) => {
  const f = drag && fingers.get(e.pointerId); if (!f) return; const T = drag.a.turn, dx = e.clientX - f.x, dy = e.clientY - f.y;
  if (fingers.size > 1) { f.x = e.clientX; f.y = e.clientY; drag.far = true; if (drag.a.c.dataset.spin === 'big') T.zoom = Math.max(0.8, Math.min(3, drag.zoom * gapOf() / drag.gap)); return; }
  if (!drag.far && Math.hypot(dx, dy) < 6) return; drag.far = true; f.x = e.clientX; f.y = e.clientY;
  T.yaw -= dx * 0.6; T.pitch = Math.max(-10, Math.min(80, T.pitch + dy * 0.3)); pressView(null);
});
document.addEventListener('pointerup', (e) => { const d = drag; if (!d || !fingers.delete(e.pointerId)) return; if (!fingers.size) { slid = d.far; drag = null; } });
document.addEventListener('pointercancel', (e) => { fingers.delete(e.pointerId); if (!fingers.size) drag = null; });
// turning by himself: once round when a move is opened (so everybody sees that he turns), or without end with the 360° button
function turnBy(T, dt) { const d = 45 * dt; T.yaw += d; if (T.spin !== Infinity && (T.spin -= d) <= 0) { T.yaw += T.spin; T.spin = 0; } }
function spinning(a, deg) { a.turn.spin = deg; const b = app.querySelector('[data-spin360]'); if (b) b.setAttribute('aria-pressed', deg === Infinity); }
function pressView(v) { app.querySelectorAll('[data-yaw]').forEach(b => b.setAttribute('aria-pressed', b.dataset.yaw === v)); }
requestAnimationFrame(tick);

// ---------------- navigation ----------------
const TABS = [['home', _t('होम'), 'home'], ['lib', _t('लाइब्रेरी'), 'lib'], ['prog', _t('प्रगति'), 'prog'], ['set', _t('सेटिंग'), 'set']];
let stack = [{ s: 'home' }], sheet = null;
const cur = () => stack[stack.length - 1];
function show(push) {
  const { s, a } = cur(); closeSheet(); drag = null;
  fingers.clear(); const full = !TABS.some(t => t[0] === s);
  app.className = full ? 'full' : ''; nav.hidden = full;
  nav.firstElementChild.innerHTML = TABS.map(([id, l, ic]) => `<button data-tab="${id}"${id === s ? ' aria-current="page"' : ''}>${svg(ic)}${l}</button>`).join('');
  app.innerHTML = SCREENS[s](a); anims = []; thumbs = []; setupCanvases(app); if (AFTER[s]) AFTER[s](a);
  scrollTo(0, push ? 0 : cur().y || 0);
}
function open(s, a) { cur().y = scrollY; stack.push({ s, a }); show(true); }
function refresh() { const y = scrollY; show(); scrollTo(0, y); }
// Back: workout → sheet → previous screen → home. Returns false when the app itself should close.
function back() {
  if (trainBack()) return true;
  if (sheet) { closeSheet(); return true; }
  if (cur().s === 'gate') return false;
  if (stack.length > 1) { stack.pop(); show(); return true; }
  if (cur().s !== 'home') { stack = [{ s: 'home' }]; show(true); return true; }
  return false;
}
window.__back = back; // called by the Android back button
if (!inApp) { // browser: keep one spare history entry so the Back button moves inside the app
  history.pushState(1, ''); addEventListener('popstate', () => { if (back()) history.pushState(1, ''); else history.back(); });
}
addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
function openSheet(html) { closeSheet(); sheet = document.createElement('div'); sheet.className = 'sheet'; sheet.innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; document.body.append(sheet); setupCanvases(sheet); const b = sheet.querySelector('button'); if (b) b.focus({ preventScroll: true }); }
function closeSheet() { if (sheet) sheet.remove(); sheet = null; }

// ---------------- screens ----------------
const topBar = (title) => _t`<div class="top"><button class="back" data-back aria-label="वापस">${svg('back')}</button><h1>${title}</h1></div>`;
const press = (on) => ` aria-pressed="${!!on}"`;
function levelSeg() { return `<div class="seg">${LEVELS.map(l => `<button data-level="${l.n}"${press(l.n === level())}>${l.en}${isEn ? '' : `<small>${l.hi}</small>`}</button>`).join('')}</div>`; }
const langSeg = () => `<div class="seg">${[['hi', LANG_HI], ['en', 'English']].map(([k, l]) => `<button data-lang="${k}" lang="${k}"${press(k === lang)}>${l}</button>`).join('')}</div>`;
const lvName = (n) => (isEn ? LEVELS[n - 1].en : `${LEVELS[n - 1].en} (${LEVELS[n - 1].hi})`);
const LEVEL_NOTE = [_t('नई शुरुआत: आसान मूव, 2 सेट'), _t('रोज़ की आदत: पूरे मूव, 3 सेट'), _t('मज़बूत पकड़: 360 और सपाटे, 3 सेट'), _t('सबसे कठिन: कॉम्बो और फ़्लो, 4 सेट')];
const programRow = (p) => {
  const off = level() < (p.min || 1), t = off ? _t`${LEVELS[p.min - 1].en} से` : mins(planSecs(buildProgram(p.id)));
  return `<button class="row${off ? ' off' : ''}" data-prog="${p.id}"><canvas data-mv="${p.face}" data-still="${p.face === 'surya' ? 0 : 0.9}"></canvas><span class="b"><b>${p.hi}</b><span class="mut sm">${p.desc}</span></span><span class="e">${t}</span></button>`;
};
const moveRow = (mv, right) => `<button class="row" data-move="${mv.id}"><canvas data-mv="${mv.id}" data-still="${mv.id === 'surya' ? 0 : 0.9}"></canvas><span class="b"><b>${esc(mv.hi)}</b>${isEn ? '' : `<span class="mut sm">${esc(mv.name)}</span>`}</span><span class="e">${right}</span></button>`;

// weight of the user's own equipment (one piece); needed only for the kg log
const kgBox = (eq) => { const k = kgOf(eq), two = ['club', 'mudgar'].includes(eq); return _t`<div class="note kg" data-kgbox="${eq}"><p><b>आपका ${eqHi(eq)}</b><span class="mut sm">${two ? _t('एक पीस का वज़न, ') : ''}kg लॉग के लिए</span></p><button data-kg="-1" aria-label="कम करो">−</button><output>${k ? num(k) + ' kg' : _t('नहीं लिखा')}</output><button data-kg="1" aria-label="ज़्यादा करो">+</button></div>`; };
const tiles = (t) => _t`<div class="stats four"><div><b>${t.kg ? num(t.kg) : t.noKg ? '?' : 0}</b><span class="mut">kg उठाए</span></div><div><b>${num(t.rot)}</b><span class="mut">रोटेशन</span></div><div><b>${num(t.reps)}</b><span class="mut">रेप</span></div><div><b>${num(t.mins)}</b><span class="mut">मिनट</span></div></div>`;
const lineRow = (l) => `<div class="row"><span class="b"><b>${esc(l.mv.hi)}</b><span class="mut sm">${l.hold ? _t`${l.sets} सेट` : `${l.est ? _t('करीब ') : ''}${l.reps} ${l.rot ? _t('रोटेशन') : _t('रेप')}${l.kg ? ` × ${num(l.kg)} kg${pieces(l.id) > 1 ? ' × 2' : ''}` : ''}`}</span></span><span class="e">${l.hold ? (l.secs >= 60 ? _t`${Math.round(l.secs / 60)} मिनट` : _t`${Math.round(l.secs)} सेकंड`) : l.vol ? `${num(l.vol)} kg` : l.mv.eq !== 'none' ? _t('वज़न नहीं लिखा') : ''}</span></div>`;
const dayName = (d) => (d === today() ? _t('आज') : new Date(d + 'T12:00').toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'long' }));

// the turning buttons: they work even where sliding a finger does not
const arrows = () => _t`<button class="arr l" data-turn="-45" data-need3d${ready3d() ? '' : ' hidden'} aria-label="बाईं ओर घुमाओ">◀</button><button class="arr r" data-turn="45" data-need3d${ready3d() ? '' : ' hidden'} aria-label="दाईं ओर घुमाओ">▶</button>`;
const viewSeg = () => _t`<div class="seg" data-need3d${ready3d() ? '' : ' hidden'} style="margin-top:10px"><button data-yaw="0">सामने</button><button data-yaw="90">साइड</button><button data-yaw="180">पीछे</button><button data-spin360 aria-pressed="false" aria-label="गोल घुमाओ">360°</button><button data-slow aria-pressed="false">धीमा</button></div>`;
const no3d = () => _t`<p class="note sm" data-no3d${ready3d() || wait3d() ? ' hidden' : ''}>इस फ़ोन या ब्राउज़र में 3D नहीं चला, इसलिए सादा चित्र दिख रहा है। Chrome में खोलकर देखो।</p>`;
// who is training now: the coach speaks to this person by name, and the log is kept per person
const whoChips = () => (AK.names.length ? `<div class="chips who">${AK.names.map((n, i) => `<button data-who="${i}"${press(n === AK.name)}>${esc(n)}</button>`).join('')}<button data-newname>${_t('+ नया नाम')}</button></div>` : '');
const askName = () => _t`<div class="note"><p>कोच आपको किस नाम से बुलाए?</p><button data-newname>नाम लिखो</button></div>`;
const nameField = (v = '') => _t`<label class="f">नाम<input id="nm" type="text" maxlength="${NAME_MAX}" autocomplete="off" enterkeyhint="done" placeholder="मोहित" value="${esc(v)}"></label>`;

const SCREENS = {
  gate: () => _t`<div class="gate"><canvas data-mv="gada_360" data-spin></canvas>
    ${langSeg()}<h1 style="margin-top:14px">अखाड़ा</h1><p class="mut">3D कोच करके दिखाएगा, कैमरा गिनेगा।</p>
    <ul><li>यह ऐप 18 साल से बड़ों के लिए है।</li><li>गदा, मुगदर और समतोला भारी होते हैं। घुमाते समय बच्चे और जानवर दूर रखो, पंखा बंद रखो।</li><li>कोई बीमारी, चोट या दर्द है तो पहले डॉक्टर से पूछो। तेज़ दर्द या चक्कर आए तो तुरंत रुको।</li><li>कैमरे की तस्वीर फ़ोन से बाहर नहीं जाती।</li></ul>
    ${nameField(AK.name)}<p class="mut sm" style="margin:-4px 0 14px">कोच आपको नाम से बुलाएगा। खाली भी छोड़ सकते हो।</p>
    <button class="btn" data-ok18>मैं 18+ हूँ, शुरू करो</button><p style="text-align:center;margin-top:12px"><a href="privacy.html${isEn ? '#en' : ''}" data-page>प्राइवेसी पॉलिसी</a></p></div>`,

  home: () => {
    const P = suggested(), plan = buildProgram(P.id), n = streak(), pains = recentPain();
    return _t`<div class="top"><h1>अखाड़ा</h1>${n > 1 ? _t`<span class="mut">${n} दिन की लय</span>` : ''}</div>
    ${AK.names.length ? whoChips() : askName()}
    <section class="hero"><canvas data-mv="${P.face}" data-spin></canvas><div class="t"><p>आज की कसरत</p><h1>${P.hi}</h1><p>${plan.main} मूव, करीब ${mins(planSecs(plan))}</p><p>${eqHi(P.eq)}</p></div>
      <button class="btn" data-start="${P.id}">शुरू करो</button></section>
    ${pains.length ? _t`<div class="note"><p>${pains.map(painHi).join(', ')} में दर्द बताया था, इसलिए उसके मूव हटे हुए हैं।</p><button data-painok>अब ठीक है</button></div>` : ''}
    ${canLevelUp() ? _t`<div class="note"><p>पिछली 5 कसरतों का फ़ॉर्म बढ़िया रहा। ${lvName(level() + 1)} लेवल आज़माओ?</p><button data-level="${level() + 1}">हाँ</button></div>` : ''}
    <h2>लेवल</h2>${levelSeg()}<p class="mut sm" style="margin-top:8px">${LEVEL_NOTE[level() - 1]}</p>
    <h2>बिना सामान</h2><div class="list">${PROGRAMS.filter(p => p.eq === 'none').map(programRow).join('')}</div>
    <h2>सामान के साथ</h2><div class="list">${PROGRAMS.filter(p => p.eq !== 'none').map(programRow).join('')}</div>
    <a class="btn txt" style="margin-top:14px;text-decoration:none" href="${isEn ? 'guide-en.html' : 'guide.html'}" data-page>ऐप कैसे इस्तेमाल करें</a>${AK.lines.length ? '' : _t('<button class="btn txt" data-toline>जोश वाली अपनी लाइन जोड़ो</button>')}`;
  },

  program: (id) => {
    const P = programOf(id), off = level() < (P.min || 1), plan = buildProgram(id), main = plan.items.filter(x => !x.warm);
    return _t`${topBar(P.hi)}<div class="stage"><canvas data-mv="${P.face}" data-spin></canvas>${arrows()}<p class="turnhint" data-need3d${ready3d() ? '' : ' hidden'}>↔ उँगली से घुमाओ</p></div>
    <p style="margin:12px 0">${P.desc}। करीब ${mins(planSecs(plan))}, ${eqHi(P.eq)}।</p>
    ${off ? _t`<div class="note"><p>यह ${lvName(P.min)} लेवल से शुरू होता है। पहले हल्के क्लब या बिना सामान वाली कसरत से पकड़ बनाओ।</p></div><button class="btn sec" data-level="${P.min}">${LEVELS[P.min - 1].en} लेवल चुनो</button>`
      : _t`<button class="btn" data-start="${id}">शुरू करो</button>`}
    ${plan.skipped.length ? _t`<p class="mut sm" style="margin-top:10px">दर्द की वजह से हटे: ${plan.skipped.map(k => MOVES[k].hi).join(', ')}</p>` : ''}
    <h2>इसमें क्या है</h2><div class="list"><div class="row"><span class="b"><b>वार्म-अप</b><span class="mut sm">गर्दन, कंधे, कलाई, कमर, टखने</span></span><span class="e">3 मिनट</span></div>
    ${main.map(x => moveRow(x.mv, `${x.sets > 1 ? x.sets + ' × ' : ''}${amount(x.mv, x.target)}`)).join('')}
    <div class="row"><span class="b"><b>कूल-डाउन</b><span class="mut sm">हल्का खिंचाव</span></span><span class="e">1 मिनट</span></div></div>`;
  },

  lib: (sec = 'desi') => {
    const S0 = SECTIONS.find(s => s.id === sec), list = movesIn(sec).filter(m => m.id !== 'cool_stretch').sort((a, b) => a.lvl - b.lvl);
    return _t`<div class="top"><h1>सारे मूव</h1></div><div class="chips">${LIB_ORDER.map(k => SECTIONS.find(s => s.id === k)).map(s => `<button data-sec="${s.id}"${press(s.id === sec)}>${s.hi.replace(/ \(.*/, '')}</button>`).join('')}</div>
    ${sec === 'dakshin' ? _t('<p class="mut sm" style="margin-bottom:10px">स्रोत: Om Shiva Yoga का Karlakattai पेज और Wikipedia "Indian club"।</p>') : ''}
    <div class="list" aria-label="${S0.name}">${list.map(m => moveRow(m, LEVELS[m.lvl - 1].en)).join('')}</div>`;
  },

  move: ({ id }) => {
    const mv = MOVES[id], v = mv.view, lv = Math.max(level(), mv.lvl), hot = (mv.mus.p || []).map(k => MUSCLES[k]).filter(Boolean);
    const bad = mv.mistakes || (mv.det && mv.det.faults ? mv.det.faults.map(f => f.hi) : []), hard = mv.lvl > level();
    const n = mv.offCam ? 1800 : repsFor(mv, lv), sets = mv.offCam || mv.group ? 1 : setsFor(level()), hide = ready3d() ? '' : ' hidden';
    return _t`${topBar(esc(mv.hi))}<div class="stage big"><canvas data-mv="${id}" data-view="${v}" data-spin role="img" aria-label="${esc(mv.name)}: 3D"></canvas>${arrows()}<p class="turnhint" data-need3d${hide}>↔ उँगली से घुमाओ</p><p class="cap" id="cap">${esc(mv.steps[0].hi)}</p></div>
    ${no3d()}${viewSeg()}<div data-need3d${hide}>
    <div class="heat"><i></i><p><span>कम ज़ोर</span><span>ज़्यादा ज़ोर</span></p>${hot.length ? _t`<p class="hot">सबसे गरम: <b>${hot.map(m => m.hi).join(', ')}</b></p>` : ''}<p class="mut sm">मूव के हिसाब से अंदाज़ा, आपके शरीर पर नापा हुआ नहीं।</p></div></div>
    <p style="margin:12px 0">${eqHi(mv.eq)}, ${sets > 1 ? sets + _t(' सेट, ') : ''}${amount(mv, n)}। ${mv.offCam ? _t('बाहर जाकर करो।') : mv.mode === 'timer' ? _t('टाइमर के साथ, 3D कोच को देखकर करो।') : _t('कैमरा गिनेगा, आधा रेप नहीं गिना जाएगा।')}</p>
    ${hard ? _t`<div class="note"><p>यह ${lvName(mv.lvl)} लेवल का मूव है और आपका लेवल ${lvName(level())} है। पहले बिना वज़न के, धीरे सीखो।</p></div>` : ''}
    ${mv.eq !== 'none' ? kgBox(mv.eq) : ''}
    <button class="btn" data-startmv="${id}">यह मूव करो</button>
    <h2>कैसे करें</h2><ol class="steps" id="steps">${mv.steps.map(s => `<li>${esc(s.hi)}</li>`).join('')}</ol>
    <dl>${[[_t('साँस'), mv.breath], [_t('कैमरे के लिए'), mv.offCam ? '' : mv.standHi], [_t('आसान करना हो'), mv.easier], [_t('कठिन करना हो'), mv.harder], [_t('मांसपेशियाँ'), [...mv.mus.p, ...mv.mus.s].map(k => (MUSCLES[k] || { hi: k }).hi).join(', ')]].filter(x => x[1] && x[1] !== '—').map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
    ${bad.length ? _t`<h2>ये गलतियाँ मत करो</h2><ul class="plain">${bad.slice(0, 4).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
    ${mv.source ? _t`<p class="mut sm" style="margin-top:14px">स्रोत: ${esc(mv.source)}</p>` : ''}`;
  },

  // the man alone on the whole screen: every side, hands and feet up close
  big: ({ id }) => {
    const mv = MOVES[id];
    return _t`<div class="all3d">${topBar(esc(mv.hi))}<div class="view"><canvas data-mv="${id}" data-spin="big" role="img" aria-label="${esc(mv.name)}: 3D"></canvas>${arrows()}<p class="turnhint" data-need3d${ready3d() ? '' : ' hidden'}>↔ उँगली से घुमाओ, दो उँगली से बड़ा करो</p></div>${no3d()}<p class="cap" id="cap">${esc(mv.steps[0].hi)}</p>${viewSeg()}</div>`;
  },

  prog: () => {
    const ss = mine(), m0 = weekStart(), days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(m0); d.setDate(m0.getDate() + i); return d; }), done = new Set(ss.map(s => s.d));
    if (!ss.length) return _t`<div class="top"><h1>प्रगति</h1></div>${whoChips()}<p style="margin:8px 0 18px">पहली कसरत के बाद यहाँ रोज़ का लॉग दिखेगा: कितने kg उठाए, कितने रोटेशन और रेप किए, और कौन सी मांसपेशी चली।</p><button class="btn" data-start="${suggested().id}">आज की कसरत शुरू करो</button><button class="btn txt" data-addlog>+ खुद से लिखो</button>`;
    const f = formOf(ss.slice(-10)), all = byDay(ss), now = all.length && all[0][0] === today() ? all[0][1] : [], T = totals(now), W = totals(ss.filter(x => x.d >= today(m0)));
    return _t`<div class="top"><h1>प्रगति</h1>${f != null ? _t`<span class="mut">फ़ॉर्म ${Math.round(f * 100)}%</span>` : ''}</div>${AK.names.length > 1 ? whoChips() : ''}
    <h2 style="margin-top:4px">आज का लॉग</h2>${tiles(T)}${T.est ? _t('<p class="mut sm">बिना कैमरे वाले मूव की गिनती समय से निकाला अंदाज़ा है।</p>') : ''}
    ${T.noKg ? _t('<div class="note"><p>किसी सामान का वज़न नहीं लिखा, इसलिए kg पूरे नहीं गिने।</p><button data-fillkg>वज़न लिखो</button></div>') : ''}
    ${now.length ? `<div class="list" style="margin-top:10px">${now.flatMap(linesOf).map(lineRow).join('')}</div>` : _t('<p class="mut" style="margin:6px 0">आज अभी कुछ नहीं किया।</p>')}
    <button class="btn txt" data-addlog>+ खुद से लिखो</button>
    <h2>यह हफ़्ता</h2><div class="week">${days.map((d, i) => `<span>${[_t('सोम'), _t('मंगल'), _t('बुध'), _t('गुरु'), _t('शुक्र'), _t('शनि'), _t('रवि')][i]}<i class="${done.has(today(d)) ? 'on' : ''}${today(d) === today() ? ' now' : ''}">${d.getDate()}</i></span>`).join('')}</div><p class="mut" style="margin-top:10px">हफ़्ते में: ${num(W.kg)} kg, ${num(W.rot)} रोटेशन, ${num(W.reps)} रेप, ${num(W.mins)} मिनट</p>
    <h2>इस हफ़्ते चली मांसपेशियाँ</h2><div class="map"><canvas id="map" data-spin role="img" aria-label="3D"></canvas></div><p class="key">${[['#ff3414', _t('ज़्यादा')], ['#ff7a1a', _t('मध्यम')], ['#ffb347', _t('हल्का')]].map(([k, l]) => `<span><i style="background:${k}"></i>${l}</span>`).join('')}</p><p class="mut sm" style="text-align:center">${wait3d() || ready3d() ? _t("उँगली से घुमाओ। ") : ""}मूव के हिसाब से अंदाज़ा, नापा हुआ नहीं।</p>
    ${all.some(x => x[0] !== today()) ? _t`<h2>पुराने दिन</h2>${all.filter(x => x[0] !== today()).slice(0, 30).map(([d, a]) => { const t = totals(a); return `<details class="day"><summary><b>${dayName(d)}</b><span class="mut sm">${[t.kg ? num(t.kg) + ' kg' : '', t.rot ? num(t.rot) + _t(' रोटेशन') : '', t.reps ? num(t.reps) + _t(' रेप') : '', t.mins ? num(t.mins) + _t(' मिनट') : ''].filter(Boolean).join(', ')}</span></summary><div class="list">${a.flatMap(linesOf).map(lineRow).join('')}</div></details>`; }).join('')}` : ''}`;
  },

  set: () => {
    const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-val="${v}"${press(String(val) === String(v))}>${l}</button>`).join('')}</div>`;
    return _t`<div class="top"><h1>सेटिंग</h1></div>
    <div class="set"><h3>${_t('भाषा / Language')}</h3>${langSeg()}</div>
    <div class="set"><h3>लेवल</h3>${levelSeg()}</div>
    <div class="set"><h3>कोच की आवाज़</h3>${seg('mute', AK.mute, [[false, _t('चालू')], [true, _t('बंद')]])}${canSpeak() ? _t('<button class="btn txt" data-say>आवाज़ सुनकर देखो</button>') : _t('<p class="mut sm" style="margin-top:8px">इस फ़ोन में हिंदी आवाज़ नहीं मिली। फ़ोन की Settings में "Text-to-speech" खोलकर हिंदी आवाज़ डाउनलोड करो।</p>')}</div>
    <div class="set"><h3>किसकी कसरत</h3>${AK.names.length ? _t`${whoChips()}<button class="btn txt" data-editname>"${esc(AK.name)}" बदलो या हटाओ</button>` : askName()}<p class="mut sm" style="margin-top:8px">कोच इसी नाम से बुलाएगा। हर नाम का लॉग अलग रहता है।</p></div>
    <div class="set" id="lines"><h3>जोश वाली अपनी लाइनें</h3><p class="mut sm">कसरत के बीच में कोच इनमें से कोई एक बोलेगा।</p>${AK.lines.map((l, i) => _t`<div class="line"><button data-sayline="${i}" aria-label="सुनो">▶</button><span>${esc(l)}</span><button data-delline="${i}" aria-label="हटाओ">✕</button></div>`).join('')}
      ${AK.lines.length < LINES_MAX ? _t`<label class="f">नई लाइन<input id="ln" type="text" maxlength="${LINE_MAX}" autocomplete="off" enterkeyhint="done" placeholder="भाई, तेरे को माँ की कसम, एक और!"></label><button class="btn sec" data-addline>लाइन जोड़ो</button>` : ''}</div>
    <div class="set"><h3>बीप और घंटी</h3>${seg('sound', S.sound, [[true, _t('चालू')], [false, _t('बंद')]])}</div>
    <div class="set"><h3>कैमरा</h3>${seg('cam', AK.cam, [['user', _t('आगे वाला')], ['environment', _t('पीछे वाला')]])}<p class="mut sm" style="margin-top:8px">पीछे वाला तब चुनो जब फ़ोन की स्क्रीन TV पर दिख रही हो।</p></div>
    <div class="set"><h3>कैमरे की समझ</h3>${seg('model', AK.model, [['auto', _t('अपने आप')], ['lite', _t('तेज़')], ['full', _t('बारीक')]])}<p class="mut sm" style="margin-top:8px">कसरत अटक-अटक कर चले तो "तेज़" चुनो।</p></div>
    <div class="set"><h3>रंगीन टेप से नोक पकड़ना</h3><div class="swatches"><button data-set="marker" data-val=""${press(!AK.marker)}>बंद</button>${Object.entries(MARKER_COLORS).map(([k, v]) => `<button data-set="marker" data-val="${k}"${press(AK.marker === k)}><i style="background:${v.col}"></i>${v.hi}</button>`).join('')}</div><p class="mut sm" style="margin-top:8px">गदा या क्लब की नोक पर चमकीला टेप लपेटो, उसका पूरा रास्ता स्क्रीन पर दिखेगा।</p></div>
    <div class="list" style="margin-top:18px"><a class="row" style="color:inherit;text-decoration:none" href="${isEn ? 'guide-en.html' : 'guide.html'}" data-page><span class="b"><b>ऐप कैसे इस्तेमाल करें</b></span></a><a class="row" style="color:inherit;text-decoration:none" href="privacy.html${isEn ? '#en' : ''}" data-page><span class="b"><b>प्राइवेसी पॉलिसी</b></span></a></div>
    <button class="btn bad" style="margin-top:18px" data-wipe>सारा डेटा मिटाओ</button>
    <p class="mut sm" style="margin-top:16px">अखाड़ा ${VERSION}, 3D ${ready3d() ? _t('चालू') : wait3d() ? '…' : _t('बंद')}${info3d.why ? ` (${esc(info3d.why)})` : ''}। यह मेडिकल डिवाइस नहीं है और डॉक्टर या कोच की जगह नहीं लेता। सारा डेटा इसी फ़ोन पर रहता है।</p>`;
  },
};
const LIB_ORDER = ['desi', 'uttar', 'clubs', 'gada', 'mudgar', 'samtola', 'dakshin', 'modern', 'recovery'];
const AFTER = {
  big: ({ yaw }) => { AFTER.move(); const a = anims[0]; if (a && yaw != null) { a.turn.yaw = yaw; a.turn.spin = 0; } },
  move: () => { // the step he is doing right now lights up
    const a = anims[0], cap = document.getElementById('cap'), li = document.querySelectorAll('#steps li'); if (!a) return;
    a.turn.spin = calm.matches ? 0 : 360;
    a.onStep = (i) => { if (a.mv.steps[i]) cap.textContent = `${i + 1}. ${a.mv.steps[i].hi}`; li.forEach((x, k) => x.classList.toggle('on', k === i)); };
  },
  prog: () => {
    const c = document.getElementById('map'); if (!c) return; const roles = rolesOf(weekLoad()), heat = {}; for (const [k, v] of Object.entries(roles)) heat[k] = { p: 0.95, s: 0.6, t: 0.34 }[v] || 0;
    const a = { c, t: 0, rate: 1, turn: { yaw: 25, pitch: 6, spin: 0 }, seen: '' }; anims.push(a);
    a.draw = () => { // redrawn only when something changed
      const key = [ready3d(), a.turn.yaw, a.turn.pitch, c.clientWidth].join(); if (key === a.seen) return; a.seen = key; const [w, h, k] = fit(c), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
      if (!drawStanding(g, 0, 0, w, h, k, heat, a.turn.yaw, 0, a.turn.pitch)) { drawBody(g, w * 0.3, 6, h - 12, { view: 'front', roles }); drawBody(g, w * 0.7, 6, h - 12, { view: 'back', roles }); }
    };
  },
};
// ---------------- log sheets ----------------
function openAddLog() {
  const g = SECTIONS.filter(x => x.id !== 'recovery'), seen = new Set(), opt = (m) => { if (seen.has(m.id) || m.kind === 'hold' || m.offCam) return ''; seen.add(m.id); return `<option value="${m.id}">${esc(m.hi)}${isEn ? '' : ` (${esc(m.name)})`}</option>`; };
  openSheet(_t`<h1>खुद से लिखो</h1><p class="mut" style="margin-bottom:10px">जो आपने ऐप के बिना किया।</p><label class="f">कसरत<select id="lm">${g.map(x => `<optgroup label="${esc(x.hi)}">${movesIn(x.id).map(opt).join('')}</optgroup>`).join('')}</select></label>
    <div class="two"><label class="f">कितनी बार<input id="lr" type="number" inputmode="numeric" min="1" max="5000" placeholder="50"></label><label class="f" id="lkw">वज़न kg (एक का)<input id="lk" type="number" inputmode="decimal" min="0" max="60" step="0.5" placeholder="5"></label></div>
    <button class="btn" data-savelog>लॉग में जोड़ो</button><button class="btn txt" data-close>वापस</button>`);
  const sel = document.getElementById('lm'), f = () => { const m = MOVES[sel.value]; document.getElementById('lkw').hidden = m.eq === 'none'; document.getElementById('lk').value = kgOf(m.eq) || ''; }; sel.onchange = f; f();
}
function openFillKg() { const eqs = [...new Set(mine().filter(s => s.d === today()).flatMap(linesOf).filter(l => l.mv.eq !== 'none' && !l.kg).map(l => l.mv.eq))]; openSheet(_t`<h1>आपके सामान का वज़न</h1>${eqs.map(kgBox).join('')}<button class="btn" data-filldone>ठीक है</button>`); }

// ---------------- names ----------------
let afterName = null; // what to open again when the name is saved
function openName(edit, then = null) {
  openSheet(edit ? _t`<h1>नाम बदलो</h1>${nameField(AK.name)}<button class="btn" data-savename="edit">सेव करो</button><button class="btn txt" data-delname>यह नाम हटाओ</button><button class="btn txt" data-close>वापस</button>`
    : _t`<h1>कौन कसरत करेगा?</h1>${nameField()}<button class="btn" data-savename="new">सेव करो</button><button class="btn txt" data-close>वापस</button>`);
  afterName = then; const f = document.getElementById('nm'); if (f) f.focus();
}

// ---------------- starting a workout ----------------
let pending = null, startArgs = null; // (camera) => plan
function askStart(make, title) {
  pending = make; startArgs = [make, title];
  const p = make(true), side = p.items.some(x => !x.warm && x.mv.view === 'side' && !x.mv.offCam), offCam = p.items.every(x => x.mv.offCam);
  if (offCam) return go(false);
  openSheet(_t`${AK.names.length ? `<p class="mut sm">${_t('कौन कर रहा है?')}</p>${whoChips()}` : askName()}<h1>${title}: फ़ोन ऐसे रखो</h1><ol class="steps"><li>फ़ोन को आड़ा करके कमर की ऊँचाई पर टिकाओ, स्क्रीन आपकी तरफ़।</li><li>ढाई मीटर पीछे खड़े हो, सिर से पैर तक दिखो।</li>${side ? _t('<li>ज़मीन वाले मूव में फ़ोन नीचे रखकर उसके सामने साइड से आओ। कोच बताएगा कब।</li>') : ''}<li>रोकना हो तो लाल STOP दबाओ, या उस पर हाथ रखे रहो।</li></ol>
    ${[...new Set(p.items.filter(x => !x.warm && x.mv.eq !== 'none').map(x => x.mv.eq))].map(kgBox).join('')}
    <button class="btn" style="margin-top:14px" data-go="1">कैमरे के साथ शुरू</button><button class="btn sec" data-go="0">बिना कैमरे, सिर्फ़ टाइमर</button><button class="btn txt" data-close>वापस</button>`);
}
function go(camera) {
  const make = pending; closeSheet(); if (!make) return;
  startWorkout({
    plan: make(camera), camera,
    onExit: (done) => { if (done) { stack = [{ s: 'prog' }]; show(true); } else refresh(); },
    onNoCamera: (why) => {
      const T = { denied: [_t('कैमरे की इजाज़त नहीं मिली'), _t`गिनती के लिए कैमरा चाहिए। ${inApp ? _t('सेटिंग में Permissions खोलकर Camera को Allow करो।') : _t('ब्राउज़र में इस पेज को कैमरे की इजाज़त दो।')}`], camera: [_t('कैमरा नहीं खुला'), _t('कोई और ऐप कैमरा इस्तेमाल कर रहा हो तो उसे बंद करके फिर कोशिश करो।')], ai: [_t('कैमरे वाली गिनती नहीं चल पाई'), inApp ? _t('Play Store में "Android System WebView" अपडेट करके फिर कोशिश करो।') : _t('ब्राउज़र अपडेट करके फिर कोशिश करो।')] }[why];
      refresh();
      openSheet(_t`<h1>${T[0]}</h1><p style="margin-bottom:16px">${T[1]}</p><button class="btn" data-go="1">फिर कोशिश करो</button><button class="btn sec" data-go="0">बिना कैमरे, टाइमर से करो</button>${why === 'denied' && inApp ? _t('<button class="btn sec" data-perm>फ़ोन की सेटिंग खोलो</button>') : ''}<button class="btn txt" data-close>वापस</button>`);
    },
  });
}

const coachLine = (x) => (AK.name ? `${isEn && !HI.test(x) ? latin(AK.name) : AK.name}, ${x}` : x);
document.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.id) return; const b = { nm: '[data-savename],[data-ok18]', ln: '[data-addline]' }[e.target.id]; if (b) { e.preventDefault(); (sheet || app).querySelector(b).click(); } });

// ---------------- taps ----------------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a[data-page]');
  if (!b) {
    if (e.target === sheet) closeSheet();
    const a = e.target.matches('canvas[data-spin]') && turnOf(e.target); if (a && a.mv && !slid && ready3d() && a.c.dataset.spin !== 'big' && cur().s !== 'gate') open('big', { id: a.mv.id, yaw: a.turn.yaw });
    return;
  }
  const d = b.dataset;
  if ('back' in d) back();
  else if ('close' in d) closeSheet();
  else if (d.tab) { stack = [{ s: d.tab }]; show(true); }
  else if (d.who) { pickName(AK.names[+d.who]); const again = sheet && startArgs; refresh(); if (again) askStart(...again); }
  else if ('newname' in d) openName(false, sheet ? startArgs : null);
  else if ('editname' in d) openName(true);
  else if (d.savename) { const f = document.getElementById('nm'); if (!(d.savename === 'edit' ? renameTo(f.value) : addName(f.value))) { f.focus(); return; } const again = afterName; refresh(); if (again) askStart(...again); }
  else if ('delname' in d) openSheet(_t`<h1>"${esc(AK.name)}" को हटाएँ?</h1><p style="margin-bottom:16px">इस नाम का कसरत का लॉग भी मिट जाएगा।</p><button class="btn sec" data-close>रहने दो</button><button class="btn bad" data-delnameyes>हाँ, हटाओ</button>`);
  else if ('delnameyes' in d) { removeName(AK.name); refresh(); }
  else if ('toline' in d) { stack = [{ s: 'set' }]; show(true); document.getElementById('lines').scrollIntoView({ block: 'center' }); }
  else if ('addline' in d) { const f = document.getElementById('ln'); if (addLine(f.value)) refresh(); else f.focus(); }
  else if (d.sayline) speak(coachLine(AK.lines[+d.sayline]));
  else if (d.delline) { removeLine(+d.delline); refresh(); }
  else if ('ok18' in d) { const n = document.getElementById('nm').value; if (n.trim()) { if (AK.name) renameTo(n); else addName(n); } AK.ok18 = true; AK.lang = lang; saveAK(); stack = [{ s: 'home' }]; show(true); }
  else if (d.lang) { if (d.lang !== lang) { AK.lang = d.lang; saveAK(); if (AK.ok18) sessionStorage.setItem('ak_tab', cur().s); location.reload(); } }
  else if (d.level) { setLevel(+d.level); refresh(); }
  else if ('painok' in d) { clearPain(); refresh(); }
  else if (d.prog) open('program', d.prog);
  else if (d.move) open('move', { id: d.move });
  else if (d.yaw) { const a = anims.find(q => q.turn); if (a) { spinning(a, 0); a.turn.yaw = +d.yaw; a.turn.pitch = 8; pressView(d.yaw); } }
  else if (d.turn) { const a = anims.find(q => q.turn); if (a) { spinning(a, 0); a.turn.go = (a.turn.go || 0) + +d.turn; pressView(null); } }
  else if ('spin360' in d) { const a = anims.find(q => q.turn); if (a) { spinning(a, a.turn.spin === Infinity ? 0 : Infinity); pressView(null); } }
  else if ('slow' in d) { const a = anims.find(q => q.turn), on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', on); if (a) a.rate = on ? 0.35 : 0.85; }
  else if (d.kg) { const eq = b.closest('[data-kgbox]').dataset.kgbox, k = kgOf(eq); setKg(eq, k ? k + d.kg * KG_STEP[eq] : d.kg > 0 ? KG_START[eq] : 0); document.querySelectorAll(`[data-kgbox="${eq}"] output`).forEach(o => { o.textContent = kgOf(eq) ? num(kgOf(eq)) + ' kg' : _t('नहीं लिखा'); }); }
  else if ('addlog' in d) openAddLog();
  else if ('fillkg' in d) openFillKg();
  else if ('filldone' in d) { fillKg(); closeSheet(); refresh(); }
  else if ('savelog' in d) { const id = document.getElementById('lm').value, n = document.getElementById('lr'), kg = +document.getElementById('lk').value || 0; if (!(+n.value >= 1 && +n.value <= 5000)) { n.focus(); return; } if (kg && MOVES[id].eq !== 'none' && !kgOf(MOVES[id].eq)) setKg(MOVES[id].eq, kg); addManual(id, +n.value, Math.min(60, kg)); closeSheet(); refresh(); }
  else if (d.sec) { const x = app.querySelector('.chips').scrollLeft; cur().a = d.sec; show(true); app.querySelector('.chips').scrollLeft = x; }
  else if (d.start) { const P = programOf(d.start); askStart((camera) => buildProgram(P.id, { camera }), P.hi); }
  else if (d.startmv) { const mv = MOVES[d.startmv]; askStart((camera) => buildSingle(mv.id, { camera }), mv.hi); }
  else if (d.go) go(d.go === '1');
  else if ('perm' in d) openAppSettings();
  else if ('say' in d) speak(coachLine(_t('शाबाश! आवाज़ आ रही है।')));
  else if (d.set) {
    const v = d.val;
    if (d.set === 'mute') AK.mute = v === 'true'; else if (d.set === 'marker') AK.marker = v || null; else if (d.set === 'cam') AK.cam = v; else if (d.set === 'model') { AK.model = v; forgetGpuCrash(); }
    else if (d.set === 'sound') { S.sound = v === 'true'; saveSettings(); }
    saveAK(); refresh();
  } else if ('wipe' in d) openSheet(_t('<h1>सारा डेटा मिटाएँ?</h1><p style="margin-bottom:16px">कसरत का रिकॉर्ड और सेटिंग हमेशा के लिए मिट जाएँगे।</p><button class="btn sec" data-close>रहने दो</button><button class="btn bad" data-wipeyes>हाँ, मिटाओ</button>'));
  else if ('wipeyes' in d) { wipeAK(); location.reload(); }
});
if (sessionStorage.getItem('ak_tab')) { stack = [{ s: sessionStorage.getItem('ak_tab') }]; sessionStorage.removeItem('ak_tab'); }
if (!AK.ok18) stack = [{ s: 'gate' }];
show(true);
window.__ak = { AK, _test, MOVES, PROGRAMS, get anims() { return anims; }, ready3d, get screen() { return cur().s; } };
