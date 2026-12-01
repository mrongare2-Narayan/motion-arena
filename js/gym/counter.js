// Motion Arena – Virtual Gym rep-counting engine + hold timer + AI coach messages.
//
// Each tracked side runs this state machine on a 0..1 "progress" value (0 = start position, 1 = full range):
//   REST ──prog>0.25──▶ DOWN (eccentric) ──prog≥0.93──▶ BOTTOM ──prog<0.8──▶ UP (concentric) ──prog<0.12──▶ judged → REST
//   DOWN ──back to <0.12 without reaching the bottom──▶ PARTIAL (not counted)
// The gaps between thresholds are the hysteresis: noise around one threshold can never count twice.
// A finished rep is judged: GOOD (counts, full points) · OK (counts, minor form fault) · PARTIAL / BAD / UNSAFE / TOO FAST (not counted).
import { feats } from './library.js';

const LO = 0.12, START = 0.25, BOT = 0.93, LEAVE = 0.8, VIS = 0.45;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function needOk(m, need, s) {
  const v = m.vis, side = s === 'c' ? m.side : s, ix = side === 'l' ? 0 : 1;
  for (const n of need || []) {
    let ks;
    if (n === 'arm') ks = [[11, 13, 15], [12, 14, 16]][ix];
    else if (n === 'leg') ks = [[23, 25, 27], [24, 26, 28]][ix];
    else if (n === 'armL') ks = [11, 13, 15]; else if (n === 'armR') ks = [12, 14, 16];
    else if (n === 'legL') ks = [23, 25]; else if (n === 'legR') ks = [24, 26];
    else if (n === 'legC') ks = [[23, 25, 27], [24, 26, 28]][m.side === 'l' ? 0 : 1];
    else if (n === 'head') ks = [0];
    else continue;
    for (const k of ks) if (v(k) < VIS) return k;
  }
  return -1;
}
const PART = { 0: ['head', 'सिर'], 11: ['shoulders', 'कंधे'], 12: ['shoulders', 'कंधे'], 13: ['elbows', 'कोहनी'], 14: ['elbows', 'कोहनी'], 15: ['hands', 'हाथ'], 16: ['hands', 'हाथ'], 23: ['hips', 'कमर'], 24: ['hips', 'कमर'], 25: ['knees', 'घुटने'], 26: ['knees', 'घुटने'], 27: ['feet', 'पैर'], 28: ['feet', 'पैर'] };

export class RepCounter {
  // level 1..3 (beginner / intermediate / advanced) picks the depth target
  constructor(def, level = 2) {
    this.d = def; this.lv = level;
    this.to = def.toLv ? def.toLv[level - 1] : def.to;
    this.sides = def.mode === 'single' ? ['c'] : ['l', 'r'];
    this.tr = {}; this.sides.forEach(s => this.tr[s] = { st: 'rest', v: null, prog: 0 });
    this.base = {}; this.events = [];
    this.st = { good: 0, ok: 0, partial: 0, bad: 0, unsafe: 0, fast: 0, reps: 0, pts: 0, combo: 0, bestCombo: 0, roms: [], times: [], hold: 0, holdGood: 0, inPose: 0 };
    this.lostT = 0; this.gateMsg = null; this.prog = 0; this.done = []; this.t = 0; this.stuckT = 0;
  }
  get reps() { return this.st.reps; }
  get attempts() { const s = this.st; return s.good + s.ok + s.partial + s.bad + s.unsafe + s.fast; }
  emit(e) { this.events.push(e); }
  update(p, dt) {
    const d = this.d; this.t += dt;
    if (!p.present || !p.f) return;
    const m = feats(p); this.m = m;
    // 1) landmark confidence: pause (never guess) when the needed joints are not visible
    let miss = -1; for (const s of this.sides) { miss = needOk(m, d.need, s); if (miss < 0) break; }
    if (miss >= 0) {
      this.lostT += dt;
      if (this.lostT > 0.4) { const [en, hi] = PART[miss] || ['body', 'शरीर']; this.emit({ type: 'hint', pri: 4, en: `Show your ${en} to the camera`, hi: `${hi} कैमरे में दिखाओ`, vis: true }); }
      if (this.lostT > 2) this.resetTracks();
      return;
    }
    this.lostT = 0;
    // 2) position gate (e.g. "get into push-up position")
    const gm = d.gate && d.gate(m);
    this.gateMsg = gm;
    if (gm) { this.emit({ type: 'hint', pri: 4, en: gm.en, hi: gm.hi }); this.resetTracks(); this.prog = 0; return; }
    // 3) personal baselines (standing thigh length, floor level …)
    const allRest = this.sides.every(s => this.tr[s].st === 'rest');
    for (const k in d.base || {}) {
      const { k: fn, env } = d.base[k], v = fn(m);
      if (!isFinite(v)) continue;
      let b = this.base[k];
      if (b == null) b = v;
      else if (env === 'max') b = v > b ? v : (allRest ? b + (v - b) * 0.03 : b);
      else b = v < b ? v : (allRest ? b + (v - b) * 0.03 : b);
      this.base[k] = b;
    }
    if (d.type === 'hold') return this.holdStep(m, dt);
    if (d.type !== 'reps') return;
    // 4) state machine per side
    let pmax = 0;
    for (const s of this.sides) {
      const tr = this.tr[s], ss = s === 'c' ? m.side : s;
      if (d.side && !d.side(m, ss)) { if (tr.st !== 'rest' && this.t - tr.t0 > 1.5) tr.st = 'rest'; tr.prog = 0; continue; }
      const raw = d.val(m, ss, this.base);
      if (!isFinite(raw)) continue;
      tr.v = tr.v == null ? raw : tr.v + (raw - tr.v) * 0.55; // light smoothing on top of the landmark filter
      const prog = clamp((tr.v - d.from) / (this.to - d.from), -0.5, 1.6);
      tr.prog = prog; pmax = Math.max(pmax, prog);
      this.step(tr, prog, m, ss, s);
    }
    this.prog = pmax;
  }
  resetTracks() { this.sides.forEach(s => { const tr = this.tr[s]; tr.st = 'rest'; tr.v = null; tr.prog = 0; }); }
  step(tr, prog, m, s, key) {
    const d = this.d, t = this.t;
    if (tr.st === 'rest') {
      if (prog > START) { tr.st = 'down'; tr.t0 = t; tr.maxP = prog; tr.sev = 0; tr.fault = null; tr.req = (d.req || []).map(() => -1e9); tr.tb = 0; tr.maxF = null; }
      return;
    }
    if (prog >= tr.maxP) { tr.maxP = prog; tr.maxF = null; for (const f of d.faults) if (f.at === 'max' && f.test(m, s, this.base)) { tr.maxF = f; break; } }
    // form checks while moving (peak checks only near full range)
    for (const f of d.faults) {
      if (f.at === 'max' || (f.at === 'peak' && prog < 0.85)) continue;
      if (f.sev > tr.sev && f.test(m, s, this.base)) { tr.sev = f.sev; tr.fault = f; if (f.sev >= 3) this.emit({ type: 'hint', pri: 5, en: f.en, hi: f.hi, unsafe: true }); }
    }
    (d.req || []).forEach((r, i) => { const v = r.val(m, s, this.base); if (v > tr.req[i]) tr.req[i] = v; });
    if (t - tr.t0 > 10) { tr.st = 'rest'; return; } // stuck half-way for 10 s: start over quietly
    if (tr.st === 'down') {
      if (prog >= BOT) { tr.st = 'bottom'; tr.tb = t; }
      else if (prog < LO) { tr.st = 'rest'; if (tr.maxP >= (d.pmin || 0.4)) this.finish(tr, 'partial', key); }
    } else if (tr.st === 'bottom') {
      if (prog < LEAVE) tr.st = 'up';
    } else if (tr.st === 'up') {
      if (prog >= BOT) tr.st = 'bottom';
      else if (prog < LO) { tr.st = 'rest'; this.judge(tr, key); }
      else if (t - tr.tb > 3 && d.top) this.emit({ type: 'hint', pri: 2, en: d.top.en, hi: d.top.hi });
    }
  }
  judge(tr, key) {
    const d = this.d, dur = this.t - tr.t0;
    if (tr.maxF && tr.maxF.sev > tr.sev) { tr.sev = tr.maxF.sev; tr.fault = tr.maxF; }
    let q = 'good', f = tr.fault;
    if (dur < d.minT * 0.45) { q = 'fast'; f = { en: 'Too fast – rep not counted. Slow down', hi: 'बहुत तेज़, धीरे करो' }; }
    else if (tr.sev >= 3) q = 'unsafe';
    else if (tr.sev === 2) q = 'bad';
    else {
      (d.req || []).forEach((r, i) => { if (tr.req[i] < r.min && q === 'good') { q = r.sev >= 2 ? 'bad' : 'ok'; f = r; } });
      if (q === 'good' && tr.sev === 1) q = 'ok';
      if (q === 'good' && dur < d.minT) { q = 'ok'; f = { en: 'Slow down – control the movement', hi: 'धीरे और कंट्रोल से' }; }
    }
    this.finish(tr, q, key, f, dur);
  }
  finish(tr, q, key, f, dur) {
    const d = this.d, st = this.st;
    // 'either' mode: both arms finishing together = ONE rep (e.g. two-dumbbell curls)
    if (d.mode === 'either') {
      const o = this.done.find(x => x.key !== key && this.t - x.t < 0.6 && !x.merged);
      if (o) {
        o.merged = true;
        if (Math.abs((this.tr[key].maxP || 0) - (this.tr[o.key].maxP || 0)) > 0.4 && d.sym) this.emit({ type: 'hint', pri: 2, en: d.sym.en, hi: d.sym.hi });
        return;
      }
    }
    this.done.push({ key, t: this.t, q }); if (this.done.length > 6) this.done.shift();
    st[q]++;
    const counted = q === 'good' || q === 'ok';
    if (counted) {
      st.reps++; st.roms.push(Math.min(1.2, tr.maxP)); st.times.push(dur);
      st.combo = q === 'good' ? st.combo + 1 : 0; st.bestCombo = Math.max(st.bestCombo, st.combo);
      const pts = Math.round((q === 'good' ? 10 : 6) * [1, 1.25, 1.5][this.lv - 1] + (q === 'good' ? Math.min(5, st.combo - 1) : 0));
      st.pts += pts;
      this.emit({ type: 'rep', q, n: st.reps, pts, en: f && f.en, hi: f && f.hi });
    } else {
      st.combo = 0;
      const msg = q === 'partial' ? (d.partial || { en: 'Half rep – full range please', hi: 'आधा रेप, पूरा करो' }) : f;
      this.emit({ type: 'rep', q, n: st.reps, pts: 0, en: msg && msg.en, hi: msg && msg.hi });
    }
  }
  holdStep(m, dt) {
    const d = this.d, st = this.st;
    let ok = d.hold(m), fault = null;
    if (ok) for (const f of d.faults) if (f.test(m, m.side, this.base)) { if (!fault || f.sev > fault.sev) fault = f; }
    this.holdRaw = ok && !(fault && fault.sev >= 2);
    // debounce: in-pose must last 0.3 s; brief wobble (<0.5 s) does not stop the timer
    this.okT = this.holdRaw ? (this.okT || 0) + dt : 0; this.badT = this.holdRaw ? 0 : (this.badT || 0) + dt;
    const was = this.holding;
    if (!this.holding && this.okT > 0.3) this.holding = true;
    if (this.holding && this.badT > 0.5) this.holding = false;
    if (this.holding) { st.hold += dt; st.inPose += dt; if (!fault) st.holdGood += dt; st.pts += dt * (fault ? 1.2 : 2) * [1, 1.25, 1.5][this.lv - 1]; }
    else if (ok) st.inPose += dt;
    if (fault) this.emit({ type: 'hint', pri: fault.sev >= 2 ? 3 : 2, en: fault.en, hi: fault.hi });
    else if (!ok) this.emit({ type: 'hint', pri: 3, en: 'Get into the pose', hi: 'पोज़ में आओ', soft: true });
    if (this.holding && !was) this.emit({ type: 'holdOn' });
    this.prog = this.holding ? 1 : 0;
  }
  // summary numbers for this set
  summary() {
    const s = this.st, att = this.attempts;
    const form = this.d.type === 'hold' ? (s.hold ? s.holdGood / s.hold : 0) : att ? (s.good + 0.6 * s.ok) / att : 0;
    const rom = s.roms.length ? s.roms.reduce((a, b) => a + b, 0) / s.roms.length : 0;
    let cons = 0;
    if (s.times.length > 2) { const mu = s.times.reduce((a, b) => a + b, 0) / s.times.length, sd = Math.sqrt(s.times.reduce((a, b) => a + (b - mu) ** 2, 0) / s.times.length); cons = clamp(1 - sd / mu, 0, 1); }
    const tempo = s.times.length ? s.times.reduce((a, b) => a + b, 0) / s.times.length : 0;
    return { reps: s.reps, good: s.good, ok: s.ok, partial: s.partial, bad: s.bad + s.unsafe + s.fast, att, form, rom, cons, tempo, pts: Math.round(s.pts), hold: s.hold, combo: s.bestCombo };
  }
}

// ---------------- AI coach: one message at a time, most important first ----------------
// pri: 5 unsafe · 4 can't see you / wrong position · 3 rep not counted · 2 form tip · 1 praise
const PRAISE = [['Excellent form!', 'बहुत बढ़िया फ़ॉर्म!'], ['Great control!', 'शानदार कंट्रोल!'], ['Perfect rep!', 'एकदम सही!'], ['Keep it up!', 'ऐसे ही करते रहो!'], ['Strong!', 'दमदार!']];
export class Coach {
  constructor(say) { this.say = say; this.cur = null; this.until = 0; this.last = new Map(); this.voiceT = -9; this.t = 0; }
  tick(dt) { this.t += dt; if (this.cur && this.t > this.until) this.cur = null; }
  push(m) {
    const t = this.t, key = m.en;
    if (!key) return;
    if (this.cur && this.cur.pri > m.pri && t < this.until) return;          // something more important is showing
    if (this.cur && this.cur.en === key) { this.until = Math.max(this.until, t + 0.8); return; }
    if (this.cur && t < this.cur.from + 0.9 && this.cur.pri >= m.pri) return; // let each message be read
    if (t - (this.last.get(key) || -9) < (m.pri >= 4 ? 1.5 : 3.5)) return;   // don't nag with the same line
    this.cur = { ...m, from: t }; this.until = t + (m.pri >= 3 ? 2.2 : 1.7); this.last.set(key, t);
    if (m.voice && t - this.voiceT > 2.5) { this.voiceT = t; this.say(m.en); }
  }
  // turn counter events into coach lines; returns rep events for on-screen effects
  feed(events, n) {
    const out = [];
    for (const e of events) {
      if (e.type === 'hint') this.push({ pri: e.pri, en: e.en, hi: e.hi, kind: e.unsafe ? 'unsafe' : e.pri >= 3 ? 'warn' : 'tip', voice: e.pri >= 4 && !e.soft });
      else if (e.type === 'rep') {
        out.push(e);
        if (e.q === 'good') {
          if (e.n % 5 === 0) { const [en, hi] = PRAISE[(e.n / 5) % PRAISE.length]; this.push({ pri: 1, en, hi, kind: 'good' }); }
          else this.push({ pri: 1, en: 'Rep counted!', hi: 'रेप गिना गया!', kind: 'good' });
        } else if (e.q === 'ok') this.push({ pri: 2, en: e.en || 'Rep counted – watch your form', hi: e.hi || 'फ़ॉर्म पर ध्यान दो', kind: 'tip', voice: true });
        else this.push({ pri: 3, en: e.en || 'Rep not counted', hi: e.hi || 'रेप नहीं गिना', kind: e.q === 'unsafe' ? 'unsafe' : 'warn', voice: true });
      }
    }
    events.length = 0;
    return out;
  }
}
