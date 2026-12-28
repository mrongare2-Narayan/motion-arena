// Akhada – the live training session. For every exercise the Ustad walks you through:
//   1 PICK (equipment picture + voice) → 2 SPACE CHECK → 3 CALIBRATE (body outline, live hints) → 4 DEMO (front + side)
//   → 5 FOLLOW ME (ghost Ustad on your video, glowing arrows, steps light up green) → 6 PLAY (countdown, reps, sets, rest)
// Runs inside train.js: { update, draw, key, over, scores, finish, drawSummary }.
import { _t, isEn } from './i18n.js';
import { W, H, S, clamp, txt, ptxt, rrect, sfx } from './engine.js';
import { ready3d, drawMove3d, Heat, info3d } from './body3d.js';
import { linesOf, totals, num, TIMER_SPEED, kgOf } from './log.js';
import { solve, poseAt, drawGuru, drawEquip, EQUIP, cycleSecs, equipTip } from './guru.js';
import { frameSet, hasView } from './moves.js';
import { PhaseCounter, akFeats } from './detect.js';
import { Voice, SetCoach, numHi } from './ustad.js';
import { AK, saveAK, saveSession, logPain, PAIN_NAMES } from './plan.js';
import { MarkerTracker, MARKER_COLORS } from './marker.js';
import { bgAkhada, woodPanel, glowArrow, fixArrow, stars, starsOf, bubble, SAFFRON, GOOD, BAD, CREAM } from './theme.js';

const BONES = [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [23, 24], [11, 23], [12, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
const KQ = { good: [_t('शाबाश ✓'), GOOD], ok: [_t('गिना ✓ (टिप)'), '#ffe066'], partial: [_t('आधा ✗'), '#ffb347'], bad: [_t('नहीं गिना ✗'), BAD], unsafe: [_t('ख़तरा ⚠'), '#ff2020'], fast: [_t('बहुत तेज़ ✗'), BAD] };
const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const LIVE = { x: 16, y: 96, w: 830, h: 608 };
const RP = { x: 860, y: 166, w: 404, h: 538 };

export function akhadaSession(ctx, plan, opt = {}) {
  const p = ctx.players[0], items = plan.items;
  const voice = new Voice();
  // ---------------- the 3D coach: does the move in a box of the screen; his working muscles heat up ----------------
  const men = {}, spin = { yaw: 0, pitch: 0, go: 0, auto: false, used: false }; // spin: how far the user has turned him with a finger (train.js)
  function man(g, key, m, t, x, y, w, h, o = {}) { // returns the solved pose (with .step), or null when 3D is not available
    if (!ready3d()) return null; const c = men[key] = men[key] || { heat: new Heat(), at: -1, cv: document.createElement('canvas') };
    if (c.id !== m.id) { c.id = m.id; c.heat = new Heat(); c.at = -1; }
    const gap = S.hiQ ? 1 / 32 : 1 / 14, W1 = Math.round(w), H1 = Math.round(h); // drawn less often than the camera picture, to leave the phone time for the AI
    if (c.at < 0 || Math.abs(clock - c.at) >= gap || c.cv.width !== W1) { if (c.cv.width !== W1 || c.cv.height !== H1) { c.cv.width = W1; c.cv.height = H1; } const q = c.cv.getContext('2d'); q.clearRect(0, 0, W1, H1); c.S = drawMove3d(q, m, 0, 0, W1, H1, 1, { t, heat: o.still ? {} : c.heat, trail: true, floor: [0.45, 0.22, 0.12, 0.5], ...o, yaw: (o.yaw ?? info3d.yaw(m.id)) + spin.yaw, pitch: 8 + spin.pitch }); c.at = clock; }
    if (!c.S) return null; g.drawImage(c.cv, x, y); return c.S;
  }
  const G = { scores: [0], over: false, noBest: true, noSkip: true, freeCursor: true };
  const rec = { day: plan.day ? plan.day.id : 'single', name: plan.day ? plan.day.thi : '', moves: {}, secs: 0, lv: plan.lv };
  let idx = -1, si = 0, phase = 'intro', pt = 0, clock = 0, total = 0, active = 0;
  let cnt = null, coach = null, cal = { okT: 0, hints: [] }, spaceOK = false, lastEq = null, seenDemo = new Set(), followK = -1;
  let flash = null, lastSet = null, paused = '', pauseT = 0, pickOK = 0, bothUpT = 0, demoSaid = -1, stopPick = null, result = null, holdSaid = -1, timerCue = -1, ownSaid = false;
  let luma = 128, lumaT = 0;
  let line = { text: '', t: -9 }; // what the Ustad said last (shown in his speech bubble)
  voice.onLine = (text) => { line = { text, t: clock }; };
  const marker = AK.marker && ctx.video ? new MarkerTracker(AK.marker) : null;
  const trail = { l: [], r: [] };
  const it = () => items[idx];
  const mv = () => it().mv;
  const camOK = () => !!ctx.video;
  const isTimer = (m = mv()) => m.mode === 'timer' || m.kind === 'timer';
  const isHold = (m = mv()) => m.kind === 'hold';

  // ---------------- flow ----------------
  function next() {
    idx++; si = 0; spin.yaw = spin.pitch = spin.go = 0;
    if (idx >= items.length) return finish();
    const m = mv();
    if (m.swing && !spaceOK) return go('space');
    if (m.offCam) return go('play');
    if (m.eq !== lastEq) return go('pick');
    return go(needCal() ? 'calib' : afterCal());
  }
  const needCal = () => !it().warm || idx === 0 || (items[idx - 1] && items[idx - 1].mv.view !== mv().view);
  function afterCal() { const m = mv(); if (!seenDemo.has(m.id) && !it().warm) return 'demo'; if (!isTimer(m) && !seenDemo.has(m.id + ':f') && !it().warm) return 'follow'; return 'count'; }
  function go(ph) {
    phase = ph; pt = 0; pickOK = 0; bothUpT = 0; G.freeCursor = ph !== 'play' && ph !== 'count' && ph !== 'rest';
    const m = idx >= 0 && idx < items.length ? mv() : null;
    if (ph === 'space') voice.say(_t('पहले जगह देखो। ढाई मीटर खाली जगह, पंखा बंद और पहुँच से दूर, आसपास कोई बच्चा या जानवर नहीं। ठीक है तो OK दबाओ या दोनों हाथ ऊपर करो।'), 4, { gap: 0, ttl: 20 });
    if (ph === 'pick' && m) {
      voice.say(m.pickHi || _t('सामान तैयार करो'), 4, { gap: 0, ttl: 15 });
      if (m.eq !== 'none' && lastEq == null) voice.say(_t('कंधे, कोहनी या कमर में तेज़ दर्द हो तो तुरंत रुक जाओ, लाल STOP दबाओ।'), 4, { gap: 0, ttl: 20 });
      else if (spaceOK && m.swing && lastEq && lastEq !== m.eq) voice.say(_t('जगह अब भी खाली है ना? पंखा बंद?'), 4, { gap: 0, ttl: 15 });
    }
    if (ph === 'calib' && m) voice.say(m.standHi || _t('कैमरे के सामने खड़े हो जाओ, पूरा शरीर दिखे।'), 4, { gap: 0, ttl: 12 });
    if (ph === 'demo' && m) { demoSaid = -1; voice.say(voice.call(_t`अब ${m.hi}। ध्यान से देखो।`), 4, { gap: 0 }); }
    if (ph === 'follow' && m) { followK = -1; cnt = new PhaseCounter(m.det); voice.say(voice.call(_t('अब मेरे साथ धीरे-धीरे करो। हरा होता जाएगा।')), 4, { gap: 0 }); }
    if (ph === 'count' && m) {
      const tg = it().target;
      voice.say(isTimer(m) || isHold(m) ? _t`${m.hi}, ${tg >= 60 ? Math.round(tg / 60) + _t(' मिनट') : tg + _t(' सेकंड')}।` : _t`${m.hi}। सेट ${numHi(si + 1)}, ${numHi(tg)} बार।`, 3, { gap: 0 });
    }
    if (ph === 'play' && m) startSet();
    if (ph === 'rest') { voice.say(voice.call(lastSet && lastSet.form >= 0.8 ? _t('शाबाश! आराम करो, पानी पी लो।') : _t('सेट पूरा। आराम करो, साँस लो।')), 2, { gap: 0 }); }
  }
  function startSet() {
    const m = mv(), t = it();
    cnt = isTimer(m) ? null : new PhaseCounter(m.det);
    if (cnt && cal.base) Object.assign(cnt.base, cal.base);
    coach = new SetCoach(voice, t.target, { tempo: m.tempo || 2.5, allowExtra: !t.light && !plan.easy && !m.slow });
    holdSaid = -1; timerCue = -1; active = 0; ownSaid = false; sfx('go');
    voice.say(voice.call(_t('शुरू!')), 3, { gap: 0, ttl: 1.5 });
    if (m.altDir && t.dir) voice.say(t.dir > 0 && si % 2 === 0 || t.dir < 0 && si % 2 === 1 ? _t('इस सेट में दाएँ कंधे से शुरू करो') : _t('इस सेट में बाएँ कंधे से शुरू करो'), 3, { gap: 0 });
  }
  const setDir = () => { const t = it(); return (t.dir || 1) * (si % 2 === 0 ? 1 : -1); };
  function endSet(skipped) {
    const m = mv(), t = it();
    if (!isTimer(m) && cnt) {
      const sm = cnt.summary(); sm.target = t.target; sm.secs = pt; sm.extra = Math.max(0, sm.reps - t.target);
      if (!(skipped && !sm.att && sm.hold < 1)) (rec.moves[m.id] = rec.moves[m.id] || { sets: [] }).sets.push(isHold(m) ? { ...sm, reps: Math.round(sm.hold), form: sm.form } : sm);
      lastSet = sm; G.scores[0] += sm.pts;
    } else { lastSet = { form: 1, reps: 0, timer: true }; (rec.moves[m.id] = rec.moves[m.id] || { sets: [] }).sets.push({ reps: 0, form: 1, target: 0, secs: pt, timer: true }); }
    si++;
    if (si < t.sets) go('rest');
    else if (t.rest && idx < items.length - 1 && !t.warm) { go('rest'); }
    else next();
  }
  function finish(stopped) {
    if (G.over) return;
    G.over = true; G.stopped = !!stopped; phase = 'done'; rec.secs = total; rec.stopped = !!stopped;
    const did = Object.values(rec.moves).some(x => x.sets.some(q => q.att || q.hold >= 1 || q.timer));
    result = did ? saveSession(rec) : null;
    voice.say(voice.call(stopped ? _t('ठीक है, आज यहीं रुकते हैं। आराम करो।') : _t('आज की कसरत पूरी! जय बजरंगबली। शाबाश पहलवान!')), 3, { gap: 0 });
    sfx('win');
  }
  Object.defineProperty(G, 'view', { get: () => ({ phase, yaw: spin.yaw, pitch: spin.pitch }) });
  G.turn = (dx, dy) => { if (!ready3d()) return; spin.used = true; spin.auto = false; spin.yaw -= dx * 0.5; spin.pitch = clamp(spin.pitch + dy * 0.25, -18, 72); };
  G.hush = () => voice.stop();
  G.reps = () => (cnt ? cnt.reps : 0);
  G.finish = () => { if (phase === 'play' && pt > 3) endSet(); finish(true); };
  G.stop = () => { voice.stop(); voice.say(_t('रुक गए। दर्द है तो बताओ।'), 5, { gap: 0 }); stopPick = null; go('stop'); };
  G.key = (a) => {
    if (G.over) return false;
    if (phase === 'stop') { if (a === 'ok' || a === 'right') { finish(true); } return true; }
    if (a === 'ok' || a === 'right') {
      sfx('select');
      if (phase === 'space') { spaceOK = true; go(mv().offCam ? 'play' : 'pick'); }
      else if (phase === 'pick') { lastEq = mv().eq; go(needCal() ? 'calib' : afterCal()); }
      else if (phase === 'calib') go(afterCal());
      else if (phase === 'demo') { seenDemo.add(mv().id); go(afterCal()); }
      else if (phase === 'follow') { seenDemo.add(mv().id + ':f'); go('count'); }
      else if (phase === 'count') go('play');
      else if (phase === 'play') endSet(true);
      else if (phase === 'rest') { if (si < it().sets) go('count'); else next(); }
      return true;
    }
    if (a === 'up') { voice.toggleMute(); return true; }
    return false;
  };

  next();

  // ---------------- per-frame logic ----------------
  function calibrate(dt) {
    const m = mv(), hints = [];
    if (!p.present || !p.f) { hints.push(_t('कैमरे के सामने आओ, पूरा शरीर दिखे')); cal.okT = 0; cal.hints = hints; return; }
    const lm = p.lm, f = p.f, T = f.T, v = (k) => lm[k].v;
    const ankY = Math.max(lm[27].y, lm[28].y), topY = lm[0].y - 0.55 * T, height = (ankY - topY) / H;
    if (v(27) < 0.5 || v(28) < 0.5 || ankY > H * 0.98) hints.push(_t('थोड़ा पीछे जाओ – पैर नहीं दिख रहे'));
    else if (topY < H * 0.02 || (m.swing && lm[0].y - 1.0 * T < 0)) hints.push(_t('थोड़ा पीछे जाओ – सिर के ऊपर जगह चाहिए'));
    else if (height > 0.95) hints.push(_t('थोड़ा पीछे जाओ'));
    else if (height < 0.48) hints.push(_t('थोड़ा आगे आओ'));
    if (v(0) < 0.5) hints.push(_t('चेहरा कैमरे की तरफ़ रखो'));
    if (v(15) < 0.5 || v(16) < 0.5) hints.push(_t('दोनों हाथ दिखाओ'));
    const cx = f.hm.x / W; if (cx < 0.25) hints.push(_t('थोड़ा दाएँ आओ – बीच में')); else if (cx > 0.75) hints.push(_t('थोड़ा बाएँ आओ – बीच में'));
    if (camOK() && luma < 55) hints.push(_t('रोशनी कम है – लाइट जलाओ'));
    const mm = akFeats(p);
    if (m.view === 'side' && mm.view !== 'side') hints.push(_t('कैमरे की तरफ़ साइड से खड़े हो'));
    if (m.view === 'front' && mm.view !== 'front') hints.push(_t('कैमरे की तरफ़ मुँह करके खड़े हो'));
    const conf = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].reduce((a, k) => a + v(k), 0) / 13;
    if (conf < 0.6 && !hints.length) hints.push(_t('कैमरा साफ़ नहीं देख पा रहा – रोशनी या दूरी ठीक करो'));
    cal.hints = hints; cal.conf = conf;
    if (hints.length) { cal.okT = 0; voice.say(voice.call(hints[0], 0.4), 4, { key: 'cal', gap: 3.5 }); return; }
    cal.okT += dt;
    cal.base = { thV: mm.thighV, shY: f.sm.y / T };
    if (cal.okT > 1.3) { sfx('good'); voice.say(voice.call(_t('बढ़िया, एकदम सही जगह!'), 0.7), 3, { gap: 0 }); go(afterCal()); }
  }
  function sampleLuma() {
    if (!ctx.video || ctx.video.readyState < 2) return;
    try {
      const c = sampleLuma.c || (sampleLuma.c = Object.assign(document.createElement('canvas'), { width: 32, height: 18 }));
      const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(ctx.video, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      luma = s / (d.length / 4);
    } catch (e) { }
  }
  G.update = (dt) => {
    clock += dt; voice.tick(dt);
    if (spin.auto) spin.yaw += 40 * dt; if (spin.go) { const q = Math.abs(spin.go) < 0.5 ? spin.go : spin.go * Math.min(1, dt * 9); spin.yaw += q; spin.go -= q; }
    if (G.over) return;
    total += dt;
    if (clock - lumaT > 0.7) { lumaT = clock; sampleLuma(); }
    // hand trails (swing trail)
    if (p.present) for (const s of ['l', 'r']) { const w = p.lm[s === 'l' ? 15 : 16]; if (w.v > 0.5) trail[s].push({ x: w.x, y: w.y, t: clock }); }
    for (const s of ['l', 'r']) while (trail[s].length && clock - trail[s][0].t > 0.7) trail[s].shift();
    if (marker && p.present) marker.update(ctx.video, dt, [p.lm[15], p.lm[16]].map(q => ({ x: q.x / W, y: q.y / H })));
    // pauses: person out of frame, or someone else walks in while equipment is swinging
    const m = idx < items.length ? mv() : null;
    const others = ctx.others ? ctx.others() : 0;
    const needBody = m && !m.offCam && (phase === 'play' || phase === 'follow');
    let why = '';
    if (needBody && !p.present) why = 'body';
    else if (m && m.swing && (phase === 'play' || phase === 'follow') && others > 0) why = 'others';
    if (why) { pauseT += dt; if (pauseT > 0.4 && paused !== why) { paused = why; voice.say(why === 'others' ? _t('रुको! कोई पास आ गया है। स्विंग बंद करो।') : voice.call(_t('कैमरे के सामने आओ। गिनती रुकी है।')), why === 'others' ? 5 : 4, { gap: 0 }); } }
    else { pauseT = 0; if (paused) { paused = ''; voice.say(voice.call(_t('चलो, फिर से शुरू।')), 3, { gap: 0 }); } }
    if (paused) return;
    pt += dt;
    switch (phase) {
      case 'space': if (bothUp(dt)) { spaceOK = true; sfx('good'); go(mv().offCam ? 'play' : 'pick'); } break;
      case 'pick': {
        // confirm: stand in the start position for 1.5 s (or OK / tap)
        if (p.present && m.det && m.det.phases && !isTimer(m)) { try { const mm = akFeats(p); pickOK = m.det.phases[0].test(mm, mm.side, { memo: {} }, cal.base || { thV: mm.thighV }) ? pickOK + dt : 0; } catch (e) { pickOK = 0; } }
        else if (p.present) pickOK = bothUpT > 0 ? pickOK : pickOK + dt * 0.25;
        if (pt > 2.5 && pickOK > 1.5) { lastEq = m.eq; sfx('good'); go(needCal() ? 'calib' : afterCal()); }
        break;
      }
      case 'calib': calibrate(dt); break;
      case 'demo': {
        const fr = frameSet(m, m.view), cyc = ready3d() ? Math.min(7, info3d.cycle(m.id) / 0.7) : cycleSecs(fr, 0.6), k = ready3d() ? info3d.pose(m.id, pt * 0.7).step : poseAt(fr, pt, 0.6, m.view).k;
        const si2 = stepIndexOfFrame(m, k);
        if (si2 !== demoSaid && m.steps && m.steps[si2]) { demoSaid = si2; voice.say(m.steps[si2].hi, 3, { gap: 0, ttl: 3 }); }
        if (pt > Math.max(9.5, cyc * 2 + 0.5)) { seenDemo.add(m.id); go(afterCal()); }
        break;
      }
      case 'follow': {
        cnt.update(p, dt, marker ? { mk: marker.pts } : undefined);
        const ev = cnt.events.splice(0);
        for (const e of ev) {
          if (e.type === 'phase') { sfx('coin'); const st = m.steps && m.steps[e.k]; if (st) voice.say(_t`हाँ! ${st.hi}`, 2, { gap: 0, ttl: 2 }); }
          if (e.type === 'rep' && (e.q === 'good' || e.q === 'ok')) { sfx('good'); voice.say(voice.call(_t('बिल्कुल सही! अब गिनती शुरू।')), 3, { gap: 0 }); seenDemo.add(m.id + ':f'); go('count'); return; }
          if (e.type === 'rep') voice.say(e.hi || _t('फिर से, धीरे'), 3, { gap: 2 });
          if (e.type === 'hint' && e.pri >= 4) voice.say(e.hi, 4, { key: 'fh' + e.id, gap: 4 });
          if (e.type === 'holdOn') { sfx('good'); voice.say(voice.call(_t('बिल्कुल सही! अब टाइमर शुरू।')), 3, { gap: 0 }); seenDemo.add(m.id + ':f'); go('count'); return; }
        }
        if (pt > 30) { seenDemo.add(m.id + ':f'); go('count'); }
        break;
      }
      case 'count': { const left = 3 - pt; if (Math.ceil(left) !== Math.ceil(left + dt) && left > 0) { sfx('tick'); voice.say(numHi(Math.ceil(left)), 2, { gap: 0, ttl: 0.9 }); } if (pt >= 3) go('play'); break; }
      case 'play': playStep(dt, m); break;
      case 'rest': {
        const t = it(), left = t.rest - pt;
        if (Math.abs(left - 5) < dt) voice.say(voice.call(si < t.sets ? _t('तैयार हो जाओ।') : _t('अगली कसरत की तैयारी।')), 2, { gap: 0 });
        if (left < 3.5 && Math.ceil(left) !== Math.ceil(left + dt)) sfx('tick');
        if (pt >= t.rest) { if (si < t.sets) go('count'); else next(); }
        break;
      }
    }
  };
  function bothUp(dt) {
    if (!p.present) { bothUpT = 0; return false; }
    const f = p.f, up = f.lw.y < f.nose.y - 0.2 * f.T && f.rw.y < f.nose.y - 0.2 * f.T;
    bothUpT = up ? bothUpT + dt : 0;
    return bothUpT > 1.5;
  }
  function stepIndexOfFrame(m, k) { const n = m.steps ? m.steps.length : 1, fr = frameSet(m, m.view); return m.det && m.det.sides && m.det.sides.length > 1 ? k % Math.max(1, fr.length / 2) % n : Math.min(n - 1, k); }
  function playStep(dt, m) {
    const t = it();
    if (m.offCam || isTimer(m)) {
      // guided timer mode: the Ustad shows the movement, cues each step, the clock runs
      if (!m.offCam && !p.present) return;
      const fr = frameSet(m, hasView(m, m.view) ? m.view : 'front'), k = poseAt(fr, pt, 0.8, m.view).k, sk = stepIndexOfFrame(m, k);
      if (sk !== timerCue && m.steps && m.steps[sk] && pt > 1.5) { timerCue = sk; voice.say(m.steps[sk].hi, 2, { key: 'tc' + sk, gap: Math.max(5, cycleSecs(fr, 0.8) * 1.5), ttl: 2.5 }); }
      const left = t.target - pt;
      if (!ownSaid && pt > t.target * 0.5 && left > 6) { ownSaid = true; const x = t.warm ? null : voice.own(); if (x) voice.say(x, 3, { gap: 0, ttl: 6 }); }
      if (Math.abs(left - 10) < dt && t.target > 20) voice.say(voice.call(_t('बस दस सेकंड')), 2, { gap: 0 });
      if (left <= 0) { sfx('good'); endSet(); }
      return;
    }
    cnt.update(p, dt, marker ? { mk: marker.pts } : undefined);
    const ev = cnt.events.splice(0);
    for (const e of ev) {
      if (e.type === 'rep') {
        flash = { ...e, t: clock };
        if (e.q === 'good' || e.q === 'ok') {
          sfx('rep');
          const w = p.lm[e.side === 'l' ? 15 : e.side === 'r' ? 16 : 0], q = mapPt(w);
          ctx.fx.burst(q.x, q.y, e.q === 'good' ? SAFFRON : '#ffe066', 22, 420); ctx.fx.text(`+${e.pts}`, q.x, q.y - 40, e.q === 'good' ? GOOD : '#ffe066', 36);
          if (cnt.st.combo >= 3 && cnt.st.combo % 3 === 0) ctx.fx.text(`🔥 COMBO ×${cnt.st.combo}`, LIVE.x + LIVE.w / 2, LIVE.y + 90, '#ffd23f', 40);
          if (m.altDir && e.dir && e.dir !== setDir()) voice.say(_t('इस सेट में दूसरी दिशा से'), 2, { key: 'dir', gap: 8 });
        } else sfx('bad');
        coach.onRep(e, cnt.reps);
      } else if (e.type === 'hint') {
        if (e.pri >= 5) voice.say(e.hi, 5, { key: 'h' + e.id, gap: 3 });
        else if (e.pri >= 4) voice.say(voice.call(e.hi, 0.4), 4, { key: 'h' + e.id, gap: 5 });
        else if (e.pri >= 2 && e.fault) voice.say(voice.call(e.hi, 0.4), 3, { key: 'f' + e.id, gap: 6, ttl: 2 });
      } else if (e.type === 'holdOff') voice.say(voice.call(m.det.into ? m.det.into.hi : _t('पोज़ में वापस आओ'), 0.6), 3, { key: 'holdoff', gap: 3 });
    }
    const inPos = p.present && !cnt.gateMsg && !cnt.lowConf;
    if (isHold(m)) {
      const left = Math.ceil(t.target - cnt.st.hold);
      if (!ownSaid && cnt.holding && cnt.st.hold > t.target * 0.5 && left > 11) { ownSaid = true; const x = voice.own(); if (x) voice.say(x, 3, { gap: 0, ttl: 4 }); }
      if (cnt.holding && left !== holdSaid && (left === 10 || left <= 3) && left > 0) { holdSaid = left; voice.say(left === 10 ? voice.call(_t('बस दस सेकंड, रुके रहो!')) : numHi(left), 2, { gap: 0, ttl: 1 }); }
      if (cnt.st.hold >= t.target) { sfx('good'); voice.say(voice.call(_t('शाबाश! पूरा हुआ।')), 2, { gap: 0 }); endSet(); return; }
      if (pt > t.target * 3 + 30) endSet();
      return;
    }
    coach.tick(dt, cnt.reps, inPos);
    if (coach.finished()) { endSet(); return; }
    if (pt > t.target * (m.tempo || 2.5) * 4 + 40) { voice.say(_t('ठीक है, इस सेट को यहीं रोकते हैं।'), 3, { gap: 0 }); endSet(); }
  }

  // ---------------- drawing ----------------
  let C = { ...LIVE }, camX = 0.5; // the window the camera picture is seen through
  const split = () => ready3d() && AK.big3d !== false && ['follow', 'count', 'play'].includes(phase) && (camOK() || p.present);
  let R = { ...LIVE }; // where the camera picture goes (keeps the camera's aspect ratio)
  function layoutLive() {
    const v = ctx.video, ar = v && v.videoWidth ? v.videoWidth / v.videoHeight : 16 / 9;
    let w = LIVE.w, h = w / ar; if (h > LIVE.h) { h = LIVE.h; w = h * ar; }
    R = { x: LIVE.x + (LIVE.w - w) / 2, y: LIVE.y + (LIVE.h - h) / 2, w, h }; C = R;
    if (split()) { // the 3D coach gets the left half, the camera the right half: its picture is cut at the sides and follows the person
      C = { x: LIVE.x + LIVE.w / 2 + 6, y: LIVE.y + 64, w: LIVE.w / 2 - 6, h: LIVE.h - 64 };
      h = Math.min(C.h, C.w * 1.25 / ar < C.h ? C.h * 0.86 : C.h); w = Math.max(h * ar, C.w); h = w / ar;
      camX += ((p.present && p.f ? clamp(p.f.hm.x / W, 0, 1) : 0.5) - camX) * 0.08;
      R = { x: clamp(C.x + C.w / 2 - camX * w, C.x + C.w - w, C.x), y: C.y + (C.h - h) / 2, w, h };
    }
  }
  const mapPt = (q) => ({ x: R.x + q.x / W * R.w, y: R.y + q.y / H * R.h });
  const pxPerT = () => (p.f ? p.f.T * R.h / H : 60);
  G.draw = (g) => {
    bgAkhada(g);
    if (G.over) return;
    layoutLive();
    const m = mv();
    // top bar
    g.fillStyle = 'rgba(20,6,2,0.75)'; rrect(g, 236, 22, W - 236 - 300, 66, 14); g.fill();
    txt(g, `${m.icon || '🔥'} ${m.hi}`, 260, 46, 26, CREAM, 'left');
    const sub = phase === 'rest' ? _t('आराम') : isTimer(m) ? (m.offCam ? _t('बिना कैमरा') : _t('टाइमर से')) : _t`सेट ${Math.min(si + 1, it().sets)}/${it().sets}  •  ${it().target} ${isHold(m) ? _t('सेकंड') : _t('बार')}${it().light ? _t('  •  हल्का') : ''}`;
    ptxt(g, sub + _t`   •   कसरत ${idx + 1}/${items.length}   •   ${fmt(total)}`, 260, 74, 17, SAFFRON, 'left', '700');
    switch (phase) {
      case 'space': drawSpace(g, m); break;
      case 'pick': drawPick(g, m); break;
      case 'calib': drawCalib(g, m); break;
      case 'demo': drawDemoPhase(g, m); break;
      case 'follow': drawLive(g, m, true); drawRight(g, m); break;
      case 'count': drawLive(g, m, false); drawRight(g, m); drawCountdown(g); break;
      case 'play': drawLive(g, m, false); drawRight(g, m); break;
      case 'rest': drawRest(g, m); break;
      case 'stop': drawStop(g); break;
    }
    if (paused) {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(LIVE.x, LIVE.y + LIVE.h / 2 - 70, LIVE.w, 140);
      txt(g, paused === 'others' ? _t('⚠ रुको! कोई पास आ गया है') : _t('⏸ कैमरे के सामने आओ'), LIVE.x + LIVE.w / 2, LIVE.y + LIVE.h / 2 - 14, 34, paused === 'others' ? '#ff6b5b' : '#ffe066');
      ptxt(g, paused === 'others' ? _t('स्विंग बंद करो। बच्चे / जानवर दूर हों तब शुरू करो।') : _t('टाइमर और गिनती रुकी हुई है'), LIVE.x + LIVE.w / 2, LIVE.y + LIVE.h / 2 + 30, 20, '#fff', 'center', '700');
    }
    if (ready3d() && ['demo', 'follow', 'count', 'play', 'rest'].includes(phase)) drawTurnButtons();
    drawTopButtons(g);
  };
  function drawTopButtons(g) {
    const ui = ctx.ui;
    if (ui.btn('akmute', 126, 12, 96, 62, { label: voice.muted ? '🔇' : '🔊', size: 28, r: 16, dwell: 1.5, bg: 'rgba(0,0,0,0.4)', bg2: 'rgba(0,0,0,0.4)' })) voice.toggleMute();
    if (phase !== 'stop' && ui.btn('akstop', W - 290, 10, 276, 92, { label: _t('■ STOP • रुको'), size: 30, r: 18, dwell: 1.2, solid: '#c0201a', color: '#ff3b30' })) G.stop();
    if (phase !== 'stop' && ui.btn('akskip', W - 290, 110, 276, 48, { label: phase === 'play' ? _t('सेट खत्म ▸') : phase === 'rest' ? _t('आगे ▸') : _t('छोड़ो / आगे ▸'), size: 19, r: 14, dwell: 1.6, bg: 'rgba(0,0,0,0.45)', bg2: 'rgba(0,0,0,0.45)' })) G.key('right');
  }
  // turning the 3D coach while the workout runs: arrows, or ⟳ = he keeps turning by himself (for people who stand far from the phone)
  function drawTurnButtons() {
    const o = { size: 26, r: 14, noHand: true, bg: 'rgba(0,0,0,0.5)', bg2: 'rgba(0,0,0,0.5)' }, x = 28, y = 102;
    if (ctx.ui.btn('akleft', x, y, 70, 56, { ...o, label: '◀' })) { spin.auto = false; spin.used = true; spin.go -= 45; }
    if (ctx.ui.btn('akauto', x + 78, y, 104, 56, { ...o, label: '360°', ...(spin.auto ? { solid: '#b3541e' } : {}) })) { spin.auto = !spin.auto; spin.used = true; }
    if (ctx.ui.btn('akright', x + 190, y, 70, 56, { ...o, label: '▶' })) { spin.auto = false; spin.used = true; spin.go += 45; }
    if (['follow', 'count', 'play'].includes(phase) && (camOK() || p.present) && ctx.ui.btn('akbig', x + 268, y, 130, 56, { ...o, size: 20, label: split() ? _t('3D छोटा') : _t('3D बड़ा') })) { AK.big3d = !split(); saveAK(); }
  }
  function okButton(g, label, x = W / 2 - 170, y = 610) {
    if (ctx.ui.btn('akok', x, y, 340, 80, { label, size: 26, r: 20, solid: '#2f8f3a', color: GOOD, dwell: 1.4 })) G.key('ok');
  }
  // ---- 2. space check
  function drawSpace(g) {
    woodPanel(g, 120, 170, W - 240, 420, { title: _t('जगह की जाँच • SPACE CHECK') });
    const rows = [['📏', _t('2.5 मीटर खाली जगह चारों तरफ़'), 'Clear 2.5 m around you'], ['🌀', _t('पंखा बंद, और हाथ/गदा की पहुँच से दूर'), 'Ceiling fan OFF and out of reach'], ['🧒', _t('आसपास कोई बच्चा या जानवर नहीं'), 'No kids or pets nearby'], ['👟', _t('फ़र्श सूखा, फिसलन नहीं'), 'Dry floor, nothing to trip on']];
    rows.forEach(([ic, hi, en], i) => { const y = 230 + i * 80; txt(g, ic, 200, y + 14, 40); ptxt(g, hi, 250, y + 4, 28, CREAM, 'left', '800'); if (!isEn) ptxt(g, en, 250, y + 34, 17, '#d9b48a', 'left', '600'); });
    okButton(g, _t('✓ सब ठीक है • OK'));
    ptxt(g, _t('या दोनों हाथ सिर के ऊपर 2 सेकंड'), W / 2, 708, 16, '#ffd9a8', 'center', '700');
    if (bothUpT > 0) { g.strokeStyle = GOOD; g.lineWidth = 10; g.beginPath(); g.arc(W / 2 + 230, 650, 28, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(bothUpT / 1.5, 0, 1)); g.stroke(); }
  }
  // ---- 1. pick
  function drawPick(g, m) {
    woodPanel(g, 60, 110, 760, 590, { title: _t('उठाओ • PICK UP') });
    const E = EQUIP[m.eq] || EQUIP.none;
    // big picture of the equipment
    g.save();
    if (m.eq === 'samtola') drawEquip(g, 'samtola', 440, 320, 90, 190);
    else if (m.eq !== 'none') { const pair = m.eq === 'club' || (m.eq === 'mudgar' && m.pair); if (pair) { drawEquip(g, m.eq, 360, 470, 172, 200); drawEquip(g, m.eq, 520, 470, 188, 200); } else drawEquip(g, m.eq, 440, 480, 180, m.eq === 'gada' ? 180 : 210); }
    else txt(g, '🙌', 440, 330, 160);
    g.restore();
    txt(g, E.hi, 440, 540, 44, CREAM);
    ptxt(g, m.eq === 'none' ? (isEn ? '' : E.name) : _t`${isEn ? '' : E.name}${m.eq === 'mudgar' ? (m.pair ? _t(' • जोड़ी') : _t(' • एक')) : ''}${kgOf(m.eq) ? `  •  ${num(kgOf(m.eq))} kg` : ''}  •  उतना ही वज़न जो आराम से संभले`, 440, 585, 22, SAFFRON, 'center', '800');
    // Ustad holding it, in the start position
    const fr = frameSet(m, m.view), J = solve(fr[0], m.view);
    woodPanel(g, 840, 166, 424, 534, { fill: 'rgba(60,20,8,0.6)' });
    if (!man(g, 'pick', m, 0.01, 850, 316, 404, 376, { still: true })) drawGuru(g, J, 1052, 600, 84, { equip: m.eq });
    bubble(g, 860, 180, 384, m.pickHi || _t('सामान तैयार करो'), _t('शुरुआती पोज़ में खड़े हो जाओ = तैयार'));
    if (pickOK > 0) { g.strokeStyle = GOOD; g.lineWidth = 12; g.beginPath(); g.arc(1052, 650, 26, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(pickOK / 1.5, 0, 1)); g.stroke(); }
    okButton(g, _t('✓ उठा लिया • OK'), 270, 560 + 60);
  }
  // ---- 3. calibrate
  function drawCalib(g, m) {
    drawVideo(g);
    // target body outline
    const cx = R.x + R.w / 2, foot = R.y + R.h * 0.94, s = R.h * 0.235;
    const J = solve({ ...(m.view === 'side' ? { ll: [2, -3], rl: [2, -3] } : { ll: [6, -3], rl: [6, -3] }), lw: m.view === 'side' ? [0.05, 1.1] : [-0.6, 1.0], rw: m.view === 'side' ? [0.05, 1.1] : [0.6, 1.0] }, m.view);
    const ok = cal.hints.length === 0 && p.present;
    drawGuru(g, J, cx, foot, s, { ghost: true, color: ok ? GOOD : '#ffffff', alpha: ok ? 0.45 : 0.28 });
    if (p.present) drawSkeleton(g, null);
    woodPanel(g, RP.x, RP.y, RP.w, RP.h, { title: _t('कैलिब्रेशन • CALIBRATE') });
    ptxt(g, m.standHi || '', RP.x + 18, RP.y + 56, 17, CREAM, 'left', '700');
    const checks = [[_t('सिर दिखे'), p.present && p.lm[0].v > 0.5], [_t('दोनों हाथ दिखें'), p.present && p.lm[15].v > 0.5 && p.lm[16].v > 0.5], [_t('दोनों पैर दिखें'), p.present && p.lm[27].v > 0.5 && p.lm[28].v > 0.5], [_t('सही दूरी'), p.present && !cal.hints.some(h => /पीछे|आगे|back|closer/i.test(h))], [_t('रोशनी'), !camOK() || luma >= 55], [m.view === 'side' ? _t('साइड से खड़े') : _t('सामने मुँह'), p.present && !cal.hints.some(h => /साइड|मुँह|sideways|face the/i.test(h))]];
    checks.forEach(([l, okk], i) => { const y = RP.y + 110 + i * 50; txt(g, okk ? '✅' : '⬜', RP.x + 36, y, 26); ptxt(g, l, RP.x + 64, y, 22, okk ? GOOD : '#ffd9c0', 'left', '800'); });
    const hint = cal.hints[0];
    if (hint) { g.fillStyle = 'rgba(200,60,20,0.9)'; rrect(g, RP.x + 14, RP.y + 420, RP.w - 28, 80, 14); g.fill(); ptxt(g, '👉 ' + hint, RP.x + 28, RP.y + 460, hint.length > 26 ? 18 : 22, '#fff', 'left', '800'); }
    else { g.fillStyle = 'rgba(30,140,60,0.9)'; rrect(g, RP.x + 14, RP.y + 420, RP.w - 28, 80, 14); g.fill(); ptxt(g, _t('✓ रुके रहो…'), RP.x + 28, RP.y + 460, 24, '#fff', 'left', '800'); g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath(); g.arc(RP.x + RP.w - 60, RP.y + 460, 24, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(cal.okT / 1.3, 0, 1)); g.stroke(); }
      }
  // ---- 4. demo: front + side, slow, equipment in hand
  function drawDemoPhase(g, m) {
    const d3 = ready3d(), views = d3 ? ['front', 'side'] : ['front', 'side'].filter(v => hasView(m, v)); let S3 = null;
    const pw = views.length > 1 ? 600 : 860, x0 = views.length > 1 ? 30 : 210;
    views.forEach((v, i) => {
      const x = x0 + i * (pw + 20);
      woodPanel(g, x, 166, pw, 420, { title: d3 ? (i ? _t('चारों तरफ़ से • ALL SIDES') : _t('ऐसे करो • WATCH')) : v === 'front' ? _t('सामने से • FRONT') : _t('साइड से • SIDE') });
      if (d3) { const base = info3d.yaw(m.id); S3 = man(g, 'demo' + i, m, pt * 0.7, x + 8, 200, pw - 16, 380, { yaw: i ? base + 150 + pt * 40 : base }) || S3; return; }
      const fr = frameSet(m, v), P = poseAt(fr, pt, 0.6, v), J = solve(P.pose, v);
      const sc = 80, cx = x + pw / 2, foot = 560;
      g.save(); g.beginPath(); g.rect(x + 6, 172, pw - 12, 408); g.clip();
      drawPath(g, m, v, cx, foot, sc); // where the equipment goes
      drawGuru(g, J, cx, foot, sc, { equip: m.eq });
      g.restore();
    });
    // step captions
    const fr = frameSet(m, m.view), k = poseAt(fr, pt, 0.6, m.view).k, cur = S3 ? S3.step : stepIndexOfFrame(m, k);
    drawSteps(g, m, cur, -1, 600);
    if (d3) turnHint(g, x0 + pw - 110, 186);
    ptxt(g, _t`साँस: ${m.breath || ''}`, W / 2, 698, 17, '#ffd9a8', 'center', '700');
  }
  const turnHint = (g, x, y) => { if (!spin.used && ready3d()) ptxt(g, _t('↔ उँगली से घुमाओ'), x, y, 18, '#ffd9a8', 'center', '700'); };
  function drawPath(g, m, v, cx, foot, sc) {
    const fr = frameSet(m, v), cyc = cycleSecs(fr), N = 48, pts = { l: [], r: [], c: [] };
    for (let i = 0; i <= N; i++) {
      const J = solve(poseAt(fr, cyc * i / N, 1, v).pose, v), tip = equipTip(m.eq, J);
      const P = (q) => ({ x: cx + q.x * sc, y: foot + q.y * sc });
      if (tip && tip.c) pts.c.push(P(tip.c)); if (tip && tip.l) pts.l.push(P(tip.l)); if (tip && tip.r) pts.r.push(P(tip.r));
      if (!tip) { pts.l.push(P(J.lw)); pts.r.push(P(J.rw)); }
    }
    g.save(); g.setLineDash([6, 8]); g.lineWidth = 4; g.strokeStyle = 'rgba(255,170,60,0.75)';
    for (const k of ['l', 'r', 'c']) { const a = pts[k]; if (a.length < 2) continue; g.beginPath(); a.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.stroke(); }
    g.restore();
  }
  function drawSteps(g, m, cur, doneUpTo, y, area = { x: 30, w: W - 60 }) {
    const st = m.steps || []; if (!st.length) return;
    const w = Math.min(420, area.w / st.length - 10), x0 = area.x + area.w / 2 - (st.length * (w + 10) - 10) / 2;
    st.forEach((s, i) => {
      const x = x0 + i * (w + 10), done = i <= doneUpTo, now = i === cur;
      g.fillStyle = done ? 'rgba(40,170,70,0.92)' : now ? `rgba(255,140,30,${0.75 + 0.2 * Math.sin(clock * 6)})` : 'rgba(0,0,0,0.55)';
      rrect(g, x, y, w, 70, 14); g.fill();
      if (now && S.hiQ) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; rrect(g, x, y, w, 70, 14); g.stroke(); }
      ptxt(g, `${done ? '✓' : i + 1}`, x + 18, y + 35, 26, '#fff', 'center', '800');
      if (w > 250 && !(s.en === s.hi && s.hi.length > 26)) { fitText(g, s.hi, x + 38, y + 26, 22, w - 48); if (s.en !== s.hi) ptxt(g, s.en, x + 38, y + 52, 13, '#ffe9cc', 'left', '600'); }
      else { // four steps next to the camera picture: two short lines instead of tiny text
        const ws = s.hi.split(' '); let n = 1; while (n < ws.length && ws.slice(0, n).join(' ').length < s.hi.length / 2) n++;
        fitText(g, ws.slice(0, n).join(' '), x + 34, y + 22, 20, w - 42); fitText(g, ws.slice(n).join(' '), x + 34, y + 50, 20, w - 42);
      }
    });
  }
  // one line that shrinks to fit its box
  function fitText(g, s, x, y, size, maxW) {
    ptxt(g, '', x, y, size, '#fff', 'left', '800'); const k = maxW / Math.max(1, g.measureText(s).width);
    ptxt(g, s, x, y, Math.max(11, Math.floor(size * Math.min(1, k))), '#fff', 'left', '800');
  }
  function drawVideo(g) {
    g.fillStyle = '#120402'; g.fillRect(C.x, C.y, C.w, C.h); g.save(); g.beginPath(); g.rect(C.x, C.y, C.w, C.h); g.clip();
    const v = ctx.video;
    if (v && v.readyState >= 2) { g.save(); g.translate(R.x + R.w, R.y); g.scale(-1, 1); g.drawImage(v, 0, 0, R.w, R.h); g.restore(); g.fillStyle = 'rgba(40,10,0,0.18)'; g.fillRect(R.x, R.y, R.w, R.h); }
    else { // no picture on this screen (no camera): mud pit + grid
      const gr = g.createRadialGradient(R.x + R.w / 2, R.y + R.h, 40, R.x + R.w / 2, R.y + R.h, R.w * 0.7); gr.addColorStop(0, '#7a3018'); gr.addColorStop(1, '#1e0904');
      g.fillStyle = gr; g.fillRect(R.x, R.y, R.w, R.h);
    }
    g.restore(); woodPanel(g, C.x - 4, C.y - 4, C.w + 8, C.h + 8, { fill: 'rgba(0,0,0,0)' });
  }
  function drawSkeleton(g, fault) {
    if (!p.present) return;
    const L = p.lm.map(mapPt), T = pxPerT();
    const bad = new Set(fault ? fault.part || [] : []);
    g.save(); g.lineCap = 'round';
    for (const [a, b] of BONES) {
      if (p.lm[a].v < 0.3 || p.lm[b].v < 0.3) continue;
      const isBad = bad.has(a) || bad.has(b);
      g.strokeStyle = isBad ? BAD : GOOD; g.lineWidth = Math.max(4, T * (isBad ? 0.13 : 0.09)); g.globalAlpha = isBad ? 0.95 : 0.8;
      if (S.hiQ && isBad) { g.shadowColor = BAD; g.shadowBlur = 14; } else g.shadowBlur = 0;
      g.beginPath(); g.moveTo(L[a].x, L[a].y); g.lineTo(L[b].x, L[b].y); g.stroke();
    }
    g.shadowBlur = 0; g.globalAlpha = 1;
    for (const k of [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { if (p.lm[k].v < 0.3) continue; g.fillStyle = bad.has(k) ? BAD : '#fff'; g.beginPath(); g.arc(L[k].x, L[k].y, k === 0 ? T * 0.12 : Math.max(4, T * 0.06), 0, 7); g.fill(); }
    // the fix arrow
    if (fault) {
      const m = cnt && cnt.m; if (!m) { g.restore(); return; }
      if (fault.arrowK) { for (const [k, dir] of [[25, -1], [26, 1]]) fixArrow(g, L[k].x, L[k].y, dir, 0, BAD, T * 0.7); }
      else if (fault.arrowIn) { const k = fault.side === 'l' ? 13 : 14; fixArrow(g, L[k].x, L[k].y, fault.side === 'l' ? 1 : -1, 0, BAD, T * 0.6); }
      else if (fault.arrow) {
        const [dx, dy] = fault.arrow(m); if (dx || dy) {
          const at = fault.at === 'sm' ? mapPt(p.f.sm) : fault.at === 'hm' ? mapPt(p.f.hm) : fault.at === 'nose' ? L[0] : fault.at === 'wm' ? mapPt({ x: (p.lm[15].x + p.lm[16].x) / 2, y: (p.lm[15].y + p.lm[16].y) / 2 }) : L[(fault.part || [0])[0]];
          fixArrow(g, at.x + dx * T * 0.3, at.y + dy * T * 0.3, dx, dy, BAD, T * 0.7);
        }
      }
    }
    g.restore();
  }
  // the ghost Ustad over the live video, at the user's size and place, showing the NEXT step to reach
  function ghostTarget(m) {
    if (!p.present || !cnt || !m.det || !m.det.phases) return null;
    const side = cnt.activeSide(), k = cnt.stepOf(side), n = m.det.phases.length, nextK = k < 0 ? 0 : (k + 1) % n;
    const fr = frameSet(m, m.view), half = m.det.sides && m.det.sides.length > 1 ? fr.length / 2 : 0;
    let fi = (m.pf && m.pf[nextK] != null ? m.pf[nextK] : nextK);
    if (half && side === 'l') fi += half;
    if (m.id === 'gada_pendulum' && nextK === 2 && cnt.tr.c && cnt.tr.c.memo.dir === -1) fi = 1; // other side
    if (m.id === 'gada_pendulum' && nextK === 2 && cnt.tr.c && cnt.tr.c.memo.dir === 1) fi = 3;
    if ((m.id === 'gada_360' || m.id === 'mudgar_single') && cnt.tr.c && cnt.tr.c.memo.dir === -1 && (nextK === 3)) fi = 1;
    if ((m.id === 'gada_360' || m.id === 'mudgar_single') && cnt.tr.c && cnt.tr.c.memo.dir === -1 && (nextK === 1)) fi = 3;
    return { J: solve(fr[Math.min(fr.length - 1, fi)], m.view), k, nextK, side };
  }
  function drawLive(g, m, follow) {
    drawVideo(g); const two = split();
    if (two) { const x = LIVE.x, w = LIVE.w / 2 - 6; woodPanel(g, x - 4, C.y - 4, w + 8, C.h + 8, { fill: 'rgba(60,20,8,0.6)' }); man(g, 'big', m, isTimer(m) ? pt * TIMER_SPEED : clock * 0.8, x + 4, C.y + 4, w - 8, C.h - 92); }
    g.save(); g.beginPath(); g.rect(C.x, C.y, C.w, C.h); g.clip();
    const T = pxPerT();
    const view = m.view, flip = view === 'side' && cnt && cnt.m && cnt.m.face < 0;
    // ghost guide
    if (!isTimer(m) && p.present && (follow || phase === 'count' || S.hiQ)) {
      const gt = ghostTarget(m);
      if (gt) {
        const hm = mapPt(p.f.hm), foot = mapPt({ x: 0, y: Math.max(p.lm[27].y, p.lm[28].y) }).y;
        g.save(); if (flip) { g.translate(hm.x, 0); g.scale(-1, 1); g.translate(-hm.x, 0); }
        drawGuru(g, gt.J, hm.x, foot, T, { ghost: true, color: follow ? '#ffe2b0' : '#ffffff', alpha: follow ? 0.42 : 0.18, equip: m.eq });
        g.restore();
        if (follow) { // glowing arrow from your hand to where it should go next
          const P = (q) => { const x = hm.x + q.x * T * (flip ? -1 : 1); return { x, y: foot + q.y * T }; };
          const sides = gt.side === 'c' ? ['l', 'r'] : [gt.side];
          for (const s of sides) {
            const w = p.lm[s === 'l' ? 15 : 16], tgt = P(gt.J[s + 'w']);
            if (w.v > 0.4) glowArrow(g, mapPt(w), tgt, SAFFRON, Math.max(5, T * 0.07), clock);
            g.strokeStyle = '#ffd23f'; g.lineWidth = 4; g.beginPath(); g.arc(tgt.x, tgt.y, T * 0.18 + 4 * Math.sin(clock * 6), 0, 7); g.stroke();
          }
        }
      }
    }
    if (isTimer(m) && !two) { // guided timer: big Ustad doing it beside you
      const fr = frameSet(m, hasView(m, view) ? view : 'front'), J = solve(poseAt(fr, pt, 0.8, view).pose, hasView(m, view) ? view : 'front');
      const mw = p.present ? R.w * 0.46 : R.w * 0.9; if (!man(g, 'big', m, pt * TIMER_SPEED, p.present ? R.x + 4 : R.x + R.w * 0.05, R.y + 6, mw, R.h - 12)) drawGuru(g, J, R.x + R.w * (p.present ? 0.2 : 0.5), R.y + R.h * 0.95, R.h * 0.26, { equip: m.eq, alpha: 0.95 });
    }
    // swing trails
    g.lineCap = 'round';
    for (const s of ['l', 'r']) { const tr = trail[s]; for (let i = 1; i < tr.length; i++) { const a = mapPt(tr[i - 1]), b = mapPt(tr[i]), age = (clock - tr[i].t) / 0.7; g.strokeStyle = SAFFRON; g.globalAlpha = Math.max(0, 0.8 - age); g.lineWidth = Math.max(3, T * 0.18 * (1 - age)); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }
    g.globalAlpha = 1;
    if (marker) marker.draw(g, (x, y) => ({ x: R.x + x * R.w, y: R.y + y * R.h }));
    drawSkeleton(g, cnt && !cnt.lowConf ? cnt.liveFault() : null);
    // rep flash
    if (flash && clock - flash.t < 1.1 && p.present) {
      const [lbl, col] = KQ[flash.q] || KQ.bad, a = 1 - (clock - flash.t) / 1.1, q = mapPt(p.f.nose);
      g.globalAlpha = a; txt(g, lbl, q.x, Math.max(R.y + 40, q.y - T * 0.9 - (1 - a) * 30), 38, col); g.globalAlpha = 1;
    }
    g.restore();
    // low confidence banner – honest instead of wrong feedback
    if (cnt && cnt.lowConf) { g.fillStyle = 'rgba(120,60,0,0.9)'; rrect(g, C.x + 20, C.y + 16, C.w - 40, 46, 12); g.fill(); ptxt(g, two ? _t('⚠ कैमरा साफ़ नहीं देख पा रहा') : _t('⚠ कैमरा साफ़ नहीं देख पा रहा – फ़ॉर्म फ़ीडबैक बंद। रोशनी बढ़ाओ / थोड़ा पीछे जाओ।'), C.x + C.w / 2, C.y + 39, 17, '#fff', 'center', '800'); }
    else if (cnt && cnt.gateMsg) { g.fillStyle = 'rgba(150,40,10,0.9)'; rrect(g, C.x + 20, C.y + 16, C.w - 40, 46, 12); g.fill(); ptxt(g, '👉 ' + cnt.gateMsg.hi, C.x + C.w / 2, C.y + 39, two ? 16 : 20, '#fff', 'center', '800'); }
    // step chips
    if (!isTimer(m) && m.steps && cnt) {
      const k = cnt.stepOf(cnt.activeSide()), n = m.steps.length;
      drawSteps(g, m, k < 0 ? 0 : (k + 1) % n, follow ? k : -1, LIVE.y + LIVE.h - 84, { x: LIVE.x + 8, w: LIVE.w - 16 });
    } else if (isTimer(m) && m.steps) {
      const fr = frameSet(m, hasView(m, view) ? view : 'front'), kk = poseAt(fr, pt, 0.8, view).k; drawSteps(g, m, ready3d() ? info3d.pose(m.id, pt * TIMER_SPEED).step : stepIndexOfFrame(m, kk), -1, LIVE.y + LIVE.h - 84, { x: LIVE.x + 8, w: LIVE.w - 16 });
    }
    if (follow) { g.fillStyle = 'rgba(0,0,0,0.6)'; rrect(g, C.x + 20, C.y + 16, Math.min(420, C.w - 40), 44, 12); g.fill(); ptxt(g, _t('👻 FOLLOW ME – पारदर्शी आदमी के साथ करो'), C.x + 34, C.y + 38, two ? 15 : 18, '#ffe2b0', 'left', '800'); }
  }
  function drawRight(g, m) {
    woodPanel(g, RP.x, RP.y, RP.w, RP.h, { fill: 'rgba(50,16,6,0.78)' });
    // the Ustad, small, doing the move
    const fr = frameSet(m, m.view), J = solve(poseAt(fr, clock, 0.9, m.view).pose, m.view);
    const man3 = isTimer(m) || split() ? ready3d() : man(g, 'small', m, clock * 0.8, RP.x + 2, RP.y + 14, 190, 290); if (!man3) drawGuru(g, J, RP.x + 90, RP.y + 250, 52, { equip: m.eq });
    const said = line.text && clock - line.t < 4 ? line.text : (cnt && cnt.liveFault() ? cnt.liveFault().hi : isTimer(m) ? _t('मेरे साथ करो') : phase === 'count' ? _t('तैयार?') : _t('चलो, शुरू!'));
    bubble(g, RP.x + 170, RP.y + 22, RP.w - 186, said, '');
    const t = it();
    // reps ring
    const cx = RP.x + 280, cy = RP.y + 316, Rr = 98;
    let k = 0, big = '', small = '';
    if (isTimer(m)) { k = phase === 'play' ? pt / t.target : 0; big = `${Math.max(0, Math.ceil(t.target - (phase === 'play' ? pt : 0)))}`; small = _t('सेकंड'); }
    else if (isHold(m)) { const h = cnt ? cnt.st.hold : 0; k = h / t.target; big = `${Math.max(0, Math.ceil(t.target - h))}`; small = cnt && cnt.holding ? _t('रुके रहो ✓') : _t('पोज़ में आओ'); }
    else { const r = cnt ? cnt.reps : 0; k = r / t.target; big = `${r}`; small = _t`/ ${t.target} बार`; }
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 18; g.beginPath(); g.arc(cx, cy, Rr, 0, 7); g.stroke();
    g.strokeStyle = k >= 1 ? GOOD : SAFFRON; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, Rr, -Math.PI / 2, -Math.PI / 2 + 6.283 * clamp(k, 0, 1)); g.stroke(); g.lineCap = 'butt';
    txt(g, big, cx, cy - 8, 96, '#fff'); ptxt(g, small, cx, cy + 54, 20, '#ffe2b0', 'center', '800');
    if (coach && coach.extra > 0) txt(g, _t`+${coach.extra} एक्स्ट्रा!`, cx, cy - Rr - 22, 26, '#ffd23f');
    // form + combo + phase
    const sm = cnt ? cnt.summary() : null;
    let y = RP.y + 454;
    if (sm && !isTimer(m)) {
      const fpct = sm.att || sm.hold ? Math.round(sm.form * 100) : null;
      ptxt(g, _t`फ़ॉर्म ${fpct == null ? '–' : fpct + '%'}`, RP.x + 24, y, 24, fpct == null ? '#ccc' : fpct >= 80 ? GOOD : fpct >= 55 ? '#ffe066' : BAD, 'left', '800');
      stars(g, fpct == null ? 0 : starsOf(sm.form), RP.x + 320, y, 24);
      y += 34;
      if (!isHold(m)) ptxt(g, `✓ ${sm.good}   ~ ${sm.ok}   ½ ${sm.partial}   ✗ ${sm.bad}`, RP.x + 24, y, 19, '#ffe9cc', 'left', '800');
      y += 30;
      if (cnt.st.combo > 1) ptxt(g, _t`🔥 कॉम्बो ×${cnt.st.combo}`, RP.x + 24, y, 20, '#ffb347', 'left', '800');
      ptxt(g, `⭐ ${Math.round(G.scores[0] + sm.pts)}`, RP.x + RP.w - 24, y, 20, '#ffd23f', 'right', '800');
    } else if (isTimer(m)) { ptxt(g, m.offCam ? _t('बिना कैमरे, टाइमर से') : _t('यह मूव कैमरा ठीक से नहीं परख सकता,'), RP.x + 24, y, 18, '#ffd9a8', 'left', '700'); if (!m.offCam) ptxt(g, _t('इसलिए टाइमर से करो'), RP.x + 24, y + 28, 18, '#ffd9a8', 'left', '700'); }
    if (m.view === 'side') ptxt(g, _t('साइड से'), RP.x + 24, RP.y + RP.h - 260, 17, '#9dffb0', 'left', '700');
  }
  function drawCountdown(g) {
    const left = 3 - pt, f = left - Math.floor(left);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.arc(LIVE.x + LIVE.w / 2, LIVE.y + LIVE.h / 2, 120, 0, 7); g.fill();
    g.strokeStyle = SAFFRON; g.lineWidth = 14; g.beginPath(); g.arc(LIVE.x + LIVE.w / 2, LIVE.y + LIVE.h / 2, 100, -Math.PI / 2, -Math.PI / 2 + 6.283 * f); g.stroke();
    txt(g, `${Math.max(1, Math.ceil(left))}`, LIVE.x + LIVE.w / 2, LIVE.y + LIVE.h / 2, 120, '#fff');
  }
  function drawRest(g, m) {
    const t = it(), left = Math.max(0, t.rest - pt), nxt = si < t.sets ? { mv: m, set: si + 1 } : items[idx + 1] ? { mv: items[idx + 1].mv, set: 1 } : null;
    woodPanel(g, 30, 166, 600, 534, { title: _t('आराम • REST') });
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 20; g.beginPath(); g.arc(330, 330, 104, 0, 7); g.stroke();
    g.strokeStyle = SAFFRON; g.lineCap = 'round'; g.beginPath(); g.arc(330, 330, 104, -Math.PI / 2, -Math.PI / 2 + 6.283 * (left / Math.max(1, t.rest))); g.stroke(); g.lineCap = 'butt';
    txt(g, `${Math.ceil(left)}`, 330, 326, 84, '#fff');
    ptxt(g, _t('💧 पानी पी लो, गहरी साँस लो'), 330, 466, 22, CREAM, 'center', '800');
    if (lastSet && !lastSet.timer) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; rrect(g, 60, 490, 540, 180, 16); g.fill();
      ptxt(g, _t('पिछला सेट'), 80, 516, 16, '#ffcf99', 'left', '800');
      txt(g, isHold(m) ? _t`${Math.round(lastSet.hold)} सेकंड` : _t`${lastSet.reps} बार`, 80, 560, 40, '#fff', 'left');
      stars(g, starsOf(lastSet.form), 480, 560, 34);
      ptxt(g, _t`फ़ॉर्म ${Math.round(lastSet.form * 100)}%   ½ ${lastSet.partial || 0}   ✗ ${lastSet.bad || 0}${lastSet.extra ? _t`   +${lastSet.extra} एक्स्ट्रा 💪` : ''}`, 80, 610, 20, '#ffe9cc', 'left', '800');
      ptxt(g, lastSet.form >= 0.8 ? _t('शाबाश! साफ़ फ़ॉर्म।') : lastSet.form >= 0.55 ? _t('ठीक है – अगले सेट में धीरे और पूरा।') : _t('धीरे करो, पूरा रेंज – गिनती अपने आप आएगी।'), 80, 646, 18, lastSet.form >= 0.8 ? GOOD : '#ffd9a8', 'left', '700');
    }
    if (nxt) {
      woodPanel(g, 650, 166, 614, 534, { title: _t('अगला • NEXT') });
      txt(g, `${nxt.mv.icon || ''} ${nxt.mv.hi}`, 957, 214, 30, CREAM);
      ptxt(g, nxt.mv === m ? _t`सेट ${nxt.set}/${t.sets}` : `${(EQUIP[nxt.mv.eq] || EQUIP.none).hi}`, 957, 248, 20, SAFFRON, 'center', '800');
      const fr = frameSet(nxt.mv, nxt.mv.view), J = solve(poseAt(fr, clock, 0.7, nxt.mv.view).pose, nxt.mv.view);
      if (!man(g, 'next', nxt.mv, clock * 0.7, 660, 262, 594, 430)) drawGuru(g, J, 957, 620, 98, { equip: nxt.mv.eq }); turnHint(g, 957, 682);
    } else { woodPanel(g, 650, 166, 614, 534, {}); txt(g, _t('🏁 आखिरी सेट पूरा!'), 957, 400, 40, CREAM); }
  }
  function drawStop(g) {
    woodPanel(g, 160, 120, W - 320, 560, { title: _t('रुक गए • STOPPED') });
    txt(g, _t('🙏 कोई बात नहीं, रुक जाओ'), W / 2, 190, 40, CREAM);
    ptxt(g, _t('कहीं तेज़ दर्द है? (कंधा, कोहनी, कमर) – आज ज़ोर मत लगाओ। दर्द ठीक न हो तो डॉक्टर को दिखाओ।'), W / 2, 240, 19, '#ffd9a8', 'center', '700');
    PAIN_NAMES.forEach(([id, hi], i) => {
      const x = 200 + (i % 3) * 300, y = 290 + Math.floor(i / 3) * 110;
      if (ctx.ui.btn('pain_' + id, x, y, 280, 90, { label: hi, size: 26, r: 18, solid: id === 'none' ? '#2f8f3a' : '#8a2a12', color: id === 'none' ? GOOD : '#ff7a5a', dwell: 1.4 })) {
        if (id !== 'none') logPain(id);
        finish(true);
      }
    });
    ptxt(g, _t('दर्द दर्ज करने पर अगली कसरत अपने आप हल्की हो जाएगी।'), W / 2, 640, 17, '#d9b48a', 'center', '600');
  }

  // ---------------- summary ----------------
  function logText() { // what this workout adds to the log
    if (!result) return _t('लॉग खाली'); const t = totals([result]), a = []; if (t.kg) a.push(`🏋 ${num(t.kg)} kg`); if (t.rot) a.push(_t`🔄 ${t.rot} रोटेशन`); if (t.reps) a.push(_t`${t.reps} रेप`); return (t.est ? _t('करीब ') : '') + (a.join('   ') || _t`${result.mins} मिनट`);
  }
  G.drawSummary = (g) => {
    bgAkhada(g);
    txt(g, rec.stopped ? _t('🙏 कसरत (बीच में रोकी)') : _t('🏆 कसरत पूरी! शाबाश'), W / 2, 60, 36, CREAM);
    const rows = Object.entries(rec.moves).filter(([id]) => !items.find(x => x.mv.id === id && x.warm));
    woodPanel(g, 40, 96, W - 80, 340, {});
    ptxt(g, _t('कसरत'), 70, 124, 14, '#ffcf99', 'left', '800'); ptxt(g, _t('सेट (गिने गए रेप / सेकंड)'), 420, 124, 14, '#ffcf99', 'left', '800'); ptxt(g, _t('फ़ॉर्म'), 900, 124, 14, '#ffcf99', 'left', '800');
    rows.slice(0, 7).forEach(([id, x], i) => {
      const it2 = items.find(q => q.mv.id === id), m = it2 ? it2.mv : null, y = 160 + i * 38; if (!m) return;
      const f = x.sets.reduce((a, q) => a + q.form, 0) / Math.max(1, x.sets.length);
      ptxt(g, `${m.icon || ''} ${m.hi}`, 70, y, 20, '#fff', 'left', '800');
      ptxt(g, x.sets.map(q => q.timer ? '✓' : (q.reps + (q.extra ? `(+${q.extra})` : ''))).join('  •  '), 420, y, 19, '#ffe9cc', 'left', '700');
      if (!x.sets[0].timer) { ptxt(g, `${Math.round(f * 100)}%`, 900, y, 20, f >= 0.8 ? GOOD : f >= 0.55 ? '#ffe066' : BAD, 'left', '800'); stars(g, starsOf(f), 1070, y, 22); }
    });
    txt(g, logText(), W / 2, 470, 32, '#fff');
    ptxt(g, `⏱ ${fmt(total)}   •   ⭐ ${Math.round(G.scores[0])}   •   ${result ? _t('✓ प्रगति सेव हो गई ') : _t('कुछ रिकॉर्ड नहीं हुआ')}`, W / 2, 512, 18, CREAM, 'center', '800');
  };
  return G;
}
