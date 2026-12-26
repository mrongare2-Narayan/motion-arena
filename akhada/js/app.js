// Akhada – the menu screens (plain HTML, phone held upright). The workout itself runs on a canvas in train.js.
import { MOVES, SECTIONS, LEVELS, movesIn, frameSet, hasView } from './moves.js';
import { solve, poseAt, drawGuru, EQUIP } from './guru.js';
import { AK, saveAK, wipeAK, level, setLevel, setsFor, canLevelUp, formOf, recentPain, clearPain, painHi, PROGRAMS, programOf, suggested, buildProgram, buildSingle, planSecs, repsFor, weekLoad, rolesOf, streak, today, weekStart } from './plan.js';
import { MARKER_COLORS } from './marker.js';
import { drawBody, ROLE_COL } from './bodymap.js';
import { MUSCLES } from './body.js';
import { S, saveSettings } from './engine.js';
import { canSpeak, speak } from './speech.js';
import { startWorkout, trainBack, training, _test } from './train.js';
import { forgetGpuCrash } from './pose.js';
import { inApp, openAppSettings } from './device.js';

const VERSION = '1.0';
const app = document.getElementById('app'), nav = document.getElementById('nav');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mins = (s) => `${Math.max(1, Math.round(s / 60))} मिनट`;
const eqHi = (e) => (e === 'none' ? 'बिना सामान' : (EQUIP[e] || {}).hi);
const amount = (mv, n) => (mv.kind === 'hold' || mv.mode === 'timer' ? (n >= 120 ? `${Math.round(n / 60)} मिनट` : `${n} सेकंड`) : `${n} बार`);
const ICON = {
  back: '<path d="M15 5l-7 7 7 7"/>', home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', lib: '<path d="M5 4h6v16H5zM14 4.5l4.5-1 2 15.5-4.5 1z"/>',
  prog: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>', set: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// ---------------- the Ustad in menus: every <canvas data-mv> shows that move ----------------
let anims = [];
function paintGuru(c, mv, view, t, thumb) {
  const dpr = Math.min(2.5, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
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
  anims = anims.filter(a => a.c.isConnected);
  root.querySelectorAll('canvas[data-mv]').forEach(c => {
    const mv = MOVES[c.dataset.mv], view = c.dataset.view || mv.view;
    if (c.hasAttribute('data-still')) paintGuru(c, mv, view, (frameSet(mv, view)[0].d || 1) * +c.dataset.still, true); else anims.push({ c, mv, view });
  });
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let last = 0;
function tick(ms) {
  if (!training() && !document.hidden && ms - last > 30) { last = ms; for (const a of anims) if (a.c.isConnected) paintGuru(a.c, a.mv, a.view, calm.matches ? 0.6 : ms / 1000); }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// ---------------- navigation ----------------
const TABS = [['home', 'होम', 'home'], ['lib', 'लाइब्रेरी', 'lib'], ['prog', 'प्रगति', 'prog'], ['set', 'सेटिंग', 'set']];
let stack = [{ s: 'home' }], sheet = null;
const cur = () => stack[stack.length - 1];
function show(push) {
  const { s, a } = cur(); closeSheet();
  const full = !TABS.some(t => t[0] === s);
  app.className = full ? 'full' : ''; nav.hidden = full;
  nav.firstElementChild.innerHTML = TABS.map(([id, l, ic]) => `<button data-tab="${id}"${id === s ? ' aria-current="page"' : ''}>${svg(ic)}${l}</button>`).join('');
  app.innerHTML = SCREENS[s](a); anims = []; setupCanvases(app); if (AFTER[s]) AFTER[s](a);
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
const topBar = (title) => `<div class="top"><button class="back" data-back aria-label="वापस">${svg('back')}</button><h1>${title}</h1></div>`;
const press = (on) => ` aria-pressed="${!!on}"`;
function levelSeg() { return `<div class="seg">${LEVELS.map(l => `<button data-level="${l.n}"${press(l.n === level())}>${l.hi}</button>`).join('')}</div>`; }
const LEVEL_NOTE = ['नई शुरुआत: आसान मूव, 2 सेट', 'रोज़ की आदत: पूरे मूव, 3 सेट', 'मज़बूत पकड़: 360 और सपाटे, 3 सेट', 'सबसे कठिन: कॉम्बो और फ़्लो, 4 सेट'];
const programRow = (p) => {
  const off = level() < (p.min || 1), t = off ? `${LEVELS[p.min - 1].hi} लेवल से` : mins(planSecs(buildProgram(p.id)));
  return `<button class="row${off ? ' off' : ''}" data-prog="${p.id}"><canvas data-mv="${p.face}" data-still="${p.face === 'surya' ? 0 : 0.9}"></canvas><span class="b"><b>${p.hi}</b><span class="mut sm">${p.desc}</span></span><span class="e">${t}</span></button>`;
};
const moveRow = (mv, right) => `<button class="row" data-move="${mv.id}"><canvas data-mv="${mv.id}" data-still="${mv.id === 'surya' ? 0 : 0.9}"></canvas><span class="b"><b>${esc(mv.hi)}</b><span class="mut sm">${esc(mv.name)}</span></span><span class="e">${right}</span></button>`;

const SCREENS = {
  gate: () => `<div class="gate"><canvas data-mv="gada_360"></canvas>
    <h1>अखाड़ा</h1><p class="mut">उस्ताद सिखाएगा, कैमरा गिनेगा।</p>
    <ul><li>यह ऐप 18 साल से बड़ों के लिए है।</li><li>गदा, मुगदर और समतोला भारी होते हैं। घुमाते समय बच्चे और जानवर दूर रखो, पंखा बंद रखो।</li><li>कोई बीमारी, चोट या दर्द है तो पहले डॉक्टर से पूछो। तेज़ दर्द या चक्कर आए तो तुरंत रुको।</li><li>कैमरे की तस्वीर फ़ोन से बाहर नहीं जाती।</li></ul>
    <button class="btn" data-ok18>मैं 18+ हूँ, शुरू करो</button><p style="text-align:center;margin-top:12px"><a href="privacy.html" data-page>प्राइवेसी पॉलिसी</a></p></div>`,

  home: () => {
    const P = suggested(), plan = buildProgram(P.id), n = streak(), pains = recentPain();
    return `<div class="top"><h1>अखाड़ा</h1>${n > 1 ? `<span class="mut">${n} दिन की लय</span>` : ''}</div>
    <section class="hero"><canvas data-mv="${P.face}"></canvas><div class="t"><p>आज की कसरत</p><h1>${P.hi}</h1><p>${plan.main} मूव, करीब ${mins(planSecs(plan))}</p><p>${eqHi(P.eq)}</p></div>
      <button class="btn" data-start="${P.id}">शुरू करो</button></section>
    ${pains.length ? `<div class="note"><p>${pains.map(painHi).join(', ')} में दर्द बताया था, इसलिए उसके मूव हटे हुए हैं।</p><button data-painok>अब ठीक है</button></div>` : ''}
    ${canLevelUp() ? `<div class="note"><p>पिछली 5 कसरतों का फ़ॉर्म बढ़िया रहा। ${LEVELS[level()].hi} लेवल आज़माओ?</p><button data-level="${level() + 1}">हाँ</button></div>` : ''}
    <h2>लेवल</h2>${levelSeg()}<p class="mut sm" style="margin-top:8px">${LEVEL_NOTE[level() - 1]}</p>
    <h2>बिना सामान</h2><div class="list">${PROGRAMS.filter(p => p.eq === 'none').map(programRow).join('')}</div>
    <h2>सामान के साथ</h2><div class="list">${PROGRAMS.filter(p => p.eq !== 'none').map(programRow).join('')}</div>
    <a class="btn txt" style="margin-top:14px;text-decoration:none" href="guide.html" data-page>ऐप कैसे इस्तेमाल करें</a>`;
  },

  program: (id) => {
    const P = programOf(id), off = level() < (P.min || 1), plan = buildProgram(id), main = plan.items.filter(x => !x.warm);
    return `${topBar(P.hi)}<div class="stage"><canvas data-mv="${P.face}"></canvas></div>
    <p style="margin:12px 0">${P.desc}। करीब ${mins(planSecs(plan))}, ${eqHi(P.eq)}।</p>
    ${off ? `<div class="note"><p>यह ${LEVELS[P.min - 1].hi} लेवल से शुरू होता है। पहले हल्के क्लब या बिना सामान वाली कसरत से पकड़ बनाओ।</p></div><button class="btn sec" data-level="${P.min}">${LEVELS[P.min - 1].hi} लेवल चुनो</button>`
      : `<button class="btn" data-start="${id}">शुरू करो</button>`}
    ${plan.skipped.length ? `<p class="mut sm" style="margin-top:10px">दर्द की वजह से हटे: ${plan.skipped.map(k => MOVES[k].hi).join(', ')}</p>` : ''}
    <h2>इसमें क्या है</h2><div class="list"><div class="row"><span class="b"><b>वार्म-अप</b><span class="mut sm">गर्दन, कंधे, कलाई, कमर, टखने</span></span><span class="e">3 मिनट</span></div>
    ${main.map(x => moveRow(x.mv, `${x.sets > 1 ? x.sets + ' × ' : ''}${amount(x.mv, x.target)}`)).join('')}
    <div class="row"><span class="b"><b>कूल-डाउन</b><span class="mut sm">हल्का खिंचाव</span></span><span class="e">1 मिनट</span></div></div>`;
  },

  lib: (sec = 'desi') => {
    const S0 = SECTIONS.find(s => s.id === sec), list = movesIn(sec).filter(m => m.id !== 'cool_stretch').sort((a, b) => a.lvl - b.lvl);
    return `<div class="top"><h1>सारे मूव</h1></div><div class="chips">${LIB_ORDER.map(k => SECTIONS.find(s => s.id === k)).map(s => `<button data-sec="${s.id}"${press(s.id === sec)}>${s.hi.replace(/ \(.*/, '')}</button>`).join('')}</div>
    ${sec === 'dakshin' ? '<p class="mut sm" style="margin-bottom:10px">स्रोत: Om Shiva Yoga का Karlakattai पेज और Wikipedia "Indian club"।</p>' : ''}
    <div class="list" aria-label="${S0.name}">${list.map(m => moveRow(m, LEVELS[m.lvl - 1].hi)).join('')}</div>`;
  },

  move: ({ id, view }) => {
    const mv = MOVES[id], both = hasView(mv, 'front') && hasView(mv, 'side'), v = view || mv.view, lv = Math.max(level(), mv.lvl);
    const bad = mv.mistakes || (mv.det && mv.det.faults ? mv.det.faults.map(f => f.hi) : []), hard = mv.lvl > level();
    const n = mv.offCam ? 1800 : repsFor(mv, lv), sets = mv.offCam || mv.group ? 1 : setsFor(level());
    return `${topBar(esc(mv.hi))}<div class="stage"><canvas data-mv="${id}" data-view="${v}"></canvas></div>${both ? `<div class="seg" style="margin-top:10px"><button data-view="front"${press(v === 'front')}>सामने</button><button data-view="side"${press(v === 'side')}>साइड</button></div>` : ''}
    <p style="margin:12px 0">${eqHi(mv.eq)}, ${sets > 1 ? sets + ' सेट, ' : ''}${amount(mv, n)}। ${mv.offCam ? 'बाहर जाकर करो।' : mv.mode === 'timer' ? 'टाइमर के साथ, उस्ताद को देखकर करो।' : 'कैमरा गिनेगा, आधा रेप नहीं गिना जाएगा।'}</p>
    ${hard ? `<div class="note"><p>यह ${LEVELS[mv.lvl - 1].hi} लेवल का मूव है और आपका लेवल ${LEVELS[level() - 1].hi} है। पहले बिना वज़न के, धीरे सीखो।</p></div>` : ''}
    <button class="btn" data-startmv="${id}">यह मूव करो</button>
    <h2>कैसे करें</h2><ol class="steps">${mv.steps.map(s => `<li>${esc(s.hi)}</li>`).join('')}</ol>
    <dl>${[['साँस', mv.breath], ['कैमरे के लिए', mv.offCam ? '' : mv.standHi], ['आसान करना हो', mv.easier], ['कठिन करना हो', mv.harder], ['मांसपेशियाँ', [...mv.mus.p, ...mv.mus.s].map(k => (MUSCLES[k] || { hi: k }).hi).join(', ')]].filter(x => x[1] && x[1] !== '—').map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
    ${bad.length ? `<h2>ये गलतियाँ मत करो</h2><ul class="plain">${bad.slice(0, 4).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}
    ${mv.source ? `<p class="mut sm" style="margin-top:14px">स्रोत: ${esc(mv.source)}</p>` : ''}`;
  },

  prog: () => {
    const ss = AK.sessions, m0 = weekStart(), days = [0, 1, 2, 3, 4, 5, 6].map(i => { const d = new Date(m0); d.setDate(m0.getDate() + i); return d; }), done = new Set(ss.map(s => s.d));
    if (!ss.length) return `<div class="top"><h1>प्रगति</h1></div><p style="margin:8px 0 18px">पहली कसरत के बाद यहाँ दिन, फ़ॉर्म और चली हुई मांसपेशियाँ दिखेंगी।</p><button class="btn" data-start="${suggested().id}">आज की कसरत शुरू करो</button>`;
    const f = formOf(ss.slice(-10)), reps = ss.reduce((t, s) => t + Object.values(s.moves).reduce((u, x) => u + x.sets.reduce((v, q) => v + (q.timer || q.hold >= 1 ? 0 : q.reps || 0), 0), 0), 0);
    return `<div class="top"><h1>प्रगति</h1></div>
    <div class="stats"><div><b>${ss.length}</b><span class="mut">कसरत</span></div><div><b>${ss.reduce((a, s) => a + s.mins, 0)}</b><span class="mut">मिनट</span></div><div><b>${reps}</b><span class="mut">रेप</span></div>${f != null ? `<div><b>${Math.round(f * 100)}%</b><span class="mut">फ़ॉर्म</span></div>` : ''}</div>
    <h2>यह हफ़्ता</h2><div class="week">${days.map((d, i) => `<span>${['सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि', 'रवि'][i]}<i class="${done.has(today(d)) ? 'on' : ''}${today(d) === today() ? ' now' : ''}">${d.getDate()}</i></span>`).join('')}</div>
    <h2>इस हफ़्ते चली मांसपेशियाँ</h2><div class="map"><canvas id="map"></canvas></div><p class="key">${[['p', 'ज़्यादा'], ['s', 'मध्यम'], ['t', 'हल्का']].map(([k, l]) => `<span><i style="background:rgb(${ROLE_COL[k]})"></i>${l}</span>`).join('')}</p><p class="mut sm" style="text-align:center">मूव के हिसाब से अंदाज़ा, नापा हुआ नहीं।</p>
    <h2>पिछली कसरतें</h2><div class="list">${ss.slice(-20).reverse().map(s => { const q = formOf([s]); return `<div class="row"><span class="b"><b>${esc(s.name || '')}</b><span class="mut sm">${new Date(s.t).toLocaleDateString('hi-IN', { day: 'numeric', month: 'long' })}${s.stopped ? ', बीच में रोकी' : ''}</span></span><span class="e">${s.mins} मिनट${q != null ? `<br>फ़ॉर्म ${Math.round(q * 100)}%` : ''}</span></div>`; }).join('')}</div>`;
  },

  set: () => {
    const seg = (key, val, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${key}" data-val="${v}"${press(String(val) === String(v))}>${l}</button>`).join('')}</div>`;
    return `<div class="top"><h1>सेटिंग</h1></div>
    <div class="set"><h3>लेवल</h3>${levelSeg()}</div>
    <div class="set"><h3>उस्ताद की आवाज़</h3>${seg('mute', AK.mute, [[false, 'चालू'], [true, 'बंद']])}${canSpeak() ? '<button class="btn txt" data-say>आवाज़ सुनकर देखो</button>' : '<p class="mut sm" style="margin-top:8px">इस फ़ोन में हिंदी आवाज़ नहीं मिली। फ़ोन की Settings में "Text-to-speech" खोलकर हिंदी आवाज़ डाउनलोड करो।</p>'}</div>
    <div class="set"><h3>बीप और घंटी</h3>${seg('sound', S.sound, [[true, 'चालू'], [false, 'बंद']])}</div>
    <div class="set"><h3>कैमरा</h3>${seg('cam', AK.cam, [['user', 'आगे वाला'], ['environment', 'पीछे वाला']])}<p class="mut sm" style="margin-top:8px">पीछे वाला तब चुनो जब फ़ोन की स्क्रीन TV पर दिख रही हो।</p></div>
    <div class="set"><h3>कैमरे की समझ</h3>${seg('model', AK.model, [['auto', 'अपने आप'], ['lite', 'तेज़'], ['full', 'बारीक']])}<p class="mut sm" style="margin-top:8px">कसरत अटक-अटक कर चले तो "तेज़" चुनो।</p></div>
    <div class="set"><h3>रंगीन टेप से नोक पकड़ना</h3><div class="swatches"><button data-set="marker" data-val=""${press(!AK.marker)}>बंद</button>${Object.entries(MARKER_COLORS).map(([k, v]) => `<button data-set="marker" data-val="${k}"${press(AK.marker === k)}><i style="background:${v.col}"></i>${v.hi}</button>`).join('')}</div><p class="mut sm" style="margin-top:8px">गदा या क्लब की नोक पर चमकीला टेप लपेटो, उसका पूरा रास्ता स्क्रीन पर दिखेगा।</p></div>
    <div class="list" style="margin-top:18px"><a class="row" style="color:inherit;text-decoration:none" href="guide.html" data-page><span class="b"><b>ऐप कैसे इस्तेमाल करें</b></span></a><a class="row" style="color:inherit;text-decoration:none" href="privacy.html" data-page><span class="b"><b>प्राइवेसी पॉलिसी</b></span></a></div>
    <button class="btn bad" style="margin-top:18px" data-wipe>सारा डेटा मिटाओ</button>
    <p class="mut sm" style="margin-top:16px">अखाड़ा ${VERSION}। यह मेडिकल डिवाइस नहीं है और डॉक्टर या कोच की जगह नहीं लेता। सारा डेटा इसी फ़ोन पर रहता है।</p>`;
  },
};
const LIB_ORDER = ['desi', 'uttar', 'clubs', 'gada', 'mudgar', 'samtola', 'dakshin', 'modern', 'recovery'];
const AFTER = {
  prog: () => {
    const c = document.getElementById('map'); if (!c) return;
    const dpr = Math.min(2.5, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; c.width = w * dpr; c.height = h * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr); const roles = rolesOf(weekLoad());
    drawBody(g, w * 0.3, 6, h - 12, { view: 'front', roles }); drawBody(g, w * 0.7, 6, h - 12, { view: 'back', roles });
  },
};

// ---------------- starting a workout ----------------
let pending = null; // (camera) => plan
function askStart(make, title) {
  pending = make;
  const p = make(true), side = p.items.some(x => !x.warm && x.mv.view === 'side' && !x.mv.offCam), offCam = p.items.every(x => x.mv.offCam);
  if (offCam) return go(false);
  openSheet(`<h1>${title}: फ़ोन ऐसे रखो</h1><ol class="steps"><li>फ़ोन को आड़ा करके कमर की ऊँचाई पर टिकाओ, स्क्रीन आपकी तरफ़।</li><li>ढाई मीटर पीछे खड़े हो, सिर से पैर तक दिखो।</li>${side ? '<li>ज़मीन वाले मूव में फ़ोन नीचे रखकर उसके सामने साइड से आओ। उस्ताद बताएगा कब।</li>' : ''}<li>रोकना हो तो लाल STOP दबाओ, या उस पर हाथ रखे रहो।</li></ol>
    <button class="btn" style="margin-top:14px" data-go="1">कैमरे के साथ शुरू</button><button class="btn sec" data-go="0">बिना कैमरे, सिर्फ़ टाइमर</button><button class="btn txt" data-close>वापस</button>`);
}
function go(camera) {
  const make = pending; closeSheet(); if (!make) return;
  startWorkout({
    plan: make(camera), camera,
    onExit: (done) => { if (done) { stack = [{ s: 'prog' }]; show(true); } else refresh(); },
    onNoCamera: (why) => {
      const T = { denied: ['कैमरे की इजाज़त नहीं मिली', `गिनती के लिए कैमरा चाहिए। ${inApp ? 'सेटिंग में Permissions खोलकर Camera को Allow करो।' : 'ब्राउज़र में इस पेज को कैमरे की इजाज़त दो।'}`], camera: ['कैमरा नहीं खुला', 'कोई और ऐप कैमरा इस्तेमाल कर रहा हो तो उसे बंद करके फिर कोशिश करो।'], ai: ['कैमरे वाली गिनती नहीं चल पाई', inApp ? 'Play Store में "Android System WebView" अपडेट करके फिर कोशिश करो।' : 'ब्राउज़र अपडेट करके फिर कोशिश करो।'] }[why];
      refresh();
      openSheet(`<h1>${T[0]}</h1><p style="margin-bottom:16px">${T[1]}</p><button class="btn" data-go="1">फिर कोशिश करो</button><button class="btn sec" data-go="0">बिना कैमरे, टाइमर से करो</button>${why === 'denied' && inApp ? '<button class="btn sec" data-perm>फ़ोन की सेटिंग खोलो</button>' : ''}<button class="btn txt" data-close>वापस</button>`);
    },
  });
}

// ---------------- taps ----------------
document.addEventListener('click', (e) => {
  const b = e.target.closest('button,a[data-page]');
  if (!b) { if (e.target === sheet) closeSheet(); return; }
  const d = b.dataset;
  if ('back' in d) back();
  else if ('close' in d) closeSheet();
  else if (d.tab) { stack = [{ s: d.tab }]; show(true); }
  else if ('ok18' in d) { AK.ok18 = true; saveAK(); stack = [{ s: 'home' }]; show(true); }
  else if (d.level) { setLevel(+d.level); refresh(); }
  else if ('painok' in d) { clearPain(); refresh(); }
  else if (d.prog) open('program', d.prog);
  else if (d.move) open('move', { id: d.move });
  else if (d.view) { cur().a.view = d.view; refresh(); }
  else if (d.sec) { const x = app.querySelector('.chips').scrollLeft; cur().a = d.sec; show(true); app.querySelector('.chips').scrollLeft = x; }
  else if (d.start) { const P = programOf(d.start); askStart((camera) => buildProgram(P.id, { camera }), P.hi); }
  else if (d.startmv) { const mv = MOVES[d.startmv]; askStart((camera) => buildSingle(mv.id, { camera }), mv.hi); }
  else if (d.go) go(d.go === '1');
  else if ('perm' in d) openAppSettings();
  else if ('say' in d) speak('शाबाश पहलवान! आवाज़ आ रही है।');
  else if (d.set) {
    const v = d.val;
    if (d.set === 'mute') AK.mute = v === 'true'; else if (d.set === 'marker') AK.marker = v || null; else if (d.set === 'cam') AK.cam = v; else if (d.set === 'model') { AK.model = v; forgetGpuCrash(); }
    else if (d.set === 'sound') { S.sound = v === 'true'; saveSettings(); }
    saveAK(); refresh();
  } else if ('wipe' in d) openSheet('<h1>सारा डेटा मिटाएँ?</h1><p style="margin-bottom:16px">कसरत का रिकॉर्ड और सेटिंग हमेशा के लिए मिट जाएँगे।</p><button class="btn sec" data-close>रहने दो</button><button class="btn bad" data-wipeyes>हाँ, मिटाओ</button>');
  else if ('wipeyes' in d) { wipeAK(); location.reload(); }
});
if (!AK.ok18) stack = [{ s: 'gate' }];
show(true);
window.__ak = { AK, _test, MOVES, PROGRAMS, get screen() { return cur().s; } };
