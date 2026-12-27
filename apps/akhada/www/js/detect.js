// Akhada – movement detector. Every move is a list of PHASES that must happen IN ORDER:
//   start → phase 1 → phase 2 … → back to start  = 1 rep.
// • A phase only counts after it has been seen for a few frames in a row (no single-frame guesses).
// • Going back to the start before all phases happened = HALF REP (never counted).
// • After a rep the start position must be left again before the next phase can count → no double counting.
// • Behind-the-head / behind-the-back phases may hide the hands from the camera. Only phases marked `hidden`
//   accept "hands not visible", and only right after the phase before them, and only for a limited time.
//   Anywhere else, lost landmarks pause the move (no rep is guessed) and the Ustad says so.
// • Low confidence (blurry / dark / far away) → no form feedback at all, a clear "can't see well" message instead.
import { _t } from './i18n.js';
import { feats } from './body.js';
import { dist } from './engine.js';

const VIS = 0.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ARM = { l: [11, 13, 15], r: [12, 14, 16] }, LEG = { l: [23, 25, 27], r: [24, 26, 28] };
export const PART_HI = { 0: _t('सिर'), 11: _t('कंधे'), 12: _t('कंधे'), 13: _t('कोहनी'), 14: _t('कोहनी'), 15: _t('हाथ'), 16: _t('हाथ'), 23: _t('कूल्हे'), 24: _t('कूल्हे'), 25: _t('घुटने'), 26: _t('घुटने'), 27: _t('पैर'), 28: _t('पैर') };

// Akhada body features on top of the gym features (all in torso lengths / degrees, never pixels).
export function akFeats(p, extra = {}) {
  const m = feats(p), f = p.f, T = m.T;
  for (const s of ['l', 'r']) {
    const d = m.sd[s], sx = s === 'l' ? -1 : 1;
    d.elUp = (d.sh.y - d.el.y) / T;                         // elbow above shoulder (+)
    d.out = sx * (d.wr.x - f.sm.x) / T;                    // wrist away from the body midline (+ = outwards)
    d.elOut = sx * (d.el.x - f.sm.x) / T;
    d.wv = d.wr.v; d.ev = d.el.v;
    d.wHead = (f.nose.y - d.wr.y) / T;                     // wrist above the nose (+)
  }
  const wm = m.wm;
  m.hcx = (wm.x - f.hm.x) / T;                             // both-hands centre: sideways from the hips
  m.hcy = (f.hm.y - wm.y) / Math.max(10, f.hm.y - f.sm.y); // 0 = hip height, 1 = shoulder height, 2 = overhead
  m.hd = dist(f.lw, f.rw) / T;                             // hands apart
  m.face = (f.nose.x - f.sm.x) >= 0 ? 1 : -1;              // side view: which way the person faces
  m.shUpHip = (f.hm.y - f.sm.y) / T;                       // shoulders above hips (+) – standing ≈ 1, plank ≈ 0.3, down-dog < 0
  m.kneeMin = Math.min(m.sd.l.knee, m.sd.r.knee);
  m.elbowMin = Math.min(m.sd.l.elbow, m.sd.r.elbow);
  m.hipA = m.S.hip;
  m.mk = extra.mk || null;                                 // colour-tape marker on the equipment (optional)
  return m;
}

// joints a move needs, by keyword
function jointsOf(need, side) {
  const out = [];
  for (const n of need || []) {
    if (n === 'arm') out.push(...ARM[side === 'c' ? 'l' : side], ...(side === 'c' ? ARM.r : []));
    else if (n === 'arms') out.push(...(side === 'l' || side === 'r' ? ARM[side] : [...ARM.l, ...ARM.r]));
    else if (n === 'legs') out.push(...LEG.l, ...LEG.r);
    else if (n === 'near') out.push('near');
    else if (n === 'torso') out.push(11, 12, 23, 24);
    else if (n === 'head') out.push(0);
    else if (typeof n === 'number') out.push(n);
  }
  return out;
}

export class PhaseCounter {
  // det: { sides: ['l','r'] | ['c'], phases: [{ id, en, hi, test(m, s, tr), hidden, hold }], need: [...], faults: [...],
  //        minRep, maxRep, alt, gate(m) }
  constructor(det, opt = {}) {
    this.d = det; this.opt = opt;
    this.sides = det.sides || ['c'];
    this.tr = {}; this.sides.forEach(s => this.tr[s] = this.fresh());
    this.events = []; this.t = 0; this.base = {}; this.lostT = 0; this.conf = 1; this.lowConf = false; this.lowT = 0;
    this.st = { good: 0, ok: 0, partial: 0, bad: 0, unsafe: 0, fast: 0, reps: 0, combo: 0, bestCombo: 0, times: [], last: -1, hold: 0, holdGood: 0, pts: 0 };
    this.lastSide = null; this.lastRepT = 0; this.fault = null; this.faultT = -9; this.dir = 0; this.prog = 0;
  }
  fresh() { return { k: -1, t0: 0, sev: 0, f: null, seen: 0, hidT: 0, memo: {}, ph: [] }; }
  get reps() { return this.st.reps; }
  get attempts() { const s = this.st; return s.good + s.ok + s.partial + s.bad + s.unsafe + s.fast; }
  emit(e) { this.events.push(e); }
  reset() { this.sides.forEach(s => this.tr[s] = this.fresh()); }
  // phase index each side is at (for the Follow-Me step lights)
  stepOf(s = this.sides[0]) { const tr = this.tr[s]; return tr ? tr.k : -1; }
  activeSide() { let best = this.sides[0], bk = -1; for (const s of this.sides) if (this.tr[s].k > bk) { bk = this.tr[s].k; best = s; } return best; }
  update(p, dt, extra) {
    this.t += dt; const d = this.d;
    if (!p || !p.present || !p.f) return;
    const m = this.m = akFeats(p, extra);
    // personal baselines (learnt while standing at the start position)
    for (const k in d.base || {}) {
      const { k: fn, env } = d.base[k], v = fn(m); if (!isFinite(v)) continue;
      const rest = this.sides.every(s => this.tr[s].k <= 0);
      let b = this.base[k]; if (b == null) b = v;
      else if (env === 'max') b = v > b ? v : (rest ? b + (v - b) * 0.02 : b);
      else b = v < b ? v : (rest ? b + (v - b) * 0.02 : b);
      this.base[k] = b;
    }
    // confidence = how sure the camera is about the joints this move needs (ignoring hands while they may be hidden)
    const anyHidden = !!d.phases && this.sides.some(s => { const tr = this.tr[s], ph = d.phases[tr.k + 1]; return ph && ph.hidden; });
    const js = jointsOf(d.need, 'c').filter(k => k !== 'near' && !(anyHidden && (k === 15 || k === 16 || k === 13 || k === 14)));
    const cf = js.length ? js.reduce((a, k) => a + clamp(p.lm[k].v, 0, 1), 0) / js.length : 1;
    this.conf = this.conf + (cf - this.conf) * Math.min(1, dt * 4);
    this.lowT = this.conf < 0.55 ? this.lowT + dt : 0; this.lowConf = this.lowT > 0.6;
    if (this.lowConf) this.emit({ type: 'hint', pri: 4, id: 'lowconf', en: "Camera can't see you clearly – no feedback", hi: _t('कैमरा ठीक से नहीं देख पा रहा – रोशनी बढ़ाओ या थोड़ा पीछे जाओ') });
    // position gate (e.g. "get into plank", "stand side-on")
    const gm = d.gate && d.gate(m);
    this.gateMsg = gm;
    if (gm) { this.emit({ type: 'hint', pri: 4, id: 'gate', en: gm.en, hi: gm.hi }); if (d.kind !== 'hold') this.reset(); this.holding = false; return; }
    if (d.kind === 'hold') return this.holdStep(m, dt, p);
    if (d.kind === 'timer') return;
    let pmax = 0;
    for (const s of this.sides) { this.step(this.tr[s], s, m, p, dt); pmax = Math.max(pmax, (this.tr[s].k + 1) / d.phases.length); }
    this.prog = pmax;
  }
  visOk(p, s, idxs) { for (const k of idxs) if (p.lm[k].v < VIS) return k; return -1; }
  step(tr, s, m, p, dt) {
    const d = this.d, ph = d.phases, n = ph.length, t = this.t;
    const ss = s === 'c' ? m.side : s;
    const need = jointsOf(d.need, s === 'c' ? 'c' : s).filter(k => k !== 'near');
    const miss = this.visOk(p, s, need);
    const nextI = tr.k + 1 >= n ? 0 : tr.k + 1, next = ph[nextI];
    const handOnly = miss === 15 || miss === 16 || miss === 13 || miss === 14;
    if (miss >= 0) {
      // hidden hands are fine only while moving into / through a phase that is behind the body
      // …and only if the hands were last seen up near the head (they went behind it, not out of the picture)
      const cur = ph[tr.k], wasHigh = tr.lastWh > 0.85;
      if (handOnly && tr.k >= 0 && wasHigh && ((next && next.hidden && nextI === tr.k + 1) || (cur && cur.hidden))) {
        tr.hidT += dt;
        if (next && next.hidden && nextI === tr.k + 1) { tr.seen += dt; if (tr.seen >= (next.hold || 0.1)) this.enter(tr, nextI, s, m, true); }
        if (tr.hidT > (d.maxHidden || 2.5)) { this.emit({ type: 'hint', pri: 3, en: 'Lost your hands – start the rep again', hi: _t('हाथ दिखे नहीं – फिर से शुरू करो') }); tr.k = -1; tr.hidT = 0; }
        return;
      }
      this.lostT += dt;
      if (this.lostT > 0.5) this.emit({ type: 'hint', pri: 4, id: 'lost', en: 'Show your whole body to the camera', hi: _t`${PART_HI[miss] || _t('शरीर')} कैमरे में दिखाओ` });
      if (this.lostT > 1.5 && tr.k >= 1) { tr.k = -1; } // never guess a rep through a gap
      return;
    }
    this.lostT = 0; tr.hidT = 0;
    tr.lastWh = s === 'c' ? Math.max(m.sd.l.wh, m.sd.r.wh) : m.sd[s].wh;
    // form checks during the rep (skipped when the camera is unsure → no wrong feedback)
    if ((s === 'c' ? tr.k >= 0 : tr.k >= 1) && !this.lowConf) for (const f of d.faults || []) {
      if (f.during && !f.during.includes(ph[Math.max(0, tr.k)].id) && !f.during.includes(next.id)) continue;
      if (f.test(m, ss, this.base, tr, s)) {
        if (f.sev > tr.sev) { tr.sev = f.sev; tr.f = f; }
        this.fault = { ...f, side: ss }; this.faultT = t;
        this.emit({ type: 'hint', pri: f.sev >= 3 ? 5 : f.sev >= 2 ? 3 : 2, id: f.id, en: f.en, hi: f.hi, unsafe: f.sev >= 3, fault: f.id });
      }
    }
    if (tr.k === 0 && ph[0].test(m, ss, tr, this.base)) {
      tr.tS = t; // last moment still at the start
      // 2-phase moves: went part of the way and came back without reaching the end → half rep
      if (tr.pmax >= 0.4 && tr.pmax < 1 && t - (tr.pT || 0) < 6) this.finish(tr, 'partial', s, d.partial || { hi: _t('आधा रेप – पूरा करो') });
      tr.pmax = 0;
    } else if (tr.k === 0 && d.prog) { const pv = d.prog(m, ss, this.base); if (pv > (tr.pmax || 0)) { tr.pmax = pv; tr.pT = t; } }
    if (tr.k !== 0) tr.pmax = 0;
    // advance?
    if (next && next.test(m, ss, tr, this.base)) {
      tr.seen += dt;
      if (tr.seen >= (next.hold || 0.08)) this.enter(tr, nextI, s, m, false);
      return;
    }
    tr.seen = 0;
    // back at the start too early → half rep
    if (tr.k >= 1 && tr.k < n && ph[0].test(m, ss, tr, this.base) && !(nextI === 0)) {
      tr.backT = (tr.backT || 0) + dt;
      if (tr.backT > (ph[tr.k].backT ?? d.backT ?? 0.12)) {
        const missing = ph[tr.k + 1];
        this.finish(tr, 'partial', s, { en: missing ? missing.en : 'Half rep', hi: (d.partial && d.partial.hi) || _t`आधा रेप – ${missing ? missing.hi : _t('पूरा करो')}` });
        tr.k = 0; tr.backT = 0; tr.t0 = t; tr.sev = 0; tr.f = null; tr.memo = {};
      }
    } else tr.backT = 0;
    if (tr.k >= 1 && t - (tr.tL ?? tr.t0) > (d.maxRep || 12)) { tr.k = ph[0].test(m, ss, tr, this.base) ? 0 : -1; tr.sev = 0; tr.f = null; tr.memo = {}; } // stuck: start over quietly
  }
  enter(tr, i, s, m, hidden) {
    const d = this.d, n = d.phases.length, t = this.t;
    tr.seen = 0; tr.backT = 0;
    if (i === 0) {
      if (tr.k === n - 1) { this.judge(tr, s); }
      tr.k = 0; tr.t0 = t; tr.tS = t; tr.tL = null; tr.sev = 0; tr.f = null; tr.memo = {}; tr.ph = [t];
      return;
    }
    if (tr.k < 0) return; // must start from the start position
    if (i === 1) tr.tL = t;
    tr.k = i; tr.ph.push(t);
    const ph = d.phases[i]; if (ph.enter) ph.enter(m, s === 'c' ? m.side : s, tr);
    this.emit({ type: 'phase', side: s, k: i, hidden });
  }
  judge(tr, s) {
    const d = this.d, dur = this.t - (tr.tS ?? tr.tL ?? tr.t0);
    let q = 'good', f = tr.f;
    if (dur < (d.minRep || 0.8)) { q = 'fast'; f = d.fast || { en: 'Too fast – slow and controlled', hi: _t('बहुत तेज़ – धीरे और कंट्रोल से') }; }
    else if (tr.sev >= 3) q = 'unsafe';
    else if (tr.sev === 2) q = 'bad';
    else if (tr.sev === 1) q = 'ok';
    if ((q === 'good' || q === 'ok') && d.check) { const c = d.check(tr, dur, this); if (c) { q = c.q || 'ok'; f = c; } }
    if ((q === 'good' || q === 'ok') && d.alt && this.lastSide === s && this.sides.length > 1) { q = 'ok'; f = { en: 'Alternate hands', hi: _t('अब दूसरे हाथ से') }; }
    this.finish(tr, q, s, f, dur);
  }
  finish(tr, q, s, f, dur) {
    const st = this.st; st[q]++;
    const counted = q === 'good' || q === 'ok';
    if (counted) {
      st.reps++; st.times.push(dur); st.last = this.t; this.lastSide = s; this.lastRepT = this.t;
      st.combo = q === 'good' ? st.combo + 1 : 0; st.bestCombo = Math.max(st.bestCombo, st.combo);
      const pts = (q === 'good' ? 10 : 6) + (q === 'good' ? Math.min(5, st.combo - 1) : 0); st.pts += pts;
      if (tr.memo.dir) this.dir = tr.memo.dir;
      this.emit({ type: 'rep', q, n: st.reps, pts, side: s, en: f && f.en, hi: f && f.hi, dir: tr.memo.dir || 0 });
    } else {
      st.combo = 0;
      this.emit({ type: 'rep', q, n: st.reps, pts: 0, side: s, en: f && f.en, hi: f && f.hi });
    }
  }
  holdStep(m, dt, p) {
    const d = this.d, st = this.st;
    const need = jointsOf(d.need, m.side).filter(k => k !== 'near');
    const miss = this.visOk(p, 'c', need);
    if (miss >= 0 && d.needNear) { // floor moves: only the side facing the camera has to be visible
      const nk = m.side === 'l' ? [11, 23, 27] : [12, 24, 28];
      if (nk.some(k => p.lm[k].v < VIS)) { this.holdRaw = false; }
    }
    const ok = d.hold(m, this.base);
    let fault = null;
    if (ok && !this.lowConf) for (const f of d.faults || []) if (f.test(m, m.side, this.base)) { if (!fault || f.sev > fault.sev) fault = f; }
    this.holdRaw = ok && !(fault && fault.sev >= 2);
    this.okT = this.holdRaw ? (this.okT || 0) + dt : 0; this.badT = this.holdRaw ? 0 : (this.badT || 0) + dt;
    if (!this.holding && this.okT > 0.4) { this.holding = true; this.emit({ type: 'holdOn' }); }
    if (this.holding && this.badT > 0.6) { this.holding = false; this.emit({ type: 'holdOff' }); }
    if (this.holding) { st.hold += dt; if (!fault) st.holdGood += dt; st.pts += dt * (fault ? 1 : 2); }
    if (fault) { this.fault = { ...fault, side: m.side }; this.faultT = this.t; this.emit({ type: 'hint', pri: fault.sev >= 2 ? 3 : 2, id: fault.id, en: fault.en, hi: fault.hi, fault: fault.id }); }
    else if (!ok) this.emit({ type: 'hint', pri: 3, id: 'pose', en: d.into ? d.into.en : 'Get into position', hi: d.into ? d.into.hi : _t('पोज़िशन में आओ') });
    this.prog = this.holding ? 1 : 0;
  }
  summary() {
    const s = this.st, att = this.attempts;
    const form = this.d.kind === 'hold' ? (s.hold ? s.holdGood / s.hold : 0) : att ? (s.good + 0.6 * s.ok) / att : 0;
    const tempo = s.times.length ? s.times.reduce((a, b) => a + b, 0) / s.times.length : 0;
    return { reps: s.reps, good: s.good, ok: s.ok, partial: s.partial, bad: s.bad + s.unsafe + s.fast, att, form, tempo, hold: s.hold, combo: s.bestCombo, pts: Math.round(s.pts) };
  }
  // the fault currently shown (for red body part + arrow) – fades 1.2 s after it stops
  liveFault() { return this.fault && this.t - this.faultT < 1.2 ? this.fault : null; }
}
